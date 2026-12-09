import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("Login and Register share the brand-free flat Auth panel", async () => {
  const [login, register, card] = await Promise.all([
    source("src/pages/Login.jsx"),
    source("src/pages/Register.jsx"),
    source("src/components/AuthCard.jsx"),
  ]);
  assert.match(login, /title="Đăng nhập"[\s\S]*showBrand={false}/);
  assert.match(register, /title="Đăng ký tài khoản" showBrand={false}/);
  assert.match(card, /border border-\[#D5C9B9\]\/75/);
  assert.doesNotMatch(card, /rounded-t-\[8rem\]|shadow-\[inset_25px/);
  assert.match(card, /showBrand \? "pt-9" : "pt-8 sm:pt-10"/);
});

test("Admin layout owns the shared content inset and outline navigation", async () => {
  const [layout, nav, dashboard] = await Promise.all([
    source("src/pages/admin/AdminLayout.jsx"),
    source("src/services/adminNavConfig.js"),
    source("src/pages/admin/AdminDashboard.jsx"),
  ]);
  assert.match(layout, /admin-content[\s\S]*p-4 sm:p-6 lg:p-8/);
  assert.match(layout, /NAV_ICONS/);
  for (const emoji of ["📦", "🧵", "🏷️", "📐", "👥", "💰", "📊", "✨", "🤖"]) {
    assert.equal(nav.includes(emoji), false);
  }
  assert.match(dashboard, /Doanh thu từ các đơn đã hoàn tất/);
});

test("Account Center exposes only real project destinations", async () => {
  const shell = await source("src/components/AccountCenterShell.jsx");
  for (const path of ["/profile", "/addresses", "/orders"]) assert.match(shell, new RegExp(path));
  for (const nonexistent of ["membership", "voucher", "warranty", "wishlist", "wallet"]) {
    assert.doesNotMatch(shell.toLowerCase(), new RegExp(nonexistent));
  }
  assert.match(shell, /user\?\.fullName/);
  assert.match(shell, /user\?\.email/);
  assert.match(shell, /lg:grid-cols-\[15\.5rem_minmax\(0,1fr\)\]/);
  assert.match(shell, /lg:flex lg:flex-col/);
  assert.match(shell, /account-panel-slot/);
  assert.doesNotMatch(shell, /animate-fadeIn/);
});

test("Logout uses the custom confirmation modal before the existing flow", async () => {
  const [header, modal] = await Promise.all([
    source("src/components/Header.jsx"),
    source("src/components/LogoutConfirmModal.jsx"),
  ]);
  assert.match(header, /setLogoutConfirmOpen\(true\)/);
  assert.match(header, /<LogoutConfirmModal/);
  assert.doesNotMatch(header, /window\.confirm/);
  assert.match(modal, /Đăng xuất khỏi tài khoản\?/);
  assert.match(modal, /Bạn có chắc chắn muốn đăng xuất khỏi tài khoản hiện tại\?/);
  assert.match(modal, /pending \? "Đang đăng xuất\.\.\." : "Đăng xuất"/);
});

test("Successful cart mutations publish one resettable Header notification", async () => {
  const [cart, header] = await Promise.all([
    source("src/contexts/CartContext.jsx"),
    source("src/components/Header.jsx"),
  ]);
  assert.match(cart, /await session\.addToCart\(\.\.\.args\);[\s\S]*setCartNoticeVersion/);
  const miniCart = await source("src/components/MiniCart.jsx");
  assert.match(miniCart, /useRef\(4000\)/);
  assert.match(miniCart, /setTimeout\(onClose, remaining\.current\)/);
  assert.match(cart, /dismissCartNotice/);
  assert.match(header, /cartNoticeVersion, cartNoticeVisible/);
  assert.match(header, /<MiniCart key=\{cartNoticeVersion\}/);
  assert.match(miniCart, /Đã thêm vào giỏ hàng/);
});
