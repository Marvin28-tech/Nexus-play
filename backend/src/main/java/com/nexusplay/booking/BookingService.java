package com.nexusplay.booking;

import com.nexusplay.auth.Role;
import com.nexusplay.auth.User;
import com.nexusplay.auth.UserRepository;
import com.nexusplay.common.ApiException;
import com.nexusplay.common.ArenaClock;
import com.nexusplay.events.ArenaEventService;
import com.nexusplay.membership.MembershipService;
import com.nexusplay.membership.UserMembership;
import com.nexusplay.membership.UserMembershipRepository;
import com.nexusplay.station.Station;
import com.nexusplay.station.StationRepository;
import com.nexusplay.station.StationStatus;
import com.nexusplay.wallet.TransactionType;
import com.nexusplay.wallet.WalletService;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;

@Service
public class BookingService {

    public static final int TURNAROUND_BUFFER_MINUTES = 10;
    public static final int NO_SHOW_GRACE_MINUTES = 15;
    public static final int FULL_REFUND_MIN_MINUTES = 60;
    public static final int PARTIAL_REFUND_MIN_MINUTES = 15;
    public static final int MAX_ADVANCE_DAYS = 30;
    public static final int MAX_CONCURRENT_USER_BOOKINGS = 2;
    public static final int MAX_UPCOMING_USER_BOOKINGS = 6;
    public static final LocalTime ARENA_OPEN_TIME = LocalTime.of(10, 0);
    public static final LocalTime ARENA_CLOSE_TIME = LocalTime.of(23, 30);

    public static final List<Integer> ALLOWED_DURATION_LIST = List.of(30, 60, 90, 120, 180);
    private static final Set<Integer> ALLOWED_DURATIONS = Set.of(30, 60, 90, 120, 180);
    private static final Set<Integer> ALLOWED_EXTENSIONS = Set.of(30, 60);
    private static final String CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final DateTimeFormatter TIME_LABEL_FMT = DateTimeFormatter.ofPattern("hh:mm a", Locale.US);

    private final BookingRepository bookingRepository;
    private final StationRepository stationRepository;
    private final UserRepository userRepository;
    private final MembershipService membershipService;
    private final UserMembershipRepository userMembershipRepository;
    private final WalletService walletService;
    private final ArenaEventService arenaEventService;
    private final ArenaClock arenaClock;
    private final WaitlistService waitlistService;

    public BookingService(
            BookingRepository bookingRepository,
            StationRepository stationRepository,
            UserRepository userRepository,
            MembershipService membershipService,
            UserMembershipRepository userMembershipRepository,
            WalletService walletService,
            ArenaEventService arenaEventService,
            ArenaClock arenaClock,
            WaitlistService waitlistService) {
        this.bookingRepository = bookingRepository;
        this.stationRepository = stationRepository;
        this.userRepository = userRepository;
        this.membershipService = membershipService;
        this.userMembershipRepository = userMembershipRepository;
        this.walletService = walletService;
        this.arenaEventService = arenaEventService;
        this.arenaClock = arenaClock;
        this.waitlistService = waitlistService;
    }

    public record QuoteResult(
            BigDecimal basePrice,
            int freeMinutesUsed,
            int discountPercent,
            BigDecimal discountApplied,
            BigDecimal finalPrice,
            String membershipName,
            boolean passExpiredBeforeSlot) {}

    public record TimeSlotView(
            LocalDateTime startTime,
            LocalDateTime endTime,
            String timeLabel,
            String status) {}

    public record AvailabilityResult(
            Long stationId,
            LocalDate date,
            String timezone,
            int durationMinutes,
            List<TimeSlotView> slots) {}

    public record MaintenanceResult(
            int movedCount,
            int refundedCount,
            List<String> details) {}

    public QuoteResult calculateQuote(
            Long userId,
            Long stationId,
            LocalDateTime targetStartTime,
            int durationMinutes,
            Integer requestedPlayers) {
        validateDuration(durationMinutes);
        Station station = stationRepository.findById(stationId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Station not found"));

        int playerCount = requestedPlayers != null ? requestedPlayers : 1;
        if (playerCount < 1 || playerCount > station.getMaxCapacity()) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "This booth supports 1 to " + station.getMaxCapacity() + " player(s)");
        }

        LocalDateTime effectiveStart = targetStartTime != null ? targetStartTime : arenaClock.now();
        BigDecimal basePrice = calculateTieredBasePrice(station, durationMinutes, playerCount);
        return applyMembershipDiscount(userId, basePrice, effectiveStart, durationMinutes);
    }

    private QuoteResult applyMembershipDiscount(
            Long userId,
            BigDecimal basePrice,
            LocalDateTime effectiveStart,
            int coveredMinutes) {
        Optional<UserMembership> activePass = membershipService.getActiveMembership(userId);
        if (activePass.isEmpty()) {
            return new QuoteResult(basePrice, 0, 0, BigDecimal.ZERO, basePrice, null, false);
        }

        UserMembership um = activePass.get();
        if (!um.getExpiryDate().isAfter(effectiveStart)) {
            return new QuoteResult(basePrice, 0, 0, BigDecimal.ZERO, basePrice, null, true);
        }

        int freeMinutesUsed = coveredMinutes > 0 ? Math.min(coveredMinutes, um.getRemainingMinutes()) : 0;
        int billableMinutes = coveredMinutes - freeMinutesUsed;

        BigDecimal billableBase = (coveredMinutes == 0 || billableMinutes == 0)
                ? (coveredMinutes > 0 ? BigDecimal.ZERO : basePrice)
                : basePrice.multiply(BigDecimal.valueOf(billableMinutes))
                        .divide(BigDecimal.valueOf(coveredMinutes), 2, RoundingMode.HALF_UP);

        int discountPct = um.getPlan().getDiscountPercent();
        BigDecimal pctDiscount = billableBase
                .multiply(BigDecimal.valueOf(discountPct))
                .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);

        BigDecimal finalPrice = billableBase.subtract(pctDiscount).max(BigDecimal.ZERO);
        BigDecimal totalDiscount = basePrice.subtract(finalPrice);

        return new QuoteResult(
                basePrice,
                freeMinutesUsed,
                discountPct,
                totalDiscount,
                finalPrice,
                um.getPlan().getName(),
                false);
    }

    public BigDecimal calculateTieredBasePrice(Station station, int durationMinutes, int playerCount) {
        BigDecimal hourly = station.getHourlyRate();
        BigDecimal multiplier;
        if (durationMinutes == 30) {
            multiplier = new BigDecimal("0.80");
        } else if (durationMinutes == 60) {
            multiplier = BigDecimal.ONE;
        } else {
            int extraHalfHours = (durationMinutes - 60) / 30;
            multiplier = BigDecimal.ONE.add(new BigDecimal("0.40").multiply(BigDecimal.valueOf(extraHalfHours)));
        }
        return hourly
                .multiply(multiplier)
                .multiply(BigDecimal.valueOf(playerCount))
                .setScale(2, RoundingMode.HALF_UP);
    }

    public AvailabilityResult getStationDayAvailability(Long stationId, LocalDate date, int durationMinutes) {
        validateDuration(durationMinutes);
        Station station = stationRepository.findById(stationId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Station not found"));

        LocalDate targetDate = date != null ? date : arenaClock.today();
        LocalDateTime now = arenaClock.now();
        LocalDateTime dayStart = targetDate.atTime(ARENA_OPEN_TIME);
        LocalDateTime dayEnd = targetDate.atTime(ARENA_CLOSE_TIME);

        List<Booking> activeBookings = bookingRepository.findActiveStationBookingsInRange(
                stationId,
                dayStart.minusMinutes(TURNAROUND_BUFFER_MINUTES),
                dayEnd.plusMinutes(TURNAROUND_BUFFER_MINUTES)
        );

        List<TimeSlotView> slots = new ArrayList<>();
        LocalDateTime cursor = dayStart;
        while (true) {
            LocalDateTime slotEnd = cursor.plusMinutes(durationMinutes);
            if (!slotEnd.toLocalDate().equals(targetDate) || slotEnd.toLocalTime().isAfter(ARENA_CLOSE_TIME)) {
                break;
            }

            String status;
            if (station.getStatus() == StationStatus.MAINTENANCE) {
                status = "MAINTENANCE";
            } else if (cursor.isBefore(now)) {
                status = "PAST";
            } else {
                LocalDateTime s = cursor;
                boolean directOverlap = activeBookings.stream()
                        .anyMatch(b -> b.getStartTime().isBefore(slotEnd) && b.getEndTime().isAfter(s));
                if (directOverlap) {
                    status = "BOOKED";
                } else {
                    LocalDateTime bufferedStart = s.minusMinutes(TURNAROUND_BUFFER_MINUTES);
                    LocalDateTime bufferedEnd = slotEnd.plusMinutes(TURNAROUND_BUFFER_MINUTES);
                    boolean bufferOverlap = activeBookings.stream()
                            .anyMatch(b -> b.getStartTime().isBefore(bufferedEnd) && b.getEndTime().isAfter(bufferedStart));
                    status = bufferOverlap ? "BUFFER" : "FREE";
                }
            }

            slots.add(new TimeSlotView(cursor, slotEnd, cursor.format(TIME_LABEL_FMT), status));
            cursor = cursor.plusMinutes(30);
        }

        return new AvailabilityResult(stationId, targetDate, arenaClock.zoneName(), durationMinutes, slots);
    }

    @Transactional
    public Booking createBooking(
            Long userId,
            Long stationId,
            LocalDateTime startTime,
            int durationMinutes,
            Integer requestedPlayers) {
        validateDuration(durationMinutes);
        LocalDateTime now = arenaClock.now();
        if (startTime.isBefore(now.minusMinutes(3))) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Start time cannot be in the past");
        }
        if (startTime.isAfter(now.plusDays(MAX_ADVANCE_DAYS))) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Bookings can only be made up to " + MAX_ADVANCE_DAYS + " days in advance");
        }

        LocalDateTime endTime = startTime.plusMinutes(durationMinutes);
        validateArenaHours(startTime, endTime);

        // Lock station row to prevent race-condition double bookings
        Station station = stationRepository.findByIdForUpdate(stationId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Station not found"));

        int playerCount = requestedPlayers != null ? requestedPlayers : 1;
        if (playerCount < 1 || playerCount > station.getMaxCapacity()) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "This booth supports 1 to " + station.getMaxCapacity() + " player(s)");
        }

        if (station.getStatus() != StationStatus.AVAILABLE) {
            throw new ApiException(HttpStatus.CONFLICT, "Station is currently under maintenance");
        }

        LocalDateTime bufferedStart = startTime.minusMinutes(TURNAROUND_BUFFER_MINUTES);
        LocalDateTime bufferedEnd = endTime.plusMinutes(TURNAROUND_BUFFER_MINUTES);
        if (bookingRepository.existsOverlappingBooking(stationId, bufferedStart, bufferedEnd)) {
            throw new ApiException(HttpStatus.CONFLICT,
                    "This station is booked or within the " + TURNAROUND_BUFFER_MINUTES
                            + "-minute turnaround cleanup buffer around another session");
        }

        User user = userRepository.findByIdForUpdate(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));

        if (user.getRole() != Role.ADMIN) {
            long concurrent = bookingRepository.countUserOverlappingBookings(userId, startTime, endTime);
            if (concurrent >= MAX_CONCURRENT_USER_BOOKINGS) {
                throw new ApiException(HttpStatus.CONFLICT,
                        "Booking limit reached: max " + MAX_CONCURRENT_USER_BOOKINGS
                                + " overlapping bookings allowed per player");
            }
            long upcomingTotal = bookingRepository.countByUserIdAndStatusIn(
                    userId, List.of(BookingStatus.CONFIRMED, BookingStatus.ACTIVE));
            if (upcomingTotal >= MAX_UPCOMING_USER_BOOKINGS) {
                throw new ApiException(HttpStatus.BAD_REQUEST,
                        "You already have " + MAX_UPCOMING_USER_BOOKINGS
                                + " active or upcoming bookings. Complete or cancel one before booking more.");
            }
        }

        QuoteResult quote = calculateQuote(userId, stationId, startTime, durationMinutes, playerCount);

        if (user.getWalletBalance().compareTo(quote.finalPrice()) < 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Insufficient wallet balance (₹" + user.getWalletBalance()
                            + "). Need ₹" + quote.finalPrice());
        }

        if (quote.freeMinutesUsed() > 0) {
            UserMembership um = membershipService.getActiveMembership(userId)
                    .orElseThrow(() -> new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "Membership missing"));
            um.setRemainingMinutes(um.getRemainingMinutes() - quote.freeMinutesUsed());
            userMembershipRepository.save(um);
        }

        if (quote.finalPrice().compareTo(BigDecimal.ZERO) > 0) {
            user.setWalletBalance(user.getWalletBalance().subtract(quote.finalPrice()));
            userRepository.save(user);
            walletService.recordTransaction(
                    user,
                    quote.finalPrice().negate(),
                    TransactionType.BOOKING_PAYMENT,
                    "Booked " + station.getCode() + " (" + durationMinutes + " mins)"
            );
        }

        Booking booking = new Booking();
        booking.setUser(user);
        booking.setStation(station);
        booking.setStartTime(startTime);
        booking.setEndTime(endTime);
        booking.setDurationMinutes(durationMinutes);
        booking.setBasePrice(quote.basePrice());
        booking.setDiscountApplied(quote.discountApplied());
        booking.setFinalPrice(quote.finalPrice());
        booking.setUsedFreeMinutes(quote.freeMinutesUsed());
        booking.setPlayerCount(playerCount);
        booking.setCheckInCode(generateCheckInCode());
        booking.setPaymentSource("WALLET");
        booking.setStatus(BookingStatus.CONFIRMED);
        booking.setCreatedAt(now);

        Booking saved = bookingRepository.save(booking);
        arenaEventService.broadcastAfterCommit("BOOKING_CREATED");
        return saved;
    }

    @Transactional
    public Booking extendBooking(Long userId, Long bookingId, int extraMinutes) {
        if (!ALLOWED_EXTENSIONS.contains(extraMinutes)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Extension must be 30 or 60 minutes");
        }

        Booking booking = bookingRepository.findById(bookingId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Booking not found"));

        if (!booking.getUser().getId().equals(userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You can only extend your own bookings");
        }
        if (booking.getStatus() != BookingStatus.ACTIVE && booking.getStatus() != BookingStatus.CONFIRMED) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Only CONFIRMED or ACTIVE bookings can be extended");
        }

        Station station = stationRepository.findByIdForUpdate(booking.getStation().getId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Station not found"));
        if (station.getStatus() != StationStatus.AVAILABLE) {
            throw new ApiException(HttpStatus.CONFLICT, "Station is currently under maintenance");
        }

        LocalDateTime previousEnd = booking.getEndTime();
        LocalDateTime newEnd = previousEnd.plusMinutes(extraMinutes);
        validateArenaHours(booking.getStartTime(), newEnd);

        LocalDateTime bufferedNewEnd = newEnd.plusMinutes(TURNAROUND_BUFFER_MINUTES);
        if (bookingRepository.existsOverlappingBookingExcludingId(
                station.getId(), bookingId, previousEnd, bufferedNewEnd)) {
            throw new ApiException(HttpStatus.CONFLICT,
                    "Cannot extend: another player has a reservation or cleanup buffer right after your slot");
        }

        User user = userRepository.findByIdForUpdate(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));

        BigDecimal newTotalBase = calculateTieredBasePrice(
                station, booking.getDurationMinutes() + extraMinutes, booking.getPlayerCount());
        BigDecimal deltaBase = newTotalBase.subtract(booking.getBasePrice()).max(BigDecimal.ZERO);
        QuoteResult extraQuote = applyMembershipDiscount(userId, deltaBase, previousEnd, extraMinutes);
        if (user.getWalletBalance().compareTo(extraQuote.finalPrice()) < 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Insufficient wallet balance (₹" + user.getWalletBalance()
                            + "). Need ₹" + extraQuote.finalPrice() + " to extend");
        }

        if (extraQuote.freeMinutesUsed() > 0) {
            UserMembership um = membershipService.getActiveMembership(userId)
                    .orElseThrow(() -> new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "Membership missing"));
            um.setRemainingMinutes(um.getRemainingMinutes() - extraQuote.freeMinutesUsed());
            userMembershipRepository.save(um);
        }

        if (extraQuote.finalPrice().compareTo(BigDecimal.ZERO) > 0) {
            user.setWalletBalance(user.getWalletBalance().subtract(extraQuote.finalPrice()));
            userRepository.save(user);
            walletService.recordTransaction(
                    user,
                    extraQuote.finalPrice().negate(),
                    TransactionType.BOOKING_PAYMENT,
                    "Extended booking #" + booking.getId() + " (" + station.getCode() + " +" + extraMinutes + "m)"
            );
        }

        booking.setEndTime(newEnd);
        booking.setDurationMinutes(booking.getDurationMinutes() + extraMinutes);
        booking.setBasePrice(booking.getBasePrice().add(extraQuote.basePrice()));
        booking.setDiscountApplied(booking.getDiscountApplied().add(extraQuote.discountApplied()));
        booking.setFinalPrice(booking.getFinalPrice().add(extraQuote.finalPrice()));
        booking.setUsedFreeMinutes(booking.getUsedFreeMinutes() + extraQuote.freeMinutesUsed());

        Booking saved = bookingRepository.save(booking);
        arenaEventService.broadcastAfterCommit("BOOKING_EXTENDED");
        return saved;
    }

    @Transactional
    public Booking createWalkInBooking(
            Long staffUserId,
            Long stationId,
            String guestName,
            String guestPhone,
            int durationMinutes,
            Integer requestedPlayers,
            String paymentSource) {
        validateDuration(durationMinutes);
        if (guestName == null || guestName.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Guest name is required for walk-in booking");
        }
        String method = paymentSource != null && !paymentSource.isBlank()
                ? paymentSource.trim().toUpperCase()
                : "CASH";
        if (!method.equals("CASH") && !method.equals("DESK_UPI") && !method.equals("DESK_CARD")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Walk-in payment must be CASH, DESK_UPI, or DESK_CARD");
        }

        LocalDateTime startTime = arenaClock.now();
        LocalDateTime endTime = startTime.plusMinutes(durationMinutes);
        validateArenaHours(startTime, endTime);

        Station station = stationRepository.findByIdForUpdate(stationId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Station not found"));
        if (station.getStatus() != StationStatus.AVAILABLE) {
            throw new ApiException(HttpStatus.CONFLICT, "Station is under maintenance");
        }

        int playerCount = requestedPlayers != null ? requestedPlayers : 1;
        if (playerCount < 1 || playerCount > station.getMaxCapacity()) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "This booth supports 1 to " + station.getMaxCapacity() + " player(s)");
        }

        LocalDateTime bufferedStart = startTime.minusMinutes(TURNAROUND_BUFFER_MINUTES);
        LocalDateTime bufferedEnd = endTime.plusMinutes(TURNAROUND_BUFFER_MINUTES);
        if (bookingRepository.existsOverlappingBooking(stationId, bufferedStart, bufferedEnd)) {
            throw new ApiException(HttpStatus.CONFLICT,
                    "Station is currently occupied or within the 10-min cleanup buffer of an upcoming booking");
        }

        User staff = userRepository.findById(staffUserId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Staff user not found"));

        BigDecimal basePrice = calculateTieredBasePrice(station, durationMinutes, playerCount);

        Booking booking = new Booking();
        booking.setUser(staff);
        booking.setStation(station);
        booking.setStartTime(startTime);
        booking.setEndTime(endTime);
        booking.setDurationMinutes(durationMinutes);
        booking.setBasePrice(basePrice);
        booking.setDiscountApplied(BigDecimal.ZERO);
        booking.setFinalPrice(basePrice);
        booking.setUsedFreeMinutes(0);
        booking.setPlayerCount(playerCount);
        booking.setCheckInCode(generateCheckInCode());
        booking.setGuestName(guestName.trim());
        booking.setGuestPhone(guestPhone != null && !guestPhone.isBlank() ? guestPhone.trim() : null);
        booking.setPaymentSource(method);
        booking.setStatus(BookingStatus.ACTIVE);
        booking.setCreatedAt(startTime);

        Booking saved = bookingRepository.save(booking);
        arenaEventService.broadcastAfterCommit("WALKIN_CREATED");
        return saved;
    }

    @Transactional
    public Booking reassignBooking(Long bookingId, Long targetStationId) {
        Booking booking = bookingRepository.findById(bookingId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Booking not found"));
        if (booking.getStatus() != BookingStatus.CONFIRMED && booking.getStatus() != BookingStatus.ACTIVE) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Only CONFIRMED or ACTIVE bookings can be moved");
        }
        if (booking.getStation().getId().equals(targetStationId)) {
            return booking;
        }

        Station target = stationRepository.findByIdForUpdate(targetStationId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Target station not found"));
        if (target.getStatus() != StationStatus.AVAILABLE) {
            throw new ApiException(HttpStatus.CONFLICT, "Target station is under maintenance");
        }
        if (target.getMaxCapacity() < booking.getPlayerCount()) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    target.getCode() + " supports max " + target.getMaxCapacity() + " player(s)");
        }

        LocalDateTime bufferedStart = booking.getStartTime().minusMinutes(TURNAROUND_BUFFER_MINUTES);
        LocalDateTime bufferedEnd = booking.getEndTime().plusMinutes(TURNAROUND_BUFFER_MINUTES);
        if (bookingRepository.existsOverlappingBookingExcludingId(target.getId(), bookingId, bufferedStart, bufferedEnd)) {
            throw new ApiException(HttpStatus.CONFLICT,
                    target.getCode() + " is booked or in cleanup buffer during this slot");
        }

        Station previous = booking.getStation();
        booking.setStation(target);
        Booking saved = bookingRepository.save(booking);
        waitlistService.notifyWaitlistForSlot(previous, booking.getStartTime().toLocalDate());
        arenaEventService.broadcastAfterCommit("BOOKING_REASSIGNED");
        return saved;
    }

    @Transactional
    public MaintenanceResult handleStationMaintenance(Long stationId) {
        LocalDateTime now = arenaClock.now();
        List<Booking> affected = bookingRepository.findByStationIdAndStatusInAndEndTimeAfterOrderByStartTimeAsc(
                stationId, List.of(BookingStatus.CONFIRMED, BookingStatus.ACTIVE), now);
        if (affected.isEmpty()) {
            return new MaintenanceResult(0, 0, List.of());
        }

        Station broken = stationRepository.findById(stationId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Station not found"));

        List<Station> candidates = stationRepository.findByTypeOrderByCodeAsc(broken.getType()).stream()
                .filter(s -> !s.getId().equals(stationId) && s.getStatus() == StationStatus.AVAILABLE)
                .toList();

        int moved = 0;
        int refunded = 0;
        List<String> details = new ArrayList<>();

        for (Booking booking : affected) {
            Station replacement = null;
            LocalDateTime bufferedStart = booking.getStartTime().minusMinutes(TURNAROUND_BUFFER_MINUTES);
            LocalDateTime bufferedEnd = booking.getEndTime().plusMinutes(TURNAROUND_BUFFER_MINUTES);

            for (Station cand : candidates) {
                if (cand.getMaxCapacity() < booking.getPlayerCount()) {
                    continue;
                }
                if (!bookingRepository.existsOverlappingBookingExcludingId(
                        cand.getId(), booking.getId(), bufferedStart, bufferedEnd)) {
                    replacement = cand;
                    break;
                }
            }

            if (replacement != null) {
                booking.setStation(replacement);
                bookingRepository.save(booking);
                moved++;
                details.add("Moved booking #" + booking.getId() + " (" + booking.getCheckInCode()
                        + ") to " + replacement.getCode());
            } else {
                booking.setStatus(BookingStatus.CANCELLED);
                BigDecimal refund = "WALLET".equalsIgnoreCase(booking.getPaymentSource())
                        ? booking.getFinalPrice()
                        : BigDecimal.ZERO;
                booking.setRefundedAmount(booking.getFinalPrice());
                bookingRepository.save(booking);

                if (refund.compareTo(BigDecimal.ZERO) > 0) {
                    User user = userRepository.findByIdForUpdate(booking.getUser().getId()).orElse(booking.getUser());
                    user.setWalletBalance(user.getWalletBalance().add(refund));
                    userRepository.save(user);
                    walletService.recordTransaction(
                            user,
                            refund,
                            TransactionType.REFUND,
                            "100% maintenance refund for booking #" + booking.getId() + " (" + broken.getCode() + ")"
                    );
                }
                if (booking.getUsedFreeMinutes() > 0) {
                    membershipService.getActiveMembership(booking.getUser().getId()).ifPresent(um -> {
                        um.setRemainingMinutes(um.getRemainingMinutes() + booking.getUsedFreeMinutes());
                        userMembershipRepository.save(um);
                    });
                }
                refunded++;
                details.add("Refunded booking #" + booking.getId() + " (no free " + broken.getType() + " rig available)");
            }
        }

        arenaEventService.broadcastAfterCommit("STATION_MAINTENANCE_HANDLED");
        return new MaintenanceResult(moved, refunded, details);
    }

    private String generateCheckInCode() {
        StringBuilder sb = new StringBuilder("NX-");
        for (int i = 0; i < 6; i++) {
            sb.append(CODE_CHARS.charAt(RANDOM.nextInt(CODE_CHARS.length())));
        }
        return sb.toString();
    }

    @Transactional
    public Booking cancelBooking(Long userId, Long bookingId) {
        Booking booking = bookingRepository.findById(bookingId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Booking not found"));

        if (!booking.getUser().getId().equals(userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You can only cancel your own bookings");
        }
        if (booking.getStatus() != BookingStatus.CONFIRMED) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Only CONFIRMED bookings can be cancelled");
        }

        long minutesUntilStart = Duration.between(arenaClock.now(), booking.getStartTime()).toMinutes();
        int refundPercent;
        BigDecimal refundAmount;
        int refundFreeMinutes;

        if (minutesUntilStart >= FULL_REFUND_MIN_MINUTES) {
            refundPercent = 100;
            refundAmount = booking.getFinalPrice();
            refundFreeMinutes = booking.getUsedFreeMinutes();
        } else if (minutesUntilStart >= PARTIAL_REFUND_MIN_MINUTES) {
            refundPercent = 50;
            refundAmount = booking.getFinalPrice()
                    .multiply(new BigDecimal("0.50"))
                    .setScale(2, RoundingMode.HALF_UP);
            refundFreeMinutes = booking.getUsedFreeMinutes() / 2;
        } else {
            refundPercent = 0;
            refundAmount = BigDecimal.ZERO;
            refundFreeMinutes = 0;
        }

        booking.setStatus(BookingStatus.CANCELLED);
        booking.setRefundedAmount(refundAmount);
        bookingRepository.save(booking);

        // Tiered wallet refund + membership minutes restoration
        User user = userRepository.findByIdForUpdate(booking.getUser().getId()).orElse(booking.getUser());
        if (refundAmount.compareTo(BigDecimal.ZERO) > 0) {
            user.setWalletBalance(user.getWalletBalance().add(refundAmount));
            userRepository.save(user);
            walletService.recordTransaction(
                    user,
                    refundAmount,
                    TransactionType.REFUND,
                    "Cancelled booking #" + booking.getId()
                            + " (" + booking.getStation().getCode() + " • " + refundPercent + "% refund)"
            );
        }
        if (refundFreeMinutes > 0) {
            membershipService.getActiveMembership(userId).ifPresent(um -> {
                um.setRemainingMinutes(um.getRemainingMinutes() + refundFreeMinutes);
                userMembershipRepository.save(um);
            });
        }
        waitlistService.notifyWaitlistForSlot(booking.getStation(), booking.getStartTime().toLocalDate());
        arenaEventService.broadcastAfterCommit("BOOKING_CANCELLED");
        return booking;
    }

    public List<Booking> getUserBookings(Long userId) {
        return bookingRepository.findByUserIdOrderByStartTimeDesc(userId);
    }

    public List<Booking> getAllBookings() {
        return bookingRepository.findAllByOrderByStartTimeDesc();
    }

    @Transactional
    public Booking updateBookingStatus(Long bookingId, BookingStatus status) {
        Booking booking = bookingRepository.findById(bookingId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Booking not found"));
        booking.setStatus(status);
        Booking saved = bookingRepository.save(booking);
        if (status == BookingStatus.CANCELLED || status == BookingStatus.NO_SHOW) {
            waitlistService.notifyWaitlistForSlot(booking.getStation(), booking.getStartTime().toLocalDate());
        }
        arenaEventService.broadcastAfterCommit("BOOKING_STATUS_CHANGED");
        return saved;
    }

    @Transactional
    public Booking checkInByCode(String rawCode) {
        String code = rawCode.trim().toUpperCase();
        // Support scanning full QR payload (NEXUSPLAY:NX-XXXXXX:PC-01) or bare code (NX-XXXXXX)
        if (code.startsWith("NEXUSPLAY:")) {
            String[] parts = code.split(":");
            if (parts.length >= 2) {
                code = parts[1];
            }
        }
        final String lookup = code;
        Booking booking = bookingRepository.findByCheckInCodeIgnoreCase(lookup)
                .or(() -> {
                    if (lookup.startsWith("NX-") && lookup.substring(3).chars().allMatch(Character::isDigit)) {
                        return bookingRepository.findById(Long.parseLong(lookup.substring(3)));
                    }
                    return Optional.empty();
                })
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "No booking found for pass code: " + lookup));

        if (booking.getStatus() == BookingStatus.ACTIVE) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Pass " + booking.getCheckInCode() + " is already checked in");
        }
        if (booking.getStatus() != BookingStatus.CONFIRMED) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Pass is " + booking.getStatus() + " and cannot be checked in");
        }
        LocalDateTime now = arenaClock.now();
        if (now.isBefore(booking.getStartTime().minusMinutes(30))) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Too early to check in — check-in opens 30 minutes before session start ("
                            + booking.getStartTime().format(TIME_LABEL_FMT) + " IST)");
        }
        if (now.isAfter(booking.getStartTime().plusMinutes(NO_SHOW_GRACE_MINUTES))) {
            booking.setStatus(BookingStatus.NO_SHOW);
            bookingRepository.save(booking);
            waitlistService.notifyWaitlistForSlot(booking.getStation(), booking.getStartTime().toLocalDate());
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Pass expired (past the " + NO_SHOW_GRACE_MINUTES
                            + "-minute no-show grace period) and station was released");
        }
        booking.setStatus(BookingStatus.ACTIVE);
        Booking saved = bookingRepository.save(booking);
        arenaEventService.broadcastAfterCommit("BOOKING_CHECKED_IN");
        return saved;
    }

    private void validateArenaHours(LocalDateTime startTime, LocalDateTime endTime) {
        boolean sameDay = startTime.toLocalDate().equals(endTime.toLocalDate());
        LocalTime startLocal = startTime.toLocalTime();
        LocalTime endLocal = endTime.toLocalTime();
        if (!sameDay || startLocal.isBefore(ARENA_OPEN_TIME) || endLocal.isAfter(ARENA_CLOSE_TIME)) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Sessions must start and finish within Arena operating hours (10:00 AM – 11:30 PM "
                            + arenaClock.zoneName() + ")");
        }
    }

    private void validateDuration(int durationMinutes) {
        if (!ALLOWED_DURATIONS.contains(durationMinutes)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Duration must be 30, 60, 90, 120, or 180 minutes");
        }
    }
}
