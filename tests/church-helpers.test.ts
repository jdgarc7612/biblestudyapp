import test from "node:test";
import assert from "node:assert/strict";
import {
  churchInitials,
  milesLabel,
  newPlaces,
  parseOverpass,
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
