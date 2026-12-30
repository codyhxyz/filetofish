/* residents -- who lives beside each project, what they have found in it, what
   they remember of you, and where in the water their lamp hangs.

   Pure: files in, plain data out. No clock, no DOM, no three. What a resident
   says is in resident-lines.mjs. */
import { seedOf, extOf, TEMPERAMENTS } from "./resident-lines.mjs";
import { stepOf } from "./taxonomy.mjs";
export { greeting, declined, reveal, parting, smalltalk } from "./resident-lines.mjs";

const DAY = 86400000;
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const parentOf = path => path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
const lastOf = path => path.slice(path.lastIndexOf("/") + 1);

/* ============================================================ projects */
const MANIFESTS = new Set(["package.json", "deno.json", "Cargo.toml", "pyproject.toml", "setup.py",
  "requirements.txt", "go.mod", "Gemfile", "Package.swift", "pom.xml", "build.gradle", "build.gradle.kts",
  "composer.json", "pubspec.yaml", "mix.exs", "CMakeLists.txt", "project.godot"]);
const MANIFEST_EXT = /\.(csproj|sln|cabal|gemspec|uproject)$/;
/* an .xcodeproj is a folder, so it is never a file's name, only in its path */
const XCODE = /(?:^|\/)[^/]+\.xcodeproj(?=\/|$)/;

export function findProjects(files, { repos, label }) {
  const roots = new Set(repos), claims = new Set(), paths = new Set();
  for (const f of files) {
    if (MANIFESTS.has(f.name) || MANIFEST_EXT.test(f.name)) claims.add(f.path);
    if (paths.has(f.path)) continue;
    paths.add(f.path);
    const at = f.path.search(XCODE);
    if (at >= 0) claims.add(f.path.slice(0, at));
  }
  /* the root a folder answers to, remembered: 250,000 files share few folders */
  const known = new Map();
  const rootOf = path => {
    let r = known.get(path);
    if (r === undefined) {
      r = roots.has(path) ? path : path === "" ? null : rootOf(parentOf(path));
      known.set(path, r);
    }
    return r;
  };
  /* A manifest inside a project is a package of it. Shallowest first, so a
     monorepo's own manifest is standing before its packages are asked about;
     and memory is only kept once every root is known. */
  const depth = p => p === "" ? 0 : p.split("/").length;
  for (const path of [...claims].sort((a, b) => depth(a) - depth(b))) {
    if (rootOf(path) === null) roots.add(path);
    known.clear();
  }

  const byRoot = new Map();
  for (const f of files) {
    const root = rootOf(f.path);
    if (root === null) continue;
    let p = byRoot.get(root);
    if (!p) byRoot.set(root, p = { key: "", name: root === "" ? label : lastOf(root), path: root, files: [], bytes: 0 });
    p.files.push(f); p.bytes += f.size;
  }
  if (!byRoot.size && files.length)
    byRoot.set("", { key: "", name: label, path: "", files: [...files], bytes: files.reduce((a, f) => a + f.size, 0) });

  /* A key is as much of the path as it takes to be the only one, counted from
     the end, so opening a folder further up does not make a new person. */
  const projects = [...byRoot.values()];
  let clash = projects.map(p => ({ p, parts: p.path === "" ? [label] : [label, ...p.path.split("/")] }));
  for (let n = 1; clash.length; n++) {
    const seen = new Map();
    for (const c of clash) {
      c.p.key = c.parts.slice(-n).join("/");
      seen.set(c.p.key, (seen.get(c.p.key) || 0) + 1);
    }
    clash = clash.filter(c => seen.get(c.p.key) > 1 && c.parts.length > n);
  }
  return projects;
}

/* ============================================================ who they are */
const GIVEN = ("Marlow Wren Odette Bramwell Isolde Tobias Juniper Caspian Maren Fennel Orla Silas Pearl Anselm " +
  "Linnea Rufus Tamsin Alder Briony Corin Delphine Ember Finch Greta Hollis Imogen Jory Kerensa Lorcan Mabel " +
  "Nerys Osric Petra Quill Rowan Saffron Thea Ursa Vesper Wilf Yarrow Zennor Ada Barnaby Clementine Dashiell " +
  "Elowen Florian Gwen Hester Ivo Jessamy Kit Lowen Merryn Ned Olwen Piran Quentin Roswitha Sorrel Teasel Una " +
  "Verity Winnow Xanthe Ysolde Zeno Alma Bertil Cosmo Dorrit Edda Fergus Goldie Hamish Inga Jonquil Keir Lark " +
  "Morwenna Nils Ottoline Percival Rhoda Sten Tove Ulla Viola Walter Agnes Bodil Cedric Dagny Ernest Freya " +
  "Gideon Hattie Ines Jasper Kaia Ludo Minnow Nell Oskar Posy Ragna Selwyn Tilda Umber Vita Wendell Astrid " +
  "Basil Cleo Dot Eskil Fern Gunnar Hazel Ilse Jarvis Karin Leopold Magnus Noor Opal Pim Ravi Signe Teodor " +
  "Ume Vikram Willa Amara Bao Chidi Daria Emeka Farida Goran Haruki Imani Jun Kavya Leila Mateo Nadia Omar " +
  "Paloma Quinn Rosa Soren Tariq Uri Valentina Wambui Yuki Zora").split(" ");
const FAMILY = ("Tidewell Penrose Holm Sounding Ashby Brack Calder Dunmore Eddy Fairlead Garrow Halyard Inch Jessop " +
  "Kelso Lantern Moorcock Nance Oakum Pascoe Quayle Reeve Saltmarsh Trevanion Underhill Voss Wharram Yelland " +
  "Bowline Carrick Drift Ebbing Foss Gannet Harbord Isbister Jetty Kittiwake Lund Mizzen Nordahl Osprey " +
  "Pilchard Rudder Skerry Thole Upwell Vane Whitlock Anchorage Bell Cove Dory Estuary Firth Grapnel").split(" ");
const TITLES = ["deepwater researcher", "reef surveyor", "current reader", "tidal archivist", "lantern keeper",
  "shoal cartographer", "benthic naturalist", "keeper of soundings", "resident naturalist", "night-water observer",
  "field researcher", "student of quiet water", "abyssal botanist", "marine listener", "drift ecologist"];
/* a temperament has a register: nobody storied is a soprano */
const PITCH = { hushed: [0.85, 1.12], eager: [1.18, 1.5], precise: [0.95, 1.22], wry: [0.76, 1.02],
  storied: [0.7, 0.9], shy: [1.1, 1.42] };

const roll = (key, salt) => seedOf(key + "|" + salt) / 4294967296;
const from = (list, key, salt) => list[roll(key, salt) * list.length | 0];

export function identityOf(key) {
  const temperament = from(TEMPERAMENTS, key, "temperament"), [lo, hi] = PITCH[temperament];
  return {
    key, temperament,
    name: from(GIVEN, key, "given"), title: from(TITLES, key, "title"),
    voice: { pitch: lo + (hi - lo) * roll(key, "pitch") },
    look: { suit: roll(key, "suit"), helmet: roll(key, "helmet"), eyes: roll(key, "eyes"), charm: roll(key, "charm") },
  };
}

/* Two Marlows on one drive are introduced the way two Marlows anywhere are: by
   their full names, and then with the initial. Both were always theirs, so
   nobody is a different person for having a namesake. */
export function castOf(projects) {
  const cast = projects.map(p => identityOf(p.key));
  const fuller = [
    w => `${w.name} ${from(FAMILY, w.key, "family")}`,
    w => w.name.replace(" ", ` ${"ABCDEFGHJKLMNOPRSTVW"[roll(w.key, "initial") * 20 | 0]}. `),
  ];
  for (const more of fuller) {
    const count = new Map();
    for (const w of cast) count.set(w.name, (count.get(w.name) || 0) + 1);
    for (const w of cast) if (count.get(w.name) > 1) w.name = more(w);
  }
  return cast;
}

/* ============================================================ memory
   One entry per project: when you came, what it weighed, and a 24-bit mark for
   every file, four characters each. A whole 250,000-file drive is a megabyte
   of localStorage. A new file has at most a 1.5% chance of sharing its mark
   with an old one there, and then it goes unannounced: they miss a fish now
   and then, but never invent one. */
const VERSION = 1;
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const shelf = project => "filetofish.resident." + project.key;
/* measured from the project's own folder, so the memory holds whichever folder
   above it was opened */
const markOf = (project, f) =>
  seedOf(f.path.slice(project.path === "" ? 0 : project.path.length + 1) + "/" + f.name) >>> 8;
const spell = m => B64[m >>> 18] + B64[m >>> 12 & 63] + B64[m >>> 6 & 63] + B64[m & 63];
const alive = project => project.files.filter(f => !f.dead);
const weigh = files => files.reduce((a, f) => a + f.size, 0);

export function remember(store, project, now) {
  const files = alive(project), marks = new Set(files.map(f => spell(markOf(project, f))));
  store.setItem(shelf(project), JSON.stringify({ v: VERSION, at: now, bytes: weigh(files), marks: [...marks].join("") }));
}

function readEntry(text) {
  let e;
  try { e = JSON.parse(text); } catch { return null; }
  const ok = e && e.v === VERSION && Number.isFinite(e.at) && Number.isFinite(e.bytes) &&
    typeof e.marks === "string" && e.marks.length % 4 === 0 && /^[A-Za-z0-9+/]*$/.test(e.marks);
  return ok ? e : null;
}

export function recall(store, project, now) {
  const e = readEntry(store.getItem(shelf(project)));
  if (!e) return null;
  const then = new Set();
  for (let i = 0; i < e.marks.length; i += 4) then.add(e.marks.slice(i, i + 4));
  const files = alive(project), still = new Set(), arrived = [];
  for (const f of files) {
    const m = spell(markOf(project, f));
    if (then.has(m)) still.add(m); else arrived.push(f);
  }
  return {
    days: Math.max(0, (now - e.at) / DAY),
    arrived: arrived.sort((a, b) => b.size - a.size),
    left: then.size - still.size,
    grew: weigh(files) - e.bytes,
  };
}

/* ============================================================ what they found */
const MB = 2 ** 20;
/* nothing made before this is believed: zip and npm stamp files 1980 and 1985 */
const CREDIBLE = 40 * 365.25;
const MEDIUM = { image: 2.6, video: 3, audio: 3, doc: 2.4, code: 1.8, archive: 1.4, other: 0.8 };
const MACHINE = /(\.min\.|\.map$|\.lock$|-lock\.|\.log$|\.tsbuildinfo$|^\.|^LICEN[CS]E|config\.|\.d\.ts$|^(fav|app)?icon|^[\d_-]+\.|^[0-9a-f]{16})/i;
const BACKSTAGE = /(^|\/)(tests?|__tests__|specs?|fixtures|dist|build|out|vendor|node_modules|coverage|\.[^/]+)(\/|$)/i;

/* how much a person would want to be shown this one, about 0 to 8 */
const telling = f => MEDIUM[f.fam] + Math.log2(f.size + 1) / 10 + (/^readme/i.test(f.name) ? 1 : 0)
  + (f.size >= 64 * MB ? 2 : 0) - (MACHINE.test(f.name) ? 2.5 : 0) - (f.size === 0 ? 1.5 : 0);
const best = (files, score) => {
  let b = files[0], high = score(b);
  for (const f of files) { const s = score(f); if (s > high) { b = f; high = s; } }
  return b;
};
const topTelling = (files, n) => files.map(f => [telling(f), f]).sort((a, b) => b[0] - a[0]).slice(0, n).map(e => e[1]);
const medianSize = files => Float64Array.from(files, f => f.size).sort()[files.length >> 1];

function findGiant({ files, bytes }) {
  const lead = best(files, f => f.size), share = bytes ? lead.size / bytes : 0;
  /* a gigabyte is a wonder in any company; anything less has to dwarf its own */
  const dwarfs = files.length === 1 || lead.size >= 8 * medianSize(files);
  if (!(lead.size >= 1024 * MB || dwarfs && (lead.size >= 64 * MB || lead.size >= 4 * MB && share >= 0.6))) return null;
  return { kind: "giant", lead, files: [lead], score: 0.5 + 0.25 * clamp01((Math.log2(lead.size) - 22) / 11) + 0.25 * share };
}

function findSwarm({ files }) {
  const schools = new Map();
  for (const f of files) {
    if (f.size >= MB - 1) continue;
    const key = extOf(f.name) + "|" + stepOf(f.size);
    const s = schools.get(key);
    if (s) s.push(f); else schools.set(key, [f]);
  }
  if (!schools.size) return null;
  const shoal = best([...schools.values()], s => s.length);
  if (shoal.length < 200) return null;
  /* led from the folder where it is thickest, so the camera has a crowd to be in */
  const folders = new Map();
  for (const f of shoal) folders.set(f.path, (folders.get(f.path) || 0) + 1);
  const [thick] = best([...folders], e => e[1]);
  return { kind: "swarm", lead: shoal.find(f => f.path === thick), files: shoal,
    score: 0.45 + 0.35 * clamp01(Math.log2(shoal.length / 200) / 6) + 0.15 * shoal.length / files.length };
}

function findElder({ files }) {
  if (files.length < 2) return null;
  const lead = best(files, f => f.ageDays), gap = gapOf(files, lead);
  /* age is by the company it keeps, but under a year it has to be alone in it */
  const apart = lead.ageDays * (lead.ageDays < 365 ? 0.5 : 0.25);
  if (lead.ageDays < 180 || lead.ageDays > CREDIBLE || gap < Math.max(90, apart)) return null;
  return { kind: "elder", lead, files: [lead],
    score: 0.45 + 0.3 * clamp01(lead.ageDays / 3650) + 0.2 * gap / lead.ageDays };
}
/* how much older it is than the oldest of the others */
function gapOf(files, lead) {
  let next = 0;
  for (const f of files) if (f !== lead && f.ageDays > next) next = f.ageDays;
  return lead.ageDays - next;
}

function findNewcomer(_, arrived) {
  if (!arrived.length) return null;
  const lead = best(arrived, telling);
  return { kind: "newcomer", lead, files: arrived, score: 0.5 + 0.4 * clamp01(telling(lead) / 6) };
}

/* The few a person living here would know by name: the most telling folder
   that holds a handful, or the pick of a bigger one. */
function findFamily({ files, project }) {
  const folders = new Map();
  for (const f of files) {
    const s = folders.get(f.path);
    if (s) s.push(f); else folders.set(f.path, [f]);
  }
  let pickOf = null, high = -Infinity;
  for (const [path, all] of folders) {
    if (all.length < 3) continue;
    const whole = all.length <= 12, few = whole ? all : topTelling(all, 7);
    const score = few.reduce((a, f) => a + telling(f), 0) / few.length + (whole ? 0.6 : 0)
      + (few.some(f => f.ageDays <= 30) ? 0.6 : 0) - (BACKSTAGE.test(path.slice(project.path.length)) ? 3 : 0)
      /* `192` and `IPAD_PRO_129` were named by a program, and nobody lives there */
      - (/[a-z]{3}/.test(lastOf(path || project.name)) ? 0 : 1.5)
      - 0.15 * (path.slice(project.path.length).match(/[^/]+/g) || []).length;
    if (score > high) { high = score; pickOf = few; }
  }
  const few = pickOf || topTelling(files, 7);
  return { kind: "family", lead: best(few, telling), files: few, score: 0.4 };
}

/* Always the one thing worth showing you today, unless every file here is gone:
   then there is nothing to show, and null says so. */
export function discover(project, news) {
  const files = alive(project);
  if (!files.length) return null;
  const at = { files, project, bytes: weigh(files) };
  const arrived = news ? news.arrived.filter(f => !f.dead) : [], fresh = new Set(arrived);
  /* On a second visit the old wonders have been offered once already, so they
     give way to anything new worth the swim. One that arrived while you were
     out is news, and is only ever presented as news. */
  const old = [findGiant, findSwarm, findElder, findFamily].map(find => find(at))
    .filter(c => c && !fresh.has(c.lead)).map(c => news ? { ...c, score: c.score * 0.6 } : c);
  const found = best([...old, findNewcomer(at, arrived)].filter(Boolean), c => c.score);
  const { kind, lead } = found, folder = found.files.every(f => f.path === lead.path) ? lead.path : project.path;
  let next = 0;
  for (const f of files) if (f !== lead && f.size > next) next = f.size;
  return {
    kind, lead, files: found.files,
    facts: {
      total: files.length, bytes: at.bytes,
      weight: weigh(found.files),
      share: at.bytes ? lead.size / at.bytes : 0, next,
      gap: gapOf(files, lead),
      place: folder === project.path ? project.name : lastOf(folder),
      ext: extOf(lead.name), limit: lead.size ? 2 ** (stepOf(lead.size) + 1) : 0,
    },
  };
}

/* ============================================================ where they live */
const APART = 14, OFF_ROCK = 5, CELL = 48;
/* one that wanders two lengths, plus its own body, plus the planks */
const berth = scale => scale * 3 + 5;
const WANDERERS = 1.5;                  // from this size up a fish is a thing to be moored clear of

export function stationSpots(projects, { groundAt, ceiling }) {
  const waters = new Map();
  const cell = (x, z) => Math.floor(x / CELL) + "," + Math.floor(z / CELL);
  for (const p of projects) for (const f of p.files) {
    if (f.scale < WANDERERS) continue;
    const r = berth(f.scale);
    for (let x = Math.floor((f.x - r) / CELL); x <= Math.floor((f.x + r) / CELL); x++)
      for (let z = Math.floor((f.z - r) / CELL); z <= Math.floor((f.z + r) / CELL); z++) {
        const k = x + "," + z, c = waters.get(k);
        if (c) c.push(f); else waters.set(k, [f]);
      }
  }
  const spots = [];
  const free = (x, y, z) => y >= groundAt(x, z) + OFF_ROCK
    && !spots.some(s => Math.hypot(s.x - x, s.z - z) < APART)
    && !waters.get(cell(x, z))?.some(f => Math.abs(f.y - y) < f.scale + 6 && Math.hypot(f.x - x, f.z - z) < berth(f.scale));

  for (const p of projects) {
    const n = p.files.length;
    let cx = 0, cz = 0;
    for (const f of p.files) { cx += f.x / n; cz += f.z / n; }
    const reach = Float64Array.from(p.files, f => Math.hypot(f.x - cx, f.z - cz)).sort()[Math.floor((n - 1) * 0.8)];
    const deep = Float64Array.from(p.files, f => -f.y).sort()[Math.floor((n - 1) * 0.35)];
    const start = roll(p.key, "mooring") * Math.PI * 2;
    spots.push(moor(p, cx, cz, reach, -deep, start));
  }
  return spots;

  /* Out from the edge of their own fish a ring at a time, and on each ring a
     little shallower before further away: a lamp above the crowd is still
     beside it, and the find is still below. */
  function moor(p, cx, cz, reach, y0, start) {
    for (let ring = 0, r = reach + 7; ring < 200; ring++, r = r * 1.04 + 5)
      for (const lift of [0, 9, 20, 36])
        for (let i = 0; i < 16; i++) {
          const th = start + i * 2.39996, x = cx + Math.cos(th) * r, z = cz + Math.sin(th) * r;
          const y = Math.min(ceiling, Math.max(y0 + lift, groundAt(x, z) + OFF_ROCK));
          if (free(x, y, z)) return { x, y, z };
        }
    throw new Error(`no water to moor ${p.key} in`);
  }
}
