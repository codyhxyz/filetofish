/* dive-light -- the light a researcher carries, as every shader sees it.

   There is no light in this ocean that is an object: each shader does its own
   arithmetic. A guided dive needs one that is, because the whole point of it
   is that the same beam lands on the animal, the rock and the diver at once,
   so this is the one piece of GLSL they share.

   `uHush` is how far everything else has gone: 0 is the ordinary sea, 1 is a
   lamp switched off in the dark. `uLampPow` is the headlamp, a tight beam that
   dies in the murk. `uFloodPow` is the floodlights: wide, and strong enough
   to cross the length of a whale. With no direction at all (uLampDir zero) they
   shine every way at once, which is how a swarm is lit: from the middle. */
import { Vector3 } from "three";

export const DIVE_LIGHT = `
uniform float uHush, uLampPow, uFloodPow;
uniform vec3 uLampPos, uLampDir;
float ambient(){ return 1.0 - 0.97 * uHush; }
vec3 diveLight(vec3 p){
  vec3 d = p - uLampPos;
  float r = length(d), c = dot(d / max(r, 0.001), uLampDir);
  float lamp = uLampPow * smoothstep(0.88, 0.97, c) / (1.0 + r * r * 0.0016);
  float open = 1.0 - dot(uLampDir, uLampDir);
  float flood = uFloodPow * max(open, smoothstep(0.30, 0.78, c)) / (1.0 + r * r * 0.00005);
  return vec3(1.00, 0.93, 0.78) * (lamp * 0.8 + flood * 1.15);
}`;

/* one set of values, handed to every material that includes the chunk */
export const diveLightUniforms = () => ({
  uHush: { value: 0 }, uLampPow: { value: 0 }, uFloodPow: { value: 0 },
  uLampPos: { value: new Vector3() }, uLampDir: { value: new Vector3(0, 0, -1) },
});
