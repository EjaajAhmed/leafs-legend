// Types + pure game logic. No React here so it is easy to reason about / test.
// Shape mirrors web/public/players.json (built by etl/build_players.py).

export type Player = {
  id: number;
  name: string;
  position: string;
  decadesActive: string[];
  everLeaf: boolean;
  leafDecades: string[];
  leafGP: number;
  careerGP: number;
  teamCount: number;
  iconic: boolean;
};

export type Mode = "casual" | "hardcore";

// An era = a selectable pool filter. `decades: null` means "no filter" (all).
export type Era = {
  id: string;
  label: string;
  decades: string[] | null;
};

// The Leafs' last Cup was 1967, and the pre-expansion decades are sparse — so
// collapse everything before 1970 into a single themed bucket instead of a pill
// per decade. 1970s onward stay as individual decades.
export const CUPS_ERA_BEFORE = 1970;

// Hardcore thresholds (see CLAUDE.md → Difficulty modes). Client-side knobs.
export const HARDCORE_LEAF_MAX_GP = 82; // < ~1 full season as a Leaf
export const HARDCORE_MIN_TEAMS = 3; // non-Leafs need > 3 teams
export const HARDCORE_SECONDS = 10;

// Leafs are a minority of the pool (~20% in hardcore, ~16% casual), so uniform
// random selection makes non-Leafs dominate (long "No" streaks). Bias selection
// so a Leaf comes up this often. Deliberately not 0.5 — that would make "No" a
// safe coin-flip default; below 0.5 you still can't cheese it by always guessing.
export const LEAF_APPEARANCE_RATE = 0.4;

/**
 * Hardcore strips the gimmes on both sides:
 *  - Leaf (YES) players: only the forgettable ones (leafGP < 82).
 *  - Non-Leaf (NO) players: well-travelled journeymen (> 3 teams) who are not
 *    instantly recognizable (not iconic — keeps obvious legends out).
 */
export function isHardcoreEligible(p: Player): boolean {
  if (p.everLeaf) return p.leafGP < HARDCORE_LEAF_MAX_GP;
  return p.teamCount > HARDCORE_MIN_TEAMS && !p.iconic;
}

export function buildPool(
  players: Player[],
  mode: Mode,
  decades: string[] | null,
): Player[] {
  return players.filter((p) => {
    if (decades && !p.decadesActive.some((d) => decades.includes(d))) return false;
    if (mode === "hardcore" && !isHardcoreEligible(p)) return false;
    return true;
  });
}

export function decadeList(players: Player[]): string[] {
  const seen = new Set<string>();
  for (const p of players) for (const d of p.decadesActive) seen.add(d);
  return [...seen].sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
}

/** Era pills: "All", one "Cups Era" bucket (pre-1970), then a pill per decade. */
export function buildEras(players: Player[]): Era[] {
  const decades = decadeList(players);
  const pre = decades.filter((d) => parseInt(d, 10) < CUPS_ERA_BEFORE);
  const modern = decades.filter((d) => parseInt(d, 10) >= CUPS_ERA_BEFORE);
  const eras: Era[] = [{ id: "all", label: "All eras", decades: null }];
  if (pre.length) {
    eras.push({ id: "cups", label: "Cups Era (pre-1970)", decades: pre });
  }
  for (const d of modern) eras.push({ id: d, label: d, decades: [d] });
  return eras;
}

const POSITIONS: Record<string, string> = {
  C: "Centre",
  L: "Left Wing",
  R: "Right Wing",
  D: "Defence",
  G: "Goaltender",
};

export function positionName(code: string): string {
  return POSITIONS[code] ?? code;
}

/** One-line reveal explaining the correct answer on the game-over screen. */
export function revealLine(p: Player): string {
  const eras = p.decadesActive.join(", ");
  if (p.everLeaf) {
    return `Yes — ${p.leafGP} regular-season game${
      p.leafGP === 1 ? "" : "s"
    } for Toronto (${p.leafDecades.join(", ")}).`;
  }
  return `No — ${p.careerGP} NHL games across ${p.teamCount} team${
    p.teamCount === 1 ? "" : "s"
  } (${eras}), never Toronto.`;
}
