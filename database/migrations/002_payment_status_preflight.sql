-- MIGRATION 002 PREFLIGHT (read-only)
SELECT DATABASE() AS target_database,
       VERSION() AS mysql_version;

SELECT COUNT(*) AS total_orders,
       COALESCE(SUM(total_amount), 0) AS total_order_amount
FROM orders;

SELECT COUNT(*) AS total_order_items,
       COALESCE(SUM(quantity), 0) AS total_item_quantity,
       COALESCE(SUM(price * quantity), 0) AS total_item_value
FROM order_items;

SELECT status, COUNT(*) AS row_count
FROM orders
GROUP BY status
ORDER BY status;

SELECT payment_method, status, COUNT(*) AS row_count
FROM orders
GROUP BY payment_method, status
ORDER BY payment_method, status;

SELECT COUNT(*) AS null_or_blank_status
FROM orders
WHERE status IS NULL OR TRIM(status) = '';

SELECT COUNT(*) AS unexpected_status_count
FROM orders
WHERE status NOT IN ('PENDING', 'PAID', 'CONFIRMED', 'PROCESSING', 'SHIPPING', 'COMPLETED', 'CANCELLED');

SELECT COUNT(*) AS unexpected_payment_method_count
FROM orders
WHERE payment_method IS NULL OR payment_method NOT IN ('COD', 'VIETQR');

SELECT COUNT(*) AS payment_status_column_exists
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
