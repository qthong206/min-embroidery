# Migration 002: Payment Status Decoupling

## Scope and Objectives
Decouples payment financial state (`orders.payment_status`) from physical fulfillment state (`orders.status`).

- **Order.Status (Fulfillment)**: `PENDING`, `PROCESSING`, `SHIPPING`, `COMPLETED`, `CANCELLED` (legacy `PAID` removed).
- **Order.PaymentStatus (Financial)**: `UNKNOWN`, `UNCONFIRMED`, `PAID`.
- Legacy `CONFIRMED` means fulfillment/order confirmation and migrates to
  `PROCESSING + UNKNOWN`; it is not treated as evidence of payment.

## Important Database Constraints
- No automatic runner (Flyway / Liquibase) is installed.
- Hibernate runs with `spring.jpa.hibernate.ddl-auto=validate`.
- The backend CANNOT boot against a database where `orders.payment_status` is missing.
- In MySQL 8.0, `ALTER TABLE` statements trigger an implicit commit and **cannot be rolled back** in a transaction.
- Full backup and preflight verification are mandatory before executing any DDL.
- The migration requires two session guards and refuses a target mismatch, an existing
  `payment_status` column, or any legacy status/payment method outside the documented contract.
- `orders.payment_status` is a MySQL `ENUM('UNKNOWN','UNCONFIRMED','PAID')`, matching
  Hibernate's `@Enumerated(EnumType.STRING)` validation.

## Production Execution Sequence

1. **Take Backup**:
   ```bash
   mysqldump -u <user> -p --single-transaction --quick minembroidery > backup_pre_migration_002_$(date +%Y%m%d_%H%M%S).sql
   ```
2. **Enable Maintenance Window**:
   Stop application traffic and background writers to ensure zero write operations occur during schema migration.
3. **Execute Preflight Script**:
   ```bash
   mysql -u <user> -p minembroidery < 002_payment_status_preflight.sql
   ```
   **Review output carefully**:
   - `null_or_blank_status` must be 0.
   - `unexpected_status_count` must be 0.
   - `unexpected_payment_method_count` must be 0.
   - `payment_status_column_exists` must be 0.
   - If any unexpected value appears: **STOP immediately** and review manually.
4. **Execute Main Migration in the explicitly selected database session**:
   ```bash
   mysql -u <user> -p minembroidery
   SET @payment_002_target_database = DATABASE();
   SET @payment_002_confirmation = 'MIGRATE_PAYMENT_STATUS_002';
   SOURCE 002_payment_status.sql;
   ```
5. **Execute Verify Script**:
   ```bash
   mysql -u <user> -p minembroidery < 002_payment_status_verify.sql
   ```
   Ensure:
   - `count_null_payment_status` = 0
   - `count_legacy_paid_fulfillment_status` = 0
   - `count_unexpected_payment_status` = 0
   - `count_unexpected_order_status` = 0
   - `COLUMN_TYPE` = `enum('UNKNOWN','UNCONFIRMED','PAID')`
   - `IS_NULLABLE` = 'NO' and `COLUMN_DEFAULT` = 'UNCONFIRMED'
   - order count/amount, order-item count/quantity/value, and FK-orphan counts match preflight
6. **Deploy Backend**:
   Deploy the updated backend application JAR. It will pass `ddl-auto=validate` during startup.
7. **Run Smoke Tests**:
   Verify backend health, order creation, order listing, and admin payment confirmation endpoints.
8. **Deploy Frontend**:
   Deploy frontend build with the updated order status and payment badges.
9. **Re-open Traffic**:
   Disable maintenance window and verify normal customer and admin operations.
