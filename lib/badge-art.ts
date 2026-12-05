/**
 * Draws a badge as an SVG string: the flat shield of faith (Ephesians 6:16) in its area's colour,
 * one white icon, pips for the tier, and, for badges with a number, the point of the shield cast
 * in the tier's metal with the number set into it. The art matches the approved "Omeora Badge Art".
 */
import type { BadgeGlyph } from "./badges";

const SHIELD = "M14 18 Q14 10 22 10 H98 Q106 10 106 18 V62 C106 94 86 116 60 130 C34 116 14 94 14 62Z";
const METAL = { 1: "#C9975E", 2: "#B9C6D6", 3: "#E2B84E" } as const;
const W = "#ffffff";
const T = "rgba(255,255,255,.38)";
const G = "#F6CF7A";
const INK = "#1d2433";
const FONT = "-apple-system, BlinkMacSystemFont, 'Helvetica Neue', Arial, sans-serif";

const GLYPHS: Record<BadgeGlyph, (c: string) => string> = {
  lamp: () =>
    `<path d="M36 72 C36 64 46 61 56 62 L76 59 C81 58.5 81 64.5 76 65 L66 67 C63 74 55 78 47 78 C40 78 36 76 36 72Z" fill="${W}"/><path d="M36 69 C30 66 29 75 36 74" stroke="${W}" stroke-width="3" fill="none" stroke-linecap="round"/><ellipse cx="47" cy="64.5" rx="5.5" ry="1.6" fill="${T}"/><path d="M77.5 60 C72 54 75 47 78 40 C81 47 84 54 78.5 60Z" fill="${G}"/><rect x="32" y="80" width="56" height="3.5" rx="1.75" fill="${T}"/>`,
  book: () =>
    `<path d="M60 50 C52 45 42 44 32 46 V82 C42 80 52 81 60 86Z" fill="${W}"/><path d="M60 50 C68 45 78 44 88 46 V82 C78 80 68 81 60 86Z" fill="${W}"/><path d="M60 50 V86" stroke="${T}" stroke-width="1.5"/><path d="M38 56 H53 M38 62 H53 M38 68 H50 M67 56 H82 M67 62 H82 M67 68 H79" stroke="${T}" stroke-width="2" stroke-linecap="round"/><path d="M76 45 V58 L79.5 55 L83 58 V45" fill="${G}"/>`,
  sprout: () =>
    `<path d="M60 86 C47 77 42 68 47 62 C51 58 57 60 60 65 C63 60 69 58 73 62 C78 68 73 77 60 86Z" fill="${T}"/><path d="M60 78 V54" stroke="${W}" stroke-width="3" stroke-linecap="round"/><path d="M60 58 C50 58 44 50 45 44 C53 43 60 49 60 58Z" fill="${W}"/><path d="M60 54 C67 51 74 45 78 46 C77 54 68 58 60 54Z" fill="${W}"/>`,
  dove: (c) =>
    `<path d="M48 64 C45 52 51 40 66 33 C65 44 67 53 63 64Z" fill="${T}"/><path d="M24 62 L33 68 L24 76 L34 73 C42 80 54 82 64 79 C72 77 78 72 80 66 L87 64 L80 61 C78 56 72 55 68 58 C66 61 64 63 58 63 C48 63 40 66 34 68Z" fill="${W}"/><path d="M52 65 C50 54 56 44 70 38 C69 48 70 56 66 65Z" fill="${W}"/><circle cx="75" cy="60" r="1.5" fill="${c}"/><path d="M86 64 C90 66 92 70 91 74" stroke="${G}" stroke-width="1.8" fill="none" stroke-linecap="round"/><ellipse cx="89.5" cy="69" rx="2.8" ry="1.4" fill="${G}" transform="rotate(50 89.5 69)"/><ellipse cx="93.5" cy="71" rx="2.8" ry="1.4" fill="${G}" transform="rotate(110 93.5 71)"/>`,
  journal: (c) =>
    `<rect x="40" y="42" width="38" height="46" rx="3" fill="${W}"/><rect x="40" y="42" width="6" height="46" rx="2" fill="${T}"/><path d="M52 54 H71 M52 61 H71 M52 68 H66" stroke="${c}" stroke-opacity=".45" stroke-width="2.2" stroke-linecap="round"/><path d="M84 46 L90 52 L70 76 L63 78 L65 71Z" fill="${G}"/>`,
  ask: () =>
    `<path d="M32 50 Q32 44 38 44 H82 Q88 44 88 50 V72 Q88 78 82 78 H52 L42 87 V78 H38 Q32 78 32 72Z" fill="${W}"/><path d="M60 50 C61 57 63 59 70 61 C63 63 61 65 60 72 C59 65 57 63 50 61 C57 59 59 57 60 50Z" fill="#7B5CC4"/><path d="M74 50 C74.4 52.6 75.4 53.6 78 54 C75.4 54.4 74.4 55.4 74 58 C73.6 55.4 72.6 54.4 70 54 C72.6 53.6 73.6 52.6 74 50Z" fill="#B9A2EC"/>`,
  together: () =>
    `<circle cx="45" cy="47" r="7" fill="${W}"/><circle cx="75" cy="47" r="7" fill="${W}"/><path d="M33 72 C33 62 39 57 45 57 C51 57 57 62 57 72Z" fill="${T}"/><path d="M63 72 C63 62 69 57 75 57 C81 57 87 62 87 72Z" fill="${T}"/><path d="M60 70 C53 66 44 66 36 68 V86 C44 84 53 84 60 88Z" fill="${W}"/><path d="M60 70 C67 66 76 66 84 68 V86 C76 84 67 84 60 88Z" fill="${W}"/><path d="M60 70 V88" stroke="${T}" stroke-width="1.4"/>`,
  wreath: () => {
    const leaves = Array.from({ length: 10 }, (_, i) => {
      const x = 32 + i * 6;
      const y = i % 2 ? 86 : 82;
      return `<ellipse cx="${x}" cy="${y}" rx="5" ry="2.4" fill="${W}" transform="rotate(${i % 2 ? 25 : -25} ${x} ${y})"/>`;
    }).join("");
    return `<rect x="37" y="56" width="7" height="26" rx="1.5" fill="${W}"/><rect x="50" y="56" width="7" height="26" rx="1.5" fill="${T}"/><rect x="63" y="56" width="7" height="26" rx="1.5" fill="${T}"/><rect x="76" y="56" width="7" height="26" rx="1.5" fill="${T}"/><path d="M40.5 44 C37 49 37.5 52.5 40.5 54 C43.5 52.5 44 49 40.5 44Z" fill="${G}"/>${leaves}`;
  },
  cross: () =>
    `<path d="M41 86 C48 80 72 80 79 86Z" fill="${T}"/><rect x="55.5" y="36" width="9" height="47" rx="1.5" fill="${W}"/><rect x="43" y="47" width="34" height="8" rx="1.5" fill="${W}"/>`,
  sunrise: () => {
    const rays = [-60, -30, 0, 30, 60]
      .map((a) => {
        const r = (a * Math.PI) / 180;
        const x1 = 60 + Math.sin(r) * 24;
        const y1 = 76 - Math.cos(r) * 24;
        const x2 = 60 + Math.sin(r) * 32;
        const y2 = 76 - Math.cos(r) * 32;
        return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${G}" stroke-width="3" stroke-linecap="round"/>`;
      })
      .join("");
    return `${rays}<path d="M40 76 A20 20 0 0 1 80 76Z" fill="${G}"/><rect x="30" y="76" width="60" height="4" rx="2" fill="${W}"/><path d="M38 86 H82" stroke="${T}" stroke-width="3" stroke-linecap="round"/>`;
  },
  star: () =>
    `<path d="M60 38 L66.5 55 L84 56.5 L70.5 68 L75 85 L60 75.5 L45 85 L49.5 68 L36 56.5 L53.5 55Z" fill="${W}"/><circle cx="60" cy="63" r="6" fill="${G}"/>`,
};

const mix = (hex: string) =>
  "#" +
  [1, 3, 5]
    .map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.45 + 255 * 0.55).toString(16).padStart(2, "0"))
    .join("");

const inner = (s: number) => `transform="translate(60 70) scale(${s}) translate(-60 -70)"`;
const escape = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export interface BadgeArtOptions {
  glyph: BadgeGlyph;
  color: string;
  /** 0 for an untiered badge; otherwise the tier earned (pips) and its metal. */
  tier: number;
  metal?: 1 | 2 | 3;
  label?: { number: string; unit: string } | null;
  locked?: boolean;
  /** Unique within the page, for the clip path. */
  id: string;
}

export function badgeSvg(o: BadgeArtOptions): string {
  const color = o.locked ? "#9AA1AD" : o.color;
  const trim = o.locked ? "#C9CDD4" : o.tier && o.metal ? METAL[o.metal] : mix(o.color);
  const clip = `b${o.id.replace(/[^a-z0-9]/gi, "")}`;
  const label = o.locked ? null : o.label;
  const pips =
    o.tier > 0 && !o.locked
      ? Array.from({ length: Math.min(o.tier, 4) }, (_, i) => {
          const x = 60 + (i - (Math.min(o.tier, 4) - 1) / 2) * 9;
          return `<path d="M${x} 17 l1.4 3.2 3.2 1.4 -3.2 1.4 -1.4 3.2 -1.4 -3.2 -3.2 -1.4 3.2 -1.4Z" fill="${trim}"/>`;
        }).join("")
      : "";
  const glyph = GLYPHS[o.glyph](color);
  const moved = label ? `<g transform="translate(60 52) scale(.86) translate(-60 -64)">${glyph}</g>` : glyph;
  const long = (label?.number.length ?? 0) > 2;
  const tip = label
    ? `<g clip-path="url(#${clip})"><rect x="0" y="94" width="120" height="50" fill="${trim}"/><rect x="0" y="94" width="120" height="1.4" fill="#fff" opacity=".6"/></g>` +
      `<text x="60" y="${long ? 110 : 111}" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="${long ? 13 : 15}" fill="${INK}" letter-spacing="-.3">${escape(label.number)}</text>` +
      `<text x="60" y="118.5" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="5.6" fill="${INK}" fill-opacity=".75" letter-spacing="1">${escape(label.unit.toUpperCase())}</text>`
    : "";
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 140">` +
    `<defs><clipPath id="${clip}"><path d="${SHIELD}" ${inner(0.9)}/></clipPath></defs>` +
    `<path d="${SHIELD}" fill="${trim}"/><path d="${SHIELD}" ${inner(0.9)} fill="${color}"/>` +
    `<g clip-path="url(#${clip})"><path d="M0 0 L120 0 L120 30 L0 74Z" fill="#fff" opacity=".07"/><g${o.locked ? ' opacity=".75"' : ""}>${moved}</g></g>` +
    `<path d="${SHIELD}" ${inner(0.81)} fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.3"/>${pips}${tip}</svg>`
  );
}

export const badgeDataUri = (o: BadgeArtOptions) => `data:image/svg+xml;utf8,${encodeURIComponent(badgeSvg(o))}`;
