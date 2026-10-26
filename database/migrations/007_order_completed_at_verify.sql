-- Read-only checks after migration. Legacy COMPLETED rows with NULL are intentionally retained.
SELECT DATABASE() AS target_database;
SELECT column_name, column_type, is_nullable
FROM information_schema.columns
WHERE table_schema = DATABASE() AND table_name = 'orders' AND column_name = 'completed_at';
SELECT index_name, column_name, seq_in_index
FROM information_schema.statistics
WHERE table_schema = DATABASE() AND table_name = 'orders'
  AND index_name = 'idx_orders_status_completed_at'
ORDER BY seq_in_index;
SELECT COUNT(*) AS completed_orders,
       SUM(completed_at IS NULL) AS unknown_completion_orders,
       SUM(completed_at IS NOT NULL) AS known_completion_orders
FROM orders WHERE status = 'COMPLETED';
