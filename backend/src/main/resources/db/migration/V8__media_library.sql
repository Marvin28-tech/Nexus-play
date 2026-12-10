CREATE TABLE IF NOT EXISTS media_assets (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(120) NOT NULL,
    category VARCHAR(30) NOT NULL,
    media_type VARCHAR(20) NOT NULL,
    original_filename VARCHAR(180) NOT NULL,
    stored_filename VARCHAR(120) NOT NULL UNIQUE,
    content_type VARCHAR(100) NOT NULL,
    file_size BIGINT NOT NULL,
    url VARCHAR(255) NOT NULL,
    uploaded_by VARCHAR(80) NOT NULL,
    created_at DATETIME NOT NULL
);
