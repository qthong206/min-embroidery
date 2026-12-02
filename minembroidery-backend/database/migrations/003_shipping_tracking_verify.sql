-- MIGRATION 003 VERIFY (read-only)
SELECT DATABASE() AS target_database,
       COUNT(*) AS total_orders,
       COALESCE(SUM(total_amount),0) AS total_order_amount,
       COALESCE(SUM(shipping_fee),0) AS total_shipping_fee
FROM orders;

SELECT COUNT(*) AS total_order_items,
       COALESCE(SUM(quantity),0) AS total_item_quantity,
       COALESCE(SUM(price * quantity),0) AS total_item_value
FROM order_items;

SELECT status, payment_status, COUNT(*) AS row_count
FROM orders GROUP BY status, payment_status ORDER BY status, payment_status;

SELECT COUNT(*) AS existing_orders_with_shipment_data
FROM orders
WHERE shipping_provider IS NOT NULL OR tracking_code IS NOT NULL
   OR shipping_status IS NOT NULL OR shipping_provider_status IS NOT NULL
   OR shipping_status_description IS NOT NULL OR shipment_created_at IS NOT NULL
   OR shipping_last_synced_at IS NOT NULL;

SELECT CASE WHEN COUNT(*) = 8 THEN 0 ELSE 1 END AS invalid_shipping_column_count
FROM information_schema.columns
WHERE table_schema = DATABASE() AND table_name='orders'
  AND column_name IN ('snap_district', 'shipping_provider', 'tracking_code',
    'shipping_status', 'shipping_provider_status', 'shipping_status_description',
    'shipment_created_at', 'shipping_last_synced_at');

SELECT COUNT(*) AS invalid_shipping_status_schema
FROM information_schema.columns
WHERE table_schema=DATABASE() AND table_name='orders' AND column_name='shipping_status'
  AND NOT (column_type="enum('CANCELLED','CREATED','DELIVERED','FAILED','IN_TRANSIT','PICKING','UNKNOWN')" AND is_nullable='YES');

SELECT COUNT(*) AS tracking_unique_index_count
FROM information_schema.statistics
WHERE table_schema=DATABASE() AND table_name='orders'
  AND index_name='uk_orders_tracking_code' AND non_unique=0;

SELECT
  (SELECT COUNT(*) FROM order_items oi LEFT JOIN orders o ON o.id=oi.order_id WHERE o.id IS NULL) AS orphan_order_items,
  (SELECT COUNT(*) FROM orders o LEFT JOIN users u ON u.id=o.user_id WHERE o.user_id IS NOT NULL AND u.id IS NULL) AS orphan_order_users,
  (SELECT COUNT(*) FROM orders o LEFT JOIN addresses a ON a.id=o.address_id WHERE o.address_id IS NOT NULL AND a.id IS NULL) AS orphan_order_addresses;
