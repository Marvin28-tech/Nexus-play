ALTER TABLE payment_orders
    MODIFY COLUMN razorpay_order_id VARCHAR(64) NULL,
    ADD COLUMN provider VARCHAR(20) NOT NULL DEFAULT 'RAZORPAY',
    ADD COLUMN stripe_session_id VARCHAR(128) NULL UNIQUE,
    ADD COLUMN stripe_payment_intent_id VARCHAR(128) NULL UNIQUE;
