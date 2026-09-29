# Migration 006 — Hybrid AI recommendation embeddings

This migration extends the existing `product_embeddings` table and stores vectors as
plain JSON text (`LONGTEXT`) so Hibernate does not double-encode JSON scalar strings. It does not create a
vector database or change products, categories, orders, order items, or behavior logs.
Legacy embedding rows are preserved with null metadata and are therefore safely treated
as stale until the explicit backfill regenerates them.

Recommended order:

1. Run `006_hybrid_ai_recommendation_preflight.sql`; `already_added_columns` must be `0`.
2. Back up `min_embroidery_dev` outside the repository.
3. Run `006_hybrid_ai_recommendation.sql` once.
4. Run `006_hybrid_ai_recommendation_verify.sql`; `required_columns` must be `7`,
   `validity_index_columns` must be `3`, and `invalid_generated_vectors` must be `0`.
5. Boot the backend with Hibernate `ddl-auto=validate`.
6. Configure the selected provider credential (`GEMINI_API_KEY` for the default Gemini provider,
   or `OPENAI_API_KEY` when `RECOMMENDATION_EMBEDDING_PROVIDER=openai`) and run the explicit backfill.
   It is off by default.

Example backfill activation (all model/provider values remain configurable):

```bash
RECOMMENDATION_EMBEDDING_BACKFILL=true ./mvnw spring-boot:run
```
