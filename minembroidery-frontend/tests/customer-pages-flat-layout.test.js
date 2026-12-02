import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("cart follows its content height and keeps the summary scoped on desktop", async () => {
  const cart = await source("src/pages/Cart.jsx");
  assert.doesNotMatch(cart, /min-h-\[60vh\]|lg:overflow-y-auto|h-full\s+shadow-/);
  assert.doesNotMatch(cart, /OUTER VAULT SHELL|INNER ALCOVE/);
  assert.match(cart, /lg:grid-cols-\[minmax\(0,1fr\)_20rem\]/);
  assert.match(cart, /lg:sticky lg:top-28/);
});

test("checkout and order success use flat content-sized panels", async () => {
  const checkout = await source("src/pages/Checkout.jsx");
  assert.doesNotMatch(checkout, /min-h-\[50vh\]|shadow-\[12px_16px_45px|shadow-\[inset_25px/);
  assert.match(checkout, /lg:grid-cols-\[minmax\(0,1fr\)_24rem\]/);
  assert.match(checkout, /bg-\[#F3EFEB\]\/80 p-6 shadow-\[0_8px_24px/);
});

test("account and auth pages no longer force tall arched shells", async () => {
  const [shell, profile, addresses, orders, auth, ...authPages] = await Promise.all([
    source("src/components/AccountCenterShell.jsx"),
    source("src/pages/Profile.jsx"),
    source("src/pages/Addresses.jsx"),
    source("src/pages/MyOrders.jsx"),
    source("src/components/AuthCard.jsx"),
    source("src/pages/Login.jsx"),
    source("src/pages/Register.jsx"),
    source("src/pages/ForgotPassword.jsx"),
    source("src/pages/ResetPassword.jsx"),
    source("src/pages/VerifyEmail.jsx"),
  ]);
  assert.doesNotMatch(shell, /min-h-\[36rem\]|min-h-\[46rem\]/);
  for (const page of [profile, addresses, orders, auth]) {
    assert.doesNotMatch(page, /shadow-\[inset_25px|rounded-t-\[8rem\]/);
  }
  for (const page of authPages) {
    assert.match(page, /flex flex-1 items-center justify-center/);
    assert.doesNotMatch(page, /min-h-screen/);
  }
});

test("footer exposes only existing storefront destinations", async () => {
  const footer = await source("src/components/Footer.jsx");
  for (const route of ["/products", "/cart", "/orders", "/addresses", "/profile", "/login", "/register"]) {
    assert.match(footer, new RegExp(route.replace("/", "\\/")));
  }
  assert.match(footer, /sm:grid-cols-2/);
  assert.match(footer, /lg:grid-cols-\[1\.35fr_0\.8fr_1fr\]/);
  assert.doesNotMatch(footer.toLowerCase(), /privacy|bảo hành|đổi trả|facebook|instagram|hotline/);
});

test("signature dimensional treatment remains on editorial and product surfaces", async () => {
  const [home, card, detail] = await Promise.all([
    source("src/pages/Home.jsx"),
    source("src/components/ProductCard.jsx"),
    source("src/pages/ProductDetail.jsx"),
  ]);
  assert.match(home, /arch-stage/);
  assert.match(card, /rounded-t-\[/);
  assert.match(detail, /rounded-t-\[/);
});
