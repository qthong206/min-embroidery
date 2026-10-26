-- Read-only. Confirm DATABASE() is the intended target before applying migration 007.
SELECT DATABASE() AS target_database;
SELECT column_name, column_type, is_nullable
FROM information_schema.columns
WHERE table_schema = DATABASE() AND table_name = 'orders'
  AND column_name IN ('created_at', 'completed_at');
SELECT COUNT(*) AS orders_before,
       SUM(status = 'COMPLETED') AS completed_orders_before
FROM orders;
