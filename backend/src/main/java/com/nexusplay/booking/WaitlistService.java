package com.nexusplay.booking;

import com.nexusplay.auth.User;
import com.nexusplay.auth.UserRepository;
import com.nexusplay.common.ApiException;
import com.nexusplay.common.ArenaClock;
import com.nexusplay.events.ArenaEventService;
import com.nexusplay.station.Station;
import com.nexusplay.station.StationRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Service
public class WaitlistService {

    private final StationWaitlistRepository waitlistRepository;
    private final StationRepository stationRepository;
    private final UserRepository userRepository;
    private final ArenaClock arenaClock;
    private final ArenaEventService arenaEventService;

    public WaitlistService(
            StationWaitlistRepository waitlistRepository,
            StationRepository stationRepository,
            UserRepository userRepository,
            ArenaClock arenaClock,
            ArenaEventService arenaEventService) {
        this.waitlistRepository = waitlistRepository;
        this.stationRepository = stationRepository;
        this.userRepository = userRepository;
        this.arenaClock = arenaClock;
        this.arenaEventService = arenaEventService;
    }

    @Transactional
    public StationWaitlist joinWaitlist(Long userId, Long stationId, LocalDate preferredDate) {
        LocalDate today = arenaClock.today();
        LocalDate date = preferredDate != null ? preferredDate : today;
        if (date.isBefore(today) || date.isAfter(today.plusDays(BookingService.MAX_ADVANCE_DAYS))) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Waitlist date must be between today and " + BookingService.MAX_ADVANCE_DAYS + " days ahead");
        }

        Optional<StationWaitlist> existing = waitlistRepository
                .findByUserIdAndStationIdAndPreferredDateAndNotifiedFalse(userId, stationId, date);
        if (existing.isPresent()) {
            return existing.get();
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));
        Station station = stationRepository.findById(stationId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Station not found"));

        StationWaitlist entry = new StationWaitlist();
        entry.setUser(user);
        entry.setStation(station);
        entry.setPreferredDate(date);
        entry.setCreatedAt(arenaClock.now());
        return waitlistRepository.save(entry);
    }

    public List<StationWaitlist> getUserWaitlist(Long userId) {
        return waitlistRepository.findByUserIdOrderByCreatedAtDesc(userId);
    }

    @Transactional
    public void removeWaitlist(Long userId, Long waitlistId) {
        StationWaitlist entry = waitlistRepository.findById(waitlistId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Waitlist entry not found"));
        if (!entry.getUser().getId().equals(userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Not allowed to remove another player's waitlist entry");
        }
        waitlistRepository.delete(entry);
    }

    @Transactional
    public void notifyWaitlistForSlot(Station station, LocalDate date) {
        List<StationWaitlist> waiting = waitlistRepository
                .findByStationIdAndPreferredDateAndNotifiedFalse(station.getId(), date);
        if (waiting.isEmpty()) {
            return;
        }
        LocalDateTime now = arenaClock.now();
        for (StationWaitlist entry : waiting) {
            entry.setNotified(true);
            entry.setNotifiedAt(now);
        }
        waitlistRepository.saveAll(waiting);
        arenaEventService.broadcastAfterCommit("WAITLIST_SLOT_OPENED");
    }
}
