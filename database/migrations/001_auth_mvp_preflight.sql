-- READ ONLY inventory. Run again immediately before migration while application writes are stopped.
SELECT VERSION() AS mysql_version, DATABASE() AS selected_database;
SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT
FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
AND TABLE_NAME IN ('users','otp_tokens') ORDER BY TABLE_NAME, ORDINAL_POSITION;
SELECT role, auth_provider, COUNT(*) AS users_count,
 SUM(email IS NULL OR TRIM(email)='') AS missing_email,
 SUM(firebase_uid IS NULL OR TRIM(firebase_uid)='') AS missing_uid
FROM users GROUP BY role, auth_provider;
SELECT COUNT(*) AS nonnull_legacy_passwords FROM users WHERE password IS NOT NULL;
SELECT COUNT(*) AS normalized_duplicate_groups FROM (
 SELECT LOWER(TRIM(email)) FROM users WHERE email IS NOT NULL AND TRIM(email)<>''
 GROUP BY LOWER(TRIM(email)) HAVING COUNT(*)>1
) d;
SELECT COUNT(*) AS legacy_otp_rows FROM otp_tokens;
SELECT TABLE_NAME,COLUMN_NAME,CONSTRAINT_NAME,REFERENCED_TABLE_NAME,REFERENCED_COLUMN_NAME
FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE()
AND REFERENCED_TABLE_NAME IN ('users','otp_tokens');
SELECT TABLE_NAME,CONSTRAINT_NAME,UPDATE_RULE,DELETE_RULE
FROM information_schema.REFERENTIAL_CONSTRAINTS
WHERE CONSTRAINT_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME='users';
-- No email, UID, password or OTP values are printed.
