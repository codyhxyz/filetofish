/* The sky and the water. Owns time of day and weather; app.js only asks it
   what the light looks like so the fish can be graded to match. */

import {
  WebGLRenderer, ShaderMaterial, WebGLRenderTarget, WebGLCubeRenderTarget, CubeCamera, PMREMGenerator,
  BufferGeometry, Float32BufferAttribute, Mesh, Scene, Camera, BoxGeometry,
  BackSide, NoBlending, NoToneMapping, LinearSRGBColorSpace, HalfFloatType, UnsignedByteType, LinearMipmapLinearFilter,
} from "three";
import { HALLOWEEN, season, eve, inSeason } from "./season.js";

/* ---------------------------------------------------------------- weather */
/* label is what the clock strip prints; light/ambient grade the fish stage,
   css is an accent for UI text. Everything below `haze` is shader state and
   gets cross-faded, never read by app.js. A scene tagged with a `season` only
   joins the cycle and ?wx= in that season (see WEATHERS). */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* amt  = fog, rain, stars, glitter      (uAmt)
   amt2 = disc, glow, foam, spec          (uAmt2)
   moon = its own direction + visibility (uMoonDir/uMoon)
   cloudA = cloud light colour + coverage bias (uCloudA)
   sun  = the disc you can see; key = the direction that shades the swell.
   Keeping them apart is what lets the sun sit on the horizon without the
   whole sea going flat. */
const SCENES = {
  dawn: {
    label: "dawn", css: "#9EB0E6", light: [0.76, 0.80, 1.00], ambient: 0.78,
    deep: [0.040, 0.070, 0.180], shal: [0.220, 0.280, 0.470], foam: [0.70, 0.76, 0.93],
    sky: [0.420, 0.440, 0.630], sky2: [0.075, 0.105, 0.300],
    sun: [0.18, 0.030, -1.0], key: [0.24, 0.62, -0.74], sunCol: [0.62, 0.60, 0.90],
    haze: [0.520, 0.500, 0.670],
    cloudB: [0.270, 0.290, 0.500], cloudA: [0.560, 0.560, 0.780, 0.10],
    amt: [0.18, 0.0, 0.30, 0.20], amt2: [0.0, 0.55, 0.52, 0.25],
  },
  /* the water stays blue-teal -- warmed and desaturated, never hue-shifted
     into sand. All the orange arrives as light sitting on top of it: the
     glitter path, the foam tint, the horizon haze and the specular. */
  sunrise: {
    label: "sunrise", css: "#FFB05C", light: [1.14, 0.92, 0.70], ambient: 1.00,
    deep: [0.065, 0.130, 0.255], shal: [0.380, 0.520, 0.620], foam: [1.00, 0.87, 0.70],
    sky: [1.000, 0.740, 0.440], sky2: [0.260, 0.460, 0.800],
    sun: [0.22, 0.052, -1.0], key: [0.30, 0.60, -0.74], sunCol: [1.00, 0.72, 0.34],
    haze: [1.000, 0.790, 0.560],
    cloudB: [0.760, 0.460, 0.440], cloudA: [1.000, 0.840, 0.680, 0.24],
    amt: [0.10, 0.0, 0.0, 1.00], amt2: [1.0, 1.00, 0.85, 1.00],
  },
  day: {
    label: "clear", css: "#7EC8E3", light: [1.00, 1.00, 1.00], ambient: 1.00,
    deep: [0.070, 0.360, 0.620], shal: [0.420, 0.800, 0.900], foam: [1.00, 1.00, 1.00],
    sky: [0.830, 0.940, 0.970], sky2: [0.290, 0.630, 0.870],
    sun: [-0.34, 0.70, -0.62], key: [-0.34, 0.70, -0.62], sunCol: [1.00, 0.98, 0.90],
    haze: [0.658, 0.881, 0.941],
    cloudB: [0.860, 0.890, 0.940], cloudA: [0.990, 0.995, 1.000, 0.00],
    amt: [0.0, 0.0, 0.0, 0.50], amt2: [0.6, 0.50, 1.00, 1.00],
  },
  dusk: {
    label: "dusk", css: "#FF7E6B", light: [1.06, 0.78, 0.74], ambient: 0.86,
    deep: [0.035, 0.075, 0.200], shal: [0.620, 0.320, 0.420], foam: [1.00, 0.82, 0.76],
    sky: [1.000, 0.470, 0.330], sky2: [0.190, 0.095, 0.380],
    sun: [-0.28, 0.040, -1.0], key: [-0.30, 0.58, -0.76], sunCol: [1.00, 0.50, 0.26],
    haze: [0.940, 0.500, 0.400],
    cloudB: [0.460, 0.180, 0.400], cloudA: [1.000, 0.580, 0.520, 0.22],
    amt: [0.12, 0.0, 0.16, 0.85], amt2: [1.0, 0.95, 0.70, 0.65],
  },
  night: {
    label: "night", css: "#8CA6F0", light: [0.52, 0.62, 0.96], ambient: 0.55,
    deep: [0.012, 0.030, 0.095], shal: [0.100, 0.200, 0.400], foam: [0.60, 0.72, 0.94],
    sky: [0.055, 0.085, 0.220], sky2: [0.010, 0.020, 0.075],
    sun: [0.24, -0.08, -1.0], key: [-0.26, 0.66, -0.72], sunCol: [0.88, 0.92, 1.00],
    haze: [0.100, 0.140, 0.300],
    cloudB: [0.060, 0.080, 0.180], cloudA: [0.170, 0.200, 0.360, 0.00],
    amt: [0.06, 0.0, 1.00, 0.70], amt2: [0.0, 0.20, 0.28, 0.40], moon: [-0.24, 0.155, -1.0, 1.0],
  },
  fog: {
    label: "fog", css: "#B9C7CC", light: [0.90, 0.93, 0.95], ambient: 0.86,
    deep: [0.215, 0.315, 0.360], shal: [0.560, 0.655, 0.690], foam: [0.90, 0.93, 0.94],
    sky: [0.800, 0.830, 0.850], sky2: [0.680, 0.730, 0.770],
    sun: [0.08, 0.16, -1.0], key: [0.10, 0.72, -0.68], sunCol: [0.95, 0.96, 0.97],
    haze: [0.820, 0.850, 0.870],
    cloudB: [0.740, 0.780, 0.800], cloudA: [0.870, 0.890, 0.900, 0.32],
    amt: [1.00, 0.0, 0.0, 0.08], amt2: [0.0, 0.85, 0.45, 0.12],
  },
  rain: {
    label: "rain", css: "#86AFA8", light: [0.72, 0.80, 0.82], ambient: 0.72,
    deep: [0.045, 0.115, 0.115], shal: [0.240, 0.400, 0.380], foam: [0.84, 0.90, 0.88],
    sky: [0.505, 0.560, 0.550], sky2: [0.295, 0.360, 0.365],
    sun: [0.10, 0.34, -1.0], key: [0.12, 0.74, -0.66], sunCol: [0.70, 0.76, 0.74],
    haze: [0.470, 0.545, 0.545],
    cloudB: [0.265, 0.320, 0.315], cloudA: [0.560, 0.615, 0.605, 0.50],
    amt: [0.34, 1.0, 0.0, 0.06], amt2: [0.0, 0.25, 0.85, 0.22],
  },
  /* October only. A bruise of a sky with the last of the fire still on the
     rim, and a green that does not belong to any sunset lying on the water.
     The water stays dark and blue-violet so the green reads as haze over it
     rather than the sea itself turning. No sun disc: by now it is the moon's. */
  hallow: {
    season: HALLOWEEN,
    label: "hallow", css: "#C69CFF", light: [0.88, 0.74, 1.00], ambient: 0.66,
    deep: [0.030, 0.022, 0.085], shal: [0.230, 0.150, 0.360], foam: [0.54, 0.74, 0.48],
    sky: [0.960, 0.470, 0.140], sky2: [0.135, 0.040, 0.230],
    sun: [-0.28, -0.04, -1.0], key: [-0.30, 0.58, -0.76], sunCol: [1.00, 0.42, 0.12],
    haze: [0.310, 0.450, 0.220],
    cloudB: [0.150, 0.050, 0.200], cloudA: [0.960, 0.430, 0.200, 0.18],
    amt: [0.16, 0.0, 0.55, 0.60], amt2: [0.0, 0.70, 0.62, 0.40], moon: [-0.24, 0.155, -1.0, 1.0],
  },
};
export const weathersIn = s => Object.keys(SCENES).filter(k => inSeason(SCENES[k], s));
export const WEATHERS = weathersIn(season);

/* --------------------------------------------------------------- seasons */
/* The clock, the moon and the odds of weather rolling in are the same models
   all year; a season only changes their numbers. Tagged entries in SEASONAL
   are laid over YEAR through inSeason, the eve's over October's.
     nightfall  hours the after-noon stops move, labels and keyframes alike
     evening    the sky every dusk and night stop becomes. Night too, so the
                reel wraps through midnight without a seam
     odds       chance a page load rolls rain or fog instead of the clock's sky
     moon       rise/lean/sway shape its arc (see celestialForDate); radius is
                its angular size, full 0..1 swings the terminator round to us
     bats       how many are out, per scene, 0..1 */
const ARC = { rise: 0.78, lean: 0.38, sway: 1 };
const YEAR = {
  nightfall: 0, evening: null, odds: { rain: 0.10, fog: 0.08 },
  moon: { ...ARC, radius: 0.0105, full: 0 }, bats: {},
};
const SEASONAL = [
  /* October: dark by eight, fog off the water, and a big low hunter's moon
     that crosses the frame instead of climbing straight out of the top of it */
  { season: HALLOWEEN, nightfall: -1, odds: { rain: 0.06, fog: 0.22 },
    moon: { rise: 0.36, lean: 0, sway: 1.3, radius: 0.042, full: 1 },
    bats: { dusk: 0.6, night: 0.35, hallow: 1 } },
  /* the 31st: from dusk on there is only one sky, and nothing rolls in over it */
  { season: HALLOWEEN, eve: true, evening: "hallow", odds: { rain: 0, fog: 0 } },
];

/* Labels still use broad periods; the rendered sky never does. Visual
   keyframes hold through midday/deep night, then map every clock instant
   directly through sunrise and sunset instead of starting a timed cross-fade.
   Each label holds until its hour. */
const LABEL_STOPS = [
  [5.0, "night"],     /* deep dark */
  [6.5, "dawn"],      /* sun still under the rim */
  [8.25, "sunrise"],  /* low warm sun */
  [17.75, "day"], [20.5, "dusk"], [24, "night"],
];
const TIME_STOPS = [
  [0, "night"], [4.5, "night"], [5.75, "dawn"], [7.375, "sunrise"],
  [9, "day"], [17, "day"], [19, "dusk"], [21, "night"], [24, "night"],
];
export function skyTuning(s = season, isEve = eve) {
  const t = Object.assign({}, YEAR, ...SEASONAL.filter(e => inSeason(e, s) && (!e.eve || isEve)));
  const bend = ([h, w]) => [h > 12 && h < 24 ? h + t.nightfall : h,
                            t.evening && (w === "dusk" || w === "night") ? t.evening : w];
  return { ...t, labels: LABEL_STOPS.map(bend), stops: TIME_STOPS.map(bend) };
}
const TUNED = skyTuning();

export function weatherForDate(d, { labels } = TUNED) {
  const h = d.getHours() + d.getMinutes() / 60;
  return labels.find(([until]) => h < until)[1];
}
/* the small chance a load opens on rain or fog instead of the clock's sky */
export function rolledWeather(roll, { odds } = TUNED) {
  if (roll < odds.rain) return "rain";
  return roll < odds.rain + odds.fog ? "fog" : null;
}

/* Celestial positions are continuous, unlike weather keyframes. The horizon
   crossings are deliberately shared by the sun and moon, but their opposite
   phases keep both bodies moving while the weather scene stays unchanged.
   The sun always keeps ARC; the moon's arc is tuning, so a season can hang it
   low enough to stay in a frame that only looks ~20 degrees up. */
const TAU = Math.PI * 2;
const unit3 = (x, y, z) => {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};
const smoothstep = (x, a, b) => {
  const k = clamp((x - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};
/* -> uMoonShape: angular radius, fullness */
const moonShape = ({ moon }) => [moon.radius, moon.full];
export function celestialForDate(d, { moon } = TUNED) {
  const h = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600 + d.getMilliseconds() / 36e5;
  const sunPhase = (h - 6) * TAU / 24;
  const body = (phase, arc) => {
    const s = Math.sin(phase);
    return unit3(arc.sway * (0.28 * Math.cos(phase) - 0.34 * s), arc.rise * s - 0.08, -1 + arc.lean * Math.max(s, 0));
  };
  const moonY = moon.rise * Math.sin(sunPhase + Math.PI) - 0.08;
  return {
    sun: body(sunPhase, ARC),
    moon: body(sunPhase + Math.PI, moon),
    moonVisibility: smoothstep(moonY, -0.18, 0.08),
    moonShape: moonShape({ moon }),
  };
}
export function timeBlendForDate(d, { stops } = TUNED) {
  const h = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600 + d.getMilliseconds() / 36e5;
  let i = 1;
  while (h > stops[i][0]) i++;
  const a = stops[i - 1], b = stops[i];
  return [a[1], b[1], (h - a[0]) / (b[0] - a[0])];
}

const PAL = {};
for (const k in SCENES) {
  const s = SCENES[k];
  PAL[k] = { label: s.label, light: s.light.slice(), ambient: s.ambient, css: s.css };
}
export function paletteOf(name) { return PAL[name] || PAL.day; }

/* ------------------------------------------------------- packed uniforms */
/* One flat float array per scene so clock interpolation and weather fades use
   the same small loop. Slots 42..45 are the fish grade; 46..49 are the moon's
   independent direction and visibility; 50 is how many bats are out, which is
   tuning rather than scene art and stays at zero for anyone who asked the page
   to hold still. */
const NF = 51;
const STILL = !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const PACK = {};
const MOON_DOWN = [0.38, 0.02, -1.0, 0.0];
for (const k in SCENES) {
  const s = SCENES[k], a = new Float32Array(NF), moon = s.moon || MOON_DOWN;
  a.set(s.deep, 0); a.set(s.shal, 3); a.set(s.foam, 6); a.set(s.sky, 9); a.set(s.sky2, 12);
  a.set(nrm(s.sun), 15); a.set(nrm(s.key), 18); a.set(s.sunCol, 21); a.set(s.haze, 24);
  a.set(s.cloudB, 27); a.set(s.cloudA, 30); a.set(s.amt, 34); a.set(s.amt2, 38);
  a.set(s.light, 42); a[45] = s.ambient; a.set(nrm(moon), 46); a[49] = moon[3];
  a[50] = STILL ? 0 : TUNED.bats[k] || 0;
  PACK[k] = a;
}

/* ---------------------------------------------------------------- shader */
/* REGION CONTRACT (parallel work -- keep to your region, see the notes in each):
   - SKY:    sunBody/moonBody/clouds/sky() and SEA_FINISH_GLSL. Owns exposure and
             tonemap. sky() returns linear scene radiance: the classic values were
             ~0..1 with 1.0 = bright daytime sky; the sun disc may be >> 1.
             skyBase(rd,t) is the same sky without the atmospheric aureole --
             call that one for reflections. Under FX_SKY the whole frame is
             linear radiance by the time it reaches finish(), so a palette
             colour used as a final colour must be lifted with unmapc() first
             (unmapc is the exact inverse of finish()'s curve, so unmapc(x)
             through finish() is x again).
   - WATER:  the `else` (below-horizon) branch of main(). May call sky() or
             skyBase() for reflection and must tolerate HDR values coming back;
             under FX_SKY its own output has to be radiance too -- wrap cDeep,
             cShal, cFoam, uHaze and friends in unmapc().
   - POST:   the JS in Sea(): context, programs, render targets, render(). Uses
             uRaw=1 to receive HDR and applies finish() in its own composite.
   FX_* switches retain the classic palette/water path; the refined celestial
   silhouettes and pixel-sized stars are shared by both sky paths. */
export const SEA_FINISH_GLSL = `
/* Exposure, tonemap and output transform, in one place. Identity while
   FX_SKY == 0 so the classic frame is untouched; with the sky on, sky() and
   skyBase() hand back linear scene radiance (1.0 = a bright daytime sky, the
   sun disc ~27) and this is the only step that turns it into screen colour.
   The curve is Narkowicz's fit of the ACES RRT+ODT, which already carries the
   output transform, so nothing is applied after it -- and unmapc() in the sea
   shader is its exact algebraic inverse, which is how the scene palette
   survives the round trip. A one-LSB triangular dither keeps the long smooth
   gradients off the 8-bit banding.
   Needs FX_SKY defined (uFx.x); a post pass inlining this chunk must too. */
vec3 ftfTonemap(vec3 x){
  x = max(x, 0.0);
  return clamp((x*(2.51*x + 0.03))/(x*(2.43*x + 0.59) + 0.14), 0.0, 1.0);
}
vec3 finish(vec3 c){
  if (FX_SKY < 0.5) return c;
  vec3 o = ftfTonemap(c*1.05);
  float d = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)))*43758.5453);
  return clamp(o + (d - 0.5)*(1.0/255.0), 0.0, 1.0);
}
`;
const SEA_VS = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";
const SEA_FS = `
precision highp float;
#ifdef SEA_CAPTURE
varying vec3 vSkyDirection;
#else
#include <common>
#include <lights_physical_pars_fragment>
#include <cube_uv_reflection_fragment>
uniform sampler2D uEnvironment;
uniform samplerCube uFallbackEnvironment;
uniform bool uHasEnvironment;
#endif
uniform vec2 uRes; uniform float uTime; uniform float uPx; uniform float uZoom; uniform vec4 uRip[6]; uniform vec4 uTune;
uniform float uWaveIntensity;
uniform vec3 uEye;
uniform mat3 uView;
uniform vec2 uLens;
uniform vec3 cDeep, cShal, cFoam, cSky, cSky2;
uniform vec3 uSun, uKey, uSunCol, uHaze, uCloudB;
uniform vec4 uCloudA;
uniform vec4 uAmt;
uniform vec4 uAmt2;
uniform vec3 uMoonDir;
uniform float uMoon;
/* the moon's angular radius and fullness. (0.0105, 0) is the year-round
   gibbous; fullness swings its light round to face the camera. */
uniform vec2 uMoonShape;
#define MOON_R uMoonShape.x
#define MOON_LIT normalize(mix(vec3(-0.48, 0.24, 0.84), vec3(0.0, 0.0, 1.0), uMoonShape.y))
/* the aureole widens with the disc, so a big moon still glows past its limb */
#define MOON_HALO (650.0*0.0105*0.0105/(MOON_R*MOON_R))
uniform float uBats;
/* uFx: per-technique switches from ?fx= (see fxFromSearch). 1 = on, 0 = classic.
   uRaw: 1 = emit unfinished HDR radiance for a post pass, 0 = finish() here. */
uniform vec4 uFx; uniform float uRaw;
#define FX_SKY   uFx.x
#define FX_RAYS  uFx.y
#define FX_WATER uFx.z
#define FX_BLOOM uFx.w
#define FOG  uAmt.x
#define RAIN uAmt.y
#define STAR uAmt.z
#define GLIT uAmt.w
#define DISC uAmt2.x
#define GLOW uAmt2.y
#define FOAM uAmt2.z
#define SPEC uAmt2.w
/* WATER knobs. REFL_MAX caps how much of the sky the sea is allowed to become
   at grazing angles -- at 1.0 it is a mirror and stops being a sea. SPEC_GAIN
   is the HDR gain on the sun lobe: it is meant to clip white under the
   identity finish() and to bloom once the post pass lands. SSS_GAIN is the
   backlit crest glow. */
#define REFL_MAX 0.80
#define SPEC_GAIN 1.70
#define SSS_GAIN 2.80
float hash21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){
  vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
  return mix(mix(hash21(i),hash21(i+vec2(1.,0.)),u.x), mix(hash21(i+vec2(0.,1.)),hash21(i+vec2(1.,1.)),u.x), u.y);
}
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*vnoise(p); p*=2.03; a*=.5; } return s; }
float hgt(vec2 p, float t){
  float h = sin(p.x*0.62 + t*0.95)*0.30 + sin(p.y*0.49 - t*0.70)*0.26
          + sin((p.x*1.05 + p.y*0.82) + t*1.30)*0.17;
  return h + (fbm(p*0.80 + vec2(t*0.12,-t*0.08)) - 0.5)*0.80;
}
/* Optional above-water detail. At zero the production surface is unchanged;
   the lab can sharpen the normal and crest texture without another shader. */
float fineHgt(vec2 p, float t){
  vec2 q = p*2.8 + vec2(t*0.18, -t*0.15);
  return sin(q.x*2.1 + q.y*1.4 + t*1.8)*0.48
       + sin(q.y*3.3 - q.x*0.7 - t*1.3)*0.30
       + (vnoise(q*1.8) - 0.5)*0.35;
}
float surfaceH(vec2 p, float t){ return uWaveIntensity*(hgt(p,t) + uTune.y*0.06*fineHgt(p,t)); }
vec2 ripples(vec2 p, float t){
  vec2 o = vec2(0.);
  for(int i=0;i<6;i++){
    vec4 r = uRip[i]; float age = t - r.z;
    if(r.w > 0.001 && age > 0.0 && age < 4.0){
      float d = length(p - r.xy), rad = age*5.2;
      float env = exp(-abs(d-rad)*0.85) * exp(-age*0.8) * r.w;
      o.x += sin((rad-d)*3.1)*env*1.15; o.y += env;
    }
  }
  return o;
}
/* WATER: an anti-aliased cel staircase -- n flat treads with a soft nose. It
   is what lets a continuous term (the Fresnel weight, here) keep the banded
   look of the body without the band edge crawling as the swell moves. */
float celBand(float x, float n){
  float s = clamp(x, 0.0, 1.0)*n;
  return (floor(s) + smoothstep(0.30, 0.70, fract(s)))/n;
}
/* one raindrop impact per grid cell, phase-offset so they fire at random
   times. The wave is domain-warped and noise-broken instead of a clean circle;
   rain should make messy little disturbances, not a field of portholes. Free
   of the uRip slots, which belong to the bobber. */
vec2 drops(vec2 p, float t, float sc, float sk, float rate){
  vec2 gp = p*sc + sk;
  vec2 ip = floor(gp), f = fract(gp);
  float h = hash21(ip + sk), h2 = hash21(ip + sk + 3.71);
  float ph = fract(t*rate + h*11.0);
  vec2 q = f - (vec2(0.24) + 0.52*vec2(h, h2));
  float seed = h*17.0 + h2*5.0;
  /* cheap value-noise warp: it gives each impact a different shoreline. */
  q += (vec2(vnoise(q*3.2 + vec2(seed, 2.4)),
             vnoise(q*3.2 + vec2(-seed, 7.1))) - 0.5) * (0.14 + ph*0.05);
  float d = length(q);
  float shape = vnoise(q*5.0 + vec2(seed, -seed*0.7));
  float breakup = vnoise(q*11.0 + vec2(-seed, seed*0.4));
  float r = ph*0.29*(0.82 + shape*0.34);
  float edge = exp(-abs(d - r)*(16.0 + breakup*15.0));
  float arcs = smoothstep(0.34, 0.60, breakup + shape*0.28);
  float dec = 1.0 - ph;
  float env = edge*arcs*dec*dec;
  return vec2(sin((r - d)*30.0)*env, env);
}
/* Fixed directions, not screen noise. A tiny CSS-pixel core with one render
   pixel of antialiasing survives the capped DPR.
   Twinkle never extinguishes a star; brightness is independent of occupancy. */
float skyPixel(){ return 1.0/(uRes.y*max(uZoom, 0.5)); }
float starfield(vec2 sp, float t){
  vec2 gp = sp*34.0;
  vec2 ip = floor(gp), f = fract(gp);
  float h = hash21(ip + 0.5);
  float bright = hash21(ip + 17.13);
  vec2 c = 0.20 + 0.60*vec2(hash21(ip + 2.31), hash21(ip + 9.17));
  float d = length(f - c)/34.0;
  float px = skyPixel();
  float radius = mix(0.55, 0.85, bright)*uPx*px;
  float core = 1.0 - smoothstep(radius - px*0.5, radius + px*0.5, d);
  float twinkle = 0.94 + 0.06*sin(t*(0.55 + bright*0.35) + h*47.0);
  return core*step(0.86, h)*mix(1.25, 2.30, bright*bright)*twinkle;
}
/* screen space rain: slanted columns of falling dashes. cw/ch are the cell
   size in CSS pixels, not in fractions of the frame -- so streak width, dash
   length, spacing and fall speed all stay put while a bigger viewport simply
   gets more rain in it. Sizing this in uv is what made the streaks widen into
   pale bars as the window grew. */
float rainLayer(vec2 q, float t, float cw, float ch, float spd, float slant){
  float px = uRes.y/max(uPx, 0.001);            /* frame height in CSS px */
  float cols = px/cw, rows = px/ch;
  /* uv.y counts UP the screen, and the time term below is added, so this must
     NOT be negated: hold a dash at fixed y and advance t and the streak moves
     to q.y - t*spd/rows. Negating here cancels that and it rains upwards. */
  vec2 rp = vec2((q.x + q.y*slant)*cols, q.y*rows);
  float cn = floor(rp.x);
  float sc = hash21(vec2(cn, 1.73));
  float y = rp.y + t*(spd + sc*spd*0.8) + sc*23.0;
  float cy = floor(y), fy = fract(y);
  float hh = hash21(vec2(cn, cy*0.61 + 4.2));
  float len = 0.10 + 0.24*hh;
  float s = (1.0 - smoothstep(0.0, len, fy))*step(0.38, hh);
  return s*(1.0 - smoothstep(0.055, 0.165, abs(fract(rp.x) - 0.5)));
}
/* ------------------------------------------------------------------- sky */
/* FX_SKY swaps the flat two-colour gradient for analytic single scattering:
   Rayleigh for the blue column, Mie for the forward lobe that turns the horizon
   around the sun orange at dawn and dusk. The scene palette is not thrown away
   -- it is run backwards through the tonemap (unmapc) and used as the
   multiple-scattering floor, so dawn, fog and rain still read as themselves,
   the 2 s cross-fade still interpolates something meaningful, and a sky built
   from the palette alone comes back out of finish() as the classic frame
   exactly. Everything from here down is linear radiance: 1.0 is a bright
   daytime sky and the sun disc is ~27, which is what gives bloom something to
   find. finish() is the only place it becomes screen colour. */
#define SKY_4PI 12.566371
const vec3 BETA_R   = vec3(0.0630, 0.1512, 0.3600);   /* Rayleigh, ~lambda^-4 */
const vec3 MOON_COL = vec3(0.70, 0.80, 1.00);
const float SUN_I   = 13.5;   /* key light radiance */
const float DISC_I  = 27.0;   /* the disc itself -- far over 1 so it blooms */
const float MOON_I  = 1.00;   /* the moon runs the same scattering, cooler */

/* exact inverse of the curve in finish(): finished palette colour -> radiance */
float invAces1(float y){
  float a = 2.43*y - 2.51, b = 0.59*y - 0.03, c = 0.14*y;
  return (-b - sqrt(max(b*b - 4.0*a*c, 0.0)))/(2.0*a);
}
vec3 unmapc(vec3 c){
  c = clamp(c, 0.0, 0.965);   /* the curve runs away at 1.0; 0.965 -> ~3.5 */
  return vec3(invAces1(c.r), invAces1(c.g), invAces1(c.b));
}
float phaseR(float c){ return 0.0596831*(1.0 + c*c); }
float phaseM(float c, float g){
  float g2 = g*g, d = max(1.0 + g2 - 2.0*g*c, 1e-4);
  return (1.0 - g2)/(SKY_4PI*d*sqrt(d));
}
/* rd.y only reaches ~0.36 inside this frame, so elevation is stretched before
   the airmass: the visible band has to carry the whole horizon-to-zenith run. */
float airmass(float y){ return 1.0/(clamp(y*2.75, 0.0, 1.0)*0.90 + 0.105); }
/* single scattering through a uniform slab. Splitting the light's own
   transmittance -- Rayleigh high in the column, Mie down in the haze where it
   reddens far harder -- is what keeps the anti-solar sky blue while the sun's
   own quarter of the horizon goes orange. */
vec3 inscat(vec3 rd, vec3 L, vec3 bM, vec3 bE, vec3 omT, float g){
  float c = dot(rd, L), sam = airmass(L.y);
  /* aerosol is a layer sitting on the sea, not a full column: looking up you
     see far less of it. Without this the Mie lobe whitens the whole frame at
     sunrise, because a 53 degree lens with the sun in it is all forward
     scatter -- with it, the fire stays down on the horizon where it belongs. */
  vec3 bMv = bM*(0.18 + 0.82*exp(-clamp(rd.y*2.75, 0.0, 1.0)*2.0));
  return (BETA_R*phaseR(c)*exp(-bE*sam*0.42) + bMv*phaseM(c, g)*exp(-bE*sam*1.30))/bE*omT;
}
/* A finite cloud layer avoids the high-frequency pinching at the horizon. */
vec2 cloudUV(vec3 rd, float t){ return rd.xz/(max(rd.y, 0.0) + 0.065)*0.15 + vec2(t*0.010, 0.0); }
float sunLit(){ return smoothstep(-0.40, -0.01, uSun.y); }
vec3 sunHue(){ return uSunCol/max(max(uSunCol.r, uSunCol.g), max(uSunCol.b, 0.002)); }

float sunBody(vec3 dv){
  float r = length(dv), aa = skyPixel()*0.7;
  return (1.0 - smoothstep(0.010 - aa, 0.010 + aa, r))
       * (1.0 - 0.18*smoothstep(0.0, 0.010, r));
}
float moonBody(vec3 dv){
  float aa = skyPixel()*0.7;
#ifdef SEA_CAPTURE
  aa = max(aa, fwidth(length(dv))*0.5);
#endif
  return 1.0 - smoothstep(MOON_R - aa, MOON_R + aa, length(dv));
}
/* Offset from the moon's centre, measured on the image plane. Off-axis a
   58 degree lens really does stretch a disc into an egg; at 0.0105 nobody
   sees it, a big October moon would. The capture has no frame: the sphere. */
vec3 moonOffset(vec3 rd){
#ifdef SEA_CAPTURE
  return rd - uMoonDir;
#else
  vec3 f = -uView[2];
  float mf = max(dot(uMoonDir, f), 1e-3);
  return (rd/max(dot(rd, f), 1e-3) - uMoonDir/mf)*mf;
#endif
}
/* A small gibbous sphere, not two overlapping circles. Surface markings stay
   attached to its tangent plane as it travels; broad maria, no crater dots. */
vec3 moonSurface(vec3 dv){
  vec3 right = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, uMoonDir);
  vec2 p = vec2(dot(dv, right), dot(dv, up))/MOON_R;
  vec3 n = vec3(p, sqrt(max(0.0, 1.0 - dot(p,p))));
  float light = smoothstep(-0.08, 0.72, dot(n, MOON_LIT));
  float maria = smoothstep(0.30, 0.68, fbm(p*3.1 + vec2(4.7, 9.2)));
  return vec3(0.92, 0.94, 0.90)*(0.09 + 1.45*light)*(0.78 + 0.22*maria);
}
/* the frame as it shipped: a two-colour ramp, thresholded clouds, a pow() glow */
vec3 skyClassic(vec3 rd, float t, bool solarDisc){
  vec3 s = mix(cSky, cSky2, pow(clamp(rd.y*3.0,0.0,1.0), 0.72));
  float c = fbm(rd.xz/max(rd.y,0.030)*0.15 + vec2(t*0.010, 0.0));
  float cv = uCloudA.w;
  float m1 = smoothstep(0.505 - cv*0.15, 0.545 - cv*0.15, c);
  float m2 = smoothstep(0.585 - cv*0.17, 0.615 - cv*0.17, c);
  if (STAR > 0.001) {
    float cm = clamp(m1*0.92 + m2*0.55, 0.0, 1.0);
    float st = starfield(rd.xy/max(-rd.z, 0.25), t);
    s += vec3(0.80,0.86,1.0)*st*STAR*smoothstep(0.0,0.12,rd.y)*(1.0 - cm*0.9);
  }
  s = mix(s, uCloudA.rgb, m1*0.92);
  s = mix(s, uCloudB, m2*0.55);
  float sn = max(dot(rd, uSun), 0.0), mn = max(dot(rd, uMoonDir), 0.0);
  s += uSunCol*(pow(sn,4.0)*0.28 + pow(sn,26.0)*0.55)*GLOW*smoothstep(0.0,0.1,DISC);
  s += vec3(0.42,0.52,0.82)*pow(mn,34.0)*GLOW*uMoon*0.18;
#ifndef SEA_CAPTURE
  if (solarDisc && DISC > 0.001) s = mix(s, min(uSunCol*1.42, vec3(1.0)), sunBody(rd - uSun)*DISC);
#endif
  if (uMoon > 0.001) {
    vec3 dv = moonOffset(rd);
    float disc = moonBody(dv);
    if (disc > 0.0) s = mix(s, moonSurface(dv)*0.60, disc*uMoon*(1.0 - m1*0.92));
  }
  return mix(s, uHaze, 1.0 - smoothstep(0.0, mix(0.085, 0.50, FOG), rd.y));
}
vec3 skyScatter(vec3 rd, float t, bool solarDisc){
  vec3 sh = sunHue();
  float lit = sunLit();
  float lowSun = 1.0 - smoothstep(0.03, 0.42, uSun.y);

  /* -- palette floor. The warm band is pulled back toward the zenith colour
     away from the sun's quarter of the sky, which is the one thing a flat
     vertical ramp could never do; with the sun up it switches itself off. */
  float k = pow(clamp(rd.y*3.0, 0.0, 1.0), 0.72);
  float az = dot(normalize(vec3(rd.x, 0.0, rd.z)), normalize(vec3(uSun.x, 0.0, uSun.z)));
  k = clamp(k + lowSun*lit*(1.0 - smoothstep(0.30, 0.98, az))*0.50, 0.0, 1.0);
  /* an overcast sky has no direct beam left to scatter, so fog, rain and heavy
     coverage hand the frame back to the palette. Without this the Rayleigh
     column opens a blue hole in the middle of a rainstorm. */
  float clear = 1.0 - clamp(FOG*0.85 + RAIN*0.70 + uCloudA.w*0.45, 0.0, 0.90);
  vec3 s = unmapc(mix(cSky, cSky2, k))*(1.0 - 0.55*lit*clear);

  /* -- the scattering itself. Turbidity comes off the scene: fog and rain are
     thick with aerosol, and a cloudy scene hazes up with its own coverage. */
  float turb = 1.0 + FOG*2.6 + RAIN*1.7 + uCloudA.w;
  vec3 bM = vec3(0.019*turb), bE = BETA_R + bM*1.08;
  vec3 omT = 1.0 - exp(-bE*airmass(rd.y));
  s += inscat(rd, uSun, bM, bE, omT, 0.76)*sh*(SUN_I*lit*clear);
  float mLit = uMoon*smoothstep(-0.16, 0.06, uMoonDir.y);
  s += inscat(rd, uMoonDir, bM, bE, omT, 0.70)*MOON_COL*(MOON_I*mLit*clear);

  /* -- clouds */
  vec2 q = cloudUV(rd, t);
  float d = fbm(q);
  float cv = uCloudA.w;
  float m1 = smoothstep(0.465 - cv*0.15, 0.585 - cv*0.15, d);
  float m2 = smoothstep(0.555 - cv*0.17, 0.665 - cv*0.17, d);
  if (STAR > 0.001) {
    float cm = clamp(m1*0.92 + m2*0.55, 0.0, 1.0);
    float st = starfield(rd.xy/max(-rd.z, 0.25), t);
    s += vec3(0.90,0.94,1.0)*(st*STAR)*smoothstep(0.0,0.12,rd.y)*(1.0 - cm*0.9);
  }
  /* one step along the light ray inside the cloud plane. Thinner that way means
     this is the sun-facing slope, and that is where the silver lining lives;
     thicker means we are looking at the shaded back of the cloud. */
  vec2 sd = normalize(uSun.xz/max(uSun.y, 0.16) + vec2(1e-4, 1e-4));
  float rim = clamp((d - fbm(q + sd*0.20))*3.4, -1.0, 1.0);
  float sc = dot(rd, uSun);
  vec3 cA = unmapc(uCloudA.rgb), cB = unmapc(uCloudB);
  vec3 cc = mix(cB*0.72, cA, clamp(0.30 + 0.85*rim, 0.0, 1.0));
  cc += sh*(SUN_I*lit)*(0.050*max(rim, 0.0)*(0.30 + 0.70*pow(max(sc, 0.0), 4.0))
                      + 0.018*phaseM(sc, 0.80)*exp(-max(d - 0.44, 0.0)*8.0));
  s = mix(s, cc, m1*0.92);
  s = mix(s, mix(cB, cc, 0.30), m2*0.55);

  /* -- horizon haze eats the low sky, and in fog it eats all of it */
  s = mix(s, unmapc(uHaze), 1.0 - smoothstep(0.0, mix(0.085, 0.50, FOG), rd.y));

  /* The disc survives horizon haze, but not cloud cover. Its aureole has no
     angular modulation, radial samples or moving spokes. */
  float th = length(rd - uSun);
  vec3 glare = sh*(SUN_I*lit*GLOW)*(0.035*exp(-th*th*90.0) + 0.012*exp(-th*th*9.0));
#ifndef SEA_CAPTURE
  if (solarDisc && DISC > 0.001) glare += sh*(DISC_I*DISC*lit)*sunBody(rd - uSun);
#endif
  s += glare*(1.0 - m1*0.80)*(1.0 - FOG*0.55);

  if (uMoon > 0.001) {
    vec3 dv = moonOffset(rd);
    float mr = length(dv);
    float visible = uMoon*(1.0 - m1*0.92)*(1.0 - m2*0.55)
                  * (1.0 - FOG*0.90)*smoothstep(-0.012, 0.025, rd.y);
    s += MOON_COL*(visible*0.025)*exp(-mr*mr*MOON_HALO);
    float disc = moonBody(dv);
    if (disc > 0.0) s = mix(s, moonSurface(dv), disc*visible);
  }
  return s;
}
/* The water shares the sky lighting without the extra aerial glow. */
vec3 skyBase(vec3 rd, float t, bool solarDisc){
  if (FX_SKY < 0.5) return skyClassic(rd, t, solarDisc);
  return skyScatter(rd, t, solarDisc);
}
/* Keep the existing rays switch as a soft aerial-light control. A continuous
   forward lobe replaces the noisy eighteen-tap shafts, also on mobile. */
vec3 aerialGlow(vec3 rd){
  float spread = exp(-dot(rd - uSun, rd - uSun)*7.0);
  float clear = (1.0 - FOG*0.90)*(1.0 - RAIN*0.85);
  return sunHue()*(spread*sunLit()*GLOW*clear*0.12);
}
vec3 sky(vec3 rd, float t){
  vec3 c = skyBase(rd, t, true);
  if (FX_RAYS > 0.5) c += aerialGlow(rd);
  return c;
}
/* ------------------------------------------------------------------ bats */
/* A few flat cut-outs flapping across the low sky in October; uBats is how
   many are out and at zero none of this runs. Silhouettes with a one-pixel
   edge, never lit, so they sit in the cel frame the way the clouds do and
   read best crossing the moon. The direct view only: a bat is gone before
   the reflection capture would have caught it. BATS caps the flock. */
#define BATS 6
const vec3 BAT_COL = vec3(0.040, 0.022, 0.055);
/* p in half-wingspans, body at the origin; flap -1..1 drops and lifts the
   tips. Distances are vertical, not euclidean -- at thirty pixels across
   nobody can tell, and it keeps the scalloped trailing edge one line. */
float batShape(vec2 p, float flap, float aa){
  p.x = abs(p.x);
  float body = (length(p/vec2(0.10, 0.19)) - 1.0)*0.10;
  float ear = max(max(p.y - 0.30, 0.10 - p.y), abs(p.x - 0.065) - 0.04*(0.30 - p.y)/0.18);
  float x = clamp(p.x, 0.0, 1.0);
  float top = 0.07 + x*flap*0.40 + 0.22*x*(1.0 - x);
  float bottom = top - 0.04 - 0.46*(1.0 - x) + 0.11*sin(fract(x*2.86)*3.1416);
  float wing = max(max(p.y - top, bottom - p.y), p.x - 1.0);
  return 1.0 - smoothstep(-aa, aa, min(body, min(ear, wing)));
}
/* azimuth/elevation, so the flock keeps its place in the world as the
   camera turns; each bat makes repeated crossings, and skips some */
float bats(vec3 rd, float t){
  vec2 q = vec2(atan(rd.x, -rd.z), rd.y);
  float px = skyPixel()*uLens.x, cover = 0.0;
  for (int i = 0; i < BATS; i++) {
    float fi = float(i);
    if (fi + 0.5 > uBats*float(BATS)) break;
    float h1 = hash21(vec2(fi, 3.1)), h2 = hash21(vec2(fi, 8.7));
    float k = t/(7.0 + 6.0*h1) + h2*7.0, n = floor(k), f = fract(k);
    float hn = hash21(vec2(fi*7.3 + 1.0, n));
    if (hn > 0.78) continue;
    float dir = hn < 0.39 ? 1.0 : -1.0;
    float size = mix(0.016, 0.028, hash21(vec2(n, fi + 4.2)));
    vec2 c = vec2(dir*mix(-1.0, 1.0, f) + 0.012*sin(t*3.7 + h1*20.0),
                  0.05 + 0.20*hash21(vec2(n, fi + 9.1)) + 0.05*sin(f*3.1416 + h2*6.0)
                  + 0.010*sin(t*5.0 + h2*30.0));
    vec2 p = (q - c)/size;
    if (abs(p.x) > 1.1 || abs(p.y) > 0.9) continue;
    float flap = sin(t*(9.0 + 4.0*h1) + h2*6.2832);
    cover = max(cover, batShape(p - vec2(0.0, flap*0.08), flap, px/size));
  }
  return cover;
}
vec3 withBats(vec3 c, vec3 rd, float t){
  if (uBats < 0.001) return c;
  return mix(c, mix(BAT_COL, unmapc(BAT_COL), FX_SKY), bats(rd, t));
}
${SEA_FINISH_GLSL}
void main(){
#ifdef SEA_CAPTURE
  gl_FragColor = vec4(skyBase(normalize(vSkyDirection), uTime, false), 1.0);
#else
  vec2 uv = (gl_FragCoord.xy - 0.5*uRes)/uRes.y;
  vec2 rayUv = uv / max(uZoom, 0.5);
  vec3 ro = uEye;
  vec3 rd = normalize(uView * vec3(rayUv * uLens.x + vec2(0.0, uLens.y), -1.0));
  float t = uTime; vec3 col;
  /* JOIN: with the sky on, the whole frame is linear radiance until finish(),
     so the authored screen colours the water uses are pulled back through the
     tonemap's inverse first. At FX_SKY == 0 they are the palette untouched. */
  vec3 cDeepR = mix(cDeep, unmapc(cDeep), FX_SKY), cShalR = mix(cShal, unmapc(cShal), FX_SKY);
  vec3 cFoamR = mix(cFoam, unmapc(min(cFoam, vec3(0.95))), FX_SKY), cSkyR = mix(cSky, unmapc(cSky), FX_SKY);
  vec3 uHazeR = mix(uHaze, unmapc(uHaze), FX_SKY), uSunColR = mix(uSunCol, unmapc(uSunCol), FX_SKY);
  if (rd.y > -0.0022) col = withBats(sky(rd, t), rd, t);
  else {
    float dist = -ro.y/rd.y;
    vec2 p = (ro + rd*dist).xz;
    float fade = 1.0 - smoothstep(mix(14.0,6.0,FOG), mix(68.0,22.0,FOG), dist);
    float h = surfaceH(p,t);
    vec2 rp = ripples(p,t);
    float dz = 0.0;
    if (RAIN > 0.001) {
      float at = RAIN*(1.0 - smoothstep(6.0, 22.0, dist));
      vec2 da = drops(p, t, 1.30, 0.0, 1.25);
      vec2 db = drops(p, t, 2.10, 7.13, 1.45);
      rp.x += (da.x*0.070 + db.x*0.045)*at;
      dz = (da.y + db.y*0.70)*at;
    }
    h += rp.x;
    float e = mix(0.34, 0.12, uTune.x);
    float hx = surfaceH(p+vec2(e,0.0),t), hz = surfaceH(p+vec2(0.0,e),t);
    vec3 n = normalize(vec3(-(hx-h)/e, 1.0, -(hz-h)/e));
    float lit = clamp(dot(n,uKey),0.0,1.0)*0.72 + (h*0.5+0.5)*0.46;
    float g = fbm(p*0.42 + vec2(t*0.050, t*0.030))*2.6 + h*0.50
            + uTune.y*fineHgt(p*0.72,t)*0.34;
    float w = FW(g);
    float sw = w*(1.0 + FOG*2.2)*mix(1.0, 0.58, uTune.x);
    float d = abs(fract(g) - 0.5);
    float thick = clamp(max(0.042, w*1.15), 0.0, 0.20);
    float edge = mix(1.05, 0.48, uTune.z);
    float foam = 1.0 - smoothstep(thick - sw*edge, thick + sw*edge, d);
    foam *= fade * (1.0 - smoothstep(0.11, 0.28, w));
    foam *= 0.55 + 0.45*smoothstep(-0.65, 0.50, h);
    foam = max(foam, smoothstep(0.30, 0.95, rp.y)*fade*0.9);
    foam = max(foam, smoothstep(0.12, 0.45, dz)*0.95);
    foam *= FOAM;
    float q = floor(clamp(lit,0.0,0.999)*3.0)/2.0;
    col = mix(cDeepR, cShalR, 0.40 + q*0.60);
    /* distance washes the water out toward the horizon haze. Leaning on uHazeR
       rather than on a flat sky/water average keeps the far band the colour of
       the light instead of the muddy midpoint between a warm sky and cool sea.
       For day the two are the same value, so nothing moves there. */
    vec3 far = mix(mix(cSkyR,cShalR,0.42), uHazeR, clamp(0.34 + FOG*0.60, 0.0, 1.0));
    /* WATER: under FX_WATER the Fresnel reflection below is what carries the
       horizon, so this flat wash is pulled back to a hint. Fog keeps it at
       full strength -- there the wash *is* the weather. */
    col = mix(col, far, smoothstep(mix(18.0,5.0,FOG), mix(84.0,26.0,FOG), dist)
                        * mix(1.0, mix(0.40, 1.0, max(FOG, RAIN*0.60)), FX_WATER));
    /* The extra highlights belong to the visible sun, never an interpolated
       point between sun and moon. Moonlight remains in skyBase's reflection. */
    vec3 shineDir = uSun;
    /* half-vector slope: the facet tilt this pixel would need to mirror the
       sun. Small near the sun's azimuth, growing sideways -- that is the
       glitter path, narrow at the horizon and spreading toward the camera.
       Used only for the authored foam tint; direct reflection is Three GGX. */
    vec3 hv = normalize(shineDir - rd);
    float sl = length(hv.xz)/max(hv.y, 0.05);
    float pathW = exp(-sl*sl*2.4);
    vec3 shineCol = uSunColR;
    float shineAmt = DISC*smoothstep(0.0, 0.12, uSun.y);
    /* One official GGX sun response in both modes; no second sparkle lobe.
       The authored normal and shine control still determine the highlights. */
    float smear = smoothstep(6.0, 70.0, dist);
    vec3 nr = normalize(mix(n, vec3(0.0,1.0,0.0), smear*0.88*FX_WATER));
    float rough = mix(mix(0.18, 0.12, uTune.w), 0.30, smear);
    PhysicalMaterial waterLight;
    waterLight.specularColorBlended = vec3(0.02);
    waterLight.specularF90 = 1.0;
    waterLight.roughness = rough;
    vec3 sunSpecular = BRDF_GGX(uSun, -rd, nr, waterLight)
                    *max(dot(nr, uSun), 0.0)*shineCol*SPEC_GAIN*SPEC*shineAmt;
    col += sunSpecular*fade*(1.0 - FX_WATER);
    if (FX_WATER > 0.5) {
      /* Sub-pixel chop is roughness, not geometry: flatten the normal with
         distance and hand the lost detail to the specular lobe's width. That
         is the whole trick that stops the far water from crawling. */
      float wfade = 1.0 - smoothstep(mix(90.0,26.0,FOG), mix(380.0,96.0,FOG), dist);
      /* body colour is water you are looking *into*: deepen the troughs so the
         swell keeps its volume once a sky is laid on top of it. */
      col = mix(col, cDeepR, smoothstep(0.30, -0.95, h)*0.26*(1.0 - FOG));
      /* --- Fresnel sky reflection, quantised to three cel bands -------------
         Near water keeps its own banded body colour; far water mirrors the
         sky. That is what dissolves the hard horizon band -- sea and sky meet
         in the same radiance instead of two flat fills butted together. */
      float ct = clamp(dot(-rd, nr), 0.0, 1.0);
      float fres = 0.02 + 0.98*pow(1.0 - ct, 5.0);
      float fq = pow(celBand(fres, 3.0), 1.6)*REFL_MAX*mix(1.0, 0.62, FOG)*mix(1.0, 0.90, RAIN);
      vec3 rr = reflect(rd, nr);
      float ry = abs(rr.y);
      /* two things at once. The sky's cloud lookup divides by rd.y, so a
         grazing reflected ray samples it at a frequency no filter can save --
         hold the lookup at a sane elevation. What the grazing ray should have
         returned down there is the haze anyway, so fade to it by the true
         slope: that is the join that makes sea and sky one surface. */
      vec3 reflectionDir = normalize(vec3(rr.x, max(ry, 0.11), rr.z));
      vec3 skyRefl = uHasEnvironment ? textureCubeUV(uEnvironment, reflectionDir, rough).rgb
        : textureLod(uFallbackEnvironment, reflectionDir,
                     clamp(CUBEUV_MAX_MIP - roughnessToMip(rough), 0.0, CUBEUV_MAX_MIP)).rgb;
      skyRefl = mix(skyRefl, uHazeR, 1.0 - smoothstep(0.0, mix(0.105, 0.40, FOG), ry));
      col = mix(col, skyRefl, fq);
      /* The capture excludes the solar disc: direct GGX counts it once. */
      col += sunSpecular*wfade;
      /* --- backlit crests ---------------------------------------------------
         a wave face turned toward us has the sun behind it, so the thin water
         at the crest glows through. Warm turquoise pulled out of cShalR,
         strongest when the sun is on the rim. This is the green-blue rim that
         Wind Waker water lives on. */
      vec2 vd = normalize(rd.xz + vec2(1e-5, 0.0));
      float toward = clamp(-dot(n.xz, vd), 0.0, 1.0);
      float toSun = pow(clamp(dot(rd, shineDir), 0.0, 1.0), 6.0);
      float lowSun = 1.0 - smoothstep(0.06, 0.44, shineDir.y);
      float crest = smoothstep(0.10, 0.95, h);
      vec3 sssCol = mix(vec3(0.16,0.92,0.70), cShalR, 0.28)*mix(vec3(1.0), uSunColR, 0.45);
      /* pulled back where the sky reflection already owns the pixel, so the
         glow stays a rim on the near swell rather than a green cast. */
      col += sssCol*(crest*pow(toward, 1.4)*toSun*lowSun*shineAmt*wfade
                     *(1.0 - fq*0.70)*SSS_GAIN);
    }
    /* WATER: foam takes the light instead of being a flat fill -- hot and the
       colour of the sun inside the path, cool in the shadowed troughs. */
    /* JOIN: the sun colours the foam as a tint, not as radiance -- with the HDR
       sun colour the near foam went the colour of lava. Unit-peak tint. */
    vec3 shineTint = shineCol/max(max(shineCol.r, shineCol.g), max(shineCol.b, 1e-3));
    vec3 foamCol = cFoamR*mix(vec3(0.78,0.86,1.03), shineTint*1.42,
                             clamp(pathW*shineAmt*1.2, 0.0, 1.0));
    col = mix(col, mix(cFoamR, foamCol, FX_WATER), foam);
  }
  col = mix(col, uHazeR, FOG*0.11);
  if (RAIN > 0.001) {
    float r = rainLayer(uv, t, 14.76, 88.57, 2.6, 0.22)*0.62
            + rainLayer(uv + 3.7, t, 10.16, 62.00, 4.2, 0.17)*0.34;
    col = mix(col, min(uHazeR*1.45 + 0.10, vec3(mix(1.0, 4.0, FX_SKY))), clamp(r,0.0,1.0)*0.55*RAIN);
  }
  gl_FragColor = vec4(uRaw > 0.5 ? col : finish(col), 1.0);
#endif
}`;

/* ?fx= picks which lighting techniques render. Absent: everything on.
   ?fx=none          the classic frame, every switch off
   ?fx=sky,water     only the listed switches on
   ?fx=-bloom        everything on except the listed ones */
export const FX_NAMES = ["sky", "rays", "water", "bloom"];
export function fxFromSearch(search) {
  const raw = new URLSearchParams(search || "").get("fx");
  if (raw == null || raw === "") return [1, 1, 1, 1];
  const parts = raw.split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
  if (parts.includes("none") || parts.includes("classic")) return [0, 0, 0, 0];
  const negate = parts.every(s => s.startsWith("-"));
  return FX_NAMES.map(n => negate ? (parts.includes("-" + n) ? 0 : 1) : (parts.includes(n) ? 1 : 0));
}

/* ------------------------------------------------------------------ bloom */
/* POST region. The chain is: scene -> HDR target (uRaw = 1) -> soft-threshold
   bright pass at half res -> quarter -> eighth, each level separably blurred,
   then a weighted sum of the three added back and run through finish() in one
   composite to the canvas. Gated on FX_BLOOM, so ?fx=none and ?fx=-bloom draw
   the single pass straight to the canvas exactly as they always did.

   The shipping numbers assume the HDR the SKY and WATER regions are moving to
   and that they reach here through uRaw = 1: bright daytime sky about 1.0,
   water below 1.0, the sun disc somewhere in 10..40, with finish() applying
   exposure + tonemap afterwards. The threshold therefore sits just above sky
   white, so a clear day does not wash out and only the sun, the moon, the
   glitter path and the hottest foam crests carry a glow.

   BLOOM_*_LDR are the same numbers for an already tonemapped 0..1 scene: a
   machine with no float colour buffers, or the classic LDR sky and water
   (?fx=bloom, ?fx=-sky). Which pair is used is decided per frame in render(). */
const BLOOM_THRESHOLD = 2.6;       /* linear radiance where the glow starts: above the
                                      sky (~1..2.5) and lit foam, so only the disc, the
                                      moon, the sun path and the sparkle bloom */
const BLOOM_STRENGTH = 0.55;       /* fraction of the blurred energy added back */
const BLOOM_THRESHOLD_LDR = 0.86;
const BLOOM_STRENGTH_LDR = 0.45;
const BLOOM_KNEE = 0.30;           /* soft-knee width, as a fraction of threshold */
const BLOOM_SAT = 0.22;            /* saturation lift: warm sun, cold moon, never white */
const BLOOM_CLAMP = 64.0;          /* firefly guard, above the brightest sun disc */
/* one weight per mip -- half, quarter, eighth -- summing to 1, so the bloom is
   a sum of gaussians: tight around the source, still carrying at the edges.
   The list is the only place the level count is written down. */
const BLOOM_MIX = [0.42, 0.33, 0.25];
const BLOOM_LEVELS = BLOOM_MIX.length;

const POST_VS = "attribute vec2 a;varying vec2 vUv;void main(){vUv=a*0.5+0.5;gl_Position=vec4(a,0.,1.);}";
const POST_HEAD = "precision highp float;\nvarying vec2 vUv;\nuniform sampler2D uTex;\nuniform vec2 uStep;\n";
/* bright pass: halves the scene and keeps only what is above the knee. The
   saturation lift is what makes the sun's bloom read orange and the moon's read
   blue instead of both blooming to a white smear. */
const BRIGHT_FS = POST_HEAD + `
uniform vec3 uThresh;   /* threshold, knee, saturation */
void main(){
  vec3 c = texture2D(uTex, vUv + uStep*vec2(-1.0,-1.0)).rgb
         + texture2D(uTex, vUv + uStep*vec2( 1.0,-1.0)).rgb
         + texture2D(uTex, vUv + uStep*vec2(-1.0, 1.0)).rgb
         + texture2D(uTex, vUv + uStep*vec2( 1.0, 1.0)).rgb;
  c = min(c*0.25, vec3(${BLOOM_CLAMP.toFixed(1)}));
  float br = max(c.r, max(c.g, c.b));
  float knee = max(uThresh.y, 1e-4);
  float soft = clamp(br - uThresh.x + knee, 0.0, 2.0*knee);
  soft = soft*soft/(4.0*knee);
  c *= max(soft, br - uThresh.x)/max(br, 1e-4);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  gl_FragColor = vec4(max(mix(vec3(l), c, 1.0 + uThresh.z), vec3(0.0)), 1.0);
}`;
/* 4 bilinear taps on the corners of the destination texel: a clean 4x4 box */
const DOWN_FS = POST_HEAD + `
void main(){
  vec3 c = texture2D(uTex, vUv + uStep*vec2(-1.0,-1.0)).rgb
         + texture2D(uTex, vUv + uStep*vec2( 1.0,-1.0)).rgb
         + texture2D(uTex, vUv + uStep*vec2(-1.0, 1.0)).rgb
         + texture2D(uTex, vUv + uStep*vec2( 1.0, 1.0)).rgb;
  gl_FragColor = vec4(c*0.25, 1.0);
}`;
/* 9-tap gaussian folded onto 5 linear samples; uStep carries the axis */
const BLUR_FS = POST_HEAD + `
void main(){
  vec3 c = texture2D(uTex, vUv).rgb*0.2270270270;
  c += (texture2D(uTex, vUv + uStep*1.3846153846).rgb + texture2D(uTex, vUv - uStep*1.3846153846).rgb)*0.3162162162;
  c += (texture2D(uTex, vUv + uStep*3.2307692308).rgb + texture2D(uTex, vUv - uStep*3.2307692308).rgb)*0.0702702703;
  gl_FragColor = vec4(c, 1.0);
}`;
/* the only pass that writes the canvas. finish() is interpolated from the SKY
   region's chunk so the two can never drift; uFx comes with it because finish()
   is required to stay identity while FX_SKY is off. uFinish is 0 only when the
   scene had to be rendered to an LDR target and already finished itself. */
const COMPOSITE_FS = `precision highp float;
varying vec2 vUv;
uniform sampler2D uScene${BLOOM_MIX.map((_, i) => ", uB" + i).join("")};
uniform float uStrength, uFinish, uTime;
uniform vec4 uFx;
#define FX_SKY   uFx.x
#define FX_RAYS  uFx.y
#define FX_WATER uFx.z
#define FX_BLOOM uFx.w
${SEA_FINISH_GLSL}
void main(){
  vec3 hdr = texture2D(uScene, vUv).rgb;
  vec3 b = ${BLOOM_MIX.map((wt, i) => `texture2D(uB${i}, vUv).rgb*${wt.toFixed(3)}`).join("\n         + ")};
  vec3 c = hdr + b*uStrength;
  gl_FragColor = vec4(uFinish > 0.5 ? finish(c) : c, 1.0);
}`;

/* Same ray as the shader, including the moving world camera. */
export function waterIntersection(cx, cy, width, height, eye, view, lens, zoom = 1) {
  if (!(width > 0 && height > 0) || eye[1] <= 0) return null;
  const x = (cx - width / 2) / height / zoom * lens[0];
  const y = (height / 2 - cy) / height / zoom * lens[0] + lens[1];
  const dx = view[0] * x + view[3] * y - view[6];
  const dy = view[1] * x + view[4] * y - view[7];
  const dz = view[2] * x + view[5] * y - view[8];
  if (dy / Math.hypot(dx, dy, dz) > -0.004) return null;
  const t = -eye[1] / dy;
  return [eye[0] + dx * t, eye[2] + dz * t];
}

/* Fixed world-space capture: never tied to the view, zoom, DPR or canvas size.
   Natural motion is 2Hz; scrubs/explicit edits are coalesced at at most 10Hz.
   A pending edit survives until captured, including the final drag position. */
const ENV_SIZE = 256;
export function reflectionCache() {
  let capturedAt = -Infinity, clockOffset = null, urgent = true, captures = 0;
  return {
    invalidate() { urgent = true; },
    due(now, dateMs) {
      if (dateMs !== null) {
        const offset = dateMs - now*1000;
        if (clockOffset !== null && Math.abs(offset - clockOffset) > 250) urgent = true;
        clockOffset = offset;
      }
      return now - capturedAt >= (urgent ? 0.1 : 0.5) - 1e-9;
    },
    captured(now) { capturedAt = now; urgent = false; captures++; },
    stats() { return { captures, capturedAt, pending: urgent, size: ENV_SIZE }; },
  };
}

export function Sea(canvas) {
  const attrs = { antialias: false, alpha: false, depth: false, stencil: false };
  let gl, renderer;
  try {
    gl = canvas?.getContext("webgl2", attrs);
    if (!gl) return null;
    renderer = new WebGLRenderer({ canvas, context: gl, ...attrs });
  } catch { return null; }
  renderer.toneMapping = NoToneMapping;
  renderer.outputColorSpace = LinearSRGBColorSpace;
  const hdr = !!(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"));
  /* Without HDR attachments, native cubemap mipmaps still filter reflections.
     Never fall back to evaluating sharp stars directly on moving water. */
  const pmrem = hdr ? new PMREMGenerator(renderer) : null;
  const fallbackEnvironment = hdr ? null : new WebGLCubeRenderTarget(ENV_SIZE, {
    type: UnsignedByteType, depthBuffer: false, stencilBuffer: false,
    generateMipmaps: true, minFilter: LinearMipmapLinearFilter,
  });
  const fallbackCamera = hdr ? null : new CubeCamera(0.1, 10, fallbackEnvironment);
  const cache = reflectionCache();
  let environment = null, captureMs = 0, disposed = false; // CPU submission time, not a GPU timer
  const uniform = value => ({ value });
  const uniforms = {};
  const material = (vertexShader, fragmentShader, values = {}, defines = {}) => new ShaderMaterial({
    vertexShader, fragmentShader, uniforms: values, defines,
    depthTest: false, depthWrite: false, blending: NoBlending, toneMapped: false,
  });
  const seaMaterial = material(SEA_VS, SEA_FS, uniforms, {
    FW: "fwidth", ENVMAP_TYPE_CUBE_UV: 1,
    CUBEUV_MAX_MIP: Math.log2(ENV_SIZE).toFixed(1), CUBEUV_TEXEL_WIDTH: 1 / (3 * ENV_SIZE), CUBEUV_TEXEL_HEIGHT: 1 / (4 * ENV_SIZE),
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("a", new Float32BufferAttribute([-1, -1, 3, -1, -1, 3], 2));
  geometry.setDrawRange(0, 3);
  const triangle = new Mesh(geometry, seaMaterial);
  triangle.frustumCulled = false;
  const camera = new Camera();
  const pass = (target, mat) => {
    triangle.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(triangle, camera);
  };
  const captureUniforms = {};
  const captureMaterial = material(`
    varying vec3 vSkyDirection;
    void main(){
      vSkyDirection = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`, SEA_FS, captureUniforms, { SEA_CAPTURE: 1, FW: "fwidth" });
  captureMaterial.side = BackSide;
  const skyBox = new Mesh(new BoxGeometry(2, 2, 2), captureMaterial);
  const captureScene = new Scene();
  captureScene.add(skyBox);

  /* Same authored bloom passes and weights; Three owns target/program state. */
  const postUniforms = () => ({ uTex: uniform(null), uStep: uniform([0, 0]) });
  const pBright = material(POST_VS, BRIGHT_FS, { ...postUniforms(), uThresh: uniform([0, 0, 0]) });
  const pDown = material(POST_VS, DOWN_FS, postUniforms());
  const pBlur = material(POST_VS, BLUR_FS, postUniforms());
  const pComp = material(POST_VS, COMPOSITE_FS, {
    uScene: uniform(null), uStrength: uniform(0), uFinish: uniform(0), uTime: uniform(0), uFx: uniform(null),
    ...Object.fromEntries(BLOOM_MIX.map((_, i) => ["uB" + i, uniform(null)])),
  });
  const targets = [];
  const dropTargets = () => { for (const t of targets) t.dispose(); targets.length = 0; };
  const allocTargets = () => {
    dropTargets();
    const makeTarget = (w, h) => new WebGLRenderTarget(w, h, {
      type: hdr ? HalfFloatType : UnsignedByteType, depthBuffer: false, stencilBuffer: false,
    });
    targets.push(makeTarget(W, H));
    for (let i = 0; i < BLOOM_LEVELS; i++) {
      const w = Math.max(1, W >> (i + 1)), h = Math.max(1, H >> (i + 1));
      targets.push(makeTarget(w, h), makeTarget(w, h));
    }
  };
  const level = i => targets[1 + i * 2];
  const scratch = i => targets[2 + i * 2];
  const filterPass = (mat, source, target, step) => {
    mat.uniforms.uTex.value = source.texture;
    mat.uniforms.uStep.value = step;
    pass(target, mat);
  };
  const bloomChain = threshold => {
    pBright.uniforms.uThresh.value = [threshold, threshold * BLOOM_KNEE, BLOOM_SAT];
    filterPass(pBright, targets[0], level(0), [1 / W, 1 / H]);
    for (let i = 0; i < BLOOM_LEVELS; i++) {
      if (i > 0) {
        const s = level(i - 1);
        filterPass(pDown, s, level(i), [1 / s.width, 1 / s.height]);
      }
      const a = level(i), b = scratch(i);
      filterPass(pBlur, a, b, [1 / a.width, 0]);
      filterPass(pBlur, b, a, [0, 1 / a.height]);
    }
  };

  /* live uniform block + the two ends of the cross-fade */
  const cur = new Float32Array(PACK.day), from = new Float32Array(NF), to = new Float32Array(PACK.day);
  const V = {
    deep: cur.subarray(0, 3), shal: cur.subarray(3, 6), foam: cur.subarray(6, 9),
    sky: cur.subarray(9, 12), sky2: cur.subarray(12, 15), sun: cur.subarray(15, 18),
    key: cur.subarray(18, 21), sunCol: cur.subarray(21, 24), haze: cur.subarray(24, 27),
    cloudB: cur.subarray(27, 30), cloudA: cur.subarray(30, 34),
    amt: cur.subarray(34, 38), amt2: cur.subarray(38, 42),
  };
  /* sun, moon, moon visibility, then the moon's radius and fullness */
  const celestial = new Float32Array(9);
  celestial.set(moonShape(TUNED), 7);
  let hasCelestial = false, celestialMs = null;
  const updateCelestial = d => {
    const c = celestialForDate(d);
    celestialMs = d.getTime();
    celestial.set(c.sun, 0); celestial.set(c.moon, 3); celestial[6] = c.moonVisibility;
    celestial.set(c.moonShape, 7);
    hasCelestial = true; dirty = true;
  };
  const applyCelestial = () => {
    if (!hasCelestial) return;
    cur.set(celestial.subarray(0, 3), 15);
    cur.set(celestial.subarray(3, 6), 46);
    cur[49] = celestial[6];
  };
  const renorm = o => {
    const l = Math.hypot(cur[o], cur[o + 1], cur[o + 2]) || 1;
    cur[o] /= l; cur[o + 1] /= l; cur[o + 2] /= l;
  };
  const upload = () => {
    applyCelestial();
    renorm(15); renorm(18); renorm(46);
    uniforms.uZoom.value = zoom;
    uniforms.uWaveIntensity.value = waveIntensity;
    uniforms.uMoon.value = cur[49];
    uniforms.uBats.value = cur[50];
  };

  const DUR = 2.0;                 /* seconds for a full weather change */
  const rip = new Float32Array(24);
  let slot = 0, W = 0, H = 0, cw = "day";
  let mixT = 1, dirty = true, live = false, last = -1;
  let zoom = 1, waveIntensity = 1;
  const tune = new Float32Array(4);
  const fxv = new Float32Array([1, 1, 1, 1]);
  const eye = new Float32Array([0, 2.5, 0]);
  const view = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  const lens = new Float32Array([1, -0.115]);
  for (const [name, value] of Object.entries({
    cDeep: V.deep, cShal: V.shal, cFoam: V.foam, cSky: V.sky, cSky2: V.sky2,
    uSun: V.sun, uKey: V.key, uSunCol: V.sunCol, uHaze: V.haze,
    uCloudB: V.cloudB, uCloudA: V.cloudA, uAmt: V.amt, uAmt2: V.amt2,
    uMoonDir: cur.subarray(46, 49), uMoon: cur[49], uMoonShape: celestial.subarray(7, 9), uBats: cur[50], uFx: fxv,
    uZoom: zoom, uWaveIntensity: waveIntensity, uEye: eye, uView: view, uLens: lens,
    uTune: tune, uRip: rip, uTime: 0, uRes: [2, 2], uPx: 1, uRaw: 0,
    uEnvironment: null, uHasEnvironment: false, uFallbackEnvironment: fallbackEnvironment?.texture || null,
  })) uniforms[name] = uniform(value);
  Object.assign(captureUniforms, uniforms, {
    // Fixed angular sizing for the authored sky, independent of display/DPR.
    uRes: uniform([800, 800]), uPx: uniform(1), uZoom: uniform(1),
  });

  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      dropTargets(); environment?.dispose(); pmrem?.dispose(); fallbackEnvironment?.dispose();
      geometry.dispose(); skyBox.geometry.dispose();
      for (const mat of [seaMaterial, captureMaterial, pBright, pDown, pBlur, pComp]) mat.dispose();
      renderer.dispose();
    },
    reflectionStats() { return { ...cache.stats(), captureMs, filtered: true, mode: hdr ? "pmrem" : "mipmaps" }; },
    ripple(x, z, s, now) { rip.set([x, z, now, s], slot * 4); slot = (slot + 1) % 6; },
    screenToWorld(cx, cy) {
      return waterIntersection(cx, cy, canvas.clientWidth, canvas.clientHeight, eye, view, lens, zoom);
    },
    setCamera(camera) {
      camera.updateMatrixWorld();
      const m = camera.matrixWorld.elements;
      eye.set([m[12], m[13], m[14]]);
      view.set([m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]]);
      lens.set([2 * Math.tan(camera.fov * Math.PI / 360) / camera.zoom, 0]);
      zoom = 1;
      dirty = true;
    },
    setWeather(name) {
      if (!PACK[name] || name === cw) return;
      cw = name; to.set(PACK[name]); cache.invalidate();
      if (live) { from.set(cur); mixT = 0; } else { cur.set(to); mixT = 1; }
      dirty = true;
    },
    setTime(d) {
      const [a, b, k] = timeBlendForDate(d), pa = PACK[a], pb = PACK[b];
      cw = weatherForDate(d);
      for (let i = 0; i < NF; i++) cur[i] = pa[i] + (pb[i] - pa[i]) * k;
      updateCelestial(d); applyCelestial();
      to.set(cur); mixT = 1; dirty = true;
    },
    setCelestialTime(d) { updateCelestial(d); },
    weather() { return cw; },
    setZoom(value) { zoom = clamp(Number(value) || 1, 0.5, 4); dirty = true; },
    /* Ambient swell only: cast ripples and rain impacts retain their energy. */
    setWaveIntensity(value) {
      if (!Number.isFinite(value)) return;
      waveIntensity = clamp(value, 0, 2); dirty = true;
    },
    waveIntensity() { return waveIntensity; },
    setTuning(values) {
      if (Array.isArray(values)) tune.set(values.slice(0, 4));
      else for (const [i, key] of ["crisp", "detail", "foam", "shine"].entries()) tune[i] = clamp(Number(values?.[key]) || 0, 0, 1);
      dirty = true;
    },
    tuning() { return [...tune]; },
    setFx(values) {
      const sky = fxv[0];
      fxv.set(Array.from(values).slice(0, 4).map(v => (v ? 1 : 0)));
      if (sky !== fxv[0]) cache.invalidate();
      dirty = true;
    },
    fx() { return [...fxv]; },
    palette() { return paletteOf(cw); },
    /* same shape as palette(), but light/ambient follow the cross-fade so a
       per-frame caller can grade the fish exactly to what the sea is doing.
       label/css snap to the target -- text should not blend. */
    paletteNow() {
      const p = paletteOf(cw);
      return { label: p.label, css: p.css, light: [cur[42], cur[43], cur[44]], ambient: cur[45] };
    },
    render(now) {
      if (disposed) return;
      const dpr = Math.min(globalThis.devicePixelRatio || 1, 1.5);
      const w = Math.max(2, Math.round(canvas.clientWidth * dpr)), h = Math.max(2, Math.round(canvas.clientHeight * dpr));
      if (w !== W || h !== H) {
        W = w; H = h; renderer.setSize(w, h, false);
        uniforms.uRes.value = [w, h];
      }
      uniforms.uPx.value = dpr;
      if (fxv[3] > 0.5 && (!targets.length || targets[0].width !== W || targets[0].height !== H)) allocTargets();
      const dt = last < 0 ? 0 : Math.min(0.25, Math.max(0, now - last));
      last = now;
      if (mixT < 1) {
        mixT = Math.min(1, mixT + dt / DUR);
        const k = mixT * mixT * (3 - 2 * mixT);
        for (let i = 0; i < NF; i++) cur[i] = from[i] + (to[i] - from[i]) * k;
        dirty = true;
      }
      if (dirty) { upload(); dirty = false; }
      live = true;
      uniforms.uTime.value = now;
      if (fxv[2] > 0.5 && cache.due(now, celestialMs)) {
        const start = performance.now();
        if (pmrem) {
          const next = pmrem.fromScene(captureScene, 0, 0.1, 10, { size: ENV_SIZE });
          environment?.dispose();
          environment = next;
          uniforms.uEnvironment.value = environment.texture;
          uniforms.uHasEnvironment.value = true;
        } else {
          fallbackCamera.update(renderer, captureScene);
        }
        cache.captured(now);
        captureMs = performance.now() - start;
      }
      const bloom = fxv[3] > 0.5 && targets.length > 0;
      const raw = bloom && hdr;
      uniforms.uRaw.value = raw ? 1 : 0;
      pass(bloom ? targets[0] : null, seaMaterial);
      if (!bloom) return;
      const wide = raw && (fxv[0] > 0.5 || fxv[2] > 0.5);
      bloomChain(wide ? BLOOM_THRESHOLD : BLOOM_THRESHOLD_LDR);
      pComp.uniforms.uStrength.value = wide ? BLOOM_STRENGTH : BLOOM_STRENGTH_LDR;
      pComp.uniforms.uFinish.value = raw ? 1 : 0;
      pComp.uniforms.uTime.value = now;
      pComp.uniforms.uFx.value = fxv;
      pComp.uniforms.uScene.value = targets[0].texture;
      for (let i = 0; i < BLOOM_LEVELS; i++) pComp.uniforms["uB" + i].value = level(i).texture;
      pass(null, pComp);
    },
  };
}
