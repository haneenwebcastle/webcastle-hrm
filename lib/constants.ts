// Name of the httpOnly cookie that carries the API's JWT. Shared by
// middleware.ts (Edge runtime — must NOT import next/headers), the auth
// route handlers that set/clear it, and lib/session.ts that reads it in
// Server Components. Kept in its own file, free of any next/headers or
// fetch dependency, so it's safe to import from all three.
export const SESSION_COOKIE_NAME =
  process.env.SESSION_COOKIE_NAME ?? "session_token";

// Protected routes are gated in middleware.ts by cookie *presence* only —
// that's a fast, Edge-safe UX redirect, not the security boundary. The
// actual authorization check is the API verifying the JWT on every request
// (see apis/sahayi-api's `authenticate` middleware); a forged or expired
// cookie value still gets rejected there.
export const PROTECTED_PATH_PREFIXES = ["/dashboard"];
