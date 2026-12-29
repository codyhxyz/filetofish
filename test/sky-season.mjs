import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { loadSea } from "./helpers/sea-module.mjs";

const { weathersIn, weatherForDate, timeBlendForDate, celestialForDate, rolledWeather, skyTuning } = await loadSea();
const year = skyTuning(null), october = skyTuning("halloween"), eve = skyTuning("halloween", true);
const at = (h, m = 0) => new Date(2026, 9, 20, h, m);

test("hallow only joins the weather list in season", () => {
  assert.deepEqual(weathersIn(null), ["dawn", "sunrise", "day", "dusk", "night", "fog", "rain"]);
  assert.deepEqual(weathersIn("halloween"), [...weathersIn(null), "hallow"]);
});

test("the October moon is low, on screen and full through the night", () => {
  for (const h of [22, 1]) {
    const c = celestialForDate(at(h), october);
    assert(c.moonVisibility > 0.99, `visible at ${h}:00`);
    /* the dock frame looks ~22 degrees up: rd.y 0.05..0.38 is open sky */
    assert(c.moon[1] > 0.05 && c.moon[1] < 0.38, `in frame at ${h}:00: ${c.moon[1]}`);
    assert(c.moonShape[0] > 0.0105 && c.moonShape[1] === 1, "big and full");
  }
  /* the year-round moon keeps its old path, which is off the top at midnight */
  const old = celestialForDate(at(0), year);
  assert.deepEqual(old.moonShape, [0.0105, 0]);
  assert(old.moon[1] > 0.5);
  assert.deepEqual(celestialForDate(at(12), october).sun, celestialForDate(at(12), year).sun, "the sun never changes");
});

test("night comes an hour early in October; the rest of the clock does not move", () => {
  assert.equal(weatherForDate(at(19, 45), year), "dusk");
  assert.equal(weatherForDate(at(19, 45), october), "night");
  assert.equal(weatherForDate(at(17, 0), october), "dusk");
  for (const h of [3, 6, 7, 12]) assert.equal(weatherForDate(at(h), october), weatherForDate(at(h), year));
  assert.deepEqual(timeBlendForDate(at(20), year), ["dusk", "night", 0.5]);
  assert.deepEqual(timeBlendForDate(at(20), october), ["dusk", "night", 1]);
});

test("on the eve every dusk and night is hallow, so midnight has no seam", () => {
  assert.equal(weatherForDate(at(18, 30), eve), "hallow");
  assert.equal(weatherForDate(at(23), eve), "hallow");
  assert.equal(weatherForDate(at(2), eve), "hallow");
  assert.equal(weatherForDate(at(12), eve), "day");
  assert.deepEqual(timeBlendForDate(at(17), eve), ["day", "hallow", 0.5]);
  assert.deepEqual(timeBlendForDate(at(23, 59), eve).slice(0, 2), ["hallow", "hallow"]);
  assert.deepEqual(timeBlendForDate(at(0, 1), eve).slice(0, 2), ["hallow", "hallow"]);
});

test("fog is likelier in October, and nothing rolls in over the eve", () => {
  /* year-round odds are the old 10% rain, 8% fog */
  assert.deepEqual([0.05, 0.15, 0.2].map(r => rolledWeather(r, year)), ["rain", "fog", null]);
  assert.equal(rolledWeather(0.25, october), "fog");
  assert(october.odds.fog > year.odds.fog);
  assert.deepEqual([0, 0.5].map(r => rolledWeather(r, eve)), [null, null]);
});

test("bats are seasonal tuning, not year-round art", () => {
  assert.deepEqual(year.bats, {});
  assert.equal(october.bats.hallow, 1);
});

test("no module but season.js asks what month it is", () => {
  const dir = new URL("../src/", import.meta.url);
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith(".js") && f !== "season.js"))
    assert.doesNotMatch(fs.readFileSync(new URL(f, dir), "utf8"), /getMonth\(/, f);
});
