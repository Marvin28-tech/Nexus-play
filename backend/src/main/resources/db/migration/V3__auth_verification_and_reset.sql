ALTER TABLE users
    ADD COLUMN phone VARCHAR(20) NULL,
    ADD COLUMN email_verified BIT(1) NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS auth_tokens (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(120) NOT NULL,
    purpose VARCHAR(30) NOT NULL,
    code_hash VARCHAR(64) NOT NULL,
    expires_at DATETIME(6) NOT NULL,
    attempts INT NOT NULL DEFAULT 0,
    used BIT(1) NOT NULL DEFAULT 0,
    created_at DATETIME(6) NOT NULL,
    INDEX idx_auth_token_lookup (email, purpose, used, created_at)
);
