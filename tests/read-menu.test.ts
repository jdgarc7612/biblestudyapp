import test from "node:test";
import assert from "node:assert/strict";

import { isKeyboardResize } from "../lib/duo";
import {
  besideMenuSheetMaxHeight,
  keyboardLiftFromFrame,
  menuChromeHeight,
  placePlayerBesideMenu,
  playFromVerse,
  readBottomInset,
  selectionAfterVerseTap,
  sheetLift,
  studySheetFrame,
  verseMenuSheetMaxHeight,
} from "../lib/read-menu";

test("a verse tap selects, including while audio is playing", () => {
  // Playback is not an input. The same tap opens the menu for one verse and for a range.
  assert.deepEqual(selectionAfterVerseTap(null, 8), { anchor: 8, focus: 8 });
  assert.deepEqual(selectionAfterVerseTap({ anchor: 8, focus: 8 }, 9), { anchor: 8, focus: 9 });
  assert.deepEqual(selectionAfterVerseTap({ anchor: 9, focus: 8 }, 7), { anchor: 9, focus: 7 });
  assert.equal(selectionAfterVerseTap({ anchor: 8, focus: 8 }, 8), null);
  assert.deepEqual(selectionAfterVerseTap({ anchor: 8, focus: 9 }, 8), { anchor: 8, focus: 8 });
});

test("Play from here starts at the first verse of the selection", () => {
  assert.equal(playFromVerse(8, 9), 8);
  assert.equal(playFromVerse(9, 8), 8);
  assert.equal(playFromVerse(8, 8), 8);
});

test("the bottom safe area is added only when the tab bar is not already there", () => {
  assert.equal(readBottomInset(true, 34), 0);
  assert.equal(readBottomInset(false, 34), 34);
  assert.equal(readBottomInset(false, 0), 0);
});

test("the verse menu stays above the audio player", () => {
  const chrome = menuChromeHeight({ audioOpen: true, hint: false });
  const max = verseMenuSheetMaxHeight({
    columnHeight: 700,
    headerHeight: 56,
    playerHeight: 96,
    menuChrome: chrome,
    bottomInset: 0,
    cap: 300,
  });
  assert.equal(max, 300);
  assert.ok(56 + 96 + chrome + max <= 700);

  // Landscape phone: no room for the scrolling sheet, so it does not push the player off the screen.
  const short = verseMenuSheetMaxHeight({
    columnHeight: 236,
    headerHeight: 56,
    playerHeight: 96,
    menuChrome: chrome,
    bottomInset: 0,
    cap: 140,
  });
  assert.equal(short, 0);
});

test("a short landscape puts the player beside the menu instead of on top of it", () => {
  const chrome = menuChromeHeight({ audioOpen: true, hint: true });
  const tight = {
    columnHeight: 236,
    columnWidth: 568,
    headerHeight: 56,
    playerHeight: 96,
    menuChrome: chrome,
    bottomInset: 0,
    playerOpen: true,
    menuOpen: true,
  };
  assert.equal(placePlayerBesideMenu(tight), true);
  const actions = menuChromeHeight({ audioOpen: true, hint: false });
  const sheet = besideMenuSheetMaxHeight({
    columnHeight: tight.columnHeight,
    headerHeight: tight.headerHeight,
    menuChrome: actions,
    bottomInset: 0,
  });
  assert.ok(sheet > 0);
  assert.ok(56 + actions + sheet <= 236);

  assert.equal(placePlayerBesideMenu({ ...tight, columnWidth: 320, columnHeight: 600 }), false);
  assert.equal(placePlayerBesideMenu({ ...tight, playerOpen: false }), false);
  assert.equal(placePlayerBesideMenu({ ...tight, menuOpen: false }), false);
  assert.equal(
    placePlayerBesideMenu({ ...tight, columnHeight: 800, columnWidth: 900 }),
    false,
    "a tall screen keeps the player above the menu",
  );
});

test("the study sheet sits above the keyboard and keeps the note field on screen", () => {
  assert.deepEqual(studySheetFrame(800, 0), { top: 96, height: 704 });
  assert.deepEqual(studySheetFrame(800, 300), { top: 0, height: 500 });
  const landscape = studySheetFrame(320, 200);
  assert.ok(landscape.height >= 160);
  assert.ok(landscape.top + landscape.height <= 320);
  assert.equal(sheetLift(800, 500, 0), 300);
  assert.equal(sheetLift(800, 500, 300), 300);
  assert.equal(sheetLift(800, 800, 0), 0);
  assert.equal(keyboardLiftFromFrame(800, 500, 300), 300);
  assert.equal(keyboardLiftFromFrame(500, 500, 300), 0);
  assert.equal(keyboardLiftFromFrame(800, 0, 280), 280);
});

test("a keyboard shrink is not a Duo fold or a rotation", () => {
  assert.equal(isKeyboardResize({ width: 466, height: 678 }, { width: 466, height: 400 }), true);
  assert.equal(isKeyboardResize({ width: 669, height: 951 }, { width: 669, height: 560 }), true);
  assert.equal(isKeyboardResize({ width: 466, height: 678 }, { width: 678, height: 466 }), false);
  assert.equal(isKeyboardResize({ width: 466, height: 678 }, { width: 669, height: 951 }), false);
  assert.equal(isKeyboardResize({ width: 466, height: 678 }, { width: 466, height: 600 }), false);
  assert.equal(isKeyboardResize({ width: 800, height: 600 }, { width: 800, height: 100 }), false);
});
