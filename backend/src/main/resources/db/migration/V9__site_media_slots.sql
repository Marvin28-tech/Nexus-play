CREATE TABLE IF NOT EXISTS site_media_slots (
    slot_key VARCHAR(80) PRIMARY KEY,
    image_url VARCHAR(255) NOT NULL,
    updated_at DATETIME NOT NULL
);
