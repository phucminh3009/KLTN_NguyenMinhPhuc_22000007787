const TOKEN_KEY = "lich_hen_so_token";
const USER_KEY = "lich_hen_so_user";

export function setAuth(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearAuth() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || "";
}

export function getStoredUser() {
  try { return JSON.parse(localStorage.getItem(USER_KEY) || "null"); } catch { return null; }
}

export function getRole() {
  return String(getStoredUser()?.role || "").toUpperCase();
}

export function isAuthed() {
  return Boolean(getToken());
}

export function logout() {
  clearAuth();
}
