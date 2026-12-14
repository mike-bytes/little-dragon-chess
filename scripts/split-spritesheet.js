import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const spriteSheetPath = process.argv[2];

if (!spriteSheetPath) {
  console.error('Usage: node split-spritesheet.js <sprite-sheet-path>');
  process.exit(1);
}

const rows = 2;
const columns = 3;
const outputDirectory = path.join(__dirname, '../public/images/teacher');

fs.mkdirSync(outputDirectory, { recursive: true });

async function splitSpriteSheet(inputPath) {
  const metadata = await sharp(inputPath).metadata();
  const { width, height } = metadata;

  if (!width || !height) {
    throw new Error('Unable to determine image dimensions');
  }

  const spriteWidth = Math.floor(width / columns);
  const spriteHeight = Math.floor(height / rows);

  let spriteIndex = 0;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const left = col * spriteWidth;
      const top = row * spriteHeight;

      const outputPath = path.join(outputDirectory, `${spriteIndex}.webp`);

      await sharp(inputPath)
        .extract({ left, top, width: spriteWidth, height: spriteHeight })
        .webp({ quality: 80 })
        .toFile(outputPath);

      console.log(`Created: ${path.basename(outputPath)}`);
      spriteIndex++;
    }
  }

  console.log(`\nSplit complete: ${spriteIndex} sprites written to ${outputDirectory}`);
}

splitSpriteSheet(spriteSheetPath).catch((error) => {
  console.error('Sprite sheet split failed:', error);
  process.exitCode = 1;
});
