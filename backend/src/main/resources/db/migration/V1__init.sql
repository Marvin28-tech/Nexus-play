CREATE TABLE IF NOT EXISTS users (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    email VARCHAR(120) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL,
    wallet_balance DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    created_at DATETIME(6) NOT NULL
);

CREATE TABLE IF NOT EXISTS stations (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(20) NOT NULL UNIQUE,
    name VARCHAR(80) NOT NULL,
    type VARCHAR(20) NOT NULL,
    specs VARCHAR(200) NOT NULL,
    hourly_rate DECIMAL(8, 2) NOT NULL,
    status VARCHAR(20) NOT NULL,
    image_url VARCHAR(255),
    max_capacity INT
);

CREATE TABLE IF NOT EXISTS membership_plans (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    price DECIMAL(8, 2) NOT NULL,
    free_hours INT NOT NULL,
    discount_percent INT NOT NULL,
    duration_days INT NOT NULL,
    description VARCHAR(255) NOT NULL
);

CREATE TABLE IF NOT EXISTS user_memberships (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    plan_id BIGINT NOT NULL,
    remaining_minutes INT NOT NULL,
    start_date DATETIME(6) NOT NULL,
    expiry_date DATETIME(6) NOT NULL,
    active BIT(1) NOT NULL,
    CONSTRAINT fk_user_memberships_user FOREIGN KEY (user_id) REFERENCES users (id),
    CONSTRAINT fk_user_memberships_plan FOREIGN KEY (plan_id) REFERENCES membership_plans (id)
);

CREATE TABLE IF NOT EXISTS bookings (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    station_id BIGINT NOT NULL,
    start_time DATETIME(6) NOT NULL,
    end_time DATETIME(6) NOT NULL,
    duration_minutes INT NOT NULL,
    base_price DECIMAL(8, 2) NOT NULL,
    discount_applied DECIMAL(8, 2) NOT NULL DEFAULT 0.00,
    final_price DECIMAL(8, 2) NOT NULL,
    refunded_amount DECIMAL(8, 2),
    used_free_minutes INT NOT NULL DEFAULT 0,
    player_count INT,
    check_in_code VARCHAR(20),
    status VARCHAR(20) NOT NULL,
    created_at DATETIME(6) NOT NULL,
    INDEX idx_station_time_status (station_id, start_time, end_time, status),
    CONSTRAINT fk_bookings_user FOREIGN KEY (user_id) REFERENCES users (id),
    CONSTRAINT fk_bookings_station FOREIGN KEY (station_id) REFERENCES stations (id)
);

CREATE TABLE IF NOT EXISTS wallet_transactions (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    amount DECIMAL(10, 2) NOT NULL,
    balance_after DECIMAL(10, 2) NOT NULL,
    type VARCHAR(30) NOT NULL,
    description VARCHAR(200) NOT NULL,
    payment_method VARCHAR(20),
    payment_reference VARCHAR(120),
    idempotency_key VARCHAR(64) UNIQUE,
    created_at DATETIME(6) NOT NULL,
    INDEX idx_wallet_tx_user_time (user_id, created_at),
    CONSTRAINT fk_wallet_tx_user FOREIGN KEY (user_id) REFERENCES users (id)
);

CREATE TABLE IF NOT EXISTS payment_orders (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    amount DECIMAL(10, 2) NOT NULL,
    currency VARCHAR(10) NOT NULL,
    razorpay_order_id VARCHAR(64) NOT NULL UNIQUE,
    razorpay_payment_id VARCHAR(64) UNIQUE,
    status VARCHAR(20) NOT NULL,
    created_at DATETIME(6) NOT NULL,
    paid_at DATETIME(6),
    INDEX idx_payment_user_time (user_id, created_at),
    CONSTRAINT fk_payment_orders_user FOREIGN KEY (user_id) REFERENCES users (id)
);

CREATE TABLE IF NOT EXISTS support_tickets (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL,
    topic VARCHAR(120) NOT NULL,
    message VARCHAR(2000) NOT NULL,
    status VARCHAR(20) NOT NULL,
    admin_reply VARCHAR(2000),
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    INDEX idx_ticket_status_time (status, created_at),
    INDEX idx_ticket_user_time (user_id, created_at),
    CONSTRAINT fk_support_tickets_user FOREIGN KEY (user_id) REFERENCES users (id)
);
