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
}

export default nextConfig
