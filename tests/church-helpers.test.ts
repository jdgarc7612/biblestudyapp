import test from "node:test";
import assert from "node:assert/strict";
import {
  churchInitials,
  mergePlaces,
  milesLabel,
  nameMatches,
  newPlaces,
  overpassQuery,
  parseNominatim,
  parseOverpass,
  pointAt,
  searchWord,
  tileFor,
  websiteHost,
  type ChurchCard,
  type MapPlace,
} from "../lib/church-helpers";

test("websiteHost keeps just the site's name", () => {
  assert.equal(websiteHost("https://www.GraceFW.org/about"), "gracefw.org");
  assert.equal(websiteHost("gracefw.org"), "gracefw.org");
  assert.equal(websiteHost("not a site"), null);
  assert.equal(websiteHost(null), null);
});

test("churchInitials skips small words", () => {
  assert.equal(churchInitials("Grace Fellowship Church"), "GF");
  assert.equal(churchInitials("The Church of the Redeemer"), "R");
  assert.equal(churchInitials("Church"), "C");
});

test("milesLabel reads naturally", () => {
  assert.equal(milesLabel(100), "Nearby");
  assert.equal(milesLabel(1609.34 * 2.345), "2.3 mi");
  assert.equal(milesLabel(1609.34 * 12.6), "13 mi");
  assert.equal(milesLabel(null), null);
});

test("parseOverpass keeps named Christian places, nearest first, once each", () => {
  const json = {
    elements: [
      { type: "node", id: 1, lat: 33.6, lon: -101.9, tags: { name: "Far Church", religion: "christian" } },
      { type: "way", id: 2, center: { lat: 33.5, lon: -101.85 }, tags: { name: "Near Church", "addr:street": "Main St", "addr:housenumber": "12", "addr:city": "Lubbock", "addr:state": "TX" } },
      { type: "way", id: 2, center: { lat: 33.5, lon: -101.85 }, tags: { name: "Near Church" } },
      { type: "node", id: 3, lat: 33.5, lon: -101.85, tags: { religion: "christian" } },
      { type: "node", id: 4, lat: 33.5, lon: -101.85, tags: { name: "Mosque", religion: "muslim" } },
    ],
  };
  const out = parseOverpass(json, { lat: 33.5, lon: -101.85 });
  assert.deepEqual(out.map((p) => p.name), ["Near Church", "Far Church"]);
  assert.equal(out[0].address, "12 Main St, Lubbock, TX");
  assert.equal(parseOverpass(null, null).length, 0);
});

test("newPlaces leaves out churches already in Omeora", () => {
  const place = (name: string, lat: number): MapPlace => ({ osm: name, name, address: null, lat, lon: -101.85, website: null, distance: null });
  const church = { id: "c1", name: "Grace Church", address: null, lat: 33.5, lon: -101.85, website: null, logo: null, verified: false, members: 1, you_know: 0 } as ChurchCard;
  const out = newPlaces([place("The Grace Church", 33.5001), place("Grace Church", 33.6), place("Hope", 33.5)], [church]);
  assert.deepEqual(out.map((p) => p.osm), ["Grace Church", "Hope"]);
});

test("tileFor finds the tile and the spot inside it", () => {
  const t = tileFor(0, 0, 1);
  assert.deepEqual(t, { x: 1, y: 1, px: 0, py: 0 });
  const l = tileFor(33.58, -101.86, 12);
  assert.ok(l.px >= 0 && l.px < 256 && l.py >= 0 && l.py < 256);
});

test("nameMatches finds a church by its main words, in any order", () => {
  assert.ok(nameMatches("Turning Point Church", "Turning point community church"));
  assert.ok(nameMatches("Turning Point Community Church", "turning poi"));
  assert.ok(nameMatches("Turning Point Church", "point turning"));
  assert.ok(!nameMatches("Grace Church", "turning point"));
  assert.ok(nameMatches("Hope Community Church", "community church"));
  assert.ok(!nameMatches("Grace Church", "community"));
  assert.ok(nameMatches("Anything", "  "));
});

test("searchWord sends the server one main word", () => {
  assert.equal(searchWord("Turning point community church"), "turning");
  assert.equal(searchWord("the church"), "church");
  assert.equal(searchWord(""), "");
});

test("overpassQuery asks for every church around, with no cap", () => {
  const q = overpassQuery(33.5, -101.85);
  assert.ok(q.includes("around:24000,33.50000,-101.85000"));
  assert.ok(q.endsWith("out center tags;"));
  assert.ok(q.includes('[!"religion"]'));
});

test("parseNominatim keeps churches, not other places with the same words", () => {
  const rows = [
    { osm_type: "way", osm_id: 5, lat: "33.55", lon: "-101.9", name: "Church on the Rock", category: "amenity", type: "place_of_worship", address: { house_number: "5", road: "Elm St", city: "Lubbock" }, extratags: { website: "cotr.org" } },
    { osm_type: "node", osm_id: 6, lat: "33.5", lon: "-101.85", name: "Rock Shop", category: "shop", type: "gift" },
    { osm_type: "node", osm_id: 7, lat: "33.5", lon: "-101.85", name: "Temple", type: "place_of_worship", extratags: { religion: "jewish" } },
    { osm_type: "way", osm_id: 5, lat: "33.55", lon: "-101.9", name: "Church on the Rock", type: "place_of_worship" },
  ];
  const out = parseNominatim(rows, { lat: 33.5, lon: -101.85 });
  assert.deepEqual(out.map((p) => p.osm), ["way/5"]);
  assert.equal(out[0].address, "5 Elm St, Lubbock");
  assert.equal(out[0].website, "cotr.org");
  assert.equal(parseNominatim(null, null).length, 0);
});

test("mergePlaces keeps each place once, nearest first", () => {
  const p = (osm: string, distance: number): MapPlace => ({ osm, name: osm, address: null, lat: 0, lon: 0, website: null, distance });
  assert.deepEqual(mergePlaces([p("a", 5), p("b", 1)], [p("a", 5), p("c", 3)]).map((x) => x.osm), ["b", "c", "a"]);
});

test("pointAt undoes tileFor", () => {
  const t = tileFor(33.58, -101.86, 14);
  const back = pointAt(t.x * 256 + t.px, t.y * 256 + t.py, 14);
  assert.ok(Math.abs(back.lat - 33.58) < 0.001 && Math.abs(back.lon + 101.86) < 0.001);
});
