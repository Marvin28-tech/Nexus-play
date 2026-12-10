package com.nexusplay.booking;

import com.nexusplay.auth.UserPrincipal;
import com.nexusplay.common.ArenaClock;
import com.nexusplay.membership.UserMembershipRepository;
import com.nexusplay.station.StationType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@RestController
public class BookingController {

    private final BookingService bookingService;
    private final BookingRepository bookingRepository;
    private final UserMembershipRepository userMembershipRepository;
    private final ArenaClock arenaClock;

    public BookingController(
            BookingService bookingService,
            BookingRepository bookingRepository,
            UserMembershipRepository userMembershipRepository,
            ArenaClock arenaClock) {
        this.bookingService = bookingService;
        this.bookingRepository = bookingRepository;
        this.userMembershipRepository = userMembershipRepository;
        this.arenaClock = arenaClock;
    }

    public record CreateBookingRequest(
            @NotNull Long stationId,
            @NotNull LocalDateTime startTime,
            @NotNull Integer durationMinutes,
            Integer playerCount) {}

    public record ExtendBookingRequest(@NotNull Integer extraMinutes) {}

    public record ReassignBookingRequest(@NotNull Long bookingId, @NotNull Long targetStationId) {}

    public record WalkInBookingRequest(
            @NotNull Long stationId,
            @NotBlank String guestName,
            String guestPhone,
            @NotNull Integer durationMinutes,
            Integer playerCount,
            String paymentSource) {}

    public record UpdateStatusRequest(@NotNull BookingStatus status) {}

    public record CheckInRequest(@NotBlank String checkInCode) {}

    public record BookingDto(
            Long id,
            Long stationId,
            String stationCode,
            String stationName,
            StationType stationType,
            String stationImageUrl,
            int stationMaxCapacity,
            String playerUsername,
            String playerPhone,
            String guestName,
            String guestPhone,
            String paymentSource,
            int playerCount,
            String checkInCode,
            LocalDateTime startTime,
            LocalDateTime endTime,
            int durationMinutes,
            BigDecimal basePrice,
            BigDecimal discountApplied,
            BigDecimal finalPrice,
            BigDecimal refundedAmount,
            int usedFreeMinutes,
            BookingStatus status) {
        public static BookingDto from(Booking b) {
            return new BookingDto(
                    b.getId(),
                    b.getStation().getId(),
                    b.getStation().getCode(),
                    b.getStation().getName(),
                    b.getStation().getType(),
                    b.getStation().getImageUrl(),
                    b.getStation().getMaxCapacity(),
                    b.getUser().getUsername(),
                    b.getUser().getPhone(),
                    b.getGuestName(),
                    b.getGuestPhone(),
                    b.getPaymentSource(),
                    b.getPlayerCount(),
                    b.getCheckInCode(),
                    b.getStartTime(),
                    b.getEndTime(),
                    b.getDurationMinutes(),
                    b.getBasePrice(),
                    b.getDiscountApplied(),
                    b.getFinalPrice(),
                    b.getRefundedAmount(),
                    b.getUsedFreeMinutes(),
                    b.getStatus()
            );
        }
    }

    @GetMapping("/api/bookings/policy")
    public Map<String, Object> policy() {
        LocalDateTime now = arenaClock.now();
        return Map.ofEntries(
                Map.entry("turnaroundBufferMinutes", BookingService.TURNAROUND_BUFFER_MINUTES),
                Map.entry("noShowGraceMinutes", BookingService.NO_SHOW_GRACE_MINUTES),
                Map.entry("fullRefundMinMinutes", BookingService.FULL_REFUND_MIN_MINUTES),
                Map.entry("partialRefundMinMinutes", BookingService.PARTIAL_REFUND_MIN_MINUTES),
                Map.entry("maxAdvanceDays", BookingService.MAX_ADVANCE_DAYS),
                Map.entry("maxConcurrentPerUser", BookingService.MAX_CONCURRENT_USER_BOOKINGS),
                Map.entry("arenaOpenTime", BookingService.ARENA_OPEN_TIME.toString()),
                Map.entry("arenaCloseTime", BookingService.ARENA_CLOSE_TIME.toString()),
                Map.entry("arenaTimezone", arenaClock.zoneName()),
                Map.entry("arenaNow", now.withNano(0).toString()),
                Map.entry("allowedDurations", BookingService.ALLOWED_DURATION_LIST)
        );
    }

    @GetMapping("/api/bookings/quote")
    public BookingService.QuoteResult quote(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam Long stationId,
            @RequestParam int durationMinutes,
            @RequestParam(defaultValue = "1") int playerCount,
            @RequestParam(required = false) LocalDateTime startTime) {
        return bookingService.calculateQuote(
                principal.getId(), stationId, startTime, durationMinutes, playerCount);
    }

    @PostMapping("/api/bookings")
    @ResponseStatus(HttpStatus.CREATED)
    public BookingDto create(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody CreateBookingRequest req) {
        Booking booking = bookingService.createBooking(
                principal.getId(), req.stationId(), req.startTime(), req.durationMinutes(), req.playerCount());
        return BookingDto.from(booking);
    }

    @PostMapping("/api/bookings/{id}/extend")
    public BookingDto extend(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @Valid @RequestBody ExtendBookingRequest req) {
        return BookingDto.from(bookingService.extendBooking(principal.getId(), id, req.extraMinutes()));
    }

    @GetMapping("/api/bookings/my")
    public List<BookingDto> myBookings(@AuthenticationPrincipal UserPrincipal principal) {
        return bookingService.getUserBookings(principal.getId())
                .stream()
                .map(BookingDto::from)
                .toList();
    }

    @PostMapping("/api/bookings/{id}/cancel")
    public BookingDto cancel(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id) {
        return BookingDto.from(bookingService.cancelBooking(principal.getId(), id));
    }

    @GetMapping("/api/admin/bookings")
    public List<BookingDto> allBookings() {
        return bookingService.getAllBookings().stream().map(BookingDto::from).toList();
    }

    @PostMapping("/api/admin/bookings/walk-in")
    @ResponseStatus(HttpStatus.CREATED)
    public BookingDto walkIn(
            @AuthenticationPrincipal UserPrincipal adminPrincipal,
            @Valid @RequestBody WalkInBookingRequest req) {
        Booking booking = bookingService.createWalkInBooking(
                adminPrincipal.getId(),
                req.stationId(),
                req.guestName(),
                req.guestPhone(),
                req.durationMinutes(),
                req.playerCount(),
                req.paymentSource()
        );
        return BookingDto.from(booking);
    }

    @PostMapping("/api/admin/bookings/reassign")
    public BookingDto reassign(@Valid @RequestBody ReassignBookingRequest req) {
        return BookingDto.from(bookingService.reassignBooking(req.bookingId(), req.targetStationId()));
    }

    @PatchMapping("/api/admin/bookings/{id}/status")
    public BookingDto updateStatus(@PathVariable Long id, @Valid @RequestBody UpdateStatusRequest req) {
        return BookingDto.from(bookingService.updateBookingStatus(id, req.status()));
    }

    @PostMapping("/api/admin/bookings/check-in")
    public BookingDto checkIn(@Valid @RequestBody CheckInRequest req) {
        return BookingDto.from(bookingService.checkInByCode(req.checkInCode()));
    }

    @GetMapping("/api/admin/summary")
    public Map<String, Object> adminSummary() {
        long activeBookings = bookingRepository.countByStatusIn(List.of(BookingStatus.CONFIRMED, BookingStatus.ACTIVE));
        BigDecimal totalRevenue = bookingRepository.sumTotalRevenue();
        long activeMembers = userMembershipRepository.countByActiveTrueAndExpiryDateAfter(arenaClock.now());
        return Map.of(
                "activeBookings", activeBookings,
                "totalRevenue", totalRevenue,
                "activeMembers", activeMembers
        );
    }
}
