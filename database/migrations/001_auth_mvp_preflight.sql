-- READ ONLY inventory. Run again immediately before migration while application writes are stopped.
-- This file deliberately prints aggregates/metadata only: no email, UID, password/hash or OTP value.
SELECT VERSION() AS mysql_version, DATABASE() AS selected_database;
SELECT TABLE_NAME, ORDINAL_POSITION, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT, EXTRA,
       CHARACTER_SET_NAME, COLLATION_NAME
FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
AND TABLE_NAME IN ('users','otp_tokens') ORDER BY TABLE_NAME, ORDINAL_POSITION;
SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE, SEQ_IN_INDEX, COLUMN_NAME, SUB_PART, COLLATION, INDEX_TYPE
FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE()
AND TABLE_NAME IN ('users','otp_tokens') ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX;
SELECT role, auth_provider, COUNT(*) AS users_count,
 SUM(email IS NULL OR TRIM(email)='') AS missing_email,
 SUM(firebase_uid IS NULL OR TRIM(firebase_uid)='') AS missing_uid,
 SUM(password IS NOT NULL) AS nonnull_password
FROM users GROUP BY role, auth_provider;
SELECT COUNT(*) AS total_users,
 SUM(email IS NULL OR TRIM(email)='') AS missing_email,
 SUM(email IS NOT NULL AND email<>LOWER(TRIM(email))) AS email_needs_normalization,
 SUM(email IS NOT NULL AND CHAR_LENGTH(email)>255) AS overlong_email,
 SUM(firebase_uid IS NULL OR TRIM(firebase_uid)='') AS missing_uid,
 SUM(firebase_uid IS NOT NULL AND CHAR_LENGTH(firebase_uid)>128) AS overlong_uid,
 SUM(full_name IS NULL OR TRIM(full_name)='') AS missing_full_name,
 SUM(full_name IS NOT NULL AND CHAR_LENGTH(full_name)>255) AS overlong_full_name,
 SUM(password IS NOT NULL) AS nonnull_legacy_password,
 SUM(role IS NULL OR role NOT IN ('ADMIN','USER')) AS invalid_role,
 SUM(auth_provider IS NULL OR auth_provider<>'GOOGLE') AS non_google_provider
FROM users;
SELECT COUNT(*) AS normalized_duplicate_groups FROM (
 SELECT LOWER(TRIM(email)) FROM users WHERE email IS NOT NULL AND TRIM(email)<>''
 GROUP BY LOWER(TRIM(email)) HAVING COUNT(*)>1
) d;
SELECT COUNT(*) AS duplicate_nonblank_uid_groups FROM (
 SELECT firebase_uid FROM users WHERE firebase_uid IS NOT NULL AND TRIM(firebase_uid)<>''
 GROUP BY firebase_uid HAVING COUNT(*)>1
) d;
SELECT COUNT(*) AS legacy_otp_rows FROM otp_tokens;
SELECT TABLE_NAME,COLUMN_NAME,CONSTRAINT_NAME,REFERENCED_TABLE_NAME,REFERENCED_COLUMN_NAME
FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE()
AND REFERENCED_TABLE_NAME IN ('users','otp_tokens');
SELECT TABLE_NAME,CONSTRAINT_NAME,UPDATE_RULE,DELETE_RULE
FROM information_schema.REFERENTIAL_CONSTRAINTS
WHERE CONSTRAINT_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME='users';
SELECT EVENT_OBJECT_TABLE, COUNT(*) AS trigger_count
FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()
AND EVENT_OBJECT_TABLE IN ('users','otp_tokens') GROUP BY EVENT_OBJECT_TABLE;
