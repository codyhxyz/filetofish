import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import * as THREE from "three";
import * as taxonomy from "../../src/taxonomy.mjs";
import * as lineage from "../../src/lineage.mjs";
import * as scan from "../../src/scan.mjs";
import * as format from "../../src/format.mjs";
import { kit } from "../../src/kit.mjs";
import * as light from "../../src/dive-light.mjs";
import * as residents from "../../src/residents.mjs";
import * as dive from "../../src/guided-dive.mjs";
import * as stations from "../../src/stations.mjs";
import { loadSrc } from "./load-src.mjs";

// Run the real ocean runtime, geometry and controller in Node; only DOM, audio
// and GPU calls are stubbed. No browser, WebGL context or folder permission.
const source = fs.readFileSync(new URL("../../src/ocean.js", import.meta.url), "utf8")
  .replace(/^import [\s\S]*? from "[^"]+";\n/gm, "")
  .replace("export function initOcean", "function initOcean")
  // the glow check needs the world itself, which embedded mode keeps private
  .replace("world = { files,", "globalThis.probe = { lightPuff, get world() { return world; } };\n  world = { files,");
assert(source.includes("globalThis.probe"));
const { HALLOWEEN, inSeason } = await loadSrc("season.js");

export class Element {
  hidden = true;
  style = {};
  dataset = {};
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

/* `season` pins the calendar, since the suite has to mean the same thing in
   October as in May: null is any other month, "halloween" October, "eve" the
   31st. The season module's own flags are what it would have resolved. */
export function oceanVM({ season = null, search = "?demo" } = {}) {
  const current = season ? HALLOWEEN : null, eve = season === "eve";
  const root = new Element(), host = new Element(), doc = new Element(), win = new Element();
  root.host = host;
  doc.hidden = false;
  doc.body = new Element();
  doc.createElement = () => new Element();
  const gpu = { renderer: null, count: 0 };
  class Renderer {
    constructor(options) { this.options = options; gpu.renderer = this; gpu.count++; }
    setClearColor(color, alpha) { this.alpha = alpha; }
    setPixelRatio() {}
    setSize() {}
    setRenderTarget(target) { this.target = target; }
    clear() { if (!this.target) this.screenAlpha = this.alpha; }
    render(scene) { this.scenes.push(scene); }
    scenes = [];
  }
  let clock = 0, nextFrame;
  const context = vm.createContext({ ...THREE, ...taxonomy, ...lineage, ...scan, ...format, kit,
    ...light, ...residents, ...dive, ...stations, setUnderwaterHush() {}, WebGLRenderer: Renderer,
    document: doc, window: win, location: { search },
    innerWidth: 800, innerHeight: 600, devicePixelRatio: 1,
    performance: { now: () => clock },
    requestAnimationFrame: fn => { nextFrame = fn; }, setTimeout() {},
    addEventListener: win.addEventListener.bind(win),
    SND: { voice: { step: 0.01 } }, speak: () => ({ stop() {} }), beats: () => 1,
    isOn: () => false, setOn() {}, audio: () => null, sfx() {},
    HALLOWEEN, halloween: !!current, eve, inSeason: item => inSeason(item, current),
    markSeason(el) {
      if (current) el.dataset.season = current;
      if (eve) el.dataset.eve = "";
    },
  });
  vm.runInContext(source, context);
  const tick = (count = 1) => {
    for (let i = 0; i < count; i++) { clock += 50; gpu.renderer.scenes = []; nextFrame(clock); }
  };
  const fire = (target, type, event = {}) => {
    for (const fn of target.listeners[type] || []) fn(event);
  };
  return { context, root, host, doc, win, gpu, tick, fire };
}
