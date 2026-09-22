-- =========================================================================
-- MIGRATION 002: Split Payment Status from Order Fulfillment Lifecycle
-- Target DB: MySQL 8.0+
--
-- Required session guards (set explicitly before SOURCE-ing this file):
--   SET @payment_002_target_database = DATABASE();
--   SET @payment_002_confirmation = 'MIGRATE_PAYMENT_STATUS_002';
--
-- Run preflight, this migration, and verify without mysql --force.
-- ALTER TABLE causes an implicit commit and cannot be rolled back.
-- =========================================================================

DELIMITER $$

DROP PROCEDURE IF EXISTS migrate_payment_status_002$$
CREATE PROCEDURE migrate_payment_status_002()
BEGIN
  DECLARE v_total_orders BIGINT DEFAULT 0;
  DECLARE v_order_items BIGINT DEFAULT 0;
  DECLARE v_item_quantity DECIMAL(65, 4) DEFAULT 0;
  DECLARE v_item_value DECIMAL(65, 4) DEFAULT 0;
  DECLARE v_total_amount DECIMAL(65, 4) DEFAULT 0;
  DECLARE v_pending BIGINT DEFAULT 0;
  DECLARE v_paid BIGINT DEFAULT 0;
  DECLARE v_processing BIGINT DEFAULT 0;
  DECLARE v_confirmed BIGINT DEFAULT 0;
  DECLARE v_shipping BIGINT DEFAULT 0;
  DECLARE v_completed BIGINT DEFAULT 0;
  DECLARE v_cancelled BIGINT DEFAULT 0;
  DECLARE v_column_exists INT DEFAULT 0;
  DECLARE v_blockers BIGINT DEFAULT 0;

  IF @payment_002_confirmation IS NULL
     OR @payment_002_confirmation <> 'MIGRATE_PAYMENT_STATUS_002'
     OR @payment_002_target_database IS NULL
     OR @payment_002_target_database <> DATABASE() THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Migration 002 refused: explicit confirmation/target database mismatch';
  END IF;

  SELECT COUNT(*) INTO v_column_exists
  FROM information_schema.columns
  WHERE table_schema = DATABASE()
    AND table_name = 'orders'
    AND column_name = 'payment_status';
  IF v_column_exists <> 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Migration 002 refused: orders.payment_status already exists';
  END IF;

  SELECT COUNT(*) INTO v_blockers
  FROM orders
  WHERE status IS NULL
     OR TRIM(status) = ''
     OR status NOT IN ('PENDING', 'PAID', 'CONFIRMED', 'PROCESSING', 'SHIPPING', 'COMPLETED', 'CANCELLED')
     OR payment_method IS NULL
     OR payment_method NOT IN ('COD', 'VIETQR');
  IF v_blockers <> 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Migration 002 refused: unexpected legacy order/payment values';
  END IF;

  SELECT COUNT(*), COALESCE(SUM(total_amount), 0)
    INTO v_total_orders, v_total_amount
  FROM orders;
  SELECT COUNT(*), COALESCE(SUM(quantity), 0), COALESCE(SUM(price * quantity), 0)
    INTO v_order_items, v_item_quantity, v_item_value
  FROM order_items;
  SELECT COUNT(*) INTO v_pending FROM orders WHERE status = 'PENDING';
  SELECT COUNT(*) INTO v_paid FROM orders WHERE status = 'PAID';
  SELECT COUNT(*) INTO v_processing FROM orders WHERE status = 'PROCESSING';
  SELECT COUNT(*) INTO v_confirmed FROM orders WHERE status = 'CONFIRMED';
  SELECT COUNT(*) INTO v_shipping FROM orders WHERE status = 'SHIPPING';
  SELECT COUNT(*) INTO v_completed FROM orders WHERE status = 'COMPLETED';
  SELECT COUNT(*) INTO v_cancelled FROM orders WHERE status = 'CANCELLED';

  ALTER TABLE orders
    ADD COLUMN payment_status ENUM('UNKNOWN', 'UNCONFIRMED', 'PAID') NULL
    AFTER payment_method;

  UPDATE orders SET payment_status = 'PAID' WHERE status = 'PAID';
  UPDATE orders SET payment_status = 'UNCONFIRMED'
  WHERE status = 'PENDING' AND payment_status IS NULL;
  UPDATE orders SET payment_status = 'UNKNOWN' WHERE payment_status IS NULL;
  UPDATE orders SET status = 'PENDING' WHERE status = 'PAID';
  -- CONFIRMED was legacy order/fulfillment confirmation. It is not evidence
  -- that money was received, so preserve financial truth as UNKNOWN.
  UPDATE orders SET status = 'PROCESSING' WHERE status = 'CONFIRMED';

  ALTER TABLE orders
    MODIFY COLUMN payment_status ENUM('UNKNOWN', 'UNCONFIRMED', 'PAID')
    NOT NULL DEFAULT 'UNCONFIRMED';

  IF (SELECT COUNT(*) FROM orders) <> v_total_orders
     OR (SELECT COUNT(*) FROM order_items) <> v_order_items
     OR (SELECT COALESCE(SUM(quantity), 0) FROM order_items) <> v_item_quantity
     OR (SELECT COALESCE(SUM(price * quantity), 0) FROM order_items) <> v_item_value
     OR (SELECT COALESCE(SUM(total_amount), 0) FROM orders) <> v_total_amount
     OR (SELECT COUNT(*) FROM orders WHERE status = 'PENDING' AND payment_status = 'UNCONFIRMED') <> v_pending
     OR (SELECT COUNT(*) FROM orders WHERE status = 'PENDING' AND payment_status = 'PAID') <> v_paid
     OR (SELECT COUNT(*) FROM orders WHERE status = 'PROCESSING' AND payment_status = 'UNKNOWN') <> (v_processing + v_confirmed)
     OR (SELECT COUNT(*) FROM orders WHERE status = 'SHIPPING' AND payment_status = 'UNKNOWN') <> v_shipping
     OR (SELECT COUNT(*) FROM orders WHERE status = 'COMPLETED' AND payment_status = 'UNKNOWN') <> v_completed
     OR (SELECT COUNT(*) FROM orders WHERE status = 'CANCELLED' AND payment_status = 'UNKNOWN') <> v_cancelled THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Migration 002 postcondition failed: data invariant or status mapping mismatch';
  END IF;
END$$

DELIMITER ;

CALL migrate_payment_status_002();
DROP PROCEDURE migrate_payment_status_002;
