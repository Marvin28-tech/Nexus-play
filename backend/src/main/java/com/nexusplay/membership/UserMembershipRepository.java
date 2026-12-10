package com.nexusplay.membership;

import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface UserMembershipRepository extends JpaRepository<UserMembership, Long> {
    Optional<UserMembership> findFirstByUserIdAndActiveTrueAndExpiryDateAfter(Long userId, LocalDateTime now);
    List<UserMembership> findByUserIdAndActiveTrue(Long userId);
    long countByActiveTrueAndExpiryDateAfter(LocalDateTime now);
}
