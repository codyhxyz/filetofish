import assert from "node:assert/strict";
import { test } from "node:test";
import { loadSrc } from "./helpers/load-src.mjs";

const { makeFish, strBytes, SPECIES, dexRows, dexProgress } = await loadSrc("genome.js");
const { FORMS, castPool } = await loadSrc("halloween.js");

const H = "halloween";
const meta = (name, size, type = "") => ({ name, size, type, bytes: strBytes(name + size) });
const files = Array.from({ length: 1500 }, (_, i) =>
  meta(`file-${i}${[".png", ".mp3", ".ts", ".pdf", ".zip", ".otf", ".bin", ".mov"][i % 8]}`, (i * 7919) % 50000000 * (i % 3)));
const traits = f => JSON.stringify({ ...f, file: undefined });

test("out of season, fish are exactly what they were before October existed", () => {
  /* pinned from the dock as it was live without a season module (4325523) */
  for (const [name, size, fish, key, rarity, hue] of [
    ["file-0.png", 0, "Ghost Minnow", "special/ghost", "Mythic", 21.8708],
    ["file-7.mov", 55433, "Tin Marlin", "torpedo/4", "Rare", 233.2562],
    ["file-101.otf", 1599638, "Tin Dace", "perch/4", "Common", 323.1333],
    ["file-1234.ts", 9772046, "Sallow Toadfish", "angler/2", "Common", 138.1554],
    ["file-2999.mov", 47498162, "Dappled Hound", "shark/2", "Common", 232.0178],
  ]) {
    const f = makeFish(meta(name, size), undefined, null);
    assert.deepEqual([f.name, f.speciesKey, f.rarity, +f.hue.toFixed(4)], [fish, key, rarity, hue]);
    assert.equal(f.season, undefined);
  }
  for (const m of files) assert(!makeFish(m, undefined, null).season, "no costume outside October");
});

test("in October the same file is always the same fish", () => {
  const turned = new Set();
  for (const m of files) {
    const a = makeFish(m, undefined, H), b = makeFish({ ...m, bytes: [...m.bytes] }, undefined, H);
    assert.equal(traits(a), traits(b));
    /* a shared link carries only the hash, and must land on the same costume */
    assert.equal(traits(makeFish({ ...m, bytes: [] }, a.hash, H)), traits(a));
    if (a.season) turned.add(a.speciesKey);
    /* a costume changes what a fish wears, never the body its hash grew */
    const plain = makeFish(m, undefined, null);
    for (const k of ["arch", "rarity", "pFront", "pBack", "depth", "girth", "tail", "cm", "hash"])
      assert.equal(a[k], plain[k], k);
  }
  assert.deepEqual([...turned].sort(), FORMS.map(m => m.key).sort(), "every form turns up in a folder");
});

test("the dex counts October only in October, and keeps what you caught", () => {
  const seasonal = SPECIES.filter(s => s.season);
  assert.equal(seasonal.length, FORMS.length);
  assert.deepEqual(dexProgress({}, null), { n: 0, total: 39 }, "completion unchanged out of season");
  assert.deepEqual(dexProgress({}, H), { n: 0, total: 39 + FORMS.length });
  assert(!dexRows({}, null).some(s => s.season), "no empty October slots outside October");
  const trophy = { [seasonal[0].key]: { r: "Rare" }, "perch/0": { r: "Common" } };
  assert.deepEqual(dexProgress(trophy, null), { n: 2, total: 40 }, "a trophy shows, and counts, all year");
  assert.deepEqual(dexRows(trophy, null).filter(s => s.season).map(s => s.key), [seasonal[0].key]);
});

test("free casts restock in October, and more on the eve", () => {
  const base = [{ name: "a.txt", size: 1 }];
  assert.deepEqual(castPool(base, null, false), base);
  const october = castPool(base, H, false), eve = castPool(base, H, true);
  assert(october.length > base.length && eve.length > october.length);
  for (const s of eve.slice(1)) {
    const f = makeFish({ ...s, bytes: strBytes(s.name + s.size) }, undefined, H);
    assert(f.season, `${s.name} should come up in costume`);
  }
});
