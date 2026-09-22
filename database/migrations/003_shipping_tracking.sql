-- MIGRATION 003: additive GHTK shipment/tracking fields for one shipment per order.
-- Required session guards:
--   SET @shipping_003_target_database = DATABASE();
--   SET @shipping_003_confirmation = 'MIGRATE_SHIPPING_TRACKING_003';
-- Run without mysql --force. Existing orders intentionally remain NULL.

DELIMITER $$

DROP PROCEDURE IF EXISTS migrate_shipping_tracking_003$$
CREATE PROCEDURE migrate_shipping_tracking_003()
BEGIN
  DECLARE v_orders BIGINT DEFAULT 0;
  DECLARE v_items BIGINT DEFAULT 0;
  DECLARE v_total DECIMAL(65,4) DEFAULT 0;
  DECLARE v_shipping_total DECIMAL(65,4) DEFAULT 0;
  DECLARE v_item_value DECIMAL(65,4) DEFAULT 0;
  DECLARE v_paid BIGINT DEFAULT 0;
  DECLARE v_unconfirmed BIGINT DEFAULT 0;
  DECLARE v_unknown BIGINT DEFAULT 0;
  DECLARE v_existing INT DEFAULT 0;

  IF @shipping_003_confirmation IS NULL
     OR @shipping_003_confirmation <> 'MIGRATE_SHIPPING_TRACKING_003'
     OR @shipping_003_target_database IS NULL
     OR @shipping_003_target_database <> DATABASE() THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Migration 003 refused: explicit confirmation/target database mismatch';
  END IF;

  SELECT COUNT(*) INTO v_existing
  FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'orders'
    AND column_name IN ('snap_district', 'shipping_provider', 'tracking_code',
      'shipping_status', 'shipping_provider_status', 'shipping_status_description',
      'shipment_created_at', 'shipping_last_synced_at');
  IF v_existing <> 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Migration 003 refused: partial/already applied schema';
  END IF;

  SELECT COUNT(*), COALESCE(SUM(total_amount),0), COALESCE(SUM(shipping_fee),0)
    INTO v_orders, v_total, v_shipping_total FROM orders;
  SELECT COUNT(*), COALESCE(SUM(price * quantity),0)
    INTO v_items, v_item_value FROM order_items;
  SELECT COUNT(*) INTO v_paid FROM orders WHERE payment_status='PAID';
  SELECT COUNT(*) INTO v_unconfirmed FROM orders WHERE payment_status='UNCONFIRMED';
  SELECT COUNT(*) INTO v_unknown FROM orders WHERE payment_status='UNKNOWN';

  ALTER TABLE orders
    ADD COLUMN snap_district VARCHAR(255) NULL AFTER snap_province,
    ADD COLUMN shipping_provider VARCHAR(32) NULL AFTER payment_status,
    ADD COLUMN tracking_code VARCHAR(100) NULL AFTER shipping_provider,
    ADD COLUMN shipping_status ENUM('CANCELLED','CREATED','DELIVERED','FAILED','IN_TRANSIT','PICKING','UNKNOWN') NULL AFTER tracking_code,
    ADD COLUMN shipping_provider_status VARCHAR(64) NULL AFTER shipping_status,
    ADD COLUMN shipping_status_description VARCHAR(500) NULL AFTER shipping_provider_status,
    ADD COLUMN shipment_created_at DATETIME(6) NULL AFTER shipping_status_description,
    ADD COLUMN shipping_last_synced_at DATETIME(6) NULL AFTER shipment_created_at,
    ADD UNIQUE INDEX uk_orders_tracking_code (tracking_code);

  IF (SELECT COUNT(*) FROM orders) <> v_orders
     OR (SELECT COUNT(*) FROM order_items) <> v_items
     OR (SELECT COALESCE(SUM(total_amount),0) FROM orders) <> v_total
     OR (SELECT COALESCE(SUM(shipping_fee),0) FROM orders) <> v_shipping_total
     OR (SELECT COALESCE(SUM(price * quantity),0) FROM order_items) <> v_item_value
     OR (SELECT COUNT(*) FROM orders WHERE payment_status='PAID') <> v_paid
     OR (SELECT COUNT(*) FROM orders WHERE payment_status='UNCONFIRMED') <> v_unconfirmed
     OR (SELECT COUNT(*) FROM orders WHERE payment_status='UNKNOWN') <> v_unknown
     OR (SELECT COUNT(*) FROM orders WHERE snap_district IS NOT NULL
          OR shipping_provider IS NOT NULL OR tracking_code IS NOT NULL
          OR shipping_status IS NOT NULL OR shipping_provider_status IS NOT NULL
          OR shipping_status_description IS NOT NULL OR shipment_created_at IS NOT NULL
          OR shipping_last_synced_at IS NOT NULL) <> 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Migration 003 postcondition failed: existing order data changed';
  END IF;
END$$

DELIMITER ;
CALL migrate_shipping_tracking_003();
DROP PROCEDURE migrate_shipping_tracking_003;
