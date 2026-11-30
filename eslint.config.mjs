import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-require-imports": "off",
      // Surface dead imports/vars as warnings (not errors) so `npm run lint`
      // stays green while the cleanup backlog is worked through.
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
      "@next/next/no-img-element": "off",
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
      "react-hooks/set-state-in-effect": "off"
    }
  },
  // Test files deliberately use loose types (prisma/response mocks); keep the
  // no-explicit-any gate on production code only.
  {
    files: ["**/*.test.ts", "**/*.test.tsx", "**/*.spec.ts", "src/test/**"],
    rules: {
      "@typescript-eslint/no-explicit-any": "off"
    }
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Plain JS service worker (served as-is, not part of the app build).
    "public/sw.js",
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
