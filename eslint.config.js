import js from "@eslint/js";
import tseslint from "typescript-eslint";
import requireYieldStar from "./eslint-rules/require-yield-star.js";

export default tseslint.config(
  { ignores: ["dist", "coverage", "dev", "public/api"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      complexity: ["error", 12],
      "max-depth": ["error", 3],
      "max-lines": ["error", { max: 300, skipBlankLines: true, skipComments: true }],
      "max-lines-per-function": ["error", { max: 60, skipBlankLines: true, skipComments: true }],
      "max-params": ["error", 4],
    },
  },
  {
    // type info only where scripts are written, since it slows linting
    files: ["src/strategies/**/*.ts", "src/sim/scripting/module/**/*.ts"],
    languageOptions: { parserOptions: { projectService: true } },
    plugins: { "ba-sim": { rules: { "require-yield-star": requireYieldStar } } },
    rules: { "ba-sim/require-yield-star": "error" },
  },
  {
    files: ["**/*.test.ts"],
    rules: { "max-lines-per-function": "off" },
  },
);
