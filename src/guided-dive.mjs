/* The guided dive: a resident leads you down to the thing they found. Pure
   choreography -- no three, no DOM, no clock but the dt it is handed. The lead
   asks once a frame where everyone should be and how dark it is.

   Everything there is to tune is in MOODS. Stages are in seconds; `descend` is
   [near, far], stretched by distance. A light is { stage: [[at, level], ...] }:
   from whatever it was when the stage began it eases through those keys and
   then holds, so nothing jumps unless two keys are set close together, which
   is how the floodlights snap. A stage of 0 seconds does not happen. */
const MOODS = {
  /* awe: a long way down, the lamp goes, nothing at all, and then the breakers */
  giant: {
    beckon: 1.6, descend: [8, 22], arrive: 1.1, dark: 3.9, reveal: 2.4, part: 2.6,
    weave: 1, rise: -0.22,          // how far above it you hang, per unit of distance: below, looking up
    lamp: { beckon: [[0.7, 0], [1.0, 1]], dark: [[0.1, 1], [0.24, 0]] },
    hush: { descend: [[6, 0.35]], arrive: [[1.0, 0.5]], dark: [[0.1, 0.5], [1.1, 1]], part: [[2.5, 0]] },
    flood: { reveal: [[0.06, 0.40], [0.13, 0.24], [0.22, 0.42], [0.60, 0.42], [0.67, 0.72], [1.15, 0.72], [1.22, 1]],
             part: [[2.4, 0]] },
    cues: { lampOn: ["beckon", 0.7], bubbles: ["descend", 0.5], lampOff: ["dark", 0.1], flood: ["reveal", 0] },
  },
  /* wonder: the light comes up so slowly you are not sure when it started */
  swarm: {
    beckon: 1.6, descend: [8, 20], arrive: 1.2, dark: 2.8, reveal: 5.5, part: 2.8,
    weave: 1, rise: -0.08,
    lamp: { beckon: [[0.7, 0], [1.0, 1]], dark: [[0.1, 1], [0.6, 0]] },
    hush: { descend: [[6, 0.3]], arrive: [[1.0, 0.45]], dark: [[1.4, 1]], part: [[2.7, 0]] },
    flood: { reveal: [[5.3, 1]], part: [[2.6, 0]] },
    /* no breaker here: a clunk would say switch, and this is a bloom */
    cues: { lampOn: ["beckon", 0.7], lampOff: ["dark", 0.1], bubbles: ["reveal", 0.3] },
  },
  /* respect: you do not switch the lights on over something that old */
  elder: {
    beckon: 2.0, descend: [9, 22], arrive: 1.4, dark: 2.6, reveal: 3.8, part: 3.2,
    weave: 0.4, rise: 0.08,
    lamp: { beckon: [[0.8, 0], [1.6, 1]], dark: [[2.0, 0.25]], reveal: [[0.4, 0.25], [3.6, 0.85]], part: [[3.0, 0]] },
    hush: { descend: [[7, 0.25]], dark: [[2.2, 0.6]], part: [[3.0, 0]] },
    flood: { reveal: [[0.4, 0], [3.6, 0.3]], part: [[3.0, 0]] },
    cues: { lampOn: ["beckon", 0.8], bubbles: ["descend", 0.8] },
  },
  /* tenderness: nothing is hidden from you, you are simply brought close */
  family: {
    beckon: 1.4, descend: [6, 16], arrive: 1.0, dark: 0, reveal: 1.9, part: 2.2,
    weave: 0.7, rise: 0.10,
    lamp: { beckon: [[0.6, 0], [1.0, 0.8]], part: [[2.0, 0]] },
    hush: {},
    flood: { reveal: [[1.7, 0.45]], part: [[2.0, 0]] },
    cues: { lampOn: ["beckon", 0.6], bubbles: ["arrive", 0.2] },
  },
  /* delight: they cannot wait, and the dark is only there to be cheeky */
  newcomer: {
    beckon: 0.9, descend: [5, 13], arrive: 0.5, dark: 1.3, reveal: 0.9, part: 2.0,
    weave: 1.5, rise: 0.05,
    lamp: { beckon: [[0.3, 0], [0.45, 1]], dark: [[0.05, 1], [0.17, 0]] },
    hush: { dark: [[0.7, 0.85]], part: [[1.8, 0]] },
    flood: { reveal: [[0.08, 0.6], [0.28, 0.6], [0.36, 1]], part: [[1.8, 0]] },
    cues: { lampOn: ["beckon", 0.3], bubbles: ["descend", 0.2], lampOff: ["dark", 0.05], flood: ["reveal", 0] },
  },
};

const FAR = 1200;               // units at which the descent takes its longest
const STANDOFF = [2.2, 7];      // sizes, plus this many units: where you are set down
const CEILING = -3;
const CLEAR = 5, LEADER_CLEAR = 3;        // off the rock: you, and the middle of a five-unit diver
/* the swim camera's boom in the ocean (chaseBack and chaseRise at diver size).
   Framing is decided from there, not from the swimmer's own eyes. */
const BOOM = { back: 12.1, rise: 3.3 };
const LEAD = { ahead: 7.8, side: 3.4, up: -0.8 };   // the leader on the way down, in the gaze's frame
const BESIDE = { ahead: 5, up: 0.4 };               // ...and at the spot; how far aside depends on the creature
const STEEPEST = 1.15;          // radians: past this a gaze is a plumb line and yaw means nothing

const STAGES = ["beckon", "descend", "arrive", "dark", "reveal", "linger", "part", "done"];
const POSE = { beckon: "point", descend: "swim", arrive: "idle", dark: "idle",
               reveal: "point", linger: "idle", part: "wave", done: "idle" };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) });
const point = ({ x, y, z }) => ({ x, y, z });
const yawTo = (a, b) => Math.atan2(a.x - b.x, a.z - b.z);
const pitchTo = (a, b) => Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z));
/* the same heading, written as the turn nearest to one already held */
const near = (yaw, held) => held + Math.atan2(Math.sin(yaw - held), Math.cos(yaw - held));
/* a critically damped spring, solved rather than stepped, so 20 frames a
   second and 60 turn the same head the same way */
function spring(s, want, rate, dt) {
  const off = s.at - want, k = (s.v + rate * off) * dt, e = Math.exp(-rate * dt);
  s.v = (s.v - rate * k) * e;
  s.at = want + (off + k) * e;
}

/* no weave, no flicker, more time: the lights come up in one breath */
function calmer(m) {
  const reveal = Math.max(m.reveal, 1.8), up = m.flood.reveal;
  return { ...m, weave: 0, reveal, descend: m.descend.map(s => s * 1.2),
    flood: { ...m.flood, reveal: [[reveal - 0.1, up[up.length - 1][1]]] } };
}

export function startDive({ kind, from, player, target, size, groundAt, reducedMotion }) {
  const mood = reducedMotion ? calmer(MOODS[kind]) : MOODS[kind];
  const yaw = yawTo(player, from), pitch = clamp(pitchTo(player, from), -STEEPEST, STEEPEST);
  const d = {
    mood, size, groundAt, stand: size * STANDOFF[0] + STANDOFF[1],
    stage: 0, t: 0, clock: 0, released: false, fired: new Set(),
    start: point(player), from: point(from),
    clear: Math.min(CLEAR, player.y - groundAt(player.x, player.z)),
    pos: point(player), vel: { x: 0, y: 0, z: 0 },
    seen: point(target), drift: { x: 0, y: 0, z: 0 },
    bearing: yawTo(player, target),       // from the creature out to where you will hang
    came: yawTo(player, target),          // ...and which side of it you are coming from
    lift: 0, leaderLift: 0,               // over the rock, on top of the way itself
    apart: { x: from.x - player.x, y: from.y - player.y, z: from.z - player.z },
    first: { yaw, pitch }, heading: yaw,
    yaw: { at: yaw, v: 0 }, pitch: { at: pitch, v: 0 },
    turn: { at: yawTo(from, player), v: 0 }, tip: { at: 0, v: 0 },
    light: { lamp: 0, flood: 0, hush: 0 },          // as they stood when this stage began
  };
  const to = berth(d);
  const way = Math.hypot(to.x - player.x, to.y - player.y, to.z - player.z);
  d.span = lerp(mood.descend[0], mood.descend[1], Math.min(1, way / FAR));
  /* he leads from the side his station is on, so he never cuts across you */
  const across = (from.z - player.z) * (to.x - player.x) - (from.x - player.x) * (to.z - player.z);
  d.side = across > 0 ? 1 : -1;
  return d;
}

export function releaseDive(d) { d.released = true; }

const lasts = d => {
  const name = STAGES[d.stage];
  if (name === "descend") return d.span;
  if (name === "linger") return d.released ? 0 : Infinity;
  return name === "done" ? Infinity : d.mood[name];
};

function level(d, which, t) {
  let at = 0, v = d.light[which];
  for (const [then, to] of d.mood[which][STAGES[d.stage]] || []) {
    if (t < then) return lerp(v, to, smooth(at, then, t));
    at = then; v = to;
  }
  return v;
}
const levels = (d, t) => ({ lamp: level(d, "lamp", t), flood: level(d, "flood", t), hush: level(d, "hush", t) });

/* where you are being taken: off the creature's flank, wherever it is by now */
function berth(d) {
  const out = d.stand * Math.sqrt(1 - d.mood.rise ** 2);
  return { x: d.seen.x + Math.sin(d.bearing) * out,
           y: Math.min(CEILING, d.seen.y + d.stand * d.mood.rise),
           z: d.seen.z + Math.cos(d.bearing) * out };
}

/* The ground comes in steps, and a swimmer who only reacts to what is under
   him hops up every one. So look along the way: rock that is still to come
   lifts him a little, more as it nears, wholly by the time he is over it, and
   lets him down as gently behind. The samples sit at fixed moments rather than
   fixed distances ahead, so each patch of rock only ever swells and fades.
   It is measured against the lower of the way there and here, or a steep way
   down would sag into rock it had just cleared. */
const BEAT = 0.1, SPARE = 3;     // and a little over, so the hard limit below is not what steers
function liftOver(d, at, clear, held, dt) {
  const now = at(0).y;
  let need = 0;
  for (let k = Math.ceil((d.clock - 3.0) / BEAT); k * BEAT < d.clock + 2.6; k++) {
    const ahead = k * BEAT - d.clock, p = at(ahead);
    const share = 1 - (ahead > 0 ? smooth(0.6, 2.6, ahead) : smooth(0.1, 3.0, -ahead));
    need = Math.max(need, (d.groundAt(p.x, p.z) + clear + SPARE - Math.min(now, p.y)) * share);
  }
  return held + (need - held) * (1 - Math.exp(-dt / 0.12));
}
const above = (d, p, lift, clear) => Math.min(CEILING, Math.max(p.y + lift, d.groundAt(p.x, p.z) + clear));

export function stepDive(d, dt, { target }) {
  const m = d.mood;
  d.clock += dt; d.t += dt;
  while (d.t >= lasts(d)) {
    /* a linger ends when it is told to, so what it leaves behind is now */
    const end = STAGES[d.stage] === "linger" ? d.t : lasts(d);
    d.light = levels(d, end);
    d.t -= end; d.stage++;
  }
  const stage = STAGES[d.stage];
  const light = levels(d, d.t);
  const cues = [];
  for (const [cue, [when, at]] of Object.entries(m.cues)) {
    const i = STAGES.indexOf(when);
    if (d.fired.has(cue) || d.stage < i || (d.stage === i && d.t < at)) continue;
    d.fired.add(cue); cues.push(cue);
  }

  /* --- the creature, followed the way an eye does: it keeps up with a steady
     swim exactly, and takes a sudden change of place over a second */
  for (const a of ["x", "y", "z"]) {
    const off = target[a] - d.seen[a];
    d.drift[a] += off * 1.44 * dt;
    d.seen[a] += (d.drift[a] + off * 2.4) * dt;
  }

  const down = d.clock - m.beckon;                              // seconds into the descent
  const setOff = smooth(m.beckon * 0.6, m.beckon + 1.9, d.clock);  // turning from him to the way down
  const last = Math.min(4.5, d.span * 0.5);
  const close = smooth(d.span - last, d.span, down);          // ...and from the way down to it
  const tuck = smooth(d.span - 1.5, d.span + m.arrive * 0.9, down);  // the leader making room

  /* Come round to its flank, so it crosses the view instead of facing you.
     sin(2x) pulls to whichever side is nearer and is flat between the two, so
     a small quick fish circling under you rocks this gently rather than
     snapping it over. Never round to the far side of it, which would take you
     over its back with your head spinning, and settled by the time you arrive. */
  const speed = Math.hypot(d.drift.x, d.drift.z);
  const flank = Math.atan2(d.drift.x, d.drift.z) + Math.PI / 2;
  d.bearing += Math.sin(2 * (flank - d.bearing)) * 0.35 * Math.min(1, speed / 0.3) *
    (1 - smooth(d.span * 0.6, d.span, down)) * dt;
  d.bearing = clamp(d.bearing, d.came - 1.4, d.came + 1.4);

  /* --- you ----------------------------------------------------------------- */
  const to = berth(d);
  let along;
  if (d.stage <= 1) {
    along = ahead => {
      const p = mix(d.start, to, smooth(0, d.span, down + ahead));
      p.y -= Math.max(0, d.start.y - CEILING) * smooth(0, m.beckon, d.clock + ahead) *
        (1 - smooth(0, d.span, down + ahead));
      return p;
    };
    const p = along(0);
    if (dt > 0) for (const a of ["x", "y", "z"]) d.vel[a] = (p[a] - d.pos[a]) / dt;
    d.pos = p;
  } else {
    /* hold your distance and nothing else: it swims by, and you turn to watch */
    const dx = d.pos.x - d.seen.x, dz = d.pos.z - d.seen.z, out = Math.hypot(dx, dz);
    const back = (Math.hypot(to.x - d.seen.x, to.z - d.seen.z) - out) / out * 0.35;
    const want = { x: dx * back, y: (to.y - d.pos.y) * 0.35, z: dz * back };
    for (const a of ["x", "y", "z"]) {
      d.vel[a] += (want[a] - d.vel[a]) * (1 - Math.exp(-1.5 * dt));
      d.pos[a] += d.vel[a] * dt;
    }
    along = ahead => ({ x: d.pos.x + d.vel.x * ahead, y: d.pos.y + d.vel.y * ahead, z: d.pos.z + d.vel.z * ahead });
  }
  /* you may have been resting nearer the rock than a dive allows */
  const clear = lerp(d.clear, CLEAR, smooth(0, m.beckon, d.clock));
  d.lift = liftOver(d, along, clear, d.lift, dt);
  /* You go over a ridge as a pair: whatever he has to clear, you clear, or he
     climbs out of the top of your view. He is where he was beside you a frame
     ago, which is near enough to choose a height by. */
  d.leaderLift = liftOver(d, ahead => {
    const p = along(ahead);
    return { x: p.x + d.apart.x, y: p.y + d.apart.y, z: p.z + d.apart.z };
  }, LEADER_CLEAR, d.leaderLift, dt);
  const lift = Math.max(d.lift, d.leaderLift * setOff);
  const follow = { x: d.pos.x, y: above(d, d.pos, lift, clear), z: d.pos.z };
  if (stage === "beckon") follow.y = Math.max(follow.y, d.pos.y);     // eased under the ceiling, not dropped

  /* --- your gaze: him, then the way down, then it --------------------------
     A plunge has no heading of its own, and one that starts right over the
     creature even drifts away from it, so the way down is read against the
     direction you will finally look: sideways travel turns your head, travel
     away never does. */
  const way = { x: to.x - d.start.x, y: to.y - d.start.y, z: to.z - d.start.z };
  const len = Math.hypot(way.x, way.y, way.z) || 1;
  const ix = -Math.sin(d.bearing), iz = -Math.cos(d.bearing);
  const inward = Math.max(0, (way.x * ix + way.z * iz) / len) + (way.y / len) ** 2 + 0.15;
  const aside = (way.x * iz - way.z * ix) / len;
  const sx = d.seen.x - follow.x, sz = d.seen.z - follow.z, flat = Math.hypot(sx, sz) || 1;
  const hx = lerp(aside * iz + inward * ix, sx / flat, close);
  const hz = lerp(-aside * ix + inward * iz, sz / flat, close);
  d.heading = near(Math.atan2(-hx, -hz), d.heading);
  /* the boom rides above you, which would hang a small thing behind your own
     head; looking a touch under it lifts it clear */
  const under = Math.min(0.06, BOOM.rise / d.stand);
  const dive = lerp(clamp(Math.asin(way.y / len), -STEEPEST, STEEPEST),
    clamp(pitchTo(follow, d.seen) - under, -STEEPEST, STEEPEST), close);
  spring(d.yaw, lerp(d.first.yaw, d.heading, setOff), 5, dt);
  spring(d.pitch, lerp(d.first.pitch, dive, setOff), 5, dt);

  /* --- him ------------------------------------------------------------------
     Held in the frame of your gaze, because what matters is that you can see
     him: clear of your own back on the way down, and at the end just outside
     the creature's outline as the camera sees it. */
  const sy = Math.sin(d.yaw.at), cy = Math.cos(d.yaw.at), sp = Math.sin(d.pitch.at), cp = Math.cos(d.pitch.at);
  const edge = Math.max(0.23, Math.atan(d.size / (d.stand + BOOM.back)) + 0.14);
  const sway = m.weave * setOff * (1 - tuck), c = d.clock;
  const bob = m.weave ? 0.25 * Math.sin(c * 1.1) * tuck : 0;
  const swing = Math.sin(c * 1.3) * 0.9 * sway;
  const f = lerp(LEAD.ahead, BESIDE.ahead, tuck) + Math.sin(c * 0.7 + 2) * 0.8 * sway;
  const r = d.side * lerp(LEAD.side, Math.tan(edge) * (BOOM.back + BESIDE.ahead), tuck) + swing;
  const u = lerp(LEAD.up, BESIDE.up, tuck) + Math.sin(c * 0.9 + 1) * 0.4 * sway + bob;
  const slot = { x: follow.x - sy * cp * f + cy * r + sy * sp * u,
                 y: follow.y + sp * f + cp * u,
                 z: follow.z - cy * cp * f - sy * r + cy * sp * u };
  const him = mix(d.from, slot, setOff);
  const risen = (follow.y - d.pos.y) * setOff;
  him.y -= risen;                 // where he would be with no rock in the way
  d.apart = { x: him.x - d.pos.x, y: him.y - d.pos.y, z: him.z - d.pos.z };
  him.y = above(d, him, Math.max(risen, d.leaderLift), LEADER_CLEAR);

  const swimming = stage === "descend", leaving = stage === "part" || stage === "done";
  const face = swimming ? d.yaw.at : yawTo(him, leaving ? follow : d.seen);
  spring(d.turn, near(face, d.turn.at), 3.5, dt);
  spring(d.tip, leaving ? 0 : swimming ? d.pitch.at : clamp(pitchTo(him, d.seen), -STEEPEST, STEEPEST), 3.5, dt);

  /* his light goes ahead of him towards it, nosing about as he weaves, and
     only reaches it once you are nearly there */
  const gap = Math.hypot(d.seen.x - him.x, d.seen.y - him.y, d.seen.z - him.z);
  const aim = mix(him, d.seen, lerp(Math.min(40, gap), gap, close) / (gap || 1));
  aim.x += cy * swing * 3 * (1 - close); aim.z -= sy * swing * 3 * (1 - close);

  return {
    stage, follow, aim, cues, ...light,
    leader: { ...him, yaw: d.turn.at, pitch: d.tip.at, pose: POSE[stage] },
    look: { yaw: d.yaw.at, pitch: d.pitch.at },
  };
}
