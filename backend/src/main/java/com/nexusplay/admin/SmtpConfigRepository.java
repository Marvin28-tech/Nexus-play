package com.nexusplay.admin;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface SmtpConfigRepository extends JpaRepository<SmtpConfig, Long> {
    Optional<SmtpConfig> findFirstByOrderByIdAsc();
}
