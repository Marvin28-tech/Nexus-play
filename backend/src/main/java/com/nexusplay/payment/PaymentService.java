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

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.Map;

@Service
public class PaymentService {

    private static final String RAZORPAY_ORDERS_URL = "https://api.razorpay.com/v1/orders";

    private final PaymentOrderRepository orderRepository;
    private final UserRepository userRepository;
    private final WalletService walletService;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    private final String keyId;
    private final String keySecret;
    private final String webhookSecret;

    public PaymentService(
            PaymentOrderRepository orderRepository,
            UserRepository userRepository,
            WalletService walletService,
            ObjectMapper objectMapper,
            @Value("${app.payments.razorpay-key-id:}") String keyId,
            @Value("${app.payments.razorpay-key-secret:}") String keySecret,
            @Value("${app.payments.razorpay-webhook-secret:}") String webhookSecret) {
        this.orderRepository = orderRepository;
        this.userRepository = userRepository;
        this.walletService = walletService;
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
        this.keyId = keyId != null ? keyId.trim() : "";
        this.keySecret = keySecret != null ? keySecret.trim() : "";
        this.webhookSecret = webhookSecret != null ? webhookSecret.trim() : "";
    }

    public boolean isRazorpayConfigured() {
        return !keyId.isEmpty() && !keySecret.isEmpty();
    }

    public String getKeyId() {
        return keyId;
    }

    public record CreateOrderResult(
            String orderId,
            long amountPaise,
            BigDecimal amount,
            String currency,
            String keyId,
            String customerName,
            String customerEmail) {}

    @Transactional
    public CreateOrderResult createOrder(Long userId, BigDecimal amount) {
        if (!isRazorpayConfigured()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Online payment gateway is not configured on this server. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET, or use Counter Desk Top-Up at reception.");
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));

        long amountPaise = amount.multiply(BigDecimal.valueOf(100)).longValueExact();
        String receipt = "nx_w_" + userId + "_" + System.currentTimeMillis();

        String razorpayOrderId;
        try {
            String requestBody = objectMapper.writeValueAsString(Map.of(
                    "amount", amountPaise,
                    "currency", "INR",
                    "receipt", receipt,
                    "notes", Map.of("userId", String.valueOf(userId), "username", user.getUsername())
            ));

            String credentials = Base64.getEncoder()
                    .encodeToString((keyId + ":" + keySecret).getBytes(StandardCharsets.UTF_8));

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(RAZORPAY_ORDERS_URL))
                    .timeout(Duration.ofSeconds(15))
                    .header("Authorization", "Basic " + credentials)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(requestBody))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw new ApiException(HttpStatus.BAD_GATEWAY,
                        "Payment gateway rejected order creation (HTTP " + response.statusCode() + ")");
            }

            JsonNode root = objectMapper.readTree(response.body());
            razorpayOrderId = root.path("id").asText("");
            if (razorpayOrderId.isEmpty()) {
                throw new ApiException(HttpStatus.BAD_GATEWAY, "Payment gateway returned invalid order response");
            }
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ApiException(HttpStatus.BAD_GATEWAY,
                    "Could not reach payment gateway: " + ex.getMessage());
        }

        PaymentOrder order = new PaymentOrder();
        order.setUser(user);
        order.setAmount(amount);
        order.setCurrency("INR");
        order.setRazorpayOrderId(razorpayOrderId);
        order.setStatus(PaymentOrderStatus.CREATED);
        orderRepository.save(order);

        return new CreateOrderResult(
                razorpayOrderId,
                amountPaise,
                amount,
                "INR",
                keyId,
                user.getUsername(),
                user.getEmail()
        );
    }

    @Transactional
    public WalletTransaction verifyAndCredit(
            Long userId,
            String razorpayOrderId,
            String razorpayPaymentId,
            String razorpaySignature) {
        if (!isRazorpayConfigured()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Payment gateway is not configured");
        }

        String signedPayload = razorpayOrderId.trim() + "|" + razorpayPaymentId.trim();
        if (!verifyHmacSha256(signedPayload, keySecret, razorpaySignature)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid Razorpay payment signature");
        }

        PaymentOrder order = orderRepository.findByRazorpayOrderIdForUpdate(razorpayOrderId.trim())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Payment order not found"));

        if (!order.getUser().getId().equals(userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Payment order belongs to a different user");
        }

        return settleOrder(order, razorpayPaymentId.trim());
    }

    @Transactional
    public void handleWebhook(String rawPayload, String webhookSignature) {
        if (webhookSecret.isEmpty()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Webhook secret is not configured");
        }
        if (!verifyHmacSha256(rawPayload, webhookSecret, webhookSignature)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid Razorpay webhook signature");
        }

        try {
            JsonNode root = objectMapper.readTree(rawPayload);
            String event = root.path("event").asText("");
            if (!"payment.captured".equals(event) && !"order.paid".equals(event)) {
                return;
            }

            JsonNode paymentEntity = root.path("payload").path("payment").path("entity");
            String orderId = paymentEntity.path("order_id").asText("");
            String paymentId = paymentEntity.path("id").asText("");
            long paidPaise = paymentEntity.path("amount").asLong(-1);

            if (orderId.isEmpty() || paymentId.isEmpty()) {
                return;
            }

            orderRepository.findByRazorpayOrderIdForUpdate(orderId).ifPresent(order -> {
                long expectedPaise = order.getAmount().multiply(BigDecimal.valueOf(100)).longValueExact();
                if (paidPaise > 0 && paidPaise != expectedPaise) {
                    order.setStatus(PaymentOrderStatus.FAILED);
                    orderRepository.save(order);
                    return;
                }
                settleOrder(order, paymentId);
            });
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Malformed webhook payload");
        }
    }

    private WalletTransaction settleOrder(PaymentOrder order, String razorpayPaymentId) {
        if (order.getStatus() != PaymentOrderStatus.PAID) {
            order.setStatus(PaymentOrderStatus.PAID);
            order.setRazorpayPaymentId(razorpayPaymentId);
            order.setPaidAt(LocalDateTime.now());
            orderRepository.save(order);
        }

        return walletService.creditVerifiedPayment(
                order.getUser().getId(),
                order.getAmount(),
                "RAZORPAY",
                razorpayPaymentId,
                "rzp:" + razorpayPaymentId,
                "Razorpay top-up (" + razorpayPaymentId + ")"
        );
    }

    public static boolean verifyHmacSha256(String data, String secret, String providedHex) {
        if (data == null || secret == null || secret.isEmpty() || providedHex == null || providedHex.isBlank()) {
            return false;
        }
        try {
            String expectedHex = computeHmacSha256Hex(data, secret);
            return MessageDigest.isEqual(
                    expectedHex.getBytes(StandardCharsets.UTF_8),
                    providedHex.trim().toLowerCase().getBytes(StandardCharsets.UTF_8)
            );
        } catch (Exception ex) {
            return false;
        }
    }

    public static String computeHmacSha256Hex(String data, String secret) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        byte[] raw = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        StringBuilder sb = new StringBuilder(raw.length * 2);
        for (byte b : raw) {
            sb.append(String.format("%02x", b));
        }
        return sb.toString();
    }
}
