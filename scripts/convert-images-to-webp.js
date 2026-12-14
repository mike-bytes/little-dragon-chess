
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const imageDirectory = path.join(__dirname, '../public/images');

async function convertImages(directory) {
  const entries = fs.readdirSync(directory, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      await convertImages(fullPath);
      continue;
    }

    if (!/\.(jpe?g|png)$/i.test(entry.name)) {
      continue;
    }

    const outputPath = fullPath.replace(/\.(jpe?g|png)$/i, '.webp');

    await sharp(fullPath)
      .webp({ quality: 80 })
      .toFile(outputPath);

    console.log(`Converted: ${entry.name} -> ${path.basename(outputPath)}`);
  }
}

convertImages(imageDirectory).catch((error) => {
  console.error('Image conversion failed:', error);
  process.exitCode = 1;
});
