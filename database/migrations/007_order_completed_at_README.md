# Migration 007 — order completion time

`completed_at` is nullable because old `COMPLETED` orders have no trustworthy completion timestamp.
Do not infer it from `created_at`. The application records it when an order transitions to
`COMPLETED`; strict temporal recommendation evaluation excludes old rows with a null value.
Runtime recommendation queries are unchanged.

Apply manually to the intended database only:

1. Run `007_order_completed_at_preflight.sql` and verify `DATABASE()` and that `completed_at` is absent.
2. Back up that database outside the repository.
3. Run `007_order_completed_at.sql` once.
4. Run `007_order_completed_at_verify.sql` and confirm one nullable `DATETIME(6)` column and both index columns.
5. Start the backend with Hibernate `ddl-auto=validate`; do not use schema auto-update.

For the **separate synthetic evaluation database only**, orders explicitly designed to complete
at creation may be assigned `completed_at = created_at` using their verified synthetic batch
marker. This is a dataset assumption, not a reconstruction of real order history. Do not assign
such a timestamp to copied development orders.
