import assert from "node:assert/strict";
import { test } from "node:test";
import { oceanVM } from "./helpers/ocean-vm.mjs";

/* the standalone ocean on the demo drive, already in the water */
function dive(season, { reducedMotion = false } = {}) {
  const h = oceanVM({ season });
  h.win.matchMedia = () => ({ matches: reducedMotion });
  h.context.initOcean(h.doc);
  h.tick();
  return { ...h, ocean: h.win.ocean };
}
/* every line of the intro, in order */
function script({ ocean }) {
  ocean.openIntro(true);
  const lines = [ocean.line];
  for (let i = 0; i < 24; i++) {
    ocean.advance(); ocean.advance();        // finish the line, then the next one
    if (ocean.line !== lines.at(-1)) lines.push(ocean.line);
  }
  return lines;
}
const sceneOf = (h, obj) => h.gpu.renderer.scenes.find(s => s.getObjectById(obj.id));
const tailLamp = h => {
  const i = h.ocean.ARCH.findIndex(a => a.key === "gulper");
  return h.ocean.world.insts[i].geometry.attributes.part.array.includes(3);
};

const year = dive(null), october = dive("halloween"), eve = dive("eve");

test("out of season the ocean is exactly the year-round one", () => {
  const { TUNE, SEASONAL } = year.ocean;
  assert.equal(year.doc.body.dataset.season, undefined, "no data-season for the stylesheet");
  assert.equal(year.ocean.lurker, null, "nothing in the fog, not even hidden");
  assert.equal(TUNE.glow, 0);
  assert.equal(TUNE.lurkEvery, 0);
  for (const key of Object.keys(SEASONAL.halloween))
    assert.notEqual(TUNE[key], SEASONAL.halloween[key], `${key} keeps its year-round value`);
  assert(!tailLamp(year), "the gulper has no tail lamp");
  assert(!script(year).some(l => /october|the eve/.test(l)), "kelp says nothing seasonal");
  year.tick(200);
  assert(!year.gpu.renderer.scenes.some(s => s.getObjectByName("lurker")));
});

test("October changes only what SEASONAL names, in one place", () => {
  const base = year.ocean.TUNE, oct = october.ocean.TUNE, all = eve.ocean.TUNE;
  const { SEASONAL } = october.ocean;
  const changed = t => Object.keys(base).filter(k => t[k] !== base[k]).sort();
  assert.deepEqual(changed(oct), Object.keys(SEASONAL.halloween).sort());
  assert.deepEqual(changed(all).filter(k => !(k in SEASONAL.halloween) && !(k in SEASONAL.eve)), []);
  for (const [k, v] of Object.entries(SEASONAL.eve)) assert.equal(all[k], v);
  assert(oct.darkAt < base.darkAt && all.darkAt < oct.darkAt, "the light dies sooner, sooner still on the eve");
  assert(all.lurkEvery < oct.lurkEvery, "and they come round more often on the eve");
  assert.equal(october.doc.body.dataset.season, "halloween");
  assert.equal(eve.doc.body.dataset.eve, "");
});

test("the deep burns in October, from per-archetype data", () => {
  const { ARCH, world } = october.ocean;
  for (const key of ["angler", "gulper", "oarfish", "whale", "cachalot"])
    assert(ARCH.find(a => a.key === key).glow.eyes > 0, `${key} has glowing eyes`);
  assert(ARCH.filter(a => a.glow).every(a => ["angler", "gulper", "oarfish", "whale", "cachalot"].includes(a.key)),
    "only the deep archetypes glow");
  assert(tailLamp(october), "a lamp but no lure hangs it off the tail");
  const angler = world.insts[ARCH.findIndex(a => a.key === "angler")];
  assert.equal(angler.material.uniforms.uGlow.value, 1);
  const glow = angler.geometry.attributes.glow.array, part = angler.geometry.attributes.part.array;
  assert(part.every((p, i) => (p === 0) === (glow[i] === 0)), "only eyes and lamps carry a burn");
});

test("kelp's October lines are tagged entries in the one script", () => {
  const oct = script(october), all = script(eve);
  assert(oct.some(l => l.includes("october")), "an October line in the intro");
  assert(!oct.some(l => l.includes("the eve")), "the eve line waits for the 31st");
  assert(all.some(l => l.includes("the eve")), "and is there on it");
  assert.equal(oct.at(-1), script(year).at(-1), "the intro still ends on his question");
  assert.equal(all.length, script(year).length + 2);
});

test("what passes in the fog is never a file: not aimed, netted or counted", () => {
  const h = october, { ocean } = h, world = ocean.world, lurker = ocean.lurker;
  const files = world.files.length, shown = h.doc.querySelector("#s-files").textContent;
  ocean.TUNE.lurkEvery = 2;                      // let one come round on its own
  h.tick(120);
  assert(lurker.visible, "something surfaced");
  const water = sceneOf(h, lurker);
  assert(water && !world.insts.some(m => water.getObjectById(m.id)), "it is drawn with the water, not the fish");
  const d = lurker.position.distanceTo(ocean.camera.position);
  assert(d >= ocean.TUNE.lurkNear * 0.7, `and it is far off (${d.toFixed(0)})`);
  assert(lurker.scale.x > 40, "and enormous");
  /* look straight at it: the crosshair still only finds files */
  const to = lurker.position.clone().sub(ocean.cam.pos);
  ocean.cam.yaw = ocean.cam.yawT = Math.atan2(-to.x, -to.z);
  ocean.cam.pitch = ocean.cam.pitchT = Math.atan2(to.y, Math.hypot(to.x, to.z));
  h.tick(10);
  for (let i = 0; i < 5; i++) {
    const aimed = ocean.pick();
    assert(aimed === null || world.files.includes(aimed), "pick only ever returns a file");
    h.tick();
  }
  h.fire(h.win, "keydown", { key: "e", code: "KeyE", preventDefault() {}, composedPath: () => [h.doc] });
  assert(![...ocean.net].some(f => !world.files.includes(f)), "the net only ever holds files");
  assert.equal(world.files.length, files);
  assert.equal(h.doc.querySelector("#s-files").textContent, shown, "the count does not move");
  /* swim at it and it is gone before you arrive */
  ocean.cam.pos.copy(lurker.position);
  ocean.cam.depthT = lurker.position.y;
  h.tick(30);
  assert(!lurker.visible || lurker.position.distanceTo(ocean.camera.position) > ocean.TUNE.lurkNear * 0.7,
    "it never lets you close on it");
});

test("nothing surfaces for anyone who asked for less motion", () => {
  const h = dive("eve", { reducedMotion: true });
  h.ocean.TUNE.lurkEvery = 1;
  h.ocean.lurk();
  h.tick(200);
  assert.equal(h.ocean.lurker.visible, false);
});
