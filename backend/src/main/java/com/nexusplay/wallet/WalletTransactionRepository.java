package com.nexusplay.wallet;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface WalletTransactionRepository extends JpaRepository<WalletTransaction, Long> {
    List<WalletTransaction> findByUserIdOrderByCreatedAtDesc(Long userId);
    List<WalletTransaction> findAllByOrderByCreatedAtDesc();
    Optional<WalletTransaction> findByIdempotencyKey(String idempotencyKey);
}
