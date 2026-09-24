# Drive catalogue import (dev only)

Source: the user-provided Google Drive folder `1c-vCVSDJ_wBFxSCVKMp-zk_2fVVk-Uy8`.

- 156 photos inspected; their Drive IDs and original filenames are in `drive-source-images.tsv`.
- 102 photos assigned to 49 distinct draft products in `drive-products.tsv`. `image_numbers` lists every photo assigned to each product; the first is the main image.
- Local copies are under `public/catalog/drive-2026-09/`. Product URLs point to these files, not to Drive.
- Four missing categories were added to `min_embroidery_dev`: Đồng hồ, Thiệp, Bookmark nỉ, Phụ kiện quà tặng. Tranh thêu and Khung ảnh already existed.
- Prices in `drive-products.tsv` are provisional shop-review suggestions, not verified selling prices. The 49 imported products in `min_embroidery_dev` were subsequently activated with randomly assigned stock from 3 to 20 at the user's request. These numbers are test/demo inventory, not a physical stock count. No size, weight, or material claim was added. Confirm actual stock, price, shipping weight and any size before real-world sales.
- No image of a personalized photo frame was published as a Khung ảnh product. The category exists but has no new product from this batch.
- 54 photos were not assigned: 001–003, 007, 008, 010, 024–028, 033–036, 039–044, 047, 048, 050–052, 054–057, 061–063, 069–075, 077–080, 082, 089–092, 124–126, 148, 155. These are mixed-product group shots, ambiguous near-duplicate/variant shots, promotional overlays, or personalized names, dates and customer likenesses. They need human confirmation before publication. Existing products were not deleted.
- `import-drive-products.mjs` emits idempotent SQL to import the reviewed drafts initially inactive with stock 0. It does not connect to a database or contain credentials. Rerunning it does not reset existing products' active/stock values. Run only against the intended dev database after backing it up.

This import does not change application code, schema, APIs or business rules. It has not been committed or pushed.
