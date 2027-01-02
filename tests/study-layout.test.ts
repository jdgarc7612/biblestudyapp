import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { studyLayout, studyTextSize } from "../lib/study-layout";
import { DEFAULT_TEXT_SIZE, TEXT_SIZES } from "../lib/reading-prefs";

test("study typography shares the reader's five text sizes and handles invalid saved values", () => {
  for (let i = 0; i < TEXT_SIZES.length; i++) {
    const { fontSize, lineHeight } = TEXT_SIZES[i];
    assert.deepEqual(studyTextSize(i), { fontSize, lineHeight });
  }
  assert.deepEqual(studyTextSize(undefined), studyTextSize(DEFAULT_TEXT_SIZE));
  assert.deepEqual(studyTextSize(-1), studyTextSize(0));
  assert.deepEqual(studyTextSize(99), studyTextSize(4));
});

test("small screens and larger system text reflow, while normal Duo can split", () => {
  assert.equal(studyLayout(320, 1).compact, true);
  assert.equal(studyLayout(390, 1).compact, false);
  assert.equal(studyLayout(390, 1.25).compact, true);
  assert.equal(studyLayout(390, 2).coverTitleBelow, true);
  assert.equal(studyLayout(867, 1).splitReadable, true);
  assert.equal(studyLayout(867, 1.5).splitReadable, false);
  assert.equal(studyLayout(390, 1).splitReadable, false);
  assert.equal(studyLayout(867, 1).coverTitleBelow, false);
});

test("guided study entry points share the same reader settings and do not disable font scaling", () => {
  for (const path of ["components/plans/weekly-plan-screen.tsx", "app/(tabs)/study/plans/[id].tsx"]) {
    const source = readFileSync(path, "utf8");
    assert.match(source, /<StudyReadingSettings \/>/);
    assert.match(source, /<StudyText\b/);
    assert.match(source, /studyScreen/);
    assert.doesNotMatch(source, /allowFontScaling=\{false\}/);
  }
  const settings = readFileSync("components/plans/study-reading-settings.tsx", "utf8");
  assert.match(settings, /<ReadingSettingsSheet[^>]*scope="study"/);
  const passage = readFileSync("components/plans/reading-text.tsx", "utf8");
  assert.match(passage, /studyTextSize\(useAppStore\(\(s\) => s.readerTextSize\)\)/);
  assert.match(passage, /useReadingFont\(\)/);
});
