package com.nexusplay.booking;

import com.nexusplay.common.ArenaClock;
import com.nexusplay.snack.SnackOrder;
import com.nexusplay.snack.SnackOrderRepository;
import com.nexusplay.snack.SnackOrderStatus;
import com.nexusplay.station.Station;
import com.nexusplay.station.StationRepository;
import com.nexusplay.station.StationType;
import com.nexusplay.wallet.TransactionType;
import com.nexusplay.wallet.WalletTransaction;
import com.nexusplay.wallet.WalletTransactionRepository;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.temporal.TemporalAdjusters;
import java.time.temporal.WeekFields;
import java.util.*;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

@Service
public class AdminReportService {

    private static final DateTimeFormatter DATE_TIME_FMT = DateTimeFormatter.ofPattern("dd MMM yyyy, hh:mm a", Locale.US);
    private static final DateTimeFormatter HOUR_FMT = DateTimeFormatter.ofPattern("hh:00 a", Locale.US);
    private static final DateTimeFormatter MONTH_LABEL_FMT = DateTimeFormatter.ofPattern("MMMM yyyy", Locale.US);
    private static final Set<String> DESK_METHODS = Set.of("CASH", "DESK_UPI", "DESK_CARD");

    private final BookingRepository bookingRepository;
    private final StationRepository stationRepository;
    private final WalletTransactionRepository txRepository;
    private final SnackOrderRepository snackOrderRepository;
    private final ArenaClock arenaClock;

    public AdminReportService(
            BookingRepository bookingRepository,
            StationRepository stationRepository,
            WalletTransactionRepository txRepository,
            SnackOrderRepository snackOrderRepository,
            ArenaClock arenaClock) {
        this.bookingRepository = bookingRepository;
        this.stationRepository = stationRepository;
        this.txRepository = txRepository;
        this.snackOrderRepository = snackOrderRepository;
        this.arenaClock = arenaClock;
    }

    private static class PeriodBucket {
        int bookings;
        int enteredSessions;
        int personsEntered;
        int allBookedPersons;
        BigDecimal grossBilled = BigDecimal.ZERO;
        BigDecimal refunded = BigDecimal.ZERO;
        BigDecimal netBookingEarned = BigDecimal.ZERO;
        BigDecimal cafeSales = BigDecimal.ZERO;
        BigDecimal passSales = BigDecimal.ZERO;
        BigDecimal deskTopUps = BigDecimal.ZERO;

        BigDecimal totalEarned() {
            return netBookingEarned.add(cafeSales).add(passSales);
        }
    }

    private static class ClassificationTotals {
        int pcCount;
        int ps5Count;
        int vrCount;
        int cafeCount;
        int passCount;
        BigDecimal pcGross = BigDecimal.ZERO;
        BigDecimal ps5Gross = BigDecimal.ZERO;
        BigDecimal vrGross = BigDecimal.ZERO;
        BigDecimal pcRefunded = BigDecimal.ZERO;
        BigDecimal ps5Refunded = BigDecimal.ZERO;
        BigDecimal vrRefunded = BigDecimal.ZERO;
        BigDecimal pcNet = BigDecimal.ZERO;
        BigDecimal ps5Net = BigDecimal.ZERO;
        BigDecimal vrNet = BigDecimal.ZERO;
    }

    private static class PaymentBucket {
        int count;
        BigDecimal amount = BigDecimal.ZERO;
    }

    private static class DurationBucket {
        int bookings;
        int enteredSessions;
        int personsEntered;
        int playMinutes;
        BigDecimal grossBilled = BigDecimal.ZERO;
        BigDecimal refunded = BigDecimal.ZERO;
        BigDecimal netBookingEarned = BigDecimal.ZERO;
    }

    public record ReportFilter(
            String period,
            LocalDate startDate,
            LocalDate endDate,
            Integer durationMinutes,
            String label) {}

    public ReportFilter resolveFilter(
            String rawPeriod,
            LocalDate customFrom,
            LocalDate customTo,
            Integer durationMinutes) {
        String p = rawPeriod != null ? rawPeriod.trim().toUpperCase(Locale.ROOT) : "ALL";
        LocalDate today = arenaClock.today();
        LocalDate start = null;
        LocalDate end = null;
        String baseLabel = "All Time";

        switch (p) {
            case "TODAY" -> {
                start = today;
                end = today;
                baseLabel = "Today's Report (" + today + ")";
            }
            case "WEEKLY" -> {
                start = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
                end = start.plusDays(6);
                baseLabel = "Weekly Report (" + start + " to " + end + ")";
            }
            case "MONTHLY" -> {
                start = today.withDayOfMonth(1);
                end = today.withDayOfMonth(today.lengthOfMonth());
                baseLabel = "Monthly Report (" + today.format(MONTH_LABEL_FMT) + ")";
            }
            case "CUSTOM" -> {
                LocalDate s = customFrom != null ? customFrom : today.minusDays(6);
                LocalDate e = customTo != null ? customTo : today;
                if (s.isAfter(e)) {
                    LocalDate tmp = s;
                    s = e;
                    e = tmp;
                }
                start = s;
                end = e;
                baseLabel = "Custom Duration (" + start + " to " + end + ")";
            }
            default -> p = "ALL";
        }

        if (durationMinutes != null && durationMinutes > 0) {
            baseLabel += " | Session: " + durationMinutes + "m";
        }
        return new ReportFilter(p, start, end, durationMinutes != null && durationMinutes > 0 ? durationMinutes : null, baseLabel);
    }

    private boolean inDateRange(LocalDate day, ReportFilter filter) {
        if (filter.startDate() != null && day.isBefore(filter.startDate())) return false;
        if (filter.endDate() != null && day.isAfter(filter.endDate())) return false;
        return true;
    }

    public byte[] generateExcelWorkbook() {
        return generateExcelWorkbook("ALL", null, null, null);
    }

    private boolean countsAsSnackRevenue(SnackOrder order) {
        return order.getStatus() == SnackOrderStatus.PAID
                || order.getStatus() == SnackOrderStatus.PREPARING
                || order.getStatus() == SnackOrderStatus.DELIVERED;
    }

    public byte[] generateExcelWorkbook(
            String rawPeriod,
            LocalDate customFrom,
            LocalDate customTo,
            Integer durationMinutes) {
        ReportFilter filter = resolveFilter(rawPeriod, customFrom, customTo, durationMinutes);

        List<Booking> allBookings = bookingRepository.findAllByOrderByStartTimeDesc();
        List<WalletTransaction> allTxs = txRepository.findAllByOrderByCreatedAtDesc();
        List<SnackOrder> allSnackOrders = snackOrderRepository.findAllByOrderByCreatedAtDesc();

        List<Booking> filteredBookings = allBookings.stream()
                .filter(b -> inDateRange(b.getStartTime().toLocalDate(), filter))
                .filter(b -> filter.durationMinutes() == null || b.getDurationMinutes() == filter.durationMinutes())
                .toList();
        List<WalletTransaction> filteredTxs = allTxs.stream()
                .filter(tx -> inDateRange(tx.getCreatedAt().toLocalDate(), filter))
                .toList();
        List<SnackOrder> filteredSnackOrders = allSnackOrders.stream()
                .filter(o -> inDateRange(o.getCreatedAt().toLocalDate(), filter))
                .toList();

        PeriodBucket filteredGrand = new PeriodBucket();
        PeriodBucket allGrand = new PeriodBucket();
        ClassificationTotals filteredClass = new ClassificationTotals();
        ClassificationTotals allClass = new ClassificationTotals();
        int upcomingConfirmed = 0;
        int cancelledOrNoShow = 0;
        int allUpcoming = 0;
        int allCancelledOrNoShow = 0;
        BigDecimal filteredOnlineTopUps = BigDecimal.ZERO;
        BigDecimal allOnlineTopUps = BigDecimal.ZERO;

        TreeMap<LocalDate, PeriodBucket> byDay = new TreeMap<>();
        TreeMap<LocalDate, PeriodBucket> allByWeek = new TreeMap<>();
        TreeMap<String, PeriodBucket> allByMonth = new TreeMap<>();
        TreeMap<Integer, DurationBucket> byDuration = new TreeMap<>();
        Map<String, PaymentBucket> allByPayment = new LinkedHashMap<>();
        Set<LocalDate> activeWeeks = new HashSet<>();
        Set<String> activeMonths = new HashSet<>();

        for (Booking b : allBookings) {
            LocalDate day = b.getStartTime().toLocalDate();
            LocalDate weekStart = day.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            String monthKey = day.toString().substring(0, 7);

            boolean entered = b.getStatus() == BookingStatus.ACTIVE || b.getStatus() == BookingStatus.COMPLETED;
            if (b.getStatus() == BookingStatus.CONFIRMED) allUpcoming++;
            if (b.getStatus() == BookingStatus.CANCELLED || b.getStatus() == BookingStatus.NO_SHOW) allCancelledOrNoShow++;

            BigDecimal finalPrice = b.getFinalPrice() != null ? b.getFinalPrice() : BigDecimal.ZERO;
            BigDecimal refundAmt = b.getRefundedAmount();
            BigDecimal netEarned = finalPrice.subtract(refundAmt).max(BigDecimal.ZERO);
            int players = b.getPlayerCount();
            StationType stType = b.getStation().getType();

            accumulateBooking(allGrand, entered, players, finalPrice, refundAmt, netEarned);
            accumulateClassification(allClass, stType, finalPrice, refundAmt, netEarned);
            accumulateBooking(allByWeek.computeIfAbsent(weekStart, k -> new PeriodBucket()), entered, players, finalPrice, refundAmt, netEarned);
            accumulateBooking(allByMonth.computeIfAbsent(monthKey, k -> new PeriodBucket()), entered, players, finalPrice, refundAmt, netEarned);

            String pSrc = b.getPaymentSource() != null && !b.getPaymentSource().isBlank()
                    ? b.getPaymentSource().trim().toUpperCase(Locale.ROOT)
                    : "WALLET";
            PaymentBucket pb = allByPayment.computeIfAbsent("BOOKING (" + pSrc + ")", k -> new PaymentBucket());
            pb.count++;
            pb.amount = pb.amount.add(netEarned);
        }

        for (Booking b : filteredBookings) {
            LocalDate day = b.getStartTime().toLocalDate();
            LocalDate weekStart = day.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            String monthKey = day.toString().substring(0, 7);
            activeWeeks.add(weekStart);
            activeMonths.add(monthKey);

            boolean entered = b.getStatus() == BookingStatus.ACTIVE || b.getStatus() == BookingStatus.COMPLETED;
            if (b.getStatus() == BookingStatus.CONFIRMED) upcomingConfirmed++;
            if (b.getStatus() == BookingStatus.CANCELLED || b.getStatus() == BookingStatus.NO_SHOW) cancelledOrNoShow++;

            BigDecimal finalPrice = b.getFinalPrice() != null ? b.getFinalPrice() : BigDecimal.ZERO;
            BigDecimal refundAmt = b.getRefundedAmount();
            BigDecimal netEarned = finalPrice.subtract(refundAmt).max(BigDecimal.ZERO);
            int players = b.getPlayerCount();

            accumulateBooking(filteredGrand, entered, players, finalPrice, refundAmt, netEarned);
            accumulateClassification(filteredClass, b.getStation().getType(), finalPrice, refundAmt, netEarned);
            accumulateBooking(byDay.computeIfAbsent(day, k -> new PeriodBucket()), entered, players, finalPrice, refundAmt, netEarned);

            DurationBucket db = byDuration.computeIfAbsent(b.getDurationMinutes(), k -> new DurationBucket());
            db.bookings++;
            if (entered) {
                db.enteredSessions++;
                db.personsEntered += players;
            }
            if (entered || b.getStatus() == BookingStatus.CONFIRMED) {
                db.playMinutes += b.getDurationMinutes();
            }
            db.grossBilled = db.grossBilled.add(finalPrice);
            db.refunded = db.refunded.add(refundAmt);
            db.netBookingEarned = db.netBookingEarned.add(netEarned);
        }

        for (SnackOrder ord : allSnackOrders) {
            if (!countsAsSnackRevenue(ord)) continue;
            LocalDate day = ord.getCreatedAt().toLocalDate();
            LocalDate weekStart = day.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            String monthKey = day.toString().substring(0, 7);
            BigDecimal amt = ord.getTotalAmount() != null ? ord.getTotalAmount() : BigDecimal.ZERO;

            allGrand.cafeSales = allGrand.cafeSales.add(amt);
            allClass.cafeCount++;
            allByWeek.computeIfAbsent(weekStart, k -> new PeriodBucket()).cafeSales =
                    allByWeek.get(weekStart).cafeSales.add(amt);
            allByMonth.computeIfAbsent(monthKey, k -> new PeriodBucket()).cafeSales =
                    allByMonth.get(monthKey).cafeSales.add(amt);

            String pSrc = ord.getPaymentMethod() != null && !ord.getPaymentMethod().isBlank()
                    ? ord.getPaymentMethod().trim().toUpperCase(Locale.ROOT)
                    : "UPI_QR";
            PaymentBucket pb = allByPayment.computeIfAbsent("CAFE (" + pSrc + ")", k -> new PaymentBucket());
            pb.count++;
            pb.amount = pb.amount.add(amt);
        }

        for (SnackOrder ord : filteredSnackOrders) {
            if (!countsAsSnackRevenue(ord)) continue;
            LocalDate day = ord.getCreatedAt().toLocalDate();
            LocalDate weekStart = day.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            String monthKey = day.toString().substring(0, 7);
            activeWeeks.add(weekStart);
            activeMonths.add(monthKey);
            BigDecimal amt = ord.getTotalAmount() != null ? ord.getTotalAmount() : BigDecimal.ZERO;

            filteredGrand.cafeSales = filteredGrand.cafeSales.add(amt);
            filteredClass.cafeCount++;
            byDay.computeIfAbsent(day, k -> new PeriodBucket()).cafeSales =
                    byDay.get(day).cafeSales.add(amt);
        }

        for (WalletTransaction tx : allTxs) {
            LocalDate day = tx.getCreatedAt().toLocalDate();
            LocalDate weekStart = day.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            String monthKey = day.toString().substring(0, 7);
            BigDecimal absAmt = tx.getAmount().abs();

            if (tx.getType() == TransactionType.MEMBERSHIP_PURCHASE) {
                allGrand.passSales = allGrand.passSales.add(absAmt);
                allClass.passCount++;
                allByWeek.computeIfAbsent(weekStart, k -> new PeriodBucket()).passSales =
                        allByWeek.get(weekStart).passSales.add(absAmt);
                allByMonth.computeIfAbsent(monthKey, k -> new PeriodBucket()).passSales =
                        allByMonth.get(monthKey).passSales.add(absAmt);
            } else if (tx.getType() == TransactionType.TOPUP) {
                String method = tx.getPaymentMethod() != null ? tx.getPaymentMethod().trim().toUpperCase() : "";
                if (DESK_METHODS.contains(method)) {
                    allGrand.deskTopUps = allGrand.deskTopUps.add(absAmt);
                    allByWeek.computeIfAbsent(weekStart, k -> new PeriodBucket()).deskTopUps =
                            allByWeek.get(weekStart).deskTopUps.add(absAmt);
                    allByMonth.computeIfAbsent(monthKey, k -> new PeriodBucket()).deskTopUps =
                            allByMonth.get(monthKey).deskTopUps.add(absAmt);
                } else {
                    allOnlineTopUps = allOnlineTopUps.add(absAmt);
                }
            }
        }

        for (WalletTransaction tx : filteredTxs) {
            LocalDate day = tx.getCreatedAt().toLocalDate();
            LocalDate weekStart = day.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            String monthKey = day.toString().substring(0, 7);
            activeWeeks.add(weekStart);
            activeMonths.add(monthKey);
            BigDecimal absAmt = tx.getAmount().abs();

            if (tx.getType() == TransactionType.MEMBERSHIP_PURCHASE) {
                filteredGrand.passSales = filteredGrand.passSales.add(absAmt);
                filteredClass.passCount++;
                byDay.computeIfAbsent(day, k -> new PeriodBucket()).passSales =
                        byDay.get(day).passSales.add(absAmt);
            } else if (tx.getType() == TransactionType.TOPUP) {
                String method = tx.getPaymentMethod() != null ? tx.getPaymentMethod().trim().toUpperCase() : "";
                if (DESK_METHODS.contains(method)) {
                    filteredGrand.deskTopUps = filteredGrand.deskTopUps.add(absAmt);
                    byDay.computeIfAbsent(day, k -> new PeriodBucket()).deskTopUps =
                            byDay.get(day).deskTopUps.add(absAmt);
                } else {
                    filteredOnlineTopUps = filteredOnlineTopUps.add(absAmt);
                }
            }
        }

        List<SheetSpec> sheets = List.of(
                buildOverviewSheet(
                        filter,
                        filteredGrand, allGrand,
                        filteredClass, allClass,
                        upcomingConfirmed, cancelledOrNoShow,
                        allUpcoming, allCancelledOrNoShow,
                        filteredOnlineTopUps, allOnlineTopUps
                ),
                buildDurationSheet(byDuration),
                buildDailySheet(byDay),
                buildWeeklySheet(allByWeek, activeWeeks, filter),
                buildMonthlySheet(allByMonth, activeMonths, filter),
                buildAllTimeSheet(allGrand, allClass, allByPayment),
                buildEntriesSheet(filteredBookings)
        );

        try {
            return writeXlsxZip(sheets);
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to build Excel workbook", ex);
        }
    }

    private void accumulateBooking(
            PeriodBucket bucket,
            boolean entered,
            int players,
            BigDecimal finalPrice,
            BigDecimal refundAmt,
            BigDecimal netEarned) {
        bucket.bookings++;
        if (entered) {
            bucket.enteredSessions++;
            bucket.personsEntered += players;
        }
        bucket.allBookedPersons += players;
        bucket.grossBilled = bucket.grossBilled.add(finalPrice);
        bucket.refunded = bucket.refunded.add(refundAmt);
        bucket.netBookingEarned = bucket.netBookingEarned.add(netEarned);
    }

    private void accumulateClassification(
            ClassificationTotals ct,
            StationType type,
            BigDecimal gross,
            BigDecimal refund,
            BigDecimal net) {
        switch (type) {
            case PC -> {
                ct.pcCount++;
                ct.pcGross = ct.pcGross.add(gross);
                ct.pcRefunded = ct.pcRefunded.add(refund);
                ct.pcNet = ct.pcNet.add(net);
            }
            case PS5 -> {
                ct.ps5Count++;
                ct.ps5Gross = ct.ps5Gross.add(gross);
                ct.ps5Refunded = ct.ps5Refunded.add(refund);
                ct.ps5Net = ct.ps5Net.add(net);
            }
            case VR -> {
                ct.vrCount++;
                ct.vrGross = ct.vrGross.add(gross);
                ct.vrRefunded = ct.vrRefunded.add(refund);
                ct.vrNet = ct.vrNet.add(net);
            }
        }
    }

    private SheetSpec buildOverviewSheet(
            ReportFilter filter,
            PeriodBucket grand,
            PeriodBucket allGrand,
            ClassificationTotals fc,
            ClassificationTotals ac,
            int upcomingConfirmed,
            int cancelledOrNoShow,
            int allUpcoming,
            int allCancelledOrNoShow,
            BigDecimal onlineTopUps,
            BigDecimal allOnlineTopUps) {
        String sheetName = "Overview";
        List<List<CellVal>> rows = new ArrayList<>();
        String nowStr = arenaClock.now().format(DATE_TIME_FMT) + " IST";

        rows.add(List.of(
                CellVal.header("NexusPlay Arena Report — Overview"),
                CellVal.header("Selected Filter"),
                CellVal.header("All-Time Arena Total")
        ));
        rows.add(List.of(CellVal.bold("Report Filter"), CellVal.text(filter.label()), CellVal.text("All Recorded History")));
        rows.add(List.of(CellVal.text("Generated At (IST)"), CellVal.text(nowStr), CellVal.text(nowStr)));
        rows.add(List.of(CellVal.bold("Total Bookings Recorded"), CellVal.integer(grand.bookings), CellVal.integer(allGrand.bookings)));
        rows.add(List.of(CellVal.text("Entered Sessions (Active / Completed)"), CellVal.integer(grand.enteredSessions), CellVal.integer(allGrand.enteredSessions)));
        rows.add(List.of(CellVal.text("Upcoming Sessions (Confirmed)"), CellVal.integer(upcomingConfirmed), CellVal.integer(allUpcoming)));
        rows.add(List.of(CellVal.text("Cancelled / No-Show Sessions"), CellVal.integer(cancelledOrNoShow), CellVal.integer(allCancelledOrNoShow)));
        rows.add(List.of(CellVal.bold("Total Persons Entered"), CellVal.integer(grand.personsEntered), CellVal.integer(allGrand.personsEntered)));
        rows.add(List.of(CellVal.text("Gross Booking Amount"), CellVal.currency(grand.grossBilled), CellVal.currency(allGrand.grossBilled)));
        rows.add(List.of(CellVal.text("Total Refunds Issued"), CellVal.currency(grand.refunded), CellVal.currency(allGrand.refunded)));
        rows.add(List.of(CellVal.bold("Net Booking Revenue Earned"), CellVal.currency(grand.netBookingEarned), CellVal.currency(allGrand.netBookingEarned)));
        rows.add(List.of(CellVal.text("Café Snacks & Drinks Revenue"), CellVal.currency(grand.cafeSales), CellVal.currency(allGrand.cafeSales)));
        rows.add(List.of(CellVal.text("NexusPass Membership Sales"), CellVal.currency(grand.passSales), CellVal.currency(allGrand.passSales)));
        rows.add(List.of(CellVal.bold("Total Earned (Bookings + Café + Pass)"), CellVal.currency(grand.totalEarned()), CellVal.currency(allGrand.totalEarned())));
        rows.add(List.of(CellVal.text("Counter Desk Wallet Top-Ups"), CellVal.currency(grand.deskTopUps), CellVal.currency(allGrand.deskTopUps)));
        rows.add(List.of(CellVal.text("Online Wallet Top-Ups (Razorpay/Stripe)"), CellVal.currency(onlineTopUps), CellVal.currency(allOnlineTopUps)));

        // Spacer + Revenue Classification Table
        rows.add(List.of(CellVal.text(""), CellVal.text(""), CellVal.text("")));
        int classHeaderRow = rows.size() + 1;
        rows.add(List.of(
                CellVal.header("Revenue Classification Stream"),
                CellVal.header("Filtered Revenue"),
                CellVal.header("All-Time Revenue")
        ));

        int classStartRow = rows.size() + 1;
        List<String> cats = List.of(
                "PC Stations (Net)",
                "PS5 Stations (Net)",
                "VR Stations (Net)",
                "Cafe Snacks & Drinks",
                "NexusPass Memberships"
        );
        List<BigDecimal> filteredVals = List.of(fc.pcNet, fc.ps5Net, fc.vrNet, grand.cafeSales, grand.passSales);
        List<BigDecimal> allVals = List.of(ac.pcNet, ac.ps5Net, ac.vrNet, allGrand.cafeSales, allGrand.passSales);

        for (int i = 0; i < cats.size(); i++) {
            rows.add(List.of(
                    CellVal.bold(cats.get(i)),
                    CellVal.currency(filteredVals.get(i)),
                    CellVal.currency(allVals.get(i))
            ));
        }
        int classEndRow = rows.size();

        String catRef = sheetRange(sheetName, "A", classStartRow, classEndRow);
        ChartSpec pieChart = new ChartSpec(
                "Revenue Classification Share (" + filter.period() + ")",
                true,
                4, 0, 11, 18,
                catRef,
                cats,
                List.of(new ChartSeriesSpec(
                        "Filtered Revenue",
                        sheetCell(sheetName, "B", classHeaderRow),
                        sheetRange(sheetName, "B", classStartRow, classEndRow),
                        "4F46E5",
                        filteredVals
                ))
        );
        ChartSpec compareBarChart = new ChartSpec(
                "Revenue Classification: Filtered vs All-Time (INR)",
                false,
                4, 19, 11, 36,
                catRef,
                cats,
                List.of(
                        new ChartSeriesSpec(
                                "Filtered Revenue",
                                sheetCell(sheetName, "B", classHeaderRow),
                                sheetRange(sheetName, "B", classStartRow, classEndRow),
                                "4F46E5",
                                filteredVals
                        ),
                        new ChartSeriesSpec(
                                "All-Time Revenue",
                                sheetCell(sheetName, "C", classHeaderRow),
                                sheetRange(sheetName, "C", classStartRow, classEndRow),
                                "10B981",
                                allVals
                        )
                )
        );

        return new SheetSpec(sheetName, List.of(42, 26, 26), rows, List.of(pieChart, compareBarChart));
    }

    private SheetSpec buildDurationSheet(Map<Integer, DurationBucket> byDuration) {
        String sheetName = "By Duration";
        List<List<CellVal>> rows = new ArrayList<>();
        rows.add(List.of(
                CellVal.header("Slot Duration"),
                CellVal.header("Duration (Mins)"),
                CellVal.header("Total Bookings"),
                CellVal.header("Entered Sessions"),
                CellVal.header("Persons Entered"),
                CellVal.header("Play Hours"),
                CellVal.header("Gross Billed"),
                CellVal.header("Refunded"),
                CellVal.header("Net Booking Revenue")
        ));
        List<String> cats = new ArrayList<>();
        List<BigDecimal> netVals = new ArrayList<>();
        int startRow = 2;

        if (byDuration.isEmpty()) {
            rows.add(List.of(
                    CellVal.text("No bookings"), CellVal.integer(0), CellVal.integer(0),
                    CellVal.integer(0), CellVal.integer(0), CellVal.text("0.0 hrs"),
                    CellVal.currency(BigDecimal.ZERO), CellVal.currency(BigDecimal.ZERO), CellVal.currency(BigDecimal.ZERO)
            ));
            cats.add("No bookings");
            netVals.add(BigDecimal.ZERO);
        } else {
            for (Map.Entry<Integer, DurationBucket> e : byDuration.entrySet()) {
                int mins = e.getKey();
                String label = mins < 60 ? mins + " mins"
                        : (mins % 60 == 0 ? (mins / 60) + " hr" + (mins > 60 ? "s" : "") : (mins / 60.0) + " hrs");
                DurationBucket b = e.getValue();
                rows.add(List.of(
                        CellVal.text(label),
                        CellVal.integer(mins),
                        CellVal.integer(b.bookings),
                        CellVal.integer(b.enteredSessions),
                        CellVal.integer(b.personsEntered),
                        CellVal.text(String.format(Locale.US, "%.1f hrs", b.playMinutes / 60.0)),
                        CellVal.currency(b.grossBilled),
                        CellVal.currency(b.refunded),
                        CellVal.currency(b.netBookingEarned)
                ));
                cats.add(label);
                netVals.add(b.netBookingEarned);
            }
        }
        int endRow = rows.size();
        ChartSpec durationChart = new ChartSpec(
                "Net Booking Revenue by Slot Duration (INR)",
                false,
                1, endRow + 1, 8, endRow + 18,
                sheetRange(sheetName, "A", startRow, endRow),
                cats,
                List.of(new ChartSeriesSpec(
                        "Net Booking Revenue",
                        sheetCell(sheetName, "I", 1),
                        sheetRange(sheetName, "I", startRow, endRow),
                        "10B981",
                        netVals
                ))
        );
        return new SheetSpec(sheetName, List.of(16, 16, 15, 17, 16, 13, 15, 14, 21), rows, List.of(durationChart));
    }

    private SheetSpec buildDailySheet(Map<LocalDate, PeriodBucket> byDay) {
        String sheetName = "Per Day";
        List<List<CellVal>> rows = new ArrayList<>();
        rows.add(List.of(
                CellVal.header("Date (IST)"),
                CellVal.header("Total Bookings"),
                CellVal.header("Entered Sessions"),
                CellVal.header("Persons Entered"),
                CellVal.header("All Booked Persons"),
                CellVal.header("Gross Billed"),
                CellVal.header("Refunded"),
                CellVal.header("Net Booking Earned"),
                CellVal.header("Cafe Snacks"),
                CellVal.header("Pass Sales"),
                CellVal.header("Total Earned"),
                CellVal.header("Desk Top-Ups")
        ));
        List<String> cats = new ArrayList<>();
        List<BigDecimal> netBookingVals = new ArrayList<>();
        List<BigDecimal> cafeVals = new ArrayList<>();
        List<BigDecimal> passVals = new ArrayList<>();
        List<BigDecimal> totalVals = new ArrayList<>();
        int startRow = 2;

        if (byDay.isEmpty()) {
            String todayStr = arenaClock.today().toString();
            rows.add(List.of(
                    CellVal.text(todayStr), CellVal.integer(0), CellVal.integer(0), CellVal.integer(0), CellVal.integer(0),
                    CellVal.currency(BigDecimal.ZERO), CellVal.currency(BigDecimal.ZERO), CellVal.currency(BigDecimal.ZERO),
                    CellVal.currency(BigDecimal.ZERO), CellVal.currency(BigDecimal.ZERO), CellVal.currency(BigDecimal.ZERO),
                    CellVal.currency(BigDecimal.ZERO)
            ));
            cats.add(todayStr);
            netBookingVals.add(BigDecimal.ZERO);
            cafeVals.add(BigDecimal.ZERO);
            passVals.add(BigDecimal.ZERO);
            totalVals.add(BigDecimal.ZERO);
        } else {
            for (Map.Entry<LocalDate, PeriodBucket> e : byDay.entrySet()) {
                PeriodBucket b = e.getValue();
                String label = e.getKey().toString();
                rows.add(List.of(
                        CellVal.text(label),
                        CellVal.integer(b.bookings),
                        CellVal.integer(b.enteredSessions),
                        CellVal.integer(b.personsEntered),
                        CellVal.integer(b.allBookedPersons),
                        CellVal.currency(b.grossBilled),
                        CellVal.currency(b.refunded),
                        CellVal.currency(b.netBookingEarned),
                        CellVal.currency(b.cafeSales),
                        CellVal.currency(b.passSales),
                        CellVal.currency(b.totalEarned()),
                        CellVal.currency(b.deskTopUps)
                ));
                cats.add(label);
                netBookingVals.add(b.netBookingEarned);
                cafeVals.add(b.cafeSales);
                passVals.add(b.passSales);
                totalVals.add(b.totalEarned());
            }
        }
        int endRow = rows.size();
        ChartSpec dailyChart = new ChartSpec(
                "Daily Revenue Classification Trend (INR)",
                false,
                13, 0, 21, 18,
                sheetRange(sheetName, "A", startRow, endRow),
                cats,
                List.of(
                        new ChartSeriesSpec("Net Booking Earned", sheetCell(sheetName, "H", 1), sheetRange(sheetName, "H", startRow, endRow), "4F46E5", netBookingVals),
                        new ChartSeriesSpec("Cafe Snacks", sheetCell(sheetName, "I", 1), sheetRange(sheetName, "I", startRow, endRow), "F59E0B", cafeVals),
                        new ChartSeriesSpec("Pass Sales", sheetCell(sheetName, "J", 1), sheetRange(sheetName, "J", startRow, endRow), "10B981", passVals),
                        new ChartSeriesSpec("Total Earned", sheetCell(sheetName, "K", 1), sheetRange(sheetName, "K", startRow, endRow), "0EA5E9", totalVals)
                )
        );
        return new SheetSpec(sheetName, List.of(15, 15, 17, 16, 19, 15, 14, 20, 15, 14, 16, 15), rows, List.of(dailyChart));
    }

    private SheetSpec buildWeeklySheet(
            Map<LocalDate, PeriodBucket> allByWeek,
            Set<LocalDate> activeWeeks,
            ReportFilter filter) {
        String sheetName = "Per Week";
        List<List<CellVal>> rows = new ArrayList<>();
        rows.add(List.of(
                CellVal.header("Week Starting (Mon)"),
                CellVal.header("Week Ending (Sun)"),
                CellVal.header("ISO Week"),
                CellVal.header("Scope"),
                CellVal.header("Total Bookings"),
                CellVal.header("Entered Sessions"),
                CellVal.header("Persons Entered"),
                CellVal.header("All Booked Persons"),
                CellVal.header("Gross Billed"),
                CellVal.header("Refunded"),
                CellVal.header("Net Booking Earned"),
                CellVal.header("Cafe Snacks"),
                CellVal.header("Pass Sales"),
                CellVal.header("Total Earned"),
                CellVal.header("Desk Top-Ups")
        ));
        WeekFields wf = WeekFields.ISO;
        List<String> cats = new ArrayList<>();
        List<BigDecimal> netBookingVals = new ArrayList<>();
        List<BigDecimal> cafeVals = new ArrayList<>();
        List<BigDecimal> passVals = new ArrayList<>();
        List<BigDecimal> totalVals = new ArrayList<>();
        int startRow = 2;

        if (allByWeek.isEmpty()) {
            LocalDate start = arenaClock.today().with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            String isoWeek = start.get(wf.weekBasedYear()) + "-W" + String.format("%02d", start.get(wf.weekOfWeekBasedYear()));
            rows.add(List.of(
                    CellVal.text(start.toString()), CellVal.text(start.plusDays(6).toString()), CellVal.text(isoWeek),
                    CellVal.text("No Records"), CellVal.integer(0), CellVal.integer(0), CellVal.integer(0), CellVal.integer(0),
                    CellVal.currency(BigDecimal.ZERO), CellVal.currency(BigDecimal.ZERO), CellVal.currency(BigDecimal.ZERO),
                    CellVal.currency(BigDecimal.ZERO), CellVal.currency(BigDecimal.ZERO), CellVal.currency(BigDecimal.ZERO),
                    CellVal.currency(BigDecimal.ZERO)
            ));
            cats.add(isoWeek);
            netBookingVals.add(BigDecimal.ZERO);
            cafeVals.add(BigDecimal.ZERO);
            passVals.add(BigDecimal.ZERO);
            totalVals.add(BigDecimal.ZERO);
        } else {
            for (Map.Entry<LocalDate, PeriodBucket> e : allByWeek.entrySet()) {
                LocalDate start = e.getKey();
                LocalDate end = start.plusDays(6);
                String isoWeek = start.get(wf.weekBasedYear()) + "-W" + String.format("%02d", start.get(wf.weekOfWeekBasedYear()));
                String scope = "ALL".equals(filter.period()) || activeWeeks.contains(start) ? "In Filter" : "All History";
                PeriodBucket b = e.getValue();
                rows.add(List.of(
                        CellVal.text(start.toString()),
                        CellVal.text(end.toString()),
                        CellVal.text(isoWeek),
                        CellVal.text(scope),
                        CellVal.integer(b.bookings),
                        CellVal.integer(b.enteredSessions),
                        CellVal.integer(b.personsEntered),
                        CellVal.integer(b.allBookedPersons),
                        CellVal.currency(b.grossBilled),
                        CellVal.currency(b.refunded),
                        CellVal.currency(b.netBookingEarned),
                        CellVal.currency(b.cafeSales),
                        CellVal.currency(b.passSales),
                        CellVal.currency(b.totalEarned()),
                        CellVal.currency(b.deskTopUps)
                ));
                cats.add(isoWeek);
                netBookingVals.add(b.netBookingEarned);
                cafeVals.add(b.cafeSales);
                passVals.add(b.passSales);
                totalVals.add(b.totalEarned());
            }
        }
        int endRow = rows.size();
        ChartSpec weeklyChart = new ChartSpec(
                "Weekly Revenue Classification (All Recorded Weeks)",
                false,
                16, 0, 24, 18,
                sheetRange(sheetName, "C", startRow, endRow),
                cats,
                List.of(
                        new ChartSeriesSpec("Net Booking Earned", sheetCell(sheetName, "K", 1), sheetRange(sheetName, "K", startRow, endRow), "4F46E5", netBookingVals),
                        new ChartSeriesSpec("Cafe Snacks", sheetCell(sheetName, "L", 1), sheetRange(sheetName, "L", startRow, endRow), "F59E0B", cafeVals),
                        new ChartSeriesSpec("Pass Sales", sheetCell(sheetName, "M", 1), sheetRange(sheetName, "M", startRow, endRow), "10B981", passVals),
                        new ChartSeriesSpec("Total Earned", sheetCell(sheetName, "N", 1), sheetRange(sheetName, "N", startRow, endRow), "0EA5E9", totalVals)
                )
        );
        return new SheetSpec(sheetName, List.of(19, 18, 12, 13, 15, 17, 16, 19, 15, 14, 20, 15, 14, 16, 15), rows, List.of(weeklyChart));
    }

    private SheetSpec buildMonthlySheet(
            Map<String, PeriodBucket> allByMonth,
            Set<String> activeMonths,
            ReportFilter filter) {
        String sheetName = "Per Month";
        List<List<CellVal>> rows = new ArrayList<>();
        rows.add(List.of(
                CellVal.header("Month"),
                CellVal.header("Month Key"),
                CellVal.header("Scope"),
                CellVal.header("Total Bookings"),
                CellVal.header("Entered Sessions"),
                CellVal.header("Persons Entered"),
                CellVal.header("All Booked Persons"),
                CellVal.header("Gross Billed"),
                CellVal.header("Refunded"),
                CellVal.header("Net Booking Earned"),
                CellVal.header("Cafe Snacks"),
                CellVal.header("Pass Sales"),
                CellVal.header("Total Earned"),
                CellVal.header("Desk Top-Ups")
        ));
        List<String> cats = new ArrayList<>();
        List<BigDecimal> netBookingVals = new ArrayList<>();
        List<BigDecimal> cafeVals = new ArrayList<>();
        List<BigDecimal> passVals = new ArrayList<>();
        List<BigDecimal> totalVals = new ArrayList<>();
        int startRow = 2;

        if (allByMonth.isEmpty()) {
            LocalDate first = arenaClock.today().withDayOfMonth(1);
            String label = first.format(MONTH_LABEL_FMT);
            String ym = first.toString().substring(0, 7);
            rows.add(List.of(
                    CellVal.text(label), CellVal.text(ym), CellVal.text("No Records"),
                    CellVal.integer(0), CellVal.integer(0), CellVal.integer(0), CellVal.integer(0),
                    CellVal.currency(BigDecimal.ZERO), CellVal.currency(BigDecimal.ZERO), CellVal.currency(BigDecimal.ZERO),
                    CellVal.currency(BigDecimal.ZERO), CellVal.currency(BigDecimal.ZERO), CellVal.currency(BigDecimal.ZERO),
                    CellVal.currency(BigDecimal.ZERO)
            ));
            cats.add(label);
            netBookingVals.add(BigDecimal.ZERO);
            cafeVals.add(BigDecimal.ZERO);
            passVals.add(BigDecimal.ZERO);
            totalVals.add(BigDecimal.ZERO);
        } else {
            for (Map.Entry<String, PeriodBucket> e : allByMonth.entrySet()) {
                LocalDate first = LocalDate.parse(e.getKey() + "-01");
                String label = first.format(MONTH_LABEL_FMT);
                String scope = "ALL".equals(filter.period()) || activeMonths.contains(e.getKey()) ? "In Filter" : "All History";
                PeriodBucket b = e.getValue();
                rows.add(List.of(
                        CellVal.text(label),
                        CellVal.text(e.getKey()),
                        CellVal.text(scope),
                        CellVal.integer(b.bookings),
                        CellVal.integer(b.enteredSessions),
                        CellVal.integer(b.personsEntered),
                        CellVal.integer(b.allBookedPersons),
                        CellVal.currency(b.grossBilled),
                        CellVal.currency(b.refunded),
                        CellVal.currency(b.netBookingEarned),
                        CellVal.currency(b.cafeSales),
                        CellVal.currency(b.passSales),
                        CellVal.currency(b.totalEarned()),
                        CellVal.currency(b.deskTopUps)
                ));
                cats.add(label);
                netBookingVals.add(b.netBookingEarned);
                cafeVals.add(b.cafeSales);
                passVals.add(b.passSales);
                totalVals.add(b.totalEarned());
            }
        }
        int endRow = rows.size();
        ChartSpec monthlyChart = new ChartSpec(
                "Monthly Revenue Classification (All Recorded Months)",
                false,
                15, 0, 23, 18,
                sheetRange(sheetName, "A", startRow, endRow),
                cats,
                List.of(
                        new ChartSeriesSpec("Net Booking Earned", sheetCell(sheetName, "J", 1), sheetRange(sheetName, "J", startRow, endRow), "4F46E5", netBookingVals),
                        new ChartSeriesSpec("Cafe Snacks", sheetCell(sheetName, "K", 1), sheetRange(sheetName, "K", startRow, endRow), "F59E0B", cafeVals),
                        new ChartSeriesSpec("Pass Sales", sheetCell(sheetName, "L", 1), sheetRange(sheetName, "L", startRow, endRow), "10B981", passVals),
                        new ChartSeriesSpec("Total Earned", sheetCell(sheetName, "M", 1), sheetRange(sheetName, "M", startRow, endRow), "0EA5E9", totalVals)
                )
        );
        return new SheetSpec(sheetName, List.of(18, 12, 13, 15, 17, 16, 19, 15, 14, 20, 15, 14, 16, 15), rows, List.of(monthlyChart));
    }

    private SheetSpec buildAllTimeSheet(
            PeriodBucket allGrand,
            ClassificationTotals ac,
            Map<String, PaymentBucket> allByPayment) {
        String sheetName = "All-Time Summary";
        List<List<CellVal>> rows = new ArrayList<>();
        rows.add(List.of(
                CellVal.header("Revenue Stream (All-Time)"),
                CellVal.header("Records"),
                CellVal.header("Gross Billed"),
                CellVal.header("Refunded"),
                CellVal.header("Net Revenue (INR)")
        ));

        int startRow = rows.size() + 1;
        List<String> cats = List.of(
                "PC Stations",
                "PS5 Stations",
                "VR Stations",
                "Cafe Snacks & Drinks",
                "NexusPass Memberships"
        );
        List<BigDecimal> netVals = List.of(ac.pcNet, ac.ps5Net, ac.vrNet, allGrand.cafeSales, allGrand.passSales);

        rows.add(List.of(CellVal.bold("PC Stations"), CellVal.integer(ac.pcCount), CellVal.currency(ac.pcGross), CellVal.currency(ac.pcRefunded), CellVal.currency(ac.pcNet)));
        rows.add(List.of(CellVal.bold("PS5 Stations"), CellVal.integer(ac.ps5Count), CellVal.currency(ac.ps5Gross), CellVal.currency(ac.ps5Refunded), CellVal.currency(ac.ps5Net)));
        rows.add(List.of(CellVal.bold("VR Stations"), CellVal.integer(ac.vrCount), CellVal.currency(ac.vrGross), CellVal.currency(ac.vrRefunded), CellVal.currency(ac.vrNet)));
        rows.add(List.of(CellVal.bold("Cafe Snacks & Drinks"), CellVal.integer(ac.cafeCount), CellVal.currency(allGrand.cafeSales), CellVal.currency(BigDecimal.ZERO), CellVal.currency(allGrand.cafeSales)));
        rows.add(List.of(CellVal.bold("NexusPass Memberships"), CellVal.integer(ac.passCount), CellVal.currency(allGrand.passSales), CellVal.currency(BigDecimal.ZERO), CellVal.currency(allGrand.passSales)));
        int endRow = rows.size();

        rows.add(List.of(
                CellVal.bold("GRAND TOTAL ALL-TIME EARNED"),
                CellVal.integer(allGrand.bookings + ac.cafeCount + ac.passCount),
                CellVal.currency(allGrand.grossBilled.add(allGrand.cafeSales).add(allGrand.passSales)),
                CellVal.currency(allGrand.refunded),
                CellVal.currency(allGrand.totalEarned())
        ));

        rows.add(List.of(CellVal.text(""), CellVal.text(""), CellVal.text(""), CellVal.text(""), CellVal.text("")));
        int payHeaderRow = rows.size() + 1;
        rows.add(List.of(
                CellVal.header("Payment Source (Bookings + Cafe)"),
                CellVal.header("Transactions"),
                CellVal.header("Net Collected"),
                CellVal.header("Notes"),
                CellVal.header("Share Basis")
        ));
        int payStartRow = rows.size() + 1;
        List<String> payCats = new ArrayList<>();
        List<BigDecimal> payVals = new ArrayList<>();
        if (allByPayment.isEmpty()) {
            rows.add(List.of(CellVal.text("No payments yet"), CellVal.integer(0), CellVal.currency(BigDecimal.ZERO), CellVal.text("All-Time"), CellVal.text("Active")));
            payCats.add("No payments yet");
            payVals.add(BigDecimal.ZERO);
        } else {
            for (Map.Entry<String, PaymentBucket> e : allByPayment.entrySet()) {
                rows.add(List.of(
                        CellVal.text(e.getKey()),
                        CellVal.integer(e.getValue().count),
                        CellVal.currency(e.getValue().amount),
                        CellVal.text("All-Time"),
                        CellVal.text("Verified")
                ));
                payCats.add(e.getKey());
                payVals.add(e.getValue().amount);
            }
        }
        int payEndRow = rows.size();

        ChartSpec streamPie = new ChartSpec(
                "All-Time Revenue Classification Share",
                true,
                6, 0, 13, 18,
                sheetRange(sheetName, "A", startRow, endRow),
                cats,
                List.of(new ChartSeriesSpec(
                        "All-Time Net Revenue",
                        sheetCell(sheetName, "E", 1),
                        sheetRange(sheetName, "E", startRow, endRow),
                        "4F46E5",
                        netVals
                ))
        );
        ChartSpec paymentBar = new ChartSpec(
                "All-Time Revenue by Payment Method (INR)",
                false,
                6, 19, 13, 36,
                sheetRange(sheetName, "A", payStartRow, payEndRow),
                payCats,
                List.of(new ChartSeriesSpec(
                        "Net Collected",
                        sheetCell(sheetName, "C", payHeaderRow),
                        sheetRange(sheetName, "C", payStartRow, payEndRow),
                        "0EA5E9",
                        payVals
                ))
        );

        return new SheetSpec(sheetName, List.of(34, 14, 18, 16, 20), rows, List.of(streamPie, paymentBar));
    }

    private SheetSpec buildEntriesSheet(List<Booking> bookings) {
        List<List<CellVal>> rows = new ArrayList<>();
        rows.add(List.of(
                CellVal.header("Booking ID"),
                CellVal.header("Date (IST)"),
                CellVal.header("Start Time"),
                CellVal.header("End Time"),
                CellVal.header("Station"),
                CellVal.header("Platform"),
                CellVal.header("Pass Code"),
                CellVal.header("Player / Walk-In Guest"),
                CellVal.header("Persons"),
                CellVal.header("Duration (m)"),
                CellVal.header("Payment Source"),
                CellVal.header("Status"),
                CellVal.header("Base Rate"),
                CellVal.header("Discount"),
                CellVal.header("Final Paid"),
                CellVal.header("Refunded"),
                CellVal.header("Net Earned")
        ));
        for (Booking b : bookings) {
            BigDecimal finalPrice = b.getFinalPrice() != null ? b.getFinalPrice() : BigDecimal.ZERO;
            BigDecimal refundAmt = b.getRefundedAmount();
            BigDecimal netEarned = finalPrice.subtract(refundAmt).max(BigDecimal.ZERO);
            String who = b.getGuestName() != null && !b.getGuestName().isBlank()
                    ? "Walk-In: " + b.getGuestName()
                    : b.getUser().getUsername();
            rows.add(List.of(
                    CellVal.integer(b.getId() != null ? b.getId().intValue() : 0),
                    CellVal.text(b.getStartTime().toLocalDate().toString()),
                    CellVal.text(b.getStartTime().format(DATE_TIME_FMT)),
                    CellVal.text(b.getEndTime().format(DATE_TIME_FMT)),
                    CellVal.text(b.getStation().getCode()),
                    CellVal.text(b.getStation().getType().name()),
                    CellVal.text(b.getCheckInCode()),
                    CellVal.text(who),
                    CellVal.integer(b.getPlayerCount()),
                    CellVal.integer(b.getDurationMinutes()),
                    CellVal.text(b.getPaymentSource()),
                    CellVal.text(b.getStatus().name()),
                    CellVal.currency(b.getBasePrice()),
                    CellVal.currency(b.getDiscountApplied()),
                    CellVal.currency(finalPrice),
                    CellVal.currency(refundAmt),
                    CellVal.currency(netEarned)
            ));
        }
        return new SheetSpec("All Bookings", List.of(12, 13, 21, 21, 10, 10, 12, 22, 9, 13, 15, 13, 12, 12, 13, 12, 13), rows, List.of());
    }

    private String sheetCell(String sheetName, String col, int row) {
        return "'" + sheetName.replace("'", "''") + "'!$" + col + "$" + row;
    }

    private String sheetRange(String sheetName, String col, int startRow, int endRow) {
        int safeEnd = Math.max(startRow, endRow);
        return "'" + sheetName.replace("'", "''") + "'!$" + col + "$" + startRow + ":$" + col + "$" + safeEnd;
    }

    // --- Most Played Analytics PDF Generator (pure JDK PDF 1.4) ---

    private static class StationStat {
        final String code;
        final String name;
        final StationType type;
        int totalBookings;
        int playedSessions;
        int playMinutes;
        int persons;
        BigDecimal netRevenue = BigDecimal.ZERO;

        StationStat(String code, String name, StationType type) {
            this.code = code;
            this.name = name;
            this.type = type;
        }
    }

    private static class CategoryStat {
        final StationType type;
        int sessions;
        int playMinutes;
        int persons;
        BigDecimal netRevenue = BigDecimal.ZERO;

        CategoryStat(StationType type) {
            this.type = type;
        }
    }

    public byte[] generateMostPlayedPdf() {
        return generateMostPlayedPdf("ALL", null, null, null);
    }

    public byte[] generateMostPlayedPdf(
            String rawPeriod,
            LocalDate customFrom,
            LocalDate customTo,
            Integer durationMinutes) {
        ReportFilter filter = resolveFilter(rawPeriod, customFrom, customTo, durationMinutes);
        List<Station> stations = stationRepository.findAllByOrderByCodeAsc();
        List<Booking> allBookings = bookingRepository.findAllByOrderByStartTimeDesc();
        List<WalletTransaction> allTxs = txRepository.findAllByOrderByCreatedAtDesc();
        List<SnackOrder> allSnackOrders = snackOrderRepository.findAllByOrderByCreatedAtDesc();

        List<Booking> bookings = allBookings.stream()
                .filter(b -> inDateRange(b.getStartTime().toLocalDate(), filter))
                .filter(b -> filter.durationMinutes() == null || b.getDurationMinutes() == filter.durationMinutes())
                .toList();

        Map<String, StationStat> stationStats = new LinkedHashMap<>();
        for (Station s : stations) {
            stationStats.put(s.getCode(), new StationStat(s.getCode(), s.getName(), s.getType()));
        }

        Map<StationType, CategoryStat> categoryStats = new EnumMap<>(StationType.class);
        for (StationType t : StationType.values()) {
            categoryStats.put(t, new CategoryStat(t));
        }

        Map<String, Integer> hourCounts = new LinkedHashMap<>();
        Map<Integer, Integer> durationCounts = new TreeMap<>();

        int totalValidSessions = 0;
        int totalPlayMinutes = 0;
        int totalPersons = 0;
        BigDecimal totalNetRevenue = BigDecimal.ZERO;

        for (Booking b : bookings) {
            Station st = b.getStation();
            StationStat ss = stationStats.computeIfAbsent(
                    st.getCode(), k -> new StationStat(st.getCode(), st.getName(), st.getType()));
            ss.totalBookings++;

            BigDecimal finalPrice = b.getFinalPrice() != null ? b.getFinalPrice() : BigDecimal.ZERO;
            BigDecimal net = finalPrice.subtract(b.getRefundedAmount()).max(BigDecimal.ZERO);
            ss.netRevenue = ss.netRevenue.add(net);
            totalNetRevenue = totalNetRevenue.add(net);

            boolean countsAsPlayed = b.getStatus() == BookingStatus.ACTIVE
                    || b.getStatus() == BookingStatus.COMPLETED
                    || b.getStatus() == BookingStatus.CONFIRMED;
            if (countsAsPlayed) {
                totalValidSessions++;
                totalPlayMinutes += b.getDurationMinutes();
                totalPersons += b.getPlayerCount();

                ss.playedSessions++;
                ss.playMinutes += b.getDurationMinutes();
                ss.persons += b.getPlayerCount();

                CategoryStat cs = categoryStats.get(st.getType());
                cs.sessions++;
                cs.playMinutes += b.getDurationMinutes();
                cs.persons += b.getPlayerCount();
                cs.netRevenue = cs.netRevenue.add(net);

                String hourBucket = b.getStartTime().withMinute(0).withSecond(0).withNano(0).format(HOUR_FMT);
                hourCounts.merge(hourBucket, 1, Integer::sum);
                durationCounts.merge(b.getDurationMinutes(), 1, Integer::sum);
            } else {
                CategoryStat cs = categoryStats.get(st.getType());
                cs.netRevenue = cs.netRevenue.add(net);
            }
        }

        List<StationStat> rankedStations = new ArrayList<>(stationStats.values());
        rankedStations.sort(Comparator
                .comparingInt((StationStat s) -> s.playMinutes).reversed()
                .thenComparing(Comparator.comparingInt((StationStat s) -> s.playedSessions).reversed())
                .thenComparing(s -> s.code));

        List<CategoryStat> rankedPlatforms = new ArrayList<>(categoryStats.values());
        rankedPlatforms.sort(Comparator
                .comparingInt((CategoryStat c) -> c.playMinutes).reversed()
                .thenComparing(Comparator.comparingInt((CategoryStat c) -> c.sessions).reversed())
                .thenComparing(c -> c.type.name()));

        List<Map.Entry<String, Integer>> peakHours = new ArrayList<>(hourCounts.entrySet());
        peakHours.sort(Map.Entry.<String, Integer>comparingByValue().reversed());

        List<Map.Entry<Integer, Integer>> topDurations = new ArrayList<>(durationCounts.entrySet());
        topDurations.sort(Map.Entry.<Integer, Integer>comparingByValue().reversed());

        StationStat topStation = rankedStations.isEmpty() ? null : rankedStations.get(0);
        CategoryStat topPlatform = rankedPlatforms.isEmpty() ? null : rankedPlatforms.get(0);
        String topStationText = topStation != null && topStation.playedSessions > 0
                ? truncate(topStation.code + " - " + topStation.name, 30)
                : "No sessions yet";
        String topPlatformText = topPlatform != null && topPlatform.sessions > 0
                ? topPlatform.type.name() + " (" + String.format(Locale.US, "%.1f hrs", topPlatform.playMinutes / 60.0) + ")"
                : "No sessions yet";
        String topHourText = peakHours.isEmpty()
                ? "No sessions yet"
                : peakHours.get(0).getKey() + " (" + peakHours.get(0).getValue() + " bookings)";
        String topDurText = topDurations.isEmpty()
                ? "No sessions yet"
                : topDurations.get(0).getKey() + " mins (" + topDurations.get(0).getValue() + "x)";

        StringBuilder stream = new StringBuilder();
        // Top Header Banner (A4 = 595 x 842, margins x=36..559, width=523)
        stream.append("0.118 0.106 0.294 rg 0 766 595 76 re f\n");
        pdfText(stream, "F2", 17, 1.0, 1.0, 1.0, 36, 809, "NexusPlay Arena - What Is Played Most Report");
        pdfText(stream, "F1", 9.5, 0.78, 0.82, 0.99, 36, 789,
                truncate("Filter: " + filter.label() + "   |   Generated: " + arenaClock.now().format(DATE_TIME_FMT) + " IST", 95));

        // Executive Summary 2-Column Card (y=666..750, height=84)
        stream.append("0.945 0.961 0.984 rg 36 666 523 84 re f\n");
        stream.append("0.796 0.835 0.882 RG 0.8 w 36 666 523 84 re S\n");
        pdfText(stream, "F2", 10, 0.118, 0.106, 0.294, 48, 734, "ARENA PLAY SUMMARY (ACTIVE / COMPLETED / CONFIRMED)");

        // Left summary column (x=48)
        pdfText(stream, "F2", 9, 0.28, 0.33, 0.41, 48, 714, "Most Played Rig:");
        pdfText(stream, "F1", 9, 0.06, 0.09, 0.16, 145, 714, topStationText);
        pdfText(stream, "F2", 9, 0.28, 0.33, 0.41, 48, 697, "Top Platform:");
        pdfText(stream, "F1", 9, 0.06, 0.09, 0.16, 145, 697, topPlatformText);
        pdfText(stream, "F2", 9, 0.28, 0.33, 0.41, 48, 680, "Peak Slot Hour:");
        pdfText(stream, "F1", 9, 0.06, 0.09, 0.16, 145, 680, topHourText);

        // Right summary column (x=312)
        pdfText(stream, "F2", 9, 0.28, 0.33, 0.41, 312, 714, "Total Play Hours:");
        pdfText(stream, "F1", 9, 0.06, 0.09, 0.16, 412, 714, String.format(Locale.US, "%.1f hrs (%d sess)", totalPlayMinutes / 60.0, totalValidSessions));
        pdfText(stream, "F2", 9, 0.28, 0.33, 0.41, 312, 697, "Top Duration:");
        pdfText(stream, "F1", 9, 0.06, 0.09, 0.16, 412, 697, topDurText);
        pdfText(stream, "F2", 9, 0.28, 0.33, 0.41, 312, 680, "Players / Net:");
        pdfText(stream, "F1", 9, 0.06, 0.09, 0.16, 412, 680, totalPersons + "p  |  Rs. " + formatMoney(totalNetRevenue));

        // Section 1: Most Played Stations / Rigs Ranked (explicit column X positions, identical F2/F1 alignment)
        double y = 642;
        pdfText(stream, "F2", 11.5, 0.118, 0.106, 0.294, 36, y, "1. Most Played Stations & Rigs (Ranked by Play Hours)");
        y -= 18;
        stream.append("0.118 0.106 0.294 rg 36 ").append(fmt(y - 5)).append(" 523 19 re f\n");
        pdfText(stream, "F2", 8.5, 1.0, 1.0, 1.0, 44,  y, "Rank");
        pdfText(stream, "F2", 8.5, 1.0, 1.0, 1.0, 78,  y, "Station");
        pdfText(stream, "F2", 8.5, 1.0, 1.0, 1.0, 224, y, "Type");
        pdfText(stream, "F2", 8.5, 1.0, 1.0, 1.0, 264, y, "Sess");
        pdfText(stream, "F2", 8.5, 1.0, 1.0, 1.0, 302, y, "Hours");
        pdfText(stream, "F2", 8.5, 1.0, 1.0, 1.0, 344, y, "Players");
        pdfText(stream, "F2", 8.5, 1.0, 1.0, 1.0, 392, y, "Share & Activity");
        pdfText(stream, "F2", 8.5, 1.0, 1.0, 1.0, 492, y, "Net Earned");
        y -= 19;

        int maxMinutes = Math.max(1, rankedStations.stream().mapToInt(s -> s.playMinutes).max().orElse(1));
        int rank = 1;
        for (StationStat s : rankedStations) {
            if (y < 300) break;
            if (rank % 2 == 0) {
                stream.append("0.968 0.976 0.988 rg 36 ").append(fmt(y - 5)).append(" 523 17 re f\n");
            }
            stream.append("0.886 0.910 0.941 RG 0.4 w 36 ").append(fmt(y - 5)).append(" m 559 ").append(fmt(y - 5)).append(" l S\n");

            String hrsStr = String.format(Locale.US, "%.1fh", s.playMinutes / 60.0);
            String shareStr = totalPlayMinutes > 0
                    ? String.format(Locale.US, "%.0f%%", (s.playMinutes * 100.0) / totalPlayMinutes)
                    : "0%";

            pdfText(stream, "F2", 8.5, 0.15, 0.18, 0.25, 44,  y, "#" + rank);
            pdfText(stream, "F1", 8.5, 0.06, 0.09, 0.16, 78,  y, truncate(s.code + " - " + s.name, 26));
            pdfText(stream, "F1", 8.5, 0.28, 0.33, 0.41, 224, y, s.type.name());
            pdfText(stream, "F1", 8.5, 0.06, 0.09, 0.16, 264, y, String.valueOf(s.playedSessions));
            pdfText(stream, "F1", 8.5, 0.06, 0.09, 0.16, 302, y, hrsStr);
            pdfText(stream, "F1", 8.5, 0.06, 0.09, 0.16, 344, y, String.valueOf(s.persons));
            pdfText(stream, "F1", 8.2, 0.28, 0.33, 0.41, 392, y, shareStr);

            // Track background bar + active fill cleanly in dedicated x=422..478 column
            stream.append("0.886 0.910 0.941 rg 422 ").append(fmt(y + 1)).append(" 56 5 re f\n");
            if (s.playMinutes > 0) {
                double barW = Math.max(4.0, (s.playMinutes * 56.0) / maxMinutes);
                stream.append("0.310 0.275 0.898 rg 422 ").append(fmt(y + 1)).append(" ")
                        .append(fmt(barW)).append(" 5 re f\n");
            }
            pdfText(stream, "F1", 8.5, 0.06, 0.09, 0.16, 492, y, "Rs. " + formatMoney(s.netRevenue));
            y -= 18;
            rank++;
        }

        // Section 2: Most Played Platforms (PC vs PS5 vs VR) + Vector Donut Pie Chart
        y -= 14;
        pdfText(stream, "F2", 11.5, 0.118, 0.106, 0.294, 36, y, "2. Most Played Platforms (PC vs PS5 vs VR)");
        y -= 18;

        double section2TopY = y;
        // Left table (x=36..372, width=336)
        stream.append("0.118 0.106 0.294 rg 36 ").append(fmt(y - 5)).append(" 336 19 re f\n");
        pdfText(stream, "F2", 8.3, 1.0, 1.0, 1.0, 44,  y, "Platform");
        pdfText(stream, "F2", 8.3, 1.0, 1.0, 1.0, 110, y, "Sess");
        pdfText(stream, "F2", 8.3, 1.0, 1.0, 1.0, 148, y, "Hours");
        pdfText(stream, "F2", 8.3, 1.0, 1.0, 1.0, 198, y, "Players");
        pdfText(stream, "F2", 8.3, 1.0, 1.0, 1.0, 246, y, "Share");
        pdfText(stream, "F2", 8.3, 1.0, 1.0, 1.0, 294, y, "Net Earned");
        y -= 20;

        int catIdx = 0;
        for (CategoryStat c : rankedPlatforms) {
            if (catIdx % 2 == 1) {
                stream.append("0.968 0.976 0.988 rg 36 ").append(fmt(y - 6)).append(" 336 19 re f\n");
            }
            stream.append("0.886 0.910 0.941 RG 0.4 w 36 ").append(fmt(y - 6)).append(" m 372 ").append(fmt(y - 6)).append(" l S\n");

            double[] colRgb = platformColor(c.type);
            stream.append(fmt(colRgb[0])).append(" ").append(fmt(colRgb[1])).append(" ").append(fmt(colRgb[2]))
                    .append(" rg 44 ").append(fmt(y - 1)).append(" 8 8 re f\n");

            String share = totalPlayMinutes > 0
                    ? String.format(Locale.US, "%.1f%%", (c.playMinutes * 100.0) / totalPlayMinutes)
                    : "0.0%";
            pdfText(stream, "F2", 8.5, 0.15, 0.18, 0.25, 57,  y, c.type.name());
            pdfText(stream, "F1", 8.5, 0.06, 0.09, 0.16, 110, y, String.valueOf(c.sessions));
            pdfText(stream, "F1", 8.5, 0.06, 0.09, 0.16, 148, y, String.format(Locale.US, "%.1fh", c.playMinutes / 60.0));
            pdfText(stream, "F1", 8.5, 0.06, 0.09, 0.16, 198, y, String.valueOf(c.persons));
            pdfText(stream, "F1", 8.5, 0.06, 0.09, 0.16, 246, y, share);
            pdfText(stream, "F1", 8.5, 0.06, 0.09, 0.16, 294, y, "Rs. " + formatMoney(c.netRevenue));
            y -= 20;
            catIdx++;
        }

        // Right card: Platform Share Vector Pie/Donut Chart (x=384..559, y=chartBottom..section2TopY+14)
        double chartBottomY = Math.min(y - 22, section2TopY - 112);
        double chartHeight = (section2TopY + 14) - chartBottomY;
        stream.append("0.972 0.980 0.992 rg 384 ").append(fmt(chartBottomY)).append(" 175 ").append(fmt(chartHeight)).append(" re f\n");
        stream.append("0.820 0.855 0.902 RG 0.6 w 384 ").append(fmt(chartBottomY)).append(" 175 ").append(fmt(chartHeight)).append(" re S\n");
        pdfText(stream, "F2", 8.2, 0.118, 0.106, 0.294, 412, section2TopY + 1, "Platform Hour Share");

        double pieCx = 471.5;
        double pieCy = chartBottomY + (chartHeight - 16) / 2.0 + 4.0;
        double pieR = 34.0;
        if (totalPlayMinutes <= 0) {
            drawPieWedge(stream, pieCx, pieCy, pieR, 0.0, 360.0, new double[]{0.82, 0.85, 0.90});
        } else {
            double startDeg = 0.0;
            for (CategoryStat c : rankedPlatforms) {
                if (c.playMinutes <= 0) continue;
                double sweepDeg = (c.playMinutes * 360.0) / totalPlayMinutes;
                drawPieWedge(stream, pieCx, pieCy, pieR, startDeg, startDeg + sweepDeg, platformColor(c.type));
                startDeg += sweepDeg;
            }
            // Crisp white slice dividers if >= 2 active platforms
            long activePlatforms = rankedPlatforms.stream().filter(c -> c.playMinutes > 0).count();
            if (activePlatforms > 1) {
                double divDeg = 0.0;
                stream.append("1 1 1 RG 1.2 w ");
                for (CategoryStat c : rankedPlatforms) {
                    if (c.playMinutes <= 0) continue;
                    double rad = Math.toRadians(90.0 - divDeg);
                    stream.append(fmt(pieCx)).append(" ").append(fmt(pieCy)).append(" m ")
                            .append(fmt(pieCx + pieR * Math.cos(rad))).append(" ")
                            .append(fmt(pieCy + pieR * Math.sin(rad))).append(" l S\n");
                    divDeg += (c.playMinutes * 360.0) / totalPlayMinutes;
                }
            }
        }
        // Inner white donut hole + centered total hours
        drawPieWedge(stream, pieCx, pieCy, 15.0, 0.0, 360.0, new double[]{1.0, 1.0, 1.0});
        String centerHours = String.format(Locale.US, "%.1fh", totalPlayMinutes / 60.0);
        pdfText(stream, "F2", 8.0, 0.118, 0.106, 0.294, pieCx - (centerHours.length() * 2.1), pieCy - 2.8, centerHours);

        // Compact color legend at bottom of pie card
        double legX = 392;
        double legY = chartBottomY + 8;
        for (CategoryStat c : rankedPlatforms) {
            double[] rgb = platformColor(c.type);
            int pctInt = totalPlayMinutes > 0 ? (int) Math.round((c.playMinutes * 100.0) / totalPlayMinutes) : 0;
            stream.append(fmt(rgb[0])).append(" ").append(fmt(rgb[1])).append(" ").append(fmt(rgb[2]))
                    .append(" rg ").append(fmt(legX)).append(" ").append(fmt(legY)).append(" 6 6 re f\n");
            pdfText(stream, "F1", 7.3, 0.15, 0.18, 0.25, legX + 8.5, legY + 0.5, c.type.name() + " " + pctInt + "%");
            legX += 56;
        }

        // Section 3: Peak Slot Hours & Popular Durations
        y = Math.min(y, chartBottomY) - 18;
        pdfText(stream, "F2", 11.5, 0.118, 0.106, 0.294, 36, y, "3. Peak Hours (IST) & Most Popular Session Durations");
        y -= 14;
        stream.append("0.972 0.980 0.992 rg 36 ").append(fmt(y - 36)).append(" 523 44 re f\n");
        stream.append("0.820 0.855 0.902 RG 0.6 w 36 ").append(fmt(y - 36)).append(" 523 44 re S\n");

        StringBuilder hrsSummary = new StringBuilder();
        if (peakHours.isEmpty()) {
            hrsSummary.append("No bookings recorded yet.");
        } else {
            int shown = 0;
            for (Map.Entry<String, Integer> e : peakHours) {
                if (shown >= 5) break;
                if (shown > 0) hrsSummary.append("  |  ");
                hrsSummary.append(e.getKey()).append(" (").append(e.getValue()).append(")");
                shown++;
            }
        }
        pdfText(stream, "F2", 8.8, 0.28, 0.33, 0.41, 46, y - 10, "Top Slot Hours:");
        pdfText(stream, "F1", 8.8, 0.06, 0.09, 0.16, 145, y - 10, truncate(hrsSummary.toString(), 80));

        StringBuilder durSummary = new StringBuilder();
        if (topDurations.isEmpty()) {
            durSummary.append("No bookings recorded yet.");
        } else {
            int shown = 0;
            for (Map.Entry<Integer, Integer> e : topDurations) {
                if (shown >= 5) break;
                if (shown > 0) durSummary.append("  |  ");
                durSummary.append(e.getKey()).append("m (").append(e.getValue()).append(" sess)");
                shown++;
            }
        }
        pdfText(stream, "F2", 8.8, 0.28, 0.33, 0.41, 46, y - 27, "Top Durations:");
        pdfText(stream, "F1", 8.8, 0.06, 0.09, 0.16, 145, y - 27, truncate(durSummary.toString(), 80));

        // Section 4: Featured Game Library Mapped to Active Platforms
        y -= 56;
        pdfText(stream, "F2", 11.5, 0.118, 0.106, 0.294, 36, y, "4. Flagship Pre-Installed Game Catalog by Platform");
        y -= 15;
        pdfText(stream, "F1", 8.5, 0.35, 0.38, 0.45, 36, y,
                "Note: Bookings reserve hardware rigs (PC, PS5, VR) rather than per-title telemetry. Pre-installed titles:");
        y -= 14;
        pdfText(stream, "F1", 8.8, 0.15, 0.18, 0.25, 42, y,
                "- PS5 & PC Rigs: Grand Theft Auto VI, God of War Ragnarok, Call of Duty: MW, Spider-Man, AC Shadows");
        y -= 13;
        pdfText(stream, "F1", 8.8, 0.15, 0.18, 0.25, 42, y,
                "- PS5 Exclusive: Marvel's Wolverine   |   VR Pods: Valve Index Room-Scale & Quest 3 PCVR Link");

        // Footer
        stream.append("0.886 0.910 0.941 RG 0.6 w 36 42 m 559 42 l S\n");
        pdfText(stream, "F1", 8, 0.45, 0.48, 0.55, 36, 28,
                "NexusPlay Esports Lounge (Chennai / IST)  |  Page 1 of 2  |  Valid Sessions Analyzed: " + totalValidSessions);

        String page2 = buildPdfRevenueCandlePage(filter, customFrom, customTo, durationMinutes, allBookings, allSnackOrders, allTxs);
        return buildMultiPagePdf(List.of(stream.toString(), page2));
    }

    private record PdfCandlePoint(
            String label,
            String rangeLabel,
            int sessions,
            double low,
            double open,
            double close,
            double high,
            double gross,
            double refunds,
            double bookingNet,
            double cafeAndPass) {}

    private PdfCandlePoint computePeriodCandle(
            String displayLabel,
            String rawPeriodKey,
            LocalDate customFrom,
            LocalDate customTo,
            Integer durationMinutes,
            List<Booking> allBookings,
            List<SnackOrder> allSnackOrders,
            List<WalletTransaction> allTxs) {
        ReportFilter pf = resolveFilter(rawPeriodKey, customFrom, customTo, durationMinutes);
        List<Booking> pb = allBookings.stream()
                .filter(b -> inDateRange(b.getStartTime().toLocalDate(), pf))
                .filter(b -> pf.durationMinutes() == null || b.getDurationMinutes() == pf.durationMinutes())
                .toList();
        List<SnackOrder> po = allSnackOrders.stream()
                .filter(o -> countsAsSnackRevenue(o) && inDateRange(o.getCreatedAt().toLocalDate(), pf))
                .toList();
        List<WalletTransaction> pt = allTxs.stream()
                .filter(tx -> tx.getType() == TransactionType.MEMBERSHIP_PURCHASE && inDateRange(tx.getCreatedAt().toLocalDate(), pf))
                .toList();

        double bookingGross = 0;
        double refunds = 0;
        double bookingNet = 0;
        double minNetTx = Double.MAX_VALUE;
        int validSess = 0;

        for (Booking b : pb) {
            if (b.getStatus() == BookingStatus.ACTIVE || b.getStatus() == BookingStatus.COMPLETED || b.getStatus() == BookingStatus.CONFIRMED) {
                validSess++;
            }
            double fp = b.getFinalPrice() != null ? b.getFinalPrice().doubleValue() : 0.0;
            double ref = b.getRefundedAmount() != null ? b.getRefundedAmount().doubleValue() : 0.0;
            double net = Math.max(0.0, fp - ref);
            bookingGross += fp;
            refunds += ref;
            bookingNet += net;
            if (net > 0 && net < minNetTx) minNetTx = net;
        }

        double cafeSales = po.stream()
                .mapToDouble(o -> o.getTotalAmount() != null ? o.getTotalAmount().doubleValue() : 0.0)
                .sum();
        double passSales = pt.stream()
                .mapToDouble(tx -> tx.getAmount() != null ? tx.getAmount().abs().doubleValue() : 0.0)
                .sum();

        double cafeAndPass = cafeSales + passSales;
        double totalNet = bookingNet + cafeAndPass;
        double grossAll = bookingGross + cafeAndPass;
        double lowVal = (minNetTx == Double.MAX_VALUE) ? 0.0 : Math.min(minNetTx, bookingNet);
        double openVal = bookingNet;
        double closeVal = totalNet;
        double highVal = Math.max(grossAll, closeVal);

        String rangeStr = pf.startDate() != null && pf.endDate() != null
                ? (pf.startDate().equals(pf.endDate()) ? pf.startDate().toString() : pf.startDate() + " -> " + pf.endDate())
                : "All Recorded History";

        return new PdfCandlePoint(
                displayLabel,
                rangeStr,
                validSess,
                lowVal,
                openVal,
                closeVal,
                highVal,
                grossAll,
                refunds,
                bookingNet,
                cafeAndPass
        );
    }

    private String buildPdfRevenueCandlePage(
            ReportFilter activeFilter,
            LocalDate customFrom,
            LocalDate customTo,
            Integer durationMinutes,
            List<Booking> allBookings,
            List<SnackOrder> allSnackOrders,
            List<WalletTransaction> allTxs) {
        LocalDate today = arenaClock.today();
        LocalDate effCustomFrom = customFrom != null ? customFrom : today.minusDays(6);
        LocalDate effCustomTo = customTo != null ? customTo : today;
        if (effCustomFrom.isAfter(effCustomTo)) {
            LocalDate tmp = effCustomFrom;
            effCustomFrom = effCustomTo;
            effCustomTo = tmp;
        }

        List<PdfCandlePoint> periodCandles = List.of(
                computePeriodCandle("Today", "TODAY", effCustomFrom, effCustomTo, durationMinutes, allBookings, allSnackOrders, allTxs),
                computePeriodCandle("Weekly", "WEEKLY", effCustomFrom, effCustomTo, durationMinutes, allBookings, allSnackOrders, allTxs),
                computePeriodCandle("Monthly", "MONTHLY", effCustomFrom, effCustomTo, durationMinutes, allBookings, allSnackOrders, allTxs),
                computePeriodCandle("Custom", "CUSTOM", effCustomFrom, effCustomTo, durationMinutes, allBookings, allSnackOrders, allTxs),
                computePeriodCandle("All-Time", "ALL", effCustomFrom, effCustomTo, durationMinutes, allBookings, allSnackOrders, allTxs)
        );

        // Daily OHLC Candles across Custom range (up to 10 most recent days in range, or last 7 days ending today)
        List<PdfCandlePoint> dailyCandles = new ArrayList<>();
        LocalDate endDay = "CUSTOM".equals(activeFilter.period()) ? effCustomTo : today;
        LocalDate startDay = "CUSTOM".equals(activeFilter.period()) ? effCustomFrom : endDay.minusDays(6);
        long totalDays = java.time.temporal.ChronoUnit.DAYS.between(startDay, endDay) + 1;
        if (totalDays > 10) {
            startDay = endDay.minusDays(9);
        }
        for (LocalDate d = startDay; !d.isAfter(endDay); d = d.plusDays(1)) {
            dailyCandles.add(computePeriodCandle(
                    d.toString().substring(5), // MM-dd
                    "CUSTOM",
                    d,
                    d,
                    durationMinutes,
                    allBookings,
                    allSnackOrders,
                    allTxs
            ));
        }

        StringBuilder p2 = new StringBuilder();
        // Header Banner
        p2.append("0.118 0.106 0.294 rg 0 766 595 76 re f\n");
        pdfText(p2, "F2", 17, 1.0, 1.0, 1.0, 36, 809, "NexusPlay Arena - Revenue Candle Bar Report");
        pdfText(p2, "F1", 9.5, 0.78, 0.82, 0.99, 36, 789,
                truncate("Periods: Today | Weekly | Monthly | Custom (" + effCustomFrom + " to " + effCustomTo + ") | All-Time"
                        + (durationMinutes != null ? "  [" + durationMinutes + "m]" : ""), 95));

        // Legend Strip
        p2.append("0.945 0.961 0.984 rg 36 736 523 22 re f\n");
        p2.append("0.796 0.835 0.882 RG 0.7 w 36 736 523 22 re S\n");
        p2.append("0.063 0.725 0.506 rg 44 743 8 8 re f\n");
        pdfText(p2, "F1", 8.0, 0.06, 0.09, 0.16, 56, 744, "Bullish Body (Net Booking -> Total Earned)");
        p2.append("0.957 0.247 0.369 rg 242 743 8 8 re f\n");
        pdfText(p2, "F1", 8.0, 0.06, 0.09, 0.16, 254, 744, "Refund Heavy (>20% refunded)");
        p2.append("0.20 0.25 0.35 RG 1.4 w 402 743 m 402 751 l S\n");
        pdfText(p2, "F1", 8.0, 0.06, 0.09, 0.16, 408, 744, "Wick: Min Tx Low .. Gross High");

        // Chart 1: Today | Weekly | Monthly | Custom | All-Time Candle Bar Chart
        pdfText(p2, "F2", 11.2, 0.118, 0.106, 0.294, 36, 718, "5. Period Revenue Candle Bar Chart (Today | Weekly | Monthly | Custom | All-Time)");
        drawCandleBarChart(p2, periodCandles, 36, 534, 523, 174);

        // Compact Financial Table directly beneath Chart 1
        double ty = 516;
        p2.append("0.118 0.106 0.294 rg 36 ").append(fmt(ty - 5)).append(" 523 18 re f\n");
        pdfText(p2, "F2", 8.0, 1.0, 1.0, 1.0, 42, ty, "Period");
        pdfText(p2, "F2", 8.0, 1.0, 1.0, 1.0, 102, ty, "Date Window (IST)");
        pdfText(p2, "F2", 8.0, 1.0, 1.0, 1.0, 232, ty, "Sess");
        pdfText(p2, "F2", 8.0, 1.0, 1.0, 1.0, 268, ty, "Gross");
        pdfText(p2, "F2", 8.0, 1.0, 1.0, 1.0, 326, ty, "Refunds");
        pdfText(p2, "F2", 8.0, 1.0, 1.0, 1.0, 382, ty, "Booking Net");
        pdfText(p2, "F2", 8.0, 1.0, 1.0, 1.0, 446, ty, "Cafe+Pass");
        pdfText(p2, "F2", 8.0, 1.0, 1.0, 1.0, 506, ty, "Total Net");
        ty -= 18;

        for (int i = 0; i < periodCandles.size(); i++) {
            PdfCandlePoint c = periodCandles.get(i);
            if (i % 2 == 1) {
                p2.append("0.968 0.976 0.988 rg 36 ").append(fmt(ty - 5)).append(" 523 17 re f\n");
            }
            p2.append("0.886 0.910 0.941 RG 0.4 w 36 ").append(fmt(ty - 5)).append(" m 559 ").append(fmt(ty - 5)).append(" l S\n");
            pdfText(p2, "F2", 8.0, 0.15, 0.18, 0.25, 42, ty, c.label());
            pdfText(p2, "F1", 7.8, 0.28, 0.33, 0.41, 102, ty, truncate(c.rangeLabel(), 26));
            pdfText(p2, "F1", 8.0, 0.06, 0.09, 0.16, 232, ty, String.valueOf(c.sessions()));
            pdfText(p2, "F1", 8.0, 0.06, 0.09, 0.16, 268, ty, "Rs." + String.format(Locale.US, "%.0f", c.gross()));
            pdfText(p2, "F1", 8.0, 0.75, 0.15, 0.25, 326, ty, "Rs." + String.format(Locale.US, "%.0f", c.refunds()));
            pdfText(p2, "F1", 8.0, 0.06, 0.09, 0.16, 382, ty, "Rs." + String.format(Locale.US, "%.0f", c.bookingNet()));
            pdfText(p2, "F1", 8.0, 0.06, 0.09, 0.16, 446, ty, "Rs." + String.format(Locale.US, "%.0f", c.cafeAndPass()));
            pdfText(p2, "F2", 8.0, 0.04, 0.48, 0.32, 506, ty, "Rs." + String.format(Locale.US, "%.0f", c.close()));
            ty -= 17;
        }

        // Chart 2: Daily OHLC Candle Timeline (Custom Window / Last 7 Days)
        pdfText(p2, "F2", 11.2, 0.118, 0.106, 0.294, 36, 384,
                "6. Daily Revenue Candle Timeline (" + startDay + " to " + endDay + " IST)");
        drawCandleBarChart(p2, dailyCandles, 36, 94, 523, 276);

        // Footer
        p2.append("0.886 0.910 0.941 RG 0.6 w 36 42 m 559 42 l S\n");
        pdfText(p2, "F1", 8, 0.45, 0.48, 0.55, 36, 28,
                "NexusPlay Esports Lounge (Chennai / IST)  |  Page 2 of 2  |  Revenue Candle Analytics");

        return p2.toString();
    }

    private void drawCandleBarChart(
            StringBuilder sb,
            List<PdfCandlePoint> points,
            double cardX,
            double cardY,
            double cardW,
            double cardH) {
        sb.append("0.980 0.986 0.996 rg ").append(fmt(cardX)).append(" ").append(fmt(cardY)).append(" ")
                .append(fmt(cardW)).append(" ").append(fmt(cardH)).append(" re f\n");
        sb.append("0.820 0.855 0.902 RG 0.7 w ").append(fmt(cardX)).append(" ").append(fmt(cardY)).append(" ")
                .append(fmt(cardW)).append(" ").append(fmt(cardH)).append(" re S\n");

        if (points.isEmpty()) return;

        double maxVal = 100.0;
        for (PdfCandlePoint p : points) {
            maxVal = Math.max(maxVal, Math.max(p.high(), p.close()));
        }
        // Round axis ceiling cleanly
        double niceCeil = Math.ceil(maxVal / 50.0) * 50.0;
        if (niceCeil <= 0) niceCeil = 100.0;

        double plotX = cardX + 54;
        double plotW = cardW - 68;
        double plotBottom = cardY + 26;
        double plotTop = cardY + cardH - 22;
        double plotH = plotTop - plotBottom;

        // Gridlines & Y-Axis Ticks (0%, 25%, 50%, 75%, 100%)
        for (int g = 0; g <= 4; g++) {
            double frac = g / 4.0;
            double gy = plotBottom + frac * plotH;
            sb.append("0.880 0.905 0.940 RG 0.5 w ")
                    .append(fmt(plotX)).append(" ").append(fmt(gy)).append(" m ")
                    .append(fmt(plotX + plotW)).append(" ").append(fmt(gy)).append(" l S\n");
            double tickVal = niceCeil * frac;
            pdfText(sb, "F1", 7.2, 0.35, 0.40, 0.48, cardX + 6, gy - 2.5,
                    "Rs." + String.format(Locale.US, "%.0f", tickVal));
        }

        // Left vertical Y-axis
        sb.append("0.60 0.65 0.75 RG 0.8 w ").append(fmt(plotX)).append(" ").append(fmt(plotBottom))
                .append(" m ").append(fmt(plotX)).append(" ").append(fmt(plotTop)).append(" l S\n");

        double slotW = plotW / points.size();
        double candleW = Math.min(28.0, Math.max(10.0, slotW * 0.42));

        for (int i = 0; i < points.size(); i++) {
            PdfCandlePoint p = points.get(i);
            double cx = plotX + i * slotW + slotW / 2.0;

            double yLow = plotBottom + (p.low() / niceCeil) * plotH;
            double yHigh = plotBottom + (p.high() / niceCeil) * plotH;
            double yOpen = plotBottom + (p.open() / niceCeil) * plotH;
            double yClose = plotBottom + (p.close() / niceCeil) * plotH;

            double bodyTop = Math.max(yOpen, yClose);
            double bodyBot = Math.min(yOpen, yClose);
            if (p.close() > 0 && (bodyTop - bodyBot) < 7.0) {
                bodyBot = Math.max(plotBottom, bodyTop - 7.0);
                if (bodyTop - bodyBot < 7.0) {
                    bodyTop = Math.min(plotTop, bodyBot + 7.0);
                }
            }
            if (p.close() == 0 && p.high() == 0) {
                bodyBot = plotBottom;
                bodyTop = plotBottom + 2.0;
            }
            double wickTop = Math.max(yHigh, bodyTop);
            double wickBot = Math.min(yLow, bodyBot);

            boolean refundHeavy = p.refunds() > (p.close() * 0.20) && p.refunds() > 0;
            boolean empty = p.close() <= 0 && p.high() <= 0;
            double[] rgb = empty
                    ? new double[]{0.70, 0.74, 0.80}
                    : refundHeavy
                    ? new double[]{0.957, 0.247, 0.369}
                    : new double[]{0.063, 0.725, 0.506};

            // Wick line + top/bottom serif ticks
            sb.append("0.20 0.25 0.35 RG 1.4 w ")
                    .append(fmt(cx)).append(" ").append(fmt(wickBot)).append(" m ")
                    .append(fmt(cx)).append(" ").append(fmt(wickTop)).append(" l S\n");
            if (!empty) {
                sb.append("0.20 0.25 0.35 RG 1.0 w ")
                        .append(fmt(cx - 4.5)).append(" ").append(fmt(wickTop)).append(" m ")
                        .append(fmt(cx + 4.5)).append(" ").append(fmt(wickTop)).append(" l S\n")
                        .append(fmt(cx - 4.5)).append(" ").append(fmt(wickBot)).append(" m ")
                        .append(fmt(cx + 4.5)).append(" ").append(fmt(wickBot)).append(" l S\n");
            }

            // Candle Body
            double bx = cx - candleW / 2.0;
            double bh = Math.max(2.0, bodyTop - bodyBot);
            sb.append(fmt(rgb[0])).append(" ").append(fmt(rgb[1])).append(" ").append(fmt(rgb[2])).append(" rg ")
                    .append(fmt(bx)).append(" ").append(fmt(bodyBot)).append(" ")
                    .append(fmt(candleW)).append(" ").append(fmt(bh)).append(" re f\n");
            sb.append("0.12 0.16 0.24 RG 0.6 w ")
                    .append(fmt(bx)).append(" ").append(fmt(bodyBot)).append(" ")
                    .append(fmt(candleW)).append(" ").append(fmt(bh)).append(" re S\n");

            // Top value label & bottom category label
            String valLbl = "Rs." + String.format(Locale.US, "%.0f", p.close());
            pdfText(sb, "F2", 7.2, 0.10, 0.14, 0.22,
                    cx - (valLbl.length() * 1.9), Math.min(plotTop + 7, wickTop + 5), valLbl);
            pdfText(sb, "F2", 7.5, 0.15, 0.18, 0.25,
                    cx - (p.label().length() * 2.0), cardY + 9, p.label());
        }
    }

    private byte[] buildMultiPagePdf(List<String> pageStreams) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        List<Integer> offsets = new ArrayList<>();
        int pageCount = pageStreams.size();
        int font1Id = 3 + pageCount;
        int font2Id = 4 + pageCount;
        int font3Id = 5 + pageCount;
        int firstContentId = 6 + pageCount;

        writeAscii(out, "%PDF-1.4\n");

        // 1: Catalog
        offsets.add(out.size());
        writeAscii(out, "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

        // 2: Pages
        offsets.add(out.size());
        StringBuilder kids = new StringBuilder();
        for (int i = 0; i < pageCount; i++) {
            if (i > 0) kids.append(" ");
            kids.append(3 + i).append(" 0 R");
        }
        writeAscii(out, "2 0 obj\n<< /Type /Pages /Kids [" + kids + "] /Count " + pageCount + " >>\nendobj\n");

        // Page objects (3 .. 2+pageCount)
        for (int i = 0; i < pageCount; i++) {
            offsets.add(out.size());
            int contentId = firstContentId + i;
            writeAscii(out, (3 + i) + " 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] "
                    + "/Resources << /Font << /F1 " + font1Id + " 0 R /F2 " + font2Id + " 0 R /F3 " + font3Id + " 0 R >> >> "
                    + "/Contents " + contentId + " 0 R >>\nendobj\n");
        }

        // Fonts
        offsets.add(out.size());
        writeAscii(out, font1Id + " 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n");
        offsets.add(out.size());
        writeAscii(out, font2Id + " 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n");
        offsets.add(out.size());
        writeAscii(out, font3Id + " 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>\nendobj\n");

        // Page content streams
        for (int i = 0; i < pageCount; i++) {
            byte[] streamBytes = pageStreams.get(i).getBytes(StandardCharsets.ISO_8859_1);
            offsets.add(out.size());
            writeAscii(out, (firstContentId + i) + " 0 obj\n<< /Length " + streamBytes.length + " >>\nstream\n");
            out.write(streamBytes, 0, streamBytes.length);
            writeAscii(out, "\nendstream\nendobj\n");
        }

        int xrefOffset = out.size();
        writeAscii(out, "xref\n0 " + (offsets.size() + 1) + "\n");
        writeAscii(out, "0000000000 65535 f \n");
        for (int off : offsets) {
            writeAscii(out, String.format(Locale.US, "%010d 00000 n \n", off));
        }
        writeAscii(out, "trailer\n<< /Size " + (offsets.size() + 1) + " /Root 1 0 R >>\n");
        writeAscii(out, "startxref\n" + xrefOffset + "\n%%EOF\n");
        return out.toByteArray();
    }

    private double[] platformColor(StationType type) {
        return switch (type) {
            case PC -> new double[]{0.310, 0.275, 0.898};   // Indigo
            case PS5 -> new double[]{0.055, 0.647, 0.914};  // Sky Cyan
            case VR -> new double[]{0.659, 0.333, 0.969};   // Violet
        };
    }

    private void drawPieWedge(
            StringBuilder sb,
            double cx,
            double cy,
            double r,
            double startDeg,
            double endDeg,
            double[] rgb) {
        double span = endDeg - startDeg;
        if (span <= 0.01) return;
        int steps = Math.max(2, (int) Math.ceil(span / 3.0));
        sb.append(fmt(rgb[0])).append(" ").append(fmt(rgb[1])).append(" ").append(fmt(rgb[2])).append(" rg ");
        if (span >= 359.9) {
            double r0 = Math.toRadians(90.0);
            sb.append(fmt(cx + r * Math.cos(r0))).append(" ").append(fmt(cy + r * Math.sin(r0))).append(" m ");
            for (int i = 1; i <= steps; i++) {
                double rad = Math.toRadians(90.0 - (360.0 * i) / steps);
                sb.append(fmt(cx + r * Math.cos(rad))).append(" ").append(fmt(cy + r * Math.sin(rad))).append(" l ");
            }
            sb.append("h f\n");
            return;
        }
        sb.append(fmt(cx)).append(" ").append(fmt(cy)).append(" m ");
        for (int i = 0; i <= steps; i++) {
            double deg = startDeg + (span * i) / steps;
            double rad = Math.toRadians(90.0 - deg);
            sb.append(fmt(cx + r * Math.cos(rad))).append(" ").append(fmt(cy + r * Math.sin(rad))).append(" l ");
        }
        sb.append("h f\n");
    }

    private void pdfText(
            StringBuilder sb,
            String fontKey,
            double size,
            double r,
            double g,
            double b,
            double x,
            double y,
            String text) {
        sb.append(fmt(r)).append(" ").append(fmt(g)).append(" ").append(fmt(b)).append(" rg ")
                .append("BT /").append(fontKey).append(" ").append(fmt(size)).append(" Tf ")
                .append(fmt(x)).append(" ").append(fmt(y)).append(" Td (")
                .append(pdfEscape(text)).append(") Tj ET\n");
    }

    private String pdfEscape(String s) {
        if (s == null) return "";
        StringBuilder out = new StringBuilder(s.length());
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '\\' || c == '(' || c == ')') {
                out.append('\\').append(c);
            } else if (c >= 32 && c <= 126) {
                out.append(c);
            } else {
                out.append(' ');
            }
        }
        return out.toString();
    }

    private void writeAscii(ByteArrayOutputStream out, String text) {
        byte[] bytes = text.getBytes(StandardCharsets.ISO_8859_1);
        out.write(bytes, 0, bytes.length);
    }

    private String fmt(double val) {
        return String.format(Locale.US, "%.2f", val);
    }

    private String formatMoney(BigDecimal val) {
        return (val != null ? val : BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP).toPlainString();
    }

    private String truncate(String s, int maxLen) {
        if (s == null) return "";
        return s.length() <= maxLen ? s : s.substring(0, maxLen - 2) + "..";
    }

    // --- Lightweight pure-JDK OOXML (.xlsx) writer with native ChartML ---

    private record ChartSeriesSpec(
            String name,
            String nameCellRef,
            String valRangeRef,
            String hexColor,
            List<BigDecimal> cachedValues) {}

    private record ChartSpec(
            String title,
            boolean pie,
            int fromCol,
            int fromRow,
            int toCol,
            int toRow,
            String catRangeRef,
            List<String> cachedCategories,
            List<ChartSeriesSpec> series) {}

    private record SheetSpec(
            String name,
            List<Integer> colWidths,
            List<List<CellVal>> rows,
            List<ChartSpec> charts) {}

    private record CellVal(String raw, int styleIndex, boolean numeric) {
        static CellVal header(String v) { return new CellVal(v, 1, false); }
        static CellVal text(String v) { return new CellVal(v != null ? v : "", 0, false); }
        static CellVal bold(String v) { return new CellVal(v != null ? v : "", 4, false); }
        static CellVal integer(int v) { return new CellVal(String.valueOf(v), 2, true); }
        static CellVal currency(BigDecimal v) {
            return new CellVal((v != null ? v : BigDecimal.ZERO).toPlainString(), 3, true);
        }
    }

    private byte[] writeXlsxZip(List<SheetSpec> sheets) throws IOException {
        List<Integer> sheetDrawingIndex = new ArrayList<>();
        int drawingCount = 0;
        int chartCount = 0;
        for (SheetSpec s : sheets) {
            if (s.charts().isEmpty()) {
                sheetDrawingIndex.add(0);
            } else {
                drawingCount++;
                sheetDrawingIndex.add(drawingCount);
                chartCount += s.charts().size();
            }
        }

        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(baos, StandardCharsets.UTF_8)) {
            writeEntry(zos, "[Content_Types].xml", buildContentTypesXml(sheets.size(), drawingCount, chartCount));
            writeEntry(zos, "_rels/.rels", ROOT_RELS_XML);
            writeEntry(zos, "xl/workbook.xml", buildWorkbookXml(sheets));
            writeEntry(zos, "xl/_rels/workbook.xml.rels", buildWorkbookRelsXml(sheets.size()));
            writeEntry(zos, "xl/styles.xml", STYLES_XML);

            int nextChartNum = 1;
            for (int i = 0; i < sheets.size(); i++) {
                int sheetNum = i + 1;
                SheetSpec sheet = sheets.get(i);
                int drawNum = sheetDrawingIndex.get(i);
                boolean hasDraw = drawNum > 0;

                writeEntry(zos, "xl/worksheets/sheet" + sheetNum + ".xml", buildSheetXml(sheet, hasDraw));
                if (hasDraw) {
                    writeEntry(zos, "xl/worksheets/_rels/sheet" + sheetNum + ".xml.rels", buildSheetRelsXml(drawNum));

                    List<Integer> chartIdsForDrawing = new ArrayList<>();
                    for (ChartSpec chart : sheet.charts()) {
                        int cNum = nextChartNum++;
                        chartIdsForDrawing.add(cNum);
                        writeEntry(zos, "xl/charts/chart" + cNum + ".xml", buildChartXml(chart, cNum));
                    }
                    writeEntry(zos, "xl/drawings/drawing" + drawNum + ".xml", buildDrawingXml(sheet.charts()));
                    writeEntry(zos, "xl/drawings/_rels/drawing" + drawNum + ".xml.rels", buildDrawingRelsXml(chartIdsForDrawing));
                }
            }
        }
        return baos.toByteArray();
    }

    private void writeEntry(ZipOutputStream zos, String name, String xml) throws IOException {
        zos.putNextEntry(new ZipEntry(name));
        zos.write(xml.getBytes(StandardCharsets.UTF_8));
        zos.closeEntry();
    }

    private String buildContentTypesXml(int sheetCount, int drawingCount, int chartCount) {
        StringBuilder sb = new StringBuilder("""
                <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
                <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
                  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
                  <Default Extension="xml" ContentType="application/xml"/>
                  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
                  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
                """);
        for (int i = 1; i <= sheetCount; i++) {
            sb.append("  <Override PartName=\"/xl/worksheets/sheet").append(i)
                    .append(".xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>\n");
        }
        for (int d = 1; d <= drawingCount; d++) {
            sb.append("  <Override PartName=\"/xl/drawings/drawing").append(d)
                    .append(".xml\" ContentType=\"application/vnd.openxmlformats-officedocument.drawing+xml\"/>\n");
        }
        for (int c = 1; c <= chartCount; c++) {
            sb.append("  <Override PartName=\"/xl/charts/chart").append(c)
                    .append(".xml\" ContentType=\"application/vnd.openxmlformats-officedocument.drawingml.chart+xml\"/>\n");
        }
        sb.append("</Types>");
        return sb.toString();
    }

    private String buildWorkbookXml(List<SheetSpec> sheets) {
        StringBuilder sb = new StringBuilder("""
                <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
                <workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
                          xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
                  <sheets>
                """);
        for (int i = 0; i < sheets.size(); i++) {
            sb.append("    <sheet name=\"").append(xmlEscape(sheets.get(i).name()))
                    .append("\" sheetId=\"").append(i + 1)
                    .append("\" r:id=\"rId").append(i + 1).append("\"/>\n");
        }
        sb.append("  </sheets>\n</workbook>");
        return sb.toString();
    }

    private String buildWorkbookRelsXml(int sheetCount) {
        StringBuilder sb = new StringBuilder("""
                <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
                <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
                """);
        for (int i = 1; i <= sheetCount; i++) {
            sb.append("  <Relationship Id=\"rId").append(i)
                    .append("\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet")
                    .append(i).append(".xml\"/>\n");
        }
        sb.append("  <Relationship Id=\"rId").append(sheetCount + 1)
                .append("\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles\" Target=\"styles.xml\"/>\n");
        sb.append("</Relationships>");
        return sb.toString();
    }

    private String buildSheetRelsXml(int drawingNum) {
        return """
                <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
                <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
                  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing""" + drawingNum + """
                .xml"/>
                </Relationships>""";
    }

    private String buildDrawingRelsXml(List<Integer> chartIds) {
        StringBuilder sb = new StringBuilder("""
                <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
                <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
                """);
        for (int i = 0; i < chartIds.size(); i++) {
            sb.append("  <Relationship Id=\"rId").append(i + 1)
                    .append("\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart\" Target=\"../charts/chart")
                    .append(chartIds.get(i)).append(".xml\"/>\n");
        }
        sb.append("</Relationships>");
        return sb.toString();
    }

    private String buildDrawingXml(List<ChartSpec> charts) {
        StringBuilder sb = new StringBuilder("""
                <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
                <xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing"
                          xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
                """);
        for (int i = 0; i < charts.size(); i++) {
            ChartSpec ch = charts.get(i);
            int relNum = i + 1;
            int shapeId = i + 2;
            sb.append("  <xdr:twoCellAnchor>\n")
                    .append("    <xdr:from><xdr:col>").append(ch.fromCol()).append("</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>")
                    .append(ch.fromRow()).append("</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>\n")
                    .append("    <xdr:to><xdr:col>").append(ch.toCol()).append("</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>")
                    .append(ch.toRow()).append("</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>\n")
                    .append("    <xdr:graphicFrame macro=\"\">\n")
                    .append("      <xdr:nvGraphicFramePr>\n")
                    .append("        <xdr:cNvPr id=\"").append(shapeId).append("\" name=\"").append(xmlEscape(ch.title())).append("\"/>\n")
                    .append("        <xdr:cNvGraphicFramePr/>\n")
                    .append("      </xdr:nvGraphicFramePr>\n")
                    .append("      <xdr:xfrm><a:off x=\"0\" y=\"0\"/><a:ext cx=\"0\" cy=\"0\"/></xdr:xfrm>\n")
                    .append("      <a:graphic>\n")
                    .append("        <a:graphicData uri=\"http://schemas.openxmlformats.org/drawingml/2006/chart\">\n")
                    .append("          <c:chart xmlns:c=\"http://schemas.openxmlformats.org/drawingml/2006/chart\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\" r:id=\"rId")
                    .append(relNum).append("\"/>\n")
                    .append("        </a:graphicData>\n")
                    .append("      </a:graphic>\n")
                    .append("    </xdr:graphicFrame>\n")
                    .append("    <xdr:clientData/>\n")
                    .append("  </xdr:twoCellAnchor>\n");
        }
        sb.append("</xdr:wsDr>");
        return sb.toString();
    }

    private String buildChartXml(ChartSpec chart, int chartNum) {
        StringBuilder sb = new StringBuilder();
        sb.append("""
                <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
                <c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart"
                              xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
                              xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
                  <c:lang val="en-US"/>
                  <c:roundedCorners val="0"/>
                  <c:chart>
                    <c:title>
                      <c:tx>
                        <c:rich>
                          <a:bodyPr/>
                          <a:lstStyle/>
                          <a:p><a:r><a:rPr sz="1200" b="1"/><a:t>""").append(xmlEscape(chart.title())).append("""
                </a:t></a:r></a:p>
                        </c:rich>
                      </c:tx>
                      <c:overlay val="0"/>
                    </c:title>
                    <c:autoTitleDeleted val="0"/>
                    <c:plotArea>
                      <c:layout/>
                """);

        if (chart.pie()) {
            List<String> slicePalette = List.of("4F46E5", "0EA5E9", "8B5CF6", "F59E0B", "10B981", "EC4899");
            ChartSeriesSpec ser = chart.series().get(0);
            sb.append("      <c:pieChart>\n")
                    .append("        <c:varyColors val=\"1\"/>\n")
                    .append("        <c:ser>\n")
                    .append("          <c:idx val=\"0\"/><c:order val=\"0\"/>\n")
                    .append("          <c:tx><c:strRef><c:f>").append(xmlEscape(ser.nameCellRef())).append("</c:f>")
                    .append("<c:strCache><c:ptCount val=\"1\"/><c:pt idx=\"0\"><c:v>").append(xmlEscape(ser.name())).append("</c:v></c:pt></c:strCache></c:strRef></c:tx>\n");
            for (int ptIdx = 0; ptIdx < chart.cachedCategories().size(); ptIdx++) {
                String hex = slicePalette.get(ptIdx % slicePalette.size());
                sb.append("          <c:dPt><c:idx val=\"").append(ptIdx)
                        .append("\"/><c:spPr><a:solidFill><a:srgbClr val=\"").append(hex).append("\"/></a:solidFill></c:spPr></c:dPt>\n");
            }
            appendCatAndValXml(sb, chart.catRangeRef(), chart.cachedCategories(), ser.valRangeRef(), ser.cachedValues());
            sb.append("        </c:ser>\n")
                    .append("        <c:dLbls>\n");
            List<BigDecimal> sliceVals = ser.cachedValues();
            for (int ptIdx = 0; ptIdx < sliceVals.size(); ptIdx++) {
                if (sliceVals.get(ptIdx) == null || sliceVals.get(ptIdx).compareTo(BigDecimal.ZERO) <= 0) {
                    sb.append("          <c:dLbl><c:idx val=\"").append(ptIdx).append("\"/><c:delete val=\"1\"/></c:dLbl>\n");
                }
            }
            sb.append("          <c:dLblPos val=\"bestFit\"/>\n")
                    .append("          <c:showLegendKey val=\"0\"/>\n")
                    .append("          <c:showVal val=\"1\"/>\n")
                    .append("          <c:showCatName val=\"0\"/>\n")
                    .append("          <c:showSerName val=\"0\"/>\n")
                    .append("          <c:showPercent val=\"1\"/>\n")
                    .append("          <c:showBubbleSize val=\"0\"/>\n")
                    .append("          <c:separator>\n</c:separator>\n")
                    .append("          <c:showLeaderLines val=\"1\"/>\n")
                    .append("        </c:dLbls>\n")
                    .append("        <c:firstSliceAng val=\"0\"/>\n")
                    .append("      </c:pieChart>\n");
        } else {
            int catAxId = 10000 + chartNum * 10 + 1;
            int valAxId = 10000 + chartNum * 10 + 2;
            sb.append("      <c:barChart>\n")
                    .append("        <c:barDir val=\"col\"/>\n")
                    .append("        <c:grouping val=\"clustered\"/>\n")
                    .append("        <c:varyColors val=\"0\"/>\n");
            for (int sIdx = 0; sIdx < chart.series().size(); sIdx++) {
                ChartSeriesSpec ser = chart.series().get(sIdx);
                sb.append("        <c:ser>\n")
                        .append("          <c:idx val=\"").append(sIdx).append("\"/><c:order val=\"").append(sIdx).append("\"/>\n")
                        .append("          <c:tx><c:strRef><c:f>").append(xmlEscape(ser.nameCellRef())).append("</c:f>")
                        .append("<c:strCache><c:ptCount val=\"1\"/><c:pt idx=\"0\"><c:v>").append(xmlEscape(ser.name())).append("</c:v></c:pt></c:strCache></c:strRef></c:tx>\n")
                        .append("          <c:spPr><a:solidFill><a:srgbClr val=\"").append(ser.hexColor()).append("\"/></a:solidFill></c:spPr>\n");
                appendCatAndValXml(sb, chart.catRangeRef(), chart.cachedCategories(), ser.valRangeRef(), ser.cachedValues());
                sb.append("        </c:ser>\n");
            }
            sb.append("        <c:dLbls><c:showLegendKey val=\"0\"/><c:showVal val=\"0\"/><c:showCatName val=\"0\"/><c:showSerName val=\"0\"/><c:showPercent val=\"0\"/></c:dLbls>\n")
                    .append("        <c:gapWidth val=\"120\"/>\n")
                    .append("        <c:axId val=\"").append(catAxId).append("\"/>\n")
                    .append("        <c:axId val=\"").append(valAxId).append("\"/>\n")
                    .append("      </c:barChart>\n")
                    .append("      <c:catAx>\n")
                    .append("        <c:axId val=\"").append(catAxId).append("\"/>\n")
                    .append("        <c:scaling><c:orientation val=\"minMax\"/></c:scaling>\n")
                    .append("        <c:delete val=\"0\"/>\n")
                    .append("        <c:axPos val=\"b\"/>\n")
                    .append("        <c:tickLblPos val=\"nextTo\"/>\n")
                    .append("        <c:crossAx val=\"").append(valAxId).append("\"/>\n")
                    .append("        <c:crosses val=\"autoZero\"/>\n")
                    .append("        <c:auto val=\"1\"/><c:lblAlgn val=\"ctr\"/><c:lblOffset val=\"100\"/>\n")
                    .append("      </c:catAx>\n")
                    .append("      <c:valAx>\n")
                    .append("        <c:axId val=\"").append(valAxId).append("\"/>\n")
                    .append("        <c:scaling><c:orientation val=\"minMax\"/></c:scaling>\n")
                    .append("        <c:delete val=\"0\"/>\n")
                    .append("        <c:axPos val=\"l\"/>\n")
                    .append("        <c:majorGridlines/>\n")
                    .append("        <c:numFmt formatCode=\"&quot;&#8377;&quot;#,##0\" sourceLinked=\"0\"/>\n")
                    .append("        <c:tickLblPos val=\"nextTo\"/>\n")
                    .append("        <c:crossAx val=\"").append(catAxId).append("\"/>\n")
                    .append("        <c:crosses val=\"autoZero\"/><c:crossBetween val=\"between\"/>\n")
                    .append("      </c:valAx>\n");
        }

        sb.append("""
                    </c:plotArea>
                    <c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend>
                    <c:plotVisOnly val="1"/>
                  </c:chart>
                </c:chartSpace>""");
        return sb.toString();
    }

    private void appendCatAndValXml(
            StringBuilder sb,
            String catRange,
            List<String> cats,
            String valRange,
            List<BigDecimal> vals) {
        sb.append("          <c:cat><c:strRef><c:f>").append(xmlEscape(catRange)).append("</c:f><c:strCache><c:ptCount val=\"")
                .append(cats.size()).append("\"/>");
        for (int i = 0; i < cats.size(); i++) {
            sb.append("<c:pt idx=\"").append(i).append("\"><c:v>").append(xmlEscape(cats.get(i))).append("</c:v></c:pt>");
        }
        sb.append("</c:strCache></c:strRef></c:cat>\n");

        sb.append("          <c:val><c:numRef><c:f>").append(xmlEscape(valRange)).append("</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val=\"")
                .append(vals.size()).append("\"/>");
        for (int i = 0; i < vals.size(); i++) {
            BigDecimal v = vals.get(i) != null ? vals.get(i) : BigDecimal.ZERO;
            sb.append("<c:pt idx=\"").append(i).append("\"><c:v>").append(v.toPlainString()).append("</c:v></c:pt>");
        }
        sb.append("</c:numCache></c:numRef></c:val>\n");
    }

    private String buildSheetXml(SheetSpec sheet, boolean hasDrawing) {
        StringBuilder sb = new StringBuilder();
        sb.append("<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n");
        if (hasDrawing) {
            sb.append("<worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\">\n");
        } else {
            sb.append("<worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\">\n");
        }
        sb.append("  <cols>\n");
        for (int c = 0; c < sheet.colWidths().size(); c++) {
            sb.append("    <col min=\"").append(c + 1).append("\" max=\"").append(c + 1)
                    .append("\" width=\"").append(sheet.colWidths().get(c))
                    .append("\" customWidth=\"1\"/>\n");
        }
        sb.append("  </cols>\n  <sheetData>\n");

        List<List<CellVal>> rows = sheet.rows();
        for (int r = 0; r < rows.size(); r++) {
            int rowNum = r + 1;
            sb.append("    <row r=\"").append(rowNum).append("\">");
            List<CellVal> cols = rows.get(r);
            for (int c = 0; c < cols.size(); c++) {
                CellVal cell = cols.get(c);
                String ref = colRef(c) + rowNum;
                sb.append("<c r=\"").append(ref).append("\" s=\"").append(cell.styleIndex()).append("\"");
                if (cell.numeric()) {
                    sb.append("><v>").append(cell.raw()).append("</v></c>");
                } else {
                    sb.append(" t=\"inlineStr\"><is><t>").append(xmlEscape(cell.raw())).append("</t></is></c>");
                }
            }
            sb.append("</row>\n");
        }
        sb.append("  </sheetData>\n");
        if (hasDrawing) {
            sb.append("  <drawing r:id=\"rId1\"/>\n");
        }
        sb.append("</worksheet>");
        return sb.toString();
    }

    private String colRef(int index) {
        StringBuilder sb = new StringBuilder();
        int i = index;
        while (i >= 0) {
            sb.insert(0, (char) ('A' + (i % 26)));
            i = (i / 26) - 1;
        }
        return sb.toString();
    }

    private String xmlEscape(String value) {
        if (value == null) return "";
        StringBuilder out = new StringBuilder(value.length());
        for (int i = 0; i < value.length(); i++) {
            char ch = value.charAt(i);
            if (ch < 0x20 && ch != '\t' && ch != '\n' && ch != '\r') continue;
            switch (ch) {
                case '&' -> out.append("&amp;");
                case '<' -> out.append("&lt;");
                case '>' -> out.append("&gt;");
                case '"' -> out.append("&quot;");
                case '\'' -> out.append("&apos;");
                default -> out.append(ch);
            }
        }
        return out.toString();
    }

    private static final String ROOT_RELS_XML = """
            <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
            <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
              <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
            </Relationships>""";

    private static final String STYLES_XML = """
            <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
            <styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
              <numFmts count="1">
                <numFmt numFmtId="164" formatCode="&quot;&#8377;&quot;#,##0.00"/>
              </numFmts>
              <fonts count="3">
                <font><sz val="11"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
                <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
                <font><b/><sz val="11"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
              </fonts>
              <fills count="3">
                <fill><patternFill patternType="none"/></fill>
                <fill><patternFill patternType="gray125"/></fill>
                <fill><patternFill patternType="solid"><fgColor rgb="FF1E1B4B"/><bgColor indexed="64"/></patternFill></fill>
              </fills>
              <borders count="2">
                <border><left/><right/><top/><bottom/><diagonal/></border>
                <border>
                  <left style="thin"><color rgb="FFCBD5E1"/></left>
                  <right style="thin"><color rgb="FFCBD5E1"/></right>
                  <top style="thin"><color rgb="FFCBD5E1"/></top>
                  <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
                  <diagonal/>
                </border>
              </borders>
              <cellStyleXfs count="1">
                <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
              </cellStyleXfs>
              <cellXfs count="5">
                <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"/>
                <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
                <xf numFmtId="1" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1"/>
                <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1"/>
                <xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1"/>
              </cellXfs>
            </styleSheet>""";
}
