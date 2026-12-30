import assert from "node:assert/strict";
import {
  findProjects, identityOf, castOf, recall, remember, discover, stationSpots,
  greeting, declined, reveal, parting, smalltalk,
} from "../src/residents.mjs";
import { TEMPERAMENTS, speakCount, speakBytes, speakSpan, speakName } from "../src/resident-lines.mjs";
import { kinOf } from "../src/taxonomy.mjs";

const KB = 1024, MB = KB * KB, GB = KB * MB, DAY = 86400000, NOW = 1.8e12;
const file = (at, size = 2000, ageDays = 10) => {
  const cut = at.lastIndexOf("/"), name = at.slice(cut + 1), { kingdom } = kinOf(name);
  return { name, path: cut < 0 ? "" : at.slice(0, cut), size, ageDays, hash: 0, dead: false,
    fam: kingdom === "font" ? "other" : kingdom };
};
const many = (n, at, size, age) => Array.from({ length: n }, (_, i) => file(at(i), size?.(i), age?.(i)));
const find = (files, repos = [], label = "code") => findProjects(files, { repos, label });
const one = (files, label = "reef") => find(files, [""], label)[0];
const keys = ps => ps.map(p => p.key).sort();
const shelfOf = () => { const m = new Map(); return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

/* ------------------------------------------------------------- projects */
{
  // a monorepo is one project, manifests and all; a repo inside it is another
  const files = ["mono/package.json", "mono/packages/a/package.json", "mono/packages/a/x.js", "mono/packages/b/Cargo.toml",
    "mono/vendor/lib/go.mod", "mono/vendor/lib/main.go", "loose/notes.txt", "py/pyproject.toml", "py/src/deep/er/a.py",
    "ios/App.xcodeproj/project.pbxproj", "ios/App/main.swift"].map(p => file(p));
  const ps = find(files, ["mono/vendor/lib", "empty"]);
  assert.deepEqual(keys(ps), ["ios", "lib", "mono", "py"]);
  const by = Object.fromEntries(ps.map(p => [p.key, p]));
  assert.equal(by.mono.files.length, 4);
  assert.equal(by.lib.files.length, 2, "a file belongs to its deepest project");
  assert.equal(by.ios.files.length, 2, "an xcodeproj is a folder, seen only in paths");
  assert.equal(by.py.bytes, 4000);
  assert.ok(ps.every(p => !p.files.some(f => f.path === "loose")), "not everything lives in a project");
  // the order the files came in changes nothing
  assert.deepEqual(keys(find([...files].reverse(), ["mono/vendor/lib"])), keys(ps));
}
// nothing is a project: the opened folder is, and it answers to its own name
{
  const [p, ...rest] = find([file("a.txt"), file("b/c.txt")], [], "Desktop");
  assert.deepEqual([p.key, p.name, p.path, p.files.length, rest.length], ["Desktop", "Desktop", "", 2, 0]);
  assert.deepEqual(find([], [], "x"), []);
}
// nested repos: the opened folder is one, and so is the one inside it
assert.deepEqual(find([file("a.js"), file("sub/b.js"), file("sub/deep/c.js")], ["", "sub"]).map(p => [p.key, p.files.length]),
  [["code", 1], ["sub", 2]]);
// a namesake is told apart by its parent, and by more of the path if that is not enough
assert.deepEqual(keys(find(["web/api/go.mod", "old/api/go.mod", "solo/go.mod"].map(p => file(p)))), ["old/api", "solo", "web/api"]);
assert.deepEqual(keys(find(["x/a/api/go.mod", "y/a/api/go.mod", "api/go.mod"].map(p => file(p)))), ["code/api", "x/a/api", "y/a/api"]);
// the same project from two folders up, and from inside
assert.equal(find([file("a.js")], [""], "reef")[0].key, find([file("me/reef/a.js")], ["me/reef"])[0].key);

/* ------------------------------------------------------------- identity */
assert.deepEqual(identityOf("filetofish"), identityOf("filetofish"));
assert.deepEqual([identityOf("filetofish").name, identityOf("filetofish").temperament], ["Barnaby", "hushed"],
  "pinned: changing the lists or the hash replaces everybody's friend");
{
  const people = Array.from({ length: 600 }, (_, i) => identityOf("project-" + i));
  const counts = new Map();
  for (const w of people) {
    assert.ok(w.voice.pitch >= 0.7 && w.voice.pitch <= 1.5);
    for (const k of ["suit", "helmet", "eyes", "charm"]) assert.ok(w.look[k] >= 0 && w.look[k] < 1);
    counts.set(w.temperament, (counts.get(w.temperament) || 0) + 1);
  }
  assert.ok(TEMPERAMENTS.length >= 5);
  for (const t of TEMPERAMENTS) assert.ok(counts.get(t) > 50, `${t} is somebody`);
  const projects = people.map(p => ({ key: p.key })), cast = castOf(projects);
  assert.equal(new Set(cast.map(w => w.name)).size, 600, "nobody shares a name");
  cast.forEach((w, i) => {
    assert.equal(w.name.split(" ")[0], people[i].name, "a clash adds a surname, never a new person");
    assert.deepEqual({ ...w, name: "" }, { ...people[i], name: "" });
  });
  assert.equal(castOf(projects.slice(0, 1))[0].name, people[0].name);
}

/* ------------------------------------------------------------- memory */
{
  const store = shelfOf(), files = many(500, i => `me/reef/src/f${i}.js`, i => 100 + i);
  const at = () => find(files, ["me/reef"])[0];
  assert.equal(recall(store, at(), NOW), null, "a stranger");
  remember(store, at(), NOW);
  assert.deepEqual(recall(store, at(), NOW + 3 * DAY), { days: 3, arrived: [], left: 0, grew: 0 });
  // the same project opened from inside is the same memory
  assert.deepEqual(recall(store, one(files.map(f => ({ ...f, path: "src" }))), NOW), { days: 0, arrived: [], left: 0, grew: 0 });
  files.push(file("me/reef/small.js", 10), file("me/reef/big.mov", 9000));
  files.splice(0, 3);
  const news = recall(store, at(), NOW + DAY / 2);
  assert.deepEqual([news.days, news.arrived.map(f => f.name), news.left], [0.5, ["big.mov", "small.js"], 3]);
  assert.equal(news.grew, 9010 - 303);
  // only departures, and one of them only just netted
  remember(store, at(), NOW);
  files[0].dead = true; files.pop();
  const gone = recall(store, at(), NOW);
  assert.deepEqual([gone.arrived, gone.left], [[], 2]);
  remember(store, at(), NOW);
  assert.equal(recall(store, at(), NOW).left, 0, "the dead are not remembered");

  const [key] = store.m.keys(), good = store.m.get(key);
  assert.equal(key, "filetofish.resident.reef");
  for (const bad of ["", "{", "null", "7", "[]", good.replace('"v":1', '"v":0'), good.slice(0, -40),
    good.replace('"marks":"', '"marks":"*'), good.replace('"marks":"', '"marks":"A'), good.replace(/"at":\d+/, '"at":null')]) {
    store.m.set(key, bad);
    assert.equal(recall(store, at(), NOW), null, bad.slice(0, 40));
  }
  assert.ok(good.length < 500 * 4 + 80);
}

/* ------------------------------------------------------------- discoveries */
// made fresh each time: these tests kill fish
const src = () => many(9, i => `src/part${i}.js`, i => 3000 + i * 700, i => 20 + i);
const FIND = {
  giant: () => one([...src(), file("models/sharp_2572gikvuh.pt", 2.62 * GB, 12)]),
  swarm: () => one([...src(), ...many(412, i => `sprites/tile_${i}.png`, i => 2100 + i, i => 5 + i / 100)]),
  elder: () => one([...src(), file("LETTER.txt", 1200, 4100)]),
  family: () => one([...src(), file("package.json", 900), file("README.md", 4000)]),
  newcomer: () => one([...src(), file("package.json", 900)]),
};
const newsOf = (arrived, left = 0, grew = 0, days = 20) => ({ days, arrived, left, grew });
{
  for (const kind of ["giant", "swarm", "elder", "family"]) assert.equal(discover(FIND[kind](), null).kind, kind);
  assert.equal(discover(FIND.giant(), null).lead.name, "sharp_2572gikvuh.pt");
  const swarm = discover(FIND.swarm(), null);
  assert.deepEqual([swarm.files.length, swarm.lead.path], [412, "sprites"]);
  assert.equal(discover(FIND.elder(), null).lead.name, "LETTER.txt");
  const fam = discover(FIND.family(), null);
  assert.ok(fam.files.length >= 3 && fam.files.length <= 12 && fam.files.includes(fam.lead));

  // the arrivals, and the one a person would want to be shown
  const p = FIND.newcomer(), shot = file("docs/reef-at-night.png", 900 * KB, 1), lock = file("yarn.lock", 2 * MB, 1);
  p.files.push(shot, lock);
  const got = discover(p, newsOf([lock, shot]));
  assert.deepEqual([got.kind, got.lead, got.files.length], ["newcomer", shot, 2]);
  assert.notEqual(discover(p, null).kind, "newcomer");
  assert.notEqual(discover(p, newsOf([], 4)).kind, "newcomer", "only departures is not an arrival");
  // a giant that arrived while you were out is news first
  const g = FIND.giant(), whale = g.files.at(-1);
  assert.deepEqual([discover(g, newsOf([whale])).kind, discover(g, newsOf([whale])).lead], ["newcomer", whale]);

  // near misses
  assert.equal(discover(one([...src(), file("notes.md", 900, 240)]), null).kind, "elder", "old for its company");
  assert.notEqual(discover(one([...src(), file("notes.md", 900, 100)]), null).kind, "elder");
  assert.notEqual(discover(one(many(150, i => `t/${i}.png`, () => 2000)), null).kind, "swarm");
  assert.notEqual(discover(one(many(40, i => `v/${i}.mov`, i => 70 * MB + i)), null).kind, "giant", "a crowd of equals has no giant");
  assert.notEqual(discover(one([...src(), file("zip.txt", 9, 41.2 * 365.25)]), null).kind, "elder", "1985 is npm talking");
  assert.notEqual(discover(one(many(20, i => `o/${i}.js`, () => 900, i => 2000 + i)), null).kind, "elder", "old together is not one elder");

  // the dead are never shown, whoever they were
  for (const kind of Object.keys(FIND)) {
    const q = FIND[kind](), arrived = kind === "newcomer" ? q.files.slice(-1) : null;
    for (let i = 0; q.files.some(f => !f.dead); i++) {
      const d = discover(q, arrived && newsOf(arrived));
      assert.ok(!d.lead.dead && d.files.every(f => !f.dead));
      for (const f of kind === "swarm" ? d.files.slice(0, 150) : [d.lead]) f.dead = true;
    }
    assert.equal(discover(q, null), null, "and when all of it is gone there is nothing to show");
  }
}

/* ------------------------------------------------------------- numbers aloud */
assert.deepEqual([0, 1, 13, 20, 43, 100, 412, 999, 1000, 250000].map(speakCount), ["zero", "one", "thirteen", "twenty",
  "forty-three", "one hundred", "four hundred and twelve", "nine hundred and ninety-nine", "1,000", "250,000"]);
assert.deepEqual([0, 1, 1023, 1024, 1536, 1023.9 * KB, 2.62 * GB, 40 * GB, 350 * MB].map(speakBytes),
  ["zero bytes", "one byte", "1,023 bytes", "1 kilobyte", "1.5 kilobytes", "1 megabyte",
    "2.62 gigabytes", "40 gigabytes", "350 megabytes"]);
assert.deepEqual([0, 0.04, 0.2, 1, 1.6, 9, 21, 400, 4100].map(speakSpan), ["less than an hour", "about an hour",
  "about five hours", "about a day", "two days", "nine days", "about three weeks", "about thirteen months", "about eleven years"]);

/* ------------------------------------------------------------- every voice, every find */
{
  const long = "a_very_long_name_that_somebody_really_did_give_to_a_file_".repeat(4) + "FINAL.tar";
  const deepName = "The-Extremely-Long-Project-Name-Of-Somebody-Thorough-Who-Meant-It";
  const nameless = many(1234, i => `cache/${i}`, () => 0, () => 0);
  const stages = [];
  const stage = (p, news) => stages.push([p, news, discover(p, news)]);
  for (const kind of Object.keys(FIND)) for (const news of [null, newsOf([], 0, 0), newsOf([], 0, 5 * MB), newsOf([], 0, -900),
    newsOf([], 1, -100, 0), newsOf([], 7, -100, 0.3)]) stage(FIND[kind](), news);
  for (const n of [1, 2, 43, 999]) for (const left of [0, 1, 999]) {
    const p = one([...src(), ...many(n, i => `in/pic${i}.png`, () => 5000, () => 0)]);
    stage(p, newsOf(p.files.slice(-n), left, 100, 700));
  }
  // one file, an empty one, one with an impossible name, two files, and a whole folder of nothing
  for (const files of [[file("only.txt", 0, 0)], [file("disc.iso", 5 * GB, 5000)], [file("x/" + long, 9 * GB)],
    [file("a.txt", 1, 0), file("b.txt", 0, 0)], [file(long, 2, 9000), file("b.md", 3, 4)], nameless,
    many(300, i => `${long.slice(0, 80)}/${long}${i}`, i => 600 + i), many(6, i => `${long}/${i}${long}`)]) {
    const p = one(files, deepName);
    stage(p, null); stage(p, newsOf([], 0, 0)); stage(p, newsOf([...files], 3, 9));
  }
  const kinds = new Set(stages.map(s => s[2].kind));
  assert.deepEqual([...kinds].sort(), ["elder", "family", "giant", "newcomer", "swarm"]);
  // and a newcomer told to somebody with no memory of the place
  { const p = FIND.newcomer(); stages.push([p, null, discover(p, newsOf(p.files.slice(-1)))]); }

  // enough people that every variant of every line is spoken by somebody
  const people = TEMPERAMENTS.flatMap(t => Array.from({ length: 900 }, (_, i) => identityOf("p" + i))
    .filter(w => w.temperament === t).slice(0, 24));
  const spoken = new Map(TEMPERAMENTS.map(t => [t, new Set()]));
  for (const [p, news, d] of stages) {
    const names = [...new Set([p.name, ...p.files.slice(0, 3000).flatMap(f => [f.name, ...f.path.split("/")])])];
    const cased = new Set(names.join(" ").match(/[A-Z]/g));
    for (const who of people) {
      const talk = {
        greeting: greeting(who, p, news, d), declined: declined(who, p, d), reveal: reveal(who, p, d), parting: parting(who, p, d),
        ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map(n => ["smalltalk" + n, smalltalk(who, p, d, n)])),
      };
      for (const [part, pages] of Object.entries(talk)) for (const page of pages) {
        const where = `${who.temperament} ${d.kind} ${part}: ${page}`;
        assert.ok(typeof page === "string" && page.length > 0 && page.length <= 150, `${page.length} ${where}`);
        assert.doesNotMatch(page, /undefined|NaN|null|Infinity|yesterday|\[object|delete|clean up/, where);
        assert.doesNotMatch(page, /\bone (files|departures|weeks|months|years|hours|days|bytes)\b/, where);
        for (const c of page.match(/[A-Z]/g) || []) assert.ok(cased.has(c), `only names keep their capitals: ${where}`);
        spoken.get(who.temperament).add(page);
      }
      assert.match(talk.greeting.at(-1), /\?$/);
      assert.match(talk.smalltalk1.at(-1), /\?$/);
      assert.equal(talk.declined.length, 1); assert.equal(talk.parting.length, 1);
      assert.ok(talk.reveal.length >= 3 && talk.reveal.length <= 5, talk.reveal.join(" / "));
      assert.ok(talk.reveal.includes(speakName(d.lead.name)), "the name has a page to itself");
      const measure = [speakBytes(d.lead.size), speakCount(d.files.length), ...(d.files.length === 2 ? ["both"] : [])];
      assert.ok(talk.reveal.some(s => measure.some(m => s.includes(m))), talk.reveal.join(" / "));
      assert.deepEqual(talk.greeting, greeting(who, p, news, d), "a person says it the same way twice");
    }
  }
  // no line without a number in it is shared between two people's books
  for (const a of TEMPERAMENTS) for (const b of TEMPERAMENTS) if (a < b)
    for (const line of spoken.get(a))
      if (spoken.get(b).has(line)) assert.ok(line.length < 40 || /\d|_/.test(line), `${a} and ${b} both say: ${line}`);
  // the news is told as it happened
  const w = identityOf("p1"), p = one([...src(), ...many(43, i => `in/${i}.png`, () => 5000)]);
  const pages = greeting(w, p, newsOf(p.files.slice(-43), 2), discover(p, newsOf(p.files.slice(-43), 2))).join(" ");
  assert.match(pages, /forty-three/); assert.match(pages, /\btwo\b/);
}

/* ------------------------------------------------------------- moorings */
const scaleOf = b => 0.2 * 2 ** (Math.log2(b + 1) / 5);
const rnd = seed => () => { seed = Math.imul(seed ^ seed >>> 15, 0x2C1B3C6D) + 0x6D2B79F5 | 0; return ((seed ^ seed >>> 13) >>> 0) / 4294967296; };
function lay(projects, radius, depth) {
  const r = rnd(7);
  projects.forEach((p, i) => {
    const a = i * 2.39996, d = radius * Math.sqrt((i + 0.5) / projects.length), wide = radius / Math.sqrt(projects.length) * 0.8;
    for (const f of p.files) {
      const th = r() * 6.283, q = Math.sqrt(r()) * wide;
      f.x = Math.cos(a) * d + Math.cos(th) * q; f.z = Math.sin(a) * d + Math.sin(th) * q;
      f.scale = scaleOf(f.size); f.y = -1 - f.scale - depth * Math.log2(f.size + 1) / 38;
    }
  });
}
const rock = floor => (x, z) => floor + 26 * Math.sin(x / 50) * Math.cos(z / 70);
function moored(projects, groundAt, ceiling) {
  const spots = stationSpots(projects, { groundAt, ceiling });
  assert.equal(spots.length, projects.length);
  const bigs = projects.flatMap(p => p.files).filter(f => f.scale >= 1.5);
  spots.forEach((s, i) => {
    assert.ok(s.y <= ceiling && s.y >= groundAt(s.x, s.z) + 5, "between the rock and the ceiling");
    for (let j = 0; j < i; j++) assert.ok(Math.hypot(s.x - spots[j].x, s.z - spots[j].z, s.y - spots[j].y) >= 14);
    for (const f of bigs) if (Math.abs(f.y - s.y) < f.scale + 5)
      assert.ok(Math.hypot(f.x - s.x, f.z - s.z) >= f.scale * 3, `clear of ${f.name}, scale ${f.scale}`);
  });
  return spots;
}
{
  const drive = n => find(many(n, i => `p${i}`).flatMap(d =>
    [...many(8, i => `${d.name}/f${i}.js`, i => 900 * (i + 1)), file(`${d.name}/film.mov`, 3 * GB)]), many(n, i => `p${i}`).map(d => d.name));
  const tiny = drive(3), huge = drive(300);
  lay(tiny, 50, 60); lay(huge, 1800, 1400);
  moored(tiny, rock(-110), -8);
  const spots = moored(huge, rock(-1460), -8);
  assert.deepEqual(stationSpots(huge, { groundAt: rock(-1460), ceiling: -8 }), spots, "the same water, the same moorings");
  // beside their own fish, and above what they mean to show you
  spots.forEach((s, i) => {
    const film = huge[i].files.find(f => f.name === "film.mov");
    assert.ok(film.y < s.y);
    assert.ok(Math.min(...huge[i].files.map(f => Math.hypot(f.x - s.x, f.z - s.z))) < 160);
  });
  // a single file in a puddle, and a lone whale that needs the room
  for (const f of [file("a.js"), file("w.iso", 60 * GB)]) { const p = [one([f])]; lay(p, 5, 60); moored(p, rock(-120), -8); }
  assert.throws(() => stationSpots(tiny, { groundAt: () => 0, ceiling: -8 }), /no water/);
}

/* ------------------------------------------------------------- a whole drive */
{
  const files = [], repos = [];
  for (let p = 0; p < 1000; p++) {
    repos.push(`code/p${p}`);
    for (let i = 0; i < 250; i++) files.push(file(`code/p${p}/d${i % 20}/f${i}.${["js", "png", "mov", "md"][i % 4]}`, (i * 7919 % 4096) ** 2, i * 13 % 3000));
  }
  const scaled = [0, 1].map(() => {
    const t = performance.now();
    const projects = findProjects(files, { repos, label: "me" });
    assert.equal(projects.length, 1000);
    const a = performance.now();
    lay(projects, 1800, 1400);
    const b = performance.now();
    const store = shelfOf();
    for (const p of projects) assert.ok(discover(p, null));
    const spots = stationSpots(projects, { groundAt: rock(-1460), ceiling: -8 });
    assert.equal(spots.length, 1000);
    castOf(projects); remember(store, projects[0], NOW);
    return performance.now() - t - (b - a);
  });
  assert.ok(Math.min(...scaled) < 2500, `${scaled.map(Math.round)} ms`);
  // everything in one project fits a browser's five megabytes, and comes back
  const store = shelfOf(), whole = one(files);
  remember(store, whole, NOW);
  assert.ok([...store.m.values()][0].length < 1.1e6);
  const back = recall(store, whole, NOW);
  assert.deepEqual([back.arrived.length, back.left, back.grew], [0, 0, 0]);
  console.log(`250k files, 1000 projects: ${scaled.map(Math.round).join(", ")} ms`);
}
