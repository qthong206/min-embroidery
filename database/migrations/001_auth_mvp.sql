-- MANUAL ONLY. Never run against a live application. Backup + restore rehearsal required.
-- In a single mysql client connection, set both variables explicitly, then SOURCE this file.
-- SET @auth_mvp_confirmation = 'MIGRATE_AUTH_MVP';
-- SET @auth_mvp_database = '<explicit target database>';
-- Do not use mysql --force. DDL implicitly commits; this script is not transactionally reversible.
DELIMITER $$
CREATE PROCEDURE migrate_auth_mvp_001()
BEGIN
    DECLARE n BIGINT DEFAULT 0;
    IF COALESCE(@auth_mvp_confirmation,'') <> 'MIGRATE_AUTH_MVP'
       OR DATABASE() IS NULL
       OR NOT (CAST(@auth_mvp_database AS BINARY) <=> CAST(DATABASE() AS BINARY)) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Explicit migration confirmation/database required';
    END IF;
    SELECT COUNT(*) INTO n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME='users' AND COLUMN_NAME='password';
    IF n <> 1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Expected legacy password column; stop'; END IF;
    SELECT COUNT(*) INTO n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME='users';
    IF n <> 10 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Unexpected legacy users column count'; END IF;
    SELECT COUNT(*) INTO n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME='users' AND COLUMN_NAME IN ('password_hash','status','token_version','updated_at','email_verified_at');
    IF n <> 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Partial/already applied migration; do not rerun'; END IF;
    SELECT COUNT(*) INTO n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME='otp_tokens' AND COLUMN_NAME IN ('id','email','code','expired_at','used');
    IF n <> 5 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='OTP legacy schema mismatch'; END IF;
    SELECT COUNT(*) INTO n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME='otp_tokens';
    IF n <> 5 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Unexpected legacy OTP column count'; END IF;
    SELECT COUNT(*) INTO n FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME='otp_tokens' AND INDEX_NAME='idx_otp_tokens_email' AND COLUMN_NAME='email';
    IF n <> 1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='OTP legacy index mismatch'; END IF;
    SELECT COUNT(*) INTO n FROM (
      SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE()
        AND TABLE_NAME='users' AND NON_UNIQUE=0 AND INDEX_NAME<>'PRIMARY'
      GROUP BY INDEX_NAME HAVING COUNT(*)=1 AND MAX(COLUMN_NAME) IN ('email','firebase_uid')
    ) unique_identity_indexes;
    IF n <> 2 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='User identity unique indexes mismatch'; END IF;
    SELECT COUNT(*) INTO n FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE()
      AND REFERENCED_TABLE_NAME='users';
    IF n <> 7 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Expected seven user foreign keys'; END IF;
    SELECT COUNT(*) INTO n FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE()
      AND REFERENCED_TABLE_NAME='users' AND (TABLE_NAME NOT IN
      ('orders','addresses','carts','reviews','chat_messages','chatbot_conversations','user_behavior_logs')
      OR COLUMN_NAME<>'user_id' OR REFERENCED_COLUMN_NAME<>'id');
    IF n <> 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Unexpected user foreign-key definition'; END IF;
    SELECT COUNT(*) INTO n FROM users WHERE password IS NOT NULL;
    IF n <> 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Legacy password data requires manual review'; END IF;
    SELECT COUNT(*) INTO n FROM users WHERE email IS NULL OR TRIM(email)=''
      OR CHAR_LENGTH(email)>255 OR full_name IS NULL OR TRIM(full_name)=''
      OR CHAR_LENGTH(full_name)>255 OR role NOT IN ('ADMIN','USER');
    IF n <> 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid required legacy identity data'; END IF;
    SELECT COUNT(*) INTO n FROM (
      SELECT LOWER(TRIM(email)) FROM users WHERE email IS NOT NULL AND TRIM(email)<>''
      GROUP BY LOWER(TRIM(email)) HAVING COUNT(*)>1
    ) d;
    IF n <> 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Normalized email collision; no automatic merge'; END IF;
    SELECT COUNT(*) INTO n FROM (
      SELECT firebase_uid FROM users WHERE firebase_uid IS NOT NULL AND TRIM(firebase_uid)<>''
      GROUP BY firebase_uid HAVING COUNT(*)>1
    ) d;
    IF n <> 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Firebase UID collision; no automatic merge'; END IF;
    SELECT COUNT(*) INTO n FROM otp_tokens;
    IF n <> 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Legacy OTP data: archive plan needs separate approval'; END IF;
    SELECT COUNT(*) INTO n FROM information_schema.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME='otp_tokens';
    IF n <> 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Unexpected OTP foreign key'; END IF;
    SELECT COUNT(*) INTO n FROM information_schema.TRIGGERS
      WHERE TRIGGER_SCHEMA=DATABASE() AND EVENT_OBJECT_TABLE IN ('users','otp_tokens');
    IF n <> 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Unexpected trigger; review required'; END IF;
    SELECT COUNT(*) INTO n FROM users WHERE auth_provider<>'GOOGLE'
      OR firebase_uid IS NULL OR TRIM(firebase_uid)='' OR CHAR_LENGTH(firebase_uid)>128;
    IF n <> 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Non-Google or invalid UID requires reviewed transition plan'; END IF;
    SELECT COUNT(*) INTO n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME IN ('users','otp_tokens') AND ENGINE='InnoDB';
    IF n <> 2 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Expected InnoDB tables'; END IF;

    CREATE TEMPORARY TABLE auth_mvp_before_users AS
      SELECT id, role, firebase_uid, email, created_at, auth_provider FROM users;
    CREATE TEMPORARY TABLE auth_mvp_before_refs AS
SELECT 'orders' AS table_name, id AS row_id, user_id FROM orders
UNION ALL
SELECT 'addresses' AS table_name, id AS row_id, user_id FROM addresses
UNION ALL
SELECT 'carts' AS table_name, id AS row_id, user_id FROM carts
UNION ALL
SELECT 'reviews' AS table_name, id AS row_id, user_id FROM reviews
UNION ALL
SELECT 'chat_messages' AS table_name, id AS row_id, user_id FROM chat_messages
UNION ALL
SELECT 'chatbot_conversations' AS table_name, id AS row_id, user_id FROM chatbot_conversations
UNION ALL
SELECT 'user_behavior_logs' AS table_name, id AS row_id, user_id FROM user_behavior_logs;
    CREATE TEMPORARY TABLE auth_mvp_before_fk AS
      SELECT TABLE_NAME,CONSTRAINT_NAME,UPDATE_RULE,DELETE_RULE
      FROM information_schema.REFERENTIAL_CONSTRAINTS
      WHERE CONSTRAINT_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME='users';
    SELECT AUTO_INCREMENT INTO @auth_mvp_before_auto_increment FROM information_schema.TABLES
      WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users';

    ALTER TABLE users RENAME COLUMN password TO password_hash;
    ALTER TABLE users
      MODIFY auth_provider ENUM('PHONE','GOOGLE','LOCAL') NOT NULL,
      ADD status ENUM('PENDING_VERIFICATION','ACTIVE','DISABLED') NOT NULL DEFAULT 'PENDING_VERIFICATION',
      ADD email_verified_at DATETIME(6) NULL,
      ADD token_version BIGINT NOT NULL DEFAULT 0,
      ADD updated_at DATETIME(6) NULL;
    START TRANSACTION;
    UPDATE users SET email=NULLIF(LOWER(TRIM(email)),''), updated_at=UTC_TIMESTAMP(6);
    COMMIT;
    ALTER TABLE users MODIFY updated_at DATETIME(6) NOT NULL;

    ALTER TABLE otp_tokens
      DROP COLUMN code, DROP COLUMN used,
      CHANGE COLUMN expired_at expires_at DATETIME(6) NOT NULL,
      ADD purpose ENUM('VERIFY_EMAIL','RESET_PASSWORD') NOT NULL,
      ADD code_hash VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      ADD attempt_count INT NOT NULL DEFAULT 0,
      ADD created_at DATETIME(6) NOT NULL,
      ADD consumed_at DATETIME(6) NULL,
      DROP INDEX idx_otp_tokens_email,
      ADD INDEX idx_otp_email_purpose_created(email,purpose,created_at,id);
END$$
DELIMITER ;
CALL migrate_auth_mvp_001();
DROP PROCEDURE migrate_auth_mvp_001;
-- Keep this connection open and SOURCE 001_auth_mvp_verify.sql next.
