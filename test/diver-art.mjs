import test from "node:test";
import assert from "node:assert/strict";
import { drawDiver, FRAME, FRAMES, VARIANTS } from "../src/diver-art.mjs";

const { w, h } = FRAME, W = w * FRAMES.length;
const LOOK = { suit: 0.1, helmet: 0.1, eyes: 0.1, charm: 0.05 };
/* the middle and both ends of every one of n steps */
const sweep = (n) => Array.from({ length: n }, (_, i) => [i / n + 1e-9, (i + 0.5) / n, (i + 1) / n - 1e-9]).flat();
const each = (field, steps) => sweep(steps).map((v) => drawDiver({ ...LOOK, [field]: v }));
const key = (a) => Buffer.from(a.buffer).toString("latin1");

/* one frame as rows of "r,g,b,a", "" where clear */
function frame(atlas, name) {
  const f = FRAMES.indexOf(name);
  return Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => {
    const k = (y * W + f * w + x) * 4;
    return atlas[k + 3] ? atlas.slice(k, k + 4).join() : "";
  }));
}
const box = (rows, x0, y0, x1, y1) => rows.slice(y0, y1 + 1).map((r) => r.slice(x0, x1 + 1));

test("the atlas is one row of frames in the agreed order", () => {
  assert.deepEqual(FRAME, { w: 48, h: 56 });
  assert.deepEqual(FRAMES, ["study0", "study1", "notice", "wave0", "wave1", "idle0", "blink", "talk0", "talk1", "swim0", "swim1", "swim2", "point"]);
  assert.equal(drawDiver(LOOK).length, 48 * 13 * 56 * 4);
});

test("every variant draws, in colours the dither passes clean", () => {
  const levels = new Set([0, 64, 128, 191, 255]);
  for (const field of Object.keys(VARIANTS)) for (const atlas of each(field, VARIANTS[field])) {
    for (let k = 0; k < atlas.length; k += 4) {
      const a = atlas[k + 3];
      assert.ok(a === 0 || a === 200 || a === 255);
      if (a) assert.ok(levels.has(atlas[k]) && levels.has(atlas[k + 1]) && levels.has(atlas[k + 2]));
    }
  }
});

test("each look float reaches all of its variants and has no dead end", () => {
  for (const field of Object.keys(VARIANTS)) {
    const n = VARIANTS[field], seen = new Set(sweep(n).filter((_, i) => i % 3 === 1).map((v) => key(drawDiver({ ...LOOK, [field]: v }))));
    assert.equal(seen.size, n, field);
    drawDiver({ ...LOOK, [field]: 0 });
    drawDiver({ ...LOOK, [field]: 1 - Number.EPSILON });
  }
  assert.ok(VARIANTS.suit >= 8 && VARIANTS.helmet >= 4 && VARIANTS.eyes >= 4 && VARIANTS.charm >= 4);
});

test("the same look is always the same person", () => {
  assert.equal(key(drawDiver(LOOK)), key(drawDiver({ ...LOOK })));
});

test("every frame has a body and a light; the standing ones have their feet down", () => {
  for (const charm of sweep(VARIANTS.charm)) {
    const atlas = drawDiver({ ...LOOK, charm });
    for (const name of FRAMES) {
      const rows = frame(atlas, name), px = rows.flat();
      assert.ok(px.filter(Boolean).length > 700, name);
      assert.ok(px.filter((p) => p.endsWith(",200")).length >= 20, `${name} glows`);
      const feet = rows[h - 1].map((p, x) => p ? x : -1).filter((x) => x >= 0);
      if (name.startsWith("swim")) assert.equal(feet.length, 0, `${name} is off the ground`);
      else assert.ok(Math.abs((feet[0] + feet.at(-1)) / 2 - w / 2) <= 1.5, `${name} stands on the middle`);
    }
  }
});

test("standing still means standing still", () => {
  for (const helmet of sweep(5)) {
    const atlas = drawDiver({ ...LOOK, helmet }), idle = frame(atlas, "idle0");
    for (const name of ["blink", "talk0", "talk1"]) {
      const f = frame(atlas, name);
      assert.deepEqual(box(f, 0, 48, 47, 55), box(idle, 0, 48, 47, 55), `${name} boots`);
      assert.deepEqual(box(f, 10, 36, 30, 47), box(idle, 10, 36, 30, 47), `${name} trunk`);
    }
    /* a blink happens behind the glass and nowhere else */
    const blink = frame(atlas, "blink");
    idle.forEach((row, y) => row.forEach((p, x) => {
      if (p !== blink[y][x]) assert.ok(x >= 18 && x < 34 && y >= 12 && y < 28, `blink moved ${x},${y}`);
    }));
    assert.notDeepEqual(blink, idle);
  }
});
