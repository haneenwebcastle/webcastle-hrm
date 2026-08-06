import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
  {
    // Every table component in this app calls TanStack Table's
    // useReactTable(), which returns functions the React Compiler can't
    // prove are stable — it already safely skips memoizing these
    // components (that's what the warning itself says), so this rule adds
    // no signal here, only identical noise across every table file. This is
    // a known upstream incompatibility between TanStack Table and the React
    // Compiler, not a bug in any individual component.
    files: ["components/*-table.tsx", "components/data-table.tsx"],
    rules: {
      "react-hooks/incompatible-library": "off",
    },
  },
]);

export default eslintConfig;
