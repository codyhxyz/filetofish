import assert from "node:assert/strict";
import { scanFolder, folderFromList } from "../src/scan.mjs";

const disk = {
  "notes.md": 1, ".DS_Store": 1, "Thumbs.db": 1, "~$plan.docx": 1,
  "node_modules": { "three": { "index.js": 1 } },
  "loose": { "build": { "art.png": 1 } },                       // no repo, so nothing says build is generated
  "app": {
    ".git": { "HEAD": 1 }, ".env": 1, "main.js": 1, "debug.log": 1, "keep.log": 1,
    ".gitignore": "/build/\n*.log\n!keep.log\nvendor/\nown/\n",
    "build": { "out.js": 1, "deep": { "x.js": 1 } },
    "src": { "build": { "real.js": 1 }, "a.log": 1, "b.tmp": 1, ".gitignore": "*.tmp\n!a.log\n" },
    "vendor": { "lib": { "v.js": 1 } },
    "own": { ".git": { "HEAD": 1 }, "own.log": 1 },              // ignored, but a repo: its parent's rules stop here
  },
  "my.folder": { "node_modules.txt": 1 },
};
const KEPT = ["app/keep.log", "app/main.js", "app/own/own.log", "app/src/a.log", "app/src/build/real.js",
  "loose/build/art.png", "my.folder/node_modules.txt", "notes.md"];

const file = (name, body) => ({ name, size: 1, lastModified: 0, text: async () => String(body) });
const isFile = node => typeof node !== "object";
const opened = [], read = [];
const handle = (name, node, at = "") => isFile(node)
  ? { kind: "file", name, getFile: async () => (read.push(at), file(name, node)) }
  : { kind: "directory", name, async *values() {
      opened.push(at);
      await new Promise(r => setTimeout(r, Math.random() * 3));  // folders answer out of order
      for (const [k, v] of Object.entries(node)) yield handle(k, v, at ? at + "/" + k : k);
    } };
const list = (node, at) => Object.entries(node).flatMap(([k, v]) => isFile(v)
  ? [{ ...file(k, v), webkitRelativePath: `${at}/${k}` }] : list(v, `${at}/${k}`));
const scan = (root, max = 1e9) => scanFolder(root, { max, onProgress() {} });
const raw = files => files.map(f => (f.path ? f.path + "/" : "") + f.name);
const paths = files => raw(files).sort();

const first = await scan(handle("code", disk));
assert.deepEqual(paths(first), KEPT);
// nothing left out is read, and an ignored folder is looked at but not walked
assert.deepEqual([...read].sort(), [...KEPT, "app/.gitignore", "app/src/.gitignore"].sort());
for (const p of ["node_modules", "app/.git", "app/build/deep", "app/vendor/lib"]) assert.ok(!opened.includes(p), p);

// same order every time, however the disk answers; and the cap is exact
assert.deepEqual(raw(await scan(handle("code", disk))), raw(first));
assert.equal((await scan(handle("code", disk), 3)).length, 3);

// the file input arrives at the same set
assert.deepEqual(paths(await scan(folderFromList(list(disk, "code")))), KEPT);

// a skipped or ignored folder that was picked on purpose is still read
for (const name of [".config", "node_modules", "build"]) {
  assert.deepEqual(paths(await scan(handle(name, { "a.js": 1 }))), ["a.js"]);
  assert.deepEqual(paths(await scan(folderFromList(list({ "a.js": 1 }, name)))), ["a.js"]);
}
