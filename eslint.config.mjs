import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const config = [
  ...nextVitals,
  ...nextTypescript,
  {
    rules: {
      // Images are plain files on a static host, so next/image has nothing to optimise.
      "@next/next/no-img-element": "off",
    },
  },
  {
    // Checking content is the admin's and the build's work. Its library is large, so visitors never download it.
    files: ["src/components/**", "src/labs/**"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        { patterns: [{ group: ["zod", "**/content/schema", "**/content/schema.ts", "@/admin/*"], allowTypeImports: true, message: "Public pages may only use its types. The lists are in lib/content/kinds." }] },
      ],
    },
  },
  { ignores: [".next/**", "out/**", "next-env.d.ts", "src/generated/**", "test-results/**", "playwright-report/**"] },
];

export default config;
