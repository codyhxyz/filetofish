import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

// Aiming at a fish has to say which file it is: the path, not the species.
const js = fs.readFileSync(new URL("../src/ocean.js", import.meta.url), "utf8");
const html = fs.readFileSync(new URL("../src/ocean.html", import.meta.url), "utf8");
const ctx = vm.createContext({ world: { prefix: "" } });
vm.runInContext(js.slice(js.indexOf("const shownDir = "), js.indexOf("function openHaul")) +
  ";globalThis.shownDir = shownDir;", ctx);
const { shownDir } = ctx;

assert.equal(shownDir({ path: "src/lib", name: "Ocean.js" }), "src/lib/");
assert.equal(shownDir({ path: "", name: "README.md" }), "");
ctx.world.prefix = "filetofish/";       // a picked directory puts its own name back
assert.equal(shownDir({ path: "src", name: "ocean.js" }), "filetofish/src/");
assert.equal(shownDir({ path: "", name: "README.md" }), "filetofish/");
const deep = "app/node_modules/@scope/package/dist/esm/internal/helpers";
assert.equal(shownDir({ path: deep, name: "index.js" }), `filetofish/${deep}/`, "no folder is ever cut");

// the button names the file and, under it, its folders, in their own case
const sync = js.slice(js.indexOf("function syncAction"), js.indexOf("function greetKelp"));
assert.match(sync, /what = aimed\.name; where = shownDir\(aimed\)/);
assert.match(sync, /querySelector\("small"\)\.textContent = where/);
assert.match(sync, /querySelector\("i"\)\.textContent = what/);
assert(!/fishName/.test(sync), "the species is not what the button names");
assert.match(html, /<button id="action"[^>]*><kbd class="mouse" hidden>.*?<\/kbd><kbd>E<\/kbd><span><\/span><i><\/i><small><\/small><\/button>/);
assert.match(html, /#action i,#action small\{[^}]*text-transform:none/);
assert.match(html, /<div class="nm"><span id="c-dir"><\/span><b id="c-nm"><\/b><\/div>/);
const card = js.slice(js.indexOf("function updateCard"), js.indexOf("/* ============================================================ loop"));
assert.match(card, /elCardD\.textContent = dir/);
assert.match(card, /elCardN\.textContent = aimed\.name/);
