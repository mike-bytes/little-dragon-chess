import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const inputPath = process.argv[2];

if (!inputPath) {
  console.error('Usage: node convert-webp-to-jpeg.js <input-file.webp>');
  process.exit(1);
}

if (!fs.existsSync(inputPath)) {
  console.error(`File not found: ${inputPath}`);
  process.exit(1);
}

const ext = path.extname(inputPath).toLowerCase();
if (ext !== '.webp') {
  console.error(`Expected a .webp file, got: ${ext}`);
  process.exit(1);
}

const outputPath = inputPath.replace(/\.webp$/i, '.jpg');

async function convertWebpToJpeg(input, output) {
  await sharp(input)
    .jpeg({ quality: 100 })
    .toFile(output);

  console.log(`Converted: ${path.basename(input)} -> ${path.basename(output)}`);
}

convertWebpToJpeg(inputPath, outputPath).catch((error) => {
  console.error('Conversion failed:', error);
  process.exitCode = 1;
});
