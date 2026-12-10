export interface DiffToken {
  type: "match" | "missing" | "extra";
  expected?: string;
  typed?: string;
}

export interface DiffResult {
  tokens: DiffToken[];
  accuracy: number;
  /** A missing or added negative word, even when raw word overlap is high. */
  negationChanged: boolean;
}

/**
 * Words of a passage. Dashes join words in the Bible text ("love—it"), so they split too, and
 * a bit of punctuation standing alone (a lone dash) isn't a word to remember.
 */
function tokenize(text: string): string[] {
  return text
    .trim()
    .split(/[\s—–]+/)
    .filter((word) => normalize(word) !== "");
}

/**
 * A word reduced to what has to match: lowercase letters and digits. Apostrophes are dropped
 * whatever their shape (' ’ ‘ ʼ), so "God's" on a keyboard matches "God’s" in the text.
 */
export function normalize(word: string): string {
  return word
    .toLowerCase()
    .replace(/['’‘ʼ]/g, "")
    .replace(/[^\p{L}\p{N}]/gu, "");
}

/**
 * A hyphenated word in the verse ("full-grown", "mother-in-law") may be typed with spaces
 * ("full grown"). Joins those typed words back into one, so they count as the one word they are.
 * Typing it with the hyphen, or run together ("fullgrown"), already matches.
 */
function joinHyphenated(typed: string[], expected: string[]): string[] {
  const hyphenated = new Set(expected.filter((w) => /[\p{L}\p{N}]-[\p{L}\p{N}]/u.test(w)).map(normalize));
  if (!hyphenated.size) return typed;
  const out: string[] = [];
  for (let i = 0; i < typed.length; i++) {
    let joined = false;
    for (let k = Math.min(4, typed.length - i); k >= 2 && !joined; k--) {
      const parts = typed.slice(i, i + k);
      if (hyphenated.has(parts.map(normalize).join(""))) {
        out.push(parts.join(" "));
        i += k - 1;
        joined = true;
      }
    }
    if (!joined) out.push(typed[i]);
  }
  return out;
}

const NEGATORS = new Set(["not", "no", "never", "neither", "nor", "none", "nothing", "nobody", "nowhere", "cannot", "without"]);

function isNegator(word: string): boolean {
  return NEGATORS.has(normalize(word)) || /n['’‘ʼ]t[^\p{L}\p{N}]*$/iu.test(word);
}

export function diffVerse(expectedText: string, typedText: string): DiffResult {
  const expected = tokenize(expectedText);
  const typed = joinHyphenated(tokenize(typedText), expected);
  const expectedNorm = expected.map(normalize);
  const typedNorm = typed.map(normalize);

  const n = expectedNorm.length;
  const m = typedNorm.length;
  const lcs: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));

  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] =
        expectedNorm[i] === typedNorm[j]
          ? lcs[i + 1][j + 1] + 1
          : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }

  const tokens: DiffToken[] = [];
  let matched = 0;
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (expectedNorm[i] === typedNorm[j]) {
      tokens.push({ type: "match", expected: expected[i], typed: typed[j] });
      matched++;
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      tokens.push({ type: "missing", expected: expected[i] });
      i++;
    } else {
      tokens.push({ type: "extra", typed: typed[j] });
      j++;
    }
  }
  while (i < n) {
    tokens.push({ type: "missing", expected: expected[i] });
    i++;
  }
  while (j < m) {
    tokens.push({ type: "extra", typed: typed[j] });
    j++;
  }

  return {
    tokens,
    negationChanged: tokens.some((token) =>
      token.type !== "match" && isNegator(token.expected ?? token.typed ?? "")
    ),
    // Count missing AND extra words. Ignore case and punctuation, not extra content.
    accuracy: n + m === 0 ? 1 : (2 * matched) / (n + m),
  };
}

export function suggestGradeFromAccuracy(accuracy: number): "again" | "hard" | "good" | "easy" {
  if (accuracy >= 0.98) return "easy";
  if (accuracy >= 0.9) return "good";
  if (accuracy >= 0.7) return "hard";
  return "again";
}
