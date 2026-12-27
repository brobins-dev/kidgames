// The small 3D engine behind Waterslide Whoosh: shapes, light, water, sky and spray.
export type V3 = [number, number, number];
export type M4 = Float32Array;

// ------------------------------------------------ sums
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const ease = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const lerp3 = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** A place and a way to face: x is right, y is up, z is backwards. */
export function frame(x: V3, y: V3, z: V3, at: V3): M4 {
  return new Float32Array([...x, 0, ...y, 0, ...z, 0, ...at, 1]);
}
export function times(a: M4, b: M4): M4 {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return out;
}
/** Move, turn (about x, then y, then z) and resize. */
export function move(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx): M4 {
  const [a, b, c, d, e, f] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
  return new Float32Array([
    c * e * sx, c * f * sx, -d * sx, 0,
    (b * d * e - a * f) * sy, (b * d * f + a * e) * sy, b * c * sy, 0,
    (a * d * e + b * f) * sz, (a * d * f - b * e) * sz, a * c * sz, 0,
    x, y, z, 1,
  ]);
}
export const apply = (m: M4, p: V3): V3 => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];

// ------------------------------------------------ shapes
const paints = new Map<string, V3>();
export function rgb(hex: string): V3 {
  let c = paints.get(hex);
  if (!c) paints.set(hex, (c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as V3));
  return c;
}
export const blend = (a: string, b: string, t: number) => lerp3(rgb(a), rgb(b), clamp(t));
export type Paint = string | ((a: number, b: number) => string | V3);

/** How shiny something is, from 0 to 0.49. From 0.5 to 1 it glows instead. */
type Finish = number;
const PER = 12; // numbers for each corner: place 3, facing 3, uv 2, colour 3, finish 1

export class Mesh {
  data: number[] = [];
  index: number[] = [];
  private now: M4 | undefined;
  /** Everything added after this is moved, turned and resized like so. */
  at(...where: Parameters<typeof move>) {
    this.now = where.length ? move(...where) : undefined;
    return this;
  }
  /** A sheet bent into any shape: `shape` says where each point of a 0 to 1 square goes. */
  sheet(shape: (a: number, b: number) => V3, na: number, nb: number, paint: Paint, finish: Finish = 0.2, uv?: (a: number, b: number) => [number, number]) {
    const { now } = this;
    const put = now ? (a: number, b: number) => apply(now, shape(a, b)) : shape;
    const first = this.data.length / PER;
    const facing = (a: number, b: number) => cross(sub(put(a + 1e-3, b), put(a - 1e-3, b)), sub(put(a, b + 1e-3), put(a, b - 1e-3)));
    for (let j = 0; j <= nb; j++)
      for (let i = 0; i <= na; i++) {
        const a = i / na;
        const b = j / nb;
        let n = facing(a, b);
        if (Math.hypot(...n) < 1e-9) n = facing(a, b < 0.5 ? b + 0.02 : b - 0.02);
        const c = typeof paint === 'string' ? paint : paint(a, b);
        this.data.push(...put(a, b), ...unit(n), ...(uv ? uv(a, b) : ([a, b] as const)), ...(typeof c === 'string' ? rgb(c) : c), finish);
      }
    for (let j = 0; j < nb; j++)
      for (let i = 0; i < na; i++) {
        const k = first + j * (na + 1) + i;
        this.index.push(k, k + 1, k + na + 1, k + 1, k + na + 2, k + na + 1);
      }
    return this;
  }
  ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, paint: Paint, finish?: Finish, detail = 14) {
    return this.sheet((a, b) => {
      const s = Math.sin(b * Math.PI);
      return [x + rx * s * Math.sin(a * 2 * Math.PI), y + ry * Math.cos(b * Math.PI), z + rz * s * Math.cos(a * 2 * Math.PI)];
    }, detail, Math.max(4, Math.round(detail * 0.6)), paint, finish);
  }
  /** A box with soft corners. The smaller `soft` is, the sharper they are. */
  brick(x: number, y: number, z: number, w: number, h: number, d: number, paint: Paint, finish?: Finish, soft = 0.22) {
    const p = (v: number) => Math.sign(v) * Math.abs(v) ** soft;
    return this.sheet((a, b) => {
      const s = p(Math.sin(clamp(b) * Math.PI));
      const t = (a + 0.125) * 2 * Math.PI;
      return [x + (w / 2) * s * p(Math.sin(t)), y + (h / 2) * p(Math.cos(clamp(b) * Math.PI)), z + (d / 2) * s * p(Math.cos(t))];
    }, 24, 12, paint, finish);
  }
  /** A ring lying flat. */
  ring(x: number, y: number, z: number, big: number, small: number, paint: Paint, finish?: Finish, around = 28, across = 10) {
    return this.sheet((a, b) => {
      const r = big + small * Math.cos(b * 2 * Math.PI);
      return [x + r * Math.sin(a * 2 * Math.PI), y + small * Math.sin(b * 2 * Math.PI), z + r * Math.cos(a * 2 * Math.PI)];
    }, around, across, paint, finish);
  }
  /** Spun on a potter's wheel: pairs of how wide and how high. */
  spin(x: number, y: number, z: number, side: [number, number][], paint: Paint, finish?: Finish, around = 14) {
    const at = (b: number) => {
      const f = clamp(b) * (side.length - 1);
      const i = Math.min(side.length - 2, Math.floor(f));
      return [mix(side[i][0], side[i + 1][0], f - i), mix(side[i][1], side[i + 1][1], f - i)];
    };
    return this.sheet((a, b) => {
      const [r, h] = at(b);
      return [x + r * Math.sin(a * 2 * Math.PI), y + h, z + r * Math.cos(a * 2 * Math.PI)];
    }, around, side.length - 1, paint, finish);
  }
  /** A bendy rod through some points, with rounded ends. */
  rod(points: V3[], radius: number | ((t: number) => number), paint: Paint, finish?: Finish, sides = 8, steps = Math.max(2, (points.length - 1) * 4)) {
    const last = points.length - 1;
    const line = (t: number): V3 => {
      const f = clamp(t) * last;
      const i = Math.min(last - 1, Math.floor(f));
      const k = f - i;
      const [p0, p1, p2, p3] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(last, i + 2)]];
      return [0, 1, 2].map((d) => 0.5 * (2 * p1[d] + (p2[d] - p0[d]) * k + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * k * k + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * k ** 3)) as V3;
    };
    const wide = typeof radius === 'number' ? () => radius : radius;
    const n = steps + 8; // four rows round off each end
    return this.sheet((a, b) => {
      const j = clamp(b) * n;
      const t = clamp((j - 4) / steps);
      const tip = (Math.min(4, j, n - j) / 4) * (Math.PI / 2);
      const along = unit(sub(line(Math.min(1, t + 0.01)), line(Math.max(0, t - 0.01))));
      const side = unit(cross(along, Math.abs(along[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]));
      const up = cross(side, along);
      const r = wide(t) * Math.sin(tip);
      const p = add(line(t), along, (j < 4 ? -1 : 1) * wide(t) * Math.cos(tip) * 0.8);
      return add(add(p, side, r * Math.sin(a * 2 * Math.PI)), up, r * Math.cos(a * 2 * Math.PI));
    }, sides, n, paint, finish);
  }
  /** A flat picture from the sheet of pictures, facing backwards towards the player. */
  card(x: number, y: number, z: number, w: number, h: number, cell: number) {
    const [u, v] = [(cell % 4) / 4, Math.floor(cell / 4) / 4];
    return this.sheet((a, b) => [x + (a - 0.5) * w, y + (0.5 - b) * h, z], 1, 1, '#ffffff', 0, (a, b) => [u + (0.004 + a * 0.992) / 4, v + (0.004 + b * 0.992) / 4]);
  }
}

// ------------------------------------------------ light and water, which run on the graphics chip
const CORNER = `
attribute vec3 place; attribute vec3 facing; attribute vec2 uv; attribute vec4 paint;
uniform mat4 view; uniform mat4 model;
varying vec3 N; varying vec3 W; varying vec2 U; varying vec4 C;
void main() {
  vec4 w = model * vec4(place, 1.);
  W = w.xyz; U = uv; C = paint;
  N = mat3(model[0].xyz, model[1].xyz, model[2].xyz) * facing;
  gl_Position = view * w;
}`;
const LIGHT = `
precision highp float;
uniform vec3 eye, sun, sunlight, above, below, haze; uniform float thick, time, tunnel; uniform vec3 glow;
uniform sampler2D specks;
varying vec3 N; varying vec3 W; varying vec2 U; varying vec4 C;
vec3 lit(vec3 paint, vec3 n, vec3 v, float shine) {
  float d = dot(n, sun);
  float l = clamp(d * .72 + .28, 0., 1.);
  vec3 light = mix(below, above, n.y * .5 + .5) + sunlight * l * l * 1.15;
  light = mix(light, glow * (.42 + .3 * n.y) + .16, tunnel);
  vec3 c = paint * paint * light;
  float gleam = pow(max(dot(reflect(-sun, n), v), 0.), 38.) * shine * 2. * (1. - tunnel);
  float rim = pow(1. - max(dot(n, v), 0.), 3.);
  return c + sunlight * gleam * .8 + mix(above, glow, tunnel) * rim * (.12 + shine * .5);
}
vec4 far(vec3 c, float a) {
  float d = distance(eye, W) * thick;
  return vec4(sqrt(mix(c, haze, 1. - exp(-d * d))), a);
}
vec3 toEye() { return normalize(eye - W); }
vec3 face(vec3 v) { vec3 n = normalize(N); return dot(n, v) < 0. ? -n : n; }
`;
const SOLID = LIGHT + `
uniform vec4 tint; uniform float ghost;
void main() {
  vec3 v = toEye(), n = face(v);
  float shine = C.a < .5 ? C.a * 2. : 0., own = C.a < .5 ? 0. : C.a * 2. - 1.;
  vec3 c = mix(lit(C.rgb, n, v, shine), C.rgb * C.rgb * 1.25, own);
  c = mix(c, tint.rgb, tint.a);
  float a = 1.;
  if (ghost > 0.) { float r = 1. - max(dot(n, v), 0.); a = ghost * (.14 + .86 * r * r); c = mix(c, vec3(1.), r * r * .6 + pow(max(dot(reflect(-sun, n), v), 0.), 20.)); }
  gl_FragColor = far(c, a);
}`;
// The slide. U.x is across, with a lane every 1; U.y is metres along
const SLIDE = LIGHT + `
uniform vec3 water; uniform vec4 me;
void main() {
  vec3 v = toEye(), n = face(v);
  float x = U.x, s = U.y, ax = abs(x);
  float slow = texture2D(specks, vec2(x * .11, s * .022 - time * .12)).r;
  float quick = texture2D(specks, vec2(x * .33 + slow * .06, s * .05 - time * .34)).g;
  float fine = texture2D(specks, vec2(x * .9, s * .16 - time * .9)).b;
  float edge = 1.36 + (slow - .5) * .28 + sin(s * .7 - time * 4.) * .03;
  float wet = 1. - smoothstep(edge - .03, edge + .03, ax);
  float dash = smoothstep(.04, .02, abs(ax - .5)) * step(.45, fract(s * .25));
  vec3 paint = mix(C.rgb, vec3(1.), dash * .5);
  paint *= 1. - .22 * smoothstep(.06, .0, abs(fract(s / 6.) - .5) * 6.);
  vec3 film = mix(paint, water * (.82 + .3 * slow), .72 + .16 * quick);
  film = mix(film, vec3(1.), smoothstep(.6, .82, quick * .6 + fine * .42) * .55);
  float lip = smoothstep(.1, .0, abs(ax - edge + .04));
  film = mix(film, vec3(1.), lip * (.45 + .4 * fine));
  vec2 d = vec2((x - me.x) * me.w, s - me.y);
  float r = length(d);
  float foam = exp(-pow((r - .95) * 5., 2.)) + step(d.y, 0.) * exp(d.y * .42) * smoothstep(.34, .0, abs(abs(d.x) - .72 + d.y * .07)) * .9;
  film = mix(film, vec3(1.), clamp(foam * (.45 + fine * .9), 0., 1.) * me.z);
  paint = mix(paint, film, wet);
  n = normalize(n + (vec3(quick, slow, fine) - .5) * .5 * wet);
  gl_FragColor = far(lit(paint, n, v, .16 + .3 * wet), 1.);
}`;
// The roof of a tunnel: rings of light rushing past
const ROOF = LIGHT + `
void main() {
  vec3 v = toEye(), n = face(v);
  float s = U.y;
  float ring = smoothstep(.16, .06, abs(fract(s / 4.5) - .5));
  float spark = smoothstep(.74, .8, texture2D(specks, vec2(U.x * .35, s * .06)).r);
  vec3 c = lit(C.rgb * mix(1., .62, tunnel), n, v, .3);
  c = mix(c, glow * 1.5, (ring * .95 + spark * .5) * mix(.25, 1., tunnel));
  gl_FragColor = far(c, 1.);
}`;
// A clear tube: tinted, brighter at the edges, with solid bands and water running round it
const TUBE = LIGHT + `
void main() {
  vec3 v = toEye(), n = face(v);
  float s = U.y, r = 1. - abs(dot(n, v));
  float band = smoothstep(.09, .07, abs(fract(s / 9.) - .5));
  float seam = smoothstep(.03, .02, abs(fract(s / 3.) - .5)) * .35;
  float wet = smoothstep(.62, .8, texture2D(specks, vec2(U.x * .3, s * .05 - time * .3)).g);
  vec3 c = lit(mix(C.rgb, vec3(1.), band * .1), n, v, .45);
  c = mix(c, vec3(1.), wet * .5 * (1. - band) + r * r * .25);
  gl_FragColor = far(c, clamp(.17 + r * r * .3 + seam + wet * .22 + band * .72, 0., .95));
}`;
// Land and sea. U.x is how much of it is water
const LAND = LIGHT + `
uniform vec3 water;
void main() {
  vec3 v = toEye(), n = normalize(N); if (n.y < 0.) n = -n;
  float big = texture2D(specks, W.xz * .006).r, small = texture2D(specks, W.xz * .05).g;
  float a = texture2D(specks, W.xz * .021 + vec2(time * .006, time * .009)).b, b = texture2D(specks, W.xz * .034 - vec2(time * .008, time * .004)).g;
  float wet = smoothstep(.45, .55, U.x + (big - .5) * .12);
  vec3 land = C.rgb * (.86 + .28 * small);
  vec3 sea = mix(C.rgb, water, .35 + .3 * a);
  float net = smoothstep(.06, .0, abs(a - b)) * .3;
  sea = mix(sea, vec3(1.), net);
  float shore = smoothstep(.07, .0, abs(U.x + (big - .5) * .12 - .56 - .03 * sin(time * 1.4 + W.x * .15)));
  vec3 c = mix(land, mix(sea, vec3(1.), shore * .8), wet);
  n = normalize(n + vec3(a - .5, 0., b - .5) * .5 * wet);
  gl_FragColor = far(lit(c, n, v, .05 + .4 * wet), 1.);
}`;
const PICTURE = LIGHT + `
uniform sampler2D pictures; uniform float strength;
void main() {
  vec4 t = texture2D(pictures, U);
  float d = distance(eye, W) * thick;
  gl_FragColor = vec4(mix(t.rgb, sqrt(haze), (1. - exp(-d * d)) * .8), t.a * strength);
}`;
// Water pouring over a tunnel's mouth
const FALLS = LIGHT + `
uniform vec3 water;
void main() {
  vec2 q = U - .5;
  float r = length(q) * 2.;
  float a = texture2D(specks, vec2(U.x * .7, U.y * .12 - time * .5)).r, b = texture2D(specks, vec2(U.x * 1.6, U.y * .2 - time * .8)).g;
  vec3 c = mix(water * .55, vec3(1.), smoothstep(.45, .8, a * .55 + b * .5) * .85);
  c = mix(c, vec3(1.), smoothstep(.55, 1., U.y + b * .2) * .7);
  gl_FragColor = far(c * c, smoothstep(1., .97, r));
}`;
const SKY = `
attribute vec2 place; uniform vec3 ahead, across, upward; varying vec3 D;
void main() { D = ahead + across * place.x + upward * place.y; gl_Position = vec4(place, .9999, 1.); }`;
const HEAVEN = `
precision highp float;
varying vec3 D; uniform vec3 high, low, sun, disc; uniform vec4 extras; uniform float time; uniform sampler2D specks;
void main() {
  vec3 d = normalize(D);
  float y = d.y + .06;
  vec3 c = mix(low, high, pow(clamp(y * 1.25, 0., 1.), .62));
  if (extras.y > 0.) c = mix(c, high, extras.y * smoothstep(0., -.5, y));
  float s = max(dot(d, sun), 0.);
  c += disc * (pow(s, 900.) * 3. + pow(s, 24.) * .28 + pow(s, 5.) * .1);
  if (extras.x > 0. && y > .02) {
    vec2 p = d.xz / (y + .16) * .055 + time * .0009;
    float n = texture2D(specks, p).r * .55 + texture2D(specks, p * 2.3 + .3).g * .3 + texture2D(specks, p * 5.1).b * .15;
    c = mix(c, vec3(1.), smoothstep(.5, .72, n) * extras.x * smoothstep(.02, .2, y));
  }
  if (extras.y > 0.) {
    vec2 p = d.xy / (1. + abs(d.z)) * 2.6; // no seams anywhere
    float star = smoothstep(.86, .93, texture2D(specks, p * 2.3).r) * texture2D(specks, p * .7 + time * .002).g * 2.;
    float cloud = texture2D(specks, p * .11).g * texture2D(specks, p * .27 + .4).b;
    c += extras.y * (star * vec3(1., .96, .85) + cloud * cloud * vec3(1.2, .35, 1.5));
  }
  if (extras.z > 0.) {
    float a = d.x / (1. + abs(d.z)) * 1.8;
    float wave = sin(a * 3. + time * .16) * .1 + texture2D(specks, vec2(a * .16, time * .006)).r * .3;
    float band = smoothstep(0., .05, y - .1 - wave * .5) * exp(-(y - .1 - wave * .5) * 5.);
    c += extras.z * band * (.5 + texture2D(specks, vec2(a * 2.2, .3)).g) * mix(vec3(.15, .95, .6), vec3(.5, .3, 1.), clamp(y * 1.7, 0., 1.));
  }
  gl_FragColor = vec4(sqrt(c), 1.);
}`;
const DROP = `
attribute vec4 place; attribute vec4 paint; uniform mat4 view; uniform float tall; varying vec4 C;
void main() { C = paint; gl_Position = view * vec4(place.xyz, 1.); gl_PointSize = min(place.w * tall / gl_Position.w, 90.); }`;
const SPRAY = `
precision mediump float; varying vec4 C;
void main() { vec2 q = gl_PointCoord - .5; float r = length(q) * 2.; if (r > 1.) discard;
  gl_FragColor = vec4(mix(C.rgb, vec3(1.), smoothstep(.55, .0, length(q + vec2(.12, .14)) * 2.6) * .8), C.a * smoothstep(1., .72, r)); }`;

type GL = WebGLRenderingContext;
interface Program { it: WebGLProgram; spot: Record<string, WebGLUniformLocation> }
export type Look = { [name: string]: number | number[] | Float32Array };
export interface Part { from: number; count: number }
/** A pile of shapes, kept on the graphics chip. */
export interface Pile { corners: WebGLBuffer; index: WebGLBuffer }
type Kind = 'solid' | 'slide' | 'roof' | 'tube' | 'land' | 'picture' | 'falls';

/** Everything that has to be made again if the device takes the graphics chip away for a while. */
export class Painter {
  gl: GL;
  private kinds = {} as Record<Kind | 'sky' | 'spray', Program>;
  private square!: WebGLBuffer;
  private drops!: WebGLBuffer;
  private current?: Program;
  private scene: Look = {};
  private readonly still = move();
  constructor(private canvas: HTMLCanvasElement, private pictures: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('No 3D here');
    this.gl = gl;
    this.prepare();
  }
  prepare() {
    const { gl } = this;
    gl.getExtension('OES_element_index_uint');
    const make = (corner: string, dot: string): Program => {
      const it = gl.createProgram()!;
      for (const [type, text] of [[gl.VERTEX_SHADER, corner], [gl.FRAGMENT_SHADER, dot]] as const) {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, text);
        gl.compileShader(s);
        gl.attachShader(it, s);
      }
      ['place', 'facing', 'uv', 'paint'].forEach((name, i) => gl.bindAttribLocation(it, i, name));
      gl.linkProgram(it);
      if (!gl.getProgramParameter(it, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(it) + gl.getAttachedShaders(it)!.map((s) => gl.getShaderInfoLog(s)).join());
      const spot: Program['spot'] = {};
      for (let i = 0; i < (gl.getProgramParameter(it, gl.ACTIVE_UNIFORMS) ?? 0); i++) {
        const { name } = gl.getActiveUniform(it, i)!;
        spot[name] = gl.getUniformLocation(it, name)!;
      }
      return { it, spot };
    };
    this.kinds = { solid: make(CORNER, SOLID), slide: make(CORNER, SLIDE), roof: make(CORNER, ROOF), tube: make(CORNER, TUBE), land: make(CORNER, LAND), picture: make(CORNER, PICTURE), falls: make(CORNER, FALLS), sky: make(SKY, HEAVEN), spray: make(DROP, SPRAY) };
    this.square = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.square);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.drops = gl.createBuffer()!;
    // Soft random specks, for water, clouds and stars. Blurred a little so they run together
    const n = 128;
    const raw = Array.from({ length: n * n * 4 }, () => Math.random());
    const specks = new Uint8Array(n * n * 4);
    for (let c = 0; c < 4; c++) {
      let lo = 1;
      let hi = 0;
      const out = new Float32Array(n * n);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        let sum = 0;
        // Three sizes of speck laid on top of each other
        for (const [step, much] of [[16, 0.5], [8, 0.3], [4, 0.2]]) {
          const [gx, gy] = [Math.floor(x / step), Math.floor(y / step)];
          const [tx, ty] = [ease(0, 1, (x % step) / step), ease(0, 1, (y % step) / step)];
          const at = (i: number, j: number) => raw[((((gy + j) * step) % n) * n + (((gx + i) * step) % n)) * 4 + c];
          sum += much * mix(mix(at(0, 0), at(1, 0), tx), mix(at(0, 1), at(1, 1), tx), ty);
        }
        out[y * n + x] = sum;
        lo = Math.min(lo, sum);
        hi = Math.max(hi, sum);
      }
      out.forEach((v, i) => (specks[i * 4 + c] = ((v - lo) / (hi - lo)) * 255));
    }
    const picture = (slot: number, wrap: number, fill: () => void) => {
      gl.activeTexture(gl.TEXTURE0 + slot);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      fill();
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    };
    picture(0, gl.REPEAT, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, specks));
    picture(1, gl.CLAMP_TO_EDGE, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.pictures));
    gl.enable(gl.DEPTH_TEST);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE);
  }
  /** Sends shapes to the graphics chip. */
  pile(mesh: Mesh): Pile {
    const { gl } = this;
    const count = mesh.data.length / PER;
    const bytes = new ArrayBuffer(count * 36);
    const f = new Float32Array(bytes);
    const b = new Uint8Array(bytes);
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < 8; k++) f[i * 9 + k] = mesh.data[i * PER + k];
      for (let k = 0; k < 4; k++) b[i * 36 + 32 + k] = clamp(mesh.data[i * PER + 8 + k]) * 255;
    }
    const to = { corners: gl.createBuffer()!, index: gl.createBuffer()! };
    gl.bindBuffer(gl.ARRAY_BUFFER, to.corners);
    gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, to.index);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(mesh.index), gl.STATIC_DRAW);
    return to;
  }
  /** Shapes that change every frame, already packed. */
  refresh(pile: Pile, bytes: ArrayBuffer) {
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, pile.corners);
    this.gl.bufferData(this.gl.ARRAY_BUFFER, bytes, this.gl.DYNAMIC_DRAW);
  }
  drop(pile?: Pile) {
    if (!pile) return;
    this.gl.deleteBuffer(pile.corners);
    this.gl.deleteBuffer(pile.index);
  }
  private set(look: Look) {
    const { gl } = this;
    for (const [name, v] of Object.entries(look)) {
      const spot = this.current!.spot[name];
      if (!spot) continue;
      if (typeof v === 'number') name === 'specks' || name === 'pictures' ? gl.uniform1i(spot, v) : gl.uniform1f(spot, v);
      else if (v.length === 16) gl.uniformMatrix4fv(spot, false, v);
      else if (v.length === 4) gl.uniform4fv(spot, v);
      else gl.uniform3fv(spot, v);
    }
  }
  private use(p: Program, look: Look) {
    if (this.current !== p) {
      this.gl.useProgram(p.it);
      this.current = p;
    }
    this.set(look);
  }
  /** Starts a new picture. `look` is what the whole scene shares: light, haze, where we're looking from. */
  begin(look: Look, sky: Look) {
    const { gl, canvas } = this;
    this.scene = { ...look, specks: 0, pictures: 1 };
    gl.viewport(0, 0, canvas.width, canvas.height);
    this.clear();
    this.current = undefined;
    gl.disable(gl.BLEND);
    gl.depthMask(false);
    this.use(this.kinds.sky, { ...sky, specks: 0, time: look.time });
    gl.bindBuffer(gl.ARRAY_BUFFER, this.square);
    for (let i = 1; i < 4; i++) gl.disableVertexAttribArray(i);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);
  }
  private clear() {
    const { gl } = this;
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }
  /** Get ready to draw things from one pile, all with the same kind of surface. */
  start(kind: Kind, pile: Pile, look: Look = {}) {
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, pile.corners);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, pile.index);
    for (const [i, size, type, at] of [[0, 3, gl.FLOAT, 0], [1, 3, gl.FLOAT, 12], [2, 2, gl.FLOAT, 24], [3, 4, gl.UNSIGNED_BYTE, 32]]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, type, type === gl.UNSIGNED_BYTE, 36, at);
    }
    this.use(this.kinds[kind], { ...this.scene, model: this.still, tint: [0, 0, 0, 0], ghost: 0, strength: 1, ...look });
  }
  draw(part: Part, model?: M4, look?: Look) {
    const { gl } = this;
    if (model) gl.uniformMatrix4fv(this.current!.spot.model, false, model);
    if (look) this.set(look);
    gl.drawElements(gl.TRIANGLES, part.count, gl.UNSIGNED_INT, part.from * 4);
  }
  /** See-through things go last, and don't hide each other. */
  glass(on: boolean) {
    const { gl } = this;
    gl[on ? 'enable' : 'disable'](gl.BLEND);
    gl.depthMask(!on);
  }
  /** Round drops: place, size, colour and how solid, eight numbers each. */
  spray(list: number[], view: M4, tall: number) {
    if (!list.length) return;
    const { gl } = this;
    this.use(this.kinds.spray, { view, tall });
    gl.bindBuffer(gl.ARRAY_BUFFER, this.drops);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.DYNAMIC_DRAW);
    for (const i of [1, 2]) gl.disableVertexAttribArray(i);
    for (const i of [0, 3]) gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 32, 16);
    gl.drawArrays(gl.POINTS, 0, list.length / 8);
  }
}

/** The camera: how to turn places in the world into places on the screen. */
export function camera(eye: V3, target: V3, up: V3, angle: number, shape: number) {
  const back = unit(sub(eye, target));
  const right = unit(cross(up, back));
  const over = cross(back, right);
  const t = Math.tan(angle / 2);
  const [near, farAway] = [0.15, 900];
  const lens = new Float32Array([1 / (t * shape), 0, 0, 0, 0, 1 / t, 0, 0, 0, 0, (farAway + near) / (near - farAway), -1, 0, 0, (2 * farAway * near) / (near - farAway), 0]);
  const turn = new Float32Array([right[0], over[0], back[0], 0, right[1], over[1], back[1], 0, right[2], over[2], back[2], 0, -dot(right, eye), -dot(over, eye), -dot(back, eye), 1]);
  return { view: times(lens, turn), sky: { ahead: [-back[0], -back[1], -back[2]], across: right.map((v) => v * t * shape), upward: over.map((v) => v * t) } };
}
