"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { onDisconnect, onValue, push, ref, remove, serverTimestamp, set } from "firebase/database";
import { auth, rtdb } from "./firebase";

export function useUser(): { user: User | null; ready: boolean } {
  const [state, setState] = useState<{ user: User | null; ready: boolean }>({ user: null, ready: false });
  useEffect(() => onAuthStateChanged(auth, (user) => setState({ user, ready: true })), []);
  return state;
}

/** Milliseconds to add to Date.now() to get Firebase server time. */
export function useServerOffset(): number {
  const [offset, setOffset] = useState(0);
  useEffect(() => onValue(ref(rtdb, ".info/serverTimeOffset"), (s) => setOffset(s.val() ?? 0)), []);
  return offset;
}

/** Registers this tab as a viewer and returns how many are watching right now. */
export function usePresence(drawId: string, enabled: boolean): number | null {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const listRef = ref(rtdb, `presence/${drawId}`);
    const me = push(listRef);
    const unsubConnected = onValue(ref(rtdb, ".info/connected"), (s) => {
      if (s.val() !== true) return;
      onDisconnect(me).remove().then(() => set(me, serverTimestamp()));
    });
    const unsubList = onValue(listRef, (s) => setCount(s.size), () => setCount(null));
    return () => {
      unsubConnected();
      unsubList();
      remove(me).catch(() => {});
    };
  }, [drawId, enabled]);
  return count;
}

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia("(prefers-reduced-motion: reduce)");
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}
