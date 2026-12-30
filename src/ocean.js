/* ocean -- a file viewer.

   Every file is a fish. Depth is size, lateral position is folder, colour is
   type, and how faded it is is how long since you touched it. Four draw tiers
   hand off inside the turbidity, so the fog is the render budget rather than
   an apology for it.

   Reads a real folder off your disk, in your browser, and never sends a byte
   anywhere. See OCEAN.md for why each default is what it is. */

import {
  Scene, PerspectiveCamera, OrthographicCamera, WebGLRenderer, WebGLRenderTarget,
  BufferGeometry, BufferAttribute, InstancedMesh, InstancedBufferAttribute,
  Mesh, Points, ShaderMaterial, MeshBasicMaterial, Color, NearestFilter,
  Vector3, Vector4, Object3D, PlaneGeometry, DoubleSide, AdditiveBlending, Vector2, Raycaster,
} from "three";
import { P as SND, speak, beats, isOn, setOn, audio, sfx } from "./sfx.js";
import { kinOf, classOf, genusOf, cohortOf } from "./taxonomy.mjs";
import { colourTree, shadeHSL } from "./lineage.mjs";
import { scanFolder, folderFromList } from "./scan.mjs";
import { fmtBytes, fmtCount, relAge } from "./format.mjs";
import { kit } from "./kit.mjs";
import { DIVE_LIGHT, diveLightUniforms } from "./dive-light.mjs";
import { findProjects, castOf, recall, remember, discover, stationSpots,
  greeting, declined, reveal, parting, smalltalk } from "./residents.mjs";
import { startDive, stepDive, releaseDive } from "./guided-dive.mjs";
import { createStations } from "./stations.mjs";
import { setUnderwaterHush } from "./underwater-audio.mjs";
import { HALLOWEEN, halloween, eve, inSeason, markSeason } from "./season.js";

export function initOcean(root, options = {}) {
const embedded = options.embedded === true;
const reducedMotion = !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const body = root.host || document.body;
const $ = s => root.querySelector(s);
markSeason(body);

const TUNE = {
  /* --- the two axes that carry meaning --------------------------------- */
  depth: 900,             // world units from surface to abyss
  /* what the top and bottom of the water weigh is not a knob: the column is
     fitted to the drive's own p01..p99 of log2(bytes), so any drive fills it */
  sizeCurve: 1.0,         // 1.0 is linear in log2 -- one doubling, one step down
  bandJitter: 6,          // world units of scatter, so a size band is a shoal
                          //    with thickness rather than a sheet of paper
  lateral: 760,           // radius of the whole packed field

  /* --- what a file looks like ------------------------------------------ */
  sizeGain: 1.0,          // scales the whole size ladder (SIZE_LADDER below)
  schoolTight: 0.34,      // how hard same-species-same-size files clump
  deepFrom: 0.62,         // fraction of the column below which deep-sea forms start
  deepTo: 0.86,           // ...and past which everything down there is one
  bleach: 0.62,           // how much colour a file at p99 age has lost
  languor: 0.52,          // ...and how much of its swim

  /* --- the four tiers -------------------------------------------------- */
  hazeFrom: 240,          // haze starts fading in beyond this
  pointFar: 900,          // points die past here
  pointNear: 26,          // ...and hand off to meshes inside here
  meshFar: 150,           // meshes only exist within this
  meshFarBig: 18,         // ...plus this much per world unit of size, so a
                          //    whale is geometry long before you reach it
  bigFrom: 3.0,           // world units: at this size a creature gets the long
                          //    draw distance and a reserved slice of the budget
  meshBudget: 1400,       // instanced fish the budget is cut for per frame
  meshSlack: 24,          // world units the camera may move before the near
                          //    set is gathered again; it is fetched this wide

  /* --- water ------------------------------------------------------------ */
  fogNear: 0.0016,
  fogDeep: 0.0052,
  fogBig: 0.055,         // how much less murk a creature eats per unit of size
  darkAt: 1.05,           // fraction of the column at which the light is gone
  snow: 2600,

  /* --- october ------------------------------------------------------------
     Year-round these are all off; SEASONAL below is the only thing that
     turns them on. */
  glow: 0,                // how hard the deep's eyes and lamps burn (ARCH glow)
  lurkEvery: 0,           // mean seconds between the things in the fog; 0 is never
  lurkNear: 380,          // ...which never come closer than this
  lurkFar: 560,           // ...and surface no further out than this
  lurkShade: 0.45,        // ...and how much of the light one of them takes

  /* --- feel -------------------------------------------------------------- */
  swimSpeed: embedded ? 10 : 52,
  boost: embedded ? 2.6 : 3.4,
  /* Sprint starts at boost and keeps building while it is held: this many
     times boost after surgeTime seconds, half of that at the halfway mark. */
  surge: 5,
  surgeTime: 10,
  /* In the water the diver is drawn at this multiple of his dock size. At 1x
     he is two units long -- smaller than a 1 MB fish -- and reads as a toy
     among the files. Scaled, he outsizes the everyday small files and is still
     dwarfed by anything past a few tens of MB, which is the honest ratio. */
  diverScale: 2.2,
  wheelSpeed: 0.85,       // world units of dive per notch of wheel
  settle: 0.14,           // seconds of stillness after which the dial detents
  damp: 5.0,              // how fast the body catches up to the intent
  lookDamp: 26,           // ...and how fast the head does. Nearly instant.
  mouseLook: 0.0025,      // radians of turn per pixel of mouse while the cursor is held
  flingDecay: 3.2,        // how fast a flicked view coasts to a stop, per second
  glideTime: 0.85,        // seconds to be carried to what you are looking at
  standoff: 3.4,          // ...and where it puts you down, in body lengths
  chaseBack: 5.5,         // swim camera: how far behind the diver it rides
  chaseRise: 1.5,         // ...and how far above him, both along your gaze
  chaseDamp: 8.0,         // ...how quickly it catches the body up as he travels
};

/* October. The deep is the same deep -- every creature is still exactly its
   file, and no file changes species -- but the light gives out sooner, what
   lives where it has gone carries its own, and now and then something that is
   not a file passes at the edge of the murk. One override, applied here and
   nowhere else; the eve takes all of it further. */
const SEASONAL = {
  halloween: { darkAt: 0.72, fogDeep: 0.0062, glow: 1, lurkEvery: 150 },
  eve:       { darkAt: 0.56, fogDeep: 0.0074, glow: 1.35, lurkEvery: 55, lurkShade: 0.6 },
};
if (halloween) Object.assign(TUNE, SEASONAL.halloween, eve && SEASONAL.eve);

const MAX_FILES = 250000;      // past this the layout stops being comprehensible
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const DAY = 86400000;

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function fnv1a(s, seed) {
  let h = (seed >>> 0) || 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i) & 255; h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

/* ============================================================ families
   Colour is the one channel readable across the whole ocean at any distance.
   It used to carry file type, which meant a folder of code was one green from
   end to end. It carries descent now (lineage.mjs): which branch of the folder
   you opened a file belongs to, with type as the last and finest split. These
   six are what that falls through to when a folder has no folders in it, what
   the net's tally is keyed by, and the whole palette under `?hue=kind`.
   Muted, because a reef of pure #00FF00 is unreadable at density. */
const FAMILIES = [
  { key: "image", label: "images", hue: 26, sat: 62, lig: 54 },
  { key: "video", label: "video", hue: 254, sat: 52, lig: 60 },
  { key: "audio", label: "audio", hue: 326, sat: 52, lig: 60 },
  { key: "code", label: "code", hue: 136, sat: 46, lig: 52 },
  { key: "doc", label: "documents", hue: 44, sat: 62, lig: 56 },
  { key: "archive", label: "archives", hue: 194, sat: 52, lig: 54 },
  { key: "other", label: "everything else", hue: 210, sat: 8, lig: 52 },
];
const famColor = {}, hazeColor = {};
for (const F of FAMILIES) {
  famColor[F.key] = new Color().setHSL(F.hue / 360, F.sat / 100, F.lig / 100);
  /* additive blending eats saturation, so the haze gets a punchier copy */
  hazeColor[F.key] = new Color().setHSL(F.hue / 360, Math.min(1, F.sat / 100 * 1.5), F.lig / 100 * 0.86);
}
const FAM_LABEL = Object.fromEntries(FAMILIES.map(F => [F.key, F.label]));
/* `?hue=kind` is the old reading, kept as a switch so the two can be judged
   against each other on the same folder */
const HUE_BY_KIND = /[?&]hue=kind\b/.test(location.search);
const legendRow = (label, color) => `<div><span>${label}</span><i style="background:${color.getStyle()}"></i></div>`;
/* the legend names whatever the wheel was shared out among: the branches of
   the folder you opened, largest first, then its loose files by kind */
function drawLegend(top) {
  let rows;
  if (HUE_BY_KIND) rows = FAMILIES.map(F => [F.label, famColor[F.key], 0]);
  else rows = top.map(t => {
    const c = shadeHSL(t.hue, t.light);
    return [t.kind ? FAM_LABEL[t.kind] : esc(t.name), new Color().setHSL(c.h, c.s, c.l), t.count];
  }).sort((a, b) => b[2] - a[2]);
  const shown = rows.slice(0, 9);
  $("#legend").classList.toggle("paths", !HUE_BY_KIND);   // a folder keeps its own case
  $("#legend").innerHTML = shown.map(r => legendRow(r[0], r[1])).join("") +
    (rows.length > shown.length ? `<div>and ${rows.length - shown.length} more</div>` : "");
}

/* ============================================================ records */
function makeRecord(name, path, size, mtime, dir) {
  const kin = kinOf(name);
  return {
    name, path, size,
    ageDays: Math.max(0, (Date.now() - mtime) / DAY),
    /* where the file sits in the tree of files (taxonomy.mjs). The reef has
       no colour of its own for type, so a font swims with everything else */
    kin,
    fam: kin.kingdom === "font" ? "other" : kin.kingdom,
    /* the fish is a pure function of where the file is, what it is called and
       how big it is -- touching a file does not change its fish */
    hash: fnv1a(path + "/" + name + "|" + size),
    dir,                       // parent handle, or null when we cannot delete
    netted: false, dead: false,
  };
}

/* ============================================================ demo drive
   Shaped like a real one: a few enormous folders, a long tail of small ones,
   and realistic arrival patterns. node_modules lands in one instant, a photo
   library arrives in hundreds of bursts, source code trickles. Those patterns
   are what make the vertical axis legible. */
const SPEC = [
  { path: "Pictures/Photos Library/Masters", n: 13200, fam: "image", size: [900e3, 9e6], age: [2, 4300], mode: "burst", bursts: 210 },
  { path: "Pictures/Screenshots", n: 1900, fam: "image", size: [180e3, 2.4e6], age: [0, 1400], mode: "trickle" },
  { path: "Pictures/Lightroom/Previews", n: 4100, fam: "image", size: [40e3, 400e3], age: [400, 1500], mode: "burst", bursts: 24 },
  { path: "Movies/Camera", n: 260, fam: "video", size: [180e6, 8e9], age: [10, 3200], mode: "burst", bursts: 60 },
  { path: "Movies/Renders", n: 42, fam: "video", size: [900e6, 2.2e10], age: [5, 600], mode: "trickle" },
  /* the whales: a shoal of masters near the surface, and a pod of ancient disc
     images in the abyss, so both ends of the water column have leviathans */
  { path: "Movies/Masters", n: 34, fam: "video", size: [4e9, 6e10], age: [40, 900], mode: "trickle" },
  { path: "Music/Library", n: 3400, fam: "audio", size: [4e6, 42e6], age: [900, 4380], mode: "burst", bursts: 90 },
  { path: "Music/Voice Memos", n: 210, fam: "audio", size: [400e3, 9e6], age: [1, 2200], mode: "trickle" },
  { path: "Code/filetofish/src", n: 46, fam: "code", size: [900, 92e3], age: [0, 40], mode: "trickle" },
  { path: "Code/filetofish/node_modules", n: 9400, fam: "code", size: [300, 220e3], age: [12, 13], mode: "instant" },
  { path: "Code/atlas/src", n: 780, fam: "code", size: [500, 140e3], age: [30, 1100], mode: "trickle" },
  { path: "Code/atlas/node_modules", n: 11800, fam: "code", size: [300, 260e3], age: [96, 97], mode: "instant" },
  { path: "Code/atlas/dist", n: 320, fam: "code", size: [2e3, 4e6], age: [30, 900], mode: "burst", bursts: 40 },
  { path: "Code/old-blog", n: 410, fam: "code", size: [700, 180e3], age: [1900, 3600], mode: "trickle" },
  { path: "Documents/Invoices", n: 380, fam: "doc", size: [60e3, 900e3], age: [20, 3900], mode: "trickle" },
  { path: "Documents/Contracts", n: 88, fam: "doc", size: [120e3, 3e6], age: [40, 3400], mode: "trickle" },
  { path: "Documents/Notes", n: 1240, fam: "doc", size: [400, 90e3], age: [0, 2600], mode: "trickle" },
  { path: "Downloads", n: 1450, fam: "doc", size: [50e3, 1.4e9], age: [0, 1800], mode: "trickle", mixed: true },
  { path: "Desktop", n: 96, fam: "image", size: [90e3, 4e6], age: [0, 90], mode: "trickle", mixed: true },
  { path: "Archives/backups", n: 62, fam: "archive", size: [1e9, 4.2e10], age: [200, 4300], mode: "trickle" },
  { path: "Archives/2014-laptop", n: 3100, fam: "archive", size: [1e3, 40e6], age: [3900, 4380], mode: "instant" },
  { path: "Archives/2011-imac", n: 26, fam: "archive", size: [8e9, 9e10], age: [3700, 4380], mode: "burst", bursts: 9 },
  /* deep water needs a population, not just a few strays: these are the files
     that come back as anglerfish, gulpers and oarfish */
  { path: "Documents/Old Papers", n: 720, fam: "doc", size: [40e3, 6e6], age: [3000, 4380], mode: "trickle" },
  /* zero bytes: .gitkeep, touch, a failed download. Ghost Minnows. */
  { path: "Code/atlas/.cache", n: 240, fam: "code", size: [0, 0], age: [0, 900], mode: "trickle" },
];
/* where the demo drive's projects begin. A real folder says so itself, with a
   .git or a manifest; these files have neither */
const DEMO_REPOS = ["Code/filetofish", "Code/atlas", "Code/old-blog", "Movies", "Music/Library", "Archives"];
const DEMO_EXT = {
  image: ["heic", "jpg", "png", "webp"], video: ["mov", "mp4", "mkv"],
  audio: ["m4a", "wav", "flac"], code: ["ts", "js", "json", "map"],
  doc: ["pdf", "docx", "txt"], archive: ["zip", "dmg", "tar"],
};
const NAMEBITS = {
  image: ["IMG", "DSC", "PXL", "screenshot", "export", "scan"],
  video: ["MVI", "clip", "render", "timelapse", "take"],
  audio: ["track", "memo", "stem", "mix", "demo"],
  code: ["index", "main", "utils", "parser", "client", "server", "types", "helper", "config"],
  doc: ["invoice", "contract", "notes", "draft", "report", "receipt", "resume"],
  archive: ["backup", "snapshot", "archive", "bundle", "dump"],
};

function buildDemo() {
  const files = [];
  const rnd = mulberry32(0x0cea9);
  const now = Date.now();
  for (const s of SPEC) {
    const burstDays = [];
    if (s.mode === "burst") for (let i = 0; i < s.bursts; i++) burstDays.push(lerp(s.age[0], s.age[1], rnd()));
    const instantDay = s.mode === "instant" ? lerp(s.age[0], s.age[1], rnd()) : 0;
    for (let i = 0; i < s.n; i++) {
      const fam = s.mixed && rnd() < 0.55 ? FAMILIES[(rnd() * 6) | 0].key : s.fam;
      const exts = DEMO_EXT[fam] || DEMO_EXT.doc;
      const ext = exts[(rnd() * exts.length) | 0];
      const lo = Math.log(Math.max(1, s.size[0])), hi = Math.log(Math.max(1, s.size[1]));
      const size = s.size[1] === 0 ? 0
        : Math.round(Math.exp(lerp(lo, hi, Math.pow(rnd(), 1.9))));
      let ageDays;
      if (s.mode === "instant") ageDays = instantDay + rnd() * 0.02;
      else if (s.mode === "burst") ageDays = burstDays[(rnd() * burstDays.length) | 0] + (rnd() - 0.5) * 1.5;
      else ageDays = lerp(s.age[0], s.age[1], Math.pow(rnd(), 1.35));
      const bits = NAMEBITS[fam];
      const stem = bits[(rnd() * bits.length) | 0];
      const name = /^[A-Z]{3}$/.test(stem)
        ? `${stem}_${(1000 + (rnd() * 8999) | 0)}.${ext}`
        : `${stem}-${(rnd() * 999) | 0}.${ext}`;
      files.push(makeRecord(name, s.path, size, now - ageDays * DAY, null));
    }
  }
  return files;
}

/* ============================================================ ingestion
   Two ways in. The directory picker is Chromium-only but hands back live
   handles, which is the only way the browser can ever delete anything. The
   <input webkitdirectory> fallback works everywhere and is much faster,
   because the browser does the walk natively -- but it is read-only. Both go
   through the one walker in scan.mjs. */
const canPick = typeof window.showDirectoryPicker === "function";

async function scanHandle(root, onProgress) {
  const repos = [];
  const found = await scanFolder(root, { max: MAX_FILES, onProgress, onRepo: path => repos.push(path) });
  const files = found.map(({ name, path, dir, file }) => makeRecord(name, path, file.size, file.lastModified, dir));
  return { files, repos };
}

async function scanFileList(list, onProgress) {
  const root = folderFromList(list), repos = [];
  const under = path => path ? root.name + "/" + path : root.name;
  const found = await scanFolder(root, { max: MAX_FILES, onProgress, onRepo: path => repos.push(under(path)) });
  const files = found.map(({ name, path, file }) => {
    const rec = makeRecord(name, under(path), file.size, file.lastModified, null);
    rec.file = file;             // no handle here, but the file itself can still be read
    return rec;
  });
  return { files, repos };
}

/* ============================================================ places
   1. PATH COMPRESSION -- a folder with one child folder and no files of its
      own is a hallway, not a room. Collapse the chain.
   2. MASS THRESHOLD -- a folder under 2% of its parent is furniture, not a
      place. Its files just live in the parent.
   Without these you get one node per directory and the ocean is confetti.
   3. A PROJECT IS ALWAYS A PLACE -- however small. Somebody lives there, and
      they have to have a there. */
const MIN_SHARE = 0.02;
const MIN_FILES = 24;

function buildTree(files) {
  const root = { name: "", seg: "", children: new Map(), files: [], count: 0 };
  for (const f of files) {
    let node = root;
    if (f.path) for (const seg of f.path.split("/")) {
      if (!node.children.has(seg))
        node.children.set(seg, { name: seg, seg, children: new Map(), files: [], count: 0 });
      node = node.children.get(seg);
    }
    node.files.push(f);
  }
  const count = n => {
    n.count = n.files.length;
    for (const c of n.children.values()) n.count += count(c);
    return n.count;
  };
  count(root);
  return root;
}

/* flag the folders that are projects, and every folder on the way to one */
function markProjects(root, projects) {
  for (const p of projects) {
    let node = root;
    root.leads = true;
    if (p.path) for (const seg of p.path.split("/")) { node = node.children.get(seg); node.leads = true; }
    node.project = true;
  }
}

function toPlaces(node) {
  let cur = node, label = node.name;
  while (!cur.project && cur.files.length === 0 && cur.children.size === 1) {
    const only = cur.children.values().next().value;
    label = label ? label + "/" + only.seg : only.seg;
    cur = only;
  }
  const place = { name: label, files: cur.files.slice(), kids: [], count: cur.count };
  for (const c of cur.children.values()) {
    if (!c.leads && (c.count < MIN_FILES || c.count / cur.count < MIN_SHARE)) {
      const drain = n => { place.files.push(...n.files); for (const g of n.children.values()) drain(g); };
      drain(c);
    } else place.kids.push(toPlaces(c));
  }
  return place;
}

/* Circle packing, not a treemap: nested circles read as reefs and lagoons,
   rectangles read as architecture. Greedy front-chain. */
function packRadius(place) {
  for (const k of place.kids) packRadius(k);
  /* area by visual mass rather than by headcount: sixty disc images are sixty
     leviathans and need a bay, not the puddle sixty dotfiles would get. A
     normal file counts as exactly one, so ordinary folders pack as before. */
  let mass = 0;
  for (const f of place.files) mass += footprint(f.size);
  const own = Math.sqrt(mass) * 1.9;
  if (!place.kids.length) { place.r = Math.max(6, own); return place.r; }
  const laid = layoutKids(place.kids);
  place.r = Math.max(laid + 4, own * 0.6 + laid * 0.35);
  return place.r;
}
function layoutKids(kids) {
  const cs = kids.slice().sort((a, b) => b.r - a.r);
  const placed = [];
  const hits = (x, z, r) => placed.some(p => Math.hypot(p.x - x, p.z - z) < p.r + r - 0.001);
  for (const c of cs) {
    if (!placed.length) { c.x = 0; c.z = 0; placed.push(c); continue; }
    if (placed.length === 1) { c.x = placed[0].r + c.r; c.z = 0; placed.push(c); continue; }
    let best = null;
    for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) {
      const a = placed[i], b = placed[j];
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      const r1 = a.r + c.r, r2 = b.r + c.r;
      if (d > r1 + r2 || d < Math.abs(r1 - r2) || d === 0) continue;
      const t = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
      const h2 = r1 * r1 - t * t; if (h2 < 0) continue;
      const h = Math.sqrt(h2);
      const mx = a.x + t * (b.x - a.x) / d, mz = a.z + t * (b.z - a.z) / d;
      const ox = h * (b.z - a.z) / d, oz = -h * (b.x - a.x) / d;
      for (const [x, z] of [[mx + ox, mz + oz], [mx - ox, mz - oz]]) {
        if (hits(x, z, c.r)) continue;
        const score = Math.hypot(x, z);
        if (!best || score < best.s) best = { x, z, s: score };
      }
    }
    if (!best) {
      let ring = placed[0].r + c.r;
      outer: for (let g = 0; g < 400; g++, ring *= 1.06) {
        for (let a = 0; a < 36; a++) {
          const th = a / 36 * TAU + g * 0.21;
          const x = Math.cos(th) * ring, z = Math.sin(th) * ring;
          if (!hits(x, z, c.r)) { best = { x, z, s: ring }; break outer; }
        }
      }
    }
    c.x = best ? best.x : 0; c.z = best ? best.z : 0;
    placed.push(c);
  }
  let far = 0;
  for (const c of placed) far = Math.max(far, Math.hypot(c.x, c.z) + c.r);
  return far;
}
function placeWorld(place, cx, cz, out) {
  place.cx = cx; place.cz = cz;
  out.push(place);
  for (const k of place.kids) placeWorld(k, cx + (k.x || 0), cz + (k.z || 0), out);
}

/* ============================================================ layout */
/* DEPTH IS SIZE. The one decision the whole view hangs off.

   An ocean already sorts its animals by mass: krill in the light, whales
   sounding, and the genuinely enormous and strange down where the pressure
   is. Putting bytes on the vertical makes the metaphor stop being a mapping
   and start being the same fact said twice -- the taxonomy already grades fry
   to leviathan, so form and depth finally agree instead of arguing.

   It pays for itself four more times. Every horizontal layer holds animals of
   one size, so they are all the same handful of pixels across and aiming at
   one of them is the same gesture everywhere; a whale can no longer be parked
   in a cloud of dotfiles. The dive gets the destination it never had -- "where
   did the disk go" is the question people actually open a disk viewer to ask,
   and here you answer it by sinking. Nothing has to float above the surface
   any more, because the things that need room are the deep ones. And the
   column is a ruler in real units, so 1 GB is at the same depth on every drive
   you ever open.

   In log2(bytes), because that is the only honest scale for a quantity that
   runs from a 0-byte .gitkeep to a 90 GB disc image: one step down the water
   is one doubling. Fitted to the drive's own p01..p99 so any folder fills the
   frame -- percentiles, or one stray archive flattens everything else into the
   surface. */
let LB_LO = 0, LB_HI = 38;
/* the ocean is scaled uniformly to the size of the drive, so a small folder is
   a small sea rather than a few specks lost in a big one. Physical size means
   nothing; only the ratios do. */
let DEPTH = TUNE.depth;
const sizeToY = lb =>
  -DEPTH * Math.pow(clamp((lb - LB_LO) / (LB_HI - LB_LO), 0, 1), TUNE.sizeCurve);
const yToSize = y =>
  LB_LO + (LB_HI - LB_LO) * Math.pow(clamp(-y / DEPTH, 0, 1), 1 / TUNE.sizeCurve);

/* The water's named zones are byte marks, so like 1 GB they sit at the same
   size on every drive -- only their depth moves with the fit. A zone this
   drive has no files for is left out rather than squashed to a hairline at
   the surface or the floor: a Hadal you can reach but that holds nothing
   bigger than 9 MB would be the gauge lying. `top` is metres below the
   surface where the zone begins; the first one always begins at 0. */
const ZONES = [
  { name: "Sunlight", range: "under 1 KB", lb: -Infinity },
  { name: "Twilight", range: "1 KB – 32 KB", lb: 10 },
  { name: "Midnight", range: "32 KB – 1 MB", lb: 15 },
  { name: "Abyss", range: "1 MB – 64 MB", lb: 20 },
  { name: "Hadal", range: "over 64 MB", lb: 26 },
];
let zones = [];
function fitZones() {
  zones = ZONES.filter((z, i) => z.lb < LB_HI && !(i + 1 < ZONES.length && ZONES[i + 1].lb <= LB_LO))
    .map(z => ({ name: z.name, range: z.range, top: z.lb <= LB_LO ? 0 : -sizeToY(z.lb) }));
}

/* AGE moved off the vertical, but it did not stop mattering -- it just stopped
   being a place and became a condition. A file you touched this morning keeps
   its family colour and swims like it means it; one you have not opened in
   four years is bleached and slow. That reads at a glance with no scale to
   consult, and a folder you have abandoned turns grey as a whole, which is the
   bit of the old age axis actually worth keeping. Fitted p01..p99, same as
   the water column, so it means the same thing on any drive. */
let AGE_LO = 0, AGE_HI = 3650;
const ageFade = d => clamp((d - AGE_LO) / (AGE_HI - AGE_LO), 0, 1);
/* SIZE IS SIZE, and at the top end that has to mean something. One smooth
   curve makes a 20 GB video a slightly bigger perch, so the ladder is
   piecewise instead: log2(bytes) -> world units, with the classes landing on
   the breaks. A mote is 0.20 across and a 32 GB disc image is 21 -- a hundred
   times the animal, not twice it. */
const SIZE_LADDER = [
  [0, 0.20],    // an empty file
  [10, 0.34],   // 1 KB
  [14, 0.55],   // 16 KB
  [17, 0.90],   // 128 KB
  [20, 1.45],   // 1 MB
  [23, 2.30],   // 8 MB
  [25, 3.20],   // 32 MB
  [28, 6.00],   // 256 MB
  [30, 9.00],   // 1 GB
  [31, 11.0],   // 2 GB
  [33, 16.0],   // 8 GB
  [35, 21.0],   // 32 GB
  [38, 30.0],   // 256 GB
];
/* the pool each class draws from: fry | fish | big fish | leviathan. The
   breaks themselves (32 KB, 32 MB, 2 GB) are taxonomy.mjs's `classOf` */
const CLASS_KEY = ["fry", "mid", "big", "lev"];

function sizeToScale(b) {
  const lb = clamp(Math.log2(b + 1), 0, 38);
  let i = 0;
  while (i < SIZE_LADDER.length - 2 && lb >= SIZE_LADDER[i + 1][0]) i++;
  const a = SIZE_LADDER[i], c = SIZE_LADDER[i + 1];
  return lerp(a[1], c[1], (lb - a[0]) / (c[0] - a[0])) * TUNE.sizeGain;
}
/* how much water one file's animal needs, in units of "one ordinary fish".
   This is what both the folder circles and the whole ocean are sized by, so a
   drive of 4K masters is a bigger sea than a drive of dotfiles even at the
   same file count -- which is the honest reading of "the size of the drive". */
function footprint(b) {
  const s = sizeToScale(b) / 1.35;
  return Math.max(1, s * s);
}

const hsl = { h: 0, s: 0, l: 0 };
function layout(places) {
  for (const p of places) {
    /* schooling comes from similarity, not from the folder: same family, same
       order of magnitude. That is why thumbnail caches shoal and Downloads
       scatters -- which is what they actually are. */
    const schools = new Map();
    for (const f of p.files) {
      const key = f.fam + "|" + (Math.log2(f.size + 1) | 0);
      let s = schools.get(key);
      if (!s) {
        const r = mulberry32(fnv1a(p.name + key));
        const th = r() * TAU, rad = Math.sqrt(r()) * p.r * 0.60;
        s = { x: Math.cos(th) * rad, z: Math.sin(th) * rad, n: 0, phase: r() * TAU, big: 0, speed: 0 };
        schools.set(key, s);
      }
      f.school = s; s.n++;
      s.big = Math.max(s.big, sizeToScale(f.size));
    }
    for (const f of p.files) {
      const r = mulberry32(f.hash);
      const s = f.school;
      f.scale = sizeToScale(f.size);
      f.lb = clamp(Math.log2(f.size + 1), 0, 38);
      f.cls = classOf(f.lb);
      /* keep school + scatter inside the folder's circle, or places bleed into
         each other and the packing stops meaning anything -- but a pod of
         leviathans needs the room its bodies actually take up */
      const base = lerp(p.r * 0.38, p.r * TUNE.schoolTight * 0.4, clamp(s.n / 220, 0, 1));
      const spread = Math.min(p.r * 0.88, Math.max(base, Math.sqrt(s.n) * s.big * 1.5));
      const th = r() * TAU, rad = Math.sqrt(r()) * spread;
      f.x = p.cx + s.x + Math.cos(th) * rad;
      f.z = p.cz + s.z + Math.sin(th) * rad;
      /* the band gets thickness so a shoal is a shoal and not a sheet, but
         much less than one doubling of size, or the ordering stops reading.
         Nothing floats above the surface. */
      f.y = Math.min(-0.6 - f.scale * 0.75,
                     sizeToY(f.lb) + (r() - 0.5) * TUNE.bandJitter * 2);
      /* the creature is a reading of the file, and now that depth is size the
         two rules that used to fight each other are one rule: what lives down
         where the light stops is what is big enough to be down there. */
      const depthT = clamp(-f.y / DEPTH, 0, 1);
      const deep = depthT > lerp(TUNE.deepFrom, TUNE.deepTo, r());
      f.arch = archOf(f, deep);
      /* behaviour follows size: a whale that darts like a minnow is wrong. Big
         things beat slowly, turn on a much wider arc, and barely bob -- and an
         old file, whatever its size, has less of a hurry about it. */
      const sT = clamp((f.lb - 14) / 19, 0, 1);
      f.fade = ageFade(f.ageDays);
      const slow = 1 - TUNE.languor * f.fade;
      f.phase = s.phase + r() * 1.4;
      f.speed = (0.35 + r() * 0.5) * lerp(1.45, 0.16, sT) * slow;
      s.speed += f.speed;
      f.orbit = lerp(0.80, 2.10, sT);
      f.bob = lerp(0.16, 0.022, sT) * lerp(1, 0.62, f.fade);
      f.roll = lerp(0.11, 0.016, sT) * slow;
      /* the individuality that used to live in per-file geometry now lives in
         a non-uniform scale and a colour nudge -- 200 tris x 50,000 files is
         not a thing you can build */
      f.sx = 0.84 + r() * 0.42;
      f.sy = 0.78 + r() * 0.52;
      f.sz = 0.82 + r() * 0.40;
      /* the individual wanders inside its own arc of the wheel and never out
         of it, so no other branch is ever this colour */
      const sh = f.shade;
      const c = (sh ? sh.color : famColor[f.fam]).clone();
      c.offsetHSL((r() - 0.5) * (sh ? Math.min(0.055, sh.arc / 360) : 0.055),
        (r() - 0.5) * 0.20, (r() - 0.5) * 0.16);
      /* age is bleach. Hue is left alone -- descent has to stay readable across
         the whole ocean -- so what goes is a proportion of the chroma and a
         little of the light, and an untouched folder greys out as one thing.
         Proportional, not a flat subtraction: taking 0.6 off a saturation of
         0.62 does not wash a colour out, it deletes it, and a reef of grey is
         a worse read than a reef of one green. */
      c.getHSL(hsl);
      c.setHSL(hsl.h, hsl.s * (1 - TUNE.bleach * f.fade), hsl.l * (1 - 0.16 * f.fade));
      f.cr = c.r; f.cg = c.g; f.cb = c.b;
      /* plain / bands / spots / stripe, as a per-instance pair rather than a
         uniform -- one draw call covers a thousand fish. 4 is the ghost. */
      f.pat = (r() * 4) | 0;
      f.patF = 7 + r() * 11;
      if (f.size === 0) {
        /* a zero-byte file is the Ghost Minnow, as in the main app: nothing
           there, so barely anything to see */
        f.cr = 0.86; f.cg = 0.95; f.cb = 0.97;
        f.pat = 4;
      }
      f.place = p;
    }
    for (const s of schools.values()) s.speed /= s.n;
  }
}

/* ============================================================ the taxonomy
   The creature is a reading of the file, not of its hash.

   SIZE CLASS decides the silhouette -- fry, fish, big fish, leviathan.
   DEPTH, which is also size, decides whether it is a lit-water form or a
   deep-sea one. Those two used to be different variables pulling in different
   directions, which is how you got a 2 KB dotfile as an anglerfish; now they
   are the same variable and the abyss is exactly as strange as it is heavy.
   FAMILY nudges the body plan inside whichever pool a file lands in (video as
   long torpedoes, images as flat discs and rays, archives as armoured blocks)
   while colour keeps carrying family as the primary channel.
   The COHORT -- family and weight to a doubling -- makes the roll, so files
   of one kind and one size are one species. The hash is the individual.

   Every archetype is one geometry instanced up to meshBudget times, so the
   whole table costs fifteen draw calls -- per-file geometry is the one thing
   this view cannot afford. */
const ARCH = [
  { key: "fry", pools: { fry: 4 }, seg: 7, ring: 5,
    pF: .60, pB: .92, dep: .36, gir: .17, stretch: .92, tail: "fork", dor: .16,
    eyeK: 1.55, nouns: ["Fry", "Minnow", "Sprat", "Smelt"] },

  { key: "perch", pools: { mid: 3, fry: 1 }, fam: "doc",
    pF: .62, pB: .88, dep: .44, gir: .21, stretch: 1.04, tail: "fan", dor: .22,
    nouns: ["Perch", "Bream", "Roach", "Rudd"] },

  { key: "torpedo", pools: { mid: 2 }, fam: "video",
    pF: .66, pB: 1.15, dep: .29, gir: .19, stretch: 1.22, tail: "fork", dor: .13,
    bill: 1, nouns: ["Tuna", "Marlin", "Bonito", "Wahoo"] },

  { key: "flat", pools: { mid: 3, fry: 1 }, fam: "image",
    pF: .75, pB: .78, dep: .74, gir: .11, stretch: .88, tail: "fan", dor: .28,
    nouns: ["Turbot", "Discus", "Moonfish", "Pomfret"] },

  { key: "eel", pools: { mid: 2, deep: 1 }, fam: "code", seg: 12, ring: 5,
    pF: .42, pB: .46, dep: .15, gir: .12, stretch: 1.65, tail: "round", dor: .07,
    dorA: .18, dorB: .90, barbel: 1, nouns: ["Eel", "Conger", "Gunnel", "Lamprey"] },

  { key: "puffer", pools: { mid: 2 }, fam: "archive",
    pF: 1.0, pB: 1.0, dep: .62, gir: .50, stretch: .78, tail: "fan", dor: .09,
    spikes: 1, nouns: ["Puffer", "Blowfish", "Lumpsucker", "Boxfish"] },

  { key: "shark", pools: { big: 3 }, fam: "video",
    pF: .67, pB: 1.22, dep: .31, gir: .21, stretch: 1.30, tail: "fork", dor: .39,
    dor2: 1, nouns: ["Shark", "Tope", "Hound", "Thresher"] },

  { key: "ray", pools: { big: 2 }, fam: "image", seg: 8, ring: 6,
    pF: .80, pB: .80, dep: .11, gir: .58, stretch: .86, tail: "whip", dor: .03,
    pect: 3.0, pectLen: -1.7, pectRot: 1.42, pectT: .30, eyeY: .12, eyeK: .8,
    nouns: ["Ray", "Manta", "Skate", "Devilfish"] },

  { key: "grouper", pools: { big: 3 }, fam: "archive",
    pF: .52, pB: .86, dep: .54, gir: .36, stretch: .98, tail: "fan", dor: .26,
    nouns: ["Grouper", "Halibut", "Wrasse", "Cod"] },

  /* the leviathans. Horizontal flukes instead of a caudal fin is the one cue
     that says "not a fish" from half an ocean away, so both get them. */
  /* the rorqual has to be in the deep pool as well as the lit one. It was in
     `lev` alone, which was fine when depth meant age -- but depth means size
     now, so a leviathan is almost always below the light by definition, and
     leaving him out of `levdeep` retired the best model in the set to one
     animal on a fifty-thousand-file drive. */
  { key: "whale", pools: { lev: 3, levdeep: 2 }, seg: 12, ring: 8,
    pF: .34, pB: .76, dep: .30, gir: .27, stretch: 1.55, tail: "fluke",
    dor: .07, dorA: .58, dorB: .74, nose: .44, noseP: 1.7,
    eyeK: .40, eyeT: .12, eyeY: .05, pect: .55, pectLen: -2.0, pectRot: .85, pectT: .30,
    glow: { eyes: .8 }, nouns: ["Whale", "Rorqual", "Finback", "Leviathan"] },

  { key: "cachalot", pools: { lev: 2, levdeep: 3 }, seg: 12, ring: 8,
    pF: .20, pB: .70, dep: .30, gir: .28, stretch: 1.50, tail: "fluke",
    dor: .05, dorA: .62, dorB: .80, nose: .58, noseP: 3.4,
    eyeK: .38, eyeT: .30, eyeY: -.10, pect: .5, pectLen: -1.4, pectRot: .80, pectT: .38,
    glow: { eyes: .8 }, nouns: ["Cachalot", "Bowhead", "Behemoth", "Sea Bull"] },

  /* the deep. These only exist below the light, which -- now that depth is
     size -- is to say only for the heavy files on the drive.
     `glow` is what each one burns in October, once the water round it has
     gone dark: `eyes` lights the eye, `lamp` the lure -- and an animal with
     no lure of its own gets its lamp at the tip of its tail, the way a real
     gulper does. Year-round TUNE.glow is 0 and none of it is drawn. */
  { key: "angler", pools: { deep: 3 }, fam: "code",
    pF: .34, pB: 1.20, dep: .52, gir: .32, stretch: .92, tail: "round", dor: .12,
    lure: 1, eyeK: 1.25, glow: { eyes: .7, lamp: 1.2 },
    nouns: ["Angler", "Monkfish", "Sea Devil", "Toadfish"] },

  { key: "gulper", pools: { deep: 2 }, fam: "archive", seg: 11, ring: 5,
    pF: .24, pB: 1.95, dep: .44, gir: .28, stretch: 1.70, tail: "whip",
    dor: .05, dorA: .20, dorB: .80, jaw: 1, eyeK: .85, eyeT: .10, glow: { eyes: 1, lamp: 1 },
    nouns: ["Gulper", "Pelican Eel", "Swallower", "Blackmouth"] },

  { key: "oarfish", pools: { deep: 2, levdeep: 1 }, fam: "doc", seg: 14, ring: 5,
    pF: .50, pB: .55, dep: .34, gir: .055, stretch: 2.0, tail: "round",
    dor: .055, dorA: .05, dorB: .95, crest: 1, eyeK: 1.1, glow: { eyes: .9 },
    nouns: ["Oarfish", "Ribbonfish", "Regalec", "King of Herrings"] },

  /* zero bytes: nothing is there, so there is barely anything to see */
  { key: "ghost", pools: {}, seg: 7, ring: 5,
    pF: .58, pB: .95, dep: .34, gir: .16, stretch: .98, tail: "fan", dor: .14,
    eyeK: 1.30, nouns: ["Ghost Minnow"] },
];
const POOLS = {};
ARCH.forEach((a, i) => {
  for (const p in a.pools) (POOLS[p] || (POOLS[p] = [])).push(i);
});
const GHOST_I = ARCH.findIndex(a => a.key === "ghost");

/* the pool weight says how typical a form is of its class; a family match
   multiplies it by four, which biases the pick hard without ever collapsing a
   whole folder onto one animal */
const archW = (i, pool, fam) => ARCH[i].pools[pool] * (ARCH[i].fam === fam ? 4 : 1);
function pickArch(pool, fam, h) {
  const list = POOLS[pool];
  let tot = 0;
  for (const i of list) tot += archW(i, pool, fam);
  let x = h % tot;
  for (const i of list) {
    const w = archW(i, pool, fam);
    if (x < w) return i;
    x -= w;
  }
  return list[0];
}
/* the roll is the cohort's, not the file's: every file of one family and one
   weight lands on the same form, so a school is one species the way OCEAN.md
   always said it was. The hash is left with the individual. */
function archOf(f, deep) {
  if (f.size === 0) return GHOST_I;
  const h = cohortOf(f.kin, f.lb | 0);
  if (f.cls === 3) return pickArch(deep ? "levdeep" : "lev", f.fam, h);
  if (deep) return pickArch("deep", f.fam, h);
  return pickArch(CLASS_KEY[f.cls], f.fam, h);
}

function peakOf(a) {
  let m = 1e-6;
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    m = Math.max(m, Math.pow(Math.pow(t, a.pF) * Math.pow(1 - t, a.pB), 0.85));
  }
  return m;
}
/* `nose` is how much bulk the head keeps that the body curve alone would taper
   away -- the difference between a rorqual and a sperm whale is one number */
const radiusAt = (t, a, peak) =>
  Math.max(Math.pow(Math.pow(clamp(t, 0, 1), a.pF) * Math.pow(clamp(1 - t, 0, 1), a.pB), 0.85) / peak * 0.9
    + (a.nose === undefined ? 0.145 : a.nose) * Math.pow(1 - t, a.noseP || 1.15), 0.075);
const spineX = (t, a) => (-1 + t * 2) * a.stretch;

/* One geometry per archetype, instanced up to meshBudget times, so every gram
   of detail here is paid for 1400x. What earns its place is what makes a blob
   read as an animal at arm's length: an eye and a pair of pectorals. Both are
   baked in -- per-fish meshes are exactly the thing this view cannot afford.
   PART tags a vertex as body (0), eye white (1), pupil (2) or lure (3); the
   eye is flat and unlit, the way the main app's flatMat eyes are, and the lure
   is the one thing in the ocean that emits instead of reflecting. GLOW carries
   the archetype's October burn for whichever part a vertex belongs to. */
function archGeometry(a) {
  const SEG = a.seg || 9, RING = a.ring || 6, peak = peakOf(a), v = [], part = [], glow = [];
  const G = a.glow || {}, burn = [0, G.eyes || 0, G.eyes || 0, G.lamp || 0];
  const tri = (p, q, r, k) => {
    v.push(p[0], p[1], p[2], q[0], q[1], q[2], r[0], r[1], r[2]);
    part.push(k, k, k);
    glow.push(burn[k], burn[k], burn[k]);
  };
  /* eight triangles is a sphere at four pixels wide */
  const oct = (cx, cy, cz, R, k) => {
    const p = [[R, 0, 0], [-R, 0, 0], [0, R, 0], [0, -R, 0], [0, 0, R], [0, 0, -R]]
      .map(q => [cx + q[0], cy + q[1], cz + q[2]]);
    for (const [i, j, m] of [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4],
                             [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]])
      tri(p[i], p[j], p[m], k);
  };
  const P = (i, j) => {
    const t = i / SEG, th = (j % RING) / RING * TAU;
    const r = radiusAt(t, a, peak), s = Math.sin(th), c = Math.cos(th);
    return [spineX(t, a), r * a.dep * s * (s < 0 ? 1.2 : 1), r * a.gir * c];
  };
  for (let i = 0; i < SEG; i++) for (let j = 0; j < RING; j++) {
    const p = P(i, j), q = P(i, j + 1), r = P(i + 1, j), s = P(i + 1, j + 1);
    tri(p, r, q, 0); tri(q, r, s, 0);
  }
  const nose = [spineX(0, a) - 0.05 * a.stretch, 0, 0], tail = [spineX(1, a), 0, 0];
  for (let j = 0; j < RING; j++) {
    tri(nose, P(0, j), P(0, j + 1), 0);
    tri(tail, P(SEG, j + 1), P(SEG, j), 0);
  }
  const X = spineX(1, a);
  let tip = X;                                   // where the tail ends, for a lamp
  if (a.tail === "fluke") {
    /* horizontal flukes, notched at the centre. From any angle at all this is
       the cue that says "this is not a fish, it breathes air" -- so the tips
       drop a little, or side-on the whole tail goes edge-on and disappears. */
    const FL = 0.55 * a.stretch, FH = 0.82;
    tip = X + FL;
    const out = [];
    for (let i = 0; i <= 8; i++) {
      const u = -1 + (i / 8) * 2, au = Math.abs(u);
      out.push([X + FL * (1 - 0.58 * (1 - Math.pow(au, 2.4))), u * FH, -au * au * FH * 0.24]);
    }
    for (let i = 0; i < out.length - 1; i++)
      tri([X - 0.07, 0, 0], [out[i][0], out[i][2], out[i][1]],
          [out[i + 1][0], out[i + 1][2], out[i + 1][1]], 0);
  } else if (a.tail === "whip") {
    const WL = 1.15 * a.stretch, w = 0.032;
    tip = X + WL;
    tri([X, w, 0], [X, -w, 0], [X + WL, 0, 0], 0);
    tri([X, 0, w], [X, 0, -w], [X + WL, 0, 0], 0);
  } else {
    const L = 0.42, H = 0.36;
    const cfg = { fan: [0.30, 1.7], fork: [0.62, 2.3], round: [0.02, 1] }[a.tail];
    tip = X + L;
    const out = [];
    for (let i = 0; i <= 7; i++) {
      const u = -1 + (i / 7) * 2, au = Math.abs(u);
      if (a.tail === "round") out.push([X + L * 0.18 + L * Math.sqrt(Math.max(0, 1 - u * u)), u * H * 0.92]);
      else out.push([X + L * (1 - cfg[0] * (1 - Math.pow(au, cfg[1]))), u * H]);
    }
    for (let i = 0; i < out.length - 1; i++)
      tri([X - 0.06, 0, 0], [out[i][0], out[i][1], 0], [out[i + 1][0], out[i + 1][1], 0], 0);
  }
  /* dorsal ridge, over a span the archetype chooses: a shark's is a triangle
     amidships, an oarfish's runs the whole animal */
  const ridge = (t0s, t1s, hgt) => {
    for (let i = 0; i < 5; i++) {
      const s0 = i / 5, s1 = (i + 1) / 5;
      const t0 = lerp(t0s, t1s, s0), t1 = lerp(t0s, t1s, s1);
      const e0 = radiusAt(t0, a, peak) * a.dep, e1 = radiusAt(t1, a, peak) * a.dep;
      const h0 = hgt * Math.pow(Math.sin(s0 * Math.PI), 0.62);
      const h1 = hgt * Math.pow(Math.sin(s1 * Math.PI), 0.62);
      tri([spineX(t0, a), e0, 0], [spineX(t0, a), e0 + h0, 0], [spineX(t1, a), e1, 0], 0);
      tri([spineX(t0, a), e0 + h0, 0], [spineX(t1, a), e1 + h1, 0], [spineX(t1, a), e1, 0], 0);
    }
  };
  const dA = a.dorA === undefined ? 0.30 : a.dorA;
  const dB = a.dorB === undefined ? 0.66 : a.dorB;
  ridge(dA, dB, a.dor);
  if (a.dor2) ridge(dB + 0.05, Math.min(0.94, dB + 0.24), a.dor * 0.42);

  /* pectorals: the main app's fan, folded out of the flank. Two per fish, and
     they are what stops a torpedo reading as a bullet. A manta's are the whole
     animal; a whale's are long narrow flippers. */
  {
    const N = 6, pt = a.pectT || 0.34, pr = radiusAt(pt, a, peak);
    const ph = (0.13 + a.dep * 0.26) * (a.pect || 1);
    /* pectLen is signed: a short fin leans forward off the shoulder, but
       anything long enough to matter -- a flipper, a manta's wing -- has to
       sweep back or it grows out through the animal's own face */
    const pl = 0.34 * a.stretch * (a.pectLen || 1);
    const cz = Math.cos(-0.18), sz = Math.sin(-0.18);
    const outline = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      outline.push([-u * pl, -Math.sin(u * Math.PI) * ph * 1.15 - u * 0.06]);
    }
    for (const s of [1, -1]) {
      const rot = s * (a.pectRot || 0.62);
      const cx = Math.cos(rot), sx = Math.sin(rot);
      const ox = spineX(pt, a), oy = -pr * a.dep * 0.10, oz = s * pr * a.gir * 0.92;
      const T = p => {
        const x = p[0] * cz - p[1] * sz, y = p[0] * sz + p[1] * cz;
        return [ox + x, oy + y * cx, oz + y * sx];
      };
      const root = T([0.02, 0.015]);
      for (let i = 0; i < N; i++) tri(root, T(outline[i]), T(outline[i + 1]), 0);
    }
  }

  /* --- the things that make a species a species -------------------------- */
  if (a.bill) {                                  // marlin: a spear on the nose
    const x0 = spineX(0, a) - 0.05 * a.stretch, tip = x0 - 0.40 * a.stretch, w = 0.030;
    tri([x0, w, 0], [x0, -w, 0], [tip, 0, 0], 0);
    tri([x0, 0, w], [x0, 0, -w], [tip, 0, 0], 0);
  }
  if (a.barbel) {                                // whiskers under the chin
    const x0 = spineX(0.07, a);
    for (const s of [1, -1])
      tri([x0, -a.dep * 0.30, s * 0.02], [x0 + 0.04, -a.dep * 0.30, s * 0.05],
          [x0 - 0.16, -a.dep * 0.30 - 0.22, s * 0.06], 0);
  }
  if (a.spikes) {                                // puffer
    const rr = mulberry32(0x5bf03635);
    for (let i = 0; i < 11; i++) {
      const t = 0.18 + rr() * 0.58, th = rr() * TAU;
      const r = radiusAt(t, a, peak), s = Math.sin(th), c = Math.cos(th);
      const b = [spineX(t, a), r * a.dep * s, r * a.gir * c];
      const o = [spineX(t, a) - 0.03, r * a.dep * s * 1.9, r * a.gir * c * 1.9];
      tri([b[0] - 0.05, b[1], b[2]], [b[0] + 0.05, b[1], b[2]], o, 0);
    }
  }
  if (a.jaw) {
    /* the gulper is a mouth that tows a body. A pouch hung off the nose does
       the whole job in twelve triangles. */
    const x0 = spineX(0, a) - 0.05 * a.stretch, x1 = spineX(0.34, a);
    const drop = a.dep * 2.6, wide = a.gir * 3.4;
    for (let i = 0; i < 6; i++) {
      const t0 = i / 6 * TAU, t1 = (i + 1) / 6 * TAU;
      const q = th => [x1, -drop * 0.55 + Math.sin(th) * drop * 0.55, Math.cos(th) * wide];
      tri([x0, 0, 0], q(t0), q(t1), 0);
    }
  }
  if (a.crest) {                                 // oarfish: the red plume
    for (let i = 0; i < 3; i++) {
      const t = 0.05 + i * 0.055, e = radiusAt(t, a, peak) * a.dep;
      const h = 0.62 - i * 0.13;
      tri([spineX(t, a), e, 0], [spineX(t, a) - 0.05, e + h, 0], [spineX(t, a) + 0.06, e, 0], 0);
    }
  }
  if (a.lure) {
    /* the anglerfish's lamp. It is the only light source down there, and it is
       what makes descending into the dark worth doing. */
    const bx = spineX(0.22, a), by = radiusAt(0.22, a, peak) * a.dep;
    const tx = bx - 0.40 * a.stretch, ty = by + 0.48, w = 0.022;
    tri([bx - w, by, 0], [bx + w, by, 0], [tx, ty, 0], 0);
    tri([bx, by, -w], [bx, by, w], [tx, ty, 0], 0);
    oct(tx, ty + 0.07, 0, 0.135, 3);
  } else if (G.lamp && TUNE.glow) {
    /* October, and a lamp but no lure: it hangs off the end of the tail.
       Baked at load like the layout, so the rest of the year it is not there
       to be seen at all. */
    oct(tip + 0.05, 0, 0, 0.09, 3);
  }

  /* the eye. A coplanar ring plus a disc -- concentric so nothing z-fights,
     and flat-facing so it survives being four pixels wide. */
  {
    const K = 6, et = a.eyeT || 0.20, er = radiusAt(et, a, peak);
    /* an eye that burns in October is drawn wider, the way a lamp in murk is */
    const eR = clamp(Math.max(er * a.dep, er * a.gir) * 0.38 * (a.eyeK || 1), 0.014, 0.092) *
      (G.eyes && TUNE.glow ? 1.6 : 1);
    const ex = spineX(et, a), ey = er * a.dep * (a.eyeY === undefined ? 0.46 : a.eyeY);
    let ez = 0;                                  // clear the widest station the eye spans
    const dt = eR / (2 * a.stretch);
    for (let i = -2; i <= 2; i++) ez = Math.max(ez, radiusAt(et + dt * i * 0.5, a, peak) * a.gir);
    ez = ez * 1.03 + 0.004;
    const pR = eR * 0.52;
    for (const s of [1, -1]) {
      const z = s * ez;
      for (let i = 0; i < K; i++) {
        const t0 = i / K * TAU, t1 = (i + 1) / K * TAU;
        const c0 = Math.cos(t0), n0 = Math.sin(t0), c1 = Math.cos(t1), n1 = Math.sin(t1);
        tri([ex + c0 * pR, ey + n0 * pR, z], [ex + c0 * eR, ey + n0 * eR, z],
            [ex + c1 * eR, ey + n1 * eR, z], 1);
        tri([ex + c0 * pR, ey + n0 * pR, z], [ex + c1 * eR, ey + n1 * eR, z],
            [ex + c1 * pR, ey + n1 * pR, z], 1);
        tri([ex, ey, z], [ex + c0 * pR, ey + n0 * pR, z], [ex + c1 * pR, ey + n1 * pR, z], 2);
      }
    }
  }

  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(v), 3));
  g.computeVertexNormals();
  g.setAttribute("part", new BufferAttribute(new Float32Array(part), 1));
  g.setAttribute("glow", new BufferAttribute(new Float32Array(glow), 1));
  return g;
}

/* ============================================================ shaders */
/* The fish render to their own low-res target with alpha, so the post pass can
   dither them and ink their silhouette without touching the water. Alpha is
   not coverage but VISIBILITY: background is 0, a fish fragment is
   0.15 + 0.85 * vis. That keeps the "is this a fish texel" test binary for the
   ink pass while still letting a fogged fish -- and its outline with it --
   dissolve into the murk instead of hanging there as an outlined blob. */
const A_FLOOR = 0.15;
/* the tail beat, in object space. Shared with the things in the fog, which
   swim on the fishes' own body plans and so had better swim like them. */
const TAIL_BEAT = `
  float tail = smoothstep(-0.15, 1.0, p.x);
  p.z += sin(beat - p.x * 2.5) * tail * tail * 0.13;`;
const FISH_VS = `
attribute vec3 tint; attribute vec2 pat; attribute float part, lod, glow;
uniform float uTime;
varying vec3 vN, vC, vO, vW; varying vec2 vPat; varying float vFog, vPart, vBig, vLod, vGlow;
void main(){
  vC = tint; vPat = pat; vPart = part; vO = position; vLod = lod; vGlow = glow;
  vN = normalize(mat3(instanceMatrix) * normal);
  vec3 p = position;
  float size = length(instanceMatrix[0].xyz);
  float beat = uTime * (3.0 / (1.0 + size * 0.22)) + pat.y;${TAIL_BEAT}
  vec4 wp = instanceMatrix * vec4(p, 1.0);
  vW = wp.xyz;
  vec4 mv = modelViewMatrix * wp;
  /* range, not view depth: depth is shorter at the edge of the frame, so
     turning your head used to thin the murk on whatever sat at the side */
  vFog = length(wp.xyz - cameraPosition);
  /* how big this instance is, straight off its own matrix -- a leviathan has
     to stay solid long after a minnow at the same distance has gone */
  vBig = max(0.0, length(instanceMatrix[0].xyz) - 1.5);
  gl_Position = projectionMatrix * mv;
}`;
const FISH_FS = `
precision highp float;
uniform vec3 uWater; uniform float uFog, uTime, uFogBig, uGlow, uDark;
${DIVE_LIGHT}
varying vec3 vN, vC, vO, vW; varying vec2 vPat; varying float vFog, vPart, vBig, vLod, vGlow;
float b2(vec2 a){ a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float h31(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
float n31(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x), mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x), f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x), mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x), f.y), f.z);
}
void main(){
  /* the level of detail arrives as coverage. Alpha alone cannot do it: a
     half-gone minnow still writes depth and punches its own shape out of the
     whale behind it. A 4x4 screen door can, and it is the same ordered
     dither the post pass speaks, so a fish dissolves into the grain. */
  float lod = sqrt(vLod);
  if (b2(gl_FragCoord.xy * 0.5) * 0.25 + b2(gl_FragCoord.xy) + 0.03125 >= lod) discard;
  vec3 col;
  float lure = 0.0;
  if (vPart > 2.5) {
    /* the anglerfish lamp: it emits, so it neither takes the lamp nor most of
       the water. A light in the dark is the whole point of it. */
    lure = 1.0;
    col = vec3(1.00, 0.94, 0.70) * (1.00 + 0.28 * sin(uTime * 2.1 + vW.y * 0.6));
  }
  else if (vPart > 1.5) col = vec3(0.07, 0.055, 0.05);     // pupil, flat and unlit
  else if (vPart > 0.5) col = vec3(0.90, 0.88, 0.82);      // eye white, likewise
  else {
    vec3 N = normalize(vN);
    vec3 V = normalize(cameraPosition - vW);
    if (dot(N, V) < 0.0) N = -N;                           // fins are sheets; light both faces
    /* pattern on a coarse object-space grid so it blocks up with the facets.
       Which pattern is per-instance -- one draw call is a thousand fish. */
    vec3 q = floor(vO * 13.0) / 13.0;
    /* the mark keeps the family hue and only darkens: colour is file type and
       it has to survive being read across a whole reef */
    vec3 mk = vC * vec3(0.58, 0.64, 0.70);
    vec3 alb = vC;
    if (vPat.x > 0.5 && vPat.x < 1.5)      alb = mix(alb, mk, step(0.62, sin(q.x * vPat.y) * 0.5 + 0.5) * 0.9);
    else if (vPat.x > 1.5 && vPat.x < 2.5) alb = mix(alb, mk, step(0.60, n31(q * vPat.y * 0.55)));
    else if (vPat.x > 2.5 && vPat.x < 3.5) alb = mix(alb, mk, 1.0 - step(0.055, abs(q.y + 0.015)));
    float k = dot(N, normalize(vec3(0.15, 0.95, 0.28))) * 0.5 + 0.5;
    float band = floor(clamp(k, 0.0, 0.999) * 4.0) / 3.0;  // the same hard lamp as the main app
    /* a diver's light comes from where the diver is, so it gets its own bands */
    float facing = floor(clamp(abs(dot(N, normalize(uLampPos - vW))), 0.0, 0.999) * 4.0) / 3.0;
    col = alb * ((0.30 + 0.85 * band) * ambient() + (0.35 + 0.75 * facing) * diveLight(vW));
  }
  if (vPart > 0.5 && vPart < 2.5) col *= min(vec3(1.0), ambient() + diveLight(vW));
  /* October: what lives where the light has died carries its own. How much
     each part burns is the archetype's (vGlow), how hard is the season's
     (uGlow, 0 the rest of the year), and it only comes up as the water round
     the animal goes dark -- on the same curve as the water colour, so it
     follows TUNE.darkAt. Lit like the lure, it shrugs off most of the fog. */
  float dark = pow(clamp(-vW.y / uDark, 0.0, 1.0), 0.92);
  float burn = min(1.0, vGlow * uGlow * smoothstep(0.35, 0.85, dark));
  col = mix(col, vec3(1.00, 0.78, 0.38) * (1.15 + 0.2 * sin(uTime * 1.3 + vW.x * 0.07)), burn);
  lure = max(lure, burn);
  /* turbidity is also apparent size: a big silhouette survives scattering
     that swallows a minnow, which is what makes "you can see it from across
     the ocean" true rather than a claim */
  float f = clamp(1.0 - exp(-vFog * uFog / (1.0 + vBig * uFogBig)), 0.0, 1.0);
  /* the water takes half of it in colour and the rest in alpha, so the ink
     fades with the fish; the level of detail rides in the same alpha, so the
     outline goes with the body as it hands off to its point */
  col = mix(col, uWater, f * mix(0.5, 0.10, lure));
  float vis = (1.0 - f * (1.0 - lure * 0.65)) * lod;
  vis *= 1.0 - step(3.5, vPat.x) * 0.55;                   // pattern 4: the Ghost Minnow
  gl_FragColor = vec4(col, ${A_FLOOR.toFixed(2)} + ${(1 - A_FLOOR).toFixed(2)} * vis);
}`;

/* 8x8 Bayer at 5 levels per channel plus the silhouette ink -- a transparent
   texel touching an opaque one becomes ink. Straight off the main app; it is
   the half of the look that the ocean was missing. */
const POST_FRAG = `
precision highp float;
uniform sampler2D tMap; uniform vec2 uRT; uniform float uLevels; uniform vec3 uInk;
varying vec2 vUv;
float b2(vec2 a){ a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float b8(vec2 a){ return b2(0.25*a)*0.0625 + b2(0.5*a)*0.25 + b2(a); }
void main(){
  vec2 px = 1.0 / uRT;
  vec4 s = texture2D(tMap, vUv);
  if (s.a < ${(A_FLOOR * 0.5).toFixed(3)}){
    float n = max(max(texture2D(tMap, vUv + vec2(px.x, 0.0)).a, texture2D(tMap, vUv - vec2(px.x, 0.0)).a),
                  max(texture2D(tMap, vUv + vec2(0.0, px.y)).a, texture2D(tMap, vUv - vec2(0.0, px.y)).a));
    if (n < ${(A_FLOOR * 0.5).toFixed(3)}) discard;
    /* the ink dilates the silhouette by a texel, which welds a distant school
       into one crust. Falling off faster than the fill keeps the outline hard
       where you can see the animal and lets it go where you cannot. */
    float iv = clamp((n - ${A_FLOOR.toFixed(2)}) / ${(1 - A_FLOOR).toFixed(2)}, 0.0, 1.0);
    gl_FragColor = vec4(uInk, iv * iv * iv);
    return;
  }
  float L = uLevels - 1.0;
  vec3 c = floor(s.rgb * L + b8(floor(vUv * uRT))) / L;
  gl_FragColor = vec4(c, clamp((s.a - ${A_FLOOR.toFixed(2)}) / ${(1 - A_FLOOR).toFixed(2)}, 0.0, 1.0));
}`;

/* The point is the fish wherever the mesh is not: it runs meshLod() itself,
   on the same numbers, and takes whatever share of the animal is left over.
   It also swims the same orbit, so the dot and the fish are one place while
   they cross over -- a whale's circle is two body lengths wide. */
const PT_VS = `
attribute vec3 tint; attribute float sz; attribute float st; attribute vec4 swim;
uniform float uH, uNear, uFar, uPx, uTime, uMeshFar, uMeshFarBig, uBigFrom, uCut, uCutBig;
varying vec3 vC; varying float vA;
float meshLod(float d, float s){
  float cut = s >= uBigFrom ? uCutBig : uCut;
  if (cut <= 0.0) return 0.0;
  float r = uMeshFar + max(0.0, s - 1.5) * uMeshFarBig;
  return (1.0 - smoothstep(r * 0.74, r, d)) * (1.0 - smoothstep(cut * 0.65, cut, d / (0.4 + s)));
}
void main(){
  if (st < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vA = 0.0; vC = tint; return; }
  vC = st > 1.5 ? mix(tint, vec3(0.95, 1.0, 0.98), 0.75) : tint;
  float ph = uTime * swim.x + swim.y, yaw = ph * 0.42;
  vec3 p = position + vec3(cos(yaw) * swim.z, sin(ph * 1.7) * swim.w, sin(yaw) * swim.z);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float d = length(p - cameraPosition);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(sz * uH / max(1.0, d), 1.0, 26.0) * uPx;
  /* the lod is measured from the rest position, exactly as the CPU measures it */
  float lod = meshLod(length(position - cameraPosition), sz);
  /* with no meshes at all (cut 0) the near fade stops a dot filling the lens */
  float near = uCut > 0.0 ? 1.0 : smoothstep(uNear * 0.55, uNear * 1.6, d);
  vA = (1.0 - lod) * near * (1.0 - smoothstep(uFar * 0.55, uFar, d));
}`;
const PT_FS = `
precision mediump float;
uniform float uHush; varying vec3 vC; varying float vA;
void main(){
  vec2 q = gl_PointCoord - 0.5;
  float m = 1.0 - smoothstep(0.30, 0.5, length(q));
  if (m * vA < 0.02) discard;
  gl_FragColor = vec4(vC, m * vA * (1.0 - uHush));
}`;

const HAZE_VS = `
attribute vec3 tint; attribute float sz; attribute float amt;
uniform float uH, uFrom, uPx;
varying vec3 vC; varying float vA;
void main(){
  vC = tint;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float d = length(position - cameraPosition);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(sz * uH / max(1.0, d), 2.0, 1400.0) * uPx;
  vA = amt * smoothstep(uFrom * 0.5, uFrom * 1.9, d) * (1.0 - smoothstep(2400.0, 3800.0, d));
}`;
const HAZE_FS = `
precision mediump float;
uniform float uHush; varying vec3 vC; varying float vA;
void main(){
  vec2 q = gl_PointCoord - 0.5;
  float m = 1.0 - smoothstep(0.0, 0.5, length(q));
  gl_FragColor = vec4(vC, m * m * vA * 0.46 * (1.0 - uHush));
}`;

const SNOW_VS = `
uniform float uH, uPx;
varying float vA;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float d = -mv.z;
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(0.10 * uH / max(0.5, d), 1.0, 5.0) * uPx;
  vA = (1.0 - smoothstep(4.0, 70.0, d)) * 0.5;
}`;
const SNOW_FS = `
precision mediump float; uniform float uHush; varying float vA;
void main(){
  vec2 q = gl_PointCoord - 0.5;
  if (length(q) > 0.5) discard;
  gl_FragColor = vec4(0.86, 0.94, 0.97, vA * (1.0 - 0.9 * uHush));
}`;

const SURF_VS = `varying vec3 vW; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`;
const SURF_FS = `
precision highp float;
uniform float uTime; uniform vec3 uWater; uniform vec3 uSun;
varying vec3 vW;
float h21(vec2 p){ p = fract(p*vec2(127.1,311.7)); p += dot(p,p+34.5); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
void main(){
  vec2 p = vW.xz * 0.014;
  float c = vn(p + vec2(uTime*0.05, uTime*0.03)) * 0.6 + vn(p*2.1 - vec2(uTime*0.04,0.0)) * 0.4;
  float caustic = smoothstep(0.52, 0.78, c);
  float sun = 1.0 - smoothstep(120.0, 900.0, length(vW.xz - uSun.xz));
  vec3 col = mix(uWater, vec3(0.72,0.90,0.96), caustic * 0.75 + sun * 0.35);
  float d = 1.0 - smoothstep(300.0, 1900.0, length(vW.xz - cameraPosition.xz));
  gl_FragColor = vec4(col, clamp(d, 0.0, 1.0) * 0.85);
}`;
const RAY_VS = `varying vec2 vUv; varying vec3 vW;
void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp; }`;
const RAY_FS = `
precision mediump float;
uniform float uTime, uSeed, uHush; varying vec2 vUv; varying vec3 vW;
void main(){
  float body = smoothstep(0.0, 0.35, vUv.x) * (1.0 - smoothstep(0.62, 1.0, vUv.x));
  float fall = 1.0 - smoothstep(0.0, 0.9, vUv.y);
  float flick = 0.72 + 0.28 * sin(uTime * 0.6 + uSeed + vUv.x * 7.0);
  float near = 1.0 - smoothstep(700.0, 2800.0, length(vW.xz - cameraPosition.xz));
  gl_FragColor = vec4(0.66, 0.88, 0.96, body * fall * flick * near * 0.13 * (1.0 - uHush));
}`;

/* --- the one thing in the ocean that is not a file ----------------------
   Kelp and his raft are hand-modelled rather than instanced, so they get
   their own pair of shaders: a plain model matrix instead of the fish's
   instanceMatrix, and a palette indexed by the same `part` attribute the
   fish use for eyes and lures. They still render into the fish target, so
   the dither and the silhouette ink land on them exactly as they land on a
   herring -- which is the only reason he looks like he lives here. */
const GUIDE_VS = `
attribute float part;
varying vec3 vN, vW; varying float vPart;
void main(){
  vPart = part;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const GUIDE_FS = `
precision highp float;
uniform vec3 uWater; uniform float uFog, uTime, uFade, uDeck;
${DIVE_LIGHT}
varying vec3 vN, vW; varying float vPart;
void main(){
  vec3 alb; float unlit = 0.0, glow = 0.0;
  if (vPart < 0.5)      alb = vec3(0.64, 0.45, 0.28);              // fur
  else if (vPart < 1.5) alb = vec3(0.96, 0.90, 0.76);              // muzzle, belly, ears
  else if (vPart < 2.5) { alb = vec3(0.99, 0.99, 0.97); unlit = 1.0; }  // eye white, glint
  else if (vPart < 3.5) { alb = vec3(0.10, 0.08, 0.09); unlit = 1.0; }  // pupil, nose, mouth
  else if (vPart < 4.5) { glow = 1.0;                              // the lantern
    alb = vec3(1.00, 0.86, 0.58) * (1.0 + 0.16 * sin(uTime * 2.4) + 0.07 * sin(uTime * 7.3)); }
  else if (vPart < 5.5) alb = vec3(0.55, 0.39, 0.24);              // deck plank
  else if (vPart < 6.5) alb = vec3(0.30, 0.21, 0.14);              // piling, batten, rail
  else if (vPart < 7.5) { alb = vec3(0.95, 0.58, 0.50); unlit = 1.0; }  // cheeks
  else if (vPart < 8.5) alb = vec3(0.12, 0.40, 0.44);              // diver suit
  else if (vPart < 9.5) alb = vec3(0.76, 0.48, 0.31);              // diver skin
  else if (vPart < 10.5) alb = vec3(0.10, 0.075, 0.08);            // diver hair
  else if (vPart < 11.5) { alb = vec3(0.48, 0.82, 0.88); unlit = 1.0; } // mask glass
  else                  alb = vec3(0.95, 0.48, 0.30);              // fins and trim
  vec3 col = alb;
  if (unlit + glow < 0.5) {
    vec3 N = normalize(vN);
    vec3 V = normalize(cameraPosition - vW);
    if (dot(N, V) < 0.0) N = -N;                 // the mirrored arm, and flat boards
    float k = dot(N, normalize(vec3(0.18, 0.95, 0.32))) * 0.5 + 0.5;
    /* three shallow bands. A villager is a flat colour with one shadow on it;
       the fish next door get four hard ones over twice the range, and that
       difference is the whole reason he does not look like tackle */
    float band = floor(clamp(k, 0.0, 0.999) * 3.0) / 2.0;
    col = alb * (0.74 + 0.34 * band);
  }
  if (glow < 0.5) col *= ambient() + diveLight(vW);
  float f = clamp(1.0 - exp(-length(cameraPosition - vW) * uFog), 0.0, 1.0);
  col = mix(col, uWater, f * mix(0.5, 0.08, glow));
  float vis = (1.0 - f * (1.0 - glow * 0.7)) * uFade;
  /* the pilings do not end, they stop being visible: everything far enough
     below the deck dissolves, so the platform rises out of the dark instead
     of dangling from something */
  float deep = clamp((uDeck - vW.y) / 12.0, 0.0, 1.0);
  deep *= 1.0 - step(7.5, vPart);                 // the diver is not part of the pier
  col = mix(col, uWater, deep * 0.7);
  vis *= 1.0 - deep * deep;
  gl_FragColor = vec4(col, ${A_FLOOR.toFixed(2)} + ${(1 - A_FLOOR).toFixed(2)} * vis);
}`;

/* ============================================================ scene */
const canvas = $("#gl");
const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: embedded });
renderer.setClearColor(0x04121a, 1);
renderer.autoClear = false;                  // the composite must not wipe the water
const scene = new Scene();                   // the water: surface, rays, haze, points, snow
const fishScene = new Scene();               // the animals, and only the animals
const camera = new PerspectiveCamera(58, 1, 0.5, 4200);

const WATER_TOP = new Color(0x2b7f9e), WATER_DEEP = new Color(0x02060c);
const waterAt = y => WATER_TOP.clone().lerp(WATER_DEEP,
  Math.pow(clamp(-y / (DEPTH * TUNE.darkAt), 0, 1), 0.92));
const water = new Color();

/* a researcher's lamp, and how dark they have made it: see dive-light.mjs */
const night = diveLightUniforms();
const fishMat = new ShaderMaterial({
  vertexShader: FISH_VS, fragmentShader: FISH_FS,
  uniforms: {
    uWater: { value: water }, uFog: { value: TUNE.fogNear },
    uFogBig: { value: TUNE.fogBig }, uTime: { value: 0 },
    uGlow: { value: TUNE.glow }, uDark: { value: DEPTH * TUNE.darkAt }, ...night,
  },
  side: DoubleSide,
});

/* --- the dither + ink stage --------------------------------------------
   The main app stacks two canvases: raw GLSL sea under a three.js fish layer
   that gets the post pass. Same split here, one renderer: the water goes
   straight to the screen, the fish go to a low-res target and are composited
   back over it through POST_FRAG with nearest-neighbour upscaling. The soft
   volumetric water is the other half of the art direction and dithering it
   would wreck it. */
const fishRT = new WebGLRenderTarget(4, 4, { minFilter: NearestFilter, magFilter: NearestFilter });
const postScene = new Scene();
const postCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
const postMat = new ShaderMaterial({
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
  fragmentShader: POST_FRAG, transparent: true, depthTest: false, depthWrite: false,
  uniforms: {
    tMap: { value: fishRT.texture }, uRT: { value: new Vector2(1, 1) },
    uLevels: { value: 5 }, uInk: { value: new Color(0x0b1012) },
  },
});
const POST_VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
{
  const q = new Mesh(new PlaneGeometry(2, 2), postMat);
  q.frustumCulled = false;
  postScene.add(q);
}
/* Kelp gets his own target and his own composite of the very same pass, only
   turned down: he is a face a metre from yours, not a school seen through
   forty metres of water, so he is diced finer and quantised further. A
   character wearing the school's dither reads as noise on his cheek. */
const guideRT = new WebGLRenderTarget(4, 4, { minFilter: NearestFilter, magFilter: NearestFilter });
const guidePostMat = new ShaderMaterial({
  vertexShader: POST_VS, fragmentShader: POST_FRAG,
  transparent: true, depthTest: false, depthWrite: false,
  uniforms: {
    tMap: { value: guideRT.texture }, uRT: { value: new Vector2(1, 1) },
    uLevels: { value: 9 }, uInk: { value: new Color(0x0b1012) },
  },
});
const guideScene = new Scene(), guidePostScene = new Scene();
{
  const q = new Mesh(new PlaneGeometry(2, 2), guidePostMat);
  q.frustumCulled = false;
  guidePostScene.add(q);
}
const pointMat = new ShaderMaterial({
  vertexShader: PT_VS, fragmentShader: PT_FS, transparent: true, depthWrite: false,
  uniforms: {
    uH: { value: 800 }, uPx: { value: 1 },
    uNear: { value: TUNE.pointNear }, uFar: { value: TUNE.pointFar }, uTime: { value: 0 },
    uMeshFar: { value: TUNE.meshFar }, uMeshFarBig: { value: TUNE.meshFarBig },
    uBigFrom: { value: TUNE.bigFrom }, uCut: { value: 0 }, uCutBig: { value: 0 }, uHush: night.uHush,
  },
});
const hazeMat = new ShaderMaterial({
  vertexShader: HAZE_VS, fragmentShader: HAZE_FS, transparent: true,
  depthWrite: false, blending: AdditiveBlending,
  uniforms: { uH: { value: 800 }, uPx: { value: 1 }, uFrom: { value: TUNE.hazeFrom }, uHush: night.uHush },
});
const snowMat = new ShaderMaterial({
  vertexShader: SNOW_VS, fragmentShader: SNOW_FS, transparent: true, depthWrite: false,
  uniforms: { uH: { value: 800 }, uPx: { value: 1 }, uHush: night.uHush },
});

/* --- marine snow: the cheapest possible sense of scale and motion -------- */
const snowPos = new Float32Array(TUNE.snow * 3);
{
  const r = mulberry32(0x5e1f2a);
  for (let i = 0; i < TUNE.snow; i++) {
    snowPos[i * 3] = (r() - 0.5) * 90;
    snowPos[i * 3 + 1] = (r() - 0.5) * 90;
    snowPos[i * 3 + 2] = (r() - 0.5) * 90;
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(snowPos), 3));
  var snow = new Points(g, snowMat);
  snow.frustumCulled = false;
  scene.add(snow);
}

/* Rooted kelp and seagrass frame the swim out from the dock. Scenery stays
   outside the file population and picker. One mesh, one draw call. */
let vegetation = null;
if (embedded) {
  const vertices = [], parts = [];
  const tri = (a, b, c, part) => { vertices.push(...a, ...b, ...c); parts.push(part, part, part); };
  /* Faceted reef ledges give stems a holdfast. Their sides descend below the
     swim area and fade into the murk, rather than floating like plant pots. */
  const rock = (i, j) => {
    const a = j / 9 * TAU, radius = [0, 2.8, 3.4, 5.0][i];
    return [Math.cos(a) * radius, [0.15, 0, -1.6, -1200][i],
      Math.sin(a) * radius * 0.8];
  };
  for (let i = 0; i < 3; i++) for (let j = 0; j < 9; j++) {
    tri(rock(i, j), rock(i + 1, j), rock(i, j + 1), 1);
    tri(rock(i, j + 1), rock(i + 1, j), rock(i + 1, j + 1), 1);
  }
  for (let j = 0; j < 11; j++) {
    const a = j * 2.4, tall = j < 4, height = tall ? 6 + j * 1.3 : 2 + (j % 3) * 0.7;
    const x = Math.cos(a) * (tall ? 0.65 : 1.5), z = Math.sin(a) * (tall ? 0.65 : 1.5);
    const stem = t => [x + Math.sin(t * 2.5 + a) * t * 0.75, t * height,
      z + Math.cos(a) * t * t * 0.9];
    /* Nothing here may be a single flat card. A stem that is one ribbon, with
       every frond in its plane, turns edge-on to half the compass and falls
       apart into inked speckle at the fish target's resolution. So the stem
       is a three-sided prism, the fronds spiral round it, and the seagrass
       twists half a turn along its length. */
    if (tall) {
      const ring = (i, k) => {
        const t = i / 10, p = stem(t), r = 0.13 * (1 - t * 0.6), b = a + k / 3 * TAU;
        return [p[0] + Math.cos(b) * r, p[1], p[2] + Math.sin(b) * r];
      };
      for (let i = 0; i < 10; i++) for (let k = 0; k < 3; k++) {
        tri(ring(i, k), ring(i + 1, k), ring(i, k + 1), 0);
        tri(ring(i, k + 1), ring(i + 1, k), ring(i + 1, k + 1), 0);
      }
    } else {
      const blade = (i, side) => {
        const t = i / 10, p = stem(t), b = a + t * Math.PI * 0.9;
        const width = Math.sin(Math.PI * t) * 0.22 + 0.03;
        return [p[0] + Math.cos(b) * width * side, p[1], p[2] + Math.sin(b) * width * side];
      };
      for (let i = 0; i < 10; i++) {
        tri(blade(i, -1), blade(i + 1, -1), blade(i, 1), 0);
        tri(blade(i, 1), blade(i + 1, -1), blade(i + 1, 1), 0);
      }
    }
    /* golden-angle fronds, each leaf tilted out of the vertical so it shows a
       face from above and below as well as from the side */
    if (tall) for (let i = 2; i < 10; i++) {
      const p = stem(i / 10), b = a + i * 2.4, reach = (1 - i / 13) * 1.5;
      const ox = Math.cos(b), oz = Math.sin(b), px = -oz, pz = ox;
      const tip = [p[0] + ox * reach, p[1] + 0.65, p[2] + oz * reach];
      const mid = [(p[0] + tip[0]) / 2, p[1] + 0.2, (p[2] + tip[2]) / 2];
      tri(p, [mid[0] + px * 0.26, mid[1] + 0.16, mid[2] + pz * 0.26], tip, 0);
      tri(p, tip, [mid[0] - px * 0.2, mid[1] - 0.1, mid[2] - pz * 0.2], 0);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(vertices), 3));
  g.setAttribute("part", new BufferAttribute(new Float32Array(parts), 1));
  g.computeVertexNormals();
  const material = new ShaderMaterial({
    side: DoubleSide,
    uniforms: { uTime: { value: 0 }, uWater: { value: water }, uFog: { value: TUNE.fogNear } },
    vertexShader: `
      attribute float part;
      uniform float uTime;
      varying float vPart, vDepth, vHeight;
      varying vec3 vN;
      void main(){
        vPart = part;
        float phase = instanceMatrix[3].x * 0.17 + instanceMatrix[3].z * 0.11;
        vec3 p = position;
        float bend = max(0.0, p.y) * (1.0 - part);
        p.x += sin(uTime * 0.55 + phase + p.y * 0.3) * bend * 0.10;
        p.z += cos(uTime * 0.4 + phase + p.y * 0.25) * bend * 0.06;
        vec4 wp = instanceMatrix * vec4(p, 1.0);
        vDepth = length(cameraPosition - wp.xyz);
        vHeight = max(0.0, position.y) / 10.0;
        vN = normalize(mat3(instanceMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      uniform vec3 uWater;
      uniform float uFog;
      varying float vPart, vDepth, vHeight;
      varying vec3 vN;
      void main(){
        vec3 tint = mix(vec3(0.20, 0.40, 0.27), vec3(0.50, 0.56, 0.25), vHeight);
        tint = mix(tint, vec3(0.28, 0.34, 0.33), vPart);
        float light = abs(dot(normalize(vN), normalize(vec3(0.3, 1.0, 0.4))));
        tint *= 0.65 + floor(light * 2.99) * 0.18;
        float vis = exp(-vDepth * max(uFog, 0.012)) *
          (1.0 - smoothstep(100.0, 150.0, vDepth));
        gl_FragColor = vec4(mix(uWater, tint, vis),
          ${A_FLOOR.toFixed(2)} + ${(1 - A_FLOOR).toFixed(2)} * vis);
      }`,
  });
  vegetation = new InstancedMesh(g, material, 18);
  vegetation.name = "kelp-beds";
  vegetation.frustumCulled = false; // vertex motion extends the static bounds
  const r = mulberry32(0x1e11);
  const pose = new Object3D();
  for (let i = 0; i < vegetation.count; i++) {
    const row = Math.floor(i / 2), side = i % 2 ? -1 : 1;
    pose.position.set(side * (9 + r() * 8), -22 - r() * 6,
      -12 - Math.floor(row / 3) * 20 - r() * 14);
    pose.rotation.y = r() * TAU;
    pose.scale.set(1.0 + r() * 0.5, 0.85 + r() * 0.6, 1.0 + r() * 0.5);
    pose.updateMatrix();
    vegetation.setMatrixAt(i, pose.matrix);
  }
  fishScene.add(vegetation);
}

/* --- surface and light shafts ------------------------------------------- */
const SUN = new Vector3(-260, 0, -420);
const surfMat = new ShaderMaterial({
  vertexShader: SURF_VS, fragmentShader: SURF_FS, transparent: true, side: DoubleSide,
  depthWrite: false,
  uniforms: { uTime: { value: 0 }, uWater: { value: new Color(0x1d6f8c) }, uSun: { value: SUN } },
});
{
  const plane = new Mesh(new PlaneGeometry(5200, 5200, 1, 1), surfMat);
  plane.rotation.x = Math.PI / 2;
  plane.position.y = 0.5;
  plane.frustumCulled = false;
  scene.add(plane);
}
/* The actors render into their own targets with their own depth, so nothing
   in the water scene can hide them -- including the surface. From below, the
   surface is a ceiling: whatever stands on the dock above it is gone. The
   same plane, depth only, is laid into each actor target before the actors,
   so they are depth-tested against it like anything else. */
const ceiling = new Scene();
{
  const plane = new Mesh(new PlaneGeometry(5200, 5200, 1, 1),
    new MeshBasicMaterial({ colorWrite: false, side: DoubleSide }));
  plane.rotation.x = Math.PI / 2;
  plane.position.y = 0.5;
  plane.frustumCulled = false;
  ceiling.add(plane);
}
const rayMats = [];
{
  const r = mulberry32(0xd00d);
  for (let i = 0; i < 9; i++) {
    const w = 60 + r() * 150, h = 420 + r() * 340;
    const m = new ShaderMaterial({
      vertexShader: RAY_VS, fragmentShader: RAY_FS, transparent: true, depthWrite: false,
      blending: AdditiveBlending, side: DoubleSide,
      uniforms: { uTime: { value: 0 }, uSeed: { value: r() * 10 }, uHush: night.uHush },
    });
    const q = new Mesh(new PlaneGeometry(w, h, 1, 1), m);
    const th = r() * TAU, rad = r() * 700;
    q.position.set(SUN.x + Math.cos(th) * rad, -h / 2 + 10, SUN.z + Math.sin(th) * rad);
    q.rotation.y = r() * TAU;
    q.rotation.z = (r() - 0.5) * 0.24;
    q.frustumCulled = false;
    scene.add(q);
    rayMats.push(m);
  }
}

/* --- the trench floor ----------------------------------------------------
   The bottom used to be a number: you stopped sixty units under the deepest
   shoal, over nothing. Now it is ground. The files lie along a trench that
   runs the way you arrive, down z; its walls come up in ledges outside the
   field and it wanders off into the dark at both ends, and under the shoals
   the floor is silt with a slow swell in it. seabedY() is the only shape, so
   the swimmer's clamp and the rock you see can never disagree. */
const bed = { cx: 0, cz: 0, r: TUNE.lateral, floor: -(TUNE.depth + 60), v: 0 };
const hash2 = (x, z) => {
  let h = Math.imul(x, 374761393) + Math.imul(z, 668265263) | 0;
  h = Math.imul(h ^ h >>> 13, 1274126177);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
};
const vnoise = (x, z) => {
  const ix = Math.floor(x), iz = Math.floor(z);
  let fx = x - ix, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  return lerp(lerp(hash2(ix, iz), hash2(ix + 1, iz), fx),
    lerp(hash2(ix, iz + 1), hash2(ix + 1, iz + 1), fx), fz);
};
function seabedY(x, z) {
  const along = z - bed.cz;
  /* it bends only once it has left the field, so no shoal is ever in the wall */
  const bend = Math.sin(along * 0.0023 + 1.3) * bed.r * 0.4 * smooth(bed.r, bed.r * 2.4, Math.abs(along));
  const u = Math.abs(x - bed.cx - bend) / (bed.r + 24);
  const lift = smooth(1, 1.9, u);                  // 0 on the floor, 1 at the rim
  const steps = lift * 6;                          // strata: six ledges and their risers
  const ledge = (Math.floor(steps) + smooth(0.6, 1, steps % 1)) / 6;
  /* a long swell, a rubble of ridges on it, and the odd boulder -- all of it
     under the floor's own level plus thirty, so no shoal ever sits in it */
  const ridge = 1 - Math.abs(vnoise(x / 31 + 3, z / 31) * 2 - 1);
  const rough = (vnoise(x / 110, z / 110) - 0.5) * 26 + ridge * ridge * 7 +
    Math.max(0, vnoise(x / 17 + 11, z / 17) - 0.68) * 22;
  return bed.floor - ledge * bed.floor * 0.62 + rough * (1 + lift * 1.5);
}
/* The ground is a geometry clipmap (Losasso & Hoppe, 2004): nested square
   grids centred on the eye, each twice the cell of the one inside it. Each
   level moves only in steps of its parent's cell, so its vertices only ever
   land on its own lattice and sample the rock exactly where they sampled it
   before -- nothing re-shapes as you swim. Across the outer band of each
   level every vertex blends, by its distance from the eye, to the height the
   next level out draws at that spot, so by its rim a level IS the coarser
   surface and the hand-over has no seam and no pop. The coarser level skips
   whatever the finer one already covers. */
const SEABED_CELL = 10, SEABED_M = 96, SEABED_LEVELS = 4;
/* the rock as drawn, not as defined: a triangle never rises above its own
   corners, so the highest of the four lattice points round you is ground you
   can never be inside. Near the eye the finest level is drawn unblended. */
function groundAt(x, z) {
  const x0 = Math.floor(x / SEABED_CELL) * SEABED_CELL, z0 = Math.floor(z / SEABED_CELL) * SEABED_CELL;
  return Math.max(seabedY(x0, z0), seabedY(x0 + SEABED_CELL, z0),
    seabedY(x0, z0 + SEABED_CELL), seabedY(x0 + SEABED_CELL, z0 + SEABED_CELL));
}
/* how low the swimmer may go here: the diver's own clearance off the rock */
const bottomAt = (x, z) => Math.min(-2, groundAt(x, z) + 4);
const SEABED_VS = `
attribute float hc;
uniform float uMorphFrom, uMorphTo;
varying vec3 vW;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec2 d = abs(wp.xz - cameraPosition.xz);
  wp.y = mix(position.y, hc, clamp((max(d.x, d.y) - uMorphFrom) / (uMorphTo - uMorphFrom), 0.0, 1.0));
  vW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
/* the finer level's square, less a cell: inside it this level stands down */
const SEABED_HOLE = `
uniform vec4 uHole;
bool inHole(vec2 p){ return all(greaterThan(p, uHole.xy)) && all(lessThan(p, uHole.zw)); }`;
const SEABED_FS = `
precision highp float;
uniform vec3 uWater; uniform float uFog, uDepth;
${DIVE_LIGHT}
varying vec3 vW;
${SEABED_HOLE}
void main(){
  if (inHole(vW.xz)) discard;
  /* one normal per triangle, straight off the screen derivatives: the ground
     is faceted the way the animals are */
  vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
  if (N.y < 0.0) N = -N;
  vec3 alb = mix(vec3(0.17, 0.18, 0.21), vec3(0.33, 0.33, 0.30), smoothstep(0.55, 0.85, N.y));
  float k = dot(N, normalize(vec3(0.15, 0.95, 0.28))) * 0.5 + 0.5;
  float band = floor(clamp(k, 0.0, 0.999) * 4.0) / 3.0;   // the fish's hard lamp
  /* the bottom of the trench gets less of the lamp than its rim */
  vec3 col = alb * ((0.30 + 0.85 * band) * mix(1.0, 0.5, clamp(-vW.y / uDepth, 0.0, 1.0)) * ambient() + diveLight(vW));
  /* no dither: the grain is how you tell an animal from the scenery, and a
     whole wall of it is a screen door */
  float f = 1.0 - exp(-length(cameraPosition - vW) * uFog);
  gl_FragColor = vec4(mix(col, uWater, f), 1.0);
}`;
/* The water is drawn under the animals rather than with them, so the rock
   also goes into the fish pass as depth alone: a shoal behind a ledge is
   hidden by it, and the silhouette ink still has transparent texels round
   every fish that sits in front of the ground. */
const SEABED_DEPTH_FS = `
precision highp float;
varying vec3 vW;
${SEABED_HOLE}
void main(){ if (inHole(vW.xz)) discard; gl_FragColor = vec4(0.0); }`;
const seabedU = {
  uWater: { value: water }, uFog: { value: TUNE.fogDeep }, uDepth: { value: TUNE.depth }, ...night,
};
const seabedIndex = [];
for (let j = 0; j < SEABED_M; j++) for (let i = 0; i < SEABED_M; i++) {
  const a = j * (SEABED_M + 1) + i;
  /* every quad cut on the same diagonal, so a cell's four children lie in
     its two triangles and a fully blended level is exactly its parent */
  seabedIndex.push(a, a + SEABED_M + 1, a + 1, a + 1, a + SEABED_M + 1, a + SEABED_M + 2);
}
const seabedLevels = [];
for (let L = 0; L < SEABED_LEVELS; L++) {
  const s = SEABED_CELL << L, half = SEABED_M / 2 * s, n = SEABED_M + 1;
  const pos = new Float32Array(n * n * 3);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    pos[(j * n + i) * 3] = (i - SEABED_M / 2) * s;
    pos[(j * n + i) * 3 + 2] = (j - SEABED_M / 2) * s;
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(pos, 3));
  geo.setAttribute("hc", new BufferAttribute(new Float32Array(n * n), 1));
  geo.setIndex(seabedIndex);
  /* the eye is never more than a cell off this level's centre, so the band
     finishes blending a few cells inside the rim whichever way it sits */
  const last = L === SEABED_LEVELS - 1;
  const lvl = {
    uMorphFrom: { value: last ? 1e9 : half * 0.7 }, uMorphTo: { value: last ? 2e9 : half - 3 * s },
    uHole: { value: new Vector4(1, 1, -1, -1) },
  };
  const color = new Mesh(geo, new ShaderMaterial({
    vertexShader: SEABED_VS, fragmentShader: SEABED_FS, uniforms: { ...seabedU, ...lvl },
  }));
  const depth = new Mesh(geo, new ShaderMaterial({
    vertexShader: SEABED_VS, fragmentShader: SEABED_DEPTH_FS, uniforms: lvl, colorWrite: false,
  }));
  color.name = L === 0 ? "seabed" : `seabed-${L}`;
  depth.name = L === 0 ? "seabed-depth" : `seabed-depth-${L}`;
  color.frustumCulled = depth.frustumCulled = false;   // the bounds move with them
  depth.renderOrder = -1;                              // before the animals it hides
  scene.add(color);
  fishScene.add(depth);
  seabedLevels.push({ s, half, geo, color, depth, hole: lvl.uHole.value, at: null });
}
function showSeabed(on) {
  for (const l of seabedLevels) l.color.visible = l.depth.visible = on;
}
function placeSeabed(x, z) {
  const n = SEABED_M + 1;
  seabedLevels.forEach((l, L) => {
    const ox = Math.round(x / (2 * l.s)) * 2 * l.s, oz = Math.round(z / (2 * l.s)) * 2 * l.s;
    if (l.at && l.at.v === bed.v && l.at.x === ox && l.at.z === oz) return;
    l.at = { x: ox, z: oz, v: bed.v };
    const p = l.geo.attributes.position, hc = l.geo.attributes.hc, P = p.array, H = hc.array;
    for (let i = 0; i < p.count; i++) P[i * 3 + 1] = seabedY(ox + P[i * 3], oz + P[i * 3 + 2]);
    /* where the parent draws this vertex: on its own corner, mid-edge, or
       mid-diagonal (the same diagonal every quad is cut on) */
    const h = (i, j) => P[(j * n + i) * 3 + 1];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const oi = i & 1, oj = j & 1;
      H[j * n + i] = !oi && !oj ? h(i, j)
        : oi && !oj ? (h(i - 1, j) + h(i + 1, j)) / 2
        : !oi && oj ? (h(i, j - 1) + h(i, j + 1)) / 2
        : (h(i + 1, j - 1) + h(i - 1, j + 1)) / 2;
    }
    p.needsUpdate = hc.needsUpdate = true;
    l.color.position.set(ox, 0, oz);
    l.depth.position.set(ox, 0, oz);
    const outer = seabedLevels[L + 1];
    if (outer) outer.hole.set(ox - l.half + l.s, oz - l.half + l.s, ox + l.half - l.s, oz + l.half - l.s);
  });
}

/* ============================================================ kelp
   An otter on a moored raft, thirteen metres down, who talks you in.

   He is hand-modelled out of loose triangles for the same reason the fish
   are: `computeVertexNormals` on a non-indexed mesh gives hard facets, and
   the ink pass wants a silhouette rather than a smooth shape. Winding is
   deliberately not fussed over -- the shader flips a normal that faces away
   and the material is DoubleSide, so a backwards quad shades correctly
   anyway. */
const FUR = 0, CREAM = 1, WHITE = 2, INK = 3, LAMP = 4, PLANK = 5, POST = 6, BLUSH = 7;
const SUIT = 8, SKIN = 9, HAIR = 10, GLASS = 11, CORAL = 12;

const guideMat = new ShaderMaterial({
  vertexShader: GUIDE_VS, fragmentShader: GUIDE_FS,
  uniforms: {
    uWater: { value: water }, uFog: { value: TUNE.fogNear },
    uTime: { value: 0 }, uFade: { value: 1 }, uDeck: { value: 0 }, ...night,
  },
  side: DoubleSide,
});

function buildGuide() {
  const M = g => new Mesh(g, guideMat);
  const root = new Object3D();

  /* --- the pier ----------------------------------------------------------
     Four pilings rising out of the dark, braced, with a deck on top. They do
     not end anywhere: the shader dissolves them twelve metres down, which is
     what makes the platform read as standing on the deep rather than hanging
     from something above it. */
  const r = kit();
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    r.tube([sx * 0.86, 0.02, sz * 0.68], [sx * 1.42, -24, sz * 1.12], 0.15, 0.30, POST, 7);
  for (const sz of [-1, 1]) {                            // cross braces
    r.tube([-0.94, -1.55, sz * 0.77], [0.94, -1.55, sz * 0.77], 0.065, 0.065, POST, 5);
    r.tube([-0.94, -2.35, sz * 0.83], [0.94, -0.95, sz * 0.72], 0.05, 0.05, POST, 4);
    r.tube([0.94, -2.35, sz * 0.83], [-0.94, -0.95, sz * 0.72], 0.05, 0.05, POST, 4);
  }
  /* the deck, with a short approach behind Kelp so the intro is a place the
     protagonist can actually walk through rather than a model-sized plinth */
  r.box(0, -0.09, 0, 2.34, 0.18, 1.94, PLANK);
  r.box(0, -0.09, 2.02, 2.34, 0.18, 2.18, PLANK);
  for (const x of [-0.88, -0.30, 0.30, 0.88]) {          // the plank lines
    r.box(x, 0.016, 0, 0.05, 0.05, 1.94, POST);
    r.box(x, 0.016, 2.02, 0.05, 0.05, 2.18, POST);
  }
  r.box(0, -0.25, -0.88, 2.34, 0.14, 0.18, POST);
  r.box(0, -0.25, 3.02, 2.34, 0.14, 0.18, POST);
  r.box(1.08, -0.25, 1.08, 0.18, 0.14, 4.08, POST);
  r.box(-1.08, -0.25, 1.08, 0.18, 0.14, 4.08, POST);
  for (const x of [-1.02, 1.02]) r.tube([x, 0, -0.84], [x, 0.74, -0.84], 0.075, 0.06, POST, 6);
  r.box(0, 0.68, -0.84, 2.14, 0.09, 0.09, POST);
  /* the lamp stands out on the near corner, well to his left: close enough to
     put a warm edge on the deck, far enough not to be in front of him */
  r.tube([-0.95, 0, 0.58], [-0.95, 1.42, 0.58], 0.058, 0.046, POST, 6);
  r.box(-0.95, 1.45, 0.58, 0.30, 0.07, 0.30, POST);
  r.box(-0.95, 1.03, 0.58, 0.24, 0.06, 0.24, POST);
  for (const s of [-1, 1])
    r.tube([-0.95 + s * 0.11, 1.05, 0.58], [-0.95 + s * 0.11, 1.43, 0.58], 0.018, 0.018, POST, 4);
  r.ball(-0.95, 1.23, 0.58, 0.10, 0.12, 0.10, LAMP, 7, 4);
  root.add(M(r.geo()));

  /* --- the otter ---------------------------------------------------------
     Villager proportions: the head is half of him, the body is an egg, and
     the limbs are stubs. */
  const b = kit();
  b.ball(0, 0.55, 0, 0.40, 0.38, 0.34, FUR, 13, 8);
  b.ball(0, 0.50, 0.19, 0.26, 0.28, 0.20, CREAM, 11, 7);
  for (const s of [-1, 1]) b.ball(s * 0.19, 0.07, 0.05, 0.145, 0.075, 0.20, FUR, 9, 5);
  /* the tail is the part that says otter rather than bear */
  b.tube([0, 0.44, -0.26], [0, 0.20, -0.70], 0.19, 0.12, FUR, 8);
  b.tube([0, 0.20, -0.70], [0, 0.09, -1.08], 0.12, 0.04, FUR, 8);

  const h = kit();                                    // local origin: the neck
  h.ball(0, 0.44, 0.02, 0.48, 0.45, 0.46, FUR, 15, 9);
  h.ball(0, 0.28, 0.38, 0.28, 0.20, 0.20, CREAM, 11, 7);
  h.ball(0, 0.335, 0.545, 0.075, 0.058, 0.055, INK, 8, 5);
  for (const s of [-1, 1]) {
    /* big eye, bigger pupil, one glint high on the outside -- the glint is
       most of what separates a villager's eye from a doll's */
    h.ball(s * 0.21, 0.46, 0.395, 0.115, 0.135, 0.075, WHITE, 11, 7);
    h.ball(s * 0.215, 0.455, 0.435, 0.078, 0.098, 0.052, INK, 9, 6);
    h.ball(s * 0.245, 0.505, 0.462, 0.032, 0.034, 0.026, WHITE, 7, 4);
    h.ball(s * 0.335, 0.315, 0.315, 0.098, 0.072, 0.05, BLUSH, 9, 5);
    h.ball(s * 0.375, 0.66, -0.02, 0.14, 0.125, 0.085, FUR, 9, 5);
    h.ball(s * 0.39, 0.66, 0.02, 0.08, 0.068, 0.055, CREAM, 7, 4);
  }
  const m = kit().ball(0, 0, 0, 0.062, 0.04, 0.05, INK, 8, 5);
  const a = kit();                                    // local origin: the shoulder
  a.tube([0, 0, 0], [0.09, -0.26, 0.05], 0.125, 0.112, FUR, 8);
  a.ball(0.10, -0.30, 0.06, 0.115, 0.11, 0.115, CREAM, 9, 6);

  const kelp = new Object3D();
  kelp.position.set(0.16, 0, 0.10);
  kelp.add(M(b.geo()));
  const head = new Object3D();
  head.position.set(0, 0.86, 0);
  head.add(M(h.geo()));
  const mouth = M(m.geo());
  mouth.position.set(0, 0.16, 0.555);
  head.add(mouth);
  kelp.add(head);
  /* one arm geometry, worn on both sides. scale.x = -1 sits inside the local
     matrix's S, so the node's own rotation still happens in mirror-world and
     a left arm is a right arm with the sign of its angle flipped. */
  const armGeo = a.geo();
  const armR = new Object3D(), armL = new Object3D();
  armR.position.set(0.40, 0.64, 0.03);
  armL.position.set(-0.40, 0.64, 0.03);
  armL.scale.x = -1;
  armR.add(M(armGeo)); armL.add(M(armGeo));
  kelp.add(armR); kelp.add(armL);
  root.add(kelp);

  root.visible = false;
  guideScene.add(root);
  return { root, kelp, head, mouth, armR, armL };
}
const guide = buildGuide();

/* A small procedural diver, built out of the same coarse kit as Kelp and sent
   through his finer dither/ink target. The transform is the player: the camera
   follows it rather than standing in for it. Dock/jump/ocean phase ownership is
   deliberately left to the flow layer. */
function buildPlayer() {
  const M = g => new Mesh(g, guideMat);
  const root = new Object3D();
  root.rotation.order = "YXZ";
  /* the transform is the player's centre, and the fins hang 0.83 below it.
     Standing, the rig is lifted by that much so he stands on the deck instead
     of in it; swimming, it drops back so he still turns about his middle. */
  const rig = new Object3D();
  root.add(rig);

  const body = kit();
  body.ball(0, 0.52, 0, 0.31, 0.47, 0.22, SUIT, 9, 6);
  body.box(0, 0.56, 0.25, 0.36, 0.48, 0.16, HAIR);       // air tank
  body.box(0, 0.44, 0.345, 0.13, 0.29, 0.07, CORAL);    // tank stripe
  rig.add(M(body.geo()));

  const head = kit();
  head.ball(0, 1.10, 0, 0.27, 0.29, 0.25, SKIN, 10, 7);
  head.ball(0, 1.19, 0.04, 0.28, 0.22, 0.25, HAIR, 9, 5);
  head.box(0, 1.10, -0.235, 0.38, 0.14, 0.055, GLASS);
  head.box(0, 1.01, -0.26, 0.10, 0.09, 0.07, HAIR);
  rig.add(M(head.geo()));

  const limb = kit();
  limb.tube([0, 0, 0], [0.10, -0.58, 0], 0.105, 0.075, SUIT, 6);
  limb.ball(0.11, -0.63, 0, 0.095, 0.105, 0.08, SKIN, 7, 5);
  const armGeo = limb.geo(), armR = new Object3D(), armL = new Object3D();
  armR.position.set(0.29, 0.80, 0); armL.position.set(-0.29, 0.80, 0);
  armL.scale.x = -1;
  armR.add(M(armGeo)); armL.add(M(armGeo));
  rig.add(armR, armL);

  const kick = kit();
  kick.tube([0, 0, 0], [0, -0.62, 0], 0.13, 0.09, SUIT, 7);
  kick.box(0, -0.78, -0.05, 0.23, 0.42, 0.075, CORAL);
  const legGeo = kick.geo(), legR = new Object3D(), legL = new Object3D();
  legR.position.set(0.16, 0.16, 0); legL.position.set(-0.16, 0.16, 0);
  legL.scale.x = -1;
  legR.add(M(legGeo)); legL.add(M(legGeo));
  rig.add(legR, legL);

  const rod = M(kit().tube([0.40, 0.18, -0.12], [0.40, 1.75, -1.65], 0.035, 0.012, PLANK, 5).geo());
  rig.add(rod);
  root.visible = false;
  guideScene.add(root);
  return { root, rig, armR, armL, legR, legL, rod, vel: new Vector3(), stroke: 0, kick: 0 };
}
const player = buildPlayer();
const PLAYER_FEET = 0.83;                // fin tip below the transform

/* Three phases are enough: walk and talk on the dock, one deterministic water
   crossing, then the existing ocean controller. ?demo keeps its direct-ocean
   shortcut for tuning and screenshots. */
const AUTO_DEMO = !embedded && /[?&]demo\b/.test(location.search);
const DOCK_Y = 1.0, GUIDE_Y = -13;
let phase = AUTO_DEMO ? "ocean" : "dock";
let perspective = embedded ? "first" : "third";
let jump = null;
guide.root.position.set(0, phase === "dock" ? DOCK_Y : GUIDE_Y, 0);

/* ============================================================ the world
   Everything that depends on the file set. Rebuilt wholesale when a new
   folder is opened, so opening a second drive is not a reload. */
const ARCH_GEO = ARCH.map(archGeometry);
/* Each archetype gets a buffer that could hold the entire budget, because a
   folder really can be one species -- ten thousand empty .gitkeep files are
   ten thousand Ghost Minnows. The quarter on top is for the moment the budget
   cut is still easing in after you swim into a crowd. Fifteen archetypes x
   1750 x (16+3+2+1) floats is about 2.3 MB of instance buffer, and only the
   used prefix is ever uploaded. */
const CAP = Math.ceil(TUNE.meshBudget * 1.25);
/* how far an animal of this size is drawn as geometry at all */
const meshReach = s => TUNE.meshFar + Math.max(0, s - 1.5) * TUNE.meshFarBig;
let world = null;

function setWorldVisible(visible) {
  if (!world) return;
  world.points.visible = visible;
  world.haze.visible = visible;
  for (const mesh of world.insts) mesh.visible = visible;
}

function disposeWorld() {
  if (!world) return;
  scene.remove(world.points, world.haze);
  fishScene.remove(...world.insts);
  world.points.geometry.dispose();
  world.haze.geometry.dispose();
  stations.clear();
  for (const m of world.insts) m.dispose();
  world = null;
}

const PUFF_MIN = 3;            // fewer fish than this do not glow
/* light one puff from the fish still alive in it: at the build, and again
   whenever some of them are deleted */
function lightPuff(haze, i) {
  const { puffs, ref } = haze.userData, g = haze.geometry.attributes;
  const alive = puffs[i].filter(f => !f.dead), n = alive.length;
  if (n < PUFF_MIN) { g.amt.setX(i, 0); g.amt.needsUpdate = true; return; }
  let x = 0, y = 0, z = 0, r = 0, gr = 0, b = 0;
  for (const f of alive) {
    x += f.x; y += f.y; z += f.z;
    /* the nebula bleaches too, so a folder you abandoned reads as grey from
       four hundred metres away -- which is where you actually see it from */
    const c = f.shade ? f.shade.haze : hazeColor[f.fam];
    const w = 1 - TUNE.bleach * 0.62 * f.fade, m = 0.36 * f.fade;
    r += c.r * w + m; gr += c.g * w + m; b += c.b * w + m;
  }
  g.position.setXYZ(i, x / n, y / n, z / n);
  g.tint.setXYZ(i, r / n, gr / n, b / n);
  g.amt.setX(i, Math.min(1.15, Math.sqrt(n / ref)));
  g.position.needsUpdate = g.tint.needsUpdate = g.amt.needsUpdate = true;
}

function buildWorld(files, label, prefix = "", repos = [], memory = shelf) {
  dropTour(); dismiss();
  disposeWorld();

  /* Fit the water column to the drive's own weight range, and the bleach to
     its own age range.

     The two fits are NOT the same shape, and getting that wrong is what a p99
     on both ends buys you: the top 1% of a drive by size is the entire reason
     to look at it, and clipping it stacks every video, disc image and backup
     into one indistinguishable pancake on the floor. Ages need the trim
     because one file from 1998 stretches the axis by a decade; sizes do not,
     because log2 has already done the compressing -- one stray 90 GB image
     only ever costs a few doublings of empty water, and empty water at the
     bottom is itself the true statement that nothing else comes close.
     So: trimmed at the shallow end, honest to the largest file at the deep. */
  const pct = (arr, q) => arr[clamp(Math.floor(arr.length * q), 0, arr.length - 1)];
  const lbs = files.map(f => clamp(Math.log2(f.size + 1), 0, 38)).sort((a, b) => a - b);
  LB_LO = lbs.length ? pct(lbs, 0.02) : 0;
  LB_HI = lbs.length ? lbs[lbs.length - 1] : 38;
  /* a folder of files that are all one size is still an ocean, not a plate:
     hold the column open to at least six doublings and centre it on the data */
  if (LB_HI - LB_LO < 6) {
    const mid = (LB_HI + LB_LO) / 2;
    LB_LO = Math.max(0, mid - 3); LB_HI = LB_LO + 6;
  }
  const ages = files.map(f => f.ageDays).sort((a, b) => a - b);
  AGE_LO = ages.length ? Math.max(0, pct(ages, 0.01)) : 0;
  AGE_HI = ages.length ? pct(ages, 0.99) : 3650;
  if (AGE_HI - AGE_LO < 0.02) AGE_HI = AGE_LO + 0.02;   // a folder written in one go

  const tree = buildTree(files), projects = findProjects(files, { repos, label });
  markProjects(tree, projects);
  const root = toPlaces(tree);
  let top = [];
  if (!HUE_BY_KIND) {
    const dealt = colourTree(tree, FAMILIES.map(F => F.key));
    top = dealt.top;
    for (const sh of dealt.shades) {
      const c = shadeHSL(sh.hue, sh.light);
      sh.color = new Color().setHSL(c.h, c.s, c.l);
      /* additive blending eats saturation, so the haze gets a punchier copy */
      sh.haze = new Color().setHSL(c.h, Math.min(1, c.s * 1.5), c.l * 0.86);
    }
  }
  drawLegend(top);
  packRadius(root);
  const places = [];
  placeWorld(root, 0, 0, places);
  /* scale for constant density rather than to a constant radius: a thousand
     files stretched across the same field as fifty thousand is just an empty
     sea. Density is measured in visual mass, the same currency the folder
     circles are packed in -- otherwise a drive full of leviathans would be
     normalised back down to a field its own animals do not fit in.
     TUNE.lateral is the radius at the reference size. */
  let totalMass = 0;
  for (const f of files) totalMass += footprint(f.size);
  const radius = clamp(TUNE.lateral * Math.sqrt(totalMass / 52000), 260, 1800);
  DEPTH = clamp(TUNE.depth * (radius / TUNE.lateral), 330, 1400);
  const k = radius / Math.max(1, root.r);
  for (const p of places) { p.cx *= k; p.cz *= k; p.r *= k; }
  layout(places);
  if (embedded) {
    // Ambient demo only: keep the existing animals within a short swim of the pier.
    for (const f of files) { f.x *= 0.18; f.z = f.z * 0.18 - 45; f.y *= 0.25; }
    DEPTH *= 0.25;
  }
  /* the trench is cut to this drive: as wide as its field, sixty units under
     its deepest shoal */
  bed.cx = 0; bed.cz = embedded ? -45 : 0;
  bed.r = radius * (embedded ? 0.18 : 1);
  bed.floor = -(DEPTH + 60);
  bed.v++;
  seabedU.uDepth.value = DEPTH;
  fitZones();

  /* --- points: every file, always --------------------------------------- */
  const n = files.length;
  const pos = new Float32Array(n * 3), tint = new Float32Array(n * 3);
  const sz = new Float32Array(n), st = new Float32Array(n), swim = new Float32Array(n * 4);
  files.forEach((f, i) => {
    f.index = i;
    f.reach = meshReach(f.scale);
    f.lod = 0;
    pos[i * 3] = f.x; pos[i * 3 + 1] = f.y; pos[i * 3 + 2] = f.z;
    tint[i * 3] = f.cr; tint[i * 3 + 1] = f.cg; tint[i * 3 + 2] = f.cb;
    sz[i] = f.scale; st[i] = 1;
    /* the school clock, folded so the shader swims the dot on the same orbit */
    swim[i * 4] = f.school.speed;
    swim[i * 4 + 1] = f.school.phase + (f.phase - f.school.phase) * 0.15;
    swim[i * 4 + 2] = f.scale * f.orbit;
    swim[i * 4 + 3] = f.scale * f.bob;
  });
  const pg = new BufferGeometry();
  pg.setAttribute("position", new BufferAttribute(pos, 3));
  pg.setAttribute("tint", new BufferAttribute(tint, 3));
  pg.setAttribute("sz", new BufferAttribute(sz, 1));
  pg.setAttribute("st", new BufferAttribute(st, 1));
  pg.setAttribute("swim", new BufferAttribute(swim, 4));
  const points = new Points(pg, pointMat);
  points.frustumCulled = false;
  scene.add(points);

  /* --- haze: a glow is a promise that there are fish in it -----------------
     So a puff is made out of fish: a folder's files, wherever layout really put
     them, gathered into cells. It sits at their mean and is only as wide as the
     cell, so swimming into one always arrives at the files that lit it. */
  const cell = bed.r * 0.10;
  const cells = new Map();
  for (const p of places) {
    for (const f of p.files) {
      const key = p.cx + "," + p.cz + "|" + Math.floor(f.x / cell) + "," + Math.floor(f.y / cell) + "," + Math.floor(f.z / cell);
      let e = cells.get(key);
      if (!e) cells.set(key, e = []);
      e.push(f);
    }
  }
  const puffs = [...cells.values()].filter(e => e.length >= PUFF_MIN);
  /* brightness is relative to how crowded this drive's cells actually are, so a
     thousand-file folder is as legible as a hundred-thousand-file one */
  const pops = puffs.map(e => e.length).sort((a, b) => a - b);
  const puffRef = Math.max(12, pops.length ? pct(pops, 0.80) : 0);
  const hn = puffs.length;
  const hpos = new Float32Array(hn * 3), htint = new Float32Array(hn * 3);
  const hsz = new Float32Array(hn).fill(cell * 2), hamt = new Float32Array(hn);
  puffs.forEach((e, i) => { for (const f of e) f.puff = i; });
  const hg = new BufferGeometry();
  hg.setAttribute("position", new BufferAttribute(hpos, 3));
  hg.setAttribute("tint", new BufferAttribute(htint, 3));
  hg.setAttribute("sz", new BufferAttribute(hsz, 1));
  hg.setAttribute("amt", new BufferAttribute(hamt, 1));
  const haze = new Points(hg, hazeMat);
  haze.frustumCulled = false;
  haze.userData = { puffs, ref: puffRef };
  puffs.forEach((e, i) => lightPuff(haze, i));
  scene.add(haze);

  /* --- instanced fish ---------------------------------------------------- */
  const insts = ARCH.map((a, i) => {
    const mesh = new InstancedMesh(ARCH_GEO[i], fishMat, CAP);
    mesh.frustumCulled = false;
    mesh.count = 0;
    const ti = new Float32Array(CAP * 3);
    const attr = new InstancedBufferAttribute(ti, 3);
    attr.setUsage(35048);
    const pi = new Float32Array(CAP * 2);
    const pattr = new InstancedBufferAttribute(pi, 2);
    pattr.setUsage(35048);
    const li = new Float32Array(CAP);
    const lattr = new InstancedBufferAttribute(li, 1);
    lattr.setUsage(35048);
    mesh.geometry = ARCH_GEO[i].clone();
    mesh.geometry.setAttribute("tint", attr);
    mesh.geometry.setAttribute("pat", pattr);
    mesh.geometry.setAttribute("lod", lattr);
    mesh.userData.tint = ti;
    mesh.userData.pat = pi;
    mesh.userData.lod = li;
    mesh.userData.ids = new Int32Array(CAP);
    fishScene.add(mesh);
    return mesh;
  });

  /* --- spatial hash for the near set ------------------------------------- */
  const GRID = 64;
  const grid = new Map();
  const key = (x, y, z) =>
    (Math.floor(x / GRID) * 73856093 ^ Math.floor(y / GRID) * 19349663 ^ Math.floor(z / GRID) * 83492791);
  for (const f of files) {
    const kk = key(f.x, f.y, f.z);
    let c = grid.get(kk);
    if (!c) grid.set(kk, c = []);
    c.push(f);
  }

  /* the big animals are few and they are visible from much further away, so
     they get their own flat list rather than a grid search wide enough to
     reach them -- which at a whale's draw distance would be most of the ocean */
  const bigs = files.filter(f => f.scale >= TUNE.bigFrom);
  let maxScale = 0;
  for (const f of files) maxScale = Math.max(maxScale, f.scale);
  const reach = meshReach(maxScale);

  world = { files, places, points, haze, insts, grid, GRID, radius, bigs, reach,
            cut: 0, cutBig: 0, cutT: 0, cutBigT: 0, prefix, memory, folk: settle(projects),
            bytes: files.reduce((a, f) => a + f.size, 0) };
  net.clear(); syncNet();
  buildGauge();
  $("#s-files").textContent = fmtCount(files.length);
  $("#s-size").textContent = fmtBytes(world.bytes);
  $("#s-places").textContent = String(places.length);
  $("#s-src").textContent = label;
  /* arrive outside the field looking in, far enough back to see the whole
     drive at once. A young folder is a narrow, tall column, so the framing has
     to be driven by the depth of the water, not the width of the field. */
  const back = Math.max(radius * 1.8, DEPTH * 0.80) + 100;
  const eye = -DEPTH * 0.40;
  world.entry = { back, eye };
  nearSet = []; nearAt = 0;
  /* A scan may finish while the player is still standing on the dock. Move
     the entire dock/camera tableau together to its berth so nothing appears
     to snap, and keep the generated ocean hidden until the jump crosses it. */
  if (embedded) {
    setWorldVisible(phase === "ocean");
  } else if (phase === "dock") {
    moorDock(back - 34);
    setWorldVisible(false);
    beginJump();
  } else enterOceanAt(back, eye);
  guide.root.visible = true;
  lastChat = performance.now() + 4000;
  return world;
}

/* ============================================================ camera
   A DIVER, NOT A SUBMARINE -- and not a camera either.

   The old rule was two degrees of freedom: drift flat, sink on the wheel, look
   wherever you like. It kept you from getting lost or seasick, and it was
   almost unusable for the thing you actually want to do, which is go and look
   at one particular animal. Looking and going were separate mechanisms, so
   reaching a fish above you meant aiming at it, then *not* moving toward it,
   then finding its depth on a second control, then finding its column on a
   third. Three inputs to approach one object.

   So the rule is now one sentence: YOU SWIM WHERE YOU LOOK, AND THE WATER
   CARRIES YOU THE REST OF THE WAY.

     - Forward is your real gaze, pitch included. Look down at the deep and
       swim down into it. This is still not six degrees of freedom -- there is
       no roll, ever, the horizon cannot tilt, and pitch is clamped well short
       of vertical -- which is where the nausea actually lives. Every diving
       game on earth does this and none of them make anyone ill.
     - The head is nearly instant (lookDamp) and the body is heavy (damp).
       The old build damped both at 4.2, so the view lagged a quarter-second
       behind the mouse, which is most of why aiming felt like steering a bus.
     - The wheel is a dial with detents, not a throttle: let go and it settles
       on the nearest doubling of file size, so "the layer I am in" is an
       actual place you can return to rather than a number you hold by hand.
     - And space is the whole point. Look at something, press it, and you are
       carried there and set down alongside it. You should never have to fly
       accurately, because flying accurately is not a thing this is about. */
player.root.position.set(0, -190, TUNE.lateral * 1.72);
const cam = {
  /* pos/vel are aliases to the protagonist's logical transform. Keeping the
     familiar controller name makes every existing picker, glide and depth
     rule continue to use one authority while the visible body owns the pose. */
  pos: player.root.position,
  vel: player.vel,
  eye: new Vector3(0, -188, TUNE.lateral * 1.72 + TUNE.chaseBack),
  yaw: 0, pitch: -0.06, yawT: 0, pitchT: -0.06, depthT: -190,
};
const keys = new Set();
const down = new Set(); // physical key edges survive clearInput until keyup
let moveX = 0, moveZ = 0, vertical = 0, sprint = false, fling = 0;
let sprintHeld = 0;     // seconds of unbroken sprinting in the water
function isBlocked() {
  return !!talkMode || !!options.isBlocked?.() || !$("#haul").hidden ||
    !$("#confirm").hidden || !$("#scan").hidden;
}
function clearInput() {
  keys.clear(); moveX = moveZ = vertical = fling = 0; sprint = false;
  cam.vel.set(0, 0, 0); cam.depthT = cam.pos.y;
  cam.yawT = cam.yaw; cam.pitchT = cam.pitch;
  glide = null; wheelAt = 0;
  if (dragPointer !== null) {
    try { canvas.releasePointerCapture(dragPointer); } catch (err) { }
    dragPointer = null;
  }
}
function setMove(x, z, fast = false) {
  if (isBlocked()) { clearInput(); return; }
  moveX = Number.isFinite(x) ? clamp(x, -1, 1) : 0;
  moveZ = Number.isFinite(z) ? clamp(z, -1, 1) : 0;
  sprint = !!fast && (moveX !== 0 || moveZ !== 0);
  letGo();
}
function setVertical(y) {
  if (isBlocked()) { clearInput(); return; }
  vertical = Number.isFinite(y) ? clamp(y, -1, 1) : 0;
  letGo();
}
function ownsKeys(e) {
  return (e.composedPath?.() || [e.target]).some(el => el &&
    (/^(INPUT|TEXTAREA|SELECT|BUTTON|A|SUMMARY)$/.test(el.tagName) || el.isContentEditable));
}
let dragPointer = null, lastX = 0, lastY = 0, moved = 0, dragVX = 0, lastMoveAt = 0;
/* where the wheel last moved, so the dial can find its notch once you let go */
let wheelAt = 0;

/* the water carrying you somewhere: a creature to come alongside, or a berth
   to arrive at. Null the instant you take the controls back. */
let glide = null;
const SWIM_KEYS = ["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"];
const letGo = () => { glide = null; };

/* one notch of the dial is one doubling of file size, which is exactly one
   size band -- so settling always leaves you level with a single shoal */
const detent = y => clamp(sizeToY(Math.round(yToSize(y))), bottomAt(cam.pos.x, cam.pos.z), -2);
const forwardOf = (yaw, pitch) => {
  const cp = Math.cos(pitch);
  return new Vector3(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
};
/* The swim camera is a boom fixed to your gaze: so far right, up and back in
   the camera's own frame, hung from a point that trails the body. Turning your
   head swings the whole boom at once, so the swimmer keeps his place on screen
   however fast you look around. Only travel is damped, which lets him pull
   ahead as he sets off and settle back as he stops. The eye used to ease
   toward a spot behind him in world space instead, so every quick turn left
   it where "behind" had been and slid him out of the frame. */
const chaseArm = new Vector3(0, TUNE.chaseRise, TUNE.chaseBack), chaseArmWant = new Vector3();
const chaseAnchor = cam.pos.clone();
/* dock size on the dock, water size in the water, grown across the jump */
function diverSize() {
  if (phase === "ocean") return TUNE.diverScale;
  if (phase !== "jump") return 1;
  return lerp(1, TUNE.diverScale, clamp((DOCK_Y - cam.pos.y) / (DOCK_Y + 6.5), 0, 1));
}
function updateChaseCamera(dt, snap) {
  const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw);
  const sp = Math.sin(cam.pitch), cp = Math.cos(cam.pitch);
  if (perspective === "first") {
    cam.eye.copy(cam.pos); cam.eye.y += 1.1;
    /* the same eye written as a boom, so the dive draws out of this head */
    chaseAnchor.copy(cam.pos); chaseArm.set(0, 1.1 * cp, -1.1 * sp);
    return;
  }
  const k = diverSize();
  if (phase === "dock") chaseArmWant.set(0.45, 1.7, 3.6);
  else chaseArmWant.set(0, TUNE.chaseRise * k, TUNE.chaseBack * k);
  const ease = snap ? 1 : 1 - Math.exp(-dt * TUNE.chaseDamp);
  chaseArm.lerp(chaseArmWant, ease);
  chaseAnchor.lerp(cam.pos, ease);
  /* he may pull ahead by half the boom and no more, whatever his speed */
  const lag = chaseAnchor.distanceTo(cam.pos), slack = Math.max(0, chaseArm.z) * 0.5;
  if (lag > slack) chaseAnchor.lerp(cam.pos, 1 - slack / lag);
  /* anchor + right * x + up * y - forward * z, in the camera's frame */
  const { x, y, z } = chaseArm;
  cam.eye.set(
    chaseAnchor.x + cy * x + sy * sp * y + sy * cp * z,
    chaseAnchor.y + cp * y - sp * z,
    chaseAnchor.z - sy * x + cy * sp * y + cy * cp * z);
  if (embedded && phase === "ocean") cam.eye.y = Math.min(cam.eye.y, -0.6);
  if (phase === "ocean") cam.eye.y = Math.max(cam.eye.y, groundAt(cam.eye.x, cam.eye.z) + 1.5);
}

/* ============================================================ player flow */
const DOCK_X = 0.78, DOCK_NEAR = -0.58, DOCK_FAR = 2.84;
const elAction = $("#action"), elActionMouse = elAction.querySelector(".mouse");
let actionLabel = "", introSeen = false;
/* is Kelp under a held cursor's crosshair: his click, or the rod's */
let kelpAimed = false, kelpAimAt = 0;

function moorDock(z) {
  const oldX = guide.root.position.x, oldZ = guide.root.position.z;
  guide.root.position.set(0, DOCK_Y, z);
  if (phase === "dock") {
    cam.pos.x += guide.root.position.x - oldX;
    cam.pos.z += guide.root.position.z - oldZ;
    cam.pos.y = cam.depthT = DOCK_Y;
    updateChaseCamera(0, true);
  }
}
function enterOceanAt(back, eye) {
  phase = "ocean";
  body.classList.remove("dock", "jumping", "splash");
  setWorldVisible(true);
  cam.pos.set(0, eye, back);
  cam.depthT = eye; cam.yaw = cam.yawT = 0; cam.pitch = cam.pitchT = -0.03;
  cam.vel.set(0, 0, 0);
  guide.root.position.set(0, GUIDE_Y, back - 34);
  updateChaseCamera(0, true);
}
function returnToDock() {
  if (phase === "jump" || isBlocked()) { clearInput(); return false; }
  clearInput(); jump = null; dropTour();
  stageDock();
  return true;
}
function stageDock() {
  phase = "dock";
  /* The view is not a choice: you stand on the dock as yourself and become
     the swimmer you can see once you are in the water. */
  if (embedded) perspective = "first";
  body.classList.add("dock");
  body.classList.remove("jumping", "splash");
  guide.root.position.set(0, DOCK_Y, 0);
  guide.root.rotation.set(0, 0, 0);
  guide.root.visible = true;
  cam.pos.set(-0.45, DOCK_Y, 2.45);
  cam.depthT = DOCK_Y; cam.yaw = cam.yawT = 0; cam.pitch = cam.pitchT = -0.10;
  cam.vel.set(0, 0, 0);
  player.root.visible = perspective === "third";
  setWorldVisible(false);
  updateChaseCamera(0, true);
  elPlaceN.textContent = "the dock";
  elPlaceS.textContent = "walk over to kelp";
}
const nearKelp = () => phase === "dock" &&
  Math.hypot(cam.pos.x - guide.root.position.x - 0.16,
             cam.pos.z - guide.root.position.z - 0.10) < 2.65;
const atDockEdge = () => phase === "dock" && world &&
  cam.pos.z - guide.root.position.z < -0.32;
function syncAction() {
  let label = "", what = "", where = "";
  if (phase === "dock" && !talkMode) {
    if (!embedded && atDockEdge()) label = "jump in";
    else if (nearKelp()) label = introSeen ? "talk to kelp" : "say hello to kelp";
  } else if (tour) {
    if (!talkMode) label = "swim off on your own";
  } else if (phase === "ocean" && !talkMode && hailed >= 0) {
    const { who, project } = world.folk[hailed];
    label = "talk to "; what = who.name; where = `${who.title} \u00b7 ${project.name}`;
  } else if (phase === "ocean" && !talkMode && aimed && !aimed.dead) {
    /* the same verb kelp gets, and then the file itself. Embedded, this button
       is the only thing on screen that says what you are looking at: the
       file's name, and under it every folder from the one you opened. Never
       cut the folders: the front ones say which project it is */
    label = "talk to "; what = aimed.name; where = shownDir(aimed);
  }
  /* the mouse sits beside E only while a held click would do the same thing:
     a fish in the crosshair, or Kelp in it. Near him but aimed past him, the
     click belongs to the rod. */
  const click = !!label && looking() &&
    (phase === "ocean" ? embedded && !tour : kelpAimed && label !== "jump in");
  const key = label + where + what + (click ? "+" : "");
  if (key === actionLabel) return;
  actionLabel = key;
  elAction.hidden = !label;
  elActionMouse.hidden = !click;
  elAction.setAttribute("aria-label", label ? `Press E${click ? " or click" : ""} to ${label}${where}${what}` : "");
  elAction.querySelector("span").textContent = label;
  elAction.querySelector("i").textContent = what;     // a file keeps its own case
  elAction.querySelector("small").textContent = where;
}
function greetKelp() {
  if (!nearKelp() || isBlocked()) return;
  introSeen = true;
  if (embedded) {
    clearInput();
    chat(HELLO.at(-1));
  } else openIntro(true);
}
function dockAction() {
  if (isBlocked()) return;
  if (tour) { breakOff(); return; }
  if (phase === "ocean") { talk(); return; }
  if (!embedded && atDockEdge()) { beginJump(); return; }
  greetKelp();
}
const kelpRay = new Raycaster(), kelpPointer = new Vector2();
/* no event means the crosshair: with the cursor held, the middle of the
   screen is what you are pointing at */
function hitKelp(e) {
  if (!guide.root.visible) return false;
  const rect = canvas.getBoundingClientRect();
  if (e) kelpPointer.set((e.clientX - rect.left) / rect.width * 2 - 1,
                         1 - (e.clientY - rect.top) / rect.height * 2);
  else kelpPointer.set(0, 0);
  camera.updateWorldMatrix(true, false);
  guide.kelp.updateWorldMatrix(true, true);
  kelpRay.setFromCamera(kelpPointer, camera);
  return kelpRay.intersectObject(guide.kelp, true).length > 0;
}
function beginJump() {
  if (phase !== "dock" || isBlocked()) return false;
  /* embedded, the edge is where you say which water. Nothing is loaded until
     the shell has asked, and it answers through loadDemo / loadFolder + dive */
  if (embedded) { clearInput(); options.onDive?.(); return false; }
  return dive();
}
function dive() {
  if (phase !== "dock" || !world || isBlocked()) return false;
  audio();
  closeTalk();
  clearInput();
  perspective = "third";
  phase = "jump";
  body.classList.remove("dock");
  body.classList.add("jumping");
  jump = {
    at: performance.now(), from: cam.pos.clone(),
    to: new Vector3(guide.root.position.x, -6.5, guide.root.position.z - 4.2),
    splashed: false,
    edge: new Vector3(cam.pos.x, DOCK_Y, guide.root.position.z + DOCK_NEAR),
  };
  if (reducedMotion) jump.at -= embedded ? 1700 : 1250;
  actionLabel = ""; elAction.hidden = true;
  return true;
}
function stepJump(nowMs) {
  if (!jump) return;
  const elapsed = nowMs - jump.at;
  if (embedded && elapsed < 450) {
    cam.pos.lerpVectors(jump.from, jump.edge, clamp(elapsed / 450, 0, 1));
    cam.depthT = cam.pos.y;
    return;
  }
  const u = clamp((elapsed - (embedded ? 450 : 0)) / 1250, 0, 1);
  const e = u * u * (3 - 2 * u);
  cam.pos.lerpVectors(embedded ? jump.edge : jump.from, jump.to, e);
  cam.pos.y += Math.sin(u * Math.PI) * 2.8;
  cam.depthT = cam.pos.y;
  cam.yawT = nearestYaw(0, cam.yaw);
  cam.pitchT = lerp(-0.10, -0.42, e);
  if (!jump.splashed && cam.pos.y < 0.5) {
    jump.splashed = true;
    if (!embedded) guide.root.position.y = GUIDE_Y;
    body.classList.add("splash");
    sfx("splash");
    setTimeout(() => body.classList.remove("splash"), 520);
  }
  if (u < 1) return;
  phase = "ocean";
  jump = null;
  body.classList.remove("jumping", "dock");
  setWorldVisible(true);
  if (!embedded) guide.root.position.y = GUIDE_Y;
  cam.depthT = cam.pos.y;
  cam.pitch = cam.pitchT = -0.18;
  cam.vel.set(0, 0, 0);
  updateChaseCamera(0, reducedMotion);
  lastChat = performance.now() + 4000;
  elPlaceN.textContent = "the ocean";
  say("swim where you look");
}
elAction.addEventListener("click", dockAction);

/* yaw accumulates without bound as you drag, so an absolute heading has to be
   expressed in the turn you are already in or the view spins the long way */
const nearestYaw = (want, cur) =>
  cur + Math.atan2(Math.sin(want - cur), Math.cos(want - cur));

/* Carry me to that animal. The target is recomputed every frame from where it
   actually is this instant, so you chase it and pull alongside rather than
   arriving at a spot it left. */
function glideTo(f) {
  glide = { f, until: performance.now() + 9000 };
}
function glideBerth(x, y, z, yaw, pitch) {
  glide = { p: new Vector3(x, y, z), yaw, pitch, until: performance.now() + 9000 };
}
/* nothing in the crosshair: push off and coast, so the key is never dead */
function kick() {
  const d = forwardOf(cam.yaw, cam.pitch).multiplyScalar(150);
  glideBerth(cam.pos.x + d.x, clamp(cam.pos.y + d.y, bottomAt(cam.pos.x + d.x, cam.pos.z + d.z), -2), cam.pos.z + d.z,
             cam.yawT, cam.pitchT);
}

addEventListener("keydown", e => {
  const k = e.key.toLowerCase();
  const repeated = e.repeat || down.has(k);
  down.add(k);
  if (!embedded && e.key === "Escape") { if (asking()) answer(false); else if (paged()) closeTalk(); closeHaul(); return; }
  if (ownsKeys(e)) return;
  if (embedded) {
    if (options.isBlocked?.()) { clearInput(); return; }
    if (talkMode) {
      if (!repeated && asking() && (k === "escape" || k === "q")) answer(false);
      else if (!repeated && (e.code === "Space" || k === "enter" || k === "e")) {
        e.preventDefault(); if (asking()) answer(true); else advance();
      }
      clearInput(); return;
    }
    if (isBlocked()) { clearInput(); return; }
    if (e.code === "Space" || /^Arrow/.test(e.code)) e.preventDefault();
    if (tour) { if (!repeated) tourKey(k); return; }
    if (!repeated) {
      if (e.code === "Space") beginJump();
      if (k === "q" && phase === "ocean") returnToDock();
      if (k === "e") { if (phase === "ocean") talk(); else greetKelp(); }
      if (k === "f" && phase === "dock") options.onCast?.();
    }
    if (!repeated && !isBlocked()) keys.add(k);
    if (SWIM_KEYS.includes(k)) letGo();
    return;
  }
  if (!$("#haul").hidden || !$("#confirm").hidden) return;
  if (e.code === "Space" || /^Arrow/.test(e.code)) e.preventDefault();
  if (talkMode && (e.code === "Space" || e.key === "Enter" ||
      (k === "e" && (phase === "dock" || paged())))) {
    if (!repeated) { if (asking()) answer(true); else advance(); }
    return;
  }
  if (isBlocked()) { clearInput(); return; }
  if (tour) { if (!repeated) tourKey(k); return; }
  if (!repeated) keys.add(k);
  if (!repeated && k === "q") { returnToDock(); return; }
  if (phase === "dock") { if (!repeated && k === "e") dockAction(); return; }
  if (phase === "jump") return;
  if (SWIM_KEYS.includes(k)) letGo();
  if (!repeated && e.code === "Space") {
    if (aimed && !aimed.dead) glideTo(aimed); else kick();
  }
  if (!repeated && k === "f") toKelp();
  if (!repeated && k === "e") talk();
});
addEventListener("keyup", e => {
  const k = e.key.toLowerCase(); keys.delete(k); down.delete(k);
});
addEventListener("blur", () => { clearInput(); down.clear(); });
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { clearInput(); down.clear(); }
});
/* A mouse or trackpad does not drag the view. The first click on the water
   takes the cursor and the view follows the hand from then on, as in any
   WASD game; a click is the crosshair's -- talk to who is in it, or cast the
   rod at nobody -- and Esc gives the cursor back.
   Fingers keep drag-to-look, and so does a mouse whenever the browser
   refuses the lock -- the drag starts anyway and the lock cancels it. */
let lockPress = false;
const looking = () => root.pointerLockElement === canvas;
function clickAt(e) {
  if (tour) return;                         // following someone, hands off
  if (nearKelp() && hitKelp(e)) greetKelp(); // character clicks never jump
  /* on the dock a held cursor's click is the rod. A free cursor's click is
     not: it is either asking for the cursor or pressing a button. */
  else if (phase !== "ocean") { if (!e && phase === "dock") options.onCast?.(); }
  /* the game has no net: a fish you touch says who it is, and offers itself */
  else if (embedded) talk(e ? tapFish(e) : aimed);
  else toggleNet();
}
function takeCursor() {
  lockPress = true;
  try { canvas.requestPointerLock()?.catch?.(() => { lockPress = false; }); }
  catch (err) { lockPress = false; }
}
canvas.addEventListener("pointerdown", e => {
  if (looking()) return;                    // held: mousedown has it
  if ((!e.isPrimary && !(embedded && e.pointerType === "touch")) || e.button !== 0 || dragPointer !== null || isBlocked()) return;
  dragPointer = e.pointerId; moved = 0; lastX = e.clientX; lastY = e.clientY;
  fling = dragVX = 0; lastMoveAt = e.timeStamp || 0;
  canvas.setPointerCapture(e.pointerId);
  lockPress = false;
  /* a click on Kelp greets rather than taking the cursor */
  if (e.pointerType === "mouse" && canvas.requestPointerLock && !(nearKelp() && hitKelp(e))) takeCursor();
});
canvas.addEventListener("mousedown", e => {
  if (!looking() || e.button !== 0 || isBlocked()) return;
  clickAt(null);
});
canvas.addEventListener("mousemove", e => {
  if (!looking()) return;
  if (isBlocked()) { clearInput(); return; }
  /* some platforms throw the odd absurd jump under lock; no hand moves that far
     in one event */
  const dx = clamp(e.movementX || 0, -150, 150), dy = clamp(e.movementY || 0, -150, 150);
  if (dx || dy) glide = null;
  cam.yawT -= dx * TUNE.mouseLook;
  cam.pitchT = clamp(cam.pitchT - dy * TUNE.mouseLook, -1.22, 1.22);
});
document.addEventListener("pointerlockchange", () => {
  const held = looking();
  body.classList.toggle("looking", held);
  if (!held || dragPointer === null) return;
  try { canvas.releasePointerCapture(dragPointer); } catch (err) { }
  dragPointer = null; fling = 0;
});
document.addEventListener("pointerlockerror", () => { lockPress = false; });
canvas.addEventListener("pointerup", e => {
  if (e.pointerId !== dragPointer) return;
  dragPointer = null;
  try { canvas.releasePointerCapture(e.pointerId); } catch (err) { }
  moved += Math.abs(e.clientX - lastX) + Math.abs(e.clientY - lastY);
  /* only a finger still moving when it lifts throws the view */
  if (moved > 24 && (e.timeStamp || 0) - lastMoveAt < 90 && !isBlocked())
    fling = clamp(dragVX * 0.0042 * 1000, -7, 7);
  /* a fingertip wanders further than a mouse while it taps */
  const still = e.pointerType === "touch" ? 14 : 5;
  if ((!e.isPrimary && !(embedded && e.pointerType === "touch")) || e.button !== 0 || moved >= still || isBlocked()) return;
  if (lockPress) return;                    // that click was for the cursor
  clickAt(e);
});
canvas.addEventListener("pointercancel", e => {
  if (e.pointerId !== dragPointer) return;
  dragPointer = null;
  try { canvas.releasePointerCapture(e.pointerId); } catch (err) { }
});
canvas.addEventListener("lostpointercapture", e => {
  if (e.pointerId === dragPointer) dragPointer = null;
});
canvas.addEventListener("pointermove", e => {
  if (e.pointerId !== dragPointer) return;
  if (isBlocked()) { clearInput(); return; }
  const dx = e.clientX - lastX, dy = e.clientY - lastY;
  moved += Math.abs(dx) + Math.abs(dy);
  if (moved > 5) glide = null;              // turning your head is taking over
  const now = e.timeStamp || 0;
  dragVX = (dragVX + dx / Math.max(8, now - lastMoveAt)) / 2;       // px per ms, smoothed
  lastMoveAt = now;
  cam.yawT -= dx * 0.0042;
  cam.pitchT = clamp(cam.pitchT - dy * 0.0035, -1.22, 1.22);
  lastX = e.clientX; lastY = e.clientY;
});
addEventListener("wheel", e => {
  if (embedded || ownsKeys(e) || isBlocked() || phase !== "ocean") return;
  e.preventDefault();
  letGo();
  cam.depthT = clamp(cam.depthT - e.deltaY * TUNE.wheelSpeed, bottomAt(cam.pos.x, cam.pos.z), -2);
  wheelAt = performance.now();
}, { passive: false });

/* ============================================================ near set
   Level of detail is one rule, meshLod(), and the CPU, the fish shader (via
   the per-instance lod) and the point shader all evaluate exactly it, so the
   two tiers can only ever crossfade: whatever share of an animal the mesh
   does not draw, its point does. Two things limit the mesh -- its own draw
   distance, which grows with size, and the budget, which is a cut on
   nearScore -- and both are smoothsteps rather than edges.

   The cut is the score of the first fish the budget cannot afford. It is
   continuous as you swim, but it is only resampled every few frames, so it
   eases toward the new value (in log space, since it spans orders of
   magnitude) instead of stepping. And the set is gathered meshSlack wider
   than either limit and regathered before you can swim out of that margin,
   so nothing the rule wants drawn is ever missing from it. */
let nearSet = [], nearAt = 0;
const nearFrom = new Vector3();
/* big fish earn their geometry from further away, or you stand in node_modules
   and the whole budget goes to dotfiles while a 20 GB video is a dot behind you */
const nearScore = (d, f) => d / (0.4 + f.scale);
const meshLod = (d, f, cut) => cut <= 0 ? 0 :
  (1 - smooth(f.reach * 0.74, f.reach, d)) * (1 - smooth(cut * 0.65, cut, nearScore(d, f)));
/* the score of the first fish past the budget, or, when everything fits, a
   cut past any score a fish in reach can have, so the budget fades nobody */
const cutFor = (list, n) => list.length > n ? Math.max(0.05, list[n][0]) : world.reach / 0.4 / 0.65 + 1;
function rebuildNear() {
  if (!world) return;
  const P = camera.position, M = TUNE.meshSlack, G = world.GRID, cand = [];
  /* a teleport (arriving, surfacing) has nothing on screen to crossfade from */
  const jumped = !world.cut || nearFrom.distanceTo(P) > M * 3;
  nearFrom.copy(P);
  const cx = Math.floor(P.x / G), cy = Math.floor(P.y / G), cz = Math.floor(P.z / G);
  const span = Math.ceil((meshReach(TUNE.bigFrom) + M) / G);
  for (let i = -span; i <= span; i++)
    for (let j = -span; j <= span; j++)
      for (let k = -span; k <= span; k++) {
        const c = world.grid.get((cx + i) * 73856093 ^ (cy + j) * 19349663 ^ (cz + k) * 83492791);
        if (!c) continue;
        for (const f of c) {
          if (f.dead || f.scale >= TUNE.bigFrom) continue;   // the big ones come from world.bigs
          const d = Math.hypot(f.x - P.x, f.y - P.y, f.z - P.z);
          if (d < f.reach + M) cand.push([nearScore(d, f), f, d]);
        }
      }
  /* leviathans get a reserved slice of the budget: a whale that vanishes
     because you swam into a crowd is worse than a missing dotfile */
  const big = [];
  for (const f of world.bigs) {
    if (f.dead) continue;
    const d = Math.hypot(f.x - P.x, f.y - P.y, f.z - P.z);
    if (d < f.reach + M) big.push([nearScore(d, f), f, d]);
  }
  big.sort((a, b) => a[0] - b[0]);
  cand.sort((a, b) => a[0] - b[0]);
  /* only what is inside its draw distance spends budget; the slack ring is
     fetched, not paid for */
  const bigIn = big.filter(c => c[2] < c[1].reach), candIn = cand.filter(c => c[2] < c[1].reach);
  const nb = Math.min(bigIn.length, Math.floor(TUNE.meshBudget * 0.45));
  world.cutBigT = cutFor(bigIn, nb);
  world.cutT = cutFor(candIn, TUNE.meshBudget - nb);
  if (jumped) { world.cut = world.cutT; world.cutBig = world.cutBigT; }
  /* keep anything the rule could draw before the next gather: within its
     reach, and under whichever cut is larger, once you have swum M closer */
  const keep = (list, cut) => list.filter(c => c[2] - M < c[1].reach &&
    nearScore(c[2] - M, c[1]) < cut);
  for (const f of nearSet) f.lod = 0;
  nearSet = keep(big, Math.max(world.cutBig, world.cutBigT))
    .concat(keep(cand, Math.max(world.cut, world.cutT)))
    .slice(0, CAP * 2).map(c => c[1]);
  /* what you are being shown is drawn whatever the budget says, and first */
  if (stars.length) nearSet = stars.concat(nearSet.filter(f => !f.star));
}
/* shrinking is quick, because arriving in a crowd must not run over budget
   for long; growing is capped at about 2.5x a second, because leaving one
   opens the cut onto a whole shell of fish at once and they should swim in,
   not appear */
const easeCut = (cur, want, dt) => !(cur > 0) ? want : want < cur
  ? cur * Math.pow(want / cur, 1 - Math.exp(-dt * 9))
  : Math.min(want, cur * Math.exp(dt * 0.9));

/* ============================================================ the net */
const net = new Set();
let canDelete = false;

function syncNet() {
  let bytes = 0;
  for (const f of net) bytes += f.size;
  $("#net-n").textContent = String(net.size);
  $("#net-b").textContent = net.size ? fmtBytes(bytes) : "";
  body.classList.toggle("hasnet", net.size > 0);
  $("#net-del").hidden = !canDelete;
  if (!net.size) closeHaul();          // an empty net has nothing to show you
}
function setState(f, v) {
  if (!world) return;
  const a = world.points.geometry.attributes.st;
  a.array[f.index] = v;
  a.needsUpdate = true;
}
function toggleNet() {
  if (embedded) return;
  if (talkMode || !aimed || aimed.dead) return;
  if (net.has(aimed)) { net.delete(aimed); aimed.netted = false; setState(aimed, 1); }
  else { net.add(aimed); aimed.netted = true; setState(aimed, 2); }
  syncNet();
  updateCard();
}
if (!embedded) $("#net-clear").addEventListener("click", () => {
  for (const f of net) { f.netted = false; setState(f, 1); }
  net.clear(); syncNet(); updateCard();
});
/* ------------------------------------------------------------- the haul
   The delete sheet is a flat path list on purpose -- it has to be the least
   playful thing on the page. This is the other half of that, and it should be
   the most: what you actually caught, counted by species, the way you would
   tip a net out on a dock and see what is in it. The path list is still here,
   demoted to where it belongs -- a button inside the tally. */
const esc = s => s.replace(/[<&]/g, c => (c === "<" ? "&lt;" : "&amp;"));
const fullPath = f => (f.path ? f.path + "/" : "") + f.name;
/* where a fish is from, spelled from the folder you opened. A picked directory
   scans to paths below itself, so its own name goes back on the front */
const shownDir = f => world.prefix + (f.path ? f.path + "/" : "");

function openHaul() {
  if (embedded) return;
  if (!net.size) return;
  const list = [...net];
  let bytes = 0;
  for (const f of list) bytes += f.size;
  $("#haul-sum").textContent =
    `${fmtCount(list.length)} fish  ·  ${fmtBytes(bytes)}`;

  /* group by the species actually printed on the card, not by archetype --
     "two Bonito and a Marlin" is a haul; "three torpedoes" is a histogram */
  const sp = new Map();
  for (const f of list) {
    const name = nounOf(f);
    let e = sp.get(name);
    if (!e) sp.set(name, e = { n: 0, b: 0, fam: f.fam });
    e.n++; e.b += f.size;
  }
  const rows = [...sp.entries()].sort((a, b) => b[1].n - a[1].n || b[1].b - a[1].b);
  const shown = rows.slice(0, 18);
  $("#haul-species").innerHTML = shown.map(([name, e]) =>
    `<div><i style="background:${famColor[e.fam].getStyle()}"></i>` +
    /* no plural. Three cod, two perch, a dozen bream -- fish names do not take
       one, and "3 Frys" reads like a spreadsheet wrote it */
    `<b>${e.n}</b><u>${esc(name)}</u>` +
    `<s>${fmtBytes(e.b)}</s></div>`).join("") +
    (rows.length > shown.length
      ? `<div><i style="background:transparent"></i><b></b><u>&#8230; and ${rows.length - shown.length} more kinds</u></div>`
      : "");

  /* the two facts you actually want out of a catch */
  const big = list.reduce((a, f) => (f.size > a.size ? f : a), list[0]);
  const old = list.reduce((a, f) => (f.ageDays > a.ageDays ? f : a), list[0]);
  const note = [`biggest &#183; <em>${esc(fishName(big))}</em> &#183; ${esc(big.name)} &#183; ${fmtBytes(big.size)}`];
  if (old !== big) note.push(`longest down there &#183; <em>${esc(fishName(old))}</em> &#183; ${esc(old.name)} &#183; ${relAge(old.ageDays)}`);
  $("#haul-note").innerHTML = note.join("<br>");
  $("#haul").hidden = false;
}
const closeHaul = () => { $("#haul").hidden = true; };

if (!embedded) $("#net-haul").addEventListener("click", openHaul);
if (!embedded) $("#haul-close").addEventListener("click", closeHaul);
if (!embedded) $("#haul-copy").addEventListener("click", e => {
  const txt = [...net].map(fullPath).join("\n");
  const t = document.createElement("textarea");
  t.value = txt;
  t.style.cssText = "position:fixed;top:0;left:0;opacity:0";
  body.appendChild(t); t.focus(); t.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch (err) { }
  t.remove();
  if (!ok && navigator.clipboard) navigator.clipboard.writeText(txt).catch(() => { });
  const b = e.currentTarget;
  b.textContent = "copied";
  setTimeout(() => { b.textContent = "copy paths"; }, 1400);
});

if (!embedded) $("#net-del").addEventListener("click", () => {
  if (!net.size || !canDelete) return;
  const list = [...net];
  let bytes = 0;
  for (const f of list) bytes += f.size;
  $("#conf-sum").textContent = `${list.length} file${list.length === 1 ? "" : "s"} · ${fmtBytes(bytes)}`;
  $("#conf-list").innerHTML = list.slice(0, 400).map(f => `<div>${esc(fullPath(f))}</div>`)
    .join("") + (list.length > 400 ? `<div>&#8230; and ${list.length - 400} more</div>` : "");
  $("#conf-err").textContent = "";
  $("#confirm").hidden = false;
});
if (!embedded) $("#conf-no").addEventListener("click", () => { $("#confirm").hidden = true; });
if (!embedded) $("#conf-yes").addEventListener("click", async e => {
  const btn = e.currentTarget;
  btn.disabled = true; btn.textContent = "deleting";
  const list = [...net];
  const dimmed = new Set();
  let freed = 0, failed = 0;
  for (const f of list) {
    if (!f.dir) { failed++; continue; }
    try {
      await f.dir.removeEntry(f.name);
      f.dead = true; f.netted = false; freed += f.size;
      setState(f, 0);
      if (f.puff !== undefined) dimmed.add(f.puff);
      net.delete(f);
    } catch (err) { failed++; }
  }
  syncNet();
  btn.disabled = false; btn.textContent = "delete permanently";
  if (failed) {
    $("#conf-err").textContent = `${failed} could not be deleted · freed ${fmtBytes(freed)}`;
    setTimeout(() => { $("#confirm").hidden = true; }, 2200);
  } else {
    $("#confirm").hidden = true;
  }
  if (world) {
    for (const i of dimmed) lightPuff(world.haze, i);   // no glow outlives its fish
    world.bytes -= freed;
    const alive = world.files.filter(f => !f.dead).length;
    $("#s-files").textContent = fmtCount(alive);
    $("#s-size").textContent = fmtBytes(world.bytes);
  }
  say(`freed ${fmtBytes(freed)}`);
});

/* ============================================================ HUD */
const elYou = $("#you"), elYouT = elYou.querySelector("i"), elYouS = elYou.querySelector("s");
const elPlaceN = $("#place-n"), elPlaceS = $("#place-s");
const elCardD = $("#c-dir"), elCardN = $("#c-nm"), elCardF = $("#c-fn"), elCardA = $("#c-act");

/* The gauge is a ruler, drawn vertically, in bytes.

   This is the one place the new axis pays a dividend the old one could not:
   ages had to be labelled relatively ("3 years ago") because the column was
   fitted to the data and had no fixed marks. Sizes have canonical marks, so
   the water gets a real scale printed down the side of it -- and 1 GB is at
   the same place on every drive you will ever open. */
const MARKS = [0, 10, 13, 16, 18, 20, 23, 26, 28, 30, 33, 36, 38];
function fmtMark(lb) {
  const b = Math.pow(2, lb);
  if (b < 1024) return Math.round(b) + " B";
  const u = ["KB", "MB", "GB", "TB"]; let i = -1, v = b;
  while (v >= 1024 && i < 3) { v /= 1024; i++; }
  return (v < 10 ? +v.toFixed(1) : Math.round(v)) + " " + u[i];
}
function buildGauge() {
  const g = $("#gauge");
  [...g.querySelectorAll(".tick")].forEach(t => t.remove());
  let lastF = -1;
  for (const lb of MARKS) {
    if (lb < LB_LO - 0.4 || lb > LB_HI + 0.4) continue;
    const frac = clamp(-sizeToY(lb) / DEPTH, 0, 1);
    if (lastF >= 0 && frac - lastF < 0.085) continue;   // no stacked labels
    lastF = frac;
    const d = document.createElement("div");
    d.className = "tick";
    d.style.top = (frac * 100).toFixed(2) + "%";
    d.innerHTML = "<b>" + fmtMark(lb) + "</b>";
    g.appendChild(d);
  }
}

const PRE = ["Brass", "Dappled", "Salt", "Moon", "Bramble", "Pocket", "Rusted", "Velvet", "Paper",
  "Hollow", "Lantern", "Speckled", "Drowsy", "Copper", "Cobble", "Midnight", "Sunday", "Wobbly"];
/* the noun is the species, which the file's family and weight chose; the
   adjective is the hash, which is the individual */
const nounOf = f => {
  const n = ARCH[f.arch].nouns;
  return n[genusOf(f.kin, f.lb | 0, n.length)];
};
function fishName(f) {
  if (f.arch === GHOST_I) return "Ghost Minnow";
  return PRE[(f.hash >>> 13) % PRE.length] + " " + nounOf(f);
}

let sayUntil = 0;
function say(msg) { elPlaceS.textContent = msg; sayUntil = performance.now() + 2600; }

/* ============================================================ kelp talks
   A dialogue box, typed a letter at a time off the same clock the voice is
   scheduled on -- `beats()` says what one character costs in both places, so
   the text and the animalese cannot drift apart over a long line. */
const elIntro = $("#intro"), elTalkT = $("#talk-t"), elMore = $("#talk-more"),
  elChoice = $("#talk-choice"), elMute = $("#talk-mute");
const elWho = $("#who"), elWhoN = elWho.querySelector("b"), elWhoS = elWho.querySelector("s");

/* His script is one script. A seasonal line is an ordinary entry tagged with
   its season (and `eve` for the 31st), and `said` keeps the ones for today. */
const said = list => list.filter(l => inSeason(l) && (!l.eve || eve)).map(l => l.say || l);
const LINES = said([
  "oh! hello. i didn't hear you come along the dock.",
  "below us, your drive becomes an ocean.",
  "every file down there is a fish, and how deep it swims is how much it weighs.",
  "folders are places in the water. the same file is always the same fish.",
  "nothing you open leaves this machine. i only read the water, i never carry it.",
  { season: HALLOWEEN, say: "it's october, mind. the light gives out sooner down there this time of year." },
  { season: HALLOWEEN, eve: true,
    say: "and it's the eve. if something big goes by out in the fog, it isn't one of yours." },
  "so then. whose water are we swimming in today?",
]);
const TIPS = said([
  "still here. still wet.",
  "the deep ones are the heavy ones. mind the whale.",
  "net whatever you like. you can always let it all go again.",
  "a leviathan down there is only a very large file, you know.",
  "the colour is what a thing is. the depth is what it weighs.",
  "look at something and press space. i'll take you to it.",
  "the pale ones are the ones you haven't touched in years.",
  "if you want the big stuff, just keep going down.",
  "if you get lost, press f and come back up to me.",
  "see a little amber light, down in the dark? somebody lives by it. go and say hello.",
  { season: HALLOWEEN, say: "those lights in the deep are only eyes. heavy files, keeping watch." },
  { season: HALLOWEEN, say: "dark comes early in october. the files don't mind. i mind a little." },
  { season: HALLOWEEN,
    say: "if something passes out in the murk and your net can't find it, it wasn't a file. leave it be." },
  { season: HALLOWEEN, eve: true, say: "it's the eve. i'll keep the lamp lit till you're back up." },
]);
/* the shell's ambient pier gets one line, so the season's one wins */
const HELLO = said([
  "oh! hello. lovely day for a swim. i'll keep an eye on the dock.",
  { season: HALLOWEEN, say: "oh! hello. cold water this time of year. i'll keep the lamp lit on the dock." },
]);

let talkMode = null;                   // "intro" while he blocks, "chat" while he chats
let line = "", cursor = 0, shown = -1, lineDone = true, voice = null, charge = 0;
let lineIdx = 0, closeAt = 0, waveUntil = 0, lastChat = 0;
let pages = [], voiceOpt = undefined;    // a fish's lines, and its own voice
let talkFish = null;                      // who is talking, aimed or tapped
const elCatch = $("#talk-catch"), elLead = $("#talk-lead");
/* a fish and a researcher both talk in pages. A researcher's last one can be a
   question, and `reply` is who hears the answer */
const paged = () => talkMode === "fish" || talkMode === "resident";
let reply = null, whenSaid = null;
const asking = () => !!reply && lineDone && lineIdx === pages.length - 1;

/* the intro holds the camera still: drifting away from someone mid-sentence
   is the one thing a conversation cannot survive */
function held() { return embedded ? isBlocked() : talkMode === "intro"; }

function renderLine() {
  const n = Math.min(line.length, Math.max(0, Math.floor(cursor)));
  if (n === shown) return;
  shown = n;
  elTalkT.textContent = line.slice(0, n);
}
function startLine(txt) {
  line = txt; cursor = 0; shown = -1; lineDone = false; closeAt = 0; charge = 0;
  if (voice) voice.stop();
  voice = speak(txt, voiceOpt);
  elMore.hidden = true;
  elChoice.hidden = true;
  renderLine();
}
function endLine(cut) {
  cursor = line.length; lineDone = true; renderLine();
  if (cut && voice) { voice.stop(); voice = null; }
  if (talkMode === "chat") closeAt = performance.now() + 3200;
  else if (paged()) {
    if (lineIdx < pages.length - 1) elMore.hidden = false;
    else if (reply) elLead.hidden = false;
    else closeAt = performance.now() + 4500;
  } else if (lineIdx >= LINES.length - 1) {
    elChoice.hidden = false;
    waveUntil = performance.now() + 1100;
  } else elMore.hidden = false;
}
function advance() {
  const c = audio();                   // we are inside a real gesture right here
  if (!lineDone) {
    /* the first click of the session is what unlocks the speakers. Spend it
       on catching his voice up rather than on skipping the line he is in the
       middle of -- otherwise the one thing it costs you is hearing him. */
    if (c && c.state === "running" && !(voice && voice.on)) {
      if (voice) voice.stop();
      voice = speak(line.slice(Math.floor(cursor)), voiceOpt);
      if (voice.on) return;
    }
    endLine(true);
    return;
  }
  if (talkMode === "chat") { closeTalk(); return; }
  if (paged()) {
    if (lineIdx < pages.length - 1) startLine(pages[++lineIdx]); else if (!reply) closeTalk();
    return;
  }
  if (lineIdx < LINES.length - 1) { lineIdx++; startLine(LINES[lineIdx]); }
}
function closeTalk() {
  talkMode = null; talkFish = null; reply = null;
  elIntro.hidden = true; elCatch.hidden = true; elLead.hidden = true;
  body.classList.remove("talking", "chatting", "fishtalk");
  if (voice) { voice.stop(); voice = null; }
  if (voiceOpt) {                      // hand the nameplate back to kelp
    voiceOpt = undefined;
    elWhoN.textContent = "kelp"; elWhoS.textContent = "harbour otter";
    elWho.style.background = "";
  }
  lineDone = true; closeAt = 0;
  lastChat = performance.now();
  const said = whenSaid; whenSaid = null;
  said?.();
}
/* the framing: he has to clear the dialogue box, so a narrow window is
   answered by standing further back rather than by cropping him */
const guideBack = () =>
  6.9 * clamp(1.55 / Math.max(0.45, innerWidth / Math.max(1, innerHeight)), 1, 2.1);
function frameGuide() {
  cam.vel.set(0, 0, 0); glide = null;
  if (phase === "dock") {
    cam.depthT = cam.pos.y = DOCK_Y;
    player.root.visible = perspective === "third";
    updateChaseCamera(0, true);
    return;
  }
  cam.pos.set(guide.root.position.x, GUIDE_Y + 0.30, guide.root.position.z + guideBack());
  cam.depthT = cam.pos.y;
  cam.yaw = cam.yawT = 0;
  cam.pitch = cam.pitchT = 0.11;
  cam.eye.copy(cam.pos);                         // intro keeps its exact close framing
  chaseAnchor.copy(cam.pos); chaseArm.set(0, 0, 0);     // ...and the chase draws out from it
  player.root.visible = false;
}
/* `f` is the way home. It used to snap your depth to -18 and leave you
   wherever you were, which put you at the surface but rarely near him; now it
   is the same carry as everything else, and it ends looking him in the face. */
function toKelp() {
  if (!guide.root.visible) { cam.depthT = -18; return; }
  /* the berth belongs to the diver now; the chase camera supplies the old
     stand-back distance without putting the protagonist inside Kelp. */
  glideBerth(guide.root.position.x, GUIDE_Y + 0.30,
             guide.root.position.z + 3.2, 0, 0.11);
}
function openIntro(first) {
  if (embedded) return;
  talkMode = "intro";
  lineIdx = first ? 0 : LINES.length - 1;
  body.classList.add("talking");
  elIntro.hidden = false;
  guide.root.visible = true;
  guideMat.uniforms.uFade.value = 1;
  frameGuide();
  elPlaceN.textContent = "";
  elPlaceS.textContent = "";
  waveUntil = performance.now() + 2800;
  startLine(first ? LINES[0] : "hm. nothing in there but water. try another?");
}
function leaveIntro() {
  waveUntil = performance.now() + 1700;
  closeTalk();
  elPlaceN.textContent = phase === "dock" ? "the dock" : "the ocean";
}
/* swim back up to the raft and he says something, the way a villager does.
   Mid-dive the HUD stays put, so the box steps up out of the net bar's way
   rather than sitting on top of it. */
function chat(txt) {
  if (talkMode) return;
  talkMode = "chat";
  body.classList.add("chatting");
  elIntro.hidden = false;
  waveUntil = performance.now() + 1300;
  startLine(txt);
}

/* ============================================================ fish talk
   E on the fish in your sights and it says who it is. Facts only, worked out
   here from the scan -- its name, weight, school, age, and whether it has a
   twin -- so nothing about it leaves the machine, which is Kelp's promise.
   It borrows his box, under its own nameplate and its own voice: the heavier
   the file, the lower it speaks. */
const KIND = { image: "an image", video: "a video", audio: "a sound", code: "a code file",
  doc: "a document", archive: "an archive", other: "a file" };
const plate = {};
for (const F of FAMILIES) plate[F.key] = `hsl(${F.hue} ${F.sat}% 74%)`;
/* folders whose contents a tool writes back for you */
const REBUILT = [
  ["node_modules", "npm install puts me back"], [".next", "the next build puts me back"],
  ["__pycache__", "python writes me again"], ["DerivedData", "xcode builds me again"],
  [".gradle", "gradle fetches me again"], ["Pods", "pod install puts me back"],
  [".venv", "a fresh venv puts me back"],
];
const ord = n => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
function fishLines(f) {
  const school = world.files.filter(g => !g.dead && g.path === f.path);
  const heavier = school.filter(g => g.size > f.size).length;
  const twins = world.files.filter(g => g !== f && !g.dead && g.name === f.name && g.size === f.size).length;
  const share = world.bytes ? f.size / world.bytes : 0;
  const where = shownDir(f) || "the root";
  const out = [`i'm ${f.name}, ${KIND[f.fam]}. i weigh ${fmtBytes(f.size)}.` +
    (share >= 0.01 ? ` that's ${Math.round(share * 100)}% of all the water here.` : "")];
  if (school.length < 2) out.push(`i swim alone in ${where}.`);
  else {
    const n = school.length - 1;
    out.push(`i swim in ${where} with ${n} other${n === 1 ? "" : "s"}. ` + (heavier === 0
      ? "i'm the heaviest of us." : heavier === n ? "i'm the lightest of us."
      : `i'm the ${ord(heavier + 1)} heaviest.`));
  }
  let last = `i was last changed ${relAge(f.ageDays)}.`;
  if (twins) last += ` there ${twins === 1 ? "is one more of me" : `are ${twins} more of me`} down here, same name, same size.`;
  const seg = f.path.split("/");
  const re = REBUILT.find(([dir]) => seg.includes(dir));
  if (re) last += ` i live in ${re[0]}, so ${re[1]}.`;
  out.push(last);
  return out;
}
function talkToFish(f = aimed) {
  if (talkMode || !world || !f || f.dead) return;
  talkFish = f;
  elCatch.hidden = !options.onCatch;
  pages = fishLines(f); lineIdx = 0;
  voiceOpt = { pitch: clamp(Math.pow(2, (20 - Math.log2(f.size + 1)) / 12), 0.55, 1.7) };
  elWhoN.textContent = f.name;
  elWhoS.textContent = fishName(f).toLowerCase();
  elWho.style.background = plate[f.fam];
  talkMode = "fish";
  body.classList.add("chatting", "fishtalk");
  elIntro.hidden = false;
  startLine(pages[0]);
}

$("#catch-it").addEventListener("click", e => {
  e.stopPropagation();
  const f = talkFish;
  closeTalk();
  /* a fish from a real folder still has its file behind it, so the catch can
     be the fish that file always is; a demo fish has only its name and size */
  const read = f?.dir ? () => f.dir.getFileHandle(f.name).then(h => h.getFile())
    : f?.file ? () => Promise.resolve(f.file) : null;
  if (f && !f.dead) options.onCatch?.({ name: f.name, size: f.size, path: f.path, read });
});
$("#let-be").addEventListener("click", e => { e.stopPropagation(); closeTalk(); });

const syncMute = () => elMute.classList.toggle("off", !isOn());
elMute.addEventListener("click", e => {
  e.stopPropagation();
  setOn(!isOn());
  syncMute();
  if (!isOn()) { if (voice) { voice.stop(); voice = null; } return; }
  audio();
  if (!lineDone) { if (voice) voice.stop(); voice = speak(line.slice(Math.floor(cursor)), voiceOpt); }
});
syncMute();

addEventListener("pointerdown", e => {
  if (!talkMode || options.isBlocked?.() || ownsKeys(e)) return;
  if (embedded && !e.composedPath().includes(root)) return;
  advance();
});

/* ============================================================ the residents
   Every project has a researcher living beside it. Who they are, what they
   have found and every word they say is residents.mjs; how a dive with them is
   paced is guided-dive.mjs; the lantern, the station and the drawn diver are
   stations.mjs. This is only where they meet the water.

   What one of them remembers of your last visit is kept in this browser and
   nowhere else. The demo drive is nobody's, so nobody there remembers it. */
const shelf = (() => { try { return window.localStorage || null; } catch (e) { return null; } })();
const stations = createStations({ fishScene, waterScene: scene, floor: A_FLOOR, reducedMotion,
  uniforms: { uWater: { value: water }, uFog: fishMat.uniforms.uFog, uTime: guideMat.uniforms.uTime, ...night } });

/* move everyone in, once the fish are where they are going to be */
function settle(projects) {
  const cast = castOf(projects), spots = stationSpots(projects, { groundAt, ceiling: -8 });
  const folk = projects.map((project, i) => ({ who: cast[i], project, at: spots[i], find: null, visits: 0 }));
  stations.set(folk.map(({ who, project, at }) => ({ ...at, look: who.look, kind: mostly(project.files) })));
  return folk;
}
/* what a project is mostly made of, which is what its researcher works with */
function mostly(files) {
  const n = {};
  for (const f of files) n[f.fam] = (n[f.fam] || 0) + 1;
  return Object.keys(n).reduce((a, k) => n[k] > n[a] ? k : a);
}

/* the researcher you could speak to from here: close by, and in front of you */
const HAIL = 17;
let hailed = -1;
const toDiver = new Vector3();
function hail() {
  if (phase !== "ocean" || !world || tour) return -1;
  const i = stations.near(cam.pos.x, cam.pos.y, cam.pos.z, HAIL);
  if (i < 0) return -1;
  toDiver.copy(stations.diverAt(i)).sub(camera.position).normalize();
  return toDiver.dot(forwardOf(cam.yaw, cam.pitch)) > 0.75 ? i : -1;
}
/* whoever is in front of you: a person before a fish */
function talk(f = aimed) {
  if (hailed >= 0) meet(hailed); else talkToFish(f);
}

let host = -1;                    // whose station you are talking at
function speakAs({ who }, lines, { ask = null, then = null } = {}) {
  pages = lines; lineIdx = 0; reply = ask; whenSaid = then;
  voiceOpt = { pitch: who.voice.pitch };
  elWhoN.textContent = who.name.toLowerCase(); elWhoS.textContent = who.title;
  elWho.style.background = "";
  talkMode = "resident";
  body.classList.add("chatting", "fishtalk");
  elIntro.hidden = false;
  startLine(pages[0]);
}
function meet(i) {
  if (talkMode || !world || tour) return;
  const them = world.folk[i], { who, project } = them;
  clearInput();
  host = i;
  /* what is new is worked out once, at the first hello, and then remembered:
     talk to them twice in one dive and nothing has happened since */
  const first = !them.visits++;
  let news = null;
  if (first && world.memory) {
    news = recall(world.memory, project, Date.now());
    try { remember(world.memory, project, Date.now()); }
    catch (e) { console.warn(`${who.name} could not write today down`, e); }   // storage full or refused
  }
  if (!them.find || them.find.lead.dead) them.find = discover(project, news);
  /* every fish they looked after has been let go for good */
  if (!them.find) { speakAs(them, [`it's only me in ${project.name} now. i'll keep the lamp lit.`]); return; }
  speakAs(them, first ? greeting(who, project, news, them.find)
    : smalltalk(who, project, them.find, them.visits - 2), { ask: yes => {
    if (yes) beginTour(i); else speakAs(them, declined(who, project, them.find));
  } });
}
function answer(yes) {
  const ask = reply;
  closeTalk();
  ask(yes);
}
for (const [id, yes] of [["#lead-yes", true], ["#lead-no", false]])
  $(id).addEventListener("click", e => { e.stopPropagation(); if (asking()) answer(yes); });

/* --- being shown something ------------------------------------------------ */
let tour = null;                  // { i, dive, find, size, at, told }
/* where a discovery is right now. One animal is wherever it has swum to; a
   swarm is the middle of itself, in the folder where it is thickest */
const thick = ({ files, lead }) => files.filter(f => !f.dead && f.path === lead.path);
function findAt(find, out) {
  if (find.kind !== "swarm") return swimAt(find.lead, schoolPhase(find.lead), out);
  const shoal = thick(find);
  out.set(0, 0, 0);
  for (const f of shoal) { out.x += f.x; out.y += f.y; out.z += f.z; }
  return out.divideScalar(shoal.length);
}
function findSize(find, at) {
  const { kind, lead } = find, own = lead.scale * ARCH[lead.arch].stretch;
  if (kind === "family") return Math.max(2.5, own * 1.5);
  if (kind !== "swarm") return own;
  /* the middle half of the swarm: its stragglers are not what you came to see */
  const reach = thick(find).map(f => Math.hypot(f.x - at.x, f.y - at.y, f.z - at.z)).sort((a, b) => a - b);
  return clamp(reach[reach.length >> 1], 3, 16);
}
function beginTour(i) {
  const { find } = world.folk[i], at = findAt(find, new Vector3());
  const size = findSize(find, at);
  host = i;
  tour = { i, find, at, told: false, breath: 0, frame: null, dive: startDive({
    kind: find.kind, from: stations.diverAt(i), player: cam.pos, target: at, size,
    groundAt, reducedMotion }) };
  cast(find, at);
  glide = null;
  say("follow the light");
}
/* The fish you were brought to see. The mesh budget goes to whoever is nearest,
   and in a crowded sea that leaves a small discovery as a dot in the dark, so
   while a dive is on they are exempt: `starlit` fades them in over the swim
   down and out again after, and their dots stand aside meanwhile. */
const STARS = 400;
let stars = [], starlit = 0;
function cast(find, at) {
  dismiss();
  const far = f => Math.hypot(f.x - at.x, f.y - at.y, f.z - at.z);
  stars = (find.kind === "swarm" ? thick(find).sort((a, b) => far(a) - far(b))
    : [find.lead, ...find.files.filter(f => f !== find.lead && !f.dead)]).slice(0, STARS);
  for (const f of stars) { f.star = true; setState(f, 0); }
  nearAt = 0;
}
function dismiss() {
  for (const f of stars) { f.star = false; if (!f.dead) setState(f, f.netted ? 2 : 1); }
  stars = []; starlit = 0; nearAt = 0;
}
function stepStars(dt) {
  if (!stars.length) return;
  starlit = clamp(starlit + (tour ? dt : -dt), 0, 1);
  if (!tour && starlit === 0) dismiss();
}
/* the lights come back up on their own once there is no dive to hold them down */
function dropTour() { tour = null; host = -1; }
function breakOff() {
  if (talkMode) closeTalk();
  dropTour(); clearInput();
}
function tourKey(k) {
  if (k === "q") returnToDock(); else if (k === "e" || k === "escape") breakOff();
}
function stepTour(dt) {
  const { find, dive, i } = tour, them = world.folk[i];
  if (find.kind !== "swarm") findAt(find, tour.at);
  const f = tour.frame = stepDive(dive, dt, { target: tour.at, player: cam.pos });
  for (const cue of f.cues) sfx(cue);
  /* the trail you follow down: a breath or two a second, more when they are
     working for it */
  tour.breath += dt * (f.leader.pose === "swim" ? 4 : 1.2);
  if (tour.breath >= 1 || f.cues.includes("bubbles")) {
    tour.breath = 0;
    stations.bubble(f.leader.x, f.leader.y + 1, f.leader.z);
  }
  if (dt > 0) cam.vel.set(f.follow.x - cam.pos.x, f.follow.y - cam.pos.y, f.follow.z - cam.pos.z).divideScalar(dt);
  cam.pos.copy(f.follow); cam.depthT = f.follow.y;
  /* they turn your head for you, but gently: you can still look about */
  const pull = 1 - Math.exp(-dt * 2.4);
  cam.yaw = cam.yawT += (nearestYaw(f.look.yaw, cam.yawT) - cam.yawT) * pull;
  cam.pitch = cam.pitchT += (f.look.pitch - cam.pitchT) * pull;
  night.uLampPos.value.set(f.leader.x, f.leader.y, f.leader.z);
  night.uLampDir.value.set(f.aim.x - f.leader.x, f.aim.y - f.leader.y, f.aim.z - f.leader.z).normalize();
  if (find.kind === "swarm" && f.flood > 0) {       // a swarm blooms from inside
    night.uLampPos.value.copy(f.aim); night.uLampDir.value.set(0, 0, 0);
  }
  if (f.stage === "linger" && !tour.told) {
    tour.told = true;
    speakAs(them, reveal(them.who, them.project, find), { then: () => releaseDive(dive) });
  }
  if (f.stage === "done") {
    dropTour(); clearInput();
    host = i;                     // still theirs to talk with, wherever you both ended up
    speakAs(them, parting(them.who, them.project, find));
  }
}
/* the light follows the dive while there is one, and eases home when it ends */
function stepNight(dt) {
  const f = tour?.frame, k = f ? 1 : 1 - Math.exp(-dt * 1.8);
  for (const [u, v] of [[night.uHush, f?.hush], [night.uLampPow, f?.lamp], [night.uFloodPow, f?.flood]]) {
    u.value += ((v || 0) - u.value) * k;
    if (!f && u.value < 0.002) u.value = 0;
  }
  setUnderwaterHush(night.uHush.value);
}
/* in conversation you turn to face them, a little to one side, or the back of
   your own head is in the way */
function faceHost(dt) {
  const d = stations.diverAt(host), dx = d.x - cam.pos.x, dz = d.z - cam.pos.z, flat = Math.hypot(dx, dz);
  const pull = 1 - Math.exp(-dt * 3.2), aside = Math.asin(Math.min(0.6, 4.2 / Math.max(1, flat)));
  cam.yaw = cam.yawT += (nearestYaw(Math.atan2(-dx, -dz) + aside, cam.yawT) - cam.yawT) * pull;
  cam.pitch = cam.pitchT += (clamp((d.y - cam.pos.y) / Math.max(6, flat) * 0.6, -0.4, 0.4) - cam.pitchT) * pull;
}

/* ============================================================ picking
   Analytic, not a raycast. Raycasting the instanced meshes does not work here:
   three caches an InstancedMesh bounding sphere the first time it is asked,
   and ours are built empty (count 0) and then refilled every frame, so the
   cached sphere stays the empty marker and every ray early-outs.

   Testing the crosshair against each near fish directly is also cheaper -- a
   few hundred dot products instead of a quarter of a million triangles -- and
   far kinder to aim with, since a 0.2 unit fry is a pixel and a half.

   Two things make it feel like aiming rather than like fishing for a tooltip.
   The cone has a fixed angular grace on top of the animal's own size, so a
   mote is still a target you can hit; and whatever you already have is scored
   at a discount, so the label stops flickering between two fish in a shoal the
   instant your hand moves a pixel. Hysteresis is most of what "responsive"
   means for a picker. */
let aimed = null, aimAt = 0;
const fwd = new Vector3();
const AIM_GRACE = 0.016;     // radians of slack past the silhouette, ~1 degree
const AIM_STICK = 0.70;      // what the fish you are already on is scored at

function pick(dir = null, grace = AIM_GRACE) {
  if (!world) return null;
  if (dir) fwd.copy(dir); else fwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
  const ox = camera.position.x, oy = camera.position.y, oz = camera.position.z;
  let best = null, bestScore = Infinity;
  for (const f of nearSet) {
    if (f.dead || f.lod < 0.35) continue;            // not until it is mostly there
    const dx = f.px - ox, dy = f.py - oy, dz = f.pz - oz;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist < 1e-3 || dist > world.reach) continue;
    const along = (dx * fwd.x + dy * fwd.y + dz * fwd.z) / dist;
    if (along < 0.55) continue;                        // behind, or far off axis
    /* how far the crosshair sits from the animal, in world units, against how
       big the animal is: aiming stays honest at every size class */
    const perp = dist * Math.sqrt(Math.max(0, 1 - along * along));
    const reach = f.scale * 1.30 + dist * grace;
    if (perp > reach) continue;
    let score = dist * (0.35 + perp / reach);          // nearest and most centred
    if (f === aimed) score *= AIM_STICK;
    if (score < bestScore) { bestScore = score; best = f; }
  }
  return best;
}
/* a tap aims down the ray under the finger, with a fingertip's worth of slack
   (~3 degrees, about 30 px on a phone) instead of a cursor's */
const TAP_GRACE = 0.05;
function tapFish(e) {
  const rect = canvas.getBoundingClientRect();
  kelpPointer.set((e.clientX - rect.left) / rect.width * 2 - 1,
                  1 - (e.clientY - rect.top) / rect.height * 2);
  camera.updateWorldMatrix(true, false);
  kelpRay.setFromCamera(kelpPointer, camera);
  return pick(kelpRay.ray.direction, TAP_GRACE);
}
function updateCard() {
  body.classList.toggle("aimed", !!aimed);
  if (!aimed) return;
  /* the file first, whole: its folders, then its name. The species is what
     the file drew, so it goes underneath with the rest of the facts */
  const dir = shownDir(aimed);
  elCardD.textContent = dir;
  elCardN.textContent = aimed.name;
  elCardF.textContent = fishName(aimed) + "  ·  " + fmtBytes(aimed.size) + "  ·  " + relAge(aimed.ageDays);
  const inNet = net.has(aimed);
  elCardA.textContent = inNet ? "in the net · click to let it go" : "click to net it";
  $("#card").classList.toggle("netted", inNet);
}

/* ============================================================ the fog
   October, and not files. Now and then something enormous passes at the edge
   of what the murk lets you see: a cachalot's body or an oarfish's, straight
   out of the archetype kit, scaled past anything on any drive and drawn as a
   shadow in the water rather than as an animal.

   It lives in the water scene with the haze, not in the fish scene with the
   files, so nothing that reads a file can find it -- it is never in the near
   set, never under the crosshair, never in the net and never counted. And it
   keeps to the far, the slow and the rare. The pier's big animals once had to
   be thinned for reading as broken geometry, and a monster you can swim up to
   and clip through is a rendering bug, not dread: this one crosses your view
   between lurkNear and lurkFar, dissolves rather than lets you close on it,
   and never surfaces at all for anyone who has asked for less motion. */
const LURK_FORMS = ["cachalot", "oarfish"].map(k => ARCH.findIndex(a => a.key === k));
const LURK_VS = `
uniform float uTime;
varying float vY; varying vec3 vN, vV;
void main(){
  vec3 p = position;
  float beat = uTime * 0.45;${TAIL_BEAT}
  vY = position.y;
  vN = normalMatrix * normal;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
/* the water with the light taken out of it, a little more along the belly.
   Opaque and drawn before anything transparent, so it is graded against the
   clear colour it stands in front of -- which three converts to the screen's
   colour space, so this has to as well, or it is a black cutout rather than
   a shadow and fades into nothing exactly. */
const LURK_FS = `
precision mediump float;
uniform vec3 uWater; uniform float uShade;
varying float vY; varying vec3 vN, vV;
void main(){
  /* thinner where the body turns away, so the outline is murk, not a cut.
     Either face gives the same answer, which matters with no depth buffer. */
  float body = smoothstep(0.0, 0.7, abs(dot(normalize(vN), normalize(vV))));
  gl_FragColor = vec4(uWater * (1.0 - uShade * body * (0.86 - clamp(vY, -0.4, 0.4) * 0.3)), 1.0);
  #include <colorspace_fragment>
}`;
const lurker = TUNE.lurkEvery > 0 ? new Mesh(ARCH_GEO[LURK_FORMS[0]], new ShaderMaterial({
  vertexShader: LURK_VS, fragmentShader: LURK_FS, side: DoubleSide, depthWrite: false,
  uniforms: { uWater: { value: water }, uShade: { value: 0 }, uTime: { value: 0 } },
})) : null;
if (lurker) {
  lurker.name = "lurker";
  lurker.visible = false;
  lurker.frustumCulled = false;                // the tail beat outruns the bounds
  scene.add(lurker);
}
/* the one abroad; and when it last went quiet, and for how many lurkEverys.
   Kept as a fraction rather than a time, so lurkEvery tunes live. */
let lurk = null, calm = 0, wait = 0.5 + Math.random();
function retire(now) {
  lurk = null; calm = now; wait = 0.5 + Math.random();
  lurker.visible = false;
}

/* off to one side of where you are looking, below you, and crossing your
   view rather than coming down it */
function rise(now) {
  const side = Math.random() < 0.5 ? -1 : 1;
  const b = cam.yaw + side * (0.3 + Math.random() * 0.45);
  const d = lerp(TUNE.lurkNear, TUNE.lurkFar, Math.random());
  const from = new Vector3(cam.pos.x - Math.sin(b) * d,
    clamp(cam.pos.y - 25 - Math.random() * 70, -DEPTH - 40, -70),
    cam.pos.z - Math.cos(b) * d);
  const vel = new Vector3(Math.cos(b), 0, -Math.sin(b)).multiplyScalar(side * (5 + Math.random() * 3));
  lurker.geometry = ARCH_GEO[LURK_FORMS[(Math.random() * LURK_FORMS.length) | 0]];
  lurker.rotation.set(0, Math.atan2(vel.z, -vel.x), 0);   // the nose is -x
  lurker.scale.setScalar(44 + Math.random() * 14);
  lurk = { from, vel, born: now, life: 48 + Math.random() * 16 };
}
function stepLurker(now) {
  if (!lurker) return;
  if (phase !== "ocean" || !world || embedded || reducedMotion) {
    if (lurk) retire(now);
    lurker.visible = false;
    return;
  }
  if (!lurk) {
    if (now - calm < TUNE.lurkEvery * wait) return;
    rise(now);
  }
  const age = now - lurk.born;
  lurker.position.copy(lurk.from).addScaledVector(lurk.vel, age);
  const d = lurker.position.distanceTo(camera.position);
  if (age > lurk.life || d < TUNE.lurkNear * 0.7) { retire(now); return; }   // gone, or you went after it
  /* in slowly, out slowly, and thinner the nearer you get to it */
  const shade = smooth(0, 10, age) * (1 - smooth(lurk.life - 12, lurk.life, age)) *
    smooth(TUNE.lurkNear * 0.7, TUNE.lurkNear, d) * (1 - smooth(TUNE.lurkFar, TUNE.lurkFar * 1.5, d));
  lurker.visible = shade > 0.002;
  lurker.material.uniforms.uShade.value = shade * TUNE.lurkShade;
  lurker.material.uniforms.uTime.value = now;
}

/* A shared school clock keeps neighbours swimming together instead of slowly
   dissolving into independent circles, and the arc a creature turns on is its
   own body lengths across, so a leviathan's is very wide and very slow. */
const schoolPhase = f => lifeTime * f.school.speed + f.school.phase + (f.phase - f.school.phase) * 0.15;
function swimAt(f, ph, out) {
  const yaw = ph * 0.42, orb = f.scale * f.orbit;
  return out.set(f.x + Math.cos(yaw) * orb, f.y + Math.sin(ph * 1.7) * f.scale * f.bob, f.z + Math.sin(yaw) * orb);
}

/* ============================================================ loop */
const dummy = new Object3D();
const upload = (attr, n) => {
  if (attr.clearUpdateRanges) { attr.clearUpdateRanges(); attr.addUpdateRange(0, n); }
  attr.needsUpdate = true;
};
let W = 0, H = 0, last = performance.now(), t = 0, lifeTime = 0;
const dpr = Math.min(devicePixelRatio || 1, 2);
const ink = new Color();

function frame(nowMs) {
  requestAnimationFrame(frame);
  const elapsed = nowMs - last;
  const dt = Math.min(0.05, elapsed / 1000); last = nowMs; t += dt;
  if (!reducedMotion && !document.hidden && phase === "ocean") lifeTime += dt;
  const blocked = isBlocked();
  if (blocked && looking()) document.exitPointerLock();
  if (blocked) {
    clearInput();
    if (jump) jump.at += elapsed;
  }

  const w = innerWidth, h = innerHeight;
  if (w !== W || h !== H) {
    W = w; H = h;
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    for (const m of [pointMat, hazeMat, snowMat]) {
      m.uniforms.uH.value = h * 0.5; m.uniforms.uPx.value = dpr;
    }
    /* the fish target's pixel scale. The main app uses /460 for one fish that
       fills the frame; this runs slightly finer because the ocean shows a whole
       school at once and the ink dilates every silhouette by a texel -- too
       coarse and a school thirty metres out welds into one crust. */
    const PX = Math.max(2, Math.ceil(W * dpr / 560));
    const RW = Math.max(2, Math.round(W * dpr / PX));
    const RH = Math.max(2, Math.round(H * dpr / PX));
    fishRT.setSize(RW, RH);
    postMat.uniforms.uRT.value.set(RW, RH);
    const GPX = Math.max(1, Math.ceil(W * dpr / 1100));
    const GW = Math.max(2, Math.round(W * dpr / GPX));
    const GH = Math.max(2, Math.round(H * dpr / GPX));
    guideRT.setSize(GW, GH);
    guidePostMat.uniforms.uRT.value.set(GW, GH);
    if (!embedded && held()) frameGuide();    // standalone intro framing only
  }

  const k = 1 - Math.exp(-dt * TUNE.damp);
  /* the head is quick and the body is heavy. Damping them together is what
     made aiming feel like steering something with a rudder. */
  const kl = 1 - Math.exp(-dt * TUNE.lookDamp);
  /* a flicked drag keeps turning the head and eases out, like a globe you
     spun with a finger */
  if (fling && !blocked && phase !== "jump" && dragPointer === null) {
    cam.yawT -= fling * dt;
    fling *= Math.exp(-dt * TUNE.flingDecay);
    if (Math.abs(fling) < 0.03) fling = 0;
  }
  cam.yaw += (cam.yawT - cam.yaw) * kl;
  cam.pitch += (cam.pitchT - cam.pitch) * kl;

  let fx = 0, fz = 0, fy = 0;
  if (!blocked && phase !== "jump") {
    fx = moveX; fz = moveZ; fy = phase === "ocean" ? vertical : 0;
    if (keys.has("w")) fz += 1;
    if (keys.has("s")) fz -= 1;
    if (keys.has("a") || keys.has("arrowleft")) fx -= 1;
    if (keys.has("d") || keys.has("arrowright")) fx += 1;
    /* the arrows keep the deliberate axis underwater; on the dock they are
       simply alternate walking keys and cannot lift the player off the deck */
    if (phase === "ocean" && keys.has("arrowup")) fy += 1;
    if (phase === "ocean" && keys.has("arrowdown")) fy -= 1;
  }
  /* Sprint is the old top speed at once, then it builds for as long as it is
     held: 1x, 2.5x, 5x of boost at 0, half and all of surgeTime. Letting go,
     stopping, or leaving the water starts it over; the dock is too short. */
  const sprinting = keys.has("shift") || sprint;
  sprintHeld = sprinting && phase === "ocean" && (fx || fz || fy) ? sprintHeld + dt : 0;
  const ramp = Math.min(1, sprintHeld / TUNE.surgeTime);
  const boost = sprinting ? TUNE.boost * (1 + (TUNE.surge - 1) * ramp * (1 + ramp) / 2) : 1;

  const sinY = Math.sin(cam.yaw), cosY = Math.cos(cam.yaw);
  const cp = phase === "dock" ? 1 : Math.cos(cam.pitch);
  const want = new Vector3(
    -sinY * cp * fz + cosY * fx,
    phase === "dock" ? 0 : Math.sin(cam.pitch) * fz + fy * 0.8,
    -cosY * cp * fz - sinY * fx);
  if (want.lengthSq() > 1) want.normalize();          // diagonals are not faster
  want.multiplyScalar((phase === "dock" ? 2.8 : TUNE.swimSpeed) * boost);

  if (phase === "jump") {
    cam.vel.set(0, 0, 0);
    if (!blocked) stepJump(nowMs);
  } else if (tour) {
    /* led, not steered. The researcher's own lines do not stop the water, but
       a panel of the shell's does */
    if (!options.isBlocked?.()) stepTour(dt);
  } else {
    cam.vel.lerp(want, k);
    if (phase === "dock") {
      cam.pos.x += cam.vel.x * dt;
      cam.pos.z += cam.vel.z * dt;
      cam.pos.x = clamp(cam.pos.x, guide.root.position.x - DOCK_X, guide.root.position.x + DOCK_X);
      cam.pos.z = clamp(cam.pos.z, guide.root.position.z + DOCK_NEAR, guide.root.position.z + DOCK_FAR);
      cam.pos.y = cam.depthT = DOCK_Y;
      glide = null; wheelAt = 0;
    } else {
      /* --- being carried ------------------------------------------------- */
      if (glide) {
        if (nowMs > glide.until || (glide.f && glide.f.dead)) glide = null;
        else {
          let tx, ty, tz, ax, ay, az;
          if (glide.f) {
            const f = glide.f;
            ax = f.px === undefined ? f.x : f.px;
            ay = f.py === undefined ? f.y : f.py;
            az = f.pz === undefined ? f.z : f.pz;
            let dx = cam.pos.x - ax, dy = cam.pos.y - ay, dz = cam.pos.z - az;
            const d = Math.hypot(dx, dy, dz) || 1;
            const stand = Math.max(2.4, f.scale * TUNE.standoff);
            tx = ax + dx / d * stand; ty = ay + dy / d * stand; tz = az + dz / d * stand;
            cam.yawT = nearestYaw(Math.atan2(-(ax - cam.pos.x), -(az - cam.pos.z)), cam.yaw);
            cam.pitchT = clamp(Math.atan2(ay - cam.pos.y,
              Math.hypot(ax - cam.pos.x, az - cam.pos.z)), -1.22, 1.22);
          } else {
            tx = glide.p.x; ty = glide.p.y; tz = glide.p.z;
            cam.yawT = nearestYaw(glide.yaw, cam.yaw); cam.pitchT = glide.pitch;
          }
          const g = 1 - Math.exp(-dt / Math.max(0.05, TUNE.glideTime) * 2.6);
          cam.pos.x += (tx - cam.pos.x) * g;
          cam.pos.z += (tz - cam.pos.z) * g;
          cam.depthT = clamp(cam.depthT + (ty - cam.depthT) * g, bottomAt(cam.pos.x, cam.pos.z), -2);
          cam.vel.multiplyScalar(1 - g);
          if (Math.hypot(tx - cam.pos.x, ty - cam.pos.y, tz - cam.pos.z) < 0.8) glide = null;
        }
      }
      cam.pos.x += cam.vel.x * dt;
      cam.pos.z += cam.vel.z * dt;
      if (Math.abs(cam.vel.y) > 0.01) {
        cam.depthT = clamp(cam.depthT + cam.vel.y * dt, bottomAt(cam.pos.x, cam.pos.z), -2);
        wheelAt = 0;
      }
      if (wheelAt && nowMs - wheelAt > TUNE.settle * 1000) {
        cam.depthT = detent(cam.depthT); wheelAt = 0;
      }
      cam.pos.y += (cam.depthT - cam.pos.y) * (1 - Math.exp(-dt * 5.0));
      const rad = Math.hypot(cam.pos.x, cam.pos.z);
      const lim = (world ? world.radius : TUNE.lateral) * 1.9 + 200;
      if (rad > lim) { cam.pos.x *= lim / rad; cam.pos.z *= lim / rad; }
      /* the ground is solid: swim into a ledge and you ride up over it */
      const low = bottomAt(cam.pos.x, cam.pos.z);
      if (cam.pos.y < low) cam.pos.y = low;
      if (cam.depthT < low) cam.depthT = low;
    }
  }

  /* The same body walks upright, commits to the jump, then becomes the
     swimmer. Keeping one transform through all three phases is what prevents
     the transition from reading as a camera cut. */
  player.root.visible = perspective === "third" && (phase !== "ocean" || (!!world && (embedded || !held())));
  player.rod.visible = embedded && phase === "dock";
  player.root.scale.setScalar(diverSize());
  if (player.root.visible) {
    if (phase === "dock") {
      const moving = clamp(cam.vel.length() / 2.8, 0, 1);
      const step = Math.sin(t * 8.0) * moving;
      player.root.rotation.set(0, cam.yaw, 0);
      player.rig.position.y = PLAYER_FEET;
      player.rig.rotation.y = 0;
      player.armR.rotation.set(step * 0.45, 0, 0);
      player.armL.rotation.set(-step * 0.45, 0, 0);
      player.legR.rotation.x = -step * 0.38;
      player.legL.rotation.x = step * 0.38;
    } else if (phase === "jump") {
      const dive = clamp((DOCK_Y - cam.pos.y + 0.2) / 4.0, 0, 1);
      player.root.rotation.set(-Math.PI * 0.48 * dive, cam.yaw, 0);
      player.rig.position.y = PLAYER_FEET * (1 - dive);
      player.rig.rotation.y = 0;
      /* he enters the water in the crawl's glide pose, so the stroke picks up
         from it without a pop */
      player.stroke = player.kick = 0;
      player.armR.rotation.set(Math.PI * dive, 0, 0);
      player.armL.rotation.set(0, 0, 0);
      player.legR.rotation.x = player.legL.rotation.x = 0.1;
    } else {
      /* Front crawl. Each arm turns a full circle about the shoulder (rotation.x
         = PI is overhead, PI/2 points at the seabed, 0 at the hip, -PI/2 up
         over the back), the two arms half a cycle apart: one pulls under the
         body while the other recovers, swung out wide over the back. The body
         rolls toward whichever arm is pulling, and the legs flutter opposite
         each other three times per arm cycle (the six-beat kick). Phases are
         integrated, not t * rate, so a change of speed never jumps the pose.
         Coming to rest, the stroke runs on to the glide pose -- one arm
         reaching ahead, the other at the hip -- and holds there. */
      const moving = Math.max(clamp(cam.vel.length() / TUNE.swimSpeed, 0, 1), glide ? 0.55 : 0);
      const rate = 2.4 + moving * 2.6;
      if (moving > 0.12) player.stroke += dt * rate;
      else player.stroke = Math.min(player.stroke + dt * rate, Math.ceil(player.stroke / Math.PI - 1e-4) * Math.PI);
      player.stroke %= Math.PI * 4;
      player.kick += dt * (moving > 0.12 ? rate * 3 : 3.2);
      player.kick %= Math.PI * 2;
      const crawl = (arm, ph, side) => {
        arm.rotation.x = Math.PI - (ph % (Math.PI * 2));
        arm.rotation.z = side * (0.06 + 0.7 * Math.max(0, -Math.sin(ph)));
      };
      player.root.rotation.set(-Math.PI / 2 + cam.pitch * 0.88, cam.yaw, 0);
      player.rig.position.y = 0;
      player.rig.rotation.y = Math.sin(player.stroke) * 0.55;
      crawl(player.armR, player.stroke, 1);
      crawl(player.armL, player.stroke + Math.PI, -1);
      const flutter = Math.sin(player.kick) * (0.12 + 0.2 * moving);
      player.legR.rotation.x = 0.1 + flutter;
      player.legL.rotation.x = 0.1 - flutter;
    }
  }

  stepNight(dt);
  stepStars(dt);
  if (talkMode === "resident" && !tour && host >= 0) faceHost(dt);
  hailed = hail();
  syncAction();
  if (embedded || !held()) updateChaseCamera(dt, false);
  camera.position.copy(cam.eye);
  camera.rotation.set(0, 0, 0);
  camera.rotateY(cam.yaw);
  camera.rotateX(cam.pitch);
  camera.updateMatrixWorld();

  const underwater = camera.position.y < 0.5;
  water.copy(waterAt(cam.pos.y)).multiplyScalar(1 - 0.95 * night.uHush.value);
  const fog = lerp(TUNE.fogNear, TUNE.fogDeep, clamp(-cam.pos.y / DEPTH, 0, 1));
  fishMat.uniforms.uFog.value = fog;
  fishMat.uniforms.uFogBig.value = TUNE.fogBig;
  fishMat.uniforms.uTime.value = lifeTime;
  fishMat.uniforms.uGlow.value = TUNE.glow;
  fishMat.uniforms.uDark.value = DEPTH * TUNE.darkAt;
  if (vegetation) {
    vegetation.visible = phase === "ocean" && underwater;
    vegetation.material.uniforms.uTime.value = lifeTime;
    vegetation.material.uniforms.uFog.value = fog;
  }
  /* the ink is graded to the water rather than fixed black, or it goes from a
     hard cartoon line at the surface to invisible in the abyss */
  ink.setRGB(0.030 + water.r * 0.22, 0.048 + water.g * 0.22, 0.062 + water.b * 0.22);
  postMat.uniforms.uInk.value.copy(ink);
  guidePostMat.uniforms.uInk.value.copy(ink);
  surfMat.uniforms.uTime.value = t;
  surfMat.uniforms.uWater.value.copy(water).lerp(new Color(0x2f89a8), 0.5);
  for (const m of rayMats) m.uniforms.uTime.value = t;

  showSeabed(underwater);
  if (underwater) {
    placeSeabed(camera.position.x, camera.position.z);
    /* the murk on the way down to the floor is the deep water's, not the
       surface's: from the top you should barely make out the bottom */
    seabedU.uFog.value = lerp(fog, TUNE.fogDeep, 0.6);
  }
  snow.visible = phase === "ocean";
  if (snow.visible) {
    const a = snow.geometry.attributes.position;
    for (let i = 0; i < TUNE.snow; i++) {
      let y = snowPos[i * 3 + 1] - dt * 1.4;
      if (y < -45) y += 90;
      snowPos[i * 3 + 1] = y;
      a.array[i * 3] = snowPos[i * 3] + cam.pos.x;
      a.array[i * 3 + 1] = y + cam.pos.y;
      a.array[i * 3 + 2] = snowPos[i * 3 + 2] + cam.pos.z;
    }
    a.needsUpdate = true;
  }
  stepLurker(lifeTime);
  if (world) {
    stations.update({ camera, dt, t, visible: phase === "ocean", player: cam.pos,
      leaderIndex: tour ? tour.i : -1, leader: tour?.frame?.leader,
      talking: talkMode === "resident" ? host : -1,
      mouth: lineDone || line[Math.floor(cursor)] === " " ? 0 : Math.sin(clamp(charge, 0, 1) * Math.PI) });
  }

  /* --- the dithered actors ---------------------------------------------- */
  guideMat.uniforms.uTime.value = t;
  guideMat.uniforms.uFog.value = fog;
  if (guide.root.visible) {
    const underwater = phase === "ocean" || (phase === "jump" && jump && jump.splashed);
    if (underwater && !embedded) {
      /* two swells at unrelated periods, so the underwater berth never
         obviously loops; above water it is a fixed dock, not a raft. */
      guide.root.position.y = GUIDE_Y + Math.sin(t * 0.8) * 0.055 + Math.sin(t * 1.37) * 0.025;
      guide.root.rotation.z = Math.sin(t * 0.61) * 0.012;
      guide.root.rotation.x = Math.sin(t * 0.83 + 1.1) * 0.010;
    } else {
      guide.root.position.y = DOCK_Y;
      guide.root.rotation.x = guide.root.rotation.z = 0;
    }
    guideMat.uniforms.uDeck.value = guide.root.position.y;
    const saying = !!talkMode && !lineDone;
    guide.head.rotation.x = saying ? Math.sin(t * 9.5) * 0.05 : Math.sin(t * 0.9) * 0.02;
    guide.head.rotation.y = saying ? Math.sin(t * 3.1) * 0.07 : Math.sin(t * 0.55) * 0.11;
    /* the jaw runs off the same animalese cadence the voice does, which is
       what stops him looking dubbed -- literally the same clock: `charge` is
       how far through the current character both the typewriter and the
       scheduler are, so the mouth opens once per letter and shuts on a space */
    const ch = line[Math.min(line.length - 1, Math.floor(cursor))] || " ";
    const voiced = saying && /[a-z]/i.test(ch);
    const flap = saying
      ? (voiced ? 0.42 + Math.sin(clamp(charge, 0, 1) * Math.PI) * 1.85 : 0.30)
      : 0.4;
    guide.mouth.scale.set(1, flap, saying ? 1.3 : 1);
    const idle = 0.13 + Math.sin(t * 1.1) * 0.06;
    const want = nowMs < waveUntil ? 2.16 + Math.sin(t * 9) * 0.34 : idle;
    guide.armR.rotation.z += (want - guide.armR.rotation.z) * (1 - Math.exp(-dt * 9));
    guide.armL.rotation.z = -(0.13 + Math.sin(t * 1.1 + 2) * 0.06);
  }
  if (talkMode && !lineDone) {
    /* charge the typewriter in beats, not characters: a full stop is worth
       three and a half of them in the voice, so it has to be worth three and
       a half here too */
    charge += dt / Math.max(0.008, SND.voice.step);
    while (cursor < line.length) {
      const cost = beats(line[cursor]);
      if (charge < cost) break;
      charge -= cost; cursor++;
    }
    renderLine();
    if (cursor >= line.length) endLine(false);
  }
  if ((talkMode === "chat" || paged()) && lineDone && closeAt && nowMs > closeAt) closeTalk();
  /* come back up to the raft and he has something to say, the way a villager
     does when you stand next to one */
  if (!embedded && phase === "ocean" && world && !talkMode && !tour && guide.root.visible && nowMs - lastChat > 20000 &&
      cam.pos.distanceTo(guide.root.position) < 15) {
    chat(TIPS[(Math.random() * TIPS.length) | 0]);
  }

  if (world && phase === "ocean") {
    if (nowMs - nearAt > 130 || camera.position.distanceTo(nearFrom) > TUNE.meshSlack * 0.5) {
      nearAt = nowMs; rebuildNear();
    }
    world.cut = easeCut(world.cut, world.cutT, dt);
    world.cutBig = easeCut(world.cutBig, world.cutBigT, dt);
    pointMat.uniforms.uCut.value = world.cut;
    pointMat.uniforms.uCutBig.value = world.cutBig;
    const counts = new Array(ARCH.length).fill(0);
    for (const m of world.insts) m.userData.ids.fill(-1);
    const P = camera.position;
    for (const f of nearSet) {
      const d = Math.hypot(f.x - P.x, f.y - P.y, f.z - P.z);
      f.lod = meshLod(d, f, f.scale >= TUNE.bigFrom ? world.cutBig : world.cut);
      if (f.star) f.lod = Math.max(f.lod, starlit);
      if (f.lod <= 0) continue;
      const mesh = world.insts[f.arch];
      const i = counts[f.arch];
      if (i >= CAP) { f.lod = 0; continue; }
      const ph = schoolPhase(f), yaw = ph * 0.42;
      swimAt(f, ph, dummy.position);
      /* Small fish yield gently; whales keep their course. Bounded offsets
         preserve the file layout and its existing spatial hash. */
      if (!reducedMotion && f.scale < TUNE.bigFrom && !f.netted) {
        const dx = dummy.position.x - cam.pos.x, dz = dummy.position.z - cam.pos.z;
        const distance = Math.hypot(dx, dummy.position.y - cam.pos.y, dz);
        const push = Math.pow(Math.max(0, 1 - distance / (5 + f.scale)), 2) * 3;
        const horizontal = Math.hypot(dx, dz);
        dummy.position.x += (horizontal > 0.001 ? dx / horizontal : Math.cos(f.phase)) * push;
        dummy.position.z += (horizontal > 0.001 ? dz / horizontal : Math.sin(f.phase)) * push;
      }
      dummy.rotation.set(0, -yaw + Math.PI / 2, Math.sin(ph * 2.4) * f.roll);
      dummy.scale.set(f.scale * f.sx, f.scale * f.sy, f.scale * f.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      /* where it actually is this frame, so the crosshair aims at the animal
         rather than at where it would be if it never swam */
      f.px = dummy.position.x; f.py = dummy.position.y; f.pz = dummy.position.z;
      const T = mesh.userData.tint, Q = mesh.userData.pat;
      if (f.netted) { T[i * 3] = 0.92; T[i * 3 + 1] = 0.98; T[i * 3 + 2] = 0.95; }
      else { T[i * 3] = f.cr; T[i * 3 + 1] = f.cg; T[i * 3 + 2] = f.cb; }
      Q[i * 2] = f.netted ? 0 : f.pat; Q[i * 2 + 1] = f.patF;
      mesh.userData.lod[i] = f.lod;
      mesh.userData.ids[i] = f.index;
      counts[f.arch] = i + 1;
    }
    /* the buffers are budget-sized but usually mostly empty, so upload only the
       prefix actually written -- otherwise fifteen archetypes cost 1.8 MB a
       frame to say nothing */
    world.insts.forEach((m, i) => {
      const n = counts[i];
      m.count = n;
      if (!n) return;
      upload(m.instanceMatrix, n * 16);
      upload(m.geometry.attributes.tint, n * 3);
      upload(m.geometry.attributes.pat, n * 2);
      upload(m.geometry.attributes.lod, n);
    });
  } else {
    pointMat.uniforms.uCut.value = pointMat.uniforms.uCutBig.value = 0;
  }
  pointMat.uniforms.uTime.value = lifeTime;

  const depthPct = clamp(-cam.pos.y / DEPTH, 0, 1);
  elYou.style.top = (depthPct * 100).toFixed(2) + "%";
  /* what the water weighs at this depth. Metres stay the small grey line,
     because metres are the fiction and the byte is the truth. */
  elYouT.textContent = fmtMark(yToSize(cam.pos.y));
  elYouS.textContent = Math.round(-cam.pos.y) + " m";

  if (phase === "ocean" && world && nowMs > sayUntil) {
    /* "where am I" is the SMALLEST circle you are standing inside, not the
       nearest edge -- ranking by (distance - radius) hands it to whichever
       circle is biggest, which is always the root, which is why this used to
       say "the root" no matter where you swam. Outside everything, fall back
       to the nearest edge so it still points at something. */
    let bestP = null, bestR = Infinity, nearP = null, nearD = 1e9;
    for (const p of world.places) {
      if (!p.files.length) continue;
      const d = Math.hypot(p.cx - cam.pos.x, p.cz - cam.pos.z);
      if (d < p.r && p.r < bestR) { bestR = p.r; bestP = p; }
      if (d - p.r < nearD) { nearD = d - p.r; nearP = p; }
    }
    const inside = !!bestP;
    bestP = bestP || nearP;
    if (bestP) {
      elPlaceN.textContent = inside ? (bestP.name || "the root") : "—";
      elPlaceS.textContent = inside
        ? fmtCount(bestP.files.length) + " files · " +
          fmtBytes(bestP.files.reduce((a, f) => a + f.size, 0))
        : "open water";
    }
  }

  if (phase === "dock" && looking() && nearKelp()) {
    if (nowMs - kelpAimAt > 45) { kelpAimAt = nowMs; kelpAimed = hitKelp(null); }
  } else kelpAimed = false;
  /* embedded, only a held cursor has a crosshair to aim with; fingers tap */
  const aiming = phase === "ocean" && (!embedded || looking());
  if (aiming && nowMs - aimAt > 45) {
    aimAt = nowMs; aimed = pick(); updateCard();
  } else if (!aiming && aimed) {
    aimed = null; updateCard();
  }

  /* 1. the animals, alone, at PX-to-one with their own depth buffer, so they
        still occlude each other */
  const anyFish = phase === "ocean" && (!!world && (nearSet.length > 0 || world.folk.length > 0) || vegetation?.visible);
  const showGuide = guide.root.visible || player.root.visible;
  if (anyFish) {
    renderer.setRenderTarget(fishRT);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    if (underwater) renderer.render(ceiling, camera);
    renderer.render(fishScene, camera);
  }
  if (showGuide) {                             // Kelp and the diver, at a finer grain
    renderer.setRenderTarget(guideRT);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    if (underwater) renderer.render(ceiling, camera);
    renderer.render(guideScene, camera);
  }
  /* 2. the water, full res, untouched */
  renderer.setRenderTarget(null);
  renderer.setClearColor(underwater ? water : 0x72aebb, embedded && !underwater ? 0 : 1);
  renderer.clear();
  if (!embedded || underwater) renderer.render(scene, camera);
  /* 3. dither + ink, upscaled nearest, over the top */
  if (anyFish) renderer.render(postScene, postCam);
  if (showGuide) renderer.render(guidePostScene, postCam);
  options.onFrame?.({ camera, phase, depth: Math.max(0, -cam.pos.y), floor: DEPTH + 60, zones, underwater, perspective, looking: looking() });
}

/* ============================================================ entry */
const elScan = $("#scan");
function progress(n, path) {
  $("#scan-n").textContent = fmtCount(n);
  $("#scan-now").textContent = path;
  $("#scan-fill").style.width = Math.min(100, (n / 40000) * 100).toFixed(1) + "%";
}

async function openReal() {
  if (embedded) return;
  if (canPick) {
    let root;
    try {
      root = await showDirectoryPicker({ mode: "readwrite" });
    } catch (e) { return; }                       // user cancelled
    try {
      const perm = await root.queryPermission({ mode: "readwrite" });
      canDelete = perm === "granted" ||
        (await root.requestPermission({ mode: "readwrite" })) === "granted";
    } catch (e) { canDelete = false; }
    leaveIntro(); elScan.hidden = false;
    /* setTimeout, not rAF: rAF never fires in a background tab, so a scan
       started and then tabbed away from would hang forever */
    await new Promise(r => setTimeout(r, 30));
    const { files, repos } = await scanHandle(root, progress);
    elScan.hidden = true;
    if (!files.length) { openIntro(false); return; }
    buildWorld(files, root.name, root.name + "/", repos);
    say(phase === "dock" ? "the water is ready · walk to the edge"
      : (canDelete ? "net a fish, then let it go for good" : "read only · nothing can be deleted"));
  } else {
    $("#dirinput").click();
  }
}

if (!embedded) $("#open-real").addEventListener("click", openReal);
if (!embedded) $("#open-demo").addEventListener("click", () => {
  leaveIntro();
  canDelete = false;
  buildWorld(buildDemo(), "demo drive", "", DEMO_REPOS, null);
  if (phase === "dock") say("the water is ready · walk to the edge");
});

/* the everywhere-else path: no handles, so no deleting, but it is fast */
if (!embedded) {
  const inp = document.createElement("input");
  inp.type = "file"; inp.id = "dirinput"; inp.hidden = true;
  inp.webkitdirectory = true; inp.multiple = true;
  (root.host ? root : body).appendChild(inp);
  inp.addEventListener("change", async () => {
    if (!inp.files || !inp.files.length) return;
    leaveIntro(); elScan.hidden = false;
    /* setTimeout, not rAF: rAF never fires in a background tab, so a scan
       started and then tabbed away from would hang forever */
    await new Promise(r => setTimeout(r, 30));
    const { files, repos } = await scanFileList(inp.files, progress);
    const label = (inp.files[0].webkitRelativePath || "").split("/")[0] || "folder";
    elScan.hidden = true;
    canDelete = false;
    inp.value = "";
    if (!files.length) { openIntro(false); return; }
    buildWorld(files, label, "", repos);
    say(phase === "dock" ? "the water is ready · walk to the edge"
      : "read only · this browser cannot delete");
  });
}

/* live handle: tweak TUNE in the console, or fly the camera somewhere. */
/* pick and camera are exposed so aiming can be tested without depending on the
   rAF cadence -- headless browsers run a handful of frames, which is not
   enough for the picker's own timer to ever fire */
if (!embedded) window.ocean = {
  TUNE, cam, camera, player, updateChaseCamera, get world() { return world; },
  get phase() { return phase; }, buildWorld, buildDemo, beginJump,
  ARCH, net, syncNet, pick, guide, openIntro, advance, get line() { return line; },
  stations, meet, answer, get tour() { return tour; },
  SEASONAL, get lurker() { return lurker; }, lurk: () => lurker && rise(lifeTime),
};

/* ============================================================ which water
   Embedded, the sea under the dock is empty until the player says what goes
   in it: their own folder, or the demo drive. The shell asks (options.onDive),
   loads one of these, then calls dive(). A folder is opened read-only -- the
   game has no net, so it never asks for the right to delete anything. */
let drive = null;                 // what the built world is: { kind, label, count }
function loadDemo() {
  if (drive?.kind !== "demo") {
    const built = buildWorld(buildDemo(), "demo drive", "", DEMO_REPOS, null);
    drive = { kind: "demo", label: "demo drive", count: built.files.length };
  }
  return drive;
}
let folderInput = null, folderPicked = null;
function pickFileList() {
  if (!folderInput) {
    folderInput = document.createElement("input");
    folderInput.type = "file"; folderInput.hidden = true;
    folderInput.webkitdirectory = true; folderInput.multiple = true;
    root.appendChild(folderInput);
    folderInput.addEventListener("change", () => folderPicked?.([...folderInput.files]));
    folderInput.addEventListener("cancel", () => folderPicked?.([]));
  }
  return new Promise(resolve => {
    folderPicked = list => { folderPicked = null; folderInput.value = ""; resolve(list); };
    folderInput.click();
  });
}
/* resolves null when the picker is cancelled, a drive with count 0 when the
   folder had nothing in it (and the old water is left alone), or the new drive */
async function loadFolder(onScan) {
  let files, repos, label, prefix = "";
  if (canPick) {
    let dir;
    try { dir = await showDirectoryPicker({ mode: "read" }); }
    catch (e) { if (e.name === "AbortError") return null; throw e; }
    label = dir.name; prefix = dir.name + "/";
    onScan(0, label);
    ({ files, repos } = await scanHandle(dir, onScan));
  } else {
    const list = await pickFileList();
    if (!list.length) return null;
    label = (list[0].webkitRelativePath || "").split("/")[0] || "your files";
    onScan(list.length, label);
    await new Promise(r => setTimeout(r, 30));     // let the count paint before the layout
    ({ files, repos } = await scanFileList(list, onScan));
  }
  if (!files.length) return { kind: "folder", label, count: 0 };
  canDelete = false;
  buildWorld(files, label, prefix, repos);
  return drive = { kind: "folder", label, count: files.length };
}

if (AUTO_DEMO) buildWorld(buildDemo(), "demo drive", "", DEMO_REPOS, null);
else stageDock();
requestAnimationFrame(frame);
return {
  cam, camera, player, guide,
  get phase() { return phase; }, get perspective() { return perspective; },
  get drive() { return drive; }, loadDemo, loadFolder, dive,
  beginJump, returnToDock, clearInput, setMove, setVertical, greetKelp,
  get sprinting() { return sprint || keys.has("shift"); },
};
}
