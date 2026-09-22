# Migration 004 — Product reviews

Adds `reviews.updated_at` and enforces one review per user/product with
`uk_reviews_user_product`. Existing review rows are preserved; `updated_at` is
backfilled from `created_at`.

Run preflight first. Duplicate `(user_id, product_id)` groups must be resolved
manually before migration; this migration never deletes or merges reviews.

```sql
SOURCE database/migrations/004_reviews_preflight.sql;
SET @reviews_004_target_database = DATABASE();
SET @reviews_004_confirmation = 'MIGRATE_REVIEWS_004';
SOURCE database/migrations/004_reviews.sql;
SOURCE database/migrations/004_reviews_verify.sql;
```
