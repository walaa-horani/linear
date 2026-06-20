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
    // One-off operational DB scripts (not part of the app build; contain
    // secrets and should not be committed — see .gitignore).
    "execute_sql.js",
    "run_migrations.js",
    "seed_data.js",
  ]),
]);

export default eslintConfig;
