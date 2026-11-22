/* lineage -- colour as descent.

   A filesystem is a tree whose levels do not mean the same thing twice.
   `~/code` against `~/music` is a chasm; `src/main/java/com/acme` is five
   levels of nothing. So rank cannot be depth. Rank is where the files actually
   part company: a folder with one folder in it and no files is a hallway and
   splits nothing, and a folder too slight to matter is furniture in its
   parent. What is left is a tree in which every level is a real split.

   The colour wheel is dealt down that tree from whatever folder was opened.
   The first real split shares out the whole wheel, each branch shares out its
   own arc among its branches, and at the bottom a folder's loose files share
   theirs out by kind. Three things fall out of that one rule:

   - colour distance is tree distance. Two files in one project are shades of
     each other; two projects are different colours; nothing outside a branch
     is ever inside its arc.
   - the wheel is always fully spent on the folder you opened. Open your home
     folder and code is one arc of it; open code and every project gets its
     own. The same file is a different colour in each, on purpose: rank is
     relative to where you are standing.
   - a folder with no folders in it falls through to kind, so a flat directory
     is coloured by file type without anything having to decide that.

   This is a finer cut than the ocean's places, and has to be. Places are
   measured in raw headcount because they are packed by area, so one
   node_modules makes furniture of the `src` beside it. Colour is measured on
   a damped count, where sixty files of your own still stand up next to sixty
   thousand of somebody else's. */

const GAP = 0.45;      // share of every arc left empty: a branch is a region, with clear water round it
const DAMP = 0.4;      // weight ~ count^DAMP, or node_modules takes the wheel and the project gets a sliver
const START = 25;      // where the wheel is cut; an offset, not a meaning
const LIGHT = 0.045;   // neighbours alternate lighter and darker, halving with each level down
const MIN_BRANCH = 8;  // fewer files than this is furniture whatever its share
const MIN_ARC = 0.03;  // ...and so is anything that would get under 3% of its parent's arc
const MAX_BRANCH = 24; // past this many siblings the arcs stop being colours

/* Deals the wheel down a directory tree of { seg, children: Map, files,
   count } (the ocean's `buildTree`). Every file gets `shade`, shared with the
   files of its kind in its branch: { hue, arc, light }. Returns every shade
   made, and `top`: what the whole wheel was shared out among, for a legend. */
export function colourTree(root, kinds) {
  const shades = [];
  const deal = (node, lo, span, depth, light) => {
    while (node.files.length === 0 && node.children.size === 1)
      node = node.children.values().next().value;                // a hallway splits nothing

    const kids = [...node.children.values()];
    const weigh = n => Math.pow(n, DAMP);
    const total = kids.reduce((a, k) => a + weigh(k.count), node.files.length ? weigh(node.files.length) : 0);
    const branches = kids
      .filter(k => k.count >= MIN_BRANCH && weigh(k.count) / total >= MIN_ARC)
      .sort((a, b) => b.count - a.count).slice(0, MAX_BRANCH);
    const loose = node.files.slice();
    const drain = n => { loose.push(...n.files); for (const c of n.children.values()) drain(c); };
    for (const k of kids) if (!branches.includes(k)) drain(k);
    const byKind = new Map();
    for (const f of loose) {
      let l = byKind.get(f.fam);
      if (!l) byKind.set(f.fam, l = []);
      l.push(f);
    }

    /* a stable order, so the same folder is the same colours on the next visit */
    const slices = branches.sort((a, b) => (a.seg < b.seg ? -1 : a.seg > b.seg ? 1 : 0))
      .map(kid => ({ kid, n: kid.count }));
    for (const kind of kinds) if (byKind.has(kind)) slices.push({ kind, n: byKind.get(kind).length });
    const sum = slices.reduce((a, s) => a + weigh(s.n), 0);
    const alone = slices.length === 1;
    let at = lo;
    slices.forEach((s, i) => {
      const share = span * weigh(s.n) / sum;
      s.arc = alone ? share : share * (1 - GAP);
      s.light = alone ? light : light + (i % 2 ? 1 : -1) * LIGHT / (depth + 1);
      s.hue = (at + share / 2) % 360;
      const from = at + (share - s.arc) / 2;
      at += share;
      if (s.kid) deal(s.kid, from, s.arc, depth + 1, s.light);
      else {
        const shade = { hue: s.hue, arc: s.arc, light: s.light };
        shades.push(shade);
        for (const f of byKind.get(s.kind)) f.shade = shade;
        s.shade = shade;
      }
    });
    return slices;
  };
  const top = deal(root, START, 360, 0, 0)
    .map(s => ({ name: s.kid ? s.kid.seg : null, kind: s.kind || null, count: s.n, hue: s.hue, light: s.light }));
  return { shades, top };
}

/* OKLCH, because HSL lies about distance: thirty degrees of HSL is two
   different greens or the whole way from orange to yellow. Here equal steps
   look equal, which is the only way twenty projects stay twenty colours.
   Lightness and chroma sit where the old six-family palette sat. */
const L0 = 0.68, C0 = 0.125;
function oklch(L, C, h) {
  const a = C * Math.cos(h * Math.PI / 180), b = C * Math.sin(h * Math.PI / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
  ];
}
const gamma = c => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

/* a shade as the HSL triple (0..1) the rest of the ocean already speaks */
export function shadeHSL(hue, light) {
  let C = C0, rgb;
  /* some hues run out of screen before they run out of chroma */
  do { rgb = oklch(L0 + light, C, hue); C -= 0.005; }
  while (C > 0 && rgb.some(c => c < 0 || c > 1));
  const [r, g, b] = rgb.map(c => gamma(Math.min(1, Math.max(0, c))));
  const hi = Math.max(r, g, b), lo = Math.min(r, g, b), l = (hi + lo) / 2, d = hi - lo;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h / 6, s, l };
}
