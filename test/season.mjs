import assert from "node:assert/strict";
import { test } from "node:test";
import { loadSrc } from "./helpers/load-src.mjs";

const { HALLOWEEN, resolveSeason, inSeason, season } = await loadSrc("season.js");

const day = (m, d) => new Date(2026, m, d, 12);

test("October is Halloween, and only October", () => {
  assert.deepEqual(resolveSeason("", day(9, 1)), { season: HALLOWEEN, eve: false });
  assert.deepEqual(resolveSeason("", day(9, 31)), { season: HALLOWEEN, eve: true });
  assert.deepEqual(resolveSeason("", day(8, 30)), { season: null, eve: false });
  assert.deepEqual(resolveSeason("", day(10, 1)), { season: null, eve: false });
});

test("the query string overrides the calendar", () => {
  assert.equal(resolveSeason("?season=halloween", day(3, 2)).season, HALLOWEEN);
  assert.deepEqual(resolveSeason("?season=eve", day(3, 2)), { season: HALLOWEEN, eve: true });
  assert.deepEqual(resolveSeason("?season=none", day(9, 31)), { season: null, eve: false });
  assert.deepEqual(resolveSeason("?wx=night", day(3, 2)), { season: null, eve: false });
});

test("inSeason keeps year-round items and drops other seasons' items", () => {
  assert(inSeason({}, null));
  assert(inSeason({}, HALLOWEEN));
  assert(inSeason({ season: HALLOWEEN }, HALLOWEEN));
  assert(!inSeason({ season: HALLOWEEN }, null));
});

test("loads without a window", () => {
  assert(season === null || season === HALLOWEEN);
});
