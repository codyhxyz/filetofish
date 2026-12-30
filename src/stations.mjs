/* stations -- where the residents live.

   A station is, from most of the ocean, one amber light. Every project on the
   drive has one and they are a single draw call. Only the few nearest you are
   ever more than that: a gondola slung under a buoy, a lantern, some crates,
   the tools of whatever the project is made of, and somebody standing there.

   The furniture is kit() geometry drawn into the fish target, so the dither
   and the ink land on it as they land on a herring. The person is a drawing,
   from diver-art.mjs, on a card that turns to face you. */
import { AdditiveBlending, BufferAttribute, BufferGeometry, DataTexture, DoubleSide,
  Mesh, PlaneGeometry, Points, ShaderMaterial, Vector2, Vector3 } from "three";
import { DIVE_LIGHT } from "./dive-light.mjs";
import * as diverArt from "./diver-art.mjs";
import { kit } from "./kit.mjs";

const TAU = Math.PI * 2;

/* a station's own space: the deck is y = 0 and +z is its front */
const LANTERN = [-2.6, 4.45, 1.4];
const STAND = [-0.4, 0, 0.6];             // the diver's feet
const PERCH = [-2.8, 0, 0.9];            // the clipboard's stand, which is what they study
const TALL = 5, HEAD = 3.25;             // the diver, and how high the helmet's centre is

const RIGS = 6, REACH = 260;             // how many stations are ever built, and how near
const NOTICE = 45, FORGET = 70;          // they look up inside the one, and go back to work past the other
const NOTICE_FOR = 0.5, WAVE_FOR = 2.5;
const LEAVE_FOR = 0.6, RETURN_FOR = 0.9; // after a dive: swimming out of sight, then coming back in at the deck
const DRAWINGS = 12;                     // divers kept drawn: twice the rigs, so a crossing never redraws
const BUBBLES = 120, PUFF = 3, BUBBLE_LIFE = 4.5;
const BOB = 0.2, BOB_RATE = 0.7;

/* ============================================================ the furniture
   Flat colours near the dither's own five levels, so a lit face comes through
   clean. The fourth number is how much a thing shines by itself. */
const PAINT = [];
const paint = (r, g, b, glow = 0) => PAINT.push([r, g, b, glow]) - 1;
const PLANK = paint(0.75, 0.50, 0.25), TIMBER = paint(0.38, 0.25, 0.14), ROPE = paint(0.75, 0.68, 0.48);
const ORANGE = paint(1.00, 0.36, 0.16), WHITE = paint(1.00, 0.94, 0.82), TEAL = paint(0.12, 0.50, 0.50);
const IRON = paint(0.20, 0.23, 0.27), STEEL = paint(0.55, 0.62, 0.66), BRASS = paint(1.00, 0.70, 0.24);
const PAPER = paint(1.00, 0.95, 0.80), RED = paint(0.75, 0.20, 0.16), GLASS = paint(0.40, 0.75, 0.72, 0.15);
const SPECIMEN = paint(0.55, 1.00, 0.72, 0.55), SCREEN = paint(0.30, 1.00, 0.55, 0.85);
const FLAME = paint(1.00, 0.80, 0.42, 1);

/* a ring of short tubes. `a` and `b` are the two axes it lies across. */
function hoop(k, c, r, thick, a, b, colours, seg = 10) {
  const at = i => c.map((v, n) => v + r * (Math.cos(i / seg * TAU) * a[n] + Math.sin(i / seg * TAU) * b[n]));
  for (let i = 0; i < seg; i++) k.tube(at(i), at(i + 1), thick, thick, colours[i % colours.length], 5);
}
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
function crate(k, x, y, z, w, h, d) {
  k.box(x, y + h / 2, z, w, h, d, PLANK);
  for (const s of [0.1, h - 0.1]) k.box(x, y + s, z, w + 0.1, 0.2, d + 0.1, TIMBER);
}

function common(k) {
  /* the deck, its plank lines, and two bearers under it */
  k.box(0, -0.15, 0, 8.2, 0.3, 5.2, PLANK);
  for (const z of [-1.56, -0.52, 0.52, 1.56]) k.box(0, 0.01, z, 8.2, 0.06, 0.1, TIMBER);
  for (const x of [-3, 3]) k.box(x, -0.5, 0, 0.45, 0.4, 5.4, TIMBER);
  k.box(0, -0.2, 2.62, 8.4, 0.5, 0.2, TIMBER);
  /* the mooring: it goes down until you cannot see it, which is what makes
     this somewhere rather than something floating past */
  k.tube([0, -0.4, 0], [0, -10, 0], 0.09, 0.09, ROPE, 5);
  /* a yoke across the top, so the ropes stay out to the sides and nothing
     hangs in front of whoever is talking to you */
  k.box(0, 6.4, 0, 8.4, 0.28, 0.28, TIMBER);
  for (const x of [-4, 4]) {
    for (const z of [-2.45, 2.45]) k.tube([x, 6.4, 0], [x, 0, z], 0.075, 0.075, ROPE, 4);
    k.tube([x * 0.45, 6.5, 0], [0, 7.7, 0], 0.075, 0.075, ROPE, 4);
  }
  /* the buoy that holds it all up */
  k.tube([0, 7.4, 0], [0, 8.3, 0], 0.4, 1.45, ORANGE, 10);
  k.tube([0, 8.3, 0], [0, 8.9, 0], 1.45, 1.45, WHITE, 10);
  k.tube([0, 8.9, 0], [0, 9.8, 0], 1.45, 0.55, ORANGE, 10);
  k.tube([0, 9.8, 0], [0, 11, 0], 0.08, 0.08, IRON, 4);
  k.box(0.5, 10.7, 0, 0.9, 0.5, 0.08, TEAL);
  /* the lantern, on its tether, out in front where it lights everything */
  const [lx, ly, lz] = LANTERN;
  k.box(lx, 6.4, lz / 2, 0.2, 0.2, lz + 0.3, TIMBER);
  k.tube([lx, 6.3, lz], [lx, ly + 0.75, lz], 0.06, 0.06, ROPE, 4);
  k.box(lx, ly + 0.66, lz, 0.75, 0.2, 0.75, IRON);
  k.box(lx, ly - 0.6, lz, 0.85, 0.2, 0.85, IRON);
  for (const x of [-0.33, 0.33]) for (const z of [-0.33, 0.33])
    k.tube([lx + x, ly - 0.6, lz + z], [lx + x, ly + 0.66, lz + z], 0.05, 0.05, IRON, 4);
  k.ball(lx, ly, lz, 0.38, 0.5, 0.38, FLAME, 8, 5);
  /* the clipboard, propped up where the light is */
  const [px, , pz] = PERCH;
  k.tube([px, 0, pz], [px, 1.5, pz], 0.1, 0.08, TIMBER, 5);
  k.box(px, 1.5, pz, 1.1, 0.12, 0.5, TIMBER);
  k.box(px, 2.15, pz - 0.05, 0.95, 1.25, 0.1, PLANK);
  k.box(px, 2.08, pz + 0.02, 0.75, 0.95, 0.08, PAPER);
  k.box(px, 2.72, pz + 0.02, 0.4, 0.18, 0.16, BRASS);
  /* a crate of specimens, and the rail behind */
  crate(k, -3, 0, -1.6, 1.7, 1.2, 1.4);
  for (const [x, h] of [[-3.45, 0.9], [-2.75, 0.65]]) {
    k.tube([x, 1.2, -1.5], [x, 1.2 + h, -1.5], 0.27, 0.27, GLASS, 7);
    k.box(x, 1.26 + h, -1.5, 0.5, 0.14, 0.5, BRASS);
    k.ball(x, 1.2 + h * 0.45, -1.28, 0.15, 0.2, 0.1, SPECIMEN, 6, 4);
  }
  for (const x of [-1.4, 0.2, 1.6]) k.tube([x, 0, -2.4], [x, 1.4, -2.4], 0.09, 0.08, TIMBER, 5);
  k.box(0.1, 1.4, -2.4, 3.3, 0.14, 0.16, TIMBER);
  /* a lifebuoy, balancing the lantern at the other end of the yoke */
  k.tube([3.1, 6.3, 0], [3.1, 5.75, 0], 0.05, 0.05, ROPE, 4);
  hoop(k, [3.1, 5.2, 0], 0.5, 0.17, X, Y, [WHITE, WHITE, RED], 9);
}

/* what the researcher works with, by what the project is mostly made of. It
   all stands at the back right, clear of them and of each other's outline. */
const KINDS = {
  image(k) {                             // a camera on a tripod
    for (const [x, z] of [[-0.95, 0.5], [0.95, 0.5], [0, -1.1]])
      k.tube([2.6 + x, 0, -0.8 + z], [2.6, 2.4, -0.8], 0.09, 0.1, BRASS, 5);
    k.box(2.6, 2.9, -0.8, 1.7, 1.1, 0.9, IRON);
    k.box(2.6, 3.52, -0.8, 0.7, 0.2, 0.6, STEEL);
    k.tube([2.6, 2.9, -0.4], [2.6, 2.9, 0.25], 0.42, 0.5, STEEL, 9);
    k.tube([2.6, 2.9, 0.25], [2.6, 2.9, 0.3], 0.36, 0.36, GLASS, 9);
    k.tube([3.75, 3.2, -0.9], [3.75, 3.2, -0.6], 0.2, 0.5, WHITE, 8);
    k.box(3.55, 3.0, -0.85, 0.5, 0.12, 0.12, IRON);
  },
  video(k) {                             // a projector, two reels up
    crate(k, 2.7, 0, -0.9, 2, 1.1, 1.3);
    k.box(2.7, 1.7, -0.9, 1.7, 1.1, 0.8, IRON);
    k.tube([1.85, 1.75, -0.9], [1.35, 1.75, -0.9], 0.25, 0.34, BRASS, 8);
    for (const [x, y, r] of [[1.95, 3.1, 0.85], [3.45, 3.0, 0.75]]) {
      k.tube([x, y, -1], [x, y, -0.8], r, r, STEEL, 12);
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * TAU, hx = x + Math.cos(a) * r * 0.58, hy = y + Math.sin(a) * r * 0.58;
        k.tube([hx, hy, -0.8], [hx, hy, -0.76], r * 0.22, r * 0.22, IRON, 6);
      }
      k.tube([x, y, -0.8], [x, y, -0.7], 0.12, 0.12, BRASS, 6);
    }
  },
  audio(k) {                             // a horn, and a hydrophone over the side
    crate(k, 2.5, 0, -1, 1.7, 1.3, 1.4);
    k.tube([2.5, 1.3, -1], [2.5, 1.55, -1], 0.6, 0.6, IRON, 10);
    k.tube([2.5, 1.55, -1], [2.9, 2.5, -1.1], 0.1, 0.16, BRASS, 7);
    k.tube([2.9, 2.5, -1.1], [2.45, 3.1, -0.6], 0.16, 0.4, BRASS, 9);
    k.tube([2.45, 3.1, -0.6], [2.05, 3.5, 0.1], 0.4, 1.0, BRASS, 9);
    k.tube([2.05, 3.5, 0.1], [2.04, 3.51, 0.12], 0.8, 0.8, TIMBER, 9);
    k.tube([3.7, 0, 1.2], [4.5, 1.6, 1.2], 0.09, 0.07, TIMBER, 5);
    k.tube([4.5, 1.6, 1.2], [4.5, -2.2, 1.2], 0.05, 0.05, ROPE, 4);
    k.ball(4.5, -2.6, 1.2, 0.26, 0.5, 0.26, IRON, 7, 5);
    k.tube([4.5, -2.5, 1.2], [4.5, -2.35, 1.2], 0.3, 0.3, ORANGE, 7);
  },
  code(k) {                              // a terminal, left on
    k.box(2.6, 1.4, -0.9, 2.7, 0.2, 1.8, TIMBER);
    for (const x of [1.45, 3.75]) k.box(x, 0.65, -0.9, 0.22, 1.3, 1.5, TIMBER);
    k.box(2.6, 2.55, -1.1, 2.1, 1.8, 1.2, WHITE);
    k.box(2.6, 2.65, -0.48, 1.7, 1.25, 0.08, SCREEN);
    for (const [y, w] of [[3.0, 0.9], [2.75, 1.3], [2.5, 0.6], [2.25, 1.1]])
      k.box(1.88 + w / 2, y, -0.42, w, 0.1, 0.06, IRON);
    k.box(2.6, 1.56, -0.25, 1.6, 0.14, 0.45, STEEL);
  },
  doc(k) {                               // books, and one of them open
    let y = 0;
    for (const [w, h, x, c] of [[2.1, 0.5, 0, RED], [1.9, 0.4, 0.12, TEAL], [2.0, 0.5, -0.1, BRASS],
      [1.7, 0.4, 0.05, ORANGE], [1.8, 0.45, -0.06, TEAL]]) {
      k.box(2.7 + x, y + h / 2, -0.9, w, h, 1.4, c);
      k.box(2.7 + x + 0.05, y + h / 2, -0.85, w - 0.02, h * 0.55, 1.4, PAPER);
      y += h;
    }
    for (const s of [-1, 1]) {
      k.tube([2.7, y + 0.1, -0.8], [2.7 + s * 0.95, y + 0.65, -0.8], 0.12, 0.12, PAPER, 4);
      k.box(2.7 + s * 0.5, y + 0.55, -1.0, 0.95, 0.9, 0.1, PAPER);
    }
    k.box(2.7, y + 0.5, -1.08, 2.1, 1.05, 0.1, RED);
  },
  archive(k) {                           // two chests, strapped
    for (const [x, y, z, w, h, r] of [[2.6, 0, -0.9, 2.5, 1.0, 0.7], [2.75, 1.7, -0.95, 1.6, 0.7, 0.5]]) {
      k.box(x, y + h / 2, z, w, h, r * 2, PLANK);
      k.tube([x - w / 2, y + h, z], [x + w / 2, y + h, z], r, r, TIMBER, 10);
      for (const s of [-0.36, 0.36]) {
        k.box(x + s * w, y + h / 2, z, 0.2, h + 0.02, r * 2 + 0.1, BRASS);
        k.tube([x + s * w - 0.1, y + h, z], [x + s * w + 0.1, y + h, z], r + 0.05, r + 0.05, BRASS, 10);
      }
      k.box(x, y + h - 0.05, z + r + 0.03, 0.34, 0.4, 0.14, BRASS);
    }
  },
  other(k) {                             // nets: one to dip, one hung up to dry
    k.tube([2.0, 0, -1.4], [2.7, 2.3, -1.2], 0.09, 0.09, TIMBER, 5);
    hoop(k, [2.9, 3.2, -1.15], 0.9, 0.1, X, Y, [BRASS]);
    for (const s of [-0.45, 0, 0.45]) {
      const h = Math.sqrt(0.81 - s * s);
      k.tube([2.9 + s, 3.2 - h, -1.15], [2.9 + s, 3.2 + h, -1.15], 0.045, 0.045, ROPE, 4);
      k.tube([2.9 - h, 3.2 + s, -1.15], [2.9 + h, 3.2 + s, -1.15], 0.045, 0.045, ROPE, 4);
    }
    k.tube([3.1, 0, 0], [3.1, 1.1, 0], 0.55, 0.7, STEEL, 9);
    k.tube([3.1, 1.1, 0], [3.1, 1.14, 0], 0.6, 0.6, TEAL, 9);
    for (let i = 0; i < 4; i++) {
      k.ball(-1.0 + i * 0.75, 1.42, -2.3, 0.2, 0.2, 0.2, ORANGE, 6, 4);
      k.tube([-1.0 + i * 0.75, 1.4, -2.3], [-0.6 + i * 0.75, 0.1, -2.3], 0.05, 0.05, ROPE, 4);
      k.tube([-0.6 + i * 0.75, 1.4, -2.3], [-1.0 + i * 0.75, 0.1, -2.3], 0.05, 0.05, ROPE, 4);
    }
  },
};

/* built once a kind and shared by every rig that ever shows it. The colour
   goes on the vertices rather than through a chain of ifs on the part. */
const built = {};
function furniture(kind) {
  if (built[kind]) return built[kind];
  if (!KINDS[kind]) throw new Error("no station for a project of " + kind);
  const k = kit();
  common(k); KINDS[kind](k);
  const g = k.geo(), part = g.attributes.part, c = new Float32Array(part.count * 4);
  for (let i = 0; i < part.count; i++) c.set(PAINT[part.getX(i)], i * 4);
  g.deleteAttribute("part");
  g.setAttribute("paint", new BufferAttribute(c, 4));
  return built[kind] = g;
}

/* ============================================================ shaders */
const glsl = n => n.toFixed(4);
/* Everything that sways does it on this clock, which reduced motion stops. The
   phase comes from where the station is (phaseOf), so the lantern's glow (a point) and
   the lantern itself (a mesh) agree without either being told. */
const SWAY = still => `
float sway(){ return ${still ? "0.0" : "uTime"}; }
float breath(float phase){ return 1.0 + 0.10 * sin(sway() * 0.9 + phase); }`;
const phaseOf = (x, z) => x * 0.37 + z * 0.23;

/* The lantern is the only warm thing down here, so it does the lighting: what
   it does not reach is left in a dim, cold version of its own colour. */
const PROP_VS = `
attribute vec4 paint;
varying vec3 vN, vW, vLamp; varying vec4 vPaint; varying float vY, vPhase;
void main(){
  vPaint = paint; vY = position.y;
  vPhase = modelMatrix[3].x * 0.37 + modelMatrix[3].z * 0.23;   // phaseOf
  vN = normalize(mat3(modelMatrix) * normal);
  vLamp = (modelMatrix * vec4(${LANTERN.map(glsl).join(", ")}, 1.0)).xyz;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const propFS = (floor, still) => `
precision highp float;
uniform vec3 uWater; uniform float uFog, uTime;
${DIVE_LIGHT}
varying vec3 vN, vW, vLamp; varying vec4 vPaint; varying float vY, vPhase;
${SWAY(still)}
void main(){
  float glow = vPaint.a, away = length(cameraPosition - vW);
  vec3 N = normalize(vN);
  if (dot(N, cameraPosition - vW) < 0.0) N = -N;           // the kit does not fuss over winding
  vec3 L = vLamp - vW; float r = length(L);
  /* hard bands, like everything else that is drawn here */
  float warm = (dot(N, L / max(r, 0.001)) * 0.5 + 0.5) * 2.0 / (1.0 + r * r * 0.045);
  warm = floor(clamp(warm, 0.0, 0.999) * 5.0) / 4.0;
  float top = step(0.35, N.y);
  vec3 light = vec3(0.55, 0.85, 1.00) * (0.26 + 0.14 * top) + vec3(1.00, 0.72, 0.40) * warm;
  light = mix(light, vec3(1.08) * breath(vPhase), glow);
  vec3 col = vPaint.rgb * (light * ambient() + diveLight(vW));
  float f = clamp(1.0 - exp(-away * uFog), 0.0, 1.0);
  col = mix(col, uWater, f * mix(0.5, 0.1, glow));
  float vis = 1.0 - f * (1.0 - glow * 0.7);
  vis *= 1.0 - smoothstep(${glsl(REACH * 0.8)}, ${glsl(REACH * 0.98)}, away);  // the rig arrives; it does not pop
  vis *= 1.0 - smoothstep(2.5, 9.5, -vY);                  // the mooring goes down into the dark
  gl_FragColor = vec4(col, ${glsl(floor)} + ${glsl(1 - floor)} * vis);
}`;

/* --- the glow you see from across the ocean -------------------------------
   Additive in the water pass, so it lies behind the inked lantern as a halo
   and has no outline of its own. It eats a third of the fog a fish does: a
   light carries further than a shape. The size is capped because a phone pays
   for every one of those pixels, and near to, the lantern itself takes over. */
const LAMP_VS = still => `
attribute float phase;
uniform float uTime, uFog, uHush; uniform vec2 uView;
varying float vA, vFar;
${SWAY(still)}
void main(){
  vec3 p = position;
  p.y += ${glsl(BOB)} * sin(sway() * ${glsl(BOB_RATE)} + phase);
  float d = length(p - cameraPosition);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  gl_PointSize = clamp(8.0 * uView.x * projectionMatrix[1][1] / max(1.0, d), 6.0 * uView.y, 340.0 * uView.y);
  vFar = smoothstep(25.0, 120.0, d);
  vA = breath(phase) * exp(-d * uFog * 0.35) * (1.0 - smoothstep(900.0, 1600.0, d))
     * mix(0.55, 1.0, smoothstep(8.0, 60.0, d)) * (1.0 - uHush);
}`;
const LAMP_FS = `
precision mediump float;
varying float vA, vFar;
void main(){
  float r = min(1.0, length(gl_PointCoord - 0.5) * 2.0);
  float halo = (1.0 - r) * (1.0 - r) * 0.55;
  float core = (1.0 - smoothstep(0.08, 0.30, r)) * vFar;
  gl_FragColor = vec4(mix(vec3(1.00, 0.58, 0.20), vec3(1.00, 0.86, 0.58), core), min(1.0, halo + core) * vA);
}`;

/* --- bubbles ---------------------------------------------------------------
   Born and forgotten: the shader works out where each has got to from when it
   started, so nothing is uploaded unless there is a new one. */
const BUB_VS = `
attribute vec2 born;                     // when, and a number of its own
uniform float uTime, uFog, uHush; uniform vec2 uView;
varying float vA;
void main(){
  float age = uTime - born.x, k = age / ${glsl(BUBBLE_LIFE)};
  if (k < 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; vA = 0.0; return; }
  vec3 p = position;
  p.y += age * (2.0 + born.y);
  p.x += sin(age * 3.1 + born.y * 40.0) * 0.22 * min(1.0, age);
  p.z += cos(age * 2.7 + born.y * 23.0) * 0.22 * min(1.0, age);
  float d = length(p - cameraPosition);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  gl_PointSize = clamp((0.09 + 0.12 * born.y) * uView.x * projectionMatrix[1][1] / max(1.0, d), 1.5 * uView.y, 22.0 * uView.y);
  vA = smoothstep(0.0, 0.05, k) * (1.0 - smoothstep(0.6, 1.0, k)) * exp(-d * uFog * 2.0)
     * (1.0 - smoothstep(60.0, 130.0, d)) * (1.0 - 0.85 * uHush);
}`;
const BUB_FS = `
precision mediump float;
varying float vA;
void main(){
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r = length(q);
  if (r > 1.0) discard;
  float a = 0.18 + 0.6 * smoothstep(0.55, 0.85, r) + 0.6 * (1.0 - smoothstep(0.16, 0.30, length(q + vec2(0.35, 0.35))));
  gl_FragColor = vec4(0.80, 0.94, 1.00, min(1.0, a) * vA);
}`;

/* ============================================================ the diver
   The one part of this file that knows the body is a drawing. `makeBody` hands
   back an object with a place, a frame, a way it is facing and how much of it
   is there; what it is made of stays in here. The card's origin is the
   helmet's centre, so where a diver is and where you look at them are the
   same place. */
const BODY_VS = `
uniform float uFrame, uFlip;
varying vec2 vUv; varying vec3 vW;
void main(){
  /* the atlas is one row with its first line at the top, and they face right */
  vUv = vec2(mix(uv.x, 1.0 - uv.x, uFlip), 1.0 - uv.y);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const bodyFS = (floor, frames) => `
precision highp float;
uniform sampler2D tDiver;
uniform vec3 uWater, uLantern; uniform float uFog, uFrame, uFade;
${DIVE_LIGHT}
varying vec2 vUv; varying vec3 vW;
void main(){
  vec4 s = texture2D(tDiver, vec2((uFrame + clamp(vUv.x, 0.001, 0.999)) / ${glsl(frames)}, vUv.y));
  if (s.a < 0.5 || uFade < 0.01) discard;
  float glow = 1.0 - step(0.9, s.a);                       // 200 is a light, 255 is a person
  float r = length(uLantern - vW);
  float warm = min(1.0, 1.7 / (1.0 + r * r * 0.045));
  vec3 light = vec3(0.60, 0.88, 1.00) * 0.62 + vec3(1.00, 0.72, 0.40) * 0.62 * warm;
  /* whoever is carrying the lamp stands behind it: without this their own beam
     would cut a bright wedge out of their chest */
  vec3 lit = light * ambient() + diveLight(vW) * smoothstep(4.0, 6.0, length(vW - uLampPos));
  /* with every other light gone the visor and the lamp are what is left of them */
  vec3 col = s.rgb * mix(lit, vec3(mix(1.05, 0.45, uHush)), glow);
  float f = clamp(1.0 - exp(-length(cameraPosition - vW) * uFog), 0.0, 1.0);
  col = mix(col, uWater, f * mix(0.5, 0.1, glow));
  float vis = (1.0 - f * (1.0 - glow * 0.7)) * uFade;
  gl_FragColor = vec4(col, ${glsl(floor)} + ${glsl(1 - floor)} * vis);
}`;

function bodyMaker({ FRAME, FRAMES, drawDiver }, shared, floor) {
  const at = name => {
    const i = FRAMES.indexOf(name);
    if (i < 0) throw new Error("the diver was never drawn doing " + name);
    return i;
  };
  const F = { study: [at("study0"), at("study1")], notice: at("notice"), wave: [at("wave0"), at("wave1")],
    idle: at("idle0"), blink: at("blink"), talk: [at("talk0"), at("talk1")],
    swim: [at("swim0"), at("swim1"), at("swim2"), at("swim1")], point: at("point") };
  const card = new PlaneGeometry(TALL * FRAME.w / FRAME.h, TALL).translate(0, TALL / 2 - HEAD, 0);
  const vertexShader = BODY_VS, fragmentShader = bodyFS(floor, FRAMES.length);
  const drawn = new Map();               // station -> texture, longest unused first

  function texture(st) {
    let tex = drawn.get(st);
    drawn.delete(st);
    if (!tex) {
      /* DataTexture is nearest-filtered and unflipped to begin with */
      tex = new DataTexture(drawDiver(st.look), FRAME.w * FRAMES.length, FRAME.h);
      tex.needsUpdate = true;
      for (const [old, t] of drawn) {
        if (drawn.size < DRAWINGS) break;
        if (!old.rig) { t.dispose(); drawn.delete(old); }
      }
    }
    drawn.set(st, tex);
    return tex;
  }

  function makeBody() {
    const u = { ...shared, tDiver: { value: null }, uFrame: { value: 0 }, uFlip: { value: 0 },
      uFade: { value: 1 }, uLantern: { value: new Vector3() } };
    const mesh = new Mesh(card, new ShaderMaterial({ vertexShader, fragmentShader, uniforms: u, side: DoubleSide }));
    mesh.name = "resident";
    return {
      mesh, lantern: u.uLantern.value,
      wear(st) { u.tDiver.value = texture(st); },
      /* (fx, fz) is the way they are facing and `pitch` how steeply they swim.
         A drawing only has a left and a right, so it keeps the one it has
         until they have clearly turned: head on, it would flicker. */
      show(st, camera, x, y, z, frame, fx, fz, pitch, fade) {
        const yaw = Math.atan2(camera.position.x - x, camera.position.z - z);
        const across = (fx * Math.cos(yaw) - fz * Math.sin(yaw)) / (Math.hypot(fx, fz) || 1);
        if (Math.abs(across) > 0.2) st.flip = across < 0 ? 1 : 0;
        const lean = pitch * Math.abs(across) * 0.8;
        mesh.position.set(x, y, z);
        mesh.rotation.set(0, yaw, st.flip ? -lean : lean);
        u.uFrame.value = frame; u.uFlip.value = st.flip; u.uFade.value = fade;
      },
    };
  }
  function forget() {
    for (const tex of drawn.values()) tex.dispose();
    drawn.clear();
  }
  return { F, makeBody, forget, card };
}

/* ============================================================ the stations */
const STUDY = 0, NOTICED = 1, WAVING = 2, IDLE = 3;
const HOME = 0, LEADING = 1, LEAVING = 2, RETURNING = 3;   // where they are in relation to their own deck

export function createStations({ fishScene, waterScene, uniforms, floor, reducedMotion }, art = diverArt) {
  const { uWater, uFog, uTime, uHush, uLampPos, uLampDir, uLampPow, uFloodPow } = uniforms;
  const night = { uHush, uLampPos, uLampDir, uLampPow, uFloodPow };
  const uView = { value: new Vector2(800, 1) };            // the drawing buffer's height, and its pixel ratio

  const propMat = new ShaderMaterial({ vertexShader: PROP_VS, fragmentShader: propFS(floor, reducedMotion),
    uniforms: { uWater, uFog, uTime, ...night }, side: DoubleSide });
  const lampMat = new ShaderMaterial({ vertexShader: LAMP_VS(reducedMotion), fragmentShader: LAMP_FS,
    uniforms: { uTime, uFog, uHush, uView }, transparent: true, depthWrite: false, blending: AdditiveBlending });
  const bubMat = new ShaderMaterial({ vertexShader: BUB_VS, fragmentShader: BUB_FS,
    uniforms: { uTime, uFog, uHush, uView }, transparent: true, depthWrite: false });
  const { F, makeBody, forget, card } = bodyMaker(art, { uWater, uFog, ...night }, floor);

  /* a point is sized in pixels, and only the renderer knows how many it has */
  const buffer = new Vector2();
  const measure = renderer => {
    renderer.getDrawingBufferSize(buffer);
    uView.value.set(buffer.y, renderer.getPixelRatio());
  };
  const points = (name, geo, mat) => {
    const p = new Points(geo, mat);
    p.name = name; p.visible = false;
    p.frustumCulled = false;             // the shader moves them, so no box would be true
    p.onBeforeRender = measure;
    waterScene.add(p);
    return p;
  };
  const lamps = points("station-lanterns", new BufferGeometry(), lampMat);
  const bubGeo = new BufferGeometry();
  const bubPos = new BufferAttribute(new Float32Array(BUBBLES * 3), 3);
  const bubBorn = new BufferAttribute(new Float32Array(BUBBLES * 2).fill(-1e6), 2);
  bubGeo.setAttribute("position", bubPos); bubGeo.setAttribute("born", bubBorn);
  const bubbles = points("station-bubbles", bubGeo, bubMat);
  let bubNext = 0, bubLast = -1e6;

  const rigs = [];
  for (let i = 0; i < RIGS; i++) {
    const props = new Mesh(card, propMat), body = makeBody();
    props.name = "station";
    props.visible = body.mesh.visible = false;
    fishScene.add(props, body.mesh);
    rigs.push({ st: null, props, body });
  }

  let list = [], now = 0, clock = 0;     // `clock` is `now`, or stopped for reduced motion
  const pick = new Array(RIGS).fill(null), pickD = new Float64Array(RIGS);

  const bob = st => BOB * Math.sin(clock * BOB_RATE + st.phase);
  /* a point of the station's own space, turned with it, into `out` */
  const place = (st, p, out) => {
    const c = Math.cos(st.yaw), s = Math.sin(st.yaw);
    out.x = st.x + p[0] * c + p[2] * s;
    out.y = st.y + p[1];
    out.z = st.z - p[0] * s + p[2] * c;
    return out;
  };
  const spot = { x: 0, y: 0, z: 0 };
  function whereIs(st, out) {
    if (st.where === LEADING || st.where === LEAVING) { out.x = st.ax; out.y = st.ay; out.z = st.az; }
    else { place(st, STAND, out); out.y += HEAD + bob(st); }
    return out;
  }

  function set(next) {
    for (const rig of rigs) release(rig);
    pick.fill(null);
    forget();
    lamps.geometry.dispose();
    bubBorn.array.fill(-1e6); bubBorn.needsUpdate = true; bubLast = -1e6;
    list = next.map(({ x, y, z, kind, look }, i) => {
      const phase = phaseOf(x, z);
      /* `own` is a fraction, so that no two of them blink or turn a page together */
      return { i, x, y, z, kind, look, yaw: 0, phase, own: phase - Math.floor(phase), rig: null,
        mode: STUDY, since: 0, quiet: 1, flip: 0, breathIn: 0, puffs: 0, where: HOME, ax: 0, ay: 0, az: 0 };
    });
    const g = lamps.geometry = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(list.length * 3), 3));
    g.setAttribute("phase", new BufferAttribute(new Float32Array(list.map(st => st.phase)), 1));
    list.forEach(hang);
    lamps.visible = list.length > 0;
  }
  function clear() {
    set([]);
    bubbles.visible = false;
    for (const kind in built) built[kind].dispose();       // off the card only: three sends it again if it is wanted
  }
  function hang(st) {
    place(st, LANTERN, spot);
    const p = lamps.geometry.attributes.position;
    p.setXYZ(st.i, spot.x, spot.y, spot.z);
    p.needsUpdate = true;
  }

  function release(rig) {
    if (rig.st) rig.st.rig = null;
    rig.st = null;
    rig.props.visible = rig.body.mesh.visible = false;
  }
  /* A mooring swings, so a station may as well have swung its front to you by
     the time you can make it out. It is settled here and then left alone, and
     swimming round the back shows you the back. */
  function assign(rig, st, camera) {
    rig.st = st; st.rig = rig;
    if (st.where === HOME) {
      st.yaw = Math.atan2(camera.position.x - st.x, camera.position.z - st.z);
      hang(st);
    }
    rig.props.geometry = furniture(st.kind);
    rig.body.wear(st);
  }

  /* the nearest few, by insertion into a short sorted list. Whoever is off
     their deck on your account comes first however far home is. */
  function choose(camera, leader) {
    const c = camera.position;
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      const st = list[i], dx = st.x - c.x, dy = st.y - c.y, dz = st.z - c.z;
      const d = st === leader || st.where !== HOME ? -1 : dx * dx + dy * dy + dz * dz;
      if (d > REACH * REACH || (n === RIGS && d >= pickD[n - 1])) continue;
      let j = n < RIGS ? n++ : n - 1;
      for (; j > 0 && pickD[j - 1] > d; j--) { pickD[j] = pickD[j - 1]; pick[j] = pick[j - 1]; }
      pickD[j] = d; pick[j] = st;
    }
    for (let j = n; j < RIGS; j++) pick[j] = null;
    for (const rig of rigs) if (rig.st && !pick.includes(rig.st)) release(rig);
    for (let j = 0; j < n; j++) {
      if (pick[j].rig) continue;
      for (const rig of rigs) if (!rig.st) { assign(rig, pick[j], camera); break; }
    }
  }

  const mode = (st, m) => { st.mode = m; st.since = 0; };
  const go = (st, w) => { st.where = w; st.since = 0; };
  /* which of a run of drawings it is time for; reduced motion holds the first */
  const turn = (run, every, own) => run[Math.floor(clock / every + own * run.length) % run.length];
  const awake = st => (now + st.own * 3.7) % 3.7 < 0.13 ? F.blink : F.idle;
  /* the mouth shuts between words, which is not the same as having finished */
  const speak = (st, mouth) => st.quiet > 0.25 ? awake(st) : F.talk[mouth > 0.4 ? 1 : 0];

  function behave(st, camera, dt, player, leader, leading, talking, mouth) {
    st.since += dt;
    /* `leader` is a frame or two behind the dive; until then they stay put */
    if (leading && leader) {
      if (st.where !== LEADING) go(st, LEADING);
      st.ax = leader.x; st.ay = leader.y; st.az = leader.z;
    } else if (st.where === LEADING && !leading && !talking) go(st, LEAVING);
    if (st.where === LEAVING && st.since >= LEAVE_FOR) go(st, RETURNING);
    if (st.where === RETURNING && st.since >= RETURN_FOR) { st.where = HOME; mode(st, IDLE); }

    whereIs(st, spot);
    let { x, y, z } = spot, fx = player.x - x, fz = player.z - z, pitch = 0, fade = 1, frame;
    const d = Math.hypot(fx, player.y - y, fz);
    st.quiet = mouth > 0.05 ? 0 : st.quiet + dt;

    if (st.where === LEADING && leading) {
      fx = -Math.sin(leader ? leader.yaw : 0); fz = -Math.cos(leader ? leader.yaw : 0);
      const pose = leader ? leader.pose : "idle";
      if (pose === "swim") { frame = turn(F.swim, 0.2, 0); pitch = leader.pitch; }
      else frame = pose === "point" ? F.point : pose === "wave" ? turn(F.wave, 0.26, 0) : speak(st, mouth);
    } else if (st.where === LEAVING) {
      /* off home, and out of sight before it matters that home is far away */
      const hx = st.x - st.ax, hy = st.y + HEAD - st.ay, hz = st.z - st.az, far = Math.hypot(hx, hy, hz) || 1;
      const step = Math.min(far, 7 * dt);
      x = st.ax += hx / far * step; y = st.ay += hy / far * step; z = st.az += hz / far * step;
      fx = hx; fz = hz; pitch = Math.asin(hy / far);
      frame = turn(F.swim, 0.2, 0); fade = Math.max(0, 1 - st.since / LEAVE_FOR);
    } else if (st.where === RETURNING) {
      frame = awake(st); fade = Math.min(1, st.since / RETURN_FOR);
    } else if (talking) {
      if (st.mode !== IDLE) mode(st, IDLE);
      frame = speak(st, mouth);
    } else {
      if (st.mode !== STUDY && d > FORGET) mode(st, STUDY);
      else if (st.mode === STUDY && d < NOTICE) mode(st, NOTICED);
      else if (st.mode === NOTICED && st.since >= NOTICE_FOR) mode(st, WAVING);
      else if (st.mode === WAVING && st.since >= WAVE_FOR) mode(st, IDLE);
      if (st.mode === STUDY) {
        const c = Math.cos(st.yaw), s = Math.sin(st.yaw), px = PERCH[0] - STAND[0], pz = PERCH[2] - STAND[2];
        fx = px * c + pz * s; fz = pz * c - px * s;        // turned to the clipboard
        frame = turn(F.study, 1.7, st.own);
      } else frame = st.mode === NOTICED ? F.notice : st.mode === WAVING ? turn(F.wave, 0.26, 0) : awake(st);
    }
    const body = st.rig.body;
    body.show(st, camera, x, y, z, frame, fx, fz, pitch, fade);
    place(st, LANTERN, body.lantern);
    body.lantern.y += bob(st);

    /* a breath now and then. The one leading has a trail, which is asked for. */
    if (reducedMotion || leading || st.where === LEAVING || st.where === RETURNING || d > 90) return;
    if ((st.breathIn -= dt) > 0) return;
    blow(x, y + 0.5, z);
    st.breathIn = ++st.puffs % 3 ? 0.22 : 3.2 + st.own * 1.6;
  }

  function update({ camera, dt, t, visible, player, leaderIndex, leader, talking, mouth }) {
    now = t; clock = reducedMotion ? 0 : t;
    lamps.visible = visible && list.length > 0;
    bubbles.visible = visible && now - bubLast < BUBBLE_LIFE;
    if (!visible) {
      for (const rig of rigs) rig.props.visible = rig.body.mesh.visible = false;
      return;
    }
    const guide = leaderIndex < 0 ? null : list[leaderIndex], host = talking < 0 ? null : list[talking];
    choose(camera, guide);
    for (const rig of rigs) {
      const st = rig.st;
      if (!st) continue;
      const dx = st.x - camera.position.x, dy = st.y - camera.position.y, dz = st.z - camera.position.z;
      rig.props.visible = dx * dx + dy * dy + dz * dz < REACH * REACH;
      rig.body.mesh.visible = true;
      rig.props.position.set(st.x, st.y + bob(st), st.z);
      rig.props.rotation.set(0, st.yaw, 0);
      behave(st, camera, dt, player, leader, st === guide, st === host, st === host ? mouth : 0);
    }
  }

  function near(x, y, z, reach) {
    let best = -1, bestD = reach * reach;
    for (let i = 0; i < list.length; i++) {
      whereIs(list[i], spot);
      const d = (spot.x - x) ** 2 + (spot.y - y) ** 2 + (spot.z - z) ** 2;
      if (d <= bestD) { bestD = d; best = i; }
    }
    return best;
  }
  const diverAt = i => whereIs(list[i], { x: 0, y: 0, z: 0 });

  function blow(x, y, z) {
    const i = bubNext, own = (i * 0.618034) % 1;           // no two in a row alike, and no dice
    bubPos.setXYZ(i, x + Math.sin(i * 2.4) * 0.18, y, z + Math.cos(i * 2.4) * 0.18);
    bubBorn.setXY(i, now, own);
    bubPos.needsUpdate = bubBorn.needsUpdate = true;
    bubNext = (i + 1) % BUBBLES; bubLast = now;
  }
  const bubble = (x, y, z) => { for (let i = 0; i < PUFF; i++) blow(x, y, z); };

  return { set, clear, update, near, diverAt, bubble };
}
