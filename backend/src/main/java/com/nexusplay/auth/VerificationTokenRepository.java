package com.nexusplay.auth;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface VerificationTokenRepository extends JpaRepository<VerificationToken, Long> {
    Optional<VerificationToken> findFirstByEmailAndPurposeAndUsedFalseOrderByCreatedAtDesc(
            String email, VerificationPurpose purpose);
}
