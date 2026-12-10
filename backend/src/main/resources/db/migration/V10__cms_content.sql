CREATE TABLE IF NOT EXISTS cms_blocks (
    block_key VARCHAR(80) PRIMARY KEY,
    section VARCHAR(40) NOT NULL,
    title VARCHAR(160) NOT NULL,
    content_json LONGTEXT NOT NULL,
    published BOOLEAN NOT NULL DEFAULT TRUE,
    updated_by VARCHAR(80) NOT NULL,
    updated_at DATETIME NOT NULL
);
