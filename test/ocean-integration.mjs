import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import * as THREE from "three";
import * as taxonomy from "../src/taxonomy.mjs";
import * as lineage from "../src/lineage.mjs";
import * as skip from "../src/skip.mjs";

// Run the real runtime, geometry and controller in Node; only DOM, audio and
// GPU calls are stubbed. No browser, WebGL context or folder permission needed.
const source = fs.readFileSync(new URL("../src/ocean.js", import.meta.url), "utf8")
  .replace(/^import [\s\S]*? from "[^"]+";\n/gm, "")
  .replace("export function initOcean", "function initOcean");
class Element {
  hidden = true;
  style = {};
  listeners = {};
  children = new Map();
  classList = { add() {}, remove() {}, toggle() {} };
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  querySelector(key) {
    if (!this.children.has(key)) this.children.set(key, new Element());
    return this.children.get(key);
  }
  querySelectorAll() { return []; }
  appendChild() {}
  setAttribute() {}
  setPointerCapture() {}
  releasePointerCapture() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 800, height: 600 }; }
}
const root = new Element(), host = new Element(), doc = new Element(), win = new Element();
root.host = host;
doc.hidden = false;
doc.body = new Element();
doc.createElement = () => new Element();
let renderers = 0, renderer, clock = 0, nextFrame, frameData, blocked = false, asks = 0, caught;
class Renderer {
  constructor(options) { this.options = options; renderer = this; renderers++; }
  setClearColor(color, alpha) { this.alpha = alpha; }
  setPixelRatio() {}
  setSize() {}
  setRenderTarget(target) { this.target = target; }
  clear() { if (!this.target) this.screenAlpha = this.alpha; }
  render(scene) { this.scenes.push(scene); }
  scenes = [];
}
const context = vm.createContext({ ...THREE, ...taxonomy, ...lineage, ...skip, WebGLRenderer: Renderer,
  document: doc, window: win, location: { search: "?demo" },
  innerWidth: 800, innerHeight: 600, devicePixelRatio: 1,
  performance: { now: () => clock },
  requestAnimationFrame: fn => { nextFrame = fn; }, setTimeout() {},
  addEventListener: win.addEventListener.bind(win),
  SND: { voice: { step: 0.01 } }, speak: () => ({ stop() {} }), beats: () => 1,
  isOn: () => false, setOn() {}, audio: () => null, sfx() {},
});
// the glow check below needs the world itself, which embedded mode keeps private
const exposed = source.replace("world = { files,", "globalThis.probe = { lightPuff, get world() { return world; } };\n  world = { files,");
assert.notEqual(exposed, source);
vm.runInContext(exposed, context);
const ocean = context.initOcean(root, {
  embedded: true, isBlocked: () => blocked, onFrame: data => { frameData = data; },
  onDive: () => asks++, onCatch: f => { caught = f; },
});
const tick = (count = 1) => {
  for (let i = 0; i < count; i++) { clock += 50; renderer.scenes = []; nextFrame(clock); }
};
const fire = (target, type, event = {}) => {
  for (const fn of target.listeners[type] || []) fn(event);
};
const key = (name, extra = {}, type = "keydown") => fire(win, type, {
  key: name, code: name === " " ? "Space" : `Key${name.toUpperCase()}`,
  preventDefault() {}, composedPath: () => [root.querySelector("#gl"), root, host], ...extra,
});
const release = name => key(name, {}, "keyup");
const snapshot = () => [...ocean.cam.pos.toArray(), ocean.cam.yaw, ocean.cam.pitch];

tick();
assert.equal(ocean.phase, "dock", "embedded never auto-dives, even with ?demo");
assert.equal(ocean.drive, null, "the sea is empty until the player says what goes in it");
assert.equal(ocean.dive(), false, "and there is no water to jump into yet");
assert.equal(ocean.perspective, "first");
assert.equal(ocean.player.root.visible, false);
assert.equal(ocean.camera.position.y, ocean.cam.pos.y + 1.1);
assert.equal(renderer.options.alpha, true);
assert.equal(renderer.screenAlpha, 0, "surface canvas reveals shell Sea");
assert.equal(renderer.scenes.length, 2, "only dock render target and composite above water");
assert.equal(win.ocean, undefined, "no folder/debug API in embedded mode");
for (const id of ["open-real", "open-demo", "net-del", "conf-yes", "net-haul"])
  assert.equal(root.querySelector(`#${id}`).listeners.click, undefined, `${id} is inactive`);
assert(!host.children.has("#dirinput"));

key("w"); tick(60); release("w"); tick(20);
assert(ocean.cam.pos.z >= -0.58 && ocean.cam.pos.z < 0, "W walks to front, not through edge");
assert.equal(ocean.phase, "dock");
key("a"); tick(40); release("a"); tick(10);
assert(ocean.cam.pos.x >= -0.78);
ocean.setMove(1, -1); tick(80); ocean.clearInput();
assert(ocean.cam.pos.x <= 0.78 && ocean.cam.pos.z <= 2.84);
assert.equal(ocean.cam.pos.y, 1);

ocean.cam.yaw = ocean.cam.yawT = 0.7;
ocean.cam.pitch = ocean.cam.pitchT = 0.2;
let before = snapshot();
key("Control"); release("Control"); tick();
assert.equal(ocean.perspective, "first", "Ctrl does not change the view");
assert.equal(ocean.player.root.visible, false);
assert.deepEqual(snapshot(), before);

key("w"); tick(2); blocked = true; tick();
assert.equal(ocean.cam.vel.length(), 0);
before = snapshot(); tick(10);
assert.deepEqual(snapshot(), before, "blocked state has no residual drift");
assert.equal(ocean.beginJump(), false);
assert.equal(asks, 0, "a blocked dive does not even ask");
assert.equal(ocean.returnToDock(), false);
ocean.setMove(1, 1); ocean.setVertical(1);
blocked = false; key("w", { repeat: true }); tick(5);
assert.deepEqual(snapshot(), before, "blocking clears intent until a fresh key press");
release("w");
key("v", { composedPath: () => [{ tagName: "BUTTON" }, root, host] }); release("v");
assert.equal(ocean.perspective, "first", "composed UI path owns keys");
key(" ", { composedPath: () => [{ isContentEditable: true }, root] }); release(" ");
assert.equal(ocean.phase, "dock");
let summaryPrevented = false;
key(" ", { composedPath: () => [{ tagName: "SUMMARY" }, root],
  preventDefault: () => { summaryPrevented = true; } }); release(" ");
assert.equal(ocean.phase, "dock", "Space on version history does not dive");
assert.equal(summaryPrevented, false, "summary retains native keyboard activation");

ocean.returnToDock();
ocean.greetKelp();
assert.equal(ocean.beginJump(), false, "dialogue refuses dive");
assert.equal(ocean.returnToDock(), false);
// One press finishes the greeting, the next closes it; neither also dives.
key(" "); release(" "); key(" ");
assert.equal(ocean.phase, "dock");
key(" ", { repeat: true });
assert.equal(ocean.phase, "dock", "held dialogue Space cannot dive");
release(" ");
assert.equal(asks, 0, "none of that asked which water");
key(" "); release(" ");
assert.equal(ocean.phase, "dock", "Space asks which water; it does not dive");
assert.equal(asks, 1);
assert.equal(ocean.loadDemo().kind, "demo");
const demoWorld = ocean.loadDemo();
assert.equal(ocean.drive, demoWorld, "the demo drive is built once and kept");
assert(demoWorld.count > 50000);
{
  // A glow with nothing in it is a lie. Every puff sits among the fish that lit it.
  const { world, lightPuff } = context.probe, { puffs } = world.haze.userData;
  const at = world.haze.geometry.attributes;
  assert(puffs.length > 100 && puffs.length === at.amt.count);
  puffs.forEach((fish, i) => {
    assert(at.amt.getX(i) > 0 && fish.length >= 3);
    const reach = at.sz.getX(i) / 4;                 // the bright core, not the faint edge
    assert(fish.some(f => Math.hypot(f.x - at.position.getX(i), f.y - at.position.getY(i),
      f.z - at.position.getZ(i)) < reach), `puff ${i} has no fish in its core`);
  });
  const lit = at.amt.getX(0);
  for (const f of puffs[0]) f.dead = true;
  lightPuff(world.haze, 0);
  assert.equal(at.amt.getX(0), 0, "deleting the fish puts out their glow");
  for (const f of puffs[0]) f.dead = false;
  lightPuff(world.haze, 0);
  assert.equal(at.amt.getX(0), lit);
}
assert.equal(ocean.dive(), true, "the answer is what jumps");
assert.equal(ocean.phase, "jump", "from the back of the dock");
assert.equal(ocean.perspective, "third");
assert.equal(ocean.returnToDock(), false, "return cannot interrupt dive");
tick(4);
assert.equal(ocean.cam.pos.y, 1, "jump approaches edge on the deck before crossing");
tick(35);
assert.equal(ocean.phase, "ocean");
assert.equal(frameData.underwater, true);
assert.equal(renderer.screenAlpha, 1);
const plantScene = renderer.scenes.find(scene => scene.getObjectByName("kelp-beds"));
const plants = plantScene.getObjectByName("kelp-beds");
assert.equal(plants.count, 18, "plant beds have a fixed instancing budget");
assert.equal(plants.visible, true);
assert(!plantScene.getObjectByName("moon-jellies"), "no decorative animals compete with fish");
assert([...plants.geometry.attributes.position.array].every(Number.isFinite));
assert([...plants.instanceMatrix.array].every(Number.isFinite));
assert(plants.geometry.attributes.part.array.includes(1), "plants have rocky holdfasts");
plants.geometry.computeBoundingBox();
const matrix = new THREE.Matrix4();
for (let i = 0; i < plants.count; i++) {
  plants.getMatrixAt(i, matrix);
  assert(plants.geometry.boundingBox.clone().applyMatrix4(matrix).max.y < -0.5,
    "plant tips stay underwater");
}
const anchors = [...plants.instanceMatrix.array];
const plantClock = plants.material.uniforms.uTime.value;
tick(3);
assert(plants.material.uniforms.uTime.value > plantClock, "fronds sway in the current");
assert.deepEqual([...plants.instanceMatrix.array], anchors, "beds stay rooted rather than drifting");
doc.hidden = true;
const hiddenClock = plants.material.uniforms.uTime.value;
tick(3);
assert.equal(plants.material.uniforms.uTime.value, hiddenClock, "ambient animation pauses in hidden tabs");
doc.hidden = false;
// The trench floor is ground, not a number: diving straight down settles on
// the rock under you, swimming at a wall rides up its ledges, and the rock is
// in the fish pass as depth so a ledge hides the shoal behind it.
{
  const seabed = renderer.scenes.find(scene => scene.getObjectByName("seabed"))?.getObjectByName("seabed");
  assert(seabed, "the water pass draws the trench floor");
  assert(renderer.scenes.some(scene => scene.getObjectByName("seabed-depth")), "the fish pass is occluded by it");
  // the highest corner of the drawn cell the swimmer is over: no triangle rises above it
  const groundUnder = () => {
    const a = seabed.geometry.attributes.position.array;
    let y = -Infinity;
    for (let i = 0; i < a.length; i += 3)
      if (Math.abs(a[i] + seabed.position.x - ocean.cam.pos.x) <= 10 &&
          Math.abs(a[i + 2] + seabed.position.z - ocean.cam.pos.z) <= 10) y = Math.max(y, a[i + 1]);
    return y;
  };
  ocean.setVertical(-1); tick(1500); ocean.setVertical(0); tick(20);
  const ground = groundUnder();
  assert(Math.abs(ground + frameData.floor) < 30, `the floor under the field sits at the reported depth (${ground})`);
  assert(ocean.cam.pos.y > ground + 2 && ocean.cam.pos.y < ground + 7,
    `diving stops on the rock (${ocean.cam.pos.y.toFixed(1)} over ${ground.toFixed(1)})`);
  assert(ocean.camera.position.y > ground, "the chase camera never goes under the floor");
  ocean.cam.yaw = ocean.cam.yawT = -Math.PI / 2;      // face +x, across the trench
  ocean.cam.pitch = ocean.cam.pitchT = 0;
  ocean.setMove(0, 1); tick(1200); ocean.clearInput(); tick(20);
  assert(ocean.cam.pos.y > ground + 40, `crossing the trench climbs its wall (${ocean.cam.pos.y.toFixed(1)})`);
  assert(ocean.cam.pos.y > groundUnder() + 2, "and never passes through it");

  // The far ground must not pop. Mirror the clipmap's vertex shader on the
  // CPU and watch fixed points from near to the horizon while the eye swims:
  // levels re-centring and handing over may only ever move the ground by
  // the blend's own small slope, never in a jump.
  const water = seabed.parent, levels = [seabed];
  for (let L = 1; water.getObjectByName(`seabed-${L}`); L++) levels.push(water.getObjectByName(`seabed-${L}`));
  assert(levels.length >= 3, "the ground is nested levels, not one grid");
  const M = Math.sqrt(seabed.geometry.attributes.hc.count) - 1;
  const drawnAt = (px, pz, eye) => {
    for (const mesh of levels) {
      const P = mesh.geometry.attributes.position.array, H = mesh.geometry.attributes.hc.array;
      const s = P[3] - P[0], u = mesh.material.uniforms, n = M + 1;
      const fi = (px - mesh.position.x) / s + M / 2, fj = (pz - mesh.position.z) / s + M / 2;
      if (fi < 0 || fj < 0 || fi >= M || fj >= M) continue;
      const i = Math.floor(fi), j = Math.floor(fj), fx = fi - i, fz = fj - j;
      const y = (a, b) => {
        const v = b * n + a, k = Math.min(1, Math.max(0, (Math.max(
          Math.abs(P[v * 3] + mesh.position.x - eye.x), Math.abs(P[v * 3 + 2] + mesh.position.z - eye.z)) -
          u.uMorphFrom.value) / (u.uMorphTo.value - u.uMorphFrom.value)));
        return P[v * 3 + 1] + (H[v] - P[v * 3 + 1]) * k;
      };
      return fx + fz <= 1
        ? y(i, j) + fx * (y(i + 1, j) - y(i, j)) + fz * (y(i, j + 1) - y(i, j))
        : y(i + 1, j + 1) + (1 - fx) * (y(i, j + 1) - y(i + 1, j + 1)) + (1 - fz) * (y(i + 1, j) - y(i + 1, j + 1));
    }
    return null;
  };
  const spots = [];
  for (let d = 30; d < 3400; d *= 1.13) spots.push([d * 0.6, -d * 0.8], [-d * 0.9, d * 0.3]);
  ocean.cam.pos.set(0, ocean.cam.pos.y, -60); ocean.cam.depthT = ocean.cam.pos.y; tick(30);
  let last = null, worst = 0, moved = 0;
  for (let n = 0; n < 240; n++) {
    ocean.cam.pos.x += 1.7; ocean.cam.pos.z -= 0.9; tick();
    const eye = ocean.camera.position, now = spots.map(([x, z]) => drawnAt(x, z, eye));
    if (last) for (let i = 0; i < now.length; i++)
      if (now[i] !== null && last.h[i] !== null)
        worst = Math.max(worst, Math.abs(now[i] - last.h[i]) / Math.max(0.5, eye.distanceTo(last.eye)));
    moved += last ? eye.distanceTo(last.eye) : 0;
    last = { h: now, eye: eye.clone() };
  }
  console.log(`seabed: eye swam ${moved.toFixed(0)} units, worst ground change ${worst.toFixed(3)} per unit of eye travel`);
  assert(moved > 300, "the sweep crosses several re-centrings of every fine level");
  assert(worst < 0.5, `distant ground never pops (worst ${worst.toFixed(3)} per unit)`);
}
// The swim camera is a boom on your gaze: however fast you look around, the
// swimmer keeps his place on screen. Only travel is damped, and only so far.
{
  const onScreen = () => ocean.cam.pos.clone().applyMatrix4(ocean.camera.matrixWorldInverse);
  const heading = ocean.cam.yaw;
  ocean.clearInput();
  ocean.cam.pos.set(0, -30, -60); ocean.cam.depthT = -30;
  ocean.cam.pitch = ocean.cam.pitchT = 0; tick(40);
  const rest = onScreen(), boom = -rest.z;
  assert(Math.abs(rest.x) < 1e-6, "he swims on the centre line, under the crosshair");
  assert(rest.y < -2 && boom > 8 && boom < 16, `low in the frame, a few body lengths ahead of the eye (${rest.toArray()})`);
  ocean.cam.yawT += 2.4; ocean.cam.pitchT = -0.9;
  for (let i = 0; i < 12; i++) {
    tick();
    assert(onScreen().distanceTo(rest) < 1e-3, "a fast turn never slides the swimmer across the frame");
  }
  assert(Math.abs(ocean.cam.pitch + 0.9) < 0.01, "and the turn really happened");
  ocean.cam.pitch = ocean.cam.pitchT = 0;
  ocean.setMove(0, 1); tick(30);
  const ahead = onScreen();
  assert(ahead.z < rest.z - 0.5 && Math.abs(ahead.x) < 1e-3, `setting off, he pulls ahead of the eye (${ahead.z.toFixed(2)})`);
  ocean.clearInput();
  for (let i = 0; i < 6; i++) {
    ocean.cam.pos.z -= 20; tick();
    assert(onScreen().distanceTo(rest) <= boom * 0.5 + 1e-6, "but never by more than half the boom, at any speed");
  }
  tick(40);
  assert(onScreen().distanceTo(rest) < 1e-3, "and the eye settles back behind him when he stops");
  ocean.cam.yaw = ocean.cam.yawT = heading;
}
assert.equal(ocean.guide.root.position.y, 1, "dock and Kelp stay on surface");
assert.equal(ocean.guide.root.visible, true);
assert.equal(ocean.guide.root.rotation.z, 0);
before = snapshot();
key("Control"); release("Control"); tick();
assert.equal(ocean.perspective, "third", "in the water you always see the swimmer");
assert.equal(ocean.player.root.visible, true);
assert.equal(ocean.camera.rotation.z, 0);
key("w"); ocean.setVertical(-1); tick(5);
assert(ocean.cam.pos.distanceTo(new THREE.Vector3(...before.slice(0, 3))) > 0.1);
blocked = true; tick(); before = snapshot(); context.innerWidth = 900; tick(10);
assert.deepEqual(snapshot(), before, "underwater blocking and resize cannot move player");
assert.equal(ocean.returnToDock(), false);
blocked = false; release("w");
ocean.returnToDock();
tick();
assert.equal(plants.visible, false, "plants are hidden above water");
key(" ", { repeat: true });
assert.equal(ocean.phase, "dock", "held jump key does not re-dive after return");
release(" ");
key(" "); release(" ");
assert.equal(asks, 2, "a second dive asks again, with the demo still down there");
assert.equal(ocean.phase, "dock");
key("d"); tick(2); fire(win, "blur"); before = snapshot(); tick(5);
assert.deepEqual(snapshot(), before);
ocean.setMove(-1, 1); tick(2); doc.hidden = true;
fire(doc, "visibilitychange"); before = snapshot(); tick(5);
assert.deepEqual(snapshot(), before);
assert.equal(renderers, 1, "all transitions reuse renderer");
assert.equal(frameData.phase, "dock");
assert.equal(ocean.camera.matrixWorld.elements[13], ocean.camera.position.y, "onFrame camera matrix is current");
const canvas = root.querySelector("#gl");
const touch = { pointerId: 2, isPrimary: false, pointerType: "touch", button: 0, clientX: 20, clientY: 20 };
fire(canvas, "pointerdown", touch);
fire(canvas, "pointermove", { ...touch, clientX: 40 });
assert(ocean.cam.yawT < ocean.cam.yaw, "second touch can look while first operates shell stick");
fire(canvas, "pointercancel", touch);
ocean.clearInput();

doc.hidden = false;
win.matchMedia = () => ({ matches: true });
const reducedRoot = new Element(); reducedRoot.host = new Element();
const quick = context.initOcean(reducedRoot, { embedded: true });
assert.equal(quick.beginJump(), false, "no shell to ask, nothing chosen: no dive");
quick.loadDemo(); quick.dive(); tick();
assert.equal(quick.phase, "ocean", "reduced motion skips long jump animation");
assert.equal(quick.guide.root.position.y, 1);
const quietScene = renderer.scenes.find(scene => scene.getObjectByName("kelp-beds"));
const quietPlants = quietScene.getObjectByName("kelp-beds");
tick(5);
assert.equal(quietPlants.material.uniforms.uTime.value, 0, "reduced motion retains still plants");
assert.equal(quietScene.children.find(mesh => mesh.geometry.attributes.pat).material.uniforms.uTime.value, 0,
  "reduced motion stops ambient fish movement too");

// Standalone still starts on its dock and explicitly loads/dives into a demo.
context.location.search = "";
win.matchMedia = () => ({ matches: false });
const standalone = context.initOcean(doc);
assert.equal(standalone.phase, "dock");
assert.equal(standalone.perspective, "third");
assert(win.ocean && win.ocean.buildWorld && win.ocean.net);
assert.equal(doc.querySelector("#open-real").listeners.click.length, 1);
fire(doc.querySelector("#open-demo"), "click");
assert.equal(standalone.phase, "jump");
assert(win.ocean.world.files.length > 0);
tick(30);
assert.equal(standalone.phase, "ocean");
assert(!renderer.scenes.some(scene => scene.getObjectByName("moon-jellies")),
  "the file viewer never adds animals without files");
const world = win.ocean.world;
const school = world.files.find(f => f.school.n > 5).school;
const members = world.files.filter(f => f.school === school);
assert(Math.abs(school.speed - members.reduce((n, f) => n + f.speed, 0) / members.length) < 1e-12,
  "shoals share a size- and age-appropriate pace");
const fish = world.files.find(f => f.scale < win.ocean.TUNE.bigFrom && f.y < -10);
standalone.cam.pos.set(fish.x, fish.y, fish.z);
standalone.cam.depthT = fish.y;
tick(40); // level of detail is measured from the eye, which eases after the teleported diver
const mesh = world.insts[fish.arch];
assert([...mesh.userData.ids].includes(fish.index), "test fish is in the nearby mesh tier");
const restPosition = () => {
  const ph = mesh.material.uniforms.uTime.value * fish.school.speed +
    fish.school.phase + (fish.phase - fish.school.phase) * 0.15;
  return new THREE.Vector3(fish.x + Math.cos(ph * 0.42) * fish.scale * fish.orbit,
    fish.y + Math.sin(ph * 1.7) * fish.scale * fish.bob,
    fish.z + Math.sin(ph * 0.42) * fish.scale * fish.orbit);
};
doc.hidden = true; // Freeze the school clock so only the diver's effect changes.
const rest = restPosition();
standalone.cam.pos.copy(rest).add(new THREE.Vector3(-1, 0, 0));
standalone.cam.depthT = standalone.cam.pos.y;
tick();
assert(fish.px > rest.x + 0.5, "small fish part away from a nearby diver");
assert(Math.hypot(fish.px - rest.x, fish.py - rest.y, fish.pz - rest.z) <= 3.001,
  "avoidance stays inside the spatial hash's existing margin");
standalone.cam.pos.x -= 15;
tick();
assert(Math.abs(fish.px - rest.x) < 1e-6, "fish resume their shoal when the diver leaves");
fish.netted = true;
standalone.cam.pos.copy(rest); standalone.cam.depthT = rest.y;
tick();
assert(Math.abs(fish.px - rest.x) < 1e-6, "netted files do not flee");
fish.netted = false;
doc.hidden = false;

// Level of detail: the mesh tier must draw exactly the share of every animal
// that the point shader's mirror of meshLod() leaves out, every frame, while
// swimming and turning through the busiest folder -- so nothing pops, and
// nothing is ever missing from both tiers or drawn in both. Cruising at the
// test's 20 fps covers the same ground per frame as sprinting at 60.
{
  const T = win.ocean.TUNE, eye = win.ocean.camera.position;
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const rule = (f, d) => {   // PT_VS meshLod(), line for line
    const cut = f.scale >= T.bigFrom ? world.cutBig : world.cut;
    if (cut <= 0) return 0;
    const r = T.meshFar + Math.max(0, f.scale - 1.5) * T.meshFarBig;
    return (1 - smooth(r * 0.74, r, d)) * (1 - smooth(cut * 0.65, cut, d / (0.4 + f.scale)));
  };
  const busiest = world.places.reduce((a, p) => p.files.length > a.files.length ? p : a);
  const start = busiest.files[0];
  standalone.cam.pos.set(start.x, start.y, start.z + 30);
  standalone.cam.depthT = standalone.cam.pos.y;
  win.ocean.updateChaseCamera(0, true);
  tick(2);
  const last = new Map();
  let worst = 0, seen = 0;
  standalone.setMove(0.4, 1);
  for (let n = -1; n < 120; n++) {
    if (n >= 0) { standalone.cam.yawT += 0.06; tick(); }
    const drawn = new Map();
    for (const m of world.insts)
      for (let i = 0; i < m.count; i++) drawn.set(m.userData.ids[i], m.userData.lod[i]);
    for (const f of world.files) {
      if (f.dead) continue;
      const share = drawn.get(f.index) || 0;
      const want = rule(f, Math.hypot(f.x - eye.x, f.y - eye.y, f.z - eye.z));
      assert(Math.abs(share - want) < 1e-5,
        `mesh share ${share} matches the point shader's ${want} for ${f.name}`);
      if (share > 0) seen++;
      if (n >= 0) worst = Math.max(worst, Math.abs(share - (last.get(f.index) || 0)));
      last.set(f.index, share);
    }
  }
  standalone.clearInput();
  assert(seen > 1000, "the sprint actually passed through meshes");
  console.log(`lod: ${seen} mesh-frames, worst single-frame change ${worst.toFixed(3)}`);
  // A whole crossfade takes at least ~170 ms of game time, even on the budget edge.
  assert(worst < 0.3, `no fish changes tier by more than 0.3 in one 50 ms frame (worst ${worst.toFixed(3)})`);
}
// Sprint is the old top speed at once, then builds while it is held: 2.5x by
// five seconds, 5x at ten, and no more after. Letting go starts it over.
{
  const T = win.ocean.TUNE, top = T.swimSpeed * T.boost;
  const speed = () => standalone.cam.vel.length() / top;
  standalone.clearInput();
  standalone.setMove(0, 1, true);
  tick(20);                                  // 1 s: the body has caught up
  assert(speed() > 0.95 && speed() < 1.3, `sprint opens at the old top speed (${speed().toFixed(2)}x)`);
  tick(80);                                  // 5 s
  assert(speed() > 2.3 && speed() <= 2.5, `2.5x by five seconds (${speed().toFixed(2)}x)`);
  tick(100);                                 // 10 s
  assert(speed() > 4.7 && speed() <= 5, `5x at ten seconds (${speed().toFixed(2)}x)`);
  tick(100);                                 // 15 s
  assert(Math.abs(speed() - 5) < 0.01, `and it holds there (${speed().toFixed(2)}x)`);
  standalone.setMove(0, 1, false);
  tick(40);
  assert(Math.abs(speed() - 1 / T.boost) < 0.01, "letting go drops back to a swim");
  standalone.setMove(0, 1, true);
  tick(20);
  assert(speed() < 1.3, `the build starts over (${speed().toFixed(2)}x)`);
  standalone.clearInput();
}
assert(standalone.guide.root.position.y < 0, "standalone retains its underwater guide berth");
doc.querySelector("#haul").hidden = false;
key("Escape", { composedPath: () => [{ tagName: "BUTTON" }, doc] });
assert.equal(doc.querySelector("#haul").hidden, true, "Escape closes standalone haul from focused controls");
console.log("ocean integration: dock bounds, input ownership, blocking, Space edges, view, surface and renderer invariants passed");

// The player's own folder: opened read-only, scanned, and the fish keep the
// file behind them so a catch can read it. An empty folder leaves the water
// alone, and a cancelled picker is not an answer.
{
  context.setTimeout = fn => fn();
  const file = (name, size) => ({ kind: "file", name, getFile: async () => ({ name, size, lastModified: 0 }) });
  const folder = (name, kids) => ({
    kind: "directory", name, async *values() { yield* kids; },
    getFileHandle: async wanted => kids.find(k => k.name === wanted),
  });
  let picked, asked;
  win.showDirectoryPicker = () => {};
  context.showDirectoryPicker = async options => {
    asked = options;
    if (!picked) throw Object.assign(new Error("cancelled"), { name: "AbortError" });
    return picked;
  };
  const mineRoot = new Element(); mineRoot.host = new Element();
  let mineCatch;
  const mine = context.initOcean(mineRoot, { embedded: true, onCatch: f => { mineCatch = f; } });
  assert.equal(await mine.loadFolder(() => {}), null, "cancelling the picker loads nothing");
  assert.equal(mine.drive, null);
  picked = folder("empty", []);
  assert.equal((await mine.loadFolder(() => {})).count, 0);
  assert.equal(mine.drive, null, "an empty folder is not a sea");
  picked = folder("proj", [file("a.txt", 10), file("b.png", 4096),
    folder("src", [file("main.js", 900), file("big.mov", 5e9)])]);
  const progress = [];
  const drive = await mine.loadFolder((n, path) => progress.push([n, path]));
  assert.equal(asked.mode, "read", "the game never asks for the right to delete");
  assert.deepEqual({ ...drive }, { kind: "folder", label: "proj", count: 4 });
  assert.equal(mine.drive, drive);
  assert.deepEqual(progress[0], [0, "proj"], "the scan reports before the first file");
  assert.equal(progress.at(-1)[0], 4);
  assert.equal(mine.loadDemo().kind, "demo", "the demo can replace a folder");
  picked = folder("proj", [file("a.txt", 10)]);
  assert.equal((await mine.loadFolder(() => {})).count, 1, "and a folder the demo");
  assert.equal(mine.dive(), true);
  delete win.showDirectoryPicker; delete context.showDirectoryPicker;
  console.log("which water: empty until chosen, demo built once, folders read-only, cancel and empty load nothing");
}
