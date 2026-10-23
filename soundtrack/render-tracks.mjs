#!/usr/bin/env node
/* Render the production soundtrack offline, sample for sample.

   render.py voices the old scores.json sketches with sine stand-ins. This plays
   the real thing: the `compileTimeline()` events from src/music.js through the
   same MusyngKite samples soundfont-player streams on the site, with its default
   envelope (10 ms attack, decay to 0.9, 0.3 s release) and the engine's swing.
   On the dock the music path is dry, so no reverb is added.

     node soundtrack/render-tracks.mjs                 every track, year-round and seasonal
     node soundtrack/render-tracks.mjs halloween_dusk halloween_night --out x.wav --loops 2

   Several slugs are joined into one listening file with a short gap, and the file
   is normalised as a whole so their relative levels survive. Samples are
   cached under soundtrack/previews/soundfonts/ (gitignored); the cache is parsed
   as data, never executed. */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { loadSrc } from "../test/helpers/load-src.mjs";
import { noteToMidi } from "../src/music-analysis.mjs";
import { SOUNDFONT_BANK } from "../src/music-settings.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, "previews");
const CACHE = path.join(OUT, "soundfonts", SOUNDFONT_BANK);
const SR = 44_100;
const ENVELOPE = { attack: 0.01, decay: 0.1, sustain: 0.9, release: 0.3 };  // sample-player DEFAULTS
const timeConstant = t => Math.log(t + 1) / Math.log(100);                     // adsr's getTimeConstant

const { ALL_TRACKS, compileTimeline, calculateSwungBeatTime } = await loadSrc("music.js");

async function soundfontSource(name) {
  const file = path.join(CACHE, `${name}-mp3.js`);
  if (!fs.existsSync(file)) {
    const url = `https://gleitz.github.io/midi-js-soundfonts/${SOUNDFONT_BANK}/${name}-mp3.js`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(file, await response.text());
  }
  return fs.readFileSync(file, "utf8");
}

/* -> (midi) => [left, right] Float32Arrays, decoding each note on first use */
async function loadInstrument(name) {
  const encoded = new Map();
  for (const [, note, data] of (await soundfontSource(name)).matchAll(/"([A-G]b?-?\d+)":\s*"data:audio\/mp3;base64,([^"]+)"/g)) {
    encoded.set(noteToMidi(note), data);
  }
  if (!encoded.size) throw new Error(`${name}: no samples found`);
  const decoded = new Map();
  return midi => {
    if (!decoded.has(midi)) {
      if (!encoded.has(midi)) throw new Error(`${name}: no sample for MIDI ${midi}`);
      const run = spawnSync("ffmpeg", ["-v", "error", "-i", "pipe:0", "-f", "f32le", "-ac", "2", "-ar", String(SR), "pipe:1"],
        { input: Buffer.from(encoded.get(midi), "base64"), maxBuffer: 1 << 28 });
      if (run.status !== 0) throw new Error(`${name} ${midi}: ffmpeg ${run.stderr}`);
      const pcm = new Float32Array(run.stdout.buffer, run.stdout.byteOffset, run.stdout.length / 4);
      const frames = pcm.length / 2;
      const left = new Float32Array(frames), right = new Float32Array(frames);
      for (let i = 0; i < frames; i++) { left[i] = pcm[2 * i]; right[i] = pcm[2 * i + 1]; }
      decoded.set(midi, [left, right]);
    }
    return decoded.get(midi);
  };
}

function envelopeAt(t, held) {
  const { attack, decay, sustain, release } = ENVELOPE;
  const level = s => s < attack ? s / attack
    : sustain + (1 - sustain) * Math.exp(-(s - attack) / timeConstant(decay));
  return t < held ? level(t) : level(held) * Math.exp(-(t - held) / timeConstant(release));
}

async function renderTrack(track, loops) {
  const voices = {};
  for (const [channel, name] of Object.entries(track.defaults)) voices[channel] = await loadInstrument(name);
  const events = compileTimeline(track);
  const beatSec = 60 / track.bpm;
  const loopSec = track.chords.length * track.meter * beatSec;
  const frames = Math.ceil((loops * loopSec + 3) * SR);
  const left = new Float32Array(frames), right = new Float32Array(frames);
  for (let loop = 0; loop < loops; loop++) {
    for (const event of events) {
      const beat = event.isSwung ? calculateSwungBeatTime(event.beat, track) : event.beat;
      const start = Math.round((loop * loopSec + beat * beatSec) * SR);
      const held = event.durBeats * beatSec;
      const [sl, sr] = voices[event.channel](noteToMidi(event.note));
      const length = Math.min(sl.length, Math.ceil((held + ENVELOPE.release) * SR), frames - start);
      for (let i = 0; i < length; i++) {
        const g = event.gain * envelopeAt(i / SR, held);
        left[start + i] += sl[i] * g;
        right[start + i] += sr[i] * g;
      }
    }
  }
  return { left, right };
}

function peakOf({ left, right }) {
  let peak = 0;
  for (let i = 0; i < left.length; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  return peak;
}

function writeWav(file, parts, gapSec = 2) {
  const gap = Math.round(gapSec * SR);
  const frames = parts.reduce((sum, p) => sum + p.left.length, 0) + gap * (parts.length - 1);
  const peak = Math.max(...parts.map(peakOf));
  const gain = 0.89 / peak;  // peak at -1 dBFS; tracks in one file keep their relative levels
  const data = Buffer.alloc(frames * 4);
  let offset = 0;
  parts.forEach((p, k) => {
    for (let i = 0; i < p.left.length; i++, offset += 4) {
      data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, p.left[i] * gain)) * 32767), offset);
      data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, p.right[i] * gain)) * 32767), offset + 2);
    }
    if (k + 1 < parts.length) offset += gap * 4;
  });
  const header = Buffer.alloc(44);
  header.write("RIFF", 0); header.writeUInt32LE(36 + data.length, 4); header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(2, 22);
  header.writeUInt32LE(SR, 24); header.writeUInt32LE(SR * 4, 28); header.writeUInt16LE(4, 32);
  header.writeUInt16LE(16, 34); header.write("data", 36); header.writeUInt32LE(data.length, 40);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.concat([header, data]));
  return gain;
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { out: { type: "string" }, loops: { type: "string", default: "1" } },
});
const unknown = positionals.filter(slug => !ALL_TRACKS.some(t => t.slug === slug));
if (unknown.length) throw new Error(`unknown track(s): ${unknown.join(", ")}`);
const tracks = positionals.length ? positionals.map(slug => ALL_TRACKS.find(t => t.slug === slug)) : ALL_TRACKS;

const parts = [];
for (const track of tracks) {
  const part = await renderTrack(track, Number(values.loops));
  // A raw peak above 1.0 would clip on the site too: the music bus has no limiter.
  console.log(`${track.slug.padEnd(16)} ${(part.left.length / SR).toFixed(1).padStart(6)}s  raw peak ${peakOf(part).toFixed(2)}`);
  parts.push(part);
}
const file = path.resolve(values.out || path.join(OUT, `${tracks.length === 1 ? tracks[0].slug : "soundtrack"}.sf.wav`));
const gain = writeWav(file, parts);
console.log(`wrote ${file} (${gain >= 1 ? "+" : ""}${(20 * Math.log10(gain)).toFixed(1)} dB to peak at -1 dBFS)`);
