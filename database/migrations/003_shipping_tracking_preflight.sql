-- MIGRATION 003 PREFLIGHT (read-only)
SELECT DATABASE() AS target_database, VERSION() AS mysql_version;

SELECT COUNT(*) AS total_orders,
       COALESCE(SUM(total_amount), 0) AS total_order_amount,
       COALESCE(SUM(shipping_fee), 0) AS total_shipping_fee
FROM orders;

SELECT COUNT(*) AS total_order_items,
       COALESCE(SUM(quantity), 0) AS total_item_quantity,
       COALESCE(SUM(price * quantity), 0) AS total_item_value
FROM order_items;

SELECT status, payment_status, COUNT(*) AS row_count
FROM orders GROUP BY status, payment_status ORDER BY status, payment_status;

SELECT COUNT(*) AS migration_003_columns_already_exist
FROM information_schema.columns
WHERE table_schema = DATABASE() AND table_name = 'orders'
  AND column_name IN ('snap_district', 'shipping_provider', 'tracking_code',
    'shipping_status', 'shipping_provider_status', 'shipping_status_description',
    'shipment_created_at', 'shipping_last_synced_at');

SELECT
  (SELECT COUNT(*) FROM order_items oi LEFT JOIN orders o ON o.id = oi.order_id WHERE o.id IS NULL) AS orphan_order_items,
  (SELECT COUNT(*) FROM orders o LEFT JOIN users u ON u.id = o.user_id WHERE o.user_id IS NOT NULL AND u.id IS NULL) AS orphan_order_users,
  (SELECT COUNT(*) FROM orders o LEFT JOIN addresses a ON a.id = o.address_id WHERE o.address_id IS NOT NULL AND a.id IS NULL) AS orphan_order_addresses;
