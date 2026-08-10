# web/ — Leafs Legend game

Next.js (App Router) + TypeScript + Tailwind. Fully client-side: it reads the
static `public/players.json` (built by `../etl/build_players.py`) and never calls
an API at runtime.

## Develop
```
cd web
npm install
npm run dev      # http://localhost:3000
```

## Build
```
npm run build
npm start
```

## How it's put together
- `app/lib/players.ts` — `Player` type + pure game logic (pool filters, hardcore
  eligibility, reveal text). No React, easy to test.
- `app/useGame.ts` — game state machine hook (pool, streak, best in
  `localStorage`, and the 10-second hardcore countdown).
- `app/page.tsx` — the UI (old-school blue & white sweater styling).
- `app/globals.css` + `tailwind.config.ts` — theme.

## Modes
- **Casual** — any recognizable player (careerGP ≥ 100), no clock.
- **Hardcore** — obscure Leafs (`leafGP < 82`) and well-travelled non-Leafs
  (`teamCount > 3`, not `iconic`), on a 10-second clock. Thresholds live in
  `app/lib/players.ts`.

The era selector filters the pool by `decadesActive`; the question is always
"did this player EVER play a game for the Leafs?"
