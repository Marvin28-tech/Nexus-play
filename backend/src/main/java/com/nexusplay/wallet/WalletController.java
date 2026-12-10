package com.nexusplay.wallet;

import com.nexusplay.auth.Role;
import com.nexusplay.auth.User;
import com.nexusplay.auth.UserPrincipal;
import com.nexusplay.auth.UserRepository;
import com.nexusplay.common.ApiException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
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
public class WalletController {

    private final UserRepository userRepository;
    private final WalletService walletService;

    public WalletController(UserRepository userRepository, WalletService walletService) {
        this.userRepository = userRepository;
        this.walletService = walletService;
    }

    public record CounterTopUpRequest(
            @NotBlank String playerIdentifier,
            @NotNull @DecimalMin("50.00") @DecimalMax("50000.00") BigDecimal amount,
            String paymentMethod,
            String paymentReference,
            String idempotencyKey) {}

    public record AdminUserSummaryDto(
            Long id,
            String username,
            String email,
            String phone,
            Role role,
            BigDecimal walletBalance) {
        static AdminUserSummaryDto from(User u) {
            return new AdminUserSummaryDto(
                    u.getId(), u.getUsername(), u.getEmail(), u.getPhone(), u.getRole(), u.getWalletBalance());
        }
    }

    public record TransactionDto(
            Long id,
            BigDecimal amount,
            BigDecimal balanceAfter,
            TransactionType type,
            String description,
            String paymentMethod,
            String paymentReference,
            LocalDateTime createdAt) {
        static TransactionDto from(WalletTransaction tx) {
            return new TransactionDto(
                    tx.getId(),
                    tx.getAmount(),
                    tx.getBalanceAfter(),
                    tx.getType(),
                    tx.getDescription(),
                    tx.getPaymentMethod(),
                    tx.getPaymentReference(),
                    tx.getCreatedAt()
            );
        }
    }

    @GetMapping("/api/wallet/me")
    public Map<String, Object> balance(@AuthenticationPrincipal UserPrincipal principal) {
        User user = userRepository.findById(principal.getId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));
        return Map.of("walletBalance", user.getWalletBalance());
    }

    @GetMapping("/api/wallet/transactions")
    public List<TransactionDto> transactions(@AuthenticationPrincipal UserPrincipal principal) {
        return walletService.getUserTransactions(principal.getId()).stream()
                .map(TransactionDto::from)
                .toList();
    }

    @GetMapping("/api/admin/users")
    public List<AdminUserSummaryDto> listUsers() {
        return userRepository.findAllByOrderByUsernameAsc().stream()
                .map(AdminUserSummaryDto::from)
                .toList();
    }

    @PostMapping("/api/admin/wallet/counter-topup")
    public Map<String, Object> counterTopUp(
            @AuthenticationPrincipal UserPrincipal adminPrincipal,
            @Valid @RequestBody CounterTopUpRequest req) {
        String identifier = req.playerIdentifier().trim();
        User targetUser = userRepository.findByEmail(identifier)
                .or(() -> userRepository.findByUsernameIgnoreCase(identifier))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND,
                        "No player found matching email or username: " + identifier));

        String method = req.paymentMethod() != null && !req.paymentMethod().isBlank()
                ? req.paymentMethod().trim().toUpperCase()
                : "CASH";
        if (!method.equals("CASH") && !method.equals("DESK_UPI") && !method.equals("DESK_CARD")) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Counter payment method must be CASH, DESK_UPI, or DESK_CARD");
        }
        String reference = req.paymentReference() != null ? req.paymentReference().trim() : "";
        String desc = "Counter Desk (" + method + ") verified by " + adminPrincipal.getUsername()
                + (reference.isEmpty() ? "" : " • Ref: " + reference);

        WalletTransaction tx = walletService.creditVerifiedPayment(
                targetUser.getId(),
                req.amount(),
                method,
                reference,
                req.idempotencyKey(),
                desc
        );
        return Map.of(
                "username", targetUser.getUsername(),
                "walletBalance", tx.getBalanceAfter(),
                "added", tx.getAmount(),
                "paymentMethod", method,
                "transactionId", tx.getId()
        );
    }
}
