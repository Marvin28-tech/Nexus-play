CREATE TABLE IF NOT EXISTS snack_items (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(80) NOT NULL UNIQUE,
    category VARCHAR(20) NOT NULL,
    description VARCHAR(240) NOT NULL,
    price DECIMAL(8,2) NOT NULL,
    image_url VARCHAR(255) NOT NULL,
    available BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS snack_orders (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    order_code VARCHAR(24) NOT NULL UNIQUE,
    user_id BIGINT NOT NULL,
    station_code VARCHAR(30) NULL,
    payment_method VARCHAR(30) NOT NULL,
    upi_reference VARCHAR(120) NULL,
    total_amount DECIMAL(10,2) NOT NULL,
    status VARCHAR(30) NOT NULL,
    created_at DATETIME NOT NULL,
    CONSTRAINT fk_snack_order_user FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS snack_order_items (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    order_id BIGINT NOT NULL,
    snack_item_id BIGINT NOT NULL,
    item_name VARCHAR(80) NOT NULL,
    unit_price DECIMAL(8,2) NOT NULL,
    quantity INT NOT NULL,
    line_total DECIMAL(10,2) NOT NULL,
    CONSTRAINT fk_snack_order_item_order FOREIGN KEY (order_id) REFERENCES snack_orders(id),
    CONSTRAINT fk_snack_order_item_snack FOREIGN KEY (snack_item_id) REFERENCES snack_items(id)
);

INSERT IGNORE INTO snack_items (name, category, description, price, image_url, available, sort_order) VALUES
('French Fries', 'SNACK', 'Crispy golden salted fries served hot in a gamer basket.', 60.00, '/images/snacks/french-fries.jpg', TRUE, 1),
('Momos', 'SNACK', 'Freshly steamed and pan-seared dumplings served with spicy red chutney.', 80.00, '/images/snacks/momos.jpg', TRUE, 2),
('Chicken Burger', 'SNACK', 'Crispy fried chicken fillet, melted cheddar, fresh lettuce & house sauce in a toasted brioche bun.', 100.00, '/images/snacks/chicken-burger.jpg', TRUE, 3),
('Coke', 'DRINK', 'Ice-cold chilled fizzy cola served over ice with fresh lime.', 60.00, '/images/snacks/coke.jpg', TRUE, 4);
