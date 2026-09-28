# Migration 005 — Category-based size options

Run `005_category_size_options_preflight.sql` first. The migration keeps the legacy
`products.size`, `size_options.product_type`, and `categories.parent_id` columns so
existing data is not discarded.

The mapping uses product references first, then a unique `product_type` match. It
deliberately fails at the `NOT NULL` step if any size cannot be mapped safely.

Recommended order:

1. Restore a fresh copy of `min_embroidery_dev` into a rehearsal database.
2. Run preflight, migration, then verify against the rehearsal database.
3. Confirm `unresolved_size_options = 0` and the mismatch query is empty.
4. Back up `min_embroidery_dev` immediately before applying the migration.
5. Run migration and verify against `min_embroidery_dev`.

Free-text product sizes without an exact existing `SizeOption` are reported only;
the migration never invents a size or rewrites those products.
