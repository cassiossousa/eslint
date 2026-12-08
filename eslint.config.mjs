import js from "@eslint/js";
import eslintPlugin from "eslint-plugin-eslint-plugin";
import n from "eslint-plugin-n";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    // Vendored dev-standards infrastructure is canonical upstream content:
    // the drift gate polices it, upstream specs cover it, and this repo's
    // eslint config is not the right lint for gate scripts. The submodule
    // itself must never be linted.
    ignores: [
      "dist/**",
      "coverage/**",
      "node_modules/**",
      ".standards/**",
      "scripts/**",
      "orchestrators/**",
      "lint-staged.config.mjs",
      "commitlint.config.mjs",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  eslintPlugin.configs.recommended,
  n.configs["flat/recommended"],
  {
    // TypeScript resolution (tsc/tsup) owns relative-import checking; the n
    // plugin cannot resolve extensionless TS specifiers.
    files: ["**/*.ts"],
    rules: {
      "n/no-missing-import": "off",
    },
  },
  {
    files: ["**/*.{ts,tsx,mts,cts,js,mjs,cjs}"],
    languageOptions: {
      globals: globals.node,
    },
  },
);
