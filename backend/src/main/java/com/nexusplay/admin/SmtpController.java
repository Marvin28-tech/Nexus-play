package com.nexusplay.admin;

import com.nexusplay.auth.EmailService;
import com.nexusplay.auth.UserPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/smtp")
public class SmtpController {

    private final SmtpConfigRepository repository;
    private final EmailService emailService;
    private final RolePermissionService rolePermissionService;

    public SmtpController(
            SmtpConfigRepository repository,
            EmailService emailService,
            RolePermissionService rolePermissionService) {
        this.repository = repository;
        this.emailService = emailService;
        this.rolePermissionService = rolePermissionService;
    }

    public record SmtpConfigDto(
            boolean enabled,
            String provider,
            String host,
            int port,
            String username,
            boolean hasPassword,
            String fromEmail,
            String fromName,
            boolean useTls,
            LocalDateTime updatedAt) {
        public static SmtpConfigDto from(SmtpConfig cfg) {
            return new SmtpConfigDto(
                    cfg.isEnabled(),
                    cfg.getProvider(),
                    cfg.getHost(),
                    cfg.getPort(),
                    cfg.getUsername(),
                    cfg.getPassword() != null && !cfg.getPassword().isBlank(),
                    cfg.getFromEmail(),
                    cfg.getFromName(),
                    cfg.isUseTls(),
                    cfg.getUpdatedAt()
            );
        }
    }

    public record UpdateSmtpRequest(
            boolean enabled,
            String provider,
            @NotBlank String host,
            @Min(1) @Max(65535) int port,
            String username,
            String password,
            String fromEmail,
            String fromName,
            boolean useTls) {}

    public record TestEmailRequest(@NotBlank @Email String toEmail) {}

    @GetMapping
    public SmtpConfigDto get(@AuthenticationPrincipal UserPrincipal principal) {
        rolePermissionService.requirePermission(principal, AdminPermission.MANAGE_SMTP);
        return SmtpConfigDto.from(emailService.getOrCreateConfig());
    }

    @PutMapping
    @Transactional
    public SmtpConfigDto update(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody UpdateSmtpRequest req) {
        rolePermissionService.requirePermission(principal, AdminPermission.MANAGE_SMTP);
        SmtpConfig cfg = emailService.getOrCreateConfig();
        cfg.setEnabled(req.enabled());
        cfg.setProvider(req.provider() == null || req.provider().isBlank()
                ? "SMTP2GO"
                : req.provider().trim().toUpperCase());
        cfg.setHost(req.host().trim());
        cfg.setPort(req.port());
        cfg.setUsername(req.username() == null ? "" : req.username().trim());
        if (req.password() != null && !req.password().isBlank()) {
            cfg.setPassword(req.password());
        }
        cfg.setFromEmail(req.fromEmail() == null ? "" : req.fromEmail().trim());
        cfg.setFromName(req.fromName() == null || req.fromName().isBlank()
                ? "NexusPlay Arena"
                : req.fromName().trim());
        cfg.setUseTls(req.useTls());
        cfg.setUpdatedAt(LocalDateTime.now());
        return SmtpConfigDto.from(repository.save(cfg));
    }

    @PostMapping("/test")
    public Map<String, Object> sendTest(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody TestEmailRequest req) {
        rolePermissionService.requirePermission(principal, AdminPermission.MANAGE_SMTP);
        emailService.sendTestEmail(req.toEmail().trim());
        return Map.of("sent", true, "toEmail", req.toEmail().trim());
    }
}
