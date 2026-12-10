package com.nexusplay.admin;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "smtp_config")
public class SmtpConfig {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private boolean enabled = false;

    @Column(nullable = false, length = 30)
    private String provider = "SMTP2GO";

    @Column(nullable = false, length = 150)
    private String host = "mail.smtp2go.com";

    @Column(nullable = false)
    private int port = 2525;

    @Column(length = 150)
    private String username = "";

    @Column(length = 255)
    private String password = "";

    @Column(length = 150)
    private String fromEmail = "";

    @Column(length = 100)
    private String fromName = "NexusPlay Arena";

    @Column(nullable = false)
    private boolean useTls = true;

    @Column(nullable = false)
    private LocalDateTime updatedAt = LocalDateTime.now();

    public Long getId() { return id; }

    public boolean isEnabled() { return enabled; }
    public void setEnabled(boolean enabled) { this.enabled = enabled; }

    public String getProvider() { return provider; }
    public void setProvider(String provider) { this.provider = provider; }

    public String getHost() { return host; }
    public void setHost(String host) { this.host = host; }

    public int getPort() { return port; }
    public void setPort(int port) { this.port = port; }

    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }

    public String getPassword() { return password; }
    public void setPassword(String password) { this.password = password; }

    public String getFromEmail() { return fromEmail; }
    public void setFromEmail(String fromEmail) { this.fromEmail = fromEmail; }

    public String getFromName() { return fromName; }
    public void setFromName(String fromName) { this.fromName = fromName; }

    public boolean isUseTls() { return useTls; }
    public void setUseTls(boolean useTls) { this.useTls = useTls; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
