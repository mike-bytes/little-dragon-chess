# Little Dragon Chess

Little Dragon Chess is a child-friendly chess learning app that helps young players develop their chess skills through interactive lessons, tactical puzzles, and a friendly dragon companion.

The app combines structured chess lessons, puzzle practice, progress tracking, and AI-powered teaching explanations in a colourful Dragonland world.

## Features

### Interactive Chess Lessons

- 15 lessons covering 14 chess tactics and a Mixed Tactics lesson.
- Learn tactics including checkmate, forks, pins, skewers, discovered attacks, deflection, and more.
- Each lesson includes an introduction and teaching material.
- Complete 10 puzzles to finish a lesson.

### Chess Puzzle Practice

- Curated puzzle indexes organized by tactical theme.
- Puzzle selection based on the player's target rating.
- Avoids repeating previously seen puzzles when suitable alternatives are available.
- Loads full puzzle details from the Lichess API when online.
- Automatically falls back to a bundled offline puzzle collection when online puzzle loading fails.
- Includes 606 bundled offline puzzles across 14 tactical themes, rated from 400 to 700.
- Move validation, opponent responses, and progress tracking work with offline puzzles.
- Offline puzzle completion IDs are stored locally on the device.

### Progressive Web App and Offline Support

- Installable as a Progressive Web App (PWA) on supported devices and browsers.
- Uses a service worker to cache the application shell and bundled offline puzzle collection.
- Supports offline chess puzzle gameplay using bundled puzzles.
- Supports offline music playback for downloaded tracks.
- Music downloads are managed separately from the application shell and puzzle collection.
- Requests portrait orientation through the web app manifest on browsers that support orientation locking.

### Professor Mode

- Professor Puff provides additional explanations to help players understand chess tactics.
- Uses Google Gemini through a Cloudflare Worker to generate teaching explanations.
- Keeps the Gemini API key on the server rather than exposing it in the frontend.
- Includes a local tactical analyzer as a fallback when AI-generated explanations are unavailable.

### Dragonland and Player Progress

- Explore the Dragonland map and unlock lessons.
- Create and customize a dragon companion.
- Track lesson progress and puzzle ratings.
- Earn Dragon Snacks by completing puzzles.
- Progress through dragon growth stages.

### Music and Sound

- Original music composed for Little Dragon Chess.
- Seasonal Christmas music.
- Sound effects for gameplay and interactions.
- Download music tracks for offline playback.
- Play downloaded music without an internet connection.
- Manage music downloads separately from the application's cached resources.

## Technology Stack

- **Frontend:** Vue 3
- **Build tool:** Vite
- **Language:** JavaScript (ES modules)
- **Chess rules:** chess.js
- **Chessboard:** Chessground
- **Styling:** CSS and Sass
- **AI explanations:** Google Gemini through a Cloudflare Worker
- **Puzzle data:** Lichess API and local JSON indexes and bundled offline puzzle data
- **PWA:** Web App Manifest and custom service worker
- **Offline music:** Dedicated music download and storage system
- **Testing:** Node.js built-in test runner
- **Frontend deployment:** GitHub Pages and GitHub Actions
- **AI backend:** Cloudflare Workers and Durable Objects

## Getting Started

### Prerequisites

- Node.js
- npm
- Git

### Installation

Clone the repository:

```bash
git clone https://github.com/mike-bytes/little-dragon-chess.git
cd little-dragon-chess
```

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Open the local URL displayed by Vite, usually:

```text
http://localhost:5173
```

## Available Commands

| Command         | Description                      |
| --------------- | -------------------------------- |
| `npm run dev`   | Start the development server     |
| `npm run build` | Build the production application |
| `npm run lint`  | Run ESLint                       |

Run the automated tests using Node.js:

```bash
node --test
```

## Puzzle Data

The application includes local JSON puzzle indexes for 14 tactical themes:

- Attraction
- Capturing Defender
- Clearance
- Deflection
- Discovered Attack
- Fork
- Hanging Piece
- Interference
- Checkmate in 1
- Checkmate in 2
- Checkmate in 3
- Pin
- Skewer
- Trapped Piece

### Online Puzzle Indexes

The per-theme JSON indexes contain puzzle identifiers and rating information used to select appropriate puzzles based on the player's target rating.

When a puzzle is selected, the application attempts to retrieve its full details from the Lichess API.

If online retrieval fails, the application automatically falls back to the bundled offline puzzle collection.

### Bundled Offline Puzzle Collection

The application includes a separate collection of 606 complete puzzles in:

```text
public/data/puzzles/offline-puzzles.json
```

The collection:

- Covers all 14 tactical themes.
- Contains puzzles rated from 400 to 700.
- Includes the positions and move sequences required for offline gameplay.
- Preserves applicable theme tags for puzzles that belong to multiple themes.
- Is included in the production service-worker precache.

Offline puzzle selection uses the existing lesson gameplay and completion systems. Completed offline puzzle IDs are tracked locally in browser storage, separately from online puzzle progress.

The bundled collection provides an offline fallback; it does not replace the online puzzle indexes or Lichess API.

### Generating Puzzle Indexes

The project includes a script for generating the local per-theme puzzle indexes:

```bash
node scripts/generate-puzzle-index.mjs
```

The script expects a Lichess puzzle CSV file at:

```text
scripts/puzzles.csv
```

It filters puzzles by theme, rating, popularity, rating deviation, and number of plays, then generates JSON indexes under:

```text
public/data/puzzles/
```

The bundled offline collection is a separate generated asset and is not regenerated by the per-theme index script.

## Music and Offline Playback

Little Dragon Chess includes original music and seasonal music tracks.

Music downloads are managed separately from the application shell and offline puzzle collection.

- Download available tracks for offline playback.
- Play downloaded tracks without an internet connection.
- Manage downloaded music independently of the service worker's application-shell cache.

Tracks that have not been downloaded require an internet connection to retrieve.

## Progressive Web App

Little Dragon Chess can be installed as a PWA on supported browsers and devices.

The web app manifest is located at:

```text
public/manifest.webmanifest
```

It defines the application name, icons, display mode, and preferred portrait orientation.

The app uses a custom service worker to precache the application shell and bundled offline puzzle collection. This allows the application and its bundled puzzles to remain available when an internet connection is unavailable.

Music downloads use a separate storage and download mechanism. They are not included in the application-shell precache.

The service worker also manages application updates. Updates are applied through the app's update flow rather than automatically replacing the running application.

### Orientation Support

The manifest requests portrait orientation:

```json
"orientation": "portrait"
```

Android Chrome generally supports this setting for installed PWAs. Other browsers, including iOS Safari, may not enforce it. The application remains usable in landscape orientation on browsers that do not support portrait locking.

### Offline Limitations

Not every feature is available offline:

- **Chess puzzles:** Bundled puzzles are available offline after the application assets have been cached.
- **Lessons and progress:** Locally stored lesson and player progress remain available on the device.
- **Music:** Downloaded tracks are available offline. Tracks that have not been downloaded require an internet connection.
- **Professor Mode:** Gemini-generated explanations require an internet connection. The local tactical analyzer can provide fallback explanations.
- **Online puzzles:** Retrieving additional puzzle details from Lichess requires an internet connection.

Offline availability depends on successful initial caching or downloading and the browser retaining the required local data.

## AI Teaching Explanations

Professor Mode uses a separately deployed Cloudflare Worker to communicate with Google's Gemini API.

The Worker is responsible for:

- Keeping the Gemini API key server-side.
- Validating incoming requests and puzzle context.
- Applying per-IP rate limiting.
- Enforcing a global daily usage limit.
- Validating AI responses before returning them to the frontend.

### Usage Limits

The Worker currently applies two limits:

| Limit                    | Configuration              |
| ------------------------ | -------------------------- |
| Per-IP rate limit        | 10 requests per 60 seconds |
| Global daily usage limit | 1,000 requests per UTC day |

The per-IP limit uses Cloudflare Rate Limiting. The global daily counter is maintained by a SQLite-backed Durable Object and resets at 00:00 UTC.

Requests that exceed either limit receive an HTTP 429 response. Requests that reach the Gemini API but fail may still count toward the daily usage limit.

If AI-generated explanations are unavailable, the frontend can use its local tactical analyzer as a fallback.

### Worker Configuration

The Worker is located in:

```text
worker/
├── src/
│   └── index.js
├── wrangler.toml
└── README.md
```

Its Cloudflare configuration is maintained separately from the frontend.

The Worker requires a `GEMINI_API_KEY` secret configured in Cloudflare:

```bash
cd worker
npx wrangler secret put GEMINI_API_KEY
```

Its Durable Object and Rate Limiting bindings are declared in `worker/wrangler.toml`.

For Worker development, configuration, and deployment instructions, see [worker/README.md](worker/README.md).

## Deployment

The frontend is deployed to GitHub Pages using GitHub Actions.

The workflow is located at:

```text
.github/workflows/deploy.yml
```

Deployment is triggered automatically when changes are pushed to the `main` branch. It can also be triggered manually through the GitHub Actions interface.

The workflow:

1. Checks out the repository.
2. Sets up Node.js 22.
3. Installs dependencies using `npm ci`.
4. Builds the production application using `npm run build`.
5. Uploads the build artifact.
6. Deploys the artifact to GitHub Pages.

The Vite configuration uses the following base path:

```text
/little-dragon-chess/
```

This is required for the GitHub Pages deployment URL.

### Cloudflare Worker Deployment

The AI backend is deployed separately from the frontend.

To deploy the Worker, navigate to its directory and run:

```bash
cd worker
npx wrangler deploy
```

Frontend deployments do not automatically deploy the Worker. Changes to the Worker must be deployed separately.

## Project Structure

```text
little-dragon-chess/
├── .github/
│   └── workflows/
├── public/
│   ├── audio/
│   │   ├── christmas/
│   │   └── original/
│   ├── data/
│   │   └── puzzles/
│   │       └── offline-puzzles.json
│   ├── images/
│   │   ├── dragons/
│   │   ├── maps/
│   │   └── teacher/
│   └── manifest.webmanifest
├── scripts/
│   └── generate-puzzle-index.mjs
├── src/
│   ├── components/
│   │   ├── lessons/
│   │   └── professor/
│   ├── constants/
│   ├── lessons/
│   ├── services/
│   ├── styles/
│   ├── App.vue
│   └── main.js
├── test/
├── worker/
│   ├── src/
│   │   └── index.js
│   ├── wrangler.toml
│   └── README.md
├── index.html
├── package.json
├── vite.config.js
└── eslint.config.js
```

## Acknowledgements

- [Lichess](https://lichess.org/) for its open chess puzzle API and puzzle data.
- [chess.js](https://github.com/jhlywa/chess.js) for chess move validation and game logic.
- [Chessground](https://github.com/lichess-org/chessground) for the interactive chessboard.
- [Google Gemini](https://ai.google.dev/) for AI-powered teaching explanations.
- [Cloudflare Workers](https://workers.cloudflare.com/) for hosting the AI backend.
