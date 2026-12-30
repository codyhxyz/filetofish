import assert from "node:assert/strict";
import * as THREE from "three";
import { Element, oceanVM } from "./helpers/ocean-vm.mjs";

// Every project has somebody living beside it, and they can take you to see
// what they have found. The real runtime, end to end: move in, hail, talk,
// follow, reveal, home -- and every way out of the middle of it.
const { context, doc, win, tick, fire } = oceanVM({ search: "" });
const kept = new Map(), sounds = [];
win.localStorage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v); } };
context.sfx = name => sounds.push(name);
const ocean = context.initOcean(doc), $ = s => doc.querySelector(s);
const press = k => {
  const e = { key: k, code: k === " " ? "Space" : `Key${k.toUpperCase()}`, preventDefault() {}, composedPath: () => [doc] };
  fire(win, "keydown", e); fire(win, "keyup", e);
};

const NOW = Date.now(), DAY = 86400000;
const rec = (path, name, size, days = 10) => ({ path, name, size, days });
const drive = extra => [
  ...Array.from({ length: 60 }, (_, i) => rec("reef/src", `part-${i}.ts`, 900 + i * 40, 20 + i)),
  rec("reef/models", "sharp_2572gikvuh.pt", 2.62 * 2 ** 30, 90),
  ...Array.from({ length: 5 }, (_, i) => rec("tiny", `note-${i}.md`, 700 + i * 90, 5)),
  ...extra,
];
// the page's own folder input is the way in, so repos and records are the real ones
const open = async list => {
  const input = { files: list.map(f => ({ name: f.name, size: f.size, lastModified: NOW - f.days * DAY,
    webkitRelativePath: `code/${f.path}/${f.name}` })) };
  for (const p of ["reef", "tiny"]) input.files.push({ name: "HEAD", size: 20, lastModified: NOW,
    webkitRelativePath: `code/${p}/.git/HEAD` });
  return input;
};
context.setTimeout = fn => { fn(); };
const load = async extra => {
  const { files } = await open(drive(extra));
  made.files = files;
  await made.listeners.change[0]();
};
// createElement hands out the hidden folder input; keep hold of it
const made = new Element();
doc.createElement = () => made;
context.initOcean(doc);
const app = win.ocean;

await load([]);
tick(60);
const world = app.world;
assert.equal(app.phase, "ocean");
assert.deepEqual([...world.folk].map(f => f.project.name).sort(), ["reef", "tiny"], "one resident a repo");
assert(world.places.some(p => /tiny$/.test(p.name)), "a five-file project is still a place of its own");
for (const { at } of world.folk) assert(at.y < -5 && [at.x, at.y, at.z].every(Number.isFinite));

const visit = name => {
  const i = app.world.folk.findIndex(f => f.project.name === name), { at } = app.world.folk[i];
  app.cam.pos.set(at.x, at.y + 2, at.z + 11); app.cam.depthT = app.cam.pos.y;
  app.cam.yaw = app.cam.yawT = 0; app.cam.pitch = app.cam.pitchT = 0;
  app.updateChaseCamera(0, true);
  tick(12);
  return i;
};
const said = [];
const page = () => { tick(1); press("e"); if (app.line !== said.at(-1)) said.push(app.line); };
const toQuestion = () => { for (let n = 0; n < 40 && $("#talk-lead").hidden; n++) page(); };

// --- hello
let i = visit("reef");
const who = app.world.folk[i].who;
assert.match($("#action").querySelector("span").textContent, /^talk to/);
assert.equal($("#action").querySelector("i").textContent, who.name, "the button names the person, not a fish");
press("e");
assert.equal($("#who").querySelector("b").textContent, who.name.toLowerCase());
toQuestion();
assert.equal($("#talk-lead").hidden, false, "the last page is a question");
tick(200);
assert.equal($("#intro").hidden, false, "which waits as long as you like");
assert(kept.size === 1, "and they have written today down");

// --- maybe later
fire($("#lead-no"), "click", { stopPropagation() {} });
assert.equal(app.tour, null, "no means no");
assert.equal($("#talk-lead").hidden, true);
for (let n = 0; n < 10 && !$("#intro").hidden; n++) page();
assert.equal($("#intro").hidden, true);

// --- let's go
tick(4); press("e"); toQuestion();
fire($("#lead-yes"), "click", { stopPropagation() {} });
assert(app.tour, "and yes means yes");
const lead = app.tour.find.lead;
assert.equal(lead.name, "sharp_2572gikvuh.pt", "2.62 GB among kilobytes is what you came to see");
assert.equal(app.tour.find.kind, "giant");
const night = world.points.material.uniforms.uHush;
let darkest = 0, was = app.cam.pos.clone(), leap = 0, lines = [], stages = new Set(), kicked = false;
for (let n = 0; n < 1600 && app.tour; n++) {
  if (!kicked && app.tour.frame?.stage === "descend") {
    kicked = true;
    fire(win, "keydown", { key: "w", code: "KeyW", preventDefault() {}, composedPath: () => [doc] });
  }
  tick(1);
  if (app.tour?.frame) stages.add(app.tour.frame.stage);
  darkest = Math.max(darkest, night.value);
  leap = Math.max(leap, app.cam.pos.distanceTo(was)); was = app.cam.pos.clone();
  if (app.tour?.told) assert.equal(lead.lod, 1, "what you are shown is always drawn");
  if (app.tour?.told && !$("#intro").hidden && n % 30 === 0) { lines.push(app.line); press("e"); }
}
fire(win, "keyup", { key: "w" });
assert.equal(app.tour, null, "the dive ends by itself");
for (const s of ["descend", "dark", "reveal", "linger"]) assert(stages.has(s), `the dive had a ${s}`);
assert(darkest > 0.95, `it really goes dark (${darkest})`);
assert(leap < 12, `nobody is teleported (${leap.toFixed(1)} units in 50 ms)`);
assert(lines.includes("sharp_2572gikvuh.pt"), `the file is introduced by name: ${lines}`);
for (const cue of ["lampOn", "lampOff", "flood"]) assert.equal(sounds.filter(s => s === cue).length, 1, cue);
{
  const at = new THREE.Vector3(lead.px, lead.py, lead.pz), eye = app.camera.position;
  assert(at.distanceTo(eye) < lead.scale * 8 + 40, "and you are beside the animal");
  assert(at.clone().sub(eye).normalize().dot(app.camera.getWorldDirection(new THREE.Vector3())) > 0.8, "looking at it");
}
tick(120);
assert.equal(night.value, 0, "the sea comes back");
assert(!lead.star && world.points.geometry.attributes.st.getX(lead.index) === 1, "and the fish is an ordinary fish again");
for (let n = 0; n < 10 && !$("#intro").hidden; n++) page();

// --- every way out of the middle
for (const [why, leave, phase] of [
  ["E swims off alone", () => press("e"), "ocean"],
  ["Q goes home", () => press("q"), "dock"],
]) {
  if (app.phase === "dock") { app.beginJump(); tick(60); }
  visit("reef"); press("e"); toQuestion(); press("e");
  assert(app.tour, why); tick(60);
  leave();
  assert.equal(app.tour, null, why);
  assert.equal(app.phase, phase, why);
  tick(160);
  assert.equal(night.value, 0, `${why}: and the light comes back`);
}

// --- coming back another day: they remember, and they know what is new
app.beginJump(); tick(60);
await load([rec("reef/models", "newer_one.pt", 9e8, 0), rec("reef/src", "extra.ts", 1200, 0)]);
tick(60);
const again = app.world.folk.find(f => f.project.name === "reef");
assert.equal(again.who.name, who.name, "it is still them");
visit("reef"); press("e");
said.length = 0; toQuestion();
assert.equal(again.find.kind, "newcomer");
assert.equal(again.find.lead.name, "newer_one.pt");
assert.match(said.join(" "), /\b(two|2)\b/, `they counted: ${said}`);

// --- a project whose every file has been deleted still has its keeper
{
  fire($("#lead-no"), "click", { stopPropagation() {} });
  for (let n = 0; n < 10 && !$("#intro").hidden; n++) page();
  for (const f of app.world.folk.find(f => f.project.name === "tiny").project.files) f.dead = true;
  for (let n = 0; n < 2; n++) {
    visit("tiny"); press("e");
    assert.match(app.line, /only me in tiny/);
    assert.equal(app.tour, null);
    for (let k = 0; k < 10 && !$("#intro").hidden; k++) page();
  }
}

// --- the demo drive is nobody's, so nothing about it is kept
const before = kept.size;
fire($("#open-demo"), "click"); tick(60);
assert(app.world.folk.length >= 5, "the demo has its residents too");
assert.equal(app.world.memory, null);
assert.equal(kept.size, before);
console.log("residents: moved in, hailed, declined, led, revealed, broken off and remembered");
