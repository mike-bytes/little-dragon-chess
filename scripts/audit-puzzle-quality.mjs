import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

import { LESSON_THEMES } from '../src/lessons/lessonMetadata.js';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const INPUT_PATH = path.join(SCRIPT_DIR, 'puzzles.csv');

const CURRENT_FILTERS = [
  { maxRating: 999, popularity: 60, deviation: 150, plays: 25 },
  { maxRating: 1399, popularity: 70, deviation: 125, plays: 50 },
  { maxRating: Infinity, popularity: 80, deviation: 100, plays: 100 },
];

const PROPOSED_MIN_PLAYS = [
  [50, 75, 100],
  [100, 150, 150],
  [150, 200, 200],
];

function parseCsvLine(line) {
  const fields = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];

    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      fields.push(field);
      field = '';
    } else {
      field += char;
    }
  }

  if (inQuotes) throw new Error('Malformed CSV row');

  fields.push(field);
  return fields;
}

function getBandIndex(rating) {
  return CURRENT_FILTERS.findIndex((filter) => rating <= filter.maxRating);
}

async function audit() {
  const input = fs.createReadStream(INPUT_PATH, { encoding: 'utf8' });
  const lines = readline.createInterface({
    input,
    crlfDelay: Infinity,
  });

  const stats = LESSON_THEMES.map(() => ({
    current: [0, 0, 0],
    alternatives: PROPOSED_MIN_PLAYS.map(() => [0, 0, 0]),
  }));

  let headers;
  let indexes;
  let processed = 0;

  try {
    for await (const line of lines) {
      if (!headers) {
        headers = parseCsvLine(line).map((value) =>
          value.replace(/^\uFEFF/, '').trim()
        );

        indexes = Object.fromEntries(
          ['Rating', 'RatingDeviation', 'Popularity', 'NbPlays', 'Themes'].map(
            (column) => [column, headers.indexOf(column)]
          )
        );

        if (Object.values(indexes).some((index) => index === -1)) {
          throw new Error('Required CSV columns are missing');
        }

        continue;
      }

      if (!line.trim()) continue;

      const fields = parseCsvLine(line);
      const rating = Number(fields[indexes.Rating]);
      const deviation = Number(fields[indexes.RatingDeviation]);
      const popularity = Number(fields[indexes.Popularity]);
      const plays = Number(fields[indexes.NbPlays]);
      const themesValue = fields[indexes.Themes];

      if (
        !Number.isFinite(rating) ||
        !Number.isFinite(deviation) ||
        !Number.isFinite(popularity) ||
        !Number.isFinite(plays) ||
        !themesValue
      )
        continue;

      const band = getBandIndex(rating);
      if (band === -1) continue;

      const filter = CURRENT_FILTERS[band];

      if (popularity < filter.popularity || deviation > filter.deviation) {
        continue;
      }

      const matchedThemes = new Set(themesValue.split(/\s+/));

      for (let i = 0; i < LESSON_THEMES.length; i++) {
        if (!matchedThemes.has(LESSON_THEMES[i])) continue;

        if (plays >= filter.plays) {
          stats[i].current[band]++;
        }

        for (
          let alternative = 0;
          alternative < PROPOSED_MIN_PLAYS.length;
          alternative++
        ) {
          if (plays >= PROPOSED_MIN_PLAYS[alternative][band]) {
            stats[i].alternatives[alternative][band]++;
          }
        }
      }

      processed++;
    }
  } finally {
    lines.close();
  }

  if (!headers) {
    throw new Error('Puzzle CSV is empty or has no header');
  }

  console.log(`Rows processed: ${processed.toLocaleString()}`);

  const bandLabels = ['0-999', '1000-1399', '1400+'];

  const totals = {
    current: [0, 0, 0],
    alternatives: PROPOSED_MIN_PLAYS.map(() => [0, 0, 0]),
  };

  console.log('\nCounts by theme and rating band:');

  for (let i = 0; i < LESSON_THEMES.length; i++) {
    const result = stats[i];
    const currentTotal = result.current.reduce((a, b) => a + b, 0);

    console.log(`\n${LESSON_THEMES[i]}`);
    console.log(`  Current: ${currentTotal.toLocaleString()}`);

    for (
      let alternative = 0;
      alternative < PROPOSED_MIN_PLAYS.length;
      alternative++
    ) {
      const proposed = result.alternatives[alternative];
      const proposedTotal = proposed.reduce((a, b) => a + b, 0);
      const removed = currentTotal - proposedTotal;
      const percent = currentTotal
        ? ((removed / currentTotal) * 100).toFixed(1)
        : '0.0';

      console.log(
        `  Option ${alternative + 1} (${PROPOSED_MIN_PLAYS[alternative].join('/')} plays): ` +
          `${proposedTotal.toLocaleString()} remaining, ` +
          `${removed.toLocaleString()} removed (${percent}%)`
      );

      console.log(
        `    ${bandLabels
          .map(
            (label, band) =>
              `${label}: ${result.current[band].toLocaleString()} -> ${proposed[band].toLocaleString()}`
          )
          .join(' | ')}`
      );
    }

    for (let band = 0; band < 3; band++) {
      totals.current[band] += result.current[band];

      for (
        let alternative = 0;
        alternative < PROPOSED_MIN_PLAYS.length;
        alternative++
      ) {
        totals.alternatives[alternative][band] +=
          result.alternatives[alternative][band];
      }
    }
  }

  console.log('\n========== OVERALL TOTALS ==========');

  const currentGrandTotal = totals.current.reduce((a, b) => a + b, 0);

  console.log(`Current: ${currentGrandTotal.toLocaleString()}`);

  for (
    let alternative = 0;
    alternative < PROPOSED_MIN_PLAYS.length;
    alternative++
  ) {
    const proposedTotal = totals.alternatives[alternative].reduce(
      (a, b) => a + b,
      0
    );
    const removed = currentGrandTotal - proposedTotal;
    const percent = currentGrandTotal
      ? ((removed / currentGrandTotal) * 100).toFixed(1)
      : '0.0';

    console.log(
      `Option ${alternative + 1} (${PROPOSED_MIN_PLAYS[alternative].join('/')} plays): ` +
        `${proposedTotal.toLocaleString()} remaining, ` +
        `${removed.toLocaleString()} removed (${percent}%)`
    );

    console.log(
      `  ${bandLabels
        .map(
          (label, band) =>
            `${label}: ${totals.current[band].toLocaleString()} -> ${totals.alternatives[alternative][band].toLocaleString()}`
        )
        .join(' | ')}`
    );
  }
}

audit().catch((error) => {
  console.error('Audit failed:', error.message);
  process.exitCode = 1;
});
