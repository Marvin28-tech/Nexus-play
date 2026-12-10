package com.nexusplay.booking;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface BookingRepository extends JpaRepository<Booking, Long> {

    @Query("""
            SELECT COUNT(b) > 0 FROM Booking b
            WHERE b.station.id = :stationId
              AND b.status IN ('CONFIRMED', 'ACTIVE')
              AND b.startTime < :endTime
              AND b.endTime > :startTime
            """)
    boolean existsOverlappingBooking(
            @Param("stationId") Long stationId,
            @Param("startTime") LocalDateTime startTime,
            @Param("endTime") LocalDateTime endTime);

    @Query("""
            SELECT COUNT(b) > 0 FROM Booking b
            WHERE b.station.id = :stationId
              AND b.id <> :excludeBookingId
              AND b.status IN ('CONFIRMED', 'ACTIVE')
              AND b.startTime < :endTime
              AND b.endTime > :startTime
            """)
    boolean existsOverlappingBookingExcludingId(
            @Param("stationId") Long stationId,
            @Param("excludeBookingId") Long excludeBookingId,
            @Param("startTime") LocalDateTime startTime,
            @Param("endTime") LocalDateTime endTime);

    @Query("""
            SELECT b FROM Booking b
            WHERE b.station.id = :stationId
              AND b.status IN ('CONFIRMED', 'ACTIVE')
              AND b.startTime < :rangeEnd
              AND b.endTime > :rangeStart
            ORDER BY b.startTime ASC
            """)
    List<Booking> findActiveStationBookingsInRange(
            @Param("stationId") Long stationId,
            @Param("rangeStart") LocalDateTime rangeStart,
            @Param("rangeEnd") LocalDateTime rangeEnd);

    List<Booking> findByStationIdAndStatusInAndEndTimeAfterOrderByStartTimeAsc(
            Long stationId, List<BookingStatus> statuses, LocalDateTime now);

    @Query("""
            SELECT COUNT(b) FROM Booking b
            WHERE b.user.id = :userId
              AND b.status IN ('CONFIRMED', 'ACTIVE')
              AND b.startTime < :endTime
              AND b.endTime > :startTime
            """)
    long countUserOverlappingBookings(
            @Param("userId") Long userId,
            @Param("startTime") LocalDateTime startTime,
            @Param("endTime") LocalDateTime endTime);

    long countByUserIdAndStatusIn(Long userId, List<BookingStatus> statuses);

    Optional<Booking> findByCheckInCodeIgnoreCase(String checkInCode);

    List<Booking> findByUserIdOrderByStartTimeDesc(Long userId);

    List<Booking> findAllByOrderByStartTimeDesc();

    @Query("SELECT b FROM Booking b WHERE b.status = 'CONFIRMED' AND b.startTime <= :cutoff")
    List<Booking> findNoShowBookings(@Param("cutoff") LocalDateTime cutoff);

    @Query("""
            SELECT b FROM Booking b
            WHERE b.status = 'CONFIRMED'
              AND (b.reminderSent IS NULL OR b.reminderSent = false)
              AND b.startTime > :windowStart
              AND b.startTime <= :windowEnd
            """)
    List<Booking> findBookingsNeedingReminder(
            @Param("windowStart") LocalDateTime windowStart,
            @Param("windowEnd") LocalDateTime windowEnd);

    @Query("SELECT b FROM Booking b WHERE b.status IN ('CONFIRMED', 'ACTIVE') AND b.endTime <= :now")
    List<Booking> findExpiredBookings(@Param("now") LocalDateTime now);

    @Query("""
            SELECT b FROM Booking b
            WHERE b.status IN ('CONFIRMED', 'ACTIVE')
              AND b.endTime > :now
            ORDER BY b.startTime ASC
            """)
    List<Booking> findUpcomingAndActiveBookings(@Param("now") LocalDateTime now);

    long countByStatusIn(List<BookingStatus> statuses);

    @Query("""
            SELECT COALESCE(SUM(b.finalPrice - COALESCE(b.refundedAmount, 0)), 0)
            FROM Booking b
            """)
    BigDecimal sumTotalRevenue();
}
