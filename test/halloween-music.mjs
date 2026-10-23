import assert from "node:assert/strict";
import { test } from "node:test";
import { loadSrc } from "./helpers/load-src.mjs";
import { noteToMidi } from "../src/music-analysis.mjs";

// Force the season the way the site does (?season=halloween), whatever today is.
globalThis.location = { search: "?season=halloween" };
const music = await loadSrc("music.js");
delete globalThis.location;
const { HALLOWEEN } = await loadSrc("season.js");
const { ALL_TRACKS, TRACKS, MUSIC_TIME_SLOTS, slugForHour, getTrackIndexForHour, compileTimeline } = music;

const seasonal = ALL_TRACKS.filter(t => t.season);
const hours = Array.from({ length: 24 }, (_, h) => h);

test("in October the Halloween tracks take dusk and night, and nothing else", () => {
  assert.equal(TRACKS[getTrackIndexForHour(18)].slug, "halloween_dusk");
  assert.equal(TRACKS[getTrackIndexForHour(21)].slug, "halloween_night");
  for (const h of [0, 4, 6, 9, 12, 16]) assert.equal(slugForHour(h), slugForHour(h, null), `hour ${h}`);
  for (const h of hours) assert.equal(TRACKS[getTrackIndexForHour(h)].slug, slugForHour(h), `hour ${h} resolves`);
});

test("out of season no hour reaches a seasonal track and the year-round six stand", () => {
  for (const h of hours) assert(!seasonal.some(t => t.slug === slugForHour(h, null)), `hour ${h}`);
  assert.deepEqual(ALL_TRACKS.filter(t => !t.season).map(t => t.slug),
    ["day", "sunset", "night", "late_night", "dawn", "morning"]);
});

test("seasonal slots and tracks agree on their season", () => {
  for (const slot of MUSIC_TIME_SLOTS.filter(s => s.season)) {
    assert.equal(ALL_TRACKS.find(t => t.slug === slot.slug)?.season, slot.season, slot.slug);
  }
  assert(seasonal.length && seasonal.every(t => t.season === HALLOWEEN && TRACKS.includes(t)));
});

test("the Halloween arrangements fit the engine's 32-bar form", () => {
  for (const track of seasonal) {
    assert.equal(track.chords.length, 32, track.slug);
    assert.equal(new Set(Object.values(track.defaults)).size, 3, `${track.slug}: three distinct instruments`);
    for (const c of track.chords) assert(!c.walk || c.walk.length < track.meter, `${track.slug}: walk fits the bar`);
    const events = compileTimeline(track);
    for (const e of events) {
      noteToMidi(e.note);
      assert(e.gain > 0 && e.durBeats > 0 && e.beat < 32 * track.meter, `${track.slug}: ${JSON.stringify(e)}`);
    }
    // root-and-octave bass only lands on beats 1 and 3; anything on 2 or 4 is a walk
    assert(events.some(e => e.channel === "bass" && e.beat % 2 === 1), `${track.slug}: the bass walks`);
  }
});
