/**
 * iPhone Duo layouts. The Duo is the only phone whose screen Safari reports as 466 x 678 points at
 * 3x (Josh's whatismyviewport screenshots, Dec 4, 2026); it reports that size closed and open.
 * Everything here returns null for any other screen, so every other phone keeps today's layout.
 *
 * Closed (the front screen) the window is at most 678 points on its long side; open it is wider
 * (669 x 951 as a Home Screen app). The front screen keeps an 84-point strip for the time and Wi-Fi;
 * with viewport-fit=cover (set only on the Duo, in app/+html.tsx) the page can draw there, and the
 * strip shows up as the larger left or right safe-area inset.
 */

export const DUO_SCREEN = { width: 466, height: 678, scale: 3 } as const;
/**
 * The inner screen, open. Safari keeps reporting the front screen's size when the Duo is open,
 * but the iPhone app sees the inner screen itself: 669 x 951 points, the size of Josh's open
 * screenshots (Dec 4, 2026).
 */
export const DUO_OPEN_SCREEN = { width: 669, height: 951, scale: 3 } as const;

/** True for the Duo's front or inner screen, in either orientation. */
export function isDuoScreen(screenWidth: number, screenHeight: number, scale: number): boolean {
  const short = Math.min(screenWidth, screenHeight);
  const long = Math.max(screenWidth, screenHeight);
  if (Math.round(scale) !== DUO_SCREEN.scale) return false;
  return (
    (short === DUO_SCREEN.width && long === DUO_SCREEN.height) ||
    (short === DUO_OPEN_SCREEN.width && long === DUO_OPEN_SCREEN.height)
  );
}

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface DuoLayout {
  /** "cover" is the front screen (closed); "open" is the inner screen. */
  screen: "cover" | "open";
  landscape: boolean;
  /** Where the tab bar goes: in a side rail, or along the bottom as on other phones. */
  tabs: "left" | "right" | "bottom";
  /** Width of the side rail (fills the strip when there is one). */
  railWidth: number;
  /** Space at the top of the rail kept clear for the time and Wi-Fi. */
  railTop: number;
  /** Space at the foot of the rail kept clear. */
  railBottom: number;
  /** Open only: the two halves either side of the fold, side by side (row) or stacked (column). */
  split: "row" | "column" | null;
}

/** Narrowest rail when there is no strip to fill. */
const RAIL_MIN = 76;
/** A side inset this wide is the Duo's status strip, not a rounded corner. */
const STRIP_MIN = 40;

export function duoLayout(
  screen: { width: number; height: number; scale: number },
  win: { width: number; height: number },
  insets: Insets,
): DuoLayout | null {
  if (!isDuoScreen(screen.width, screen.height, screen.scale)) return null;
  const long = Math.max(win.width, win.height);
  if (long < 300) return null;
  const open = long > DUO_SCREEN.height + 8;
  const landscape = win.width > win.height;

  // Open and upright: the strip is at the top, so the tabs stay along the bottom.
  if (open && !landscape) {
    return { screen: "open", landscape, tabs: "bottom", railWidth: 0, railTop: 0, railBottom: 0, split: "column" };
  }
  const side: "left" | "right" = insets.left > insets.right + 10 ? "left" : "right";
  const strip = side === "left" ? insets.left : insets.right;
  const inStrip = strip >= STRIP_MIN;
  // The front screen turned sideways: the tabs float along the bottom like YouVersion and TikTok
  // on the Duo (Josh, Dec 31), centered, which also keeps them clear of the selfie camera.
  if (!open && landscape) {
    return { screen: "cover", landscape, tabs: "bottom", railWidth: 0, railTop: 0, railBottom: 0, split: null };
  }
  // The rail only earns its place inside the status strip. Where the page can't draw there (the
  // strip is outside the window), a rail would squeeze the content, so the tabs stay along the
  // bottom as on other phones.
  if (!inStrip) {
    return { screen: open ? "open" : "cover", landscape, tabs: "bottom", railWidth: 0, railTop: 0, railBottom: 0, split: open ? "row" : null };
  }
  return {
    screen: open ? "open" : "cover",
    landscape,
    tabs: side,
    railWidth: Math.max(strip, RAIL_MIN),
    // The time and Wi-Fi sit at the top of the strip: about 160 points on the front screen,
    // 110 open (from Josh's screenshots).
    railTop: inStrip ? (open ? 124 : 176) : 12,
    railBottom: 16,
    split: open ? "row" : null,
  };
}

/**
 * The keyboard opening on the web shrinks the window height and leaves the width alone. On the
 * Duo that looks like a rotation (portrait becomes "landscape") or a fold, so the reader would
 * rebuild the note sheet: the field jumps to the top and the keyboard never stays up. A real
 * turn or fold changes the width. A keyboard is a large height drop, not the small one from the
 * browser's address bar.
 */
export function isKeyboardResize(
  previous: { width: number; height: number },
  next: { width: number; height: number },
): boolean {
  if (previous.width !== next.width) return false;
  const shrink = previous.height - next.height;
  if (shrink < 140) return false;
  return shrink / previous.height <= 0.62;
}

/**
 * The insets screens should pad by. Open and sideways with the tabs in the status strip, the time
 * and Wi-Fi live in the strip beside the page, so the top inset iOS still reports is only an empty
 * band above the page: drop it. Every other case keeps the insets as they are.
 */
export function duoInsets(layout: DuoLayout | null, insets: Insets): Insets {
  if (layout?.screen === "open" && layout.landscape && layout.tabs !== "bottom" && insets.top > 0) {
    return { ...insets, top: 0 };
  }
  return insets;
}

/**
 * Runs in the page's <head> before the app loads (see app/+html.tsx): on the Duo, asks to draw
 * into the status strip (viewport-fit=cover) and marks the page so CSS can keep sheets clear of the
 * strip. A see-through status bar (black-translucent) was tried in PR 76: it never reached the strip
 * and left an empty band under the tabs on the inner screen, so it is gone.
 * Plain ES5 so it can be inlined as a string.
 */
export const DUO_HEAD_SCRIPT = `(function(){try{var s=window.screen,a=Math.min(s.width,s.height),b=Math.max(s.width,s.height);if(a!==${DUO_SCREEN.width}||b!==${DUO_SCREEN.height}||Math.round(window.devicePixelRatio||1)!==${DUO_SCREEN.scale})return;var m=document.querySelector('meta[name="viewport"]');if(m&&m.content.indexOf("viewport-fit")<0){var n=document.createElement("meta");n.name="viewport";n.content=m.content+", viewport-fit=cover";m.parentNode.replaceChild(n,m);}document.documentElement.setAttribute("data-duo","1");}catch(e){}})();`;

/**
 * Sheets and pop-ups open in their own layer over the whole page. On the Duo that layer is kept
 * out of the status strip on the side the rail is on (html[data-duo-rail], set by useDuo), so a
 * sheet's close button never sits under the time. The transform makes the layer the frame its
 * fixed-position children fill.
 */
export const DUO_HEAD_STYLE = `html[data-duo-rail] body>div:not(#root){position:fixed;top:0;bottom:0;left:0;right:0;transform:translateZ(0);pointer-events:none}html[data-duo-rail] body>div:not(#root)>*{pointer-events:auto}html[data-duo-rail="right"] body>div:not(#root){right:env(safe-area-inset-right,0px)}html[data-duo-rail="left"] body>div:not(#root){left:env(safe-area-inset-left,0px)}`;
