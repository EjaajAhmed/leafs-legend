"use client";

import { useEffect } from "react";
import { useGame } from "./useGame";
import {
  HARDCORE_SECONDS,
  positionName,
  revealLine,
  type Mode,
  type Player,
} from "./lib/players";

// Compact era name for scoreboard / summary labels.
function eraShort(eraId: string, eraLabel: string): string {
  if (eraId === "all") return "all eras";
  if (eraId === "cups") return "Cups Era";
  return eraLabel;
}

export default function Page() {
  const g = useGame();

  // Keyboard: Y / → = yes, N / ← = no, while playing.
  useEffect(() => {
    if (g.status !== "playing") return;
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === "y" || e.key === "ArrowRight") g.answer(true);
      else if (k === "n" || e.key === "ArrowLeft") g.answer(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [g.status, g]);

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col px-4 pb-10">
      <Header />
      <Scoreboard
        streak={g.streak}
        best={g.bestForCurrent}
        mode={g.mode}
        era={eraShort(g.eraId, g.era.label)}
      />

      <section className="card mt-5 overflow-hidden">
        <div className="hem" />
        <div className="p-5 sm:p-7">
          {g.status === "loading" && <Centered>Lacing up…</Centered>}
          {g.status === "error" && (
            <Centered>
              Couldn&apos;t load the roster data. Check that{" "}
              <code>players.json</code> is present.
            </Centered>
          )}

          {(g.status === "ready" || g.status === "over") && (
            <>
              {g.status === "over" && g.result && (
                <GameOver
                  result={g.result}
                  mode={g.mode}
                  era={eraShort(g.eraId, g.era.label)}
                />
              )}
              <StartPanel g={g} />
            </>
          )}

          {g.status === "playing" && g.current && (
            <PlayPanel
              player={g.current}
              mode={g.mode}
              timeLeft={g.timeLeft}
              onAnswer={g.answer}
            />
          )}
        </div>
        <div className="hem" />
      </section>

      {g.status !== "playing" && <HowToPlay />}

      <Footer />
    </main>
  );
}

/* ---------------------------------------------------------------- header */
function Header() {
  return (
    <header className="pt-8 text-center">
      <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full crest">
        <span className="text-2xl leading-none">★</span>
      </div>
      <h1 className="block text-4xl leading-none text-navy sm:text-5xl">
        Leafs Legend
      </h1>
      <p className="mt-2 text-sm font-semibold uppercase tracking-widest text-navy-700">
        Did they ever wear the Blue &amp; White?
      </p>
    </header>
  );
}

/* ------------------------------------------------------------ scoreboard */
function Scoreboard({
  streak,
  best,
  mode,
  era,
}: {
  streak: number;
  best: number;
  mode: Mode;
  era: string;
}) {
  return (
    <div className="mt-6 grid grid-cols-2 gap-3">
      <Tile label="Streak" value={streak} />
      <Tile label={`Best · ${mode} · ${era}`} value={best} />
    </div>
  );
}

function Tile({ label, value }: { label: string; value: number }) {
  return (
    <div className="enamel px-4 py-3 text-center">
      <div className="block text-[0.7rem] tracking-widest opacity-80">
        {label}
      </div>
      <div className="numeral text-4xl font-bold leading-tight">{value}</div>
    </div>
  );
}

/* ------------------------------------------------------------- start/over */
function StartPanel({ g }: { g: ReturnType<typeof useGame> }) {
  const empty = g.pool.length === 0;
  return (
    <div className="text-center">
      <h2 className="block text-2xl text-navy">
        {g.status === "over" ? "Next shift?" : "Face-off"}
      </h2>

      <div className="mt-5 space-y-4 text-left">
        <Control label="Mode">
          <div className="flex flex-wrap gap-2">
            {(["casual", "hardcore"] as Mode[]).map((m) => (
              <button
                key={m}
                onClick={() => g.chooseMode(m)}
                className={`pill ${g.mode === m ? "pill-active" : ""}`}
              >
                {m}
              </button>
            ))}
          </div>
        </Control>

        <Control label="Era">
          <div className="flex flex-wrap gap-2">
            {g.eras.map((era) => (
              <button
                key={era.id}
                onClick={() => g.chooseEra(era.id)}
                className={`pill ${g.eraId === era.id ? "pill-active" : ""}`}
              >
                {era.label}
              </button>
            ))}
          </div>
        </Control>
      </div>

      <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-navy-700">
        {g.mode === "hardcore"
          ? `Hardcore · ${HARDCORE_SECONDS}s clock · obscure Leafs & well-travelled non-Leafs`
          : "Casual · no clock · any recognizable player"}
        {" · "}
        {g.pool.length} in pool
      </p>

      <button
        onClick={g.start}
        disabled={empty}
        className="btn-answer btn-yes mt-5 w-full text-lg disabled:cursor-not-allowed disabled:opacity-40"
      >
        {g.status === "over" ? "Lace up again" : "Drop the puck"}
      </button>
      {empty && (
        <p className="mt-2 text-xs font-semibold text-penalty">
          No players match this era in hardcore. Try another era or casual mode.
        </p>
      )}
    </div>
  );
}

function Control({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-2 block text-xs tracking-widest text-navy-700">
        {label}
      </div>
      {children}
    </div>
  );
}

/* -------------------------------------------------------------- play view */
function PlayPanel({
  player,
  mode,
  timeLeft,
  onAnswer,
}: {
  player: Player;
  mode: Mode;
  timeLeft: number;
  onAnswer: (guess: boolean) => void;
}) {
  return (
    <div className="text-center">
      {mode === "hardcore" && <Clock timeLeft={timeLeft} />}

      <div className="relative mt-2 rounded-xl border border-navy/15 bg-white/60 px-4 py-6">
        <span className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full crest text-sm">
          {player.position}
        </span>
        <div className="block text-[0.7rem] tracking-widest text-navy-700">
          {positionName(player.position)} · {player.decadesActive.join(" · ")}
        </div>
        <div className="mt-1 block text-3xl leading-tight text-navy sm:text-4xl">
          {player.name}
        </div>
      </div>

      <p className="mt-5 text-sm font-semibold uppercase tracking-wider text-navy-700">
        Ever played a game for the Toronto Maple Leafs?
      </p>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <button className="btn-answer btn-no" onClick={() => onAnswer(false)}>
          No
          <span className="mt-1 block text-[0.65rem] font-semibold tracking-wider opacity-70">
            never a Leaf
          </span>
        </button>
        <button className="btn-answer btn-yes" onClick={() => onAnswer(true)}>
          Yes
          <span className="mt-1 block text-[0.65rem] font-semibold tracking-wider opacity-80">
            wore the sweater
          </span>
        </button>
      </div>

      <p className="mt-4 text-[0.7rem] uppercase tracking-widest text-navy-700/70">
        Keys: N / ← = No · Y / → = Yes
      </p>
    </div>
  );
}

function Clock({ timeLeft }: { timeLeft: number }) {
  const pct = Math.max(0, Math.min(100, (timeLeft / HARDCORE_SECONDS) * 100));
  const warn = timeLeft <= 3;
  const secs = Math.ceil(timeLeft);
  return (
    <div className="mb-4">
      <div className="mb-1 flex items-baseline justify-between">
        <span className="block text-[0.7rem] tracking-widest text-navy-700">
          Period clock
        </span>
        <span
          className={`numeral text-2xl font-bold ${warn ? "tick-warn" : "text-navy"}`}
        >
          0:{secs.toString().padStart(2, "0")}
        </span>
      </div>
      <div className="clock-track h-3">
        <div
          className={`clock-fill ${warn ? "warn" : ""}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- game over */
function GameOver({
  result,
  mode,
  era,
}: {
  result: NonNullable<ReturnType<typeof useGame>["result"]>;
  mode: Mode;
  era: string;
}) {
  const { player, reason, guess, streak } = result;
  return (
    <div className="mb-6 rounded-xl border-2 border-penalty/40 bg-white/70 p-5 text-center">
      <div className="block text-2xl text-penalty">
        {reason === "timeout" ? "Time!" : "Run over"}
      </div>
      <p className="mt-1 text-sm font-semibold text-navy-700">
        {reason === "timeout"
          ? "The clock beat you."
          : guess
            ? "You said they were a Leaf."
            : "You said they never were."}
      </p>

      <div className="laces mx-auto mt-4 max-w-sm pt-4">
        <div className="block text-lg text-navy">{player.name}</div>
        <p className="mt-1 text-sm text-navy-700">{revealLine(player)}</p>
      </div>

      <p className="mt-4 text-sm font-semibold uppercase tracking-wider text-navy-700">
        Streak this run:{" "}
        <span className="numeral text-xl font-bold text-navy">{streak}</span>{" "}
        · {mode} · {era}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------ how to play */
function HowToPlay() {
  return (
    <details className="card mt-4 overflow-hidden">
      <summary className="flex items-center justify-between px-5 py-3">
        <span className="block text-sm text-navy">How to play</span>
        <span className="howto-mark text-lg text-navy-700">+</span>
      </summary>
      <div className="laces mx-5 mb-5 space-y-2 pt-3 text-sm text-navy-700">
        <p>
          You&apos;re shown an NHL player. Guess whether they{" "}
          <strong>ever</strong> played a game for the Toronto Maple Leafs.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>A right answer extends your streak; one miss ends the run.</li>
          <li>
            <strong>Casual</strong> — any recognizable player, no clock.
          </li>
          <li>
            <strong>Hardcore</strong> — only tricky ones (obscure Leafs &amp;
            well-travelled non-Leafs) on a {HARDCORE_SECONDS}-second clock.
          </li>
          <li>
            Pick an era to narrow the pool. Best streak is saved per mode &amp;
            era.
          </li>
          <li>
            Keyboard: <strong>Y</strong> / → for yes, <strong>N</strong> / ← for
            no.
          </li>
        </ul>
      </div>
    </details>
  );
}

/* --------------------------------------------------------------- chrome */
function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="py-10 text-center text-sm font-semibold text-navy-700">
      {children}
    </div>
  );
}

function Footer() {
  return (
    <footer className="mt-8 text-center text-[0.7rem] uppercase tracking-widest text-navy-700/60">
      Fan project · not affiliated with the NHL or the Toronto Maple Leafs ·
      data: NHL API + Hockey Databank
    </footer>
  );
}
