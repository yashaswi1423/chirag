/**
 * Client-side auth helpers.
 * Token stored in sessionStorage (tab-scoped, cleared on close).
 */
export const TOKEN_KEY = 'ayuverify_token';
export const ROLE_KEY  = 'ayuverify_role';
export const USER_KEY  = 'ayuverify_userid';

export function saveSession(token: string, role: string, userId: string) {
  sessionStorage.setItem(TOKEN_KEY,  token);
  sessionStorage.setItem(ROLE_KEY,   role);
  sessionStorage.setItem(USER_KEY,   userId);
}

export function getToken():  string | null { return sessionStorage.getItem(TOKEN_KEY); }
export function getRole():   string | null { return sessionStorage.getItem(ROLE_KEY); }
export function getUserId(): string | null { return sessionStorage.getItem(USER_KEY); }

export function clearSession() {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(ROLE_KEY);
  sessionStorage.removeItem(USER_KEY);
}

export function isAdmin(role: string | null) {
  return role === 'ADMIN' || role === 'REGULATOR';
}
