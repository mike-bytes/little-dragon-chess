import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';

const url = 'https://database.lichess.org/lichess_db_puzzle.csv';
const outFile = path.join(process.cwd(), 'puzzles.csv');

console.log(`Downloading ${url}...`);

const req = https.get(url, (res) => {
  console.log(`Started: ${res.statusCode}`);

  if (res.statusCode !== 200) {
    console.error('Failed to download - non-200 status');
    res.resume();
    return;
  }

  const fileStream = fs.createWriteStream(outFile);
  let totalDownloaded = 0;

  res.on('data', (chunk) => {
    totalDownloaded += chunk.length;
  });

  res.pipe(fileStream);

  fileStream.on('finish', () => {
    console.log(
      `Download complete: ${totalDownloaded} bytes written to ${outFile}`
    );

    console.log('Running analysis...');
    // Uncomment to run the analysis:
    // execSync('node scripts/analysis.mjs', { stdio: 'inherit' });
  });

  fileStream.on('error', (error) => {
    console.error('File write error:', error.message);
    req.destroy();
  });

  res.on('error', (error) => {
    console.error('Response error:', error.message);
    fileStream.destroy();
  });
});

req.on('error', (error) => {
  console.error('Request error:', error.message);
});
