-- Same connection as migration: temporary before-snapshots are mandatory.
-- Stop immediately on any SIGNAL. Do not use --force.
DELIMITER $$
CREATE PROCEDURE verify_auth_mvp_001()
BEGIN
    DECLARE n BIGINT DEFAULT 0;
    SELECT COUNT(*) INTO n FROM auth_mvp_before_users b LEFT JOIN users u ON u.id=b.id
      WHERE u.id IS NULL OR NOT (BINARY u.role <=> BINARY b.role)
      OR NOT (BINARY u.firebase_uid <=> BINARY b.firebase_uid)
      OR NOT (u.created_at <=> b.created_at) OR NOT (u.auth_provider <=> b.auth_provider)
      OR NOT (BINARY u.email <=> BINARY NULLIF(LOWER(TRIM(b.email)),''));
    IF n <> 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='User identity/role/UID/history mismatch'; END IF;
    SELECT COUNT(*) INTO n FROM users u LEFT JOIN auth_mvp_before_users b ON b.id=u.id WHERE b.id IS NULL;
    IF n <> 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Unexpected new user'; END IF;
    SELECT COUNT(*) INTO n FROM users WHERE password_hash IS NOT NULL OR token_version<>0
      OR status<>'PENDING_VERIFICATION' OR email_verified_at IS NOT NULL OR updated_at IS NULL;
    IF n <> 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid auth backfill'; END IF;
    CREATE TEMPORARY TABLE auth_mvp_after_refs AS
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
    SELECT COUNT(*) INTO n FROM auth_mvp_before_refs b LEFT JOIN auth_mvp_after_refs a
      ON a.table_name=b.table_name AND a.row_id=b.row_id
      WHERE a.row_id IS NULL OR NOT(a.user_id <=> b.user_id);
    IF n <> 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Existing user foreign-key reference changed'; END IF;
    SELECT COUNT(*) INTO n FROM auth_mvp_after_refs a LEFT JOIN auth_mvp_before_refs b
      ON a.table_name=b.table_name AND a.row_id=b.row_id WHERE b.row_id IS NULL;
    IF n <> 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Unexpected referencing row'; END IF;
    SELECT COUNT(*) INTO n FROM auth_mvp_after_refs a LEFT JOIN users u ON u.id=a.user_id
      WHERE a.user_id IS NOT NULL AND u.id IS NULL;
    IF n <> 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Orphan user FK'; END IF;
    SELECT COUNT(*) INTO n FROM auth_mvp_before_fk b LEFT JOIN information_schema.REFERENTIAL_CONSTRAINTS a
      ON a.CONSTRAINT_SCHEMA=DATABASE() AND a.TABLE_NAME=b.TABLE_NAME AND a.CONSTRAINT_NAME=b.CONSTRAINT_NAME
      WHERE a.CONSTRAINT_NAME IS NULL OR a.UPDATE_RULE<>b.UPDATE_RULE OR a.DELETE_RULE<>b.DELETE_RULE;
    IF n <> 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='FK definition changed'; END IF;
    SELECT COUNT(*) INTO n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users'
      AND AUTO_INCREMENT >= @auth_mvp_before_auto_increment;
    IF n <> 1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='AUTO_INCREMENT changed unexpectedly'; END IF;
    SELECT COUNT(*) INTO n FROM information_schema.REFERENTIAL_CONSTRAINTS
      WHERE CONSTRAINT_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME='users';
    IF n <> (SELECT COUNT(*) FROM auth_mvp_before_fk) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Foreign-key count changed'; END IF;
    SELECT COUNT(*) INTO n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME='users' AND COLUMN_NAME IN
      ('password_hash','status','email_verified_at','token_version','updated_at');
    IF n <> 5 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='New user schema incomplete'; END IF;
    SELECT COUNT(*) INTO n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME='otp_tokens' AND COLUMN_NAME IN
      ('id','email','purpose','code_hash','attempt_count','created_at','expires_at','consumed_at');
    IF n <> 8 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='New OTP schema incomplete'; END IF;
    SELECT COUNT(*) INTO n FROM otp_tokens;
    IF n <> 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Unexpected OTP rows'; END IF;
    SELECT 'PASS: IDs, roles, UIDs, creation dates, all seven user references and FK rules preserved' AS verification;
END$$
DELIMITER ;
CALL verify_auth_mvp_001();
DROP PROCEDURE verify_auth_mvp_001;
