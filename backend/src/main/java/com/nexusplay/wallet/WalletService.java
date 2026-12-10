package com.nexusplay.wallet;

import com.nexusplay.auth.User;
import com.nexusplay.auth.UserRepository;
import com.nexusplay.common.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class WalletService {

    private final WalletTransactionRepository txRepository;
    private final UserRepository userRepository;

    public WalletService(WalletTransactionRepository txRepository, UserRepository userRepository) {
        this.txRepository = txRepository;
        this.userRepository = userRepository;
    }

    @Transactional
    public WalletTransaction creditVerifiedPayment(
            Long userId,
            BigDecimal amount,
            String paymentMethod,
            String paymentReference,
            String idempotencyKey,
            String description) {

        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Credit amount must be positive");
        }

        String key = idempotencyKey != null && !idempotencyKey.isBlank()
                ? idempotencyKey.trim()
                : UUID.randomUUID().toString();

        Optional<WalletTransaction> existing = txRepository.findByIdempotencyKey(key);
        if (existing.isPresent()) {
            WalletTransaction tx = existing.get();
            if (!tx.getUser().getId().equals(userId)) {
                throw new ApiException(HttpStatus.CONFLICT, "Duplicate idempotency key");
            }
            return tx;
        }

        User user = userRepository.findByIdForUpdate(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));

        user.setWalletBalance(user.getWalletBalance().add(amount));
        userRepository.save(user);

        String method = paymentMethod != null && !paymentMethod.isBlank()
                ? paymentMethod.trim().toUpperCase()
                : "RAZORPAY";
        String reference = paymentReference != null ? paymentReference.trim() : "";

        WalletTransaction tx = new WalletTransaction();
        tx.setUser(user);
        tx.setAmount(amount);
        tx.setBalanceAfter(user.getWalletBalance());
        tx.setType(TransactionType.TOPUP);
        tx.setDescription(description != null && !description.isBlank()
                ? description
                : "Wallet top-up via " + method);
        tx.setPaymentMethod(method);
        tx.setPaymentReference(reference);
        tx.setIdempotencyKey(key);
        return txRepository.save(tx);
    }

    @Transactional
    public void recordTransaction(
            User user,
            BigDecimal signedAmount,
            TransactionType type,
            String description) {
        WalletTransaction tx = new WalletTransaction();
        tx.setUser(user);
        tx.setAmount(signedAmount);
        tx.setBalanceAfter(user.getWalletBalance());
        tx.setType(type);
        tx.setDescription(description);
        tx.setPaymentMethod("WALLET");
        tx.setIdempotencyKey(UUID.randomUUID().toString());
        txRepository.save(tx);
    }

    public List<WalletTransaction> getUserTransactions(Long userId) {
        return txRepository.findByUserIdOrderByCreatedAtDesc(userId);
    }
}
