// Fast lint tier (ESLint). Everything here runs without type information.
// The rules that need the type checker live in eslint.typed.config.mjs.
//
// Origem: vibe-coding-toolkit, templates/eslint (prompt 08). Adaptado ao
// front do Fretaí:
//   - quality/no-direct-data-access removida: o front não tem cliente de
//     banco/ORM; fala com a API por HTTP (src/api/cliente.ts).
//   - bloco import-x removido: o projeto ainda não tem fronteira de camadas
//     para impor.
//   - sem adaptador de log: nada em src/ escreve no console, então não há
//     bloco "off" para quality/no-direct-console.
//   - sem preset de React: o oxlint (script lint) já cobre o resto. Do React
//     entram só as duas regras que o código já cita em comentários
//     eslint-disable (lidos tanto pelo oxlint quanto pelo ESLint).
//
// O TypeScript do projeto é o 7 (@typescript/native, que fornece o `tsc`).
// O pacote "typescript" é o @typescript/typescript6, que só existe para dar
// ao typescript-eslint a API do 6.0 que o 7 não tem.
import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

import quality from "./eslint-rules/index.cjs";

const testFiles = [
  "**/*{.,-}{test,spec}.{js,jsx,ts,tsx,mjs,cjs,mts,cts}",
  "**/{__tests__,__mocks__,fixtures,mocks}/**/*.{js,jsx,ts,tsx,mjs,cjs,mts,cts}",
];

export default defineConfig([
  {
    languageOptions: {
      parserOptions: { tsconfigRootDir: import.meta.dirname },
    },
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    // Regras novas com violações na adoção: "warn" com a contagem medida
    // como linha de base (02/12/2026). Voltam a "error" quando chegarem a 0.
    rules: {
      "@typescript-eslint/no-non-null-assertion": "warn", // baseline: 55
      "no-irregular-whitespace": "warn", // baseline: 4
    },
  },
  {
    // O app roda no navegador.
    files: ["src/**/*.{js,jsx,ts,tsx,mjs,cjs,mts,cts}"],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks, "react-refresh": reactRefresh },
    rules: {
      "react-hooks/exhaustive-deps": "warn",
      // Mesma opção do .oxlintrc.json.
      "react-refresh/only-export-components": [
        "warn",
        { allowConstantExport: true },
      ],
    },
  },
  {
    // Testes (node --test), a config do Vite e a desta pasta rodam no Node.
    files: [
      "testes/**/*.{js,ts,mjs,cjs,mts,cts}",
      "*.{js,ts,mjs,cjs,mts,cts}",
      "eslint-rules/**/*.cjs",
    ],
    languageOptions: { globals: globals.node },
  },
  {
    files: ["src/**/*.{js,jsx,ts,tsx,mjs,cjs,mts,cts}"],
    plugins: { quality },
    rules: {
      "no-empty": ["error", { allowEmptyCatch: true }],
      "no-var": "error",
      "prefer-const": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      // The size and complexity budget is all "warn" on purpose. These
      // numbers are a conversation starter about factoring, not a gate --
      // promote one to "error" once the count for it reaches zero.
      complexity: ["warn", 12],
      "max-depth": ["warn", 4],
      "max-statements": ["warn", 20],
      "max-params": ["warn", 4],
      "max-lines-per-function": [
        "warn",
        { max: 150, skipBlankLines: true, skipComments: true },
      ],
      "max-nested-callbacks": ["warn", 3],
      // baseline: 5 arquivos acima de 350 linhas (02/12/2026). Volta a
      // "error" quando chegar a 0.
      "quality/max-lines": ["warn", { max: 350 }],
      "quality/no-direct-console": [
        "error",
        { logger: "um adaptador de log do projeto" },
      ],
    },
  },
  {
    // The same file budget for test files, at "warn". Placed after the
    // "error" block: for a file matched by both, flat config applies the
    // later block last.
    files: testFiles,
    plugins: { quality },
    rules: {
      "quality/max-lines": ["warn", { max: 350, includeTests: true }],
    },
  },
  {
    files: testFiles,
    rules: {
      "max-statements": "off",
      "max-lines-per-function": "off",
      "max-nested-callbacks": "off",
    },
  },
  {
    files: ["eslint-rules/**/*.cjs"],
    languageOptions: { sourceType: "commonjs" },
    rules: {
      "@typescript-eslint/no-require-imports": "off",
    },
  },
  globalIgnores([
    ".claude/**",
    ".impeccable/**",
    "node_modules/**",
    "dist/**",
    "dist-ssr/**",
    "coverage/**",
    "public/**",
    // Ferramenta avulsa de design (gera o quadro de telas e o canvas), não é o app.
    "design/**",
    "**/*.tsbuildinfo",
    "package-lock.json",
  ]),
]);
