import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { skipFile, skipFolder } from "../src/skip.mjs";

// the ocean's own folder readers, run against a made-up disk
const ocean = fs.readFileSync(new URL("../src/ocean.js", import.meta.url), "utf8");
const ctx = vm.createContext({
  skipFile, skipFolder, setTimeout, MAX_FILES: 250000,
  makeRecord: (name, path) => ({ name, path }),
});
vm.runInContext(ocean.slice(ocean.indexOf("async function scanHandle"), ocean.indexOf("function buildTree")) +
  ";globalThis.scanHandle = scanHandle; globalThis.scanFileList = scanFileList;", ctx);

const disk = {
  "notes.md": 1, ".DS_Store": 1, "Thumbs.db": 1, "~$plan.docx": 1,
  ".git": { "HEAD": 1 },
  "node_modules": { "three": { "index.js": 1 } },
  "app": { "main.js": 1, ".env": 1, "node_modules": { "a.js": 1 }, "build": { "out.js": 1 } },
  "my.folder": { "node_modules.txt": 1 },
};
const KEPT = ["app/build/out.js", "app/main.js", "my.folder/node_modules.txt", "notes.md"];

const touched = [];
const handle = (name, node, at = "") => node === 1
  ? { kind: "file", name, getFile: async () => (touched.push(at), { size: 1, lastModified: 0 }) }
  : { kind: "directory", name, async *values() {
      touched.push(at);
      for (const [k, v] of Object.entries(node)) yield handle(k, v, at ? at + "/" + k : k);
    } };
const list = (node, at) => Object.entries(node).flatMap(([k, v]) => v === 1
  ? [{ name: k, webkitRelativePath: `${at}/${k}`, size: 1, lastModified: 0 }] : list(v, `${at}/${k}`));
const paths = files => Array.from(files, f => (f.path ? f.path + "/" : "") + f.name).sort();

// the picker leaves them out, and never opens or reads what it leaves out
assert.deepEqual(paths(await ctx.scanHandle(handle("code", disk), () => {})), KEPT);
assert.deepEqual(touched.filter(p => p.split("/").some(s => s[0] === "." || s === "node_modules")), []);
assert.ok(!touched.includes("Thumbs.db") && !touched.includes("~$plan.docx"));

// the file input arrives at the same set
assert.deepEqual(paths(ctx.scanFileList(list(disk, "code"))), KEPT.map(p => "code/" + p));

// a skipped name that was picked on purpose is still read
for (const name of [".config", "node_modules"]) {
  assert.deepEqual(paths(await ctx.scanHandle(handle(name, { "a.js": 1 }), () => {})), ["a.js"]);
  assert.deepEqual(paths(ctx.scanFileList(list({ "a.js": 1 }, name))), [name + "/a.js"]);
}
