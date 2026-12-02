-- MIGRATION 002 VERIFY (read-only)
SELECT DATABASE() AS target_database,
       COUNT(*) AS total_orders,
       COALESCE(SUM(total_amount), 0) AS total_order_amount
FROM orders;

SELECT COUNT(*) AS total_order_items,
       COALESCE(SUM(quantity), 0) AS total_item_quantity,
       COALESCE(SUM(price * quantity), 0) AS total_item_value
FROM order_items;

SELECT
  COALESCE(SUM(payment_status IS NULL), 0) AS null_payment_status,
  COALESCE(SUM(status = 'PAID'), 0) AS legacy_paid_fulfillment_status,
  COALESCE(SUM(status = 'CONFIRMED'), 0) AS legacy_confirmed_fulfillment_status,
  COALESCE(SUM(payment_status NOT IN ('UNKNOWN', 'UNCONFIRMED', 'PAID')), 0) AS unexpected_payment_status,
  COALESCE(SUM(status NOT IN ('PENDING', 'PROCESSING', 'SHIPPING', 'COMPLETED', 'CANCELLED')), 0) AS unexpected_fulfillment_status
FROM orders;

SELECT payment_method, status, payment_status, COUNT(*) AS row_count
FROM orders
GROUP BY payment_method, status, payment_status
ORDER BY payment_method, status, payment_status;

SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND table_name = 'orders'
  AND column_name = 'payment_status';

SELECT CASE
         WHEN COUNT(*) = 1
          AND SUM(COLUMN_TYPE = "enum('UNKNOWN','UNCONFIRMED','PAID')"
                  AND IS_NULLABLE = 'NO'
                  AND COLUMN_DEFAULT = 'UNCONFIRMED') = 1
         THEN 0 ELSE 1
       END AS invalid_payment_status_schema
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND table_name = 'orders'
  AND column_name = 'payment_status';

SELECT
  (SELECT COUNT(*) FROM order_items oi LEFT JOIN orders o ON o.id = oi.order_id WHERE o.id IS NULL)
    AS orphan_order_items,
  (SELECT COUNT(*) FROM orders o LEFT JOIN users u ON u.id = o.user_id WHERE o.user_id IS NOT NULL AND u.id IS NULL)
    AS orphan_order_users,
  (SELECT COUNT(*) FROM orders o LEFT JOIN addresses a ON a.id = o.address_id WHERE o.address_id IS NOT NULL AND a.id IS NULL)
    AS orphan_order_addresses;
