package com.nexusplay.booking;

import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface StationWaitlistRepository extends JpaRepository<StationWaitlist, Long> {
    List<StationWaitlist> findByUserIdOrderByCreatedAtDesc(Long userId);
    Optional<StationWaitlist> findByUserIdAndStationIdAndPreferredDateAndNotifiedFalse(
            Long userId, Long stationId, LocalDate preferredDate);
    List<StationWaitlist> findByStationIdAndPreferredDateAndNotifiedFalse(
            Long stationId, LocalDate preferredDate);
}
