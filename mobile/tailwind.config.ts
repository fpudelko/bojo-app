import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Config } from 'tailwindcss';
import strona from '../frontend/tailwind.config';

const TU = dirname(fileURLToPath(import.meta.url));

// The website's theme as is; only the scanned paths differ.
export default {
  ...strona,
  content: [resolve(TU, '../frontend/src/**/*.{ts,tsx}'), resolve(TU, 'src/**/*.{ts,tsx}')],
} as Config;
