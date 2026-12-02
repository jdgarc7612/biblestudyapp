import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import {
  MAP_BOUNDS,
  PLACE_CHAPTERS,
  alsoIn,
  basemapSvg,
  chapterPlaces,
  chooseMap,
  confidence,
  inMap,
  layout,
  svgDataUri,
  versesLabel,
  viewFor,
  type BaseMap,
  type MapId,
  type PlacesData,
} from "../data/study/places/geo";

const data = JSON.parse(fs.readFileSync("data/study/places/places.json", "utf8")) as PlacesData;
const maps = JSON.parse(fs.readFileSync("data/study/places/basemaps.json", "utf8")) as Record<MapId, BaseMap>;
const books = JSON.parse(fs.readFileSync("data/bible/books.json", "utf8")) as { id: string; chapters: number }[];
const chaptersIn = Object.fromEntries(books.map((b) => [b.id, b.chapters]));

test("places: every place has a name, a today line, a short card and a point", () => {
  const ids = Object.keys(data.places);
  assert.ok(ids.length > 100);
  for (const [id, p] of Object.entries(data.places)) {
    assert.match(id, /^[a-z0-9-]+$/);
    assert.ok(p.n.trim() && p.t.trim() && p.a.trim(), `${id}: missing text`);
    assert.ok(p.a.length <= 240, `${id}: card text too long`);
    assert.ok(!/https?:|www\./.test(p.a + p.t), `${id}: no links in card text`);
    assert.ok(p.k === "p" || p.k === "a", `${id}: bad kind`);
    assert.ok(Math.abs(p.ll[0]) <= 180 && Math.abs(p.ll[1]) <= 90, `${id}: bad point`);
    if (p.k === "p") assert.ok(typeof p.c === "number" && p.c >= 0 && p.c <= 1000, `${id}: pin needs a confidence`);
    for (const [b, c, v] of p.x) {
      assert.ok(chaptersIn[b], `${id}: unknown book ${b}`);
      assert.ok(c >= 1 && c <= chaptersIn[b] && v >= 1, `${id}: bad reference ${b} ${c}:${v}`);
    }
  }
});

test("places: every chapter entry points at a known place with verses", () => {
  for (const [key, rows] of Object.entries(data.chapters)) {
    assert.ok(rows.length > 0, key);
    for (const [id, verses] of rows) {
      assert.ok(data.places[id], `${key}: unknown place ${id}`);
      assert.ok(verses.length > 0 && verses.every((v) => Number.isInteger(v) && v > 0), `${key}: bad verses for ${id}`);
    }
  }
});

test("places: PLACE_CHAPTERS matches places.json", () => {
  const fromJson: Record<string, number[]> = {};
  for (const key of Object.keys(data.chapters)) {
    const [b, c] = key.split(".");
    (fromJson[b] ??= []).push(Number(c));
  }
  const listed = Object.fromEntries(Object.entries(PLACE_CHAPTERS).map(([b, cs]) => [b, [...cs].sort((x, y) => x - y)]));
  for (const b of Object.keys(fromJson)) fromJson[b].sort((x, y) => x - y);
  assert.deepEqual(listed, fromJson);
});

test("places: base maps match their bounds", () => {
  for (const id of ["land", "med"] as MapId[]) {
    assert.deepEqual(maps[id].b, MAP_BOUNDS[id].b);
    assert.equal(maps[id].w, MAP_BOUNDS[id].w);
    assert.equal(maps[id].h, MAP_BOUNDS[id].h);
    assert.ok(maps[id].land.length > 100);
  }
});

test("places: John 4 uses the Holy Land map and numbers its towns in order", () => {
  const items = chapterPlaces(data, "john", 4);
  assert.equal(items[0].id, "galilee");
  assert.equal(chooseMap(items), "land");
  const view = viewFor("land", items, 1.6);
  assert.ok(Math.abs(view.w / view.h - 1.6) < 1e-9);
  const lay = layout("land", view, items);
  assert.equal(lay.numbers.sychar, 1, "Sychar is the first town named");
  assert.ok(lay.texts.some((t) => t.kind === "region" && t.text === "SAMARIA"), "Samaria shows as a label");
  assert.ok(lay.texts.some((t) => t.kind === "pin" && t.text.startsWith("Sychar")), "Sychar's pin is named");
  assert.ok(lay.texts.some((t) => t.kind === "water"), "a sea or river is named for orientation");
  assert.equal(lay.numbers.galilee, undefined, "areas don't get numbers");
  for (const p of lay.pins) assert.ok(p.fx >= 0 && p.fx <= 1 && p.fy >= 0 && p.fy <= 1);
});

test("places: Acts 27 uses the wider map; Jerusalem's sites share one pin", () => {
  assert.equal(chooseMap(chapterPlaces(data, "acts", 27)), "med");
  const items = chapterPlaces(data, "john", 5);
  const lay = layout("land", viewFor("land", items, 1.6), items);
  const jerusalemSites = items.filter((i) => i.place.k === "p").map((i) => lay.numbers[i.id]);
  assert.equal(new Set(jerusalemSites).size, 1, "Jerusalem, Bethesda and the Sheep Gate cluster");
});

test("places: every chapter with places can draw a map", () => {
  for (const key of Object.keys(data.chapters)) {
    const [b, c] = key.split(".");
    const items = chapterPlaces(data, b, Number(c));
    const map = chooseMap(items);
    assert.ok(map, `${key}: no map`);
    const view = viewFor(map, items, 1.6);
    assert.ok(view.w > 0 && view.h > 0 && Number.isFinite(view.x + view.y), `${key}: bad view`);
    const lay = layout(map, view, items);
    const pinsInMap = items.filter((i) => i.place.k === "p" && inMap(i.place.ll, map));
    assert.equal(pinsInMap.length, Object.keys(lay.numbers).length, `${key}: a pin fell outside its view`);
    const names = lay.texts.filter((t) => t.kind !== "pin");
    assert.ok(names.length >= 1, `${key}: no reference names, so the map is bare shapes`);
    const named = new Set(lay.texts.filter((t) => t.kind === "pin").map((t) => t.text));
    assert.ok(named.size >= Math.min(1, lay.pins.length), `${key}: no pin is named`);
  }
});

test("places: helpers", () => {
  assert.equal(confidence(842)?.label, "Known site");
  assert.equal(confidence(620)?.label, "Likely site");
  assert.equal(confidence(426)?.label, "Site debated");
  assert.equal(confidence(undefined), null);
  assert.equal(versesLabel([5]), "v. 5");
  assert.equal(versesLabel([3, 43, 45, 46, 47]), "vv. 3, 43, 45, 46…");
  const uri = svgDataUri(basemapSvg(maps.land, viewFor("land", chapterPlaces(data, "john", 4), 1.6), true));
  assert.ok(uri.startsWith("data:image/svg+xml") && !/[#<>"]/.test(uri.slice(30)), "data URI escapes # < > and quotes");
  const sychar = data.places.sychar;
  assert.deepEqual(alsoIn(sychar, "john", 4), []);
  const jerusalem = data.places.jerusalem;
  assert.ok(alsoIn(jerusalem, "matthew", 2).every(([b, c]) => !(b === "matthew" && c === 2)));
});
