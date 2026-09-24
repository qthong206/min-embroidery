import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

// Emits an idempotent MySQL import for the reviewed Drive catalogue.
// The catalogue is intentionally inactive: stock and final selling prices need shop review.
const root = dirname(fileURLToPath(import.meta.url));
const rows = readFileSync(join(root, 'drive-products.tsv'), 'utf8').trim().split(/\r?\n/).slice(1);
const frontendRoot = join(root, '..');
const imageRoot = '/catalog/drive-2026-09';
const seenKeys = new Set();
const seenNames = new Set();
const quote = (value) => `'${String(value).replaceAll('\\', '\\\\').replaceAll("'", "''")}'`;

const products = rows.map((line) => {
  const [key, category, priceText, name, description, imageNumbers] = line.split('|');
  const price = Number(priceText);
  const images = imageNumbers.split(',').map((n) => `${imageRoot}/drive-${n.padStart(3, '0')}.jpg`);
  if (!key || !category || !name || !description || !Number.isInteger(price) || price <= 0 || images.length === 0) {
    throw new Error(`Invalid product row: ${key || line}`);
  }
  if (seenKeys.has(key) || seenNames.has(name)) throw new Error(`Duplicate product: ${key}`);
  seenKeys.add(key);
  seenNames.add(name);
  for (const image of images) {
    if (!existsSync(join(frontendRoot, 'public', image.slice(1)))) {
      throw new Error(`Missing imported image: ${image}`);
    }
  }
  return { key, category, price, name, description, images };
});

const statements = ['START TRANSACTION;'];
for (const product of products) {
  const { category, price, name, description, images } = product;
  const note = 'Nhập từ Drive; giá đề xuất cần duyệt; tồn kho chưa xác nhận.';
  statements.push(`INSERT INTO products (name, description, main_image, price, size, category_id, stock, is_active, admin_note, discount_percent, enable_discount, is_new)
SELECT ${quote(name)}, ${quote(description)}, ${quote(images[0])}, ${price}, NULL, c.id, 0, b'0', ${quote(note)}, 0, b'0', b'0'
FROM categories c
WHERE c.name = ${quote(category)} AND NOT EXISTS (SELECT 1 FROM products p WHERE p.name = ${quote(name)});`);
  for (const image of images.slice(1)) {
    statements.push(`INSERT INTO product_images (product_id, image_url)
SELECT p.id, ${quote(image)} FROM products p
WHERE p.name = ${quote(name)} AND NOT EXISTS
(SELECT 1 FROM product_images pi WHERE pi.product_id = p.id AND pi.image_url = ${quote(image)});`);
  }
}
statements.push('COMMIT;');
process.stdout.write(`${statements.join('\n')}\n`);
