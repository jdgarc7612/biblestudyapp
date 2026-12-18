import type Ionicons from "@expo/vector-icons/Ionicons";

/**
 * What's new: a short list of updates worth telling people about, newest release first.
 * The popup (components/whats-new/whats-new-popup.tsx) shows the newest release once to people
 * who used Omeora before it, never on someone's first visit; Profile > What's new keeps them all.
 *
 * To announce a release: add one entry at the top of RELEASES with a new id. Keep each line short.
 */
export interface WhatsNewItem {
  id: string;
  icon: keyof typeof Ionicons.glyphMap;
  /** AI features use the purple icon. */
  ai?: boolean;
  title: string;
  /** One line, under the title. */
  line: string;
  /** Where "Try it" goes. */
  href?: string;
  /** The Home Screen tip: shown only in a browser tab, with its steps behind "Show me". */
  homeScreenTip?: boolean;
}

export interface WhatsNewRelease {
  /** Stored once seen, so it must never change. */
  id: string;
  /** Local date, YYYY-MM-DD. */
  date: string;
  title: string;
  items: WhatsNewItem[];
}

export const RELEASES: WhatsNewRelease[] = [
  {
    id: "2026-12-17-circles",
    date: "2026-12-17",
    title: "Circles, and your church",
    items: [
      {
        id: "circles",
        icon: "people-circle-outline",
        title: "Start a circle",
        line: "A few friends check in once a week and pray for each other.",
        href: "/circles",
      },
      {
        id: "find-church",
        icon: "location-outline",
        title: "Find your church",
        line: "Pick it on the map and see who else goes there.",
        href: "/church/find",
      },
      {
        id: "tab-bar",
        icon: "apps-outline",
        title: "Make the tab bar yours",
        line: "Swap in the tabs you use most, like Circles.",
        href: "/tab-bar",
      },
      {
        id: "account",
        icon: "person-circle-outline",
        title: "Account and privacy",
        line: "Your photo, About line and birthday, all in one place.",
        href: "/account",
      },
      {
        id: "quick-checks",
        icon: "checkmark-done-outline",
        title: "New Quick Checks",
        line: "Written for each chapter, with the verse behind every answer.",
        href: "/read",
      },
      {
        id: "typed-flashcards",
        icon: "create-outline",
        title: "Type your flashcards",
        line: "Type the verse from memory and see what you missed.",
        href: "/memory",
      },
    ],
  },
  {
    id: "2026-12-09-reflect",
    date: "2026-12-09",
    title: "Reflect",
    items: [
      {
        id: "reflect",
        icon: "leaf-outline",
        title: "Reflect at the end of a chapter",
        line: "Answer one question in your own words, then pause and pray.",
        href: "/read",
      },
    ],
  },
  {
    id: "2026-12-06-nudges",
    date: "2026-12-06",
    title: "Nudges, and Ask Ora",
    items: [
      {
        id: "nudges",
        icon: "footsteps-outline",
        title: "Save a nudge",
        line: "Felt nudged to do something? Save it in two taps and look back.",
        href: "/nudge",
      },
      {
        id: "ask-ora",
        icon: "sparkles",
        ai: true,
        title: "Meet Ora",
        line: "Ask AI is now Ask Ora, your study companion.",
        href: "/ai",
      },
      {
        id: "audio-bible",
        icon: "headset-outline",
        title: "The Audio Bible",
        line: "Tap the headphones in Read to hear the chapter read aloud.",
        href: "/read",
      },
      {
        id: "memory-practice",
        icon: "bulb-outline",
        title: "Better memory practice",
        line: "First letter covers every word. Listen plays the Audio Bible.",
        href: "/memory",
      },
      {
        id: "calmer-look",
        icon: "color-palette-outline",
        title: "A calmer look",
        line: "Home, Read, Grow and Ask Ora share one clean, quiet style.",
        href: "/",
      },
    ],
  },
  {
    id: "2026-12-05-badges",
    date: "2026-12-05",
    title: "Badges for your walk",
    items: [
      {
        id: "badges",
        icon: "shield-outline",
        title: "36 badges to earn",
        line: "For reading, study, memory, prayer and friends, growing to gold.",
        href: "/badges",
      },
      {
        id: "reading-log",
        icon: "book-outline",
        title: "Chapters you've read",
        line: "Omeora keeps the chapters you read, for badges like The Gospels.",
        href: "/badges",
      },
    ],
  },
  {
    id: "2026-12-04-prayer",
    date: "2026-12-04",
    title: "Grow, and prayer that listens first",
    items: [
      {
        id: "grow-tab",
        icon: "leaf-outline",
        title: "Everything you practise, in Grow",
        line: "Studies, prayer, memory and your journal now share one tab.",
        href: "/study",
      },
      {
        id: "listen",
        icon: "ear-outline",
        title: "Listen and pray",
        line: "Be still, read slowly, then pray the passage back to God.",
        href: "/listen",
      },
      {
        id: "prayer-check-ins",
        icon: "heart-outline",
        title: "Prayer check-ins",
        line: "Prayers come back after a week, a month and three months.",
        href: "/study?section=pray",
      },
      {
        id: "answered-differently",
        icon: "return-down-forward",
        title: "Answered differently",
        line: "Mark a no or a wait as answered, and look back by month.",
        href: "/study?section=pray",
      },
    ],
  },
  {
    id: "2026-12-04",
    date: "2026-12-04",
    title: "A lot is new in Omeora",
    items: [
      {
        id: "reminders",
        icon: "notifications-outline",
        title: "Reminders",
        line: "Reading, memory and study reminders at times you pick.",
        href: "/reminders",
      },
      {
        id: "home-screen",
        icon: "phone-portrait-outline",
        title: "Add Omeora to your Home Screen",
        line: "It opens like an app, and on iPhone reminders need it.",
        homeScreenTip: true,
      },
      {
        id: "friends",
        icon: "people-outline",
        title: "Study with friends",
        line: "Add friends by username and do a guided study together.",
        href: "/friends",
      },
      {
        id: "studies",
        icon: "compass-outline",
        title: "New guided studies",
        line: "13 studies with new covers, including 30 Big Questions.",
        href: "/study/plans/big-questions",
      },
      {
        id: "verse-check",
        icon: "shield-checkmark-outline",
        ai: true,
        title: "Verse check in Ask Ora",
        line: "Every verse Ora cites opens in your Bible.",
        href: "/ai",
      },
      {
        id: "reader",
        icon: "map-outline",
        title: "A richer Reader",
        line: "Maps for the Gospels and Acts, new fonts, light or dark.",
        href: "/read",
      },
    ],
  },
];

export const LATEST_RELEASE: WhatsNewRelease | null = RELEASES[0] ?? null;

/** Facts from the saved app state that show someone used Omeora before today's visit. */
export interface UsageFacts {
  syncedUserId?: string | null;
  homeGoal?: unknown;
  lastReadDate?: string | null;
  lastMemoryCompletionDate?: string | null;
  activePlanId?: string | null;
}

export function usedBefore(s: UsageFacts): boolean {
  return Boolean(s.syncedUserId || s.homeGoal != null || s.lastReadDate || s.lastMemoryCompletionDate || s.activePlanId);
}

/**
 * Whether to show the newest release. Someone who hasn't seen any release yet and never used
 * Omeora on this device is new: they skip it, and only later releases pop up for them.
 */
export function whatsNewDecision(
  seenId: string | null,
  latestId: string | null,
  returning: boolean,
): "show" | "mark-seen" | "nothing" {
  if (!latestId || seenId === latestId) return "nothing";
  if (seenId === null && !returning) return "mark-seen";
  return "show";
}

/** Only these items appear: the Home Screen tip only where it applies. */
export function visibleItems(items: WhatsNewItem[], homeScreenTip: boolean): WhatsNewItem[] {
  return items.filter((i) => !i.homeScreenTip || homeScreenTip);
}
