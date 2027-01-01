// Copies only the public files the app uses. The website's whole `public/`
// also holds 12 MB of print materials, which would go onto every phone.
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const TU = fileURLToPath(new URL('..', import.meta.url));
const CEL = `${TU}.zasoby`;
rmSync(CEL, { recursive: true, force: true });
mkdirSync(CEL);
for (const k of ['fonts', 'ikony', 'sports', 'boiska-tlo', 'jak-dziala']) {
  cpSync(`${TU}../frontend/public/${k}`, `${CEL}/${k}`, { recursive: true });
}
