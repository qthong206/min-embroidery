-- MIGRATION 004: review update timestamp and one-review-per-user/product integrity.
-- Required session guards:
--   SET @reviews_004_target_database = DATABASE();
--   SET @reviews_004_confirmation = 'MIGRATE_REVIEWS_004';
-- Run without mysql --force.

DELIMITER $$

DROP PROCEDURE IF EXISTS migrate_reviews_004$$
CREATE PROCEDURE migrate_reviews_004()
BEGIN
  DECLARE v_reviews BIGINT DEFAULT 0;
  DECLARE v_rating_total BIGINT DEFAULT 0;
  DECLARE v_duplicates BIGINT DEFAULT 0;
  DECLARE v_columns INT DEFAULT 0;
  DECLARE v_indexes INT DEFAULT 0;

  IF @reviews_004_confirmation IS NULL
     OR @reviews_004_confirmation <> 'MIGRATE_REVIEWS_004'
     OR @reviews_004_target_database IS NULL
     OR @reviews_004_target_database <> DATABASE() THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Migration 004 refused: explicit confirmation/target database mismatch';
  END IF;

  SELECT COUNT(*) INTO v_columns FROM information_schema.columns
  WHERE table_schema=DATABASE() AND table_name='reviews' AND column_name='updated_at';
  SELECT COUNT(*) INTO v_indexes FROM information_schema.statistics
  WHERE table_schema=DATABASE() AND table_name='reviews'
    AND index_name='uk_reviews_user_product';
  IF v_columns <> 0 OR v_indexes <> 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Migration 004 refused: partial/already applied schema';
  END IF;

  SELECT COUNT(*) INTO v_duplicates FROM (
    SELECT user_id, product_id FROM reviews GROUP BY user_id, product_id HAVING COUNT(*) > 1
  ) duplicate_groups;
  IF v_duplicates <> 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Migration 004 refused: duplicate user/product reviews require manual resolution';
  END IF;

  SELECT COUNT(*), COALESCE(SUM(rating),0) INTO v_reviews, v_rating_total FROM reviews;

  ALTER TABLE reviews ADD COLUMN updated_at DATETIME(6) NULL AFTER created_at;
  UPDATE reviews SET updated_at=COALESCE(created_at, CURRENT_TIMESTAMP(6));
  ALTER TABLE reviews
    MODIFY updated_at DATETIME(6) NOT NULL,
    ADD CONSTRAINT uk_reviews_user_product UNIQUE (user_id, product_id);

  IF (SELECT COUNT(*) FROM reviews) <> v_reviews
     OR (SELECT COALESCE(SUM(rating),0) FROM reviews) <> v_rating_total
     OR (SELECT COUNT(*) FROM reviews WHERE updated_at IS NULL) <> 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Migration 004 postcondition failed: review data changed unexpectedly';
  END IF;
END$$

DELIMITER ;
CALL migrate_reviews_004();
DROP PROCEDURE migrate_reviews_004;
