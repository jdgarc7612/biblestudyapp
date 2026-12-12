import { useIsFocused } from "@react-navigation/native";
import { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, AppState, type LayoutChangeEvent } from "react-native";

import {
  CHECK_IN_BITS, CHECK_IN_DURATION_MS, CHECK_IN_SETTLE_MS, nextCheckInCue, readCheckInReceipts,
  rememberCompletedCheckIn, visibleCheckInHeader, type CheckInEvents, type CheckInKind,
} from "../lib/home-check-in-cues";
import storage from "../lib/storage";
import { useReduceMotion } from "./use-reduce-motion";

type Cue = { kind: CheckInKind; key: string; account: string };
type Receipt = { account: string; seen: string[] };

/** One cue at a time. An interrupted cue can finish the next time its heading is in view. */
export function useHomeCheckInCues(account: string, ready: boolean) {
  const focused = useIsFocused();
  const reduced = useReduceMotion();
  const [foreground, setForeground] = useState(() => AppState.currentState === "active");
  const [events, setEvents] = useState<CheckInEvents>({ nudge: null, prayer: null });
  const [visible, setVisible] = useState(0);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [playing, setPlaying] = useState<Cue | null>(null);
  const geometry = useRef({ scrollY: 0, viewport: 0, lastMovedAt: 0, mask: 0 });
  const cards = useRef<Partial<Record<CheckInKind, { y: number; height: number }>>>({});
  const storageKey = `omeora-home-check-in-cues:${account}`;

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => setForeground(state === "active"));
    setForeground(AppState.currentState === "active");
    return () => subscription?.remove();
  }, []);

  useEffect(() => {
    let live = true;
    if (ready) {
      void storage.getItem(storageKey).catch(() => null).then((value) => {
        if (live) setReceipt({ account, seen: readCheckInReceipts(value) });
      });
    }
    return () => { live = false; };
  }, [account, ready, storageKey]);

  const report = useCallback((kind: CheckInKind, key: string | null) => {
    setEvents((old) => old[kind] === key ? old : { ...old, [kind]: key });
  }, []);

  const measure = useCallback(() => {
    const state = geometry.current;
    let mask = 0;
    for (const kind of ["nudge", "prayer"] as const) {
      if (visibleCheckInHeader(cards.current[kind], state.scrollY, state.viewport)) mask |= CHECK_IN_BITS[kind];
    }
    if (state.mask !== mask) {
      state.mask = mask;
      setVisible(mask);
    }
  }, []);

  const scrolled = useCallback((y: number) => {
    if (geometry.current.scrollY === y) return;
    geometry.current.scrollY = y;
    geometry.current.lastMovedAt = Date.now();
    measure();
  }, [measure]);

  const viewportLayout = useCallback((event: LayoutChangeEvent) => {
    geometry.current.viewport = event.nativeEvent.layout.height;
    measure();
  }, [measure]);

  const cardLayout = useCallback((kind: CheckInKind, event: LayoutChangeEvent) => {
    const { y, height } = event.nativeEvent.layout;
    cards.current[kind] = { y, height };
    geometry.current.lastMovedAt = Date.now();
    measure();
  }, [measure]);

  const eligible = ready && focused && foreground && !reduced && receipt?.account === account;
  const { kind: nextKind, key: nextKey } = eligible ? nextCheckInCue(events, visible, receipt.seen) ?? {} : {};

  useEffect(() => {
    if (!nextKind || !nextKey || playing) return;
    let cancelled = false;
    let timeout: ReturnType<typeof setTimeout>;
    const onScreen = () => !cancelled && AppState.currentState === "active" &&
      Boolean(geometry.current.mask & CHECK_IN_BITS[nextKind]);
    const begin = () => {
      if (!onScreen()) return;
      const remaining = CHECK_IN_SETTLE_MS - (Date.now() - geometry.current.lastMovedAt);
      if (remaining > 0) {
        timeout = setTimeout(begin, remaining);
        return;
      }
      // On a cold launch, check the system before any animated frame, not after the hook settles.
      void AccessibilityInfo.isReduceMotionEnabled().catch(() => true).then((systemReduced) => {
        if (!systemReduced && onScreen()) setPlaying({ kind: nextKind, key: nextKey, account });
      });
    };
    timeout = setTimeout(begin, CHECK_IN_SETTLE_MS);
    return () => { cancelled = true; clearTimeout(timeout); };
  }, [nextKind, nextKey, playing, account]);

  const inFrame = !!playing && eligible && playing.account === account &&
    events[playing.kind] === playing.key && !!(visible & CHECK_IN_BITS[playing.kind]);
  useEffect(() => {
    if (!playing) return;
    if (!inFrame || !receipt) {
      setPlaying(null);
      return;
    }
    const timer = setTimeout(() => {
      // A brief glance or leaving Home mid-cue shouldn't permanently use it up.
      if (AppState.currentState === "active" && (geometry.current.mask & CHECK_IN_BITS[playing.kind])) {
        const seen = rememberCompletedCheckIn(receipt.seen, playing.key);
        setReceipt({ account: playing.account, seen });
        void storage.setItem(storageKey, JSON.stringify(seen)).catch(() => {});
      }
      setPlaying(null);
    }, CHECK_IN_DURATION_MS[playing.kind] + 65);
    return () => clearTimeout(timer);
  }, [playing, inFrame, receipt, storageKey]);

  return { report, scrolled, viewportLayout, cardLayout, playing: inFrame ? playing : null };
}
