/* October. Everything seasonal is data tagged `season: "halloween"` plus a few
   small hooks; the genome, the dex and the stylesheet pick it up through
   inSeason and [data-season], so nothing else in the site asks the date. */
import { HALLOWEEN, season, halloween, eve, inSeason, markSeason } from "./season.js";
import { fishIcon } from "./favicon.mjs";

/* The forms: an existing archetype in costume. A costume is a palette and a
   feature -- `jitter` ranges drawn from the hash, `set` fields laid on top --
   never new geometry, so it is built, dithered and inked by the same pipeline
   as every other fish and sits in the set instead of on top of it.

   Who wears one is decided by the hash alone. In October one in TURN of an
   archetype's hashes comes back in its costume; the calendar switches that
   slice on and off but never chooses who is in it, so a file is the same fish
   on the 2nd as on the 30th, and the same plain fish again in November. The
   eve deliberately does not widen the slice: that would re-roll files for one
   night a year. Its better odds go to things a file never promised -- the
   free casts and the monster, below. */
export const TURN = 6;
export const FORM_PRE = ["Hollow", "Grave", "Candle", "Moth", "Crypt", "Ember", "Witching", "Cobweb", "Gloam", "Barrow"];
export const FORMS = [
  { season: HALLOWEEN, key: "halloween/pumpkinseed", arch: "perch", noun: "Pumpkinseed",
    jitter: { hue: [21, 29], sat: [54, 62], lig: [47, 53], patFreq: [10, 13] },
    set: { pattern: "bands", mark: [-8, 4, -20] } },
  { season: HALLOWEEN, key: "halloween/bone-eel", arch: "eel", noun: "Bone Eel",
    jitter: { hue: [38, 46], sat: [10, 16], lig: [76, 82], patFreq: [16, 19] },
    set: { pattern: "bands", mark: [0, -6, -66] } },
  { season: HALLOWEEN, key: "halloween/wraith-ray", arch: "flat", noun: "Wraith Ray",
    jitter: { hue: [258, 274], sat: [16, 24], lig: [56, 64], patFreq: [11, 15] },
    set: { pattern: "spots", mark: [14, 12, -34], pallor: 0.42 } },
  { season: HALLOWEEN, key: "halloween/lantern-angler", arch: "angler", noun: "Lantern Angler",
    jitter: { hue: [262, 278], sat: [16, 24], lig: [19, 25] },
    set: { pattern: "stripe", mark: [-226, 34, 30], lure: true, lureHex: 0xFFB43C, lureK: 1.7 } },
];

/* The Fish button with no file casts a sample, and a sample carries no
   promise, so October stocks the pond: each of these comes up in costume, and
   on the eve there are more of them. */
const SAMPLES = [
  { season: HALLOWEEN, name: "pumpkin-carving.heic", size: 2800036, type: "image/heic" },
  { season: HALLOWEEN, name: "haunted-hayride-tickets.pdf", size: 412021, type: "application/pdf" },
  { season: HALLOWEEN, name: "costume-final-v2.psd", size: 48000005, type: "image/vnd.adobe.photoshop" },
  { season: HALLOWEEN, name: "seance-notes.md", size: 6106, type: "text/markdown" },
  { season: HALLOWEEN, eve: true, name: "trick-or-treat-route.gpx", size: 88027, type: "application/gpx+xml" },
  { season: HALLOWEEN, eve: true, name: "monster-mash.mp3", size: 3900152, type: "audio/mpeg" },
  { season: HALLOWEEN, eve: true, name: "candy-ledger.xlsx", size: 41145, type: "application/vnd.ms-excel" },
  { season: HALLOWEEN, eve: true, name: "jack-o-lantern.stl", size: 1200075, type: "model/stl" },
];
export const castPool = (base, s = season, e = eve) =>
  [...base, ...SAMPLES.filter(x => inSeason(x, s) && (e || !x.eve))];

/* The one that got away: a moment, not a fish. It rolls per cast, never per
   file, and the file's own fish bites straight after it. */
export const gotAway = () => halloween && Math.random() < (eve ? 1 / 3 : 1 / 12);

/* extra colours the rarity burst throws in season, alongside the rarity's own */
export const BURST = halloween ? ["#FF8A2A", "#9E6BFF"] : [];

/* the plain fish carved into a jack-o'-lantern: ribs, a stem, a lit eye */
const PUMPKIN_ICON = fishIcon({
  sea: "#26123A", body: "#F08A2B",
  over: `<path d="M12 13 Q16 16 12 19 M18 12 Q21 16 18 20" fill="none" stroke="#B5541A" stroke-width="1.6"/>` +
        `<path d="M15 10 L16 6 L19 7 L18 10 Z" fill="#5B8A2E" stroke="#0B1517" stroke-width="1.2" stroke-linejoin="round"/>` +
        `<path d="M19 17 L21 12.5 L23 17 Z" fill="#FFD45E" stroke="#0B1517" stroke-width="1" stroke-linejoin="round"/>`,
});

/* the page's one seasonal hook: CSS keys off [data-season], the tab wears a pumpkin */
export function dressPage(doc = document) {
  markSeason(doc.documentElement);
  if (!halloween) return;
  let link = doc.querySelector('link[rel~="icon"]');
  if (!link) { link = doc.createElement("link"); link.rel = "icon"; doc.head.appendChild(link); }
  link.href = PUMPKIN_ICON;
}
