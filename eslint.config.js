import js from "@eslint/js";
import globals from "globals";

export default [
  {
    // Local tool-state directories, never linted.
    ignores: [
      "_site/**",
      "_plan/**",
      "felsefe-soyagaci/**",
      ".gitnexus/**",
      ".mimosa/**",
      ".zay/**",
      ".rubik/**",
      ".commandcode/**",
      ".Jules/**",
      ".Enchanter/**",
    ],
  },
  js.configs.recommended,
  {
    // Deployed as a classic <script src> (no type=module): keep sourceType
    // "script" so an accidental import/top-level await is a lint error.
    files: ["js/**/*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "script",
      globals: { ...globals.browser },
    },
  },
  {
    files: ["eleventy.config.js", "eslint.config.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: { ...globals.node },
    },
  },
  {
    files: ["scripts/**/*.mjs"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: { ...globals.node },
    },
  },
  {
    // Pure modules extracted from eleventy.config.js plus their tests: ESM
    // with node globals. test and assert are imported explicitly, so this
    // block documents the environment rather than fixing an error.
    files: ["lib/**/*.js", "tests/**/*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: { ...globals.node },
    },
  },
];
