"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  buildEras,
  buildPool,
  HARDCORE_SECONDS,
  LEAF_APPEARANCE_RATE,
  type Era,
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

// Best streaks are tracked per (mode, era): "hardcore.1990s", "casual.all", …
const bestKey = (mode: Mode, eraId: string) => `${mode}.${eraId}`;
const storeKey = (k: string) => `leafs.best.${k}`;
const PREFIX = "leafs.best.";

export function useGame() {
  const [players, setPlayers] = useState<Player[]>([]);
  const [status, setStatus] = useState<Status>("loading");
  const [mode, setMode] = useState<Mode>("casual");
  const [eraId, setEraId] = useState<string>("all"); // "all" is the default
  const [current, setCurrent] = useState<Player | null>(null);
  const [streak, setStreak] = useState(0);
  const [best, setBest] = useState<Record<string, number>>({});
  const [result, setResult] = useState<RunResult | null>(null);
  const [timeLeft, setTimeLeft] = useState(HARDCORE_SECONDS);

  const recent = useRef<Set<number>>(new Set());

  const eras = useMemo(() => buildEras(players), [players]);
  const era: Era = useMemo(
    () => eras.find((e) => e.id === eraId) ?? eras[0],
    [eras, eraId],
  );
  const pool = useMemo(
    () => buildPool(players, mode, era ? era.decades : null),
    [players, mode, era],
  );
  const bestForCurrent = best[bestKey(mode, eraId)] ?? 0;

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

  // Restore best streaks (per mode+era; legacy per-mode keys map to ".all").
  useEffect(() => {
    try {
      const map: Record<string, number> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !k.startsWith(PREFIX)) continue;
        const rest = k.slice(PREFIX.length);
        const v = Number(localStorage.getItem(k) || 0);
        const key = rest.includes(".") ? rest : `${rest}.all`;
        map[key] = Math.max(map[key] ?? 0, v);
      }
      setBest(map);
    } catch {
      /* localStorage unavailable — bests stay empty */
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
        const key = bestKey(mode, eraId);
        if (streak <= (prev[key] ?? 0)) return prev;
        try {
          localStorage.setItem(storeKey(key), String(streak));
        } catch {
          /* ignore */
        }
        return { ...prev, [key]: streak };
      });
    },
    [mode, eraId, streak],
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

  const chooseMode = useCallback((m: Mode) => setMode(m), []);
  const chooseEra = useCallback((id: string) => setEraId(id), []);

  return {
    status,
    mode,
    era,
    eraId,
    eras,
    pool,
    current,
    streak,
    best,
    bestForCurrent,
    result,
    timeLeft,
    start,
    answer,
    chooseMode,
    chooseEra,
  };
}
