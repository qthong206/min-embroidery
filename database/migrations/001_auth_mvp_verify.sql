-- Same connection as migration: temporary before-snapshots are mandatory.
-- Stop immediately on any SIGNAL. Do not use --force.
DELIMITER $$
CREATE PROCEDURE verify_auth_mvp_001()
BEGIN
    DECLARE n BIGINT DEFAULT 0;
    SELECT COUNT(*) INTO n FROM auth_mvp_before_users b LEFT JOIN users u ON u.id=b.id
      WHERE u.id IS NULL OR NOT (CAST(u.role AS BINARY) <=> CAST(b.role AS BINARY))
      OR NOT (CAST(u.firebase_uid AS BINARY) <=> CAST(b.firebase_uid AS BINARY))
      OR NOT (u.created_at <=> b.created_at) OR NOT (u.auth_provider <=> b.auth_provider)
      OR NOT (CAST(u.email AS BINARY) <=> CAST(NULLIF(LOWER(TRIM(b.email)),'') AS BINARY));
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
      AND TABLE_NAME='users';
    IF n <> 14 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Unexpected canonical users column count'; END IF;
    SELECT COUNT(*) INTO n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME='users' AND
      ((COLUMN_NAME='password_hash' AND COLUMN_TYPE='varchar(255)' AND IS_NULLABLE='YES') OR
       (COLUMN_NAME='status' AND COLUMN_TYPE="enum('PENDING_VERIFICATION','ACTIVE','DISABLED')" AND IS_NULLABLE='NO' AND COLUMN_DEFAULT='PENDING_VERIFICATION') OR
       (COLUMN_NAME='email_verified_at' AND COLUMN_TYPE='datetime(6)' AND IS_NULLABLE='YES') OR
       (COLUMN_NAME='token_version' AND COLUMN_TYPE='bigint' AND IS_NULLABLE='NO' AND COLUMN_DEFAULT='0') OR
       (COLUMN_NAME='updated_at' AND COLUMN_TYPE='datetime(6)' AND IS_NULLABLE='NO') OR
       (COLUMN_NAME='auth_provider' AND COLUMN_TYPE="enum('PHONE','GOOGLE','LOCAL')" AND IS_NULLABLE='NO'));
    IF n <> 6 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Canonical users type/null/default mismatch'; END IF;
    SELECT COUNT(*) INTO n FROM (
      SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE()
        AND TABLE_NAME='users' AND NON_UNIQUE=0 AND INDEX_NAME<>'PRIMARY'
      GROUP BY INDEX_NAME HAVING COUNT(*)=1 AND MAX(COLUMN_NAME) IN ('email','firebase_uid')
    ) unique_identity_indexes;
    IF n <> 2 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Canonical user identity unique indexes mismatch'; END IF;
    SELECT COUNT(*) INTO n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME='otp_tokens' AND COLUMN_NAME IN
      ('id','email','purpose','code_hash','attempt_count','created_at','expires_at','consumed_at');
    IF n <> 8 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='New OTP schema incomplete'; END IF;
    SELECT COUNT(*) INTO n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME='otp_tokens';
    IF n <> 8 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Unexpected canonical OTP column count'; END IF;
    SELECT COUNT(*) INTO n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME='otp_tokens' AND
      ((COLUMN_NAME='purpose' AND COLUMN_TYPE="enum('VERIFY_EMAIL','RESET_PASSWORD')" AND IS_NULLABLE='NO') OR
       (COLUMN_NAME='code_hash' AND COLUMN_TYPE='varchar(64)' AND IS_NULLABLE='NO' AND CHARACTER_SET_NAME='ascii' AND COLLATION_NAME='ascii_bin') OR
       (COLUMN_NAME='attempt_count' AND COLUMN_TYPE='int' AND IS_NULLABLE='NO' AND COLUMN_DEFAULT='0') OR
       (COLUMN_NAME='created_at' AND COLUMN_TYPE='datetime(6)' AND IS_NULLABLE='NO') OR
       (COLUMN_NAME='expires_at' AND COLUMN_TYPE='datetime(6)' AND IS_NULLABLE='NO') OR
       (COLUMN_NAME='consumed_at' AND COLUMN_TYPE='datetime(6)' AND IS_NULLABLE='YES'));
    IF n <> 6 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Canonical OTP type/null/default mismatch'; END IF;
    SELECT COUNT(*) INTO n FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME='otp_tokens' AND INDEX_NAME='idx_otp_email_purpose_created'
      AND ((SEQ_IN_INDEX=1 AND COLUMN_NAME='email') OR (SEQ_IN_INDEX=2 AND COLUMN_NAME='purpose')
        OR (SEQ_IN_INDEX=3 AND COLUMN_NAME='created_at') OR (SEQ_IN_INDEX=4 AND COLUMN_NAME='id'));
    IF n <> 4 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Canonical OTP index mismatch'; END IF;
    SELECT COUNT(*) INTO n FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME='otp_tokens' AND INDEX_NAME='idx_otp_tokens_email';
    IF n <> 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Legacy OTP index still present'; END IF;
    SELECT COUNT(*) INTO n FROM otp_tokens;
    IF n <> 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Unexpected OTP rows'; END IF;
    SELECT 'PASS: IDs, roles, UIDs, creation dates, all seven user references and FK rules preserved' AS verification;
END$$
DELIMITER ;
CALL verify_auth_mvp_001();
DROP PROCEDURE verify_auth_mvp_001;
