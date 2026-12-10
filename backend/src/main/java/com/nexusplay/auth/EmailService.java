package com.nexusplay.auth;

import com.nexusplay.admin.SmtpConfig;
import com.nexusplay.admin.SmtpConfigRepository;
import com.nexusplay.common.ApiException;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.Properties;

/**
 * Handles email & OTP delivery via SMTP2GO / custom SMTP, with dev OTP fallback when SMTP is disabled.
 */
@Service
public class EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);

    private final SmtpConfigRepository smtpConfigRepository;
    private final boolean devExposeOtp;
    private final boolean envEnabled;
    private final String envHost;
    private final int envPort;
    private final String envUsername;
    private final String envPassword;
    private final String envFromEmail;
    private final String envFromName;
    private final boolean envUseTls;

    public EmailService(
            SmtpConfigRepository smtpConfigRepository,
            @Value("${app.auth.dev-expose-otp:true}") boolean devExposeOtp,
            @Value("${app.smtp.enabled:false}") boolean envEnabled,
            @Value("${app.smtp.host:mail.smtp2go.com}") String envHost,
            @Value("${app.smtp.port:2525}") int envPort,
            @Value("${app.smtp.username:}") String envUsername,
            @Value("${app.smtp.password:}") String envPassword,
            @Value("${app.smtp.from-email:}") String envFromEmail,
            @Value("${app.smtp.from-name:NexusPlay Arena}") String envFromName,
            @Value("${app.smtp.use-tls:true}") boolean envUseTls) {
        this.smtpConfigRepository = smtpConfigRepository;
        this.devExposeOtp = devExposeOtp;
        this.envEnabled = envEnabled;
        this.envHost = envHost;
        this.envPort = envPort;
        this.envUsername = envUsername;
        this.envPassword = envPassword;
        this.envFromEmail = envFromEmail;
        this.envFromName = envFromName;
        this.envUseTls = envUseTls;
    }

    @Transactional
    public SmtpConfig getOrCreateConfig() {
        return smtpConfigRepository.findFirstByOrderByIdAsc().orElseGet(() -> {
            SmtpConfig cfg = new SmtpConfig();
            cfg.setEnabled(envEnabled);
            cfg.setProvider("SMTP2GO");
            cfg.setHost(envHost == null || envHost.isBlank() ? "mail.smtp2go.com" : envHost.trim());
            cfg.setPort(envPort > 0 ? envPort : 2525);
            cfg.setUsername(envUsername == null ? "" : envUsername.trim());
            cfg.setPassword(envPassword == null ? "" : envPassword);
            cfg.setFromEmail(envFromEmail == null ? "" : envFromEmail.trim());
            cfg.setFromName(envFromName == null || envFromName.isBlank() ? "NexusPlay Arena" : envFromName.trim());
            cfg.setUseTls(envUseTls);
            cfg.setUpdatedAt(LocalDateTime.now());
            return smtpConfigRepository.save(cfg);
        });
    }

    public String sendOtpEmail(String toEmail, String subject, String body, String plainOtp) {
        SmtpConfig cfg = getOrCreateConfig();
        if (cfg.isEnabled()) {
            sendEmailWithConfig(cfg, toEmail, subject, body);
            return devExposeOtp ? plainOtp : null;
        }
        if (devExposeOtp) {
            log.info("[DEV OTP] To {} | Subject: {} | Code: {}", toEmail, subject, plainOtp);
            return plainOtp;
        }
        throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
                "Email delivery is not configured. Enable SMTP2GO in Admin or enable dev-expose-otp.");
    }

    public void sendTestEmail(String toEmail) {
        SmtpConfig cfg = getOrCreateConfig();
        String subject = "NexusPlay SMTP Test Email";
        String body = "Hello from NexusPlay Arena!\n\n"
                + "Your SMTP configuration (" + cfg.getProvider() + " via " + cfg.getHost() + ":" + cfg.getPort()
                + ") is working properly.\n";
        sendEmailWithConfig(cfg, toEmail, subject, body);
    }

    public void sendEmailWithConfig(SmtpConfig cfg, String toEmail, String subject, String body) {
        if (cfg.getHost() == null || cfg.getHost().isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "SMTP host is required");
        }
        if (cfg.getFromEmail() == null || cfg.getFromEmail().isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "SMTP From Email is required");
        }
        if (cfg.getUsername() == null || cfg.getUsername().isBlank()
                || cfg.getPassword() == null || cfg.getPassword().isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "SMTP username and password are required");
        }

        try {
            JavaMailSenderImpl sender = buildMailSender(cfg);
            MimeMessage message = sender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, false, StandardCharsets.UTF_8.name());
            String fromName = cfg.getFromName() == null || cfg.getFromName().isBlank()
                    ? "NexusPlay Arena"
                    : cfg.getFromName().trim();
            helper.setFrom(new InternetAddress(cfg.getFromEmail().trim(), fromName, StandardCharsets.UTF_8.name()));
            helper.setTo(toEmail.trim());
            helper.setSubject(subject);
            helper.setText(body, false);
            sender.send(message);
            log.info("Sent email via {} ({}:{}) to {}", cfg.getProvider(), cfg.getHost(), cfg.getPort(), toEmail);
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            log.warn("SMTP delivery failed to {}: {}", toEmail, ex.getMessage());
            throw new ApiException(HttpStatus.BAD_GATEWAY, "SMTP delivery failed: " + ex.getMessage());
        }
    }

    private JavaMailSenderImpl buildMailSender(SmtpConfig cfg) {
        JavaMailSenderImpl sender = new JavaMailSenderImpl();
        sender.setHost(cfg.getHost().trim());
        sender.setPort(cfg.getPort());
        sender.setUsername(cfg.getUsername().trim());
        sender.setPassword(cfg.getPassword());
        sender.setDefaultEncoding(StandardCharsets.UTF_8.name());

        Properties props = sender.getJavaMailProperties();
        props.put("mail.transport.protocol", "smtp");
        props.put("mail.smtp.auth", "true");
        props.put("mail.smtp.starttls.enable", String.valueOf(cfg.isUseTls()));
        props.put("mail.smtp.ssl.enable", String.valueOf(cfg.getPort() == 465));
        props.put("mail.smtp.connectiontimeout", "8000");
        props.put("mail.smtp.timeout", "8000");
        props.put("mail.smtp.writetimeout", "8000");
        return sender;
    }
}
