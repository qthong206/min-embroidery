export function safeReturnTo(value) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || Array.from(value).some(char => char.charCodeAt(0) <= 32 || char === "\\")) return "/";
  const path = value.split(/[?#]/)[0];
  return ["/", "/products", "/cart", "/checkout", "/orders", "/profile", "/addresses"].includes(path) || /^\/product\/[^/]+$/.test(path) ? value : "/";
}
