/**
 * A die-struck shield with a recessed enamel face and a raised emblem.
 * The same vector art scales from Profile thumbnails to the unlock celebration.
 */
import type { BadgeGlyph } from "./badges";

const SHIELD = "M14 18 Q14 10 22 10 H98 Q106 10 106 18 V62 C106 94 86 116 60 130 C34 116 14 94 14 62Z";
const METAL = { 1: "#C9975E", 2: "#B9C6D6", 3: "#E2B84E" } as const;
const W = "url(#stamp)";
const T = "rgba(255,255,255,.38)";
const G = "url(#metal)";
const INK = "#241D16";
const ALLOYS = {
  1: ["#FFE1B9", "#8F4C2C", "#542616"],
  2: ["#F8FCFF", "#64758B", "#273647"],
  3: ["#FFF2BC", "#A6732F", "#59350D"],
} as const;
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
  bible: (c) =>
    `<rect x="42" y="38" width="38" height="50" rx="3" fill="${W}"/><rect x="42" y="38" width="7" height="50" rx="2" fill="${T}"/><rect x="77" y="41" width="3" height="44" fill="${T}"/><rect x="61" y="47" width="4.5" height="22" rx="1" fill="${c}"/><rect x="55" y="53" width="16.5" height="4.5" rx="1" fill="${c}"/><path d="M68 86 V96 L70.5 93.5 L73 96 V86Z" fill="${G}"/>`,
  shelf: () =>
    [
      [34, 46, 40],
      [47, 40, 46],
      [60, 44, 42],
      [73, 38, 48],
    ]
      .map(([x, y, h], i) => `<rect x="${x}" y="${y}" width="11" height="${h}" rx="1.5" fill="${i % 2 ? T : W}"/><rect x="${x}" y="${y + 6}" width="11" height="3" fill="${G}"/><rect x="${x}" y="${y + h - 9}" width="11" height="2" fill="${G}"/>`)
      .join("") + `<rect x="30" y="86" width="60" height="3.5" rx="1.75" fill="${W}"/>`,
  lyre: () =>
    `<path d="M52 46 V82 M60 46 V82 M68 46 V82" stroke="${T}" stroke-width="1.8"/><path d="M45 84 C36 70 38 54 46 43" stroke="${W}" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M75 84 C84 70 82 54 74 43" stroke="${W}" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M43 46 H77" stroke="${W}" stroke-width="4" stroke-linecap="round"/><rect x="40" y="81" width="40" height="7" rx="3.5" fill="${W}"/><circle cx="46" cy="42" r="3.5" fill="${G}"/><circle cx="74" cy="42" r="3.5" fill="${G}"/>`,
  lens: (c) =>
    `<rect x="32" y="40" width="38" height="46" rx="3" fill="${T}"/><path d="M38 50 H62 M38 57 H58 M38 78 H52" stroke="${W}" stroke-width="2.5" stroke-linecap="round"/><path d="M77 74 L88 85" stroke="${G}" stroke-width="7" stroke-linecap="round"/><circle cx="67" cy="63" r="13" fill="${c}" stroke="${W}" stroke-width="5"/><path d="M60 60 H74 M60 66 H70" stroke="${W}" stroke-width="2.2" stroke-linecap="round"/>`,
  summit: (c) =>
    `<path d="M26 86 L52 48 L62 62 L72 52 L94 86Z" fill="${W}"/><path d="M52 48 L58 57 L52 55 L47 58Z" fill="${T}"/><path d="M38 86 C48 80 44 72 54 68 C60 65 56 60 52 56" stroke="${c}" stroke-opacity=".55" stroke-width="2" stroke-dasharray="3 3" fill="none"/><path d="M52 48 V34" stroke="${W}" stroke-width="2.5" stroke-linecap="round"/><path d="M52.5 34 L65 38 L52.5 42Z" fill="${G}"/>`,
  laurel: () => {
    const leaf = (deg: number, side: number) => {
      const r = (deg * Math.PI) / 180;
      const x = 60 + Math.cos(r) * 23;
      const y = 63 + Math.sin(r) * 23;
      return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="6" ry="2.7" fill="${W}" transform="rotate(${(deg + 90 + side * 35).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`;
    };
    return (
      [108, 134, 160, 186, 212, 238].map((d) => leaf(d, -1)).join("") +
      [72, 46, 20, -6, -32, -58].map((d) => leaf(d, 1)).join("") +
      `<path d="M50 63 L57 70 L71 55" stroke="${G}" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M60 86 L54 92 M60 86 L66 92" stroke="${G}" stroke-width="2.6" stroke-linecap="round"/>`
    );
  },
  highlight: (c) =>
    `<rect x="36" y="40" width="44" height="48" rx="3" fill="${W}"/><path d="M42 50 H74 M42 57 H70 M42 78 H66" stroke="${c}" stroke-opacity=".45" stroke-width="2.2" stroke-linecap="round"/><rect x="40" y="63" width="36" height="8" rx="2" fill="${G}"/><path d="M42 67 H72" stroke="${c}" stroke-opacity=".7" stroke-width="2.2" stroke-linecap="round"/>`,
  signpost: () =>
    `<rect x="57" y="38" width="6" height="50" rx="2" fill="${W}"/><path d="M63 43 H82 L88 48.5 L82 54 H63Z" fill="${W}"/><path d="M57 57 H38 L32 62.5 L38 68 H57Z" fill="${T}"/><path d="M63 71 H80 L86 76.5 L80 82 H63Z" fill="${G}"/><path d="M46 88 H74" stroke="${T}" stroke-width="3" stroke-linecap="round"/>`,
  heart: (c) =>
    `<path d="M60 86 C42 74 33 64 33 54 C33 45 40 39 48 39 C54 39 58 43 60 47 C62 43 66 39 72 39 C80 39 87 45 87 54 C87 64 78 74 60 86Z" fill="${W}"/><path d="M60 58 C55 55 49 55 45 56.5 V68.5 C49 67.5 55 67.5 60 70.5Z" fill="${c}" fill-opacity=".75"/><path d="M60 58 C65 55 71 55 75 56.5 V68.5 C71 67.5 65 67.5 60 70.5Z" fill="${c}" fill-opacity=".75"/><path d="M60 39 V33" stroke="${G}" stroke-width="2.4" stroke-linecap="round"/>`,
  cards: (c) =>
    `<rect x="46" y="36" width="40" height="30" rx="3" fill="${T}"/><rect x="41" y="45" width="40" height="30" rx="3" fill="${T}"/><rect x="36" y="54" width="40" height="32" rx="3" fill="${W}"/><path d="M42 63 H70 M42 70 H70 M42 77 H62" stroke="${c}" stroke-opacity=".45" stroke-width="2.2" stroke-linecap="round"/>`,
  target: (c) =>
    `<circle cx="58" cy="65" r="24" fill="${W}"/><circle cx="58" cy="65" r="16.5" fill="${c}"/><circle cx="58" cy="65" r="9.5" fill="${W}"/><circle cx="58" cy="65" r="4" fill="${G}"/><path d="M60 63 L84 39" stroke="${G}" stroke-width="2.6" stroke-linecap="round"/><path d="M84 39 L84 31 M84 39 L92 39 M80 35 L80 28 M80 35 L87 35" stroke="${G}" stroke-width="2.2" stroke-linecap="round"/>`,
  flag: (c) =>
    `<path d="M32 88 C40 80 54 80 62 88Z" fill="${T}"/><path d="M44 86 V36" stroke="${W}" stroke-width="4" stroke-linecap="round"/><path d="M46 38 C56 33 64 44 78 38 V61 C64 67 56 56 46 61Z" fill="${W}"/><path d="M54 50 L59.5 55.5 L70 45" stroke="${c}" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="44" cy="35" r="3" fill="${G}"/>`,
  hands: (c) =>
    `<path d="M59.5 38 C55 38 53 42 52.5 48 L50 66 C49 72 45 78 39 82 L47 89 C54 84 59.5 78 59.5 72Z" fill="${W}"/><path d="M60.5 38 C65 38 67 42 67.5 48 L70 66 C71 72 75 78 81 82 L73 89 C66 84 60.5 78 60.5 72Z" fill="${W}"/><path d="M60 40 V73" stroke="${c}" stroke-opacity=".6" stroke-width="1.6"/><path d="M38 83 L46 90 M82 83 L74 90" stroke="${G}" stroke-width="5" stroke-linecap="round"/><path d="M44 36 L47 40 M76 36 L73 40 M60 28 V32" stroke="${G}" stroke-width="2.2" stroke-linecap="round"/>`,
  olive: () => {
    const pts: [number, number, number][] = [
      [45, 79, -1],
      [51, 71, 1],
      [57, 64, -1],
      [64, 57, 1],
      [71, 50, -1],
      [78, 43, 1],
    ];
    const leaves = pts
      .map(([x, y, side]) => {
        const lx = x + side * 6;
        const ly = y + side * 5;
        return `<ellipse cx="${lx}" cy="${ly}" rx="8" ry="3.2" fill="${W}" transform="rotate(${side > 0 ? 10 : -100} ${lx} ${ly})"/>`;
      })
      .join("");
    return `<path d="M36 88 C48 76 62 58 84 38" stroke="${W}" stroke-width="3" fill="none" stroke-linecap="round"/>${leaves}<circle cx="49" cy="84" r="3.4" fill="${G}"/><circle cx="66" cy="66" r="3.4" fill="${G}"/><circle cx="62" cy="49" r="3.4" fill="${G}"/>`;
  },
  stillwater: (c) =>
    `<circle cx="60" cy="50" r="13" fill="${G}"/><circle cx="66.5" cy="45.5" r="11.5" fill="${c}"/><circle cx="38" cy="42" r="1.6" fill="${W}"/><circle cx="84" cy="52" r="1.6" fill="${W}"/><circle cx="78" cy="38" r="1.2" fill="${W}"/><path d="M28 70 H92" stroke="${W}" stroke-width="3.5" stroke-linecap="round"/><path d="M38 78 H82" stroke="${T}" stroke-width="3" stroke-linecap="round"/><path d="M48 86 H72" stroke="${T}" stroke-width="3" stroke-linecap="round"/><path d="M56 74 H64" stroke="${G}" stroke-width="2" stroke-linecap="round" opacity=".8"/>`,
  candle: () =>
    `<circle cx="60" cy="45" r="15" fill="${W}" opacity=".12"/><rect x="51" y="56" width="18" height="30" rx="2" fill="${W}"/><path d="M51 58 H58 V64 C58 66 55 66 55 64 V61 H51Z" fill="${T}"/><path d="M60 56 V50" stroke="${W}" stroke-width="1.6"/><path d="M60 34 C67 42 67 49 60 52 C53 49 53 42 60 34Z" fill="${G}"/><path d="M60 42 C62.5 45.5 62.5 48 60 49.5 C57.5 48 57.5 45.5 60 42Z" fill="${W}" opacity=".7"/><rect x="42" y="84" width="36" height="5" rx="2.5" fill="${T}"/>`,
  quill: (c) =>
    `<path d="M87 33 C70 34 52 47 46 70 L44 81 L51 76 C69 70 81 54 87 33Z" fill="${W}"/><path d="M84 37 L46 79" stroke="${c}" stroke-opacity=".5" stroke-width="1.4"/><path d="M60 57 L53 56 M66 51 L60 49 M72 45 L67 42 M64 60 L62 66 M70 54 L69 60" stroke="${c}" stroke-opacity=".3" stroke-width="1.2"/><path d="M44.5 80 L40 88" stroke="${G}" stroke-width="2.6" stroke-linecap="round"/><path d="M32 89 C38 86 44 92 52 88" stroke="${G}" stroke-width="2" fill="none" stroke-linecap="round"/>`,
  margin: (c) =>
    `<rect x="36" y="38" width="46" height="50" rx="3" fill="${W}"/><path d="M50 38 V88" stroke="${c}" stroke-opacity=".5" stroke-width="1.5"/><path d="M55 48 H76 M55 55 H76 M55 62 H72 M55 69 H76 M55 76 H70" stroke="${c}" stroke-opacity=".35" stroke-width="2" stroke-linecap="round"/><path d="M39.5 50 C41 47 44 47 46 49 M39.5 57 H46 M39.5 66 C41 63 44 63 46 65" stroke="${G}" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M86 52 L91 57 L78 72 L72 74 L74 68Z" fill="${G}"/>`,
  marker: () =>
    `<rect x="30" y="76" width="54" height="9" rx="2.5" fill="${G}" opacity=".9"/><g transform="rotate(40 66 54)"><rect x="58" y="28" width="16" height="34" rx="3" fill="${W}"/><rect x="58" y="52" width="16" height="5" fill="${T}"/><path d="M59 62 H73 L69.5 72 H62.5Z" fill="${W}"/><path d="M62.5 72 H69.5 L68.5 77 H63.5Z" fill="${G}"/></g>`,
  bookmark: (c) =>
    `<path d="M43 35 H77 V89 L60 76 L43 89Z" fill="${W}"/><path d="M60 46 C61 53 63 55 70 57 C63 59 61 61 60 68 C59 61 57 59 50 57 C57 55 59 53 60 46Z" fill="${c}"/><path d="M84 38 C84.4 40.6 85.4 41.6 88 42 C85.4 42.4 84.4 43.4 84 46 C83.6 43.4 82.6 42.4 80 42 C82.6 41.6 83.6 40.6 84 38Z" fill="${G}"/>`,
  scroll: (c) =>
    `<rect x="38" y="44" width="44" height="38" fill="${W}"/><rect x="31" y="40" width="10" height="46" rx="5" fill="${T}"/><rect x="79" y="40" width="10" height="46" rx="5" fill="${T}"/><path d="M45 53 H75 M45 60 H70" stroke="${c}" stroke-opacity=".45" stroke-width="2.2" stroke-linecap="round"/><path d="M50 70 L57 76.5 L71 63" stroke="${G}" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  letters: () =>
    `<rect x="30" y="42" width="60" height="42" rx="9" fill="${T}"/><text x="46" y="75" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="30" fill="${W}">α</text><text x="74" y="75" text-anchor="middle" font-family="'Times New Roman', Georgia, serif" font-weight="700" font-size="28" fill="${G}">א</text>`,
  pair: () =>
    `<circle cx="45" cy="48" r="8" fill="${W}"/><circle cx="75" cy="48" r="8" fill="${T}"/><path d="M30 84 C30 70 37 62 45 62 C53 62 60 70 60 84Z" fill="${W}"/><path d="M60 84 C60 70 67 62 75 62 C83 62 90 70 90 84Z" fill="${T}"/><path d="M60 38 V48 M55 43 H65" stroke="${G}" stroke-width="3" stroke-linecap="round"/>`,
  megaphone: () =>
    `<path d="M38 56 L72 42 V84 L38 70Z" fill="${W}"/><rect x="31" y="54" width="9" height="18" rx="2.5" fill="${T}"/><path d="M46 72 L50 86" stroke="${T}" stroke-width="5" stroke-linecap="round"/><path d="M80 52 C84 57 84 69 80 74 M86 46 C93 54 93 72 86 80" stroke="${G}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`,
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
  calendar: () =>
    `<rect x="37" y="38" width="46" height="48" rx="6" fill="${W}"/><path d="M37 53 H83" stroke="${G}" stroke-width="3"/><path d="M48 32 V44 M72 32 V44" stroke="${G}" stroke-width="5" stroke-linecap="round"/><path d="M49 67 L56 74 L72 61" fill="none" stroke="#534332" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`,
  trail: () =>
    `<path d="M32 43 L51 36 L69 43 L87 36 V82 L69 89 L51 82 L32 89Z" fill="${W}"/><path d="M51 36 V82 M69 43 V89" stroke="#574836" stroke-opacity=".45" stroke-width="1.5"/><path d="M41 75 C49 66 56 75 63 63 S76 59 79 51" stroke="#584538" stroke-width="2.8" stroke-dasharray="2 4" stroke-linecap="round" fill="none"/><circle cx="79" cy="51" r="4.2" fill="${G}"/>`,
  tablets: () =>
    `<path d="M35 83 V50 A12 12 0 0 1 59 50 V83Z M62 83 V50 A12 12 0 0 1 86 50 V83Z" fill="${W}"/><path d="M42 56 H52 M42 64 H52 M42 72 H52 M69 56 H79 M69 64 H79 M69 72 H79" stroke="#534332" stroke-opacity=".6" stroke-width="2" stroke-linecap="round"/>`,
  sealed: () =>
    `<rect x="31" y="46" width="58" height="34" rx="5" fill="${W}"/><path d="M33 49 L60 68 L87 49 M33 77 L49 63 M87 77 L71 63" fill="none" stroke="#715641" stroke-width="1.6"/><circle cx="60" cy="68" r="7.8" fill="${G}" stroke="#6A4532" stroke-width="1.1"/><path d="M60 64 V72 M56 67 H64" stroke="#6A4532" stroke-width="1.3"/>`,
  steps: () =>
    `<path d="M34 82 H48 V69 H61 V57 H74 V43 H87 V89 H34Z" fill="${W}"/><path d="M37 69 L49 57 L49 63 L63 48 L63 53 L76 39" stroke="${G}" stroke-width="2.1" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="76" cy="39" r="3.5" fill="${G}"/>`,
  anchor: () =>
    `<circle cx="60" cy="43" r="7.5" fill="none" stroke="${W}" stroke-width="4"/><path d="M60 51 V86 M47 61 H73 M35 68 C38 81 51 88 60 88 C69 88 82 81 85 68 M35 68 L34 78 M85 68 L86 78" fill="none" stroke="${W}" stroke-width="4" stroke-linecap="round"/><path d="M35 68 L44 72 M85 68 L76 72" stroke="${G}" stroke-width="3.5" stroke-linecap="round"/>`,
  star: () =>
    `<path d="M60 38 L66.5 55 L84 56.5 L70.5 68 L75 85 L60 75.5 L45 85 L49.5 68 L36 56.5 L53.5 55Z" fill="${W}"/><circle cx="60" cy="63" r="6" fill="${G}"/>`,
};

const mix = (hex: string, lift: number) =>
  "#" +
  [1, 3, 5]
    .map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - Math.abs(lift)) + (lift > 0 ? 255 * lift : 0)).toString(16).padStart(2, "0"))
    .join("");

const inner = (s: number) => `transform="translate(60 70) scale(${s}) translate(-60 -70)"`;
const escape = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Where a study badge's cover picture sits, in the shield's 120 x 140 units. */
export const MEDALLION = { cx: 60, cy: 64, r: 25 } as const;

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
  /**
   * Leave the middle for a picture laid over it (a study's cover): draws a round frame at
   * MEDALLION instead of the glyph.
   */
  medallion?: boolean;
  /**
   * How much of the label to write in the metal tip: all of it, the number alone (bigger), or
   * nothing (the tip keeps its metal). Small badges can't fit readable words, so callers say
   * what fits and show the rest beside the badge.
   */
  tipText?: "full" | "number" | "none";
}

export function badgeSvg(o: BadgeArtOptions): string {
  const color = o.locked ? "#9AA1AD" : o.color;
  const metal = o.locked ? 2 : (o.metal ?? 1);
  const trim = METAL[metal];
  const [light, shade, deep] = ALLOYS[metal];
  const clip = `b${o.id.replace(/[^a-z0-9]/gi, "")}`;
  const label = o.locked ? null : o.label;
  const pips =
    o.tier > 0 && !o.locked
      ? Array.from({ length: Math.min(o.tier, 4) }, (_, i) => {
          const x = 60 + (i - (Math.min(o.tier, 4) - 1) / 2) * 9;
          return `<path d="M${x} 17 l1.4 3.2 3.2 1.4 -3.2 1.4 -1.4 3.2 -1.4 -3.2 -3.2 -1.4 3.2 -1.4Z" fill="url(#stamp)" stroke="${deep}" stroke-width=".7"/>`;
        }).join("")
      : "";
  const glyph = o.medallion
    ? `<circle cx="${MEDALLION.cx}" cy="${MEDALLION.cy}" r="${MEDALLION.r + 3}" fill="url(#metal)" stroke="${light}" stroke-width="1.2"/><circle cx="${MEDALLION.cx}" cy="${MEDALLION.cy}" r="${MEDALLION.r}" fill="${deep}"/>`
    : GLYPHS[o.glyph](color);
  const moved = label ? `<g transform="translate(60 52) scale(.86) translate(-60 -64)">${glyph}</g>` : glyph;
  const long = (label?.number.length ?? 0) > 2;
  const text = o.tipText ?? "full";
  const number = (size: number, y: number) =>
    `<text x="60" y="${y}" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="${size}" fill="${INK}" letter-spacing="-.3">${escape(label!.number)}</text>`;
  const tip = label
    ? `<g clip-path="url(#${clip})"><rect x="0" y="94" width="120" height="50" fill="url(#metal)"/><rect x="0" y="94" width="120" height="1.4" fill="#fff" opacity=".6"/></g>` +
      (text === "full"
        ? number(long ? 13 : 15, long ? 110 : 111) +
          `<text x="60" y="118.5" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="5.6" fill="${INK}" fill-opacity=".75" letter-spacing="1">${escape(label.unit.toUpperCase())}</text>`
        : text === "number"
          ? number(long ? 16 : 19, long ? 114 : 115)
          : "")
    : "";
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 140">` +
    `<defs><clipPath id="${clip}"><path d="${SHIELD}" ${inner(.86)}/></clipPath>
      <linearGradient id="metal" x1="0" y1="0" x2=".8" y2="1" gradientUnits="objectBoundingBox">
        <stop stop-color="${light}"/><stop offset=".28" stop-color="${trim}"/><stop offset=".5" stop-color="${shade}"/>
        <stop offset=".66" stop-color="${light}"/><stop offset=".86" stop-color="${trim}"/><stop offset="1" stop-color="${shade}"/>
      </linearGradient>
      <linearGradient id="face" x2=".85" y2="1"><stop stop-color="${mix(color,.24)}"/><stop offset=".42" stop-color="${color}"/><stop offset="1" stop-color="${mix(color,-.6)}"/></linearGradient>
      <linearGradient id="stamp" x2=".45" y2="1"><stop stop-color="#fff8e8"/><stop offset=".42" stop-color="${light}"/><stop offset="1" stop-color="${trim}"/></linearGradient>
      <linearGradient id="bevel" x2="1" y2="1"><stop stop-color="${light}"/><stop offset=".49" stop-color="${shade}"/><stop offset="1" stop-color="${deep}"/></linearGradient>
      <radialGradient id="shadow"><stop stop-color="#12151a" stop-opacity=".32"/><stop offset="1" stop-color="#12151a" stop-opacity="0"/></radialGradient>
    </defs>` +
    `<ellipse cx="62" cy="128" rx="42" ry="10" fill="url(#shadow)"/>
      <path d="${SHIELD}" transform="translate(1.2 4)" fill="${deep}"/>
      <path d="${SHIELD}" fill="url(#bevel)" stroke="${shade}" stroke-width=".7"/>
      <path d="${SHIELD}" ${inner(.95)} fill="url(#metal)"/>
      <path d="${SHIELD}" ${inner(.86)} fill="url(#face)" stroke="${deep}" stroke-width="1.7"/>
      <path d="${SHIELD}" ${inner(.8)} fill="none" stroke="${light}" stroke-opacity=".36" stroke-width="1"/>
      <g clip-path="url(#${clip})">
        <path d="M0 0 L120 0 L120 29 L0 74Z" fill="#fff" opacity=".09"/>
        ${o.medallion ? "" : `<g transform="translate(.7 2)" opacity=".3">${moved.replace(/fill="(?!none)[^"]+"/g, 'fill="#16130f"').replace(/stroke="(?!none)[^"]+"/g, 'stroke="#16130f"')}</g>`}
        ${moved}
      </g>${pips}${tip}</svg>`
  );
}

export const badgeDataUri = (o: BadgeArtOptions) => `data:image/svg+xml;utf8,${encodeURIComponent(badgeSvg(o))}`;
