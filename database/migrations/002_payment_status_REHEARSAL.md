# Migration 002: Staging / Rehearsal Runbook

## Rehearsal Environment
- Test / Disposable MySQL 8.0 instance cloned from production snapshot.
- DO NOT rehearse against production or unbacked-up environments.

## 2026-09-22 Result

| Check | Result |
|---|---|
| Fresh canonical copy | `min_embroidery_payment_rehearsal_20260922_002` |
| MySQL | 8.0.33 |
| Preflight blockers | 0 |
| Orders / amount | 2 / 1,576,794 unchanged |
| Items / quantity / value | 2 / 2 / 1,530,000 unchanged |
| Legacy `CONFIRMED` test | 1 row became `PROCESSING + UNKNOWN` |
| Legacy fulfillment remaining | 0 |
| Payment/schema/FK verification | PASS |
| Java 21 + canonical Auth + Hibernate validate | PASS |
| Rollback-only Payment API smoke | PASS; copied row counts unchanged |

## Step 1: Pre-migration State Inspection
Execute `002_payment_status_preflight.sql` and record baseline metrics:
- Total orders count.
- Status distribution.
- Payment method distribution.

## Step 2: Dry Run Execution
```bash
mysql -u <user> -p minembroidery_test
SET @payment_002_target_database = DATABASE();
SET @payment_002_confirmation = 'MIGRATE_PAYMENT_STATUS_002';
SOURCE 002_payment_status.sql;
```

Do not use `mysql --force`. Any unexpected legacy value is a blocker and must be
resolved explicitly before running DDL; the migration never guesses its meaning.

## Step 3: Verify Results
Execute `002_payment_status_verify.sql` and confirm:
1. All `status = 'PAID'` rows have transitioned to `status = 'PENDING'` and `payment_status = 'PAID'`.
2. All `status = 'PENDING'` rows have `payment_status = 'UNCONFIRMED'`.
3. All `status IN ('PROCESSING', 'SHIPPING', 'COMPLETED', 'CANCELLED')` rows have `payment_status = 'UNKNOWN'`.
   Legacy `CONFIRMED` rows are included in the `PROCESSING + UNKNOWN` count.
4. Zero rows have `payment_status IS NULL`.
5. Schema inspection confirms `orders.payment_status` is
   `ENUM('UNKNOWN','UNCONFIRMED','PAID') NOT NULL DEFAULT 'UNCONFIRMED'`.
6. Order totals, order-item totals, and FK-orphan counts are unchanged from preflight.

## Step 4: Application Compatibility Test
Boot the updated backend against `minembroidery_test`:
- Verify Hibernate startup passes `ddl-auto=validate`.
- Verify creating a new COD order results in `PENDING` + `UNCONFIRMED`.
- Verify creating a new VIETQR order results in `PENDING` + `UNCONFIRMED` + QR code.
- Verify admin confirming payment transitions `UNCONFIRMED` -> `PAID`.
- Verify VIETQR order cannot transition to `PROCESSING` while `UNCONFIRMED`.

## Step 5: Rollback Strategy Rehearsal
Because MySQL `ALTER TABLE` triggers an implicit commit, rollback CANNOT be performed via `ROLLBACK;`.
Rollback procedure:
1. Stop backend application.
2. Restore database from pre-migration snapshot:
   ```bash
   mysql -u <user> -p minembroidery_test < backup_pre_migration_002_*.sql
   ```
3. Re-deploy previous backend build.
