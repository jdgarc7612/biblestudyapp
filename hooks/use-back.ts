import { useNavigation, useRoute } from "@react-navigation/native";
import { useNavigationContainerRef, useRouter, type Href } from "expo-router";
import { useCallback } from "react";
import { create } from "zustand";

import {
  focusKey,
  hasKey,
  isDirectlyBelow,
  nextAhead,
  previousPlace,
  trailStep,
  type NavState,
  type Place,
  type TrailStep,
} from "../lib/nav-trail";

type TrailStore = {
  trail: Place[];
  /** Set when a tab bar button is pressed; the next screen change starts a fresh trail. */
  tabPressed: boolean;
  /** Set when going back had to open a place again; the next screen change lands there. */
  returningTo: number | null;
  /** Places someone went back from, for the forward control; the next one is last. */
  ahead: Place[];
  /** Set when the forward control was pressed; the next screen change is that step. */
  goingForward: boolean;
};

export const useTrail = create<TrailStore>(() => ({
  trail: [],
  tabPressed: false,
  returningTo: null,
  ahead: [],
  goingForward: false,
}));

let tabPressTimer: ReturnType<typeof setTimeout> | undefined;
export function markTabPress() {
  useTrail.setState({ tabPressed: true });
  // Pressing the tab already on show may change nothing; don't let the mark wait for a later link.
  clearTimeout(tabPressTimer);
  tabPressTimer = setTimeout(() => useTrail.setState({ tabPressed: false }), 400);
}

/** Called by the root layout every time the navigation state changes. */
export function recordPlace(place: Place, state: NavState | undefined) {
  const { trail, tabPressed, returningTo, ahead, goingForward } = useTrail.getState();
  const step: TrailStep =
    returningTo !== null && returningTo <= trail.length
      ? { trail: [...trail.slice(0, returningTo), place], kind: "back", left: trail.slice(returningTo + 1) }
      : trailStep(trail, place, state, { tabPress: tabPressed });
  useTrail.setState({
    trail: step.trail,
    ahead: nextAhead(ahead, step, place, goingForward),
    tabPressed: false,
    returningTo: null,
    goingForward: step.kind === "same" ? goingForward : false,
  });
}

/** "/read/[book]/[chapter]" from the route names of a place, for opening it again. */
function hrefFor(place: Place): Href {
  const segments = place.path
    .filter((name) => !name.startsWith("__")) // the router's own root
    .flatMap((name) => name.split("/"))
    .filter((s) => s !== "index");
  return { pathname: `/${segments.join("/")}`, params: place.params } as Href;
}

/**
 * The back control for the screen this is used in. `label` is where it goes ("John 3", "Home"),
 * when someone got here by following a link; `goBack` returns there, to the same screen, chapter
 * and scroll position. With no trail it goes back within the screen's own stack, then to `fallback`.
 */
export function useBack(fallback?: Href) {
  const router = useRouter();
  const navRef = useNavigationContainerRef();
  const route = useRoute();
  const navigation = useNavigation();
  const trail = useTrail((s) => s.trail);
  const prev = previousPlace(trail, { key: route.key, path: [], params: {}, label: "" });

  const goBack = useCallback(() => {
    const state = navRef.isReady() ? (navRef.getRootState() as unknown as NavState) : undefined;
    if (prev && state) {
      if (isDirectlyBelow(state, prev.key)) {
        router.back();
        return;
      }
      const next = focusKey(state, prev.key);
      if (next) {
        navRef.resetRoot(next as never);
        return;
      }
      // The screen was closed since (for example the app reloaded); open it again.
      useTrail.setState({ returningTo: useTrail.getState().trail.length - 2 });
      router.navigate(hrefFor(prev));
      return;
    }
    // No trail (a tab was just pressed, or the page reloaded). Only step back within this screen's
    // own stack: anything further (another tab's history) lands somewhere unexpected, like Home
    // instead of the Read tab's book list. With nothing below, go to the screen's own parent.
    const own = navigation.getState() as unknown as NavState | undefined;
    if (own?.type === "stack" && (own.index ?? 0) > 0) navigation.goBack();
    else if (fallback) router.replace(fallback);
    else if (router.canGoBack()) router.back();
  }, [prev, navRef, router, fallback, navigation]);

  return { label: prev?.label ?? null, canGoBack: !!prev, goBack };
}

/**
 * The forward control's half: after going back, the place you came back from (like a browser's
 * forward), so two places can be flipped between. `label` is null when there's nowhere ahead.
 */
export function useForward() {
  const router = useRouter();
  const navRef = useNavigationContainerRef();
  const route = useRoute();
  const next = useTrail((s) => {
    const last = s.trail[s.trail.length - 1];
    // Only on the screen on show, never on one waiting underneath.
    return last && last.key === route.key ? (s.ahead[s.ahead.length - 1] ?? null) : null;
  });

  const goForward = useCallback(() => {
    if (!next) return;
    useTrail.setState({ goingForward: true });
    const state = navRef.isReady() ? (navRef.getRootState() as unknown as NavState) : undefined;
    // Still open (for example in another tab): bring that very screen back, scroll and all.
    if (state && hasKey(state, next.key)) {
      const focused = focusKey(state, next.key);
      if (focused) {
        navRef.resetRoot(focused as never);
        return;
      }
    }
    router.push(hrefFor(next));
  }, [next, navRef, router]);

  return { label: next?.label ?? null, goForward };
}
