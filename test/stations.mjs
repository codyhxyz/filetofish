import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { Color, PerspectiveCamera, Scene, Vector3 } from "three";
import { diveLightUniforms } from "../src/dive-light.mjs";
import { FRAME, FRAMES } from "../src/diver-art.mjs";
import { createStations } from "../src/stations.mjs";

const KINDS = ["image", "video", "audio", "code", "doc", "archive", "other"];
const DT = 1 / 60;

function sea({ reducedMotion = false } = {}) {
  const drawn = [];
  const art = { FRAME, FRAMES, drawDiver(look) {
    drawn.push(look);
    return new Uint8Array(FRAME.w * FRAMES.length * FRAME.h * 4);
  } };
  const fishScene = new Scene(), waterScene = new Scene(), camera = new PerspectiveCamera(58, 1.6, 0.5, 4200);
  const uniforms = { uWater: { value: new Color() }, uFog: { value: 0.004 }, uTime: { value: 0 }, ...diveLightUniforms() };
  const stations = createStations({ fishScene, waterScene, uniforms, floor: 0.15, reducedMotion }, art);
  const named = (scene, name) => scene.children.filter(o => o.name === name);
  const s = {
    stations, fishScene, waterScene, camera, uniforms, drawn, t: 0,
    props: () => named(fishScene, "station").filter(o => o.visible),
    divers: () => named(fishScene, "resident").filter(o => o.visible),
    lamps: named(waterScene, "station-lanterns")[0], bubbles: named(waterScene, "station-bubbles")[0],
    /* the camera is the visitor unless told otherwise */
    step(seconds = DT, more = {}) {
      for (let left = seconds; left > 1e-9; left -= DT) {
        s.t += DT; uniforms.uTime.value = s.t;
        stations.update({ camera, dt: DT, t: s.t, visible: true, player: camera.position,
          leaderIndex: -1, leader: undefined, talking: -1, mouth: 0, ...more });
      }
    },
    frame: (i = 0) => FRAMES[s.divers()[i].material.uniforms.uFrame.value],
    fade: (i = 0) => s.divers()[i].material.uniforms.uFade.value,
    flip: (i = 0) => s.divers()[i].material.uniforms.uFlip.value,
  };
  return s;
}
const row = (n, gap = 20) => Array.from({ length: n }, (_, i) =>
  ({ x: i * gap, y: -100, z: 0, kind: KINDS[i % KINDS.length], look: { suit: i / n } }));
const one = (kind = "code") => [{ x: 0, y: -100, z: 0, kind, look: {} }];

test("every lantern is one draw call, and only the nearest six are built", () => {
  const s = sea();
  s.stations.set(row(1000));
  s.camera.position.set(501, -100, 30);
  const objects = s.fishScene.children.length + s.waterScene.children.length;
  s.step();
  assert.equal(s.waterScene.children.length, 2);
  assert.equal(s.lamps.geometry.attributes.position.count, 1000);
  assert.equal(s.lamps.frustumCulled, false);
  assert.equal(s.props().length, 6);
  assert.deepEqual(s.props().map(o => o.position.x).sort((a, b) => a - b), [460, 480, 500, 520, 540, 560]);
  const rigs = new Set(s.props());
  s.camera.position.x = 9000; s.step();
  assert.equal(s.props().length, 6);
  assert(s.props().every(o => rigs.has(o)), "the rigs are pooled");
  assert.equal(s.fishScene.children.length + s.waterScene.children.length, objects);
  s.camera.position.x = 60000; s.step();
  assert.equal(s.props().length + s.divers().length, 0, "nothing is built beyond the reach");
});

test("rigs share their materials, and a kind's geometry", () => {
  const s = sea();
  s.stations.set(row(6).map(st => ({ ...st, kind: "doc" })));
  s.camera.position.set(50, -100, 30); s.step();
  assert.equal(new Set(s.props().map(o => o.geometry)).size, 1);
  assert.equal(new Set(s.props().map(o => o.material)).size, 1);
  assert.equal(new Set(s.divers().map(o => o.geometry)).size, 1);
  assert.equal(new Set(s.divers().map(o => o.material.fragmentShader)).size, 1, "one program");
});

/* cover a small screen from straight ahead: which triangle's paint is nearest */
function look(geometry, { w = 120, h = 150, x0 = -5, x1 = 5, y0 = -0.5, y1 = 12 } = {}) {
  const P = geometry.attributes.position, z = new Float32Array(w * h).fill(-Infinity), who = new Int32Array(w * h).fill(-1);
  for (let t = 0; t < P.count; t += 3) {
    const v = [0, 1, 2].map(i => [(P.getX(t + i) - x0) / (x1 - x0) * w, (P.getY(t + i) - y0) / (y1 - y0) * h, P.getZ(t + i)]);
    const [a, b, c] = v, area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-9) continue;
    const lo = n => Math.max(0, Math.floor(Math.min(a[n], b[n], c[n]))), hi = (n, m) => Math.min(m, Math.ceil(Math.max(a[n], b[n], c[n])));
    for (let y = lo(1); y < hi(1, h); y++) for (let x = lo(0); x < hi(0, w); x++) {
      const px = x + 0.5, py = y + 0.5;
      const A = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area;
      const B = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area, C = 1 - A - B;
      if (A < 0 || B < 0 || C < 0) continue;
      const d = A * a[2] + B * b[2] + C * c[2], i = y * w + x;
      if (d > z[i]) { z[i] = d; who[i] = t; }
    }
  }
  return { w, h, z, who, at: (x, y) => Math.floor((y - y0) / (y1 - y0) * h) * w + Math.floor((x - x0) / (x1 - x0) * w) };
}

test("the furniture is finite, the size it says, and leaves the diver in view", () => {
  const outlines = new Set();
  for (const kind of KINDS) {
    const s = sea();
    s.stations.set(one(kind));
    s.camera.position.set(0, -97, 60); s.step();
    const g = s.props()[0].geometry;
    for (const a of Object.values(g.attributes)) assert(a.array.every(Number.isFinite), kind);
    assert.equal(g.attributes.paint.count, g.attributes.position.count);
    assert(g.attributes.position.count / 3 < 3000, kind + " stays cheap");
    g.computeBoundingBox();
    const { min, max } = g.boundingBox;
    assert(max.x - min.x > 7.5 && max.x - min.x < 9.5, kind + " is about nine across: " + (max.x - min.x));
    assert(max.z - min.z < 6.5 && max.y < 11.5 && min.y >= -10, kind);
    const v = look(g);
    /* the diver is 5 tall on the deck at (-0.4, 0.6), about 2.6 across the helmet */
    for (let y = 0.5; y < 5; y += 0.1) for (let x = -1.6; x < 0.8; x += 0.1)
      assert(v.z[v.at(x, y)] < 0.6, `${kind} has something in front of the diver at ${x.toFixed(1)}, ${y.toFixed(1)}`);
    const lamp = v.who[v.at(-2.6, 4.45)];
    assert.equal(g.attributes.paint.getW(lamp), 1, "you can see the flame from the front");
    outlines.add(v.who.map(t => t < 0 ? 0 : 1).join(""));
  }
  assert.equal(outlines.size, KINDS.length, "each trade has its own silhouette");
  const s = sea();
  s.stations.set(one("spreadsheet"));
  assert.throws(() => s.step(), /no station for a project of spreadsheet/);
});

test("the card turns to the camera, upright, and faces the way they are going", () => {
  const s = sea();
  s.stations.set(one());
  for (const [x, z] of [[40, 0], [-30, 30], [0, -50], [12, 9]]) {
    s.camera.position.set(x, -60, z); s.step();
    const mesh = s.divers()[0], n = new Vector3(0, 0, 1).applyEuler(mesh.rotation);
    const to = new Vector3().subVectors(s.camera.position, mesh.position).setY(0).normalize();
    assert(n.dot(to) > 0.9999); assert.equal(n.y, 0);
  }
  /* watching from +z, screen right is +x: yaw -90 degrees swims right, +90 left */
  s.camera.position.set(0, -97, 40);
  const lead = (yaw, pitch = 0) => s.step(DT, { leaderIndex: 0, leader: { x: 0, y: -97, z: 0, yaw, pitch, pose: "swim" } });
  lead(-Math.PI / 2); assert.equal(s.flip(), 0);
  lead(Math.PI / 2); assert.equal(s.flip(), 1);
  lead(0.05); assert.equal(s.flip(), 1, "swimming straight off keeps the side they had");
  for (const yaw of [-Math.PI / 2, Math.PI / 2]) {
    lead(yaw, -0.5);
    const nose = new Vector3(s.flip() ? -1 : 1, 0, 0).applyEuler(s.divers()[0].rotation);
    assert(nose.y < -0.2, "nose down on the way down, either way round");
  }
});

test("they study, notice you, wave, wait, and go back to work", () => {
  const s = sea();
  s.stations.set(one());
  s.camera.position.set(0, -97, 60);
  const seen = new Set();
  for (let i = 0; i < 300; i++) { s.step(); seen.add(s.frame()); }
  assert.deepEqual([...seen].sort(), ["study0", "study1"]);
  assert.equal(s.flip(), 1, "turned to the clipboard, which is on the left");
  s.camera.position.z = 40; s.step();
  assert.equal(s.frame(), "notice");
  s.step(0.4); assert.equal(s.frame(), "notice");
  s.step(0.15); assert.match(s.frame(), /^wave/);
  const waves = new Set();
  for (let i = 0; i < 135; i++) { s.step(); waves.add(s.frame()); }
  assert.deepEqual([...waves].sort(), ["wave0", "wave1"]);
  s.step(0.3); assert.match(s.frame(), /^(idle0|blink)$/);
  const idle = new Set();
  for (let i = 0; i < 300; i++) { s.step(); idle.add(s.frame()); }
  assert.deepEqual([...idle].sort(), ["blink", "idle0"]);
  s.camera.position.z = 65; s.step(); assert.match(s.frame(), /^(idle0|blink)$/, "not until you are well away");
  s.camera.position.z = 75; s.step(); assert.match(s.frame(), /^study/);
});

test("talking follows the mouth and rests between pages", () => {
  const s = sea();
  s.stations.set(one());
  s.camera.position.set(0, -97, 12); s.step();
  s.step(DT, { talking: 0, mouth: 0.9 }); assert.equal(s.frame(), "talk1");
  s.step(DT, { talking: 0, mouth: 0.1 }); assert.equal(s.frame(), "talk0");
  s.step(0.1, { talking: 0, mouth: 0 }); assert.equal(s.frame(), "talk0", "a space is not a pause");
  s.step(0.4, { talking: 0, mouth: 0 }); assert.match(s.frame(), /^(idle0|blink)$/);
  s.step(); assert.match(s.frame(), /^(idle0|blink)$/, "no second wave after a conversation");
});

test("a dive takes them away, and nothing pops when it ends", () => {
  const s = sea();
  s.stations.set(row(12, 15));
  s.camera.position.set(0, -97, 12); s.step();
  const home = s.stations.diverAt(0);
  s.step(DT, { leaderIndex: 0 });
  assert(Math.abs(s.stations.diverAt(0).y - home.y) < 0.05, "no leader yet, so they have not moved");
  const leader = { x: 0, y: -600, z: 500, yaw: 0, pitch: -0.3, pose: "swim" };
  s.camera.position.set(0, -595, 510);
  s.step(DT, { leaderIndex: 0, leader });
  assert.match(s.frame(), /^swim/);
  assert.equal(s.divers().length, 1, "drawn though their station is out of reach");
  assert.equal(s.props().length, 0);
  assert.deepEqual(s.stations.diverAt(0), { x: 0, y: -600, z: 500 });
  assert.equal(s.stations.near(0, -600, 505, 17), 0);
  for (const pose of ["point", "wave", "idle"]) {
    s.step(DT, { leaderIndex: 0, leader: { ...leader, pose } });
    assert.match(s.frame(), pose === "idle" ? /^(idle0|blink)$/ : new RegExp("^" + pose));
  }
  s.step(DT, { leaderIndex: 0, leader: { ...leader, pose: "idle" }, talking: 0, mouth: 0.9 });
  assert.equal(s.frame(), "talk1", "they can say what they are showing you");
  /* the parting words are said where the two of you are */
  s.step(1, { talking: 0, mouth: 0.9 });
  assert.equal(s.frame(), "talk1"); assert.equal(s.fade(), 1);
  assert.deepEqual(s.stations.diverAt(0), { x: 0, y: -600, z: 500 });
  /* then home: always fading or still while they are somewhere, never both at once */
  let was = s.stations.diverAt(0), shown = 1, jumps = 0;
  for (let i = 0; i < 60 * 1.4; i++) {
    s.step();
    if (!s.divers().length) break;
    const p = s.stations.diverAt(0), moved = Math.hypot(p.x - was.x, p.y - was.y, p.z - was.z);
    assert(Math.abs(s.fade() - shown) < 0.05, "no jump in how much of them is there");
    if (moved > 1) { jumps++; assert(shown < 0.05, "only moved while out of sight"); }
    was = p; shown = s.fade();
  }
  assert.equal(jumps, 1);
  s.camera.position.set(0, -97, 12); s.step(1.6);
  assert.equal(s.fade(s.divers().findIndex(o => Math.abs(o.position.x) < 2)), 1);
  assert(Math.hypot(s.stations.diverAt(0).x, s.stations.diverAt(0).z) < 2, "back on the deck");
});

test("near() measures to the diver, wherever they are", () => {
  const s = sea();
  s.stations.set(row(30));
  assert.equal(s.stations.near(41, -97, 5, 17), 2);
  assert.equal(s.stations.near(41, -20, 5, 17), -1);
  const d = s.stations.diverAt(7);
  assert(Math.abs(d.x - 140) < 2 && d.y > -98 && d.y < -96);
  assert.notEqual(s.stations.diverAt(7), s.stations.diverAt(7), "yours to keep");
});

test("bubbles go round a ring and are only sent when there is a new one", () => {
  const s = sea();
  s.stations.set(one());
  s.camera.position.set(0, -97, 500); s.step();
  assert.equal(s.bubbles.visible, false);
  const born = s.bubbles.geometry.attributes.born, n = born.count, version = born.version;
  s.step(1); assert.equal(born.version, version);
  s.stations.bubble(1, 2, 3); s.step();
  assert.equal(s.bubbles.visible, true);
  const fresh = () => born.array.filter((v, i) => i % 2 === 0 && v > 0).length;
  const puff = fresh();
  assert(puff > 0 && puff < 10);
  for (let i = 0; i < n * 2; i++) s.stations.bubble(i, 0, 0);
  assert.equal(fresh(), n, "it wraps rather than grows");
  s.step(5); assert.equal(s.bubbles.visible, false);
  s.camera.position.z = 20; s.step(6);
  assert.equal(s.bubbles.visible, true, "they breathe when you are near");
});

test("set and clear let go of what they replace", () => {
  const s = sea(), gone = [];
  const watch = (o, what) => o.addEventListener("dispose", () => gone.push(what));
  s.stations.clear();                                      // nothing there yet
  s.stations.set(row(6));
  s.camera.position.set(50, -97, 20); s.step();
  assert.equal(s.drawn.length, 6);
  watch(s.lamps.geometry, "lamps");
  for (const o of s.divers()) watch(o.material.uniforms.tDiver.value, "drawing");
  for (const o of s.props()) watch(o.geometry, "furniture");
  s.stations.set(row(2));
  assert.deepEqual(gone.sort(), [...Array(6).fill("drawing"), "lamps"]);
  assert.equal(s.props().length + s.divers().length, 0);
  s.step(); assert.equal(s.props().length, 2);
  gone.length = 0;
  s.stations.clear();
  assert.equal(gone.filter(w => w === "furniture").length, 6);
  s.step();
  assert.equal(s.props().length + s.divers().length, 0);
  assert.equal(s.lamps.visible, false); assert.equal(s.bubbles.visible, false);
  assert.equal(s.stations.near(0, -97, 0, 1e6), -1);
});

test("a diver is drawn once for as long as you stay about, and not hoarded", () => {
  const s = sea(), live = new Set();
  s.stations.set(row(60));
  for (const x of [0, 40, 0, 40]) { s.camera.position.set(x, -97, 10); s.step(); }
  assert.equal(new Set(s.drawn).size, s.drawn.length);
  for (let x = 0; x < 1200; x += 10) {
    s.camera.position.x = x; s.step();
    for (const o of s.divers()) {
      const tex = o.material.uniforms.tDiver.value;
      if (live.has(tex)) continue;
      live.add(tex); tex.addEventListener("dispose", () => live.delete(tex));
    }
  }
  assert.equal(s.drawn.length, 60);
  assert(live.size <= 12);
});

test("off the water, all of it is hidden", () => {
  const s = sea();
  s.stations.set(row(3));
  s.camera.position.set(0, -97, 10); s.step();
  s.step(DT, { visible: false });
  assert.equal(s.props().length + s.divers().length, 0);
  assert(!s.lamps.visible && !s.bubbles.visible);
  s.step(); assert.equal(s.props().length, 3);
});

test("reduced motion stills the bobbing, the breathing and the drawings", () => {
  for (const reducedMotion of [false, true]) {
    const s = sea({ reducedMotion }), ys = new Set(), frames = new Set();
    s.stations.set(one());
    s.camera.position.set(0, -97, 60);
    for (let i = 0; i < 400; i++) { s.step(); ys.add(s.props()[0].position.y); frames.add(s.frame()); }
    assert.equal(ys.size === 1, reducedMotion);
    assert.equal(frames.size === 1, reducedMotion);
    s.camera.position.z = 20; s.step(8);
    assert.equal(s.bubbles.visible, !reducedMotion);
    for (const m of [s.lamps.material.vertexShader, s.props()[0].material.fragmentShader])
      assert.equal(/float sway\(\)\{ return 0\.0; \}/.test(m), reducedMotion);
  }
});

test("points are sized from the buffer they are drawn into", () => {
  const s = sea();
  s.lamps.onBeforeRender({ getDrawingBufferSize: v => v.set(2000, 1200), getPixelRatio: () => 2 });
  assert.deepEqual(s.lamps.material.uniforms.uView.value.toArray(), [1200, 2]);
  assert.equal(s.lamps.material.uniforms.uView, s.bubbles.material.uniforms.uView);
});

test("the shaders and their materials agree", t => {
  const s = sea();
  s.stations.set(one());
  s.camera.position.set(0, -97, 10); s.step(1);
  const mats = [s.props()[0].material, s.divers()[0].material, s.lamps.material, s.bubbles.material];
  const names = (src, word) => [...src.matchAll(new RegExp(`^\\s*(?:${word}\\s+[^;]+;\\s*)+`, "gm"))]
    .flatMap(m => m[0].split(";")).map(d => d.trim()).filter(d => d.startsWith(word))
    .flatMap(d => d.replace(new RegExp(`^${word}\\s+(\\w+)\\s+`), "$1|").split("|")[1].split(",")
      .map(n => d.split(/\s+/)[1] + " " + n.trim())).sort();
  const has = spawnSync("glslangValidator", ["--version"]).status === 0;
  if (!has) t.diagnostic("glslangValidator not installed: not compiled");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stations-glsl-"));
  try {
    for (const m of mats) {
      const { vertexShader: vs, fragmentShader: fs_ } = m;
      for (const src of [vs, fs_]) for (const [a, b] of ["()", "{}"])
        assert.equal(src.split(a).length, src.split(b).length, "balanced " + a + b);
      const declared = new Set([...names(vs, "uniform"), ...names(fs_, "uniform")].map(d => d.split(" ")[1]));
      assert.deepEqual([...declared].sort(), Object.keys(m.uniforms).sort());
      assert(Object.values(m.uniforms).every(u => u && u.value != null));
      assert.deepEqual(names(vs, "varying"), names(fs_, "varying"));
      if (!has) continue;
      const head = "#version 300 es\nprecision highp float;\nprecision highp int;\n#define texture2D texture\n";
      fs.writeFileSync(path.join(dir, "a.vert"), head + "#define attribute in\n#define varying out\n" +
        "uniform mat4 modelMatrix, viewMatrix, modelViewMatrix, projectionMatrix; uniform vec3 cameraPosition;\n" +
        "in vec3 position; in vec3 normal; in vec2 uv;\n" + vs);
      fs.writeFileSync(path.join(dir, "a.frag"), head + "#define varying in\nout vec4 outColor;\n#define gl_FragColor outColor\n" +
        "uniform vec3 cameraPosition;\n" + fs_);
      const r = spawnSync("glslangValidator", ["-l", path.join(dir, "a.vert"), path.join(dir, "a.frag")], { encoding: "utf8" });
      assert.equal(r.status, 0, r.stdout + r.stderr);
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  /* what the lead's lights change, they change here too: one object, not a copy */
  for (const k of ["uHush", "uLampPos", "uLampDir", "uLampPow", "uFloodPow"])
    for (const m of mats.slice(0, 2)) assert.equal(m.uniforms[k], s.uniforms[k]);
});
