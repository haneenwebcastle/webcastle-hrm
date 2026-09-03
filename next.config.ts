import path from "node:path"
import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  // Without this, Turbopack walks up looking for a lockfile and finds
  // C:\Users\ASUS\package-lock.json first, silently treating *that* as the
  // project root instead of this admin/ folder (see the "inferred your
  // workspace root" warning this printed on every `pnpm run dev`). Wrong
  // root => wrong file-watching/module-resolution scope, which is exactly
  // the kind of thing that causes previously-working routes to start
  // 404ing after enough hot-reloads. Pinning it removes the ambiguity.
  turbopack: {
    root: path.join(__dirname),
  },

  experimental: {
    /**
     * Server Actions buffer the whole request body, and Next caps it at 1MB by
     * default. Every file upload in this app goes through a Server Action
     * (a File can't be passed as a plain serialisable argument), so that cap
     * applies to punch logs, employee rosters and enrollment mappings alike.
     *
     * 1MB is not enough: a single month of punches for ~120 employees is
     * already 1.1MB, and a year's backlog or a larger client is far more. The
     * failure is also unhelpful — a 413 raised before the request reaches the
     * API, so none of the API's own validation or error messages get a chance
     * to run and the user sees a generic server error.
     *
     * Sized just ABOVE the API's own multer limit (MAX_PUNCH_FILE_SIZE_BYTES,
     * 25MB), not equal to it. The limit here applies to the raw HTTP body,
     * which for multipart/form-data includes boundaries, part headers and the
     * other text fields — so an exactly-25MB file produces a body slightly
     * over 25MB and would be rejected here despite being within the API's
     * limit. The extra megabyte means the file-size rule is enforced in one
     * place (the API, with its specific message) rather than being silently
     * pre-empted by a framework 413 that no user could act on.
     */
    serverActions: {
      bodySizeLimit: "26mb",
    },
  },
}

export default nextConfig
