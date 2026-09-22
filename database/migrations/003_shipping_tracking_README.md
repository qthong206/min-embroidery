# Migration 003: GHTK shipment and tracking

Adds nullable, additive shipment fields to `orders` for the current one-shipment-per-order scope.
No tracking data is fabricated for existing orders. Order totals, items, fulfillment and payment data are unchanged.

## Runtime configuration

The existing `GHTK_API_TOKEN`, `GHTK_PICK_PROVINCE`, `GHTK_PICK_DISTRICT` and `GHTK_PICK_WARD`
are reused. Shipment creation additionally requires `GHTK_PICK_NAME`, `GHTK_PICK_ADDRESS` and
`GHTK_PICK_TEL`; `GHTK_CLIENT_SOURCE` is optional. Credentials are never stored in the database.

## Execution

1. Stop application writers and take a full backup.
2. Run `003_shipping_tracking_preflight.sql`; the existing-column count must be zero.
3. In the same explicitly selected MySQL session:
   ```sql
   SET @shipping_003_target_database = DATABASE();
   SET @shipping_003_confirmation = 'MIGRATE_SHIPPING_TRACKING_003';
   SOURCE database/migrations/003_shipping_tracking.sql;
   SOURCE database/migrations/003_shipping_tracking_verify.sql;
   ```
4. Never use `mysql --force`.
5. Boot with Hibernate `ddl-auto=validate` before enabling shipment actions.

Provider contract references:
- https://api.ghtk.vn/docs/submit-order/submit-order-express/
- https://api.ghtk.vn/docs/submit-order/tracking-status/
- https://api.ghtk.vn/docs/submit-order/webhook/
