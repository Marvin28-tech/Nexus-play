package com.nexusplay.payment;

import com.nexusplay.auth.UserPrincipal;
import com.nexusplay.wallet.WalletTransaction;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.Map;

@RestController
@RequestMapping("/api/payments/stripe")
public class StripeController {

    private final StripeService stripeService;

    public StripeController(StripeService stripeService) {
        this.stripeService = stripeService;
    }

    public record CreateSessionRequest(
            @NotNull @DecimalMin("50.00") @DecimalMax("50000.00") BigDecimal amount) {}

    public record VerifySessionRequest(@NotBlank String sessionId) {}

    @GetMapping("/config")
    public Map<String, Object> config() {
        return Map.of("configured", stripeService.isConfigured());
    }

    @PostMapping("/checkout-session")
    public StripeService.CheckoutSessionResult createSession(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody CreateSessionRequest req) {
        return stripeService.createCheckoutSession(principal.getId(), req.amount());
    }

    @PostMapping("/verify")
    public Map<String, Object> verify(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody VerifySessionRequest req) {
        WalletTransaction tx = stripeService.verifyCheckoutSession(principal.getId(), req.sessionId());
        return Map.of(
                "verified", true,
                "walletBalance", tx.getBalanceAfter(),
                "added", tx.getAmount(),
                "transactionId", tx.getId()
        );
    }

    @PostMapping("/webhook")
    public ResponseEntity<Map<String, String>> webhook(
            @RequestBody String rawPayload,
            @RequestHeader(value = "Stripe-Signature", required = false) String signature) {
        stripeService.handleWebhook(rawPayload, signature);
        return ResponseEntity.ok(Map.of("status", "ok"));
    }
}
