package com.nexusplay.payment;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexusplay.auth.User;
import com.nexusplay.auth.UserRepository;
import com.nexusplay.common.ApiException;
import com.nexusplay.wallet.WalletService;
import com.nexusplay.wallet.WalletTransaction;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class StripeService {

    private static final String STRIPE_SESSIONS_URL = "https://api.stripe.com/v1/checkout/sessions";

    private final PaymentOrderRepository orderRepository;
    private final UserRepository userRepository;
    private final WalletService walletService;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    private final String secretKey;
    private final String webhookSecret;
    private final String frontendUrl;

    public StripeService(
            PaymentOrderRepository orderRepository,
            UserRepository userRepository,
            WalletService walletService,
            ObjectMapper objectMapper,
            @Value("${app.payments.stripe-secret-key:}") String secretKey,
            @Value("${app.payments.stripe-webhook-secret:}") String webhookSecret,
            @Value("${app.payments.frontend-url:http://localhost:5175}") String frontendUrl) {
        this.orderRepository = orderRepository;
        this.userRepository = userRepository;
        this.walletService = walletService;
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
        this.secretKey = secretKey != null ? secretKey.trim() : "";
        this.webhookSecret = webhookSecret != null ? webhookSecret.trim() : "";
        String cleanedUrl = frontendUrl != null ? frontendUrl.trim() : "http://localhost:5175";
        this.frontendUrl = cleanedUrl.endsWith("/") ? cleanedUrl.substring(0, cleanedUrl.length() - 1) : cleanedUrl;
    }

    public boolean isConfigured() {
        return !secretKey.isEmpty();
    }

    public record CheckoutSessionResult(String sessionId, String checkoutUrl) {}

    @Transactional
    public CheckoutSessionResult createCheckoutSession(Long userId, BigDecimal amount) {
        if (!isConfigured()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Stripe Checkout is not configured. Set STRIPE_SECRET_KEY (sk_test_...) on the backend.");
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));

        long amountPaise = amount.multiply(BigDecimal.valueOf(100)).longValueExact();

        Map<String, String> form = new LinkedHashMap<>();
        form.put("mode", "payment");
        form.put("success_url", frontendUrl + "/wallet?stripe_session_id={CHECKOUT_SESSION_ID}");
        form.put("cancel_url", frontendUrl + "/wallet?stripe_cancelled=true");
        form.put("customer_email", user.getEmail());
        form.put("line_items[0][price_data][currency]", "inr");
        form.put("line_items[0][price_data][unit_amount]", String.valueOf(amountPaise));
        form.put("line_items[0][price_data][product_data][name]", "NexusPlay Wallet Credits");
        form.put("line_items[0][quantity]", "1");
        form.put("metadata[userId]", String.valueOf(userId));
        form.put("metadata[username]", user.getUsername());

        String encodedForm = encodeForm(form);

        String sessionId;
        String checkoutUrl;
        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(STRIPE_SESSIONS_URL))
                    .timeout(Duration.ofSeconds(15))
                    .header("Authorization", "Bearer " + secretKey)
                    .header("Content-Type", "application/x-www-form-urlencoded")
                    .POST(HttpRequest.BodyPublishers.ofString(encodedForm))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw new ApiException(HttpStatus.BAD_GATEWAY,
                        "Stripe rejected checkout session creation (HTTP " + response.statusCode() + ")");
            }

            JsonNode root = objectMapper.readTree(response.body());
            sessionId = root.path("id").asText("");
            checkoutUrl = root.path("url").asText("");
            if (sessionId.isEmpty() || checkoutUrl.isEmpty()) {
                throw new ApiException(HttpStatus.BAD_GATEWAY, "Stripe returned an invalid checkout session");
            }
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ApiException(HttpStatus.BAD_GATEWAY,
                    "Could not reach Stripe API: " + ex.getMessage());
        }

        PaymentOrder order = new PaymentOrder();
        order.setProvider("STRIPE");
        order.setUser(user);
        order.setAmount(amount);
        order.setCurrency("INR");
        order.setStripeSessionId(sessionId);
        order.setStatus(PaymentOrderStatus.CREATED);
        orderRepository.save(order);

        return new CheckoutSessionResult(sessionId, checkoutUrl);
    }

    @Transactional
    public WalletTransaction verifyCheckoutSession(Long userId, String sessionId) {
        if (!isConfigured()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Stripe is not configured");
        }

        String trimmedId = sessionId.trim();
        PaymentOrder order = orderRepository.findByStripeSessionIdForUpdate(trimmedId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Stripe checkout session not found"));

        if (!order.getUser().getId().equals(userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Payment session belongs to a different user");
        }

        if (order.getStatus() == PaymentOrderStatus.PAID) {
            return settleOrder(order, order.getStripePaymentIntentId());
        }

        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(STRIPE_SESSIONS_URL + "/" + URLEncoder.encode(trimmedId, StandardCharsets.UTF_8)))
                    .timeout(Duration.ofSeconds(15))
                    .header("Authorization", "Bearer " + secretKey)
                    .GET()
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw new ApiException(HttpStatus.BAD_GATEWAY,
                        "Could not verify Stripe session (HTTP " + response.statusCode() + ")");
            }

            JsonNode root = objectMapper.readTree(response.body());
            String paymentStatus = root.path("payment_status").asText("");
            long paidPaise = root.path("amount_total").asLong(-1);
            String paymentIntentId = root.path("payment_intent").asText("");

            if (!"paid".equalsIgnoreCase(paymentStatus)) {
                throw new ApiException(HttpStatus.BAD_REQUEST,
                        "Stripe payment is not completed yet (status: " + paymentStatus + ")");
            }

            long expectedPaise = order.getAmount().multiply(BigDecimal.valueOf(100)).longValueExact();
            if (paidPaise != expectedPaise) {
                order.setStatus(PaymentOrderStatus.FAILED);
                orderRepository.save(order);
                throw new ApiException(HttpStatus.BAD_REQUEST, "Stripe payment amount mismatch");
            }

            return settleOrder(order, paymentIntentId);
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ApiException(HttpStatus.BAD_GATEWAY,
                    "Stripe verification error: " + ex.getMessage());
        }
    }

    @Transactional
    public void handleWebhook(String rawPayload, String stripeSignatureHeader) {
        if (webhookSecret.isEmpty()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Stripe webhook secret is not configured");
        }
        if (!verifyStripeWebhookSignature(rawPayload, stripeSignatureHeader, webhookSecret)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid Stripe webhook signature");
        }

        try {
            JsonNode root = objectMapper.readTree(rawPayload);
            String eventType = root.path("type").asText("");
            if (!"checkout.session.completed".equals(eventType)) {
                return;
            }

            JsonNode sessionObj = root.path("data").path("object");
            String sessionId = sessionObj.path("id").asText("");
            String paymentStatus = sessionObj.path("payment_status").asText("");
            String paymentIntentId = sessionObj.path("payment_intent").asText("");
            long paidPaise = sessionObj.path("amount_total").asLong(-1);

            if (sessionId.isEmpty() || !"paid".equalsIgnoreCase(paymentStatus)) {
                return;
            }

            orderRepository.findByStripeSessionIdForUpdate(sessionId).ifPresent(order -> {
                long expectedPaise = order.getAmount().multiply(BigDecimal.valueOf(100)).longValueExact();
                if (paidPaise > 0 && paidPaise != expectedPaise) {
                    order.setStatus(PaymentOrderStatus.FAILED);
                    orderRepository.save(order);
                    return;
                }
                settleOrder(order, paymentIntentId);
            });
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Malformed Stripe webhook payload");
        }
    }

    private WalletTransaction settleOrder(PaymentOrder order, String paymentIntentId) {
        if (order.getStatus() != PaymentOrderStatus.PAID) {
            order.setStatus(PaymentOrderStatus.PAID);
            if (paymentIntentId != null && !paymentIntentId.isBlank()) {
                order.setStripePaymentIntentId(paymentIntentId.trim());
            }
            order.setPaidAt(LocalDateTime.now());
            orderRepository.save(order);
        }

        String ref = (paymentIntentId != null && !paymentIntentId.isBlank())
                ? paymentIntentId.trim()
                : order.getStripeSessionId();

        return walletService.creditVerifiedPayment(
                order.getUser().getId(),
                order.getAmount(),
                "STRIPE",
                ref,
                "stripe:" + order.getStripeSessionId(),
                "Stripe top-up (" + ref + ")"
        );
    }

    public static boolean verifyStripeWebhookSignature(String payload, String header, String secret) {
        if (payload == null || header == null || header.isBlank() || secret == null || secret.isEmpty()) {
            return false;
        }
        String timestamp = null;
        String v1Signature = null;
        for (String part : header.split(",")) {
            String[] kv = part.trim().split("=", 2);
            if (kv.length == 2) {
                if ("t".equals(kv[0])) timestamp = kv[1].trim();
                else if ("v1".equals(kv[0]) && v1Signature == null) v1Signature = kv[1].trim();
            }
        }
        if (timestamp == null || v1Signature == null) {
            return false;
        }
        return PaymentService.verifyHmacSha256(timestamp + "." + payload, secret, v1Signature);
    }

    private String encodeForm(Map<String, String> params) {
        return params.entrySet().stream()
                .map(e -> URLEncoder.encode(e.getKey(), StandardCharsets.UTF_8)
                        + "=" + URLEncoder.encode(e.getValue(), StandardCharsets.UTF_8))
                .collect(Collectors.joining("&"));
    }
}
