import tseslint from "typescript-eslint";
export default tseslint.config(
  { ignores: ["node_modules/**", "dist/**", ".vinext/**", ".cloudflare/**", ".next/**", "docs/**"] },
  ...tseslint.configs.recommended,
);
