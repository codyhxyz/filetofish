import assert from "node:assert/strict";
import { startDive, stepDive, releaseDive } from "../src/guided-dive.mjs";

const KINDS = ["giant", "swarm", "elder", "family", "newcomer"];
const STAGES = ["beckon", "descend", "arrive", "dark", "reveal", "linger", "part", "done"];
const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const len = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const forward = ({ yaw, pitch }) => ({ x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) });
const between = (a, b) => Math.acos(clamp((a.x * b.x + a.y * b.y + a.z * b.z) /
  (Math.hypot(a.x, a.y, a.z) * Math.hypot(b.x, b.y, b.z)), -1, 1)) / DEG;
const from = (a, b) => ({ x: b.x - a.x, y: b.y - a.y, z: b.z - a.z });

/* ground the way the ocean serves it: rough, and in ten-unit steps */
const bumpy = floor => (x, z) => {
  const i = Math.floor(x / 10), k = Math.floor(z / 10);
  return floor + 12 * Math.sin(i * 0.31) * Math.cos(k * 0.23) + 8 * Math.abs(Math.sin(i * 12.9898 + k * 78.233));
};
/* the swim camera's own arithmetic: where p falls on screen, in degrees off centre */
function onScreen({ follow, look }, p) {
  const sy = Math.sin(look.yaw), cy = Math.cos(look.yaw), sp = Math.sin(look.pitch), cp = Math.cos(look.pitch);
  const v = { x: p.x - follow.x - sy * sp * 3.3 - sy * cp * 12.1, y: p.y - follow.y - cp * 3.3 + sp * 12.1,
              z: p.z - follow.z - cy * sp * 3.3 - cy * cp * 12.1 };
  const f = -sy * cp * v.x + sp * v.y - cy * cp * v.z;
  return { ahead: f, right: Math.atan2(cy * v.x - sy * v.z, f) / DEG,
           up: Math.atan2(sy * sp * v.x + cp * v.y + cy * sp * v.z, f) / DEG };
}

/* a creature on its circle, two of its own bodies across, slower as it is bigger */
function animal(at, size, still) {
  const k = clamp(Math.log(size / 0.2) / Math.log(225), 0, 1);
  const pace = still ? 0 : (1.45 + (0.16 - 1.45) * k) * 0.6 * 0.42, r = size * (0.8 + 1.3 * k);
  return t => ({ x: at.x + Math.cos(1 + t * pace) * r, y: at.y + Math.sin(t * pace * 4) * size * 0.03, z: at.z + Math.sin(1 + t * pace) * r });
}


const cues = {
  giant: "lampOn bubbles lampOff flood", swarm: "lampOn lampOff bubbles", elder: "lampOn bubbles",
  family: "lampOn bubbles", newcomer: "lampOn bubbles lampOff flood",
};
const LIMIT = { yaw: 2.2, pitch: 1.8, turn: 4.5 };      // radians a second: a head, a head, a body

/* swim one dive to its end, checking every frame, and hand back what is worth
   asserting about the whole */
function dive({ kind, size, at, floor, dt, station = { x: 6, y: -110, z: -9 }, player = { x: 0, y: -111, z: 0 },
                calm = false, ground = bumpy(floor), live = animal(at, size), stay = 8, rough = 30 }) {
  const name = `${kind}, size ${size}, to ${at.x},${at.y},${at.z}, dt ${dt.toFixed(3)}${calm ? ", calm" : ""}`;
  const d = startDive({ kind, from: station, player, target: live(0), size, groundAt: ground, reducedMotion: calm });
  const began = {}, heard = [], frames = [];
  /* the most a dive this long should ever ask: eased, so 1.5x its average */
  const pace = 1.5 * (len(player, at) + size * 3 + 10) / d.span + rough;
  let t = 0, was = { follow: player, leader: station };
  while (was.stage !== "done") {
    t += dt;
    assert(t < 50, `${name}: it ends`);
    const target = live(t), s = stepDive(d, dt, { target, player: was.follow });
    const say = what => `${name}: ${what} at ${t.toFixed(2)} (${s.stage})`;
    if (s.stage !== was.stage) {
      assert(STAGES.indexOf(s.stage) > STAGES.indexOf(was.stage), say("stages in order"));
      began[s.stage] = t;
    }
    heard.push(...s.cues);
    for (const c of s.cues) began[c] = t;
    for (const k of ["lamp", "flood", "hush"]) assert(s[k] >= 0 && s[k] <= 1, say(`${k} is ${s[k]}`));
    for (const v of [s.follow, s.leader, s.aim].flatMap(p => [p.x, p.y, p.z]).concat(s.look.yaw, s.look.pitch, s.leader.yaw, s.leader.pitch))
      assert(Number.isFinite(v), say("a number everywhere"));
    assert(s.follow.y >= ground(s.follow.x, s.follow.z) + 5 - 1e-6, say("you are in the rock"));
    assert(s.leader.y >= ground(s.leader.x, s.leader.z) + 3 - 1e-6, say("he is in the rock"));
    assert(s.follow.y <= -3 && s.leader.y <= -3, say("out of the water"));

    const v = len(s.follow, was.follow) / dt;
    assert(v < pace, say(`you move at ${v}, limit ${pace}`));
    assert(len(s.leader, was.leader) / dt < pace + 15, say("he jumps"));
    if (was.look) {
      for (const k of ["yaw", "pitch"]) assert(Math.abs(s.look[k] - was.look[k]) < LIMIT[k] * dt, say(`the ${k} jumps`));
      assert(Math.abs(s.leader.yaw - was.leader.yaw) < LIMIT.turn * dt, say("he spins"));
    }
    const into = t - began.descend;
    if (s.stage === "descend" && into > 2 && into < d.span - 1.5) {
      const f = forward(s.look), to = from(s.follow, s.leader), on = onScreen(s, s.leader);
      const lead = to.x * f.x + to.y * f.y + to.z * f.z;
      assert(lead > 6 && lead < 10, say(`he is ${lead} ahead`));
      assert(Math.abs(on.right) > 5 && Math.abs(on.right) < 16, say(`he is ${on.right} degrees aside`));
      assert(on.up < 0 && on.up > -18, say(`he is ${on.up} degrees up`));
    }
    if (s.stage === "linger") {
      const him = onScreen(s, s.leader), it = onScreen(s, target);
      assert(between(forward(s.look), from(s.follow, target)) < 5, say("your gaze is off it"));
      const outline = Math.atan(size / it.ahead) / DEG;
      assert(Math.hypot(him.right - it.right, him.up - it.up) > outline + 5, say("he is in the way"));
      assert(him.ahead > 12 && Math.abs(him.right) < 32, say("he is out of the picture"));
      const off = len(s.follow, target) / (size * 2.2 + 7);
      if (rough === 30) assert(off > 0.75 && off < 1.3, say(`you are ${off} of the way off`));
      if (t - began.linger > stay) { assert(!d.released); releaseDive(d); }
    }
    frames.push({ ...s, t, target });
    was = s;
  }
  assert.deepEqual(heard.toSorted(), cues[kind].split(" ").toSorted(), `${name}: each cue once`);
  const alone = kind === "family" ? STAGES.filter(s => s !== "dark") : STAGES;
  assert.deepEqual(STAGES.filter(s => began[s]), alone, `${name}: every stage`);
  assert(began.part - began.linger >= stay, `${name}: it lingers until told`);
  assert.deepEqual([was.lamp, was.flood, was.hush], [0, 0, 0], `${name}: hands the sea back as it was`);
  return { name, began, frames, span: d.span, total: t - stay };
}

const PLACES = [
  [-225, { x: 8, y: -122, z: -9 }], [-225, { x: 20, y: -190, z: 30 }],          // beside; below, in the small sea
  [-960, { x: 900, y: -160, z: -1200 }], [-960, { x: 0, y: -880, z: 0 }],       // far and flat; straight down
  [-960, { x: 60, y: -700, z: 180 }], [-960, { x: -200, y: -20, z: 90 }],       // steep and behind you; up
];
const after = (frames, a, b) => frames.filter(s => s.t >= a - 1e-9 && s.t < b - 1e-9);
for (const kind of KINDS) for (const size of [0.2, 3, 45]) for (const [floor, at] of PLACES) for (const dt of [1 / 60, 0.05]) {
  const { name, began, frames, span, total } = dive({ kind, size, floor, at, dt });
  assert(total < 38, `${name}: ${total}s without the talking`);
  if (kind === "giant") {
    assert(span >= 8 && span <= 22, `${name}: descends in ${span}`);
    const still = after(frames, began.lampOff, began.flood).filter(s => s.hush === 1 && s.lamp === 0 && s.flood === 0);
    assert(still.at(-1) === after(frames, 0, began.flood).at(-1), `${name}: dark right up to the breakers`);
    assert(still.length * dt > 2.5, `${name}: ${still.length * dt}s of nothing`);
    assert(after(frames, began.linger, began.part).every(s => s.flood === 1 && s.hush === 1), `${name}: lit, and only it`);
    /* a whale turns slowly enough to be met side on */
    if (size === 45) {
      const s = after(frames, began.reveal, began.part)[0], next = frames[frames.indexOf(s) + 1];
      const side = between(from(s.target, next.target), from(s.follow, s.target));
      assert(side > 50 && side < 130, `${name}: seen from ${side} degrees off its heading`);
    }
  }
  if (kind === "elder") assert(after(frames, began.descend, began.part).every(s => s.lamp >= 0.25 && s.hush <= 0.6), `${name}: never quite dark`);
  if (kind === "family") assert(frames.every(s => s.hush === 0) && after(frames, began.descend, began.part).every(s => s.lamp >= 0.8 - 1e-9), `${name}: no dark at all`);
  /* only the breakers may snap; everything else comes and goes */
  const quick = 3 * dt;
  if (!began.flood) for (let i = 1; i < frames.length; i++)
    assert(Math.abs(frames[i].flood - frames[i - 1].flood) < quick * 0.5, `${name}: the light blooms`);
  for (let i = 1; i < frames.length; i++)
    assert(Math.abs(frames[i].hush - frames[i - 1].hush) < quick, `${name}: the quiet comes on, it does not cut in`);
}

/* and wherever else a station, a visitor and a find happen to be */
let seed = 7;
const roll = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * seed / 2147483647; };
for (let i = 0; i < 150; i++) {
  const player = { x: roll(-300, 300), y: roll(-700, -20), z: roll(-300, 300) }, way = roll(0, 6.28), reach = roll(5, 20);
  dive({ kind: KINDS[i % 5], size: 0.2 * 225 ** roll(0, 1), floor: -960, dt: 0.05, player,
    station: { x: player.x + Math.cos(way) * reach, y: player.y + roll(-3, 5), z: player.z + Math.sin(way) * reach },
    at: { x: player.x + roll(-1, 1) ** 3 * 900, y: roll(-900, -10), z: player.z + roll(-1, 1) ** 3 * 900 } });
}

/* reduced motion: he swims a plain line and the floodlights never dip */
for (const kind of KINDS) {
  const { frames, began, total } = dive({ kind, size: 12, floor: -960, at: { x: 300, y: -500, z: -200 }, dt: 1 / 60, calm: true });
  assert(total < 42);
  const up = after(frames, began.reveal, began.part);
  for (let i = 1; i < up.length; i++) assert(up[i].flood >= up[i - 1].flood && up[i].flood - up[i - 1].flood < 0.03, `${kind}: calm lights only rise`);
}

/* a ridge across the way, in the ocean's own ten-unit steps, taller than the
   line between you: over it, without hopping */
const ridge = (x, z) => Math.max(bumpy(-960)(x, z), -330 - Math.abs(Math.floor(x / 10) * 10 - 350) * 2.5);
for (const kind of KINDS) for (const dt of [1 / 60, 0.05]) {
  dive({ kind, size: 3, ground: ridge, at: { x: 700, y: -850, z: 40 }, dt, rough: 200 });
}

/* the sea only animates what is near, so a far animal can turn out to be two
   lengths from where it was said to be. Nobody should feel that. */
for (const kind of KINDS) {
  const at = { x: 500, y: -600, z: 0 }, swims = animal(at, 45);
  dive({ kind, size: 45, floor: -960, at, dt: 1 / 60, live: t => (t < 6 ? at : swims(t)), rough: 60 });
}

/* a dive that begins with you resting under the surface, or a hand off the
   rock, eases into its limits; and one netted, motionless animal is still
   something to come alongside */
{
  const at = { x: 60, y: -40, z: 0 };
  const d = startDive({ kind: "family", from: { x: 5, y: -8, z: 5 }, player: { x: 0, y: -2, z: 0 }, target: at, size: 1, groundAt: () => -200, reducedMotion: false });
  let y = -2;
  for (let t = 0; t < 10; t += 0.05) {
    const s = stepDive(d, 0.05, { target: at, player: at });
    assert(Math.abs(s.follow.y - y) < 0.6 && (t < 1.4 || s.follow.y <= -3 + 1e-9)); y = s.follow.y;
  }
  dive({ kind: "elder", size: 1, floor: -225, at: { x: -80, y: -170, z: 20 }, dt: 0.05, live: () => ({ x: -80, y: -170, z: 20 }) });
}
assert.throws(() => startDive({ kind: "whale", from: {}, player: {}, target: {}, size: 1, groundAt: () => -9 }));

console.log("Guided dive: stages, cues, lights, bounds, smoothness, framing, silence before the breakers, calm mode, ridges and late animals passed");
