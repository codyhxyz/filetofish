/* The genome: a fish is a pure function of (name, size, MIME, hash), and the
   species table it is collected against. No DOM and no three.js -- the page
   renders what this decides, and node tests can call it directly. */
import { season as SEASON, inSeason } from "./season.js";
import { FORMS, FORM_PRE, TURN } from "./halloween.js";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function fnv1a(bytes, seed) {
  let h = (seed >>> 0) || 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) { h ^= bytes[i]; h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
export const strBytes = s => { const a = []; for (let i = 0; i < s.length; i++) a.push(s.charCodeAt(i) & 255); return a; };
export function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

const FAMILIES = [
  { mime: /^image\//, ext: /^(heic|heif|jpe?g|png|gif|webp|svg|tiff?|avif|bmp|dng)$/i, hue: 18 },
  { mime: /^video\//, ext: /^(mov|mp4|m4v|mkv|avi|webm|prores|mpe?g)$/i, hue: 254 },
  { mime: /^audio\//, ext: /^(mp3|wav|m4a|flac|aiff?|ogg|opus|aac)$/i, hue: 312 },
  { mime: /^text\/|json|javascript|typescript|\+xml/, ext: /^(tsx?|jsx?|py|rs|go|c|h|cpp|css|html?|md|txt|json|xml|ya?ml|sh)$/i, hue: 132 },
  { mime: /pdf|msword|wordprocessing|presentation|spreadsheet|opendocument/, ext: /^(pdf|docx?|xlsx?|pptx?|pages|key|numbers|epub|rtf)$/i, hue: 40 },
  { mime: /zip|compress|x-tar|gzip|rar|7z|diskimage/, ext: /^(zip|tar|gz|bz2|rar|7z|dmg|iso|pkg)$/i, hue: 202 },
  { mime: /^font\//, ext: /^(woff2?|ttf|otf|eot)$/i, hue: 336 },
];
const PRE = ["Brass", "Dappled", "Salt", "Moon", "Bramble", "Pocket", "Rusted", "Velvet", "Paper", "Hollow",
  "Lantern", "Speckled", "Drowsy", "Copper", "Cobble", "Midnight", "Sunday", "Wobbly", "Glass", "Thimble",
  "Marbled", "Quiet", "Tin", "Wandering", "Bitter", "Harbour", "Fenwick", "Ashen", "Gilded", "Sallow"];
const NOUN = {
  perch: ["Perch", "Bream", "Roach", "Rudd", "Dace", "Chub", "Tench", "Ruffe"],
  torpedo: ["Tuna", "Mackerel", "Bonito", "Swordfish", "Marlin", "Scad"],
  flat: ["Turbot", "Sole", "Flounder", "Dory", "Pomfret", "Moonfish"],
  eel: ["Eel", "Lamprey", "Conger", "Gunnel", "Snakefish"],
  puffer: ["Puffer", "Blowfish", "Lumpsucker", "Globefish"],
  shark: ["Shark", "Dogfish", "Hound", "Tope"],
  angler: ["Angler", "Monkfish", "Toadfish", "Sculpin", "Grouper"],
};

/* archetypes give categorical variety -- jittering one shape only ever reads as one fish */
export const ARCH = [
  { key: "perch", w: 20, pF: [.50, .74], pB: [.74, 1.02], dep: [.36, .52], gir: [.17, .26], tails: ["fan", "spade", "round"], dor: [.16, .28], stretch: [1, 1.08] },
  { key: "torpedo", w: 15, pF: [.55, .78], pB: [.95, 1.35], dep: [.24, .34], gir: [.16, .23], tails: ["fork"], dor: [.10, .17], stretch: [1.14, 1.3], bill: .6, dor2: 1 },
  { key: "flat", w: 14, pF: [.62, .88], pB: [.66, .90], dep: [.62, .86], gir: [.09, .14], tails: ["fan", "round"], dor: [.22, .34], stretch: [.82, .94] },
  { key: "eel", w: 11, pF: [.34, .50], pB: [.36, .56], dep: [.12, .18], gir: [.10, .15], tails: ["round"], dor: [.05, .09], stretch: [1.5, 1.8], barbel: .7 },
  { key: "puffer", w: 11, pF: [.88, 1.15], pB: [.88, 1.15], dep: [.54, .70], gir: [.42, .58], tails: ["fan"], dor: [.07, .12], stretch: [.72, .84], spikes: 1 },
  { key: "shark", w: 12, pF: [.56, .78], pB: [1.02, 1.42], dep: [.26, .37], gir: [.17, .25], tails: ["fork"], dor: [.32, .46], stretch: [1.2, 1.4], dor2: 1 },
  { key: "angler", w: 12, pF: [.28, .44], pB: [.98, 1.42], dep: [.44, .60], gir: [.25, .36], tails: ["round", "spade"], dor: [.10, .18], stretch: [.90, 1.0], lure: .8, barbel: .35 },
];
const ARCH_TOTAL = ARCH.reduce((a, b) => a + b.w, 0);
export const PATTERNS = ["plain", "bands", "spots", "stripe"];

/* the hash makes infinite individuals, so the finite thing to complete is the
   species table: archetype x noun, plus the zero-byte ghost, plus whatever
   seasonal forms exist. A seasonal species is its season's own dex group. */
export const SPECIES = [];
for (const a of ARCH)
  NOUN[a.key].forEach((noun, i) => SPECIES.push({ key: a.key + "/" + i, arch: a.key, noun }));
SPECIES.push({ key: "special/ghost", arch: "special", noun: "Ghost Minnow" });
for (const m of FORMS) SPECIES.push({ key: m.key, arch: m.season, noun: m.noun, season: m.season });
export const DEX_GROUPS = [...new Set(SPECIES.map(s => s.arch))];

export const RANK = { Common: 1, Uncommon: 2, Rare: 3, Legendary: 4, Mythic: 5 };
/* ink colour of the silhouette pass + how hard the sheen sweeps */
export const RARE_LOOK = {
  Common:    { ink: [0.043, 0.062, 0.070], sheen: 0.0,  css: "#DCE7E9" },
  Uncommon:  { ink: [0.035, 0.105, 0.098], sheen: 0.0,  css: "#7FD6C4" },
  Rare:      { ink: [0.075, 0.180, 0.520], sheen: 0.22, css: "#8AB6FF" },
  Legendary: { ink: [0.330, 0.130, 0.560], sheen: 0.42, css: "#C79BFF" },
  Mythic:    { ink: [0.820, 0.560, 0.130], sheen: 0.70, css: "#FFC24A" },
};

/* In season, one in TURN of an archetype's hashes comes back as that
   archetype's form (see halloween.js for why the slice is fixed). The draw has
   a salt of its own, so it is independent of every trait the hash already
   picks, and out of season this returns before drawing anything at all. */
function formFor(h2, arch, s) {
  const m = FORMS.find(m => m.arch === arch && inSeason(m, s));
  return m && mulberry32(h2 ^ 0x0C7031A1)() * TURN < 1 ? m : null;
}

/* `s` is the season to grow the fish in; the page always uses today's */
export function makeFish(meta, forcedHash, s = SEASON) {
  const ext = (meta.name.split(".").pop() || "").toLowerCase();
  const mime = meta.type || "";
  const fam = (mime && FAMILIES.find(f => f.mime.test(mime))) || FAMILIES.find(f => f.ext.test(ext)) || { hue: 196 };
  const h1 = fnv1a(strBytes(meta.name + "|" + meta.size + "|" + mime));
  const h2 = forcedHash != null ? (forcedHash >>> 0) : fnv1a(meta.bytes || [], h1);
  const r = mulberry32(h2 ^ 0x9E3779B9);
  const R = ([a, b]) => a + r() * (b - a);

  let pick = (h2 >>> 9) % ARCH_TOTAL, A = ARCH[0];
  for (const a of ARCH) { if (pick < a.w) { A = a; break; } pick -= a.w; }

  const lz = Math.clz32(h2);
  const f = {
    file: meta, hash: h2, arch: A.key,
    rarity: lz >= 8 ? "Mythic" : lz >= 5 ? "Legendary" : lz >= 3 ? "Rare" : lz >= 1 ? "Uncommon" : "Common",
    ghost: meta.size === 0,
    pFront: R(A.pF), pBack: R(A.pB), depth: R(A.dep), girth: R(A.gir), stretch: R(A.stretch),
    belly: 1.02 + r() * 0.44, arch2: 0.02 + r() * 0.07, headRound: 0.20 + r() * 0.34,
    tail: A.tails[(h2 >>> 3) % A.tails.length],
    tailLen: 0.26 + r() * 0.26, tailH: 0.28 + r() * 0.30,
    dorsalH: R(A.dor), dorsalA: 0.26 + r() * 0.10, dorsalB: 0.58 + r() * 0.16,
    analH: 0.08 + r() * 0.11, pectH: 0.12 + r() * 0.11,
    eyeR: 0.052 + r() * 0.034,
    bill: A.bill && r() < A.bill, spikes: !!A.spikes,
    lure: A.lure && r() < A.lure, barbel: A.barbel && r() < A.barbel, dor2: !!A.dor2,
    pattern: PATTERNS[(h2 >>> 6) % 4], patFreq: 6 + r() * 12,
    hue: (fam.hue + (r() * 44 - 22) + 360) % 360,
    sat: 16 + r() * 22,          // muted: OSRS never goes saturated
    lig: 34 + r() * 20,
    wobble: r(),
    /* the pattern ink, as an HSL offset from the body; pallor washes it toward the ghost */
    mark: [((h2 >>> 21) % 44) - 22, 16, -22], pallor: 0,
    lureHex: 0xD9CE9A, lureK: 1,
  };
  f.cm = clamp(3 + Math.log2(meta.size + 1) * 2.7, 2, 170) * (meta.size > 5e8 ? 1.45 : 1);
  /* the promise of the whole thing: bigger file, bigger animal */
  const st = clamp(Math.log2(meta.size + 1) / 31, 0, 1);
  f.scale01 = 0.50 + 0.50 * st;
  f.icon01 = 0.72 + 0.28 * st;
  const nouns = NOUN[A.key];
  const ni = (h2 >>> 19) % nouns.length;
  f.noun = nouns[ni];
  f.speciesKey = f.ghost ? "special/ghost" : A.key + "/" + ni;
  f.name = f.ghost ? "Ghost Minnow" : PRE[(h2 >>> 13) % PRE.length] + " " + f.noun;
  if (f.ghost) { f.rarity = "Mythic"; f.sat = 6; f.lig = 68; f.noun = "Ghost Minnow"; f.pallor = 1; return f; }

  /* a form keeps the body the hash grew and changes only what it wears */
  const m = formFor(h2, A.key, s);
  if (m) {
    const rf = mulberry32(h2 ^ 0x5EA5011D);
    for (const k in m.jitter) f[k] = m.jitter[k][0] + rf() * (m.jitter[k][1] - m.jitter[k][0]);
    Object.assign(f, m.set);
    f.season = m.season; f.noun = m.noun; f.speciesKey = m.key;
    f.name = FORM_PRE[(h2 >>> 13) % FORM_PRE.length] + " " + m.noun;
  }
  return f;
}

/* Completion, in one place. The dex is the species you could catch today plus
   any you already have: an October catch stays as a trophy all year, but an
   empty October slot never shows, or counts against you, outside October. */
export const dexRows = (dex, s = SEASON) => SPECIES.filter(sp => inSeason(sp, s) || dex[sp.key]);
export function dexProgress(dex, s = SEASON) {
  const rows = dexRows(dex, s);
  return { n: rows.filter(sp => dex[sp.key]).length, total: rows.length };
}
