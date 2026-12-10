package com.nexusplay.booking;

import com.nexusplay.common.ArenaClock;
import com.nexusplay.events.ArenaEventService;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Component
public class BookingScheduler {

    private final BookingRepository bookingRepository;
    private final ArenaEventService arenaEventService;
    private final ArenaClock arenaClock;
    private final WaitlistService waitlistService;

    public BookingScheduler(
            BookingRepository bookingRepository,
            ArenaEventService arenaEventService,
            ArenaClock arenaClock,
            WaitlistService waitlistService) {
        this.bookingRepository = bookingRepository;
        this.arenaEventService = arenaEventService;
        this.arenaClock = arenaClock;
        this.waitlistService = waitlistService;
    }

    @Scheduled(fixedRate = 5000)
    @Transactional
    public void processBookingLifecycle() {
        LocalDateTime now = arenaClock.now();
        boolean changed = false;

        // Auto-release unclaimed CONFIRMED bookings past the no-show grace window (IST)
        LocalDateTime noShowCutoff = now.minusMinutes(BookingService.NO_SHOW_GRACE_MINUTES);
        List<Booking> noShows = bookingRepository.findNoShowBookings(noShowCutoff);
        if (!noShows.isEmpty()) {
            for (Booking booking : noShows) {
                booking.setStatus(BookingStatus.NO_SHOW);
            }
            bookingRepository.saveAll(noShows);
            for (Booking booking : noShows) {
                waitlistService.notifyWaitlistForSlot(booking.getStation(), booking.getStartTime().toLocalDate());
            }
            changed = true;
        }

        // Complete sessions whose scheduled end time has elapsed
        List<Booking> expired = bookingRepository.findExpiredBookings(now);
        if (!expired.isEmpty()) {
            for (Booking booking : expired) {
                booking.setStatus(booking.getStatus() == BookingStatus.CONFIRMED
                        ? BookingStatus.NO_SHOW
                        : BookingStatus.COMPLETED);
            }
            bookingRepository.saveAll(expired);
            changed = true;
        }

        if (changed) {
            arenaEventService.broadcastAfterCommit("BOOKING_LIFECYCLE");
        }
    }
}
