package com.nexusplay.auth;

import com.nexusplay.admin.RolePermissionService;
import com.nexusplay.common.ApiException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final int OTP_EXPIRY_MINUTES = 10;
    private static final int MAX_OTP_ATTEMPTS = 5;
    private static final Pattern PHONE_PATTERN = Pattern.compile("^[+]?[0-9\\s-]{7,18}$");

    private final UserRepository userRepository;
    private final VerificationTokenRepository tokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final EmailService emailService;
    private final GoogleAuthService googleAuthService;
    private final RolePermissionService rolePermissionService;
    private final BigDecimal signupBonus;

    public AuthController(
            UserRepository userRepository,
            VerificationTokenRepository tokenRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            EmailService emailService,
            GoogleAuthService googleAuthService,
            RolePermissionService rolePermissionService,
            @Value("${app.auth.signup-bonus:0.00}") BigDecimal signupBonus) {
        this.userRepository = userRepository;
        this.tokenRepository = tokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.emailService = emailService;
        this.googleAuthService = googleAuthService;
        this.rolePermissionService = rolePermissionService;
        this.signupBonus = signupBonus;
    }

    public record SendRegisterOtpRequest(
            @NotBlank @Size(min = 3, max = 50) String username,
            @NotBlank @Email String email) {}

    public record RegisterRequest(
            @NotBlank @Size(min = 3, max = 50) String username,
            @NotBlank @Email String email,
            @Size(max = 20) String phone,
            @NotBlank @Size(min = 8, max = 100) String password,
            @NotBlank @Size(min = 6, max = 6) String otp) {}

    public record LoginRequest(
            @NotBlank @Email String email,
            @NotBlank String password) {}

    public record ForgotPasswordRequest(@NotBlank @Email String email) {}

    public record ResetPasswordRequest(
            @NotBlank @Email String email,
            @NotBlank @Size(min = 6, max = 6) String otp,
            @NotBlank @Size(min = 8, max = 100) String newPassword) {}

    public record GoogleLoginRequest(@NotBlank String credential) {}

    public record UserDto(
            Long id,
            String username,
            String email,
            String phone,
            boolean emailVerified,
            Role role,
            String staffRole,
            List<String> permissions,
            BigDecimal walletBalance) {
        public static UserDto from(User u, List<String> permissions) {
            return new UserDto(
                    u.getId(),
                    u.getUsername(),
                    u.getEmail(),
                    u.getPhone(),
                    u.isEmailVerified(),
                    u.getRole(),
                    u.getStaffRole() != null ? u.getStaffRole() : u.getRole().name(),
                    permissions,
                    u.getWalletBalance()
            );
        }
    }

    private UserDto toUserDto(User u) {
        return UserDto.from(u, rolePermissionService.resolvePermissions(u));
    }

    public record AuthResponse(String token, UserDto user) {}

    @PostMapping("/send-register-otp")
    @Transactional
    public Map<String, Object> sendRegisterOtp(@Valid @RequestBody SendRegisterOtpRequest req) {
        String email = req.email().trim().toLowerCase();
        String username = req.username().trim();

        if (userRepository.existsByEmail(email)) {
            throw new ApiException(HttpStatus.CONFLICT, "Email already registered");
        }
        if (userRepository.existsByUsername(username)) {
            throw new ApiException(HttpStatus.CONFLICT, "Username already taken");
        }

        String devOtp = createAndSendOtp(
                email,
                VerificationPurpose.REGISTER_OTP,
                "NexusPlay Email Verification Code",
                "Welcome to NexusPlay! Your account verification code is: "
        );

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("sent", true);
        res.put("message", "Verification code sent to " + email + " (expires in " + OTP_EXPIRY_MINUTES + " minutes).");
        if (devOtp != null) {
            res.put("devOtp", devOtp);
        }
        return res;
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public AuthResponse register(@Valid @RequestBody RegisterRequest req) {
        String email = req.email().trim().toLowerCase();
        String username = req.username().trim();
        String phone = req.phone() != null && !req.phone().isBlank() ? req.phone().trim() : null;

        if (phone != null && !PHONE_PATTERN.matcher(phone).matches()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Enter a valid phone number (7–18 digits)");
        }
        validatePasswordStrength(req.password());

        if (userRepository.existsByEmail(email)) {
            throw new ApiException(HttpStatus.CONFLICT, "Email already registered");
        }
        if (userRepository.existsByUsername(username)) {
            throw new ApiException(HttpStatus.CONFLICT, "Username already taken");
        }

        verifyOtp(email, VerificationPurpose.REGISTER_OTP, req.otp());

        User user = new User();
        user.setUsername(username);
        user.setEmail(email);
        user.setPhone(phone);
        user.setEmailVerified(true);
        user.setPasswordHash(passwordEncoder.encode(req.password()));
        user.setRole(Role.PLAYER);
        user.setWalletBalance(signupBonus);
        user = userRepository.save(user);
        return new AuthResponse(jwtService.generateToken(user), toUserDto(user));
    }

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest req) {
        User user = userRepository.findByEmail(req.email().trim().toLowerCase())
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Invalid email or password"));
        if (!passwordEncoder.matches(req.password(), user.getPasswordHash())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid email or password");
        }
        return new AuthResponse(jwtService.generateToken(user), toUserDto(user));
    }

    @PostMapping("/forgot-password")
    @Transactional
    public Map<String, Object> forgotPassword(@Valid @RequestBody ForgotPasswordRequest req) {
        String email = req.email().trim().toLowerCase();
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("sent", true);
        res.put("message", "If an account exists for " + email + ", a 6-digit password reset code has been sent.");

        userRepository.findByEmail(email).ifPresent(user -> {
            String devOtp = createAndSendOtp(
                    email,
                    VerificationPurpose.PASSWORD_RESET,
                    "NexusPlay Password Reset Code",
                    "Use this code to reset your NexusPlay password: "
            );
            if (devOtp != null) {
                res.put("devOtp", devOtp);
            }
        });

        return res;
    }

    @PostMapping("/reset-password")
    @Transactional
    public Map<String, Object> resetPassword(@Valid @RequestBody ResetPasswordRequest req) {
        String email = req.email().trim().toLowerCase();
        validatePasswordStrength(req.newPassword());

        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "Invalid or expired reset code"));

        verifyOtp(email, VerificationPurpose.PASSWORD_RESET, req.otp());

        user.setPasswordHash(passwordEncoder.encode(req.newPassword()));
        userRepository.save(user);

        return Map.of(
                "reset", true,
                "message", "Password updated successfully. Please sign in with your new password."
        );
    }

    @GetMapping("/google/config")
    public Map<String, Object> googleConfig() {
        return Map.of(
                "configured", googleAuthService.isConfigured(),
                "clientId", googleAuthService.isConfigured() ? googleAuthService.getClientId() : ""
        );
    }

    @PostMapping("/google")
    @Transactional
    public AuthResponse googleLogin(@Valid @RequestBody GoogleLoginRequest req) {
        GoogleAuthService.GoogleUserInfo info = googleAuthService.verifyIdToken(req.credential());

        User user = userRepository.findByGoogleSub(info.sub())
                .or(() -> userRepository.findByEmail(info.email()))
                .orElse(null);

        if (user == null) {
            user = new User();
            user.setUsername(generateUniqueUsername(info.name(), info.email()));
            user.setEmail(info.email());
            user.setGoogleSub(info.sub());
            user.setEmailVerified(true);
            user.setPasswordHash(passwordEncoder.encode(UUID.randomUUID().toString()));
            user.setRole(Role.PLAYER);
            user.setWalletBalance(signupBonus);
            user = userRepository.save(user);
        } else {
            if (user.getGoogleSub() != null && !user.getGoogleSub().equals(info.sub())) {
                throw new ApiException(HttpStatus.UNAUTHORIZED,
                        "This email is already linked to a different Google account");
            }
            boolean changed = false;
            if (user.getGoogleSub() == null) {
                user.setGoogleSub(info.sub());
                changed = true;
            }
            if (!user.isEmailVerified()) {
                user.setEmailVerified(true);
                changed = true;
            }
            if (changed) {
                user = userRepository.save(user);
            }
        }

        return new AuthResponse(jwtService.generateToken(user), toUserDto(user));
    }

    private String generateUniqueUsername(String fullName, String email) {
        String raw = fullName != null && !fullName.isBlank()
                ? fullName
                : email.substring(0, email.indexOf('@'));
        String base = raw.toLowerCase().replaceAll("[^a-z0-9_]", "");
        if (base.length() < 3) {
            base = "player" + base;
        }
        if (base.length() > 40) {
            base = base.substring(0, 40);
        }
        String candidate = base;
        int suffix = 1;
        while (userRepository.existsByUsername(candidate)) {
            candidate = base + "_" + suffix++;
        }
        return candidate;
    }

    @GetMapping("/me")
    public UserDto me(@AuthenticationPrincipal UserPrincipal principal) {
        User user = userRepository.findById(principal.getId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));
        return toUserDto(user);
    }

    private String createAndSendOtp(String email, VerificationPurpose purpose, String subject, String bodyPrefix) {
        tokenRepository.findFirstByEmailAndPurposeAndUsedFalseOrderByCreatedAtDesc(email, purpose)
                .ifPresent(existing -> {
                    existing.setUsed(true);
                    tokenRepository.save(existing);
                });

        String code = String.valueOf(100000 + RANDOM.nextInt(900000));
        VerificationToken token = new VerificationToken();
        token.setEmail(email);
        token.setPurpose(purpose);
        token.setCodeHash(sha256Hex(code));
        token.setExpiresAt(LocalDateTime.now().plusMinutes(OTP_EXPIRY_MINUTES));
        tokenRepository.save(token);

        String body = bodyPrefix + code + "\n\nThis code expires in " + OTP_EXPIRY_MINUTES
                + " minutes. Never share it with anyone.";
        return emailService.sendOtpEmail(email, subject, body, code);
    }

    private void verifyOtp(String email, VerificationPurpose purpose, String rawOtp) {
        VerificationToken token = tokenRepository
                .findFirstByEmailAndPurposeAndUsedFalseOrderByCreatedAtDesc(email, purpose)
                .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST,
                        "Verification code expired or invalid. Please request a new code."));

        if (token.getExpiresAt().isBefore(LocalDateTime.now())) {
            token.setUsed(true);
            tokenRepository.save(token);
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Verification code has expired. Please request a new code.");
        }

        if (token.getAttempts() >= MAX_OTP_ATTEMPTS) {
            token.setUsed(true);
            tokenRepository.save(token);
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Too many failed verification attempts. Please request a new code.");
        }

        String candidateHash = sha256Hex(rawOtp.trim());
        boolean matches = MessageDigest.isEqual(
                token.getCodeHash().getBytes(StandardCharsets.UTF_8),
                candidateHash.getBytes(StandardCharsets.UTF_8)
        );
        if (!matches) {
            token.setAttempts(token.getAttempts() + 1);
            tokenRepository.save(token);
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid verification code");
        }

        token.setUsed(true);
        tokenRepository.save(token);
    }

    private void validatePasswordStrength(String password) {
        if (password == null || password.length() < 8) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Password must be at least 8 characters");
        }
        boolean hasLetter = password.chars().anyMatch(Character::isLetter);
        boolean hasDigit = password.chars().anyMatch(Character::isDigit);
        if (!hasLetter || !hasDigit) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Password must include at least one letter and one number");
        }
    }

    private String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(digest.length * 2);
            for (byte b : digest) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (Exception ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }
}
