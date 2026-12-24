import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';

export default defineConfig([
  ...nextVitals,
  globalIgnores([
    '.next/**',
    'node_modules/**',
    'public/**',
    'coverage/**',
    // Supabase Edge Functions run on Deno with npm: and Deno.* imports; they are not part of the Next.js build.
    'supabase/functions/**',
  ]),
  {
    rules: {
      // Existing client data loaders intentionally hydrate state from effects.
      'react-hooks/set-state-in-effect': 'off',
    },
  },
]);
