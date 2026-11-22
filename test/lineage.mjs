import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { colourTree, shadeHSL } from "../src/lineage.mjs";

// the ocean's own tree builder, so the shape under test is the shape in use
const ocean = fs.readFileSync(new URL("../src/ocean.js", import.meta.url), "utf8");
const ctx = vm.createContext({});
vm.runInContext(ocean.slice(ocean.indexOf("function buildTree"), ocean.indexOf("function toPlaces")) +
  ";globalThis.buildTree = buildTree;", ctx);

const KINDS = ["image", "video", "audio", "code", "doc", "archive", "other"];
const put = (out, path, n, fam) => { for (let i = 0; i < n; i++) out.push({ path, name: `f${i}`, fam }); };
const deal = files => ({ files, ...colourTree(ctx.buildTree(files), KINDS) });
const gap = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
const within = (files, prefix) => files.filter(f => f.path === prefix || f.path.startsWith(prefix + "/"));
// the widest two files under a folder sit apart on the wheel
const spread = fs_ => Math.max(...fs_.map(a => Math.max(...fs_.map(b => gap(a.shade.hue, b.shade.hue)))));
// the clear water between two folders: negative if their arcs touch
const water = (a, b) => Math.min(...a.flatMap(x => b.map(y => gap(x.shade.hue, y.shade.hue) - (x.shade.arc + y.shade.arc) / 2)));
const uniq = fs_ => [...new Map(fs_.map(f => [f.shade, f])).values()];

const PROJECTS = ["atlas", "blog", "filetofish", "kelp", "tide"];
const project = (out, at) => {
  put(out, at, 30, "code"); put(out, at, 4, "doc");
  put(out, at + "/src", 60, "code"); put(out, at + "/assets", 40, "image");
  put(out, at + "/node_modules/a/dist", 3000, "code"); put(out, at + "/node_modules/b", 3000, "code");
};

// a home folder: the top split is the chasm, and a project is a shade of code
const homeFiles = [];
for (const p of PROJECTS) project(homeFiles, "code/" + p);
put(homeFiles, "music", 3000, "audio"); put(homeFiles, "pictures", 12000, "image"); put(homeFiles, "", 12, "doc");
const home = deal(homeFiles);
const H = p => uniq(within(homeFiles, p));
for (const [a, b] of [["code", "music"], ["code", "pictures"], ["music", "pictures"]])
  assert(water(H(a), H(b)) > 20, `${a} and ${b}: nothing outside a branch is ever inside its arc`);
assert(spread(H("code")) < 170, "all of code is one side of the wheel when home is what was opened");
assert(spread(H("code/atlas")) < spread(H("code")) / 3, "a project is tighter than the folder of projects");
assert(water(H("code/atlas"), H("code/blog")) > 0, "two projects never share a colour");
assert.deepEqual(home.top.map(t => t.name || t.kind).sort(), ["code", "doc", "music", "pictures"]);

// open only code, and the same five projects now own the whole wheel between them
const codeFiles = [];
for (const p of PROJECTS) project(codeFiles, p);
const code = deal(codeFiles);
const C = p => uniq(within(codeFiles, p));
assert.deepEqual(code.top.map(t => t.name), PROJECTS);
for (const a of PROJECTS) for (const b of PROJECTS)
  if (a < b) assert(water(C(a), C(b)) > 20, `${a} and ${b} are told apart at a glance`);
assert(spread(C("atlas")) > spread(H("code/atlas")) * 2, "rank is relative: the same project is wider here");
// six thousand files of node_modules do not make furniture of sixty of your own
const src = C("atlas/src"), nm = C("atlas/node_modules");
assert.equal(src.length, 1);
assert(water(src, nm) > 0, "src has a colour of its own");
assert(nm.reduce((a, f) => a + f.shade.arc, 0) < src[0].shade.arc * 6, "and is not a sliver beside it");
// a hallway splits nothing: node_modules/a/dist is one branch, not three levels
assert.equal(C("atlas/node_modules/a").length, 1);

// the root being a hallway changes nothing
const nested = [];
for (const p of PROJECTS) project(nested, "Users/cody/code/" + p);
deal(nested);
for (const p of PROJECTS)
  assert.equal(uniq(within(nested, "Users/cody/code/" + p + "/src"))[0].shade.hue, C(p + "/src")[0].shade.hue);

// a folder with no folders in it falls through to kind
const flat = [];
put(flat, "", 40, "image"); put(flat, "", 40, "doc"); put(flat, "", 40, "archive"); put(flat, "", 3, "video");
const dl = deal(flat);
assert.deepEqual(dl.top.map(t => t.kind), ["image", "video", "doc", "archive"]);
for (const a of dl.top) for (const b of dl.top) if (a !== b) assert(gap(a.hue, b.hue) > 40);
// too slight to be a branch: three files in a folder take their parent's colours
put(flat, "tmp", 3, "doc");
deal(flat);
assert.equal(within(flat, "tmp")[0].shade, flat.find(f => f.path === "" && f.fam === "doc").shade);
// one kind in one folder is one colour, with the whole wheel to wander
const mono = [];
put(mono, "", 50, "video");
assert.equal(deal(mono).shades[0].arc, 360);
assert.deepEqual(deal([]).top, [], "an empty folder is not an error");

// the same folder is the same colours next time, whatever order the scan came back in
const shuffled = codeFiles.map(f => ({ ...f })).reverse();
deal(shuffled);
for (const p of PROJECTS)
  assert.equal(uniq(within(shuffled, p + "/src"))[0].shade.hue, C(p + "/src")[0].shade.hue);

// every shade is a real screen colour and none of them is grey. (HSL's own
// saturation and lightness swing widely here on purpose: the shades are level
// in OKLCH, which is the scale the eye uses and HSL does not.)
for (let h = 0; h < 360; h += 3) for (const light of [-0.085, 0, 0.085]) {
  const c = shadeHSL(h, light);
  for (const v of [c.h, c.s, c.l]) assert(v >= 0 && v <= 1, `hue ${h}`);
  assert(c.s > 0.2, `hue ${h} is a colour`);
}
// equal steps round the wheel are different colours, not two greens
const seen = new Set();
for (let h = 0; h < 360; h += 30) seen.add(Math.round(shadeHSL(h, 0).h * 24));
assert(seen.size >= 10);
