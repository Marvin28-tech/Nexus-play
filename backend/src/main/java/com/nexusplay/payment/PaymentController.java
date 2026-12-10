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
@RequestMapping("/api/payments/razorpay")
public class PaymentController {

    private final PaymentService paymentService;

    public PaymentController(PaymentService paymentService) {
        this.paymentService = paymentService;
    }

    public record CreateOrderRequest(
            @NotNull @DecimalMin("50.00") @DecimalMax("50000.00") BigDecimal amount) {}

    public record VerifyPaymentRequest(
            @NotBlank String razorpayOrderId,
            @NotBlank String razorpayPaymentId,
            @NotBlank String razorpaySignature) {}

    @GetMapping("/config")
    public Map<String, Object> config() {
        return Map.of(
                "configured", paymentService.isRazorpayConfigured(),
                "keyId", paymentService.isRazorpayConfigured() ? paymentService.getKeyId() : ""
        );
    }

    @PostMapping("/order")
    public PaymentService.CreateOrderResult createOrder(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody CreateOrderRequest req) {
        return paymentService.createOrder(principal.getId(), req.amount());
    }

    @PostMapping("/verify")
    public Map<String, Object> verifyPayment(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody VerifyPaymentRequest req) {
        WalletTransaction tx = paymentService.verifyAndCredit(
                principal.getId(),
                req.razorpayOrderId(),
                req.razorpayPaymentId(),
                req.razorpaySignature()
        );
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
            @RequestHeader(value = "X-Razorpay-Signature", required = false) String signature) {
        paymentService.handleWebhook(rawPayload, signature);
        return ResponseEntity.ok(Map.of("status", "ok"));
    }
}
