ALTER TABLE bookings
    ADD COLUMN guest_name VARCHAR(80) NULL,
    ADD COLUMN guest_phone VARCHAR(20) NULL,
    ADD COLUMN payment_source VARCHAR(20) NULL DEFAULT 'WALLET';

CREATE TABLE IF NOT EXISTS station_waitlist (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    station_id BIGINT NOT NULL,
    preferred_date DATE NOT NULL,
    notified BIT(1) NOT NULL DEFAULT 0,
    notified_at DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL,
    INDEX idx_waitlist_station_date (station_id, preferred_date, notified),
    CONSTRAINT fk_waitlist_user FOREIGN KEY (user_id) REFERENCES users (id),
    CONSTRAINT fk_waitlist_station FOREIGN KEY (station_id) REFERENCES stations (id)
);
