"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  buildPool,
  decadeList,
  HARDCORE_SECONDS,
  LEAF_APPEARANCE_RATE,
  type DecadeFilter,
  type Mode,
  type Player,
} from "./lib/players";

export type Status = "loading" | "error" | "ready" | "playing" | "over";

export type RunResult = {
  player: Player;
  reason: "wrong" | "timeout";
  guess: boolean | null; // what the user pressed (null on timeout)
  streak: number; // streak achieved before this run ended
};

type BestByMode = { casual: number; hardcore: number };

const BEST_KEY = (m: Mode) => `leafs.best.${m}`;

export function useGame() {
  const [players, setPlayers] = useState<Player[]>([]);
  const [status, setStatus] = useState<Status>("loading");
  const [mode, setMode] = useState<Mode>("casual");
  const [decade, setDecade] = useState<DecadeFilter>("all");
  const [current, setCurrent] = useState<Player | null>(null);
  const [streak, setStreak] = useState(0);
  const [best, setBest] = useState<BestByMode>({ casual: 0, hardcore: 0 });
  const [result, setResult] = useState<RunResult | null>(null);
  const [timeLeft, setTimeLeft] = useState(HARDCORE_SECONDS);

  const recent = useRef<Set<number>>(new Set());

  const pool = useMemo(
    () => buildPool(players, mode, decade),
    [players, mode, decade],
  );
  const decades = useMemo(() => decadeList(players), [players]);

  // Load the static dataset once.
  useEffect(() => {
    let alive = true;
    fetch("/players.json")
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then((data: Player[]) => {
        if (!alive) return;
        setPlayers(data);
        setStatus("ready");
      })
      .catch(() => alive && setStatus("error"));
    return () => {
      alive = false;
    };
  }, []);

  // Restore best streaks.
  useEffect(() => {
    try {
      setBest({
        casual: Number(localStorage.getItem(BEST_KEY("casual")) || 0),
        hardcore: Number(localStorage.getItem(BEST_KEY("hardcore")) || 0),
      });
    } catch {
      /* localStorage unavailable — best stays at 0 */
    }
  }, []);

  const pickNext = useCallback((from: Player[]) => {
    if (from.length === 0) {
      setCurrent(null);
      return;
    }
    // Bias toward Leafs so they aren't buried by the non-Leaf majority.
    const leafs = from.filter((p) => p.everLeaf);
    const others = from.filter((p) => !p.everLeaf);
    const wantLeaf = Math.random() < LEAF_APPEARANCE_RATE;
    let group: Player[];
    if (wantLeaf && leafs.length > 0) group = leafs;
    else if (!wantLeaf && others.length > 0) group = others;
    else group = leafs.length > 0 ? leafs : others;

    // Avoid repeats within the chosen group; recycle it once exhausted.
    let avail = group.filter((p) => !recent.current.has(p.id));
    if (avail.length === 0) {
      group.forEach((p) => recent.current.delete(p.id));
      avail = group;
    }
    const chosen = avail[Math.floor(Math.random() * avail.length)];
    recent.current.add(chosen.id);
    setCurrent(chosen);
    setTimeLeft(HARDCORE_SECONDS);
  }, []);

  const start = useCallback(() => {
    if (pool.length === 0) return;
    recent.current.clear();
    setStreak(0);
    setResult(null);
    setStatus("playing");
    pickNext(pool);
  }, [pool, pickNext]);

  // End-of-run bookkeeping, held in a ref so the timer can call the latest one.
  const endRun = useCallback(
    (reason: "wrong" | "timeout", guess: boolean | null) => {
      setCurrent((cur) => {
        if (cur) setResult({ player: cur, reason, guess, streak });
        return cur;
      });
      setStatus("over");
      setBest((prev) => {
        if (streak <= prev[mode]) return prev;
        try {
          localStorage.setItem(BEST_KEY(mode), String(streak));
        } catch {
          /* ignore */
        }
        return { ...prev, [mode]: streak };
      });
    },
    [mode, streak],
  );

  const timeoutRef = useRef<() => void>(() => {});
  useEffect(() => {
    timeoutRef.current = () => endRun("timeout", null);
  }, [endRun]);

  const answer = useCallback(
    (guess: boolean) => {
      if (status !== "playing" || !current) return;
      if (guess === current.everLeaf) {
        setStreak((s) => s + 1);
        pickNext(pool);
      } else {
        endRun("wrong", guess);
      }
    },
    [status, current, pool, pickNext, endRun],
  );

  // Hardcore countdown. Restarts whenever a new player is shown.
  useEffect(() => {
    if (status !== "playing" || mode !== "hardcore" || !current) return;
    setTimeLeft(HARDCORE_SECONDS);
    const deadline = Date.now() + HARDCORE_SECONDS * 1000;
    const id = window.setInterval(() => {
      const remaining = Math.max(0, (deadline - Date.now()) / 1000);
      setTimeLeft(remaining);
      if (remaining <= 0) {
        window.clearInterval(id);
        timeoutRef.current();
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [status, mode, current]);

  const toReady = useCallback(() => {
    setStatus("ready");
    setResult(null);
    setCurrent(null);
  }, []);

  const chooseMode = useCallback((m: Mode) => setMode(m), []);
  const chooseDecade = useCallback((d: DecadeFilter) => setDecade(d), []);

  return {
    status,
    mode,
    decade,
    decades,
    pool,
    current,
    streak,
    best,
    result,
    timeLeft,
    start,
    answer,
    toReady,
    chooseMode,
    chooseDecade,
  };
}
