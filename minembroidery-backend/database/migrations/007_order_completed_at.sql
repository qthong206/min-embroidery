-- Apply manually after backup. Existing COMPLETED orders remain NULL: their completion time is unknown.
ALTER TABLE orders
    ADD COLUMN completed_at DATETIME(6) NULL AFTER created_at;

CREATE INDEX idx_orders_status_completed_at ON orders (status, completed_at);
