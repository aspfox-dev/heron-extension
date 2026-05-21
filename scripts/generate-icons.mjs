/**
 * Generates PNG icons from the SVG source.
 * Run once after npm install: `node scripts/generate-icons.mjs`
 * Requires: npm install --save-dev sharp (not in main devDeps to keep the tree lean)
 */
import { readFileSync, mkdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');

let sharp;
try {
  const mod = await import('sharp');
  sharp = mod.default;
} catch {
  console.error('sharp not installed. Run: npm install --save-dev sharp');
  process.exit(1);
}

const svgSource = readFileSync(resolve(root, 'public/icons/heron.svg'));
mkdirSync(resolve(root, 'public/icons'), { recursive: true });

for (const size of [16, 32, 48, 128]) {
  await sharp(svgSource)
    .resize(size, size)
    .png()
    .toFile(resolve(root, `public/icons/heron-${size}.png`));
  console.log(`✓ heron-${size}.png`);
}
