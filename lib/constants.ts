// Name of the httpOnly cookie that carries the API's short-lived access
// token (a JWT). Shared by middleware.ts (Edge runtime — must NOT import
// next/headers), the auth route handlers that set/clear it, and
// lib/session.ts / lib/api.ts that read it in Server Components/Actions.
// Kept in its own file, free of any next/headers or fetch dependency, so
// it's safe to import from all three.
export const SESSION_COOKIE_NAME =
  process.env.SESSION_COOKIE_NAME ?? "session_token";

// Name of the httpOnly cookie that carries the API's long-lived opaque
// refresh token (two-token model, risk R17) — exchanged at POST
// /auth/refresh for a new access+refresh pair, rotating every use. Added
// alongside SESSION_COOKIE_NAME above when the API's access token lifetime
// dropped from 1 day to 15 minutes (apis/src/config/env.ts's
// ACCESS_TOKEN_EXPIRES_IN) — without this second, longer-lived credential,
// every user would be forcibly logged out every 15 minutes.
export const REFRESH_COOKIE_NAME =
  process.env.REFRESH_COOKIE_NAME ?? "refresh_token";

// Mirrors the API's ACCESS_TOKEN_EXPIRES_IN default ("15m", see
// apis/src/config/env.ts) — used as the access-token cookie's own maxAge so
// it doesn't outlive the JWT's real `exp` claim (which is what the API
// actually enforces; this is just cookie garbage collection).
export const ACCESS_TOKEN_MAX_AGE_SECONDS = 15 * 60;

// Mirrors the API's REFRESH_TOKEN_EXPIRES_IN_DAYS default (30, see
// apis/src/config/env.ts) — same "cookie shouldn't outlive the credential"
// reasoning as ACCESS_TOKEN_MAX_AGE_SECONDS above.
export const REFRESH_TOKEN_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

// Protected routes are gated in middleware.ts by cookie *presence* only —
// that's a fast, Edge-safe UX redirect, not the security boundary. The
// actual authorization check is the API verifying the JWT on every request
// (see apis/sahayi-api's `authenticate` middleware); a forged or expired
// cookie value still gets rejected there.
export const PROTECTED_PATH_PREFIXES = ["/dashboard"];

export const PERMISSION_ACTIONS = [
  "view",
  "create",
  "edit",
  "delete",
  "export",
  "import",
  "approve",
  "reject",
  "assign",
  "manage",
  "restore",
  "adjust",
] as const;
