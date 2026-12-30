/* kit -- loose triangles, tagged by material.

   Everything hand-modelled in the ocean (Kelp, his pier, the diver, the
   research stations) is built out of these three shapes. `computeVertexNormals`
   on a non-indexed mesh gives hard facets, and the ink pass wants a silhouette
   rather than a smooth shape. The last argument of every shape is the `part`,
   which the shader that draws it turns into a colour. */
import { BufferGeometry, BufferAttribute } from "three";

const TAU = Math.PI * 2;

export function kit() {
  const v = [], p = [];
  const tri = (a, b, c, k) => {
    v.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    p.push(k, k, k);
  };
  const quad = (a, b, c, d, k) => { tri(a, b, c, k); tri(a, c, d, k); };
  const K = {
    box(x, y, z, w, h, d, k) {
      const X = w / 2, Y = h / 2, Z = d / 2;
      const c = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
                 [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]
        .map(q => [x + q[0] * X, y + q[1] * Y, z + q[2] * Z]);
      for (const f of [[4, 5, 6, 7], [1, 0, 3, 2], [5, 1, 2, 6],
                       [0, 4, 7, 3], [3, 7, 6, 2], [4, 0, 1, 5]])
        quad(c[f[0]], c[f[1]], c[f[2]], c[f[3]], k);
      return K;
    },
    /* a coarse UV sphere -- everything soft on him is one of these squashed */
    ball(x, y, z, rx, ry, rz, k, seg, ring) {
      const S = seg || 8, R = ring || 5;
      const at = (i, j) => {
        const ph = (j / R) * Math.PI, th = (i / S) * TAU, s = Math.sin(ph);
        return [x + rx * s * Math.cos(th), y + ry * Math.cos(ph), z + rz * s * Math.sin(th)];
      };
      for (let j = 0; j < R; j++) for (let i = 0; i < S; i++) {
        const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
        if (j === 0) tri(a, c, d, k);                 // the poles are fans
        else if (j === R - 1) tri(a, b, c, k);
        else quad(a, b, c, d, k);
      }
      return K;
    },
    /* a tapered prism between two points: limbs, posts, rope, tail */
    tube(a, b, r0, r1, k, seg) {
      const S = seg || 6;
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const L = Math.hypot(d[0], d[1], d[2]) || 1;
      const n = [d[0] / L, d[1] / L, d[2] / L];
      const t = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      const u = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]];
      const ul = Math.hypot(u[0], u[1], u[2]) || 1;
      u[0] /= ul; u[1] /= ul; u[2] /= ul;
      const w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
      const rim = (c, r, i) => {
        const th = (i / S) * TAU, cs = Math.cos(th), sn = Math.sin(th);
        return [c[0] + r * (u[0] * cs + w[0] * sn),
                c[1] + r * (u[1] * cs + w[1] * sn),
                c[2] + r * (u[2] * cs + w[2] * sn)];
      };
      for (let i = 0; i < S; i++) {
        const p0 = rim(a, r0, i), p1 = rim(a, r0, i + 1);
        const q0 = rim(b, r1, i), q1 = rim(b, r1, i + 1);
        quad(p0, p1, q1, q0, k);
        tri(a, p1, p0, k); tri(b, q0, q1, k);
      }
      return K;
    },
    geo() {
      const g = new BufferGeometry();
      g.setAttribute("position", new BufferAttribute(new Float32Array(v), 3));
      g.setAttribute("part", new BufferAttribute(new Float32Array(p), 1));
      g.computeVertexNormals();
      return g;
    },
  };
  return K;
}
