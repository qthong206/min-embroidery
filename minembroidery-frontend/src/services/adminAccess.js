export function isUserAdmin(user) {
  return Boolean(user && user.role === "ADMIN");
}
