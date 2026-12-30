import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import * as THREE from "three";
import { kit } from "../src/kit.mjs";
const { PerspectiveCamera, Raycaster, Vector2, Vector3 } = THREE;

// Execute the actual interaction code without needing a browser/WebGL renderer.
const source = fs.readFileSync(new URL("../src/ocean.js", import.meta.url), "utf8");
const slice = (from, to) => {
  const start = source.indexOf(from), end = source.indexOf(to, start);
  assert(start >= 0 && end > start, `missing source section: ${from}`);
  return source.slice(start, end);
};
const handlers = {}, windowHandlers = {}, actionHandlers = {}, docHandlers = {};
const sheets = { "#haul": { hidden: true }, "#confirm": { hidden: true }, "#scan": { hidden: true } };
const rect = { left: 80, top: 40, width: 800, height: 500 };
const captured = new Set();
const lockRoot = { pointerLockElement: null }, looking = new Set();
let lockAsks = 0;
const canvas = {
  requestPointerLock: () => { lockAsks++; },
  addEventListener: (type, fn) => { handlers[type] = fn; },
  getBoundingClientRect: () => rect,
  setPointerCapture: id => captured.add(id),
  releasePointerCapture: id => captured.delete(id),
};
const model = vm.createContext({ ...THREE, kit, TAU: Math.PI * 2,
  guideMat: new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), guideScene: new THREE.Scene() });
vm.runInContext(slice("const FUR =", "const guideMat =") +
  slice("function buildGuide()", "/* A small procedural diver"), model);
const { root, kelp } = vm.runInContext("guide", model);
root.position.set(2, 1, -4);
root.visible = true;
const camera = new PerspectiveCamera(55, rect.width / rect.height, 0.1, 100);
camera.position.set(2, 2, 4);
camera.lookAt(2, 2, -4);
camera.updateMatrixWorld();
const calls = { hello: 0, jump: 0, net: 0, advance: 0 };
const ctx = vm.createContext({
  Raycaster, Vector2, camera, canvas, guide: { root, kelp },
  phase: "dock", world: {}, talkMode: null, introSeen: false, embedded: false, options: {},
  document: { addEventListener: (type, fn) => { docHandlers[type] = fn; } },
  root: lockRoot, TUNE: { mouseLook: 0.0025 },
  body: { classList: { toggle: (name, on) => on ? looking.add(name) : looking.delete(name) } },
  cam: { pos: new Vector3(2, 1, -2), vel: new Vector3(), yaw: 0, pitch: 0, yawT: 0, pitchT: 0 },
  keys: new Set(), glide: {}, SWIM_KEYS: [],
  tour: null, hailed: -1, asking: () => false, paged: () => ctx.talkMode === "fish",
  talk: f => ctx.talkToFish(f),
  $: selector => sheets[selector],
  clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
  held: () => ctx.talkMode === "intro",
  openIntro: first => { assert.equal(first, true); calls.hello++; ctx.talkMode = "intro"; },
  beginJump: () => calls.jump++, toggleNet: () => calls.net++, advance: () => calls.advance++,
  elAction: { addEventListener: (type, fn) => { actionHandlers[type] = fn; } },
  addEventListener: (type, fn) => { windowHandlers[type] = fn; },
});
vm.runInContext(
  slice("const down =", "let dragPointer =") +
  slice("let dragPointer =", "/* where the wheel") +
  slice("const nearKelp =", "function beginJump()") +
  slice('elAction.addEventListener("click", dockAction);', "/* yaw accumulates") +
  slice('addEventListener("keydown",', 'addEventListener("wheel",'), ctx);

const screen = point => {
  const p = point.clone().project(camera);
  return { clientX: rect.left + (p.x + 1) * rect.width / 2,
    clientY: rect.top + (1 - p.y) * rect.height / 2 };
};
const target = screen(new Vector3(2.16, 2.3, -3.9));
const event = (overrides = {}) => ({ pointerId: 1, isPrimary: true, button: 0, ...target, ...overrides });
const send = (type, overrides) => handlers[type](event(overrides));
const tap = overrides => { send("pointerdown", overrides); send("pointerup", overrides); };
const reset = () => {
  send("pointercancel");
  Object.keys(calls).forEach(key => { calls[key] = 0; });
  ctx.phase = "dock"; ctx.talkMode = null; ctx.introSeen = false;
  ctx.cam.pos.set(2, 1, -2); ctx.cam.yawT = ctx.cam.pitchT = 0; ctx.glide = {};
  root.visible = true;
  Object.values(sheets).forEach(sheet => { sheet.hidden = true; });
};
const noAction = () => assert.deepEqual(calls, { hello: 0, jump: 0, net: 0, advance: 0 });

// Nested character mesh, non-origin transforms, and offset canvas coordinates.
assert.equal(ctx.hitKelp(event()), true);
assert.equal(ctx.hitKelp(event(screen(new Vector3(3, 1, -2.5)))), false, "deck is not Kelp");
tap();
assert.equal(calls.hello, 1);
assert.equal(ctx.introSeen, true);
assert.equal(captured.size, 0);
reset();
ctx.cam.pos.z = -4.5; // E means jump here; clicking the character must still greet.
tap({ pointerType: "touch" });
assert.equal(calls.hello, 1);
assert.equal(calls.jump, 0);
reset();
actionHandlers.click();
assert.equal(calls.hello, 1, "button shares greeting");
reset();
windowHandlers.keydown({ key: "e", code: "KeyE" });
assert.equal(calls.hello, 1, "E shares greeting");
reset();
ctx.cam.pos.z = -4.5;
actionHandlers.click();
assert.equal(calls.jump, 1, "button at edge still jumps");

for (const block of [
  () => { ctx.cam.pos.z = 0; },
  () => { ctx.phase = "jump"; },
  () => { ctx.talkMode = "intro"; },
  () => { ctx.talkMode = "chat"; },
  () => { sheets["#haul"].hidden = false; },
  () => { sheets["#confirm"].hidden = false; },
  () => { root.visible = false; },
]) {
  reset(); block(); tap(); noAction();
}
for (const overrides of [{ button: 2 }, { button: 1 }, { isPrimary: false }, screen(new Vector3(3, 1, -2.5))]) {
  reset(); tap(overrides); noAction();
}
reset();
send("pointerup"); noAction(); // no down means no click
send("pointerdown"); send("pointercancel"); send("pointerup"); noAction();
send("pointerdown"); send("lostpointercapture"); send("pointerup"); noAction();
send("pointerdown"); send("pointerup", { pointerId: 2 }); noAction();
send("pointerdown", { pointerId: 2, isPrimary: false });
send("pointermove", { pointerId: 2, clientX: target.clientX + 50 });
send("pointerup"); assert.equal(calls.hello, 1, "second pointer cannot steal the primary gesture");
reset();
send("pointerdown");
send("pointermove", { clientX: target.clientX + 20 });
send("pointermove"); send("pointerup"); noAction();
assert.equal(ctx.glide, null, "drag-look cancels glide");
reset();
send("pointerdown"); send("pointerup", { clientX: target.clientX + 20 }); noAction();
reset();
send("pointerdown"); sheets["#confirm"].hidden = false; send("pointerup"); noAction();
reset();
send("pointerdown"); ctx.talkMode = "chat"; send("pointerup"); noAction();
for (const selector of ["#haul", "#confirm"]) {
  reset(); sheets[selector].hidden = false; actionHandlers.click(); noAction();
}
reset(); ctx.talkMode = "intro"; actionHandlers.click(); noAction();

reset(); ctx.phase = "ocean";
tap(); assert.equal(calls.net, 1, "underwater click still nets");
send("pointerdown"); send("pointercancel"); send("pointerup");
assert.equal(calls.net, 1, "cancelled underwater tap does not net");
send("pointerdown"); send("pointermove", { clientX: target.clientX + 20 });
assert(ctx.cam.yawT < 0, "drag still turns the camera");
send("pointerup"); assert.equal(calls.net, 1, "underwater drag does not net");
let talks = 0;
ctx.talkToFish = () => talks++;
windowHandlers.keyup({ key: "e", code: "KeyE" });
windowHandlers.keydown({ key: "e", code: "KeyE" });
windowHandlers.keyup({ key: "e", code: "KeyE" });
assert.equal(talks, 1, "underwater E talks to the fish");
assert.equal(calls.net, 1, "underwater E no longer nets");
ctx.talkMode = "fish";
windowHandlers.keydown({ key: "e", code: "KeyE" });
windowHandlers.keyup({ key: "e", code: "KeyE" });
assert.equal(calls.advance, 1, "E pages a fish's lines");
assert.equal(talks, 1);
ctx.talkMode = null;
actionHandlers.click();
assert.equal(talks, 2, "the action button talks to the fish too");

// A mouse takes the cursor instead of dragging; the crosshair clicks from then on.
const lock = held => { lockRoot.pointerLockElement = held ? canvas : null; docHandlers.pointerlockchange(); };
const mouse = { pointerType: "mouse" };
reset(); lockAsks = 0; ctx.phase = "ocean";
send("pointerdown", mouse);
assert.equal(lockAsks, 1, "a mouse click on the water asks for the cursor");
send("pointerup", mouse); noAction();
send("pointerdown", mouse); lock(true);
assert(looking.has("looking"), "the page knows the cursor is held");
assert.equal(captured.size, 0, "the lock ends the drag it started");
send("pointerup", mouse); noAction();
handlers.mousemove({ movementX: 40, movementY: 0 });
assert(Math.abs(ctx.cam.yawT + 40 * 0.0025) < 1e-9, "a held mouse turns the view");
ctx.cam.yawT = 0;
handlers.mousemove({ movementX: 5000, movementY: 0 });
assert(Math.abs(ctx.cam.yawT + 150 * 0.0025) < 1e-9, "a spike is clamped");
ctx.glide = {}; handlers.mousemove({ movementX: 0, movementY: 30 });
assert(ctx.cam.pitchT < 0, "moving down looks down");
assert.equal(ctx.glide, null, "looking takes over from a glide");
send("pointerdown", mouse); assert.equal(lockAsks, 2, "pointerdown is ignored while held");
handlers.mousedown({ button: 0 }); assert.equal(calls.net, 1, "a held click nets");
handlers.mousedown({ button: 2 }); assert.equal(calls.net, 1, "only the main button");
sheets["#confirm"].hidden = false;
handlers.mousedown({ button: 0 }); handlers.mousemove({ movementX: 40, movementY: 0 });
assert.equal(calls.net, 1, "blocked held click does nothing");
assert.equal(ctx.cam.yawT, 0, "blocked held mouse cannot turn");
sheets["#confirm"].hidden = true;
reset(); ctx.cam.yawT = 0; lock(true);
camera.lookAt(2.16, 2.3, -3.9); camera.updateMatrixWorld();
handlers.mousedown({ button: 0 });
assert.equal(calls.hello, 1, "Kelp under the crosshair is greeted");
camera.lookAt(2, 2, -4); camera.updateMatrixWorld();
lock(false);
assert(!looking.has("looking"), "Esc gives the cursor back");
handlers.mousemove({ movementX: 40, movementY: 0 });
handlers.mousedown({ button: 0 });
assert.equal(calls.hello, 1, "a free cursor's moves and clicks are not held ones");
reset(); lockAsks = 0;
tap(mouse);
assert.equal(lockAsks, 0, "clicking Kelp greets instead of taking the cursor");
assert.equal(calls.hello, 1);
reset(); lockAsks = 0; ctx.phase = "ocean";
send("pointerdown", mouse); docHandlers.pointerlockerror(); send("pointerup", mouse);
assert.equal(calls.net, 1, "a refused lock leaves the click its old meaning");
send("pointerdown", mouse); send("pointermove", { ...mouse, clientX: target.clientX + 20 });
assert(ctx.cam.yawT < 0, "and drag still looks");
send("pointerup", mouse);
reset(); lockAsks = 0; ctx.phase = "ocean";
tap({ pointerType: "touch" }); tap({ pointerType: "pen" });
assert.equal(lockAsks, 0, "fingers and pens never take the cursor");

// The rod. With the cursor held, a click at nobody casts; so does F. A click on
// Kelp is still his, and a free cursor's click is never a cast.
let casts = 0;
ctx.options.onCast = () => casts++;
const key = (k, extra) => { windowHandlers.keydown({ key: k, ...extra }); windowHandlers.keyup({ key: k }); };
const aim = (x, y, z) => { camera.lookAt(x, y, z); camera.updateMatrixWorld(); };
reset(); lock(true); aim(8, 2, -4);
handlers.mousedown({ button: 0 });
assert.equal(casts, 1, "a held click at nobody casts the rod");
noAction();
handlers.mousedown({ button: 2 });
assert.equal(casts, 1, "only the main button casts");
aim(2.16, 2.3, -3.9);
handlers.mousedown({ button: 0 });
assert.equal(casts, 1, "Kelp in the crosshair is talked to, not fished at");
assert.equal(calls.hello, 1);
reset(); aim(8, 2, -4);
sheets["#confirm"].hidden = false; handlers.mousedown({ button: 0 });
assert.equal(casts, 1, "a blocked click does not cast");
reset(); ctx.phase = "jump"; handlers.mousedown({ button: 0 });
assert.equal(casts, 1, "nor one in mid-air");
reset(); lock(false); aim(2, 2, -4);
const away = screen(new Vector3(3, 1, -2.5));
send("pointerdown", { ...mouse, ...away }); docHandlers.pointerlockerror(); send("pointerup", { ...mouse, ...away });
tap({ pointerType: "touch", ...away });
assert.equal(casts, 1, "a free cursor's click and a finger's tap never cast");
reset(); ctx.embedded = true;
key("f");
assert.equal(casts, 2, "F casts from the dock");
key("f", { repeat: true });
assert.equal(casts, 2, "a held F is one cast");
ctx.phase = "ocean"; key("f");
assert.equal(casts, 2, "nobody fishes from underwater");
ctx.phase = "dock"; ctx.talkMode = "chat"; key("f");
assert.equal(casts, 2, "a conversation owns the keys");
ctx.talkMode = null; ctx.embedded = false; key("f");
assert.equal(casts, 2, "the folder viewer has no rod");
console.log("ocean Kelp click: raycast, shared greeting, edge priority, input guards, cancel, drag, net, pointer-lock look and the rod passed");
