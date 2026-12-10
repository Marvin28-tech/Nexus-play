package com.nexusplay;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexusplay.auth.GoogleAuthService;
import com.nexusplay.auth.Role;
import com.nexusplay.auth.User;
import com.nexusplay.auth.UserRepository;
import com.nexusplay.booking.Booking;
import com.nexusplay.booking.BookingRepository;
import com.nexusplay.booking.BookingScheduler;
import com.nexusplay.booking.BookingService;
import com.nexusplay.booking.BookingStatus;
import com.nexusplay.booking.StationWaitlist;
import com.nexusplay.booking.StationWaitlistRepository;
import com.nexusplay.common.ArenaClock;
import com.nexusplay.membership.MembershipPlan;
import com.nexusplay.membership.MembershipPlanRepository;
import com.nexusplay.membership.UserMembership;
import com.nexusplay.membership.UserMembershipRepository;
import com.nexusplay.payment.PaymentOrder;
import com.nexusplay.payment.PaymentOrderRepository;
import com.nexusplay.payment.PaymentOrderStatus;
import com.nexusplay.payment.PaymentService;
import com.nexusplay.station.Station;
import com.nexusplay.station.StationRepository;
import com.nexusplay.station.StationStatus;
import com.nexusplay.station.StationType;
import com.nexusplay.wallet.TransactionType;
import com.nexusplay.wallet.WalletTransaction;
import com.nexusplay.wallet.WalletTransactionRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class NexusPlayProductionTests {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private StationRepository stationRepository;
    @Autowired private BookingRepository bookingRepository;
    @Autowired private PaymentOrderRepository paymentOrderRepository;
    @Autowired private WalletTransactionRepository txRepository;
    @Autowired private BookingScheduler bookingScheduler;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private ArenaClock arenaClock;
    @Autowired private MembershipPlanRepository membershipPlanRepository;
    @Autowired private UserMembershipRepository userMembershipRepository;
    @Autowired private StationWaitlistRepository waitlistRepository;
    @MockBean private GoogleAuthService googleAuthService;

    private String loginAndGetToken(String email, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("email", email, "password", password))))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode root = objectMapper.readTree(res.getResponse().getContentAsString());
        return root.path("token").asText();
    }

    private User createPlayer(String username, String email, BigDecimal balance) {
        User u = new User();
        u.setUsername(username);
        u.setEmail(email);
        u.setPasswordHash(passwordEncoder.encode("secret123"));
        u.setRole(Role.PLAYER);
        u.setWalletBalance(balance);
        return userRepository.save(u);
    }

    @Test
    void razorpayVerifyAndWebhookAreIdempotentAndTamperProof() throws Exception {
        User player = createPlayer("rzp_tester", "rzp_tester@nexusplay.gg", BigDecimal.ZERO);
        String token = loginAndGetToken(player.getEmail(), "secret123");

        PaymentOrder order = new PaymentOrder();
        order.setUser(player);
        order.setAmount(new BigDecimal("500.00"));
        order.setCurrency("INR");
        order.setRazorpayOrderId("order_test_1001");
        order.setStatus(PaymentOrderStatus.CREATED);
        paymentOrderRepository.save(order);

        // Tampered signature must fail
        mockMvc.perform(post("/api/payments/razorpay/verify")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "razorpayOrderId", "order_test_1001",
                                "razorpayPaymentId", "pay_test_1001",
                                "razorpaySignature", "bad_signature"
                        ))))
                .andExpect(status().isBadRequest());

        // Valid HMAC signature credits once
        String validSig = PaymentService.computeHmacSha256Hex("order_test_1001|pay_test_1001", "rzp_test_demo_secret");
        mockMvc.perform(post("/api/payments/razorpay/verify")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "razorpayOrderId", "order_test_1001",
                                "razorpayPaymentId", "pay_test_1001",
                                "razorpaySignature", validSig
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(true))
                .andExpect(jsonPath("$.walletBalance").value(500.0));

        // Duplicate webhook delivery must NOT double credit
        String webhookBody = """
                {
                  "event": "payment.captured",
                  "payload": {
                    "payment": {
                      "entity": {
                        "id": "pay_test_1001",
                        "order_id": "order_test_1001",
                        "amount": 50000
                      }
                    }
                  }
                }
                """;
        String webhookSig = PaymentService.computeHmacSha256Hex(webhookBody, "rzp_test_webhook_secret");
        mockMvc.perform(post("/api/payments/razorpay/webhook")
                        .header("X-Razorpay-Signature", webhookSig)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(webhookBody))
                .andExpect(status().isOk());

        User refreshed = userRepository.findById(player.getId()).orElseThrow();
        assertEquals(0, new BigDecimal("500.00").compareTo(refreshed.getWalletBalance()));
        List<WalletTransaction> txs = txRepository.findByUserIdOrderByCreatedAtDesc(player.getId());
        assertEquals(1, txs.size());
        assertEquals(TransactionType.TOPUP, txs.get(0).getType());
    }

    @Test
    void counterDeskTopUpRequiresAdminAndIsIdempotent() throws Exception {
        User player = createPlayer("desk_player", "desk_player@nexusplay.gg", BigDecimal.ZERO);
        String playerToken = loginAndGetToken(player.getEmail(), "secret123");
        String adminToken = loginAndGetToken("admin@nexusplay.gg", "admin123");

        String payload = objectMapper.writeValueAsString(Map.of(
                "playerIdentifier", player.getEmail(),
                "amount", 300,
                "paymentMethod", "CASH",
                "paymentReference", "BILL-901",
                "idempotencyKey", "desk-idem-key-1"
        ));

        // Non-admin must be forbidden
        mockMvc.perform(post("/api/admin/wallet/counter-topup")
                        .header("Authorization", "Bearer " + playerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isForbidden());

        // Admin credits once even if submitted twice with same idempotencyKey
        for (int i = 0; i < 2; i++) {
            mockMvc.perform(post("/api/admin/wallet/counter-topup")
                            .header("Authorization", "Bearer " + adminToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(payload))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.walletBalance").value(300.0));
        }

        User refreshed = userRepository.findById(player.getId()).orElseThrow();
        assertEquals(0, new BigDecimal("300.00").compareTo(refreshed.getWalletBalance()));
    }

    @Test
    void turnaroundBufferAndArenaHoursAreEnforced() throws Exception {
        User player = createPlayer("slot_player", "slot_player@nexusplay.gg", new BigDecimal("5000.00"));
        String token = loginAndGetToken(player.getEmail(), "secret123");
        Station station = stationRepository.findAllByOrderByCodeAsc().get(0);

        // Outside arena operating hours (03:00 AM) must fail
        LocalDateTime afterHours = LocalDate.now().plusDays(1).atTime(3, 0);
        mockMvc.perform(post("/api/bookings")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "stationId", station.getId(),
                                "startTime", afterHours.toString(),
                                "durationMinutes", 60
                        ))))
                .andExpect(status().isBadRequest());

        // Valid booking 12:00 - 13:00
        LocalDateTime firstStart = LocalDate.now().plusDays(2).atTime(12, 0);
        mockMvc.perform(post("/api/bookings")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "stationId", station.getId(),
                                "startTime", firstStart.toString(),
                                "durationMinutes", 60
                        ))))
                .andExpect(status().isCreated());

        // Adjacent 13:05 booking (inside 10-min cleanup buffer) must conflict
        mockMvc.perform(post("/api/bookings")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "stationId", station.getId(),
                                "startTime", firstStart.plusMinutes(65).toString(),
                                "durationMinutes", 60
                        ))))
                .andExpect(status().isConflict());

        // 13:10 booking (exact 10-min buffer cleared) succeeds
        mockMvc.perform(post("/api/bookings")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "stationId", station.getId(),
                                "startTime", firstStart.plusMinutes(70).toString(),
                                "durationMinutes", 60
                        ))))
                .andExpect(status().isCreated());
    }

    @Test
    void tieredCancellationAndNoShowSchedulerWorkCorrectly() throws Exception {
        User player = createPlayer("cancel_player", "cancel_player@nexusplay.gg", new BigDecimal("1000.00"));
        String token = loginAndGetToken(player.getEmail(), "secret123");
        Station station = stationRepository.findAllByOrderByCodeAsc().get(1);

        // 30 mins before start -> 50% refund tier
        LocalDateTime clockNow = arenaClock.now();
        Booking midCancel = new Booking();
        midCancel.setUser(player);
        midCancel.setStation(station);
        midCancel.setStartTime(clockNow.plusMinutes(30));
        midCancel.setEndTime(clockNow.plusMinutes(90));
        midCancel.setDurationMinutes(60);
        midCancel.setBasePrice(new BigDecimal("200.00"));
        midCancel.setDiscountApplied(BigDecimal.ZERO);
        midCancel.setFinalPrice(new BigDecimal("200.00"));
        midCancel.setStatus(BookingStatus.CONFIRMED);
        midCancel = bookingRepository.save(midCancel);

        mockMvc.perform(post("/api/bookings/" + midCancel.getId() + "/cancel")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"))
                .andExpect(jsonPath("$.refundedAmount").value(100.0));

        User afterRefund = userRepository.findById(player.getId()).orElseThrow();
        assertEquals(0, new BigDecimal("1100.00").compareTo(afterRefund.getWalletBalance()));

        // Booking started 20 mins ago without check-in -> NO_SHOW released by scheduler
        Booking stale = new Booking();
        stale.setUser(player);
        stale.setStation(station);
        stale.setStartTime(clockNow.minusMinutes(20));
        stale.setEndTime(clockNow.plusMinutes(40));
        stale.setDurationMinutes(60);
        stale.setBasePrice(new BigDecimal("200.00"));
        stale.setDiscountApplied(BigDecimal.ZERO);
        stale.setFinalPrice(new BigDecimal("200.00"));
        stale.setStatus(BookingStatus.CONFIRMED);
        stale = bookingRepository.save(stale);

        bookingScheduler.processBookingLifecycle();
        Booking reloaded = bookingRepository.findById(stale.getId()).orElseThrow();
        assertEquals(BookingStatus.NO_SHOW, reloaded.getStatus());
    }

    @Test
    void supportTicketsPersistAndAdminCanResolve() throws Exception {
        User player = createPlayer("ticket_player", "ticket_player@nexusplay.gg", BigDecimal.ZERO);
        String playerToken = loginAndGetToken(player.getEmail(), "secret123");
        String adminToken = loginAndGetToken("admin@nexusplay.gg", "admin123");

        MvcResult createRes = mockMvc.perform(post("/api/support/tickets")
                        .header("Authorization", "Bearer " + playerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "ticket_player",
                                "email", player.getEmail(),
                                "topic", "Booking & Time Slots",
                                "message", "Headset mic adjustment needed on PC-01."
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("OPEN"))
                .andReturn();

        long ticketId = objectMapper.readTree(createRes.getResponse().getContentAsString()).path("id").asLong();

        mockMvc.perform(patch("/api/admin/support/tickets/" + ticketId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "status", "RESOLVED",
                                "adminReply", "Fixed on PC-01 before your next session."
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("RESOLVED"))
                .andExpect(jsonPath("$.adminReply").value("Fixed on PC-01 before your next session."));
    }

    @Test
    void stripeWebhookVerifiesSignatureAndCreditsIdempotently() throws Exception {
        User player = createPlayer("stripe_tester", "stripe_tester@nexusplay.gg", BigDecimal.ZERO);

        PaymentOrder order = new PaymentOrder();
        order.setProvider("STRIPE");
        order.setUser(player);
        order.setAmount(new BigDecimal("750.00"));
        order.setCurrency("INR");
        order.setStripeSessionId("cs_test_session_101");
        order.setStatus(PaymentOrderStatus.CREATED);
        paymentOrderRepository.save(order);

        String webhookPayload = """
                {
                  "type": "checkout.session.completed",
                  "data": {
                    "object": {
                      "id": "cs_test_session_101",
                      "payment_status": "paid",
                      "payment_intent": "pi_test_999",
                      "amount_total": 75000
                    }
                  }
                }
                """;

        // Tampered Stripe signature must fail
        mockMvc.perform(post("/api/payments/stripe/webhook")
                        .header("Stripe-Signature", "t=1700000000,v1=deadbeef")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(webhookPayload))
                .andExpect(status().isBadRequest());

        String ts = "1700000000";
        String sigHex = PaymentService.computeHmacSha256Hex(ts + "." + webhookPayload, "whsec_test_demo_secret");
        String header = "t=" + ts + ",v1=" + sigHex;

        // First and duplicate delivery credit exactly once
        for (int i = 0; i < 2; i++) {
            mockMvc.perform(post("/api/payments/stripe/webhook")
                            .header("Stripe-Signature", header)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(webhookPayload))
                    .andExpect(status().isOk());
        }

        User refreshed = userRepository.findById(player.getId()).orElseThrow();
        assertEquals(0, new BigDecimal("750.00").compareTo(refreshed.getWalletBalance()));
        List<WalletTransaction> txs = txRepository.findByUserIdOrderByCreatedAtDesc(player.getId());
        assertEquals(1, txs.size());
        assertEquals("STRIPE", txs.get(0).getPaymentMethod());
    }

    @Test
    void registerRequiresEmailOtpAndForgotPasswordResetsCredentials() throws Exception {
        // 1. Send registration OTP
        MvcResult otpRes = mockMvc.perform(post("/api/auth/send-register-otp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", "verified_gamer",
                                "email", "verified_gamer@nexusplay.gg"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sent").value(true))
                .andReturn();

        String devOtp = objectMapper.readTree(otpRes.getResponse().getContentAsString()).path("devOtp").asText();
        assertEquals(6, devOtp.length());

        // Wrong OTP fails
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", "verified_gamer",
                                "email", "verified_gamer@nexusplay.gg",
                                "phone", "+919845273910",
                                "password", "GamerPass99",
                                "otp", "000000"
                        ))))
                .andExpect(status().isBadRequest());

        // Correct OTP creates verified user with ₹0.00 starting balance
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", "verified_gamer",
                                "email", "verified_gamer@nexusplay.gg",
                                "phone", "+919845273910",
                                "password", "GamerPass99",
                                "otp", devOtp
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.user.emailVerified").value(true))
                .andExpect(jsonPath("$.user.walletBalance").value(0.0));

        // 2. Forgot password & reset flow
        MvcResult forgotRes = mockMvc.perform(post("/api/auth/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("email", "verified_gamer@nexusplay.gg"))))
                .andExpect(status().isOk())
                .andReturn();

        String resetOtp = objectMapper.readTree(forgotRes.getResponse().getContentAsString()).path("devOtp").asText();
        assertEquals(6, resetOtp.length());

        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "verified_gamer@nexusplay.gg",
                                "otp", resetOtp,
                                "newPassword", "NewGamerPass88"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reset").value(true));

        // Old password fails, new password succeeds
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "verified_gamer@nexusplay.gg",
                                "password", "GamerPass99"
                        ))))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "verified_gamer@nexusplay.gg",
                                "password", "NewGamerPass88"
                        ))))
                .andExpect(status().isOk());
    }

    @Test
    void googleSignInCreatesAndReusesVerifiedUser() throws Exception {
        when(googleAuthService.verifyIdToken("mock_google_id_token"))
                .thenReturn(new GoogleAuthService.GoogleUserInfo(
                        "google-sub-123456",
                        "oauth_player@gmail.com",
                        "OAuth Gamer",
                        true
                ));

        // First sign-in creates verified user with ₹0.00 wallet balance
        mockMvc.perform(post("/api/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("credential", "mock_google_id_token"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.email").value("oauth_player@gmail.com"))
                .andExpect(jsonPath("$.user.emailVerified").value(true))
                .andExpect(jsonPath("$.user.walletBalance").value(0.0));

        // Second sign-in logs into the same user without creating a duplicate
        mockMvc.perform(post("/api/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("credential", "mock_google_id_token"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.email").value("oauth_player@gmail.com"));

        assertTrue(userRepository.findByGoogleSub("google-sub-123456").isPresent());
    }

    @Test
    void istTimezoneAvailabilityExtendWaitlistAndAntiHoardingWork() throws Exception {
        assertEquals("Asia/Kolkata", arenaClock.zoneName());

        User player = createPlayer("room_player", "room_player@nexusplay.gg", new BigDecimal("5000.00"));
        String token = loginAndGetToken(player.getEmail(), "secret123");

        List<Station> pcs = stationRepository.findByTypeOrderByCodeAsc(StationType.PC);
        Station pc01 = pcs.get(0);
        Station pc02 = pcs.get(1);
        Station pc03 = pcs.get(2);

        LocalDate targetDate = arenaClock.today().plusDays(6);
        LocalDateTime slot14 = targetDate.atTime(14, 0);

        // Check gradual per-person pricing (PS5-01 = ₹100/hr -> 30m=₹80, 90m=₹140, 2 players 30m=₹160)
        Station ps5 = stationRepository.findByTypeOrderByCodeAsc(StationType.PS5).get(0);
        mockMvc.perform(get("/api/bookings/quote")
                        .header("Authorization", "Bearer " + token)
                        .param("stationId", String.valueOf(ps5.getId()))
                        .param("durationMinutes", "30")
                        .param("playerCount", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.basePrice").value(160.0));

        mockMvc.perform(get("/api/bookings/quote")
                        .header("Authorization", "Bearer " + token)
                        .param("stationId", String.valueOf(pc01.getId()))
                        .param("durationMinutes", "90")
                        .param("playerCount", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.basePrice").value(140.0));

        // 90-min booking allowed & respects anti-hoarding limit (max 2 concurrent)
        MvcResult firstBook = mockMvc.perform(post("/api/bookings")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "stationId", pc01.getId(),
                                "startTime", slot14.toString(),
                                "durationMinutes", 90
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.durationMinutes").value(90))
                .andReturn();
        long booking1Id = objectMapper.readTree(firstBook.getResponse().getContentAsString()).path("id").asLong();

        // Second concurrent booking allowed
        mockMvc.perform(post("/api/bookings")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "stationId", pc02.getId(),
                                "startTime", slot14.toString(),
                                "durationMinutes", 60
                        ))))
                .andExpect(status().isCreated());

        // Third concurrent booking blocked (anti-hoarding limit)
        mockMvc.perform(post("/api/bookings")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "stationId", pc03.getId(),
                                "startTime", slot14.toString(),
                                "durationMinutes", 60
                        ))))
                .andExpect(status().isConflict());

        // Availability endpoint shows Asia/Kolkata and marks 14:00 BOOKED & 15:30 BUFFER
        mockMvc.perform(get("/api/stations/" + pc01.getId() + "/availability")
                        .param("date", targetDate.toString())
                        .param("durationMinutes", "60"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.timezone").value("Asia/Kolkata"))
                .andExpect(jsonPath("$.slots[?(@.timeLabel=='02:00 PM')].status").value("BOOKED"))
                .andExpect(jsonPath("$.slots[?(@.timeLabel=='03:30 PM')].status").value("BUFFER"));

        // Extend booking1 (90m ₹140) by +30m -> total 120m (₹180, gradual +₹40 delta)
        mockMvc.perform(post("/api/bookings/" + booking1Id + "/extend")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("extraMinutes", 30))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.durationMinutes").value(120))
                .andExpect(jsonPath("$.finalPrice").value(180.0));

        // Join waitlist on pc01 for targetDate, then cancel booking1 -> waitlist entry notified
        mockMvc.perform(post("/api/waitlist")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "stationId", pc01.getId(),
                                "preferredDate", targetDate.toString()
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.notified").value(false));

        mockMvc.perform(post("/api/bookings/" + booking1Id + "/cancel")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());

        List<StationWaitlist> wl = waitlistRepository.findByUserIdOrderByCreatedAtDesc(player.getId());
        assertEquals(1, wl.size());
        assertTrue(wl.get(0).isNotified());
    }

    @Test
    void passExpiryValidationMaintenanceReassignAndWalkInWork() throws Exception {
        User player = createPlayer("maint_player", "maint_player@nexusplay.gg", new BigDecimal("5000.00"));
        String playerToken = loginAndGetToken(player.getEmail(), "secret123");
        String adminToken = loginAndGetToken("admin@nexusplay.gg", "admin123");

        MembershipPlan plan = membershipPlanRepository.findAllByOrderByPriceAsc().get(0);
        UserMembership um = new UserMembership();
        um.setUser(player);
        um.setPlan(plan);
        um.setRemainingMinutes(120);
        um.setStartDate(arenaClock.now().minusDays(1));
        um.setExpiryDate(arenaClock.now().plusDays(2));
        um.setActive(true);
        userMembershipRepository.save(um);

        Station pc04 = stationRepository.findByTypeOrderByCodeAsc(StationType.PC).get(3);

        // Quote for tomorrow applies pass; quote for 5 days ahead ignores expiring pass
        LocalDateTime tomorrowSlot = arenaClock.today().plusDays(1).atTime(16, 0);
        LocalDateTime farSlot = arenaClock.today().plusDays(5).atTime(16, 0);

        mockMvc.perform(get("/api/bookings/quote")
                        .header("Authorization", "Bearer " + playerToken)
                        .param("stationId", String.valueOf(pc04.getId()))
                        .param("durationMinutes", "60")
                        .param("startTime", tomorrowSlot.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.passExpiredBeforeSlot").value(false))
                .andExpect(jsonPath("$.membershipName").value(plan.getName()));

        mockMvc.perform(get("/api/bookings/quote")
                        .header("Authorization", "Bearer " + playerToken)
                        .param("stationId", String.valueOf(pc04.getId()))
                        .param("durationMinutes", "60")
                        .param("startTime", farSlot.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.passExpiredBeforeSlot").value(true));

        // Book PC-04 on day+7 and toggle PC-04 to MAINTENANCE -> auto-moves to another PC
        LocalDateTime futureSlot = arenaClock.today().plusDays(7).atTime(18, 0);
        MvcResult bookedRes = mockMvc.perform(post("/api/bookings")
                        .header("Authorization", "Bearer " + playerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "stationId", pc04.getId(),
                                "startTime", futureSlot.toString(),
                                "durationMinutes", 60
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        long bookedId = objectMapper.readTree(bookedRes.getResponse().getContentAsString()).path("id").asLong();

        mockMvc.perform(patch("/api/admin/stations/" + pc04.getId() + "/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("status", StationStatus.MAINTENANCE))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.movedCount").value(1));

        Booking movedBooking = bookingRepository.findById(bookedId).orElseThrow();
        assertNotEquals(pc04.getId(), movedBooking.getStation().getId());

        // Restore PC-04 to AVAILABLE
        mockMvc.perform(patch("/api/admin/stations/" + pc04.getId() + "/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("status", StationStatus.AVAILABLE))))
                .andExpect(status().isOk());

        // Walk-in desk booking (test at 11:00 AM? Walk-in uses arenaClock.now(); only assert 201 if within hours!)
        if (!arenaClock.now().toLocalTime().isBefore(BookingService.ARENA_OPEN_TIME)
                && !arenaClock.now().plusMinutes(30).toLocalTime().isAfter(BookingService.ARENA_CLOSE_TIME)
                && arenaClock.now().toLocalDate().equals(arenaClock.now().plusMinutes(30).toLocalDate())) {
            mockMvc.perform(post("/api/admin/bookings/walk-in")
                            .header("Authorization", "Bearer " + adminToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "stationId", pc04.getId(),
                                    "guestName", "Karthik WalkIn",
                                    "guestPhone", "+919876543210",
                                    "durationMinutes", 30,
                                    "playerCount", 1,
                                    "paymentSource", "CASH"
                            ))))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.status").value("ACTIVE"))
                    .andExpect(jsonPath("$.guestName").value("Karthik WalkIn"))
                    .andExpect(jsonPath("$.paymentSource").value("CASH"));
        }

        byte[] xlsxBytes = mockMvc.perform(get("/api/admin/reports/excel")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsByteArray();
        assertTrue(xlsxBytes.length > 500);
        assertEquals('P', (char) xlsxBytes[0]);
        assertEquals('K', (char) xlsxBytes[1]);

        byte[] pdfBytes = mockMvc.perform(get("/api/admin/reports/pdf")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_PDF))
                .andReturn()
                .getResponse()
                .getContentAsByteArray();
        String pdfText = new String(pdfBytes, java.nio.charset.StandardCharsets.ISO_8859_1);
        assertTrue(pdfText.startsWith("%PDF-1.4"));
        assertTrue(pdfText.contains("Most Played"));
        assertFalse(pdfText.contains("Most Played Rig:) Td ET"));
        assertTrue(pdfText.contains("PC \\("));
        assertTrue(pdfText.contains("Platform Hour Share"));
        assertTrue(pdfText.trim().endsWith("%%EOF"));
        java.nio.file.Files.write(java.nio.file.Path.of("target/test-most-played.pdf"), pdfBytes);

        // Snacks & Drinks menu + UPI & Wallet orders + Admin status updates
        mockMvc.perform(get("/api/snacks"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(4))
                .andExpect(jsonPath("$.items[0].name").value("French Fries"))
                .andExpect(jsonPath("$.items[0].price").value(60.0))
                .andExpect(jsonPath("$.items[1].name").value("Momos"))
                .andExpect(jsonPath("$.items[1].price").value(80.0))
                .andExpect(jsonPath("$.items[2].name").value("Chicken Burger"))
                .andExpect(jsonPath("$.items[2].price").value(100.0))
                .andExpect(jsonPath("$.items[3].name").value("Coke"))
                .andExpect(jsonPath("$.items[3].price").value(60.0));

        MvcResult menuRes = mockMvc.perform(get("/api/snacks")).andReturn();
        JsonNode menuItems = objectMapper.readTree(menuRes.getResponse().getContentAsString()).path("items");
        long friesId = menuItems.get(0).path("id").asLong();
        long momosId = menuItems.get(1).path("id").asLong();
        long burgerId = menuItems.get(2).path("id").asLong();
        long cokeId = menuItems.get(3).path("id").asLong();

        // Player orders via UPI_GPAY (2x French Fries=120 + 1x Chicken Burger=100 + 1x Coke=60 = 280)
        MvcResult upiOrderRes = mockMvc.perform(post("/api/snacks/orders")
                        .header("Authorization", "Bearer " + playerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "items", List.of(
                                        Map.of("snackItemId", friesId, "quantity", 2),
                                        Map.of("snackItemId", burgerId, "quantity", 1),
                                        Map.of("snackItemId", cokeId, "quantity", 1)
                                ),
                                "stationCode", "PC-01",
                                "paymentMethod", "UPI_GPAY",
                                "upiReference", "UTR9988776655"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.totalAmount").value(280.0))
                .andExpect(jsonPath("$.paymentMethod").value("UPI_GPAY"))
                .andExpect(jsonPath("$.upiReference").value("UTR9988776655"))
                .andExpect(jsonPath("$.status").value("PENDING_PAYMENT"))
                .andReturn();
        long upiOrderId = objectMapper.readTree(upiOrderRes.getResponse().getContentAsString()).path("id").asLong();

        mockMvc.perform(patch("/api/admin/snacks/orders/" + upiOrderId + "/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("status", "DELIVERED"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DELIVERED"));

        // Player orders Momos (80) via WALLET and admin verifies PAID status -> cancels -> full wallet refund
        BigDecimal balanceBeforeSnack = userRepository.findById(player.getId()).orElseThrow().getWalletBalance();
        MvcResult walletOrderRes = mockMvc.perform(post("/api/snacks/orders")
                        .header("Authorization", "Bearer " + playerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "items", List.of(Map.of("snackItemId", momosId, "quantity", 1)),
                                "stationCode", "PS5-01",
                                "paymentMethod", "WALLET"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.totalAmount").value(80.0))
                .andExpect(jsonPath("$.status").value("PAID"))
                .andReturn();
        long walletOrderId = objectMapper.readTree(walletOrderRes.getResponse().getContentAsString()).path("id").asLong();
        BigDecimal balanceAfterOrder = userRepository.findById(player.getId()).orElseThrow().getWalletBalance();
        assertEquals(0, balanceBeforeSnack.subtract(new BigDecimal("80.00")).compareTo(balanceAfterOrder));

        mockMvc.perform(patch("/api/admin/snacks/orders/" + walletOrderId + "/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("status", "CANCELLED"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));
        BigDecimal balanceAfterCancel = userRepository.findById(player.getId()).orElseThrow().getWalletBalance();
        assertEquals(0, balanceBeforeSnack.compareTo(balanceAfterCancel));
    }

    @Test
    void excelReportIncludesRevenueClassificationWeeksMonthsAllTimeAndValidCharts() throws Exception {
        User admin = new User();
        admin.setUsername("report_admin");
        admin.setEmail("report_admin@nexusplay.gg");
        admin.setPasswordHash(passwordEncoder.encode("secret123"));
        admin.setRole(Role.ADMIN);
        admin.setWalletBalance(BigDecimal.ZERO);
        userRepository.save(admin);
        String adminToken = loginAndGetToken(admin.getEmail(), "secret123");

        for (String query : List.of("", "?period=TODAY&durationMinutes=60", "?period=WEEKLY", "?period=MONTHLY")) {
            MvcResult res = mockMvc.perform(get("/api/admin/reports/excel" + query)
                            .header("Authorization", "Bearer " + adminToken))
                    .andExpect(status().isOk())
                    .andReturn();

            byte[] xlsx = res.getResponse().getContentAsByteArray();
            assertTrue(xlsx.length > 5000, "Excel workbook should not be empty for query: " + query);

            java.util.Map<String, String> entries = new java.util.HashMap<>();
            javax.xml.parsers.DocumentBuilderFactory dbf = javax.xml.parsers.DocumentBuilderFactory.newInstance();
            dbf.setNamespaceAware(true);
            try (java.util.zip.ZipInputStream zis = new java.util.zip.ZipInputStream(new java.io.ByteArrayInputStream(xlsx))) {
                java.util.zip.ZipEntry entry;
                while ((entry = zis.getNextEntry()) != null) {
                    byte[] content = zis.readAllBytes();
                    String xml = new String(content, java.nio.charset.StandardCharsets.UTF_8);
                    entries.put(entry.getName(), xml);
                    if (entry.getName().endsWith(".xml") || entry.getName().endsWith(".rels")) {
                        dbf.newDocumentBuilder().parse(new java.io.ByteArrayInputStream(content));
                    }
                }
            }

            String workbook = entries.get("xl/workbook.xml");
            assertNotNull(workbook);
            assertTrue(workbook.contains("Overview"));
            assertTrue(workbook.contains("By Duration"));
            assertTrue(workbook.contains("Per Day"));
            assertTrue(workbook.contains("Per Week"));
            assertTrue(workbook.contains("Per Month"));
            assertTrue(workbook.contains("All-Time Summary"));
            assertTrue(workbook.contains("All Bookings"));

            for (int c = 1; c <= 8; c++) {
                String chartXml = entries.get("xl/charts/chart" + c + ".xml");
                assertNotNull(chartXml, "Missing xl/charts/chart" + c + ".xml");
                assertTrue(chartXml.contains("<c:chartSpace"));
            }
            assertTrue(entries.get("xl/charts/chart1.xml").contains("Revenue Classification Share"));
            assertTrue(entries.get("xl/charts/chart5.xml").contains("Weekly Revenue Classification"));
            assertTrue(entries.get("xl/charts/chart6.xml").contains("Monthly Revenue Classification"));
            assertTrue(entries.get("xl/charts/chart7.xml").contains("All-Time Revenue Classification"));
        }

        // Verify 2-page PDF includes Today / Weekly / Monthly / Custom candle bar charts
        MvcResult pdfRes = mockMvc.perform(get("/api/admin/reports/pdf?period=CUSTOM&from=2026-11-26&to=2026-12-02")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn();
        String pdfText = new String(pdfRes.getResponse().getContentAsByteArray(), java.nio.charset.StandardCharsets.ISO_8859_1);
        assertTrue(pdfText.startsWith("%PDF-1.4"));
        assertTrue(pdfText.contains("/Count 2"));
        assertTrue(pdfText.contains("NexusPlay Arena - Revenue Candle Bar Report"));
        assertTrue(pdfText.contains("Period Revenue Candle Bar Chart"));
        assertTrue(pdfText.contains("Daily Revenue Candle Timeline"));
        assertTrue(pdfText.contains("(Today)"));
        assertTrue(pdfText.contains("(Weekly)"));
        assertTrue(pdfText.contains("(Monthly)"));
        assertTrue(pdfText.contains("(Custom)"));
        assertTrue(pdfText.contains("(All-Time)"));
    }

    @Test
    void adminMediaLibraryUploadServeAssignAndDeleteFlow() throws Exception {
        User player = createPlayer("media_player", "media_player@nexusplay.gg", BigDecimal.ZERO);
        String playerToken = loginAndGetToken(player.getEmail(), "secret123");
        String adminToken = loginAndGetToken("admin@nexusplay.gg", "admin123");

        byte[] samplePng = new byte[]{(byte) 137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 1};
        MockMultipartFile validFile = new MockMultipartFile(
                "file", "custom-rig.png", "image/png", samplePng);
        MockMultipartFile disallowedSvg = new MockMultipartFile(
                "file", "payload.svg", "image/svg+xml", "<svg/>".getBytes());

        // Non-admin must be forbidden from uploading or listing Admin Media Library
        mockMvc.perform(multipart("/api/admin/media")
                        .file(validFile)
                        .header("Authorization", "Bearer " + playerToken))
                .andExpect(status().isForbidden());

        // Disallowed extension (.svg) must be rejected cleanly
        mockMvc.perform(multipart("/api/admin/media")
                        .file(disallowedSvg)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isBadRequest());

        // Admin upload succeeds and returns public URL
        MvcResult uploadRes = mockMvc.perform(multipart("/api/admin/media")
                        .file(validFile)
                        .param("title", "VIP Tournament Rig")
                        .param("category", "STATION")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.title").value("VIP Tournament Rig"))
                .andExpect(jsonPath("$.category").value("STATION"))
                .andExpect(jsonPath("$.mediaType").value("IMAGE"))
                .andReturn();

        JsonNode uploaded = objectMapper.readTree(uploadRes.getResponse().getContentAsString());
        long assetId = uploaded.path("id").asLong();
        String uploadedUrl = uploaded.path("url").asText();
        assertTrue(uploadedUrl.startsWith("/api/media/files/"));

        // Public GET serves uploaded image bytes cleanly without auth
        mockMvc.perform(get(uploadedUrl))
                .andExpect(status().isOk())
                .andExpect(content().contentType("image/png"))
                .andExpect(content().bytes(samplePng));

        // Admin library lists both uploaded & built-in assets
        mockMvc.perform(get("/api/admin/media")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.uploaded[?(@.id == " + assetId + ")].title").value("VIP Tournament Rig"))
                .andExpect(jsonPath("$.builtIn").isArray());

        // Update metadata title/category
        mockMvc.perform(patch("/api/admin/media/" + assetId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Updated Rig Photo",
                                "category", "BANNER"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Updated Rig Photo"))
                .andExpect(jsonPath("$.category").value("BANNER"));

        // Assign uploaded image to an existing station (remember original to restore cleanly)
        Station station = stationRepository.findAllByOrderByCodeAsc().get(0);
        String originalStationImg = station.getImageUrl();

        mockMvc.perform(patch("/api/admin/stations/" + station.getId() + "/media")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("imageUrl", uploadedUrl))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.imageUrl").value(uploadedUrl));

        // Restore station image URL
        mockMvc.perform(patch("/api/admin/stations/" + station.getId() + "/media")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "imageUrl", originalStationImg != null ? originalStationImg : "/images/stations/pc-01.jpg"
                        ))))
                .andExpect(status().isOk());

        // Assign uploaded image to Intro Hero site slot & verify public /api/media/slots returns it
        mockMvc.perform(patch("/api/admin/media/slots")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "slotKey", "intro-hero",
                                "imageUrl", uploadedUrl
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$['intro-hero']").value(uploadedUrl));

        mockMvc.perform(get("/api/media/slots"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$['intro-hero']").value(uploadedUrl));

        // Reset site slot back to default cleanly
        mockMvc.perform(delete("/api/admin/media/slots")
                        .param("slotKey", "intro-hero")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        // Delete uploaded asset & confirm 404 on file fetch afterward
        mockMvc.perform(delete("/api/admin/media/" + assetId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deleted").value(true));

        mockMvc.perform(get(uploadedUrl))
                .andExpect(status().isNotFound());
    }

    @Test
    void frontendCmsSavePublishAndResetFlow() throws Exception {
        User player = createPlayer("cms_player", "cms_player@nexusplay.gg", BigDecimal.ZERO);
        String playerToken = loginAndGetToken(player.getEmail(), "secret123");
        String adminToken = loginAndGetToken("admin@nexusplay.gg", "admin123");

        // Non-admin must be forbidden from editing CMS blocks
        mockMvc.perform(put("/api/admin/cms/announcement")
                        .header("Authorization", "Bearer " + playerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "section", "ANNOUNCEMENT",
                                "title", "Site Announcement",
                                "published", true,
                                "content", Map.of("enabled", true, "message", "Hacked")
                        ))))
                .andExpect(status().isForbidden());

        // Admin publishes announcement & intro-hero block
        mockMvc.perform(put("/api/admin/cms/announcement")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "section", "ANNOUNCEMENT",
                                "title", "Site Announcement Banner",
                                "published", true,
                                "content", Map.of(
                                        "enabled", true,
                                        "badge", "Tournament Night",
                                        "message", "Valorant 5v5 LAN qualifiers open tonight!",
                                        "ctaLabel", "Book Slot",
                                        "ctaPath", "/stations",
                                        "tone", "emerald"
                                )
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.blockKey").value("announcement"))
                .andExpect(jsonPath("$.published").value(true));

        // Unpublished draft block must NOT leak into public /api/cms/content
        mockMvc.perform(put("/api/admin/cms/draft-only")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "section", "HERO",
                                "title", "Draft Hero",
                                "published", false,
                                "content", Map.of("headingPrefix", "Hidden Draft")
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.published").value(false));

        mockMvc.perform(get("/api/cms/content"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.announcement.badge").value("Tournament Night"))
                .andExpect(jsonPath("$.announcement.message").value("Valorant 5v5 LAN qualifiers open tonight!"))
                .andExpect(jsonPath("$.draft-only").doesNotExist());

        // Admin listing includes both published and draft blocks
        mockMvc.perform(get("/api/admin/cms")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.blockKey == 'announcement')]").exists())
                .andExpect(jsonPath("$[?(@.blockKey == 'draft-only')]").exists());

        // Reset removes overrides cleanly
        mockMvc.perform(delete("/api/admin/cms/announcement")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reset").value(true));
        mockMvc.perform(delete("/api/admin/cms/draft-only")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/cms/content"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.announcement").doesNotExist());
    }
}
