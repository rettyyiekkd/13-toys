import * as T from 'three';
import { ENTRANCE, FOYER, ITEMS, randomSource } from './data';
import { makeCat, makeFigure, makeOrnament, Models } from './models';
import { concrete, courtyardGround, facade, facadeAtlas, foyerTiles, glowTexture, GROUND_DEPTH, GROUND_WIDTH, GROUND_Z, nightSky, sign, type Pool, type Stamp } from './textures';

const PI = Math.PI;

export type Collider = { x: number; z: number; w: number; d: number; sin: number; cos: number };
type Route = { points: [number, number][]; speed: number; phase: number };
const routes: Route[] = [
  { points: [[-7.8, 12], [-5, 7], [3, 5], [10, 0.5], [12, -9], [4, -15], [-7.8, -9]], speed: 1.16, phase: 3.2 },
  { points: [[31, 0], [30, 14], [34, 27], [30, 35], [24, 28], [25, 15], [26, 9]], speed: 1.38, phase: 16 },
  { points: [[-29, -18], [-22, -25], [-18, -36], [-28, -41], [-34, -31]], speed: 1.07, phase: 10 },
  { points: [[-25, 26], [-15, 28], [-9, 20], [-11, 9], [-17, 12], [-27, 13]], speed: 0.95, phase: 2 },
  { points: [[4, -31], [5, -42], [18, -42], [28, -37], [16, -33]], speed: 1.24, phase: 9 },
];

function sky(scene: T.Scene) {
  const mat = new T.MeshBasicMaterial({ map: nightSky(), side: T.BackSide, depthWrite: false, fog: false });
  const mesh = new T.Mesh(new T.SphereGeometry(157, 24, 14), mat);
  mesh.renderOrder = 50;
  scene.add(mesh);
}

function snowField() {
  const rand = randomSource(82146);
  const count = 970;
  const p = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    p.set([rand() * 66, rand() * 16, rand() * 66], i * 3);
    seed[i] = rand();
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(p, 3));
  geometry.setAttribute('seed', new T.BufferAttribute(seed, 1));
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time: { value: 0 }, sizeScale: { value: 1 } },
    vertexShader: `
      uniform float time;
      uniform float sizeScale;
      attribute float seed;
      varying float shade;
      varying float style;
      void main(){
        vec3 pos=position;
        pos.x=mod(pos.x-cameraPosition.x+time*(1.15+seed*1.5)+sin(time*.82+seed*22.)*.9,66.)-33.+cameraPosition.x;
        pos.z=mod(pos.z-cameraPosition.z+time*(.19+seed*.27),66.)-33.+cameraPosition.z;
        pos.y=mod(pos.y-time*(1.+seed*2.0),16.);
        vec4 view=modelViewMatrix*vec4(pos,1.);
        float depth=max(.1,-view.z);
        shade=(.19+seed*.59)*smoothstep(.45,2.8,depth)*(1.-smoothstep(15.,47.,depth));
        style=seed;
        gl_PointSize=clamp((.65+(2.+seed*6.)/depth)*sizeScale,1.,5.5);
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader: `
      varying float shade;
      varying float style;
      void main(){
        vec2 d=gl_PointCoord-.5;
        if(abs(d.x+d.y*.22)+abs(d.y)*.55>.58 && style>.42) discard;
        gl_FragColor=vec4(.55+style*.16,.64+style*.14,.82,shade);
        #include <colorspace_fragment>
      }`,
  });
  const snow = new T.Points(geometry, material);
  snow.frustumCulled = false;
  snow.renderOrder = 20;
  return snow;
}

export function createWorld(lowSpec = false) {
  const scene = new T.Scene();
  scene.background = new T.Color(0x161d31);
  scene.fog = new T.FogExp2(0x29334d, 0.01665);
  const moon = new T.DirectionalLight(0xc0cfff, 1.09);
  moon.position.set(-24, 37, 12);
  scene.add(new T.HemisphereLight(0xa9b9ed, 0x4c455e, 1.25), moon);
  sky(scene);

  const solid = new T.Group();
  scene.add(solid);
  const models = new Models();
  const rand = randomSource(156158);
  const stamps: Stamp[] = [];
  const pools: Pool[] = [];
  const colliders: Collider[] = [];
  const glow = glowTexture();
  const rock = models.lit(0x586379);
  const foundation = models.lit(0x3b4455);
  const steel = models.lit(0x303748);
  const darkSteel = models.lit(0x242a38);
  const snowMat = models.lit(0x9daecf, 0x72849d, 0.19);
  const dirtySnow = models.lit(0x677894, 0x4e607a, 0.13);
  const roadSnow = models.lit(0x586b87, 0x3c4c65, 0.09);
  const flakingPaint = models.lit(0x754752);
  const bluePaint = models.lit(0x3e6877);
  const timber = models.lit(0x514043);
  const black = models.lit(0x202631);
  const warm = models.plain(0xffca88);
  const birch = models.lit(0x858999);
  const darkBark = models.lit(0x343440);

  const block = (x: number, z: number, w: number, d: number, angle = 0) => {
    colliders.push({ x, z, w: w / 2, d: d / 2, sin: Math.sin(angle), cos: Math.cos(angle) });
  };
  const shade = (x: number, z: number, w: number, d: number, angle = 0) => { stamps.push({ x, z, w, d, angle }); };
  const haze = (x: number, y: number, z: number, w: number, h: number, color: number, opacity: number) => {
    const light = new T.Sprite(new T.SpriteMaterial({ map: glow, color, opacity, blending: T.AdditiveBlending, depthWrite: false }));
    light.scale.set(w, h, 1);
    light.position.set(x, y, z);
    solid.add(light);
    return light;
  };

  function house(cx: number, cz: number, width: number, depth: number, floors: number, yaw: number, seed: number, distant = false) {
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const height = floors * 2.75 + 1.34;
    const front = facade(width, floors, seed, distant);
    const side = facade(depth, floors, seed - 45, true);
    const { geometry, map } = facadeAtlas(models.boxGeo, front.texture, side.texture);
    const frontMat = new T.MeshBasicMaterial({ map, color: distant ? 0xb3b9cd : 0xdce0ef });
    const shell = models.mesh(geometry, frontMat, cx, height / 2, cz, width, height, depth);
    shell.rotation.y = yaw;
    solid.add(shell);
    const part = (mat: T.Material, lx: number, y: number, lz: number, w: number, h: number, d: number) =>
      models.box(mat, cx + lx * cos + lz * sin, y, cz - lx * sin + lz * cos, w, h, d, yaw);
    part(foundation, 0, 0.45, 0, width + 0.14, 0.9, depth + 0.16);
    part(rock, 0, height - 0.08, 0, width + 0.29, 0.26, depth + 0.23);
    part(dirtySnow, 0, height + 0.057, 0, width + 0.2, 0.075, depth + 0.2);
    if (distant) return;
    block(cx, cz, width, depth, yaw);
    for (const col of front.balcony) {
      const x = ((col + 0.5) / front.columns - 0.5) * width;
      const frontZ = depth / 2 + 0.43;
      for (let row = 1; row < floors; row++) {
        const y = 0.72 + row * 2.75;
        part(rock, x, y, frontZ, 2.74, 0.2, 1.02);
        part(foundation, x, y + 0.46, frontZ + 0.44, 2.61, 0.72, 0.14);
        if (!lowSpec) {
          part(steel, x + 1.27, y + 0.34, frontZ, 0.10, 0.62, 0.85);
          part(steel, x - 1.27, y + 0.34, frontZ, 0.10, 0.62, 0.85);
        }
        part(dirtySnow, x, y + 0.862, frontZ + 0.44, 2.61, 0.075, 0.17);
        if ((row + col) % 3 === 0) part(steel, x, y + 1.67, frontZ + 0.38, 2.6, 0.07, 0.12);
      }
    }
    for (let x = -width / 2 + 0.65; x < width / 2; x += 13.8) {
      part(steel, x, height / 2, depth / 2 + 0.08, 0.10, height - 0.08, 0.08);
      part(dirtySnow, x + (rand() - 0.5) * 2, height + 0.41, 0.7, 1.2, 0.9, 1.7);
    }
  }

  house(0, -52, 82, 13, 8, 0, 651);
  house(-42.7, -18, 49, 15.8, 9, PI / 2, 243);
  house(-41.2, 30.5, 36, 16.3, 7, PI / 2, 560);
  house(42, -24, 36, 14, 7, -PI / 2, 922);
  house(46, 18, 40, 15.5, 9, -PI / 2, 712);
  house(-13, 58, 44, 12, 7, PI, 681);
  house(56, -53, 22, 16, 10, 0, 553, true);
  house(-51, -58, 23, 15, 12, 0.1, 511, true);
  house(18, -72, 38, 16, 10, 0, 412, true);

  function entrance(x: number, num: string, open: boolean) {
    const f = -45.48;
    const plaster = models.lit(open ? 0x70656d : 0x575265, open ? 0xba8152 : 0x4f4050, open ? 0.31 : 0.13);
    const frame = models.lit(0x443947, 0x805343, open ? 0.33 : 0.12);
    const door = models.lit(open ? 0x563b3c : 0x45404e, 0xab6748, open ? 0.21 : 0.05);
    const doorGlass = models.plain(open ? 0xb17553 : 0x5b4550);
    models.box(plaster, x, 1.48, f + 0.22, 3.3, 2.97, 0.42);
    models.box(frame, x, 1.38, f + 0.47, 2.16, 2.64, 0.2);
    models.box(door, x, 1.38, f + 0.59, 1.84, 2.55, 0.14);
    models.box(frame, x, 1.62, f + 0.67, 0.041, 2.09, 0.052);
    models.box(doorGlass, x - 0.43, 1.92, f + 0.674, 0.62, 0.74, 0.032);
    models.box(doorGlass, x + 0.43, 1.92, f + 0.674, 0.62, 0.74, 0.032);
    models.box(frame, x, 1.75, f + 0.695, 1.72, 0.031, 0.031);
    models.box(frame, x - 0.14, 1.29, f + 0.724, 0.18, 0.045, 0.086);
    models.box(rock, x, 3.07, f + 0.92, 3.95, 0.22, 2.28);
    models.box(dirtySnow, x, 3.22, f + 0.9, 3.98, 0.086, 2.24);
    models.box(open ? warm : models.plain(0x896455), x, 2.83, f + 1.01, 0.63, 0.075, 0.24);
    const plate = models.mesh(models.plane, new T.MeshBasicMaterial({ map: sign(num, 'ПОДЪЕЗД') }), x + 1.23, 2.39, f + 0.445, 0.56, 0.38, 1);
    solid.add(plate);
    for (let i = 0; i < 3; i++) models.box(i % 2 ? rock : plaster, x, 0.095 + i * 0.104, f + 1.74 - i * 0.33, 3.12, 0.2, 1.12);
    for (const side of [-1, 1]) {
      const bx = x + side * 1.56;
      models.rod(steel, bx, 0.16, f + 2.04, bx, 1.05, f + 2.04, 0.047);
      models.rod(steel, bx, 0.33, f + 0.52, bx, 1.42, f + 0.52, 0.047);
      models.rod(steel, bx, 1.05, f + 2.04, bx, 1.42, f + 0.52, 0.048);
    }
    pools.push({ x, z: f + 2.45, radius: open ? 9.5 : 4.2, warm: true });
    haze(x, 2.69, f + 0.89, open ? 5.2 : 2.4, open ? 4.3 : 1.8, 0xffaa61, open ? 0.27 : 0.12);
  }

  entrance(ENTRANCE.x, '02', true);
  entrance(-25.6, '01', false);
  entrance(29.3, '03', false);

  function streetLamp(x: number, z: number, yaw: number, size = 1, amber = false) {
    const side = Math.cos(yaw);
    const away = Math.sin(yaw);
    const lx = (n: number) => x + n * side;
    const lz = (n: number) => z - n * away;
    const height = 6.48 * size;
    models.add(models.tubeGeo, steel, x, height / 2, z, 0.104, height, 0.104);
    models.add(models.tubeGeo, foundation, x, 0.28, z, 0.19, 0.59, 0.19);
    models.rod(steel, x, height - 0.34, z, lx(0.42), height + 0.21, lz(0.42), 0.08);
    models.rod(steel, lx(0.42), height + 0.21, lz(0.42), lx(1.29), height + 0.23, lz(1.29), 0.069);
    models.box(darkSteel, lx(1.34), height + 0.14, lz(1.34), 0.73, 0.23, 0.31, yaw);
    models.box(amber ? warm : models.plain(0xe3eaff), lx(1.35), height + 0.021, lz(1.35), 0.56, 0.08, 0.22, yaw);
    haze(lx(1.32), height - 0.05, lz(1.32), 4.2 * size, 4.2 * size, amber ? 0xffad73 : 0x9cb8ff, 0.47);
    haze(lx(1.34), height - 2.56, lz(1.34), 5.2 * size, 8.6 * size, amber ? 0xe9a16b : 0x8aacf2, 0.103);
    pools.push({ x: lx(1.5), z: lz(1.5), radius: 9.7 * size, warm: amber });
    block(x, z, 0.43, 0.43);
  }

  streetLamp(-4.5, 23.4, 0.04, 0.98);
  streetLamp(15.2, 19.5, PI, 0.93);
  streetLamp(-10.7, 19.75, PI / 2, 0.89);
  streetLamp(0.9, 7.9, 0, 0.98);
  streetLamp(24.6, -7.8, PI, 0.89);
  streetLamp(7.6, -21.8, PI, 1.1);
  streetLamp(-18.8, -30.6, 0, 0.96, true);
  streetLamp(-27, -6.7, 0.14, 1);
  streetLamp(29.5, -29.2, PI, 0.98);
  streetLamp(-22.8, 23.7, PI, 0.92);

  function car(x: number, z: number, yaw: number, color: number, tall = false, size = 1) {
    const cs = Math.cos(yaw);
    const sn = Math.sin(yaw);
    const loc = (lx: number, lz: number) => [x + (lx * cs + lz * sn) * size, z + (-lx * sn + lz * cs) * size];
    const paint = models.lit(color);
    const faded = models.lit(color + 0x0a0a0a);
    const glass = models.lit(0x222f46, 0x596d95, 0.16);
    const trim = models.lit(0x778193);
    const red = models.lit(0x993d47, 0x7d263a, 0.2);
    const [wid, length] = tall ? [2.06, 4.8] : [1.91, 4.49];
    const part = (mat: T.Material, lx: number, y: number, lz: number, w: number, h: number, d: number, pitch = 0) => {
      const [px, pz] = loc(lx, lz);
      models.box(mat, px, y * size, pz, w * size, h * size, d * size, yaw, pitch);
    };
    part(black, 0, 0.39, 0, wid * 0.88, 0.3, length * 0.92);
    part(paint, 0, 0.71, 0, wid, 0.54, length);
    part(faded, 0, 0.905, -0.955, wid - 0.045, 0.26, length * 0.54, -0.045);
    part(dirtySnow, 0, 1.013, -1.43, wid - 0.12, 0.077, 1.46, -0.04);
    part(tall ? paint : glass, 0, tall ? 1.42 : 1.22, tall ? 0.26 : 0.17, wid * 0.82, tall ? 1.04 : 0.5, tall ? 2.81 : 1.93);
    part(paint, 0, tall ? 1.92 : 1.527, tall ? 0.25 : 0.17, wid * 0.86, 0.12, tall ? 2.96 : 2.03);
    part(snowMat, 0, tall ? 2.015 : 1.619, tall ? 0.24 : 0.13, wid * 0.856, 0.107, tall ? 2.91 : 1.99);
    part(glass, 0, tall ? 1.52 : 1.26, tall ? -1.11 : -0.79, wid * 0.76, tall ? 0.63 : 0.44, 0.054, tall ? 0.1 : -0.45);
    if (!tall) part(glass, 0, 1.24, 1.08, wid * 0.76, 0.44, 0.055, 0.40);
    for (const side of [-1, 1]) {
      part(paint, side * wid * 0.417, 1.225, 0.23, 0.051, 0.5, 0.117);
      part(paint, side * wid * 0.408, tall ? 1.49 : 1.26, -0.74, 0.049, tall ? 0.77 : 0.56, 0.078);
      part(trim, side * (wid * 0.499), 0.936, 0.23, 0.024, 0.047, 0.19);
      part(black, side * (wid / 2 + 0.066), 1.156, -0.694, 0.23, 0.135, 0.18);
      if (tall) part(glass, side * wid * 0.417, 1.54, -0.61, 0.052, 0.57, 0.84);
      part(red, side * (wid / 2 - 0.245), 0.715, length / 2 + 0.021, 0.405, 0.177, 0.06);
      part(models.lit(0xa9a7a0, 0x77766b, 0.12), side * (wid / 2 - 0.245), 0.82, -length / 2 - 0.012, 0.4, 0.152, 0.061);
      for (const dz of [-length * 0.311, length * 0.305]) {
        const [px, pz] = loc(side * (wid / 2 - 0.069), dz);
        models.add(models.tubeGeo, black, px, 0.381 * size, pz, 0.38 * size, 0.285 * size, 0.38 * size, yaw, 0, PI / 2);
        const [tx, tz] = loc(side * (wid / 2 + 0.082), dz);
        models.add(models.tubeGeo, trim, tx, 0.381 * size, tz, 0.182 * size, 0.032 * size, 0.182 * size, yaw, 0, PI / 2);
      }
    }
    for (const side of [-1, 1]) {
      part(steel, 0, 0.49, side * (length / 2 + 0.044), wid * 1.02, 0.127, 0.09);
      part(trim, 0, 0.573, side * (length / 2 + 0.091), 0.45, 0.13, 0.024);
      part(black, 0, 0.82, side * (length / 2 + 0.037), wid * 0.35, 0.14, 0.012);
    }
    block(x, z, wid * size, length * size, yaw);
    shade(x, z, wid * size * 1.14, length * size * 0.91, yaw);
  }

  car(11.05, 22.8, PI / 2, 0x405e79);
  car(-7.75, 26.4, 0.23, 0x535568);
  car(-24, 21.35, -0.05, 0x74424d);
  car(30.6, 17.5, -PI / 2, 0x59647b, false, 0.92);
  car(-25.8, -27.15, 0.13, 0x58685e, true);
  car(-21.4, -31.1, PI / 2, 0x656062);
  car(31.2, -36.2, PI / 2, 0x4b585c, true, 0.94);
  car(16.5, -29.9, 0.37, 0x4b607e);
  car(-26.7, -11.1, PI / 2, 0x70605f);
  car(32.2, 35.0, -0.25, 0x715a62);
  car(-22.5, 39.2, -PI / 2, 0x3f575a);

  function bench(x: number, z: number, yaw = 0) {
    const cs = Math.cos(yaw);
    const sn = Math.sin(yaw);
    const part = (mat: T.Material, lx: number, y: number, lz: number, w: number, h: number, d: number) =>
      models.box(mat, x + lx * cs + lz * sn, y, z - lx * sn + lz * cs, w, h, d, yaw);
    for (const side of [-1, 1]) {
      part(steel, side * 0.83, 0.23, 0, 0.16, 0.47, 0.49);
      part(steel, side * 0.85, 0.65, -0.235, 0.067, 0.77, 0.065);
    }
    for (let i = 0; i < 3; i++) {
      part(timber, 0, 0.47, i * 0.178 - 0.18, 2.3, 0.098, 0.153);
      part(dirtySnow, 0, 0.529, i * 0.178 - 0.18, i === 1 ? 1.45 : 2.2, 0.038, 0.125);
    }
    part(timber, 0, 0.77, -0.258, 2.28, 0.16, 0.077);
    part(timber, 0, 0.967, -0.258, 2.28, 0.16, 0.077);
    part(dirtySnow, 0, 1.049, -0.257, 2.26, 0.038, 0.076);
    block(x, z, 2.22, 0.45, yaw);
    shade(x, z, 2.08, 0.69, yaw);
  }

  bench(22.4, 8.9, -0.09);
  bench(11.4, -39.1, 0);
  bench(-29.2, -5.6, PI / 2);
  bench(-21, 9.8, PI - 0.21);
  bench(0.4, -10.5, PI / 2);
  bench(20, -15.4, PI - 0.21);
  bench(-13.5, 36, 0.3);

  function crate(x: number, z: number, size: number, yaw: number, painted = false) {
    const wood = painted ? bluePaint : timber;
    const top = painted ? models.lit(0x5b788b) : models.lit(0x695563);
    models.box(wood, x, size / 2, z, size * 1.5, size, size * 1.07, yaw);
    models.box(top, x, size + 0.006, z, size * 1.55, 0.075, size * 1.1, yaw);
    for (let i = 0; i < 5; i++) {
      const xoff = -size * 0.62 + i * size * 0.31;
      models.box(i % 2 ? rock : wood, x + Math.cos(yaw) * xoff + Math.sin(yaw) * size * 0.54, size * 0.48, z - Math.sin(yaw) * xoff + Math.cos(yaw) * size * 0.54, 0.047, size * 0.88, 0.027, yaw);
    }
    models.box(dirtySnow, x - 0.12, size + 0.045, z + 0.08, size * 0.84, 0.032, size * 0.67, yaw);
    block(x, z, size * 1.49, size * 1.08, yaw);
    shade(x, z, size * 1.35, size, yaw);
  }

  crate(0.65, 33.5, 0.48, 0.19);
  crate(28, -13.3, 0.47, -0.12, true);
  crate(-16.7, 4, 0.38, 0.72);
  crate(-11.2, 19, 0.49, 0, true);
  crate(-12.2, -34, 0.44, 0.28);
  crate(-24.5, -25.5, 0.32, -0.18);
  crate(26.5, -32.8, 0.48, 0.19, true);

  for (const [x, z] of [[27.7, -34], [29.26, -34.04], [-29.5, 6.4], [34.9, -16.1]]) {
    models.box(bluePaint, x, 0.58, z, 1.29, 1.04, 0.94, 0.05);
    models.box(steel, x, 1.14, z, 1.41, 0.12, 1.04, 0.05);
    models.box(dirtySnow, x - 0.045, 1.219, z + 0.089, 1.21, 0.048, 0.72, 0.05);
    block(x, z, 1.33, 0.93);
    shade(x, z, 1.22, 0.99);
  }

  function birchTree(x: number, z: number, height: number, radius = 0.19) {
    const variance = (rand() - 0.5) * 0.85;
    models.rod(birch, x, 0, z, x + variance, height * 0.84, z - 0.16, radius);
    models.rod(birch, x + variance, height * 0.83, z - 0.16, x + variance + 0.28, height, z - 0.19, radius * 0.49);
    for (let i = 0; i < (lowSpec ? 23 : 31); i++) {
      const y = 0.18 + rand() * (height * 0.82);
      const a = rand() * PI * 2;
      models.box(darkBark, x + variance * y / (height * 0.84) + Math.sin(a) * radius * 0.89, y, z - 0.16 * y / (height * 0.84) + Math.cos(a) * radius * 0.89, radius * (0.81 + rand()), 0.034 + rand() * 0.07, 0.033, a);
    }
    for (let i = 0; i < (lowSpec ? 12 : 15); i++) {
      const y = height * (0.43 + rand() * 0.44);
      const a = rand() * PI * 2;
      const r = height * (0.075 + rand() * 0.22);
      const sx = x + variance * y / height;
      const tx = sx + Math.sin(a) * r;
      const tz = z + Math.cos(a) * r;
      const ty = y + 0.35 + rand() * 1.39;
      models.rod(darkBark, sx, y, z - 0.12, tx, ty, tz, 0.024 + rand() * 0.034);
      if (i % 3 === 0) models.rod(dirtySnow, sx + Math.sin(a) * r * 0.3, y * 0.68 + ty * 0.32 + 0.042, (z - 0.12) * 0.69 + tz * 0.31, tx, ty + 0.036, tz, 0.018);
      for (let j = 0; j < (lowSpec ? 2 : 4); j++) {
        const t = 0.39 + j * 0.16;
        const ax = sx + (tx - sx) * t;
        const az = z + (tz - z) * t;
        const ay = y + (ty - y) * t;
        const direction = a + (j % 2 ? -1 : 1) * 0.8;
        models.rod(darkBark, ax, ay, az, ax + Math.sin(direction) * r * 0.38, ay + 0.39 + rand() * 0.85, az + Math.cos(direction) * r * 0.36, 0.017);
      }
    }
    block(x, z, 0.44, 0.44);
    shade(x, z, 0.82, 0.8);
  }

  for (const [x, z, height] of [[-16.1, 2.1, 8.8], [-20.5, 5.6, 7.8], [-14.3, -3.3, 6.5], [27, 10.7, 9.15], [25.1, 3.4, 7.4], [31.5, -4.8, 9.9], [22.1, -20.6, 7.8], [-11, -20.1, 7.8], [-27.4, -16.1, 7.1], [32.15, 27.3, 8.4], [-15.8, 27.2, 7.4], [-18.4, 37.0, 7.9], [8.7, 29.1, 6.1], [14.8, 34.3, 8.5], [28, -40.3, 8.4], [-17, -40.5, 7.5], [-31.5, -36, 6.6]]) birchTree(x, z, height);

  // Swings, climbing bars, a slide and the low sandbox break up the open square.
  const swingZ = -4.5;
  for (const x of [14.0, 19.8]) {
    models.rod(flakingPaint, x, 0.12, swingZ - 1.29, x, 3.13, swingZ, 0.068);
    models.rod(flakingPaint, x, 0.12, swingZ + 1.29, x, 3.13, swingZ, 0.068);
    models.rod(steel, x, 1.07, swingZ - 0.85, x, 1.07, swingZ + 0.85, 0.055);
    block(x, swingZ, 0.22, 2.4);
  }
  models.rod(flakingPaint, 13.85, 3.16, swingZ, 19.93, 3.16, swingZ, 0.081);
  models.rod(dirtySnow, 13.9, 3.23, swingZ, 19.9, 3.23, swingZ, 0.031);
  for (const [x, h] of [[15.5, 0.59], [17.45, 0.52]]) {
    for (const off of [-0.42, 0.42]) models.rod(steel, x + off, h, swingZ + 0.29, x + off, 3.13, swingZ, 0.023);
    models.box(timber, x, h, swingZ + 0.29, 1.05, 0.082, 0.43);
    models.box(dirtySnow, x, h + 0.054, swingZ + 0.31, 0.79, 0.038, 0.38);
  }
  shade(16.65, swingZ, 4.5, 2.15);
  for (const x of [10.8, 12.3, 13.75]) {
    models.rod(bluePaint, x, 0.08, 3.8, x, 2.1, 3.8, 0.066);
    block(x, 3.8, 0.18, 0.18);
  }
  for (const y of [0.48, 0.86, 1.23, 1.62, 2.06]) models.rod(flakingPaint, 10.8, y, 3.8, 13.75, y, 3.8, 0.045);
  for (const side of [-1, 1]) {
    models.box(side === 1 ? bluePaint : flakingPaint, 21.6, 0.2, -9.05 + side * 1.55, 3.8, 0.36, 0.16);
    models.box(side === 1 ? flakingPaint : bluePaint, 21.6 + side * 1.89, 0.2, -9.05, 0.16, 0.36, 3.1);
    models.box(dirtySnow, 21.6, 0.41, -9.05 + side * 1.55, 3.8, 0.056, 0.16);
  }
  models.box(roadSnow, 21.6, 0.105, -9.05, 3.72, 0.18, 3.0);
  shade(21.6, -9.05, 3.1, 2.83);
  for (const side of [-1, 1]) {
    models.rod(bluePaint, 26.65 + side * 0.49, 0.06, -15.2, 26.65 + side * 0.49, 2.79, -15.8, 0.06);
    models.rod(bluePaint, 26.65 + side * 0.49, 0.12, -17, 26.65 + side * 0.49, 2.78, -15.8, 0.057);
    models.rod(flakingPaint, 26.65 + side * 0.54, 2.69, -15.7, 26.65 + side * 0.54, 0.31, -12.1, 0.062);
    block(26.65 + side * 0.53, -15.81, 0.17, 0.6);
  }
  for (let i = 0; i < 7; i++) models.rod(flakingPaint, 26.16, 0.3 + i * 0.35, -16.9 + i * 0.16, 27.14, 0.3 + i * 0.35, -16.9 + i * 0.16, 0.041);
  models.box(rock, 26.65, 1.435, -13.92, 1.05, 0.087, 4.27, 0, 0.577);
  models.box(dirtySnow, 26.65, 1.50, -13.97, 0.76, 0.07, 4.28, 0, 0.577);

  for (const [x, z, count] of [[-18, 2, 15], [26.8, 7.2, 14], [-30, 30, 13], [17, -22, 17], [-17, -34, 14], [27, 28, 12], [-32, -11, 11]]) {
    for (let i = 0; i < count; i++) {
      const px = x + (rand() - 0.5) * 8.9;
      const pz = z + (rand() - 0.5) * 4.3;
      const h = 0.21 + rand() * 0.56;
      models.add(models.coarseGeo, i % 3 ? roadSnow : dirtySnow, px, h * 0.08, pz, 0.24 + rand() * 0.67, h * 0.33, 0.26 + rand() * 0.47, rand() * PI);
      for (let s = 0; s < 3; s++) models.rod(darkBark, px, 0.05, pz, px + (rand() - 0.5) * 0.54, h * (0.55 + rand() * 0.5), pz + (rand() - 0.5) * 0.57, 0.016);
    }
  }

  for (let i = 0; i < (lowSpec ? 240 : 490); i++) {
    const x = (rand() - 0.5) * 82;
    const z = (rand() - 0.5) * 93;
    if (Math.abs(x - 2) < 4 && rand() < 0.76) continue;
    const scale = 0.035 + rand() * 0.247;
    models.add(models.coarseGeo, i % 5 === 0 ? dirtySnow : roadSnow, x, 0.02, z, scale * 1.7, scale * 0.29, scale, rand() * PI);
  }

  for (const [x, z, width] of [[-17.7, 44.5, 22.5], [19, 44.5, 24], [-17, -40.8, 10.5], [27.3, -40.8, 8]]) {
    for (let d = -width / 2; d <= width / 2; d += 0.79) models.box(steel, x + d, 0.62, z, 0.063, 1.24, 0.063);
    models.box(steel, x, 0.34, z, width, 0.052, 0.056);
    models.box(steel, x, 0.96, z, width, 0.066, 0.074);
    models.box(dirtySnow, x, 1.013, z, width, 0.045, 0.081);
    block(x, z, width, 0.12);
  }

  const ground = new T.Mesh(new T.PlaneGeometry(GROUND_WIDTH, GROUND_DEPTH), new T.MeshBasicMaterial({ map: courtyardGround(pools, stamps) }));
  ground.rotation.x = -PI / 2;
  ground.position.z = GROUND_Z;
  scene.add(ground);
  models.flush(solid);

  const items = ITEMS.map((item) => {
    const group = new T.Group();
    const object = makeOrnament(models, item);
    const aura = new T.Sprite(new T.SpriteMaterial({ map: glow, color: item.color, opacity: 0.46, blending: T.AdditiveBlending, depthWrite: false }));
    aura.scale.set(1.86, 1.86, 1);
    const gleam = models.mesh(models.coarseGeo, models.plain(item.color), -0.4, 0.24, 0.11, 0.039, 0.084, 0.04);
    group.add(aura, object, gleam);
    group.position.set(item.x, item.y, item.z);
    scene.add(group);
    return { group, object, aura, gleam };
  });

  const cat = makeCat(models, glow);
  scene.add(cat.group);
  const figures = routes.map((route, i) => {
    const figure = makeFigure(models, glow, i);
    const lengths = route.points.map(([x, z], index) => {
      const next = route.points[(index + 1) % route.points.length];
      return Math.hypot(next[0] - x, next[1] - z);
    });
    const length = lengths.reduce((a, b) => a + b, 0);
    scene.add(figure.group);
    return { ...figure, ...route, lengths, length };
  });
  const snow = snowField();
  scene.add(snow);
  return { scene, models, colliders, cat, figures, items, snow, glow };
}

export function createFoyer(models: Models, glow: T.Texture) {
  const scene = new T.Scene();
  scene.background = new T.Color(0x1f1826);
  scene.fog = new T.FogExp2(0x30212a, 0.012);
  scene.add(new T.HemisphereLight(0xffdbc0, 0x634360, 1.17));
  const bulb = new T.PointLight(0xffb774, 33, 15, 1.7);
  bulb.position.set(0.15, 3.8, -1.0);
  scene.add(bulb);
  const wall = new T.MeshLambertMaterial({ color: 0xbfa093, map: concrete(13631, true) });
  const green = new T.MeshLambertMaterial({ color: 0x608882, map: concrete(2825) });
  const grout = models.lit(0x6f5558);
  const dark = models.lit(0x4a3e49);
  const wood = models.lit(0x826051);
  const black = models.lit(0x28232b);
  const warm = models.plain(0xffd9a5);
  const rail = models.lit(0x633d46);
  const pink = models.plain(0xffb97b);
  const floor = models.mesh(models.plane, new T.MeshLambertMaterial({ map: foyerTiles() }), 0, 0, -0.9, 9.6, 14.4, 1);
  floor.rotation.x = -PI / 2;
  scene.add(floor);
  for (const side of [-1, 1]) {
    models.box(wall, side * 4.77, 2.15, -0.95, 0.16, 4.3, 14.3);
    models.box(green, side * 4.67, 0.76, -0.95, 0.048, 1.52, 14.3);
    models.box(dark, side * 4.63, 0.10, -0.95, 0.044, 0.2, 14.3);
    models.box(grout, side * 4.63, 1.54, -0.95, 0.08, 0.049, 14.3);
  }
  models.box(wall, 0, 2.14, -7.99, 9.6, 4.3, 0.17);
  models.box(green, 0, 0.76, -7.87, 9.46, 1.52, 0.069);
  models.box(grout, 0, 1.55, -7.83, 9.46, 0.058, 0.072);
  models.box(wall, 0, 2.14, 6.19, 9.6, 4.3, 0.19);
  models.box(grout, 0, 4.25, -0.95, 9.6, 0.15, 14.4);

  const plate = models.mesh(models.plane, new T.MeshBasicMaterial({ map: sign('02') }), -1.92, 2.87, -7.787, 0.94, 0.36, 1);
  scene.add(plate);
  models.box(dark, -1.9, 1.48, -7.77, 2.62, 2.71, 0.24);
  models.box(wood, -1.9, 1.47, -7.61, 2.37, 2.56, 0.15);
  models.box(black, -1.9, 1.9, -7.52, 1.84, 1.08, 0.038);
  models.box(models.plain(0x726479), -1.9, 1.91, -7.489, 1.68, 0.95, 0.038);
  for (const [ax, ay, w, h] of [[-1.9, 1.89, 1.75, 0.055], [-1.9, 1.9, 0.062, 0.971]]) models.box(wood, ax, ay, -7.461, w, h, 0.037);
  models.box(black, -2.68, 1.16, -7.485, 0.18, 0.073, 0.07);

  for (let i = 0; i < 9; i++) {
    models.box(i % 3 === 0 ? dark : grout, 3.27, 0.075 + i * 0.17, -3.94 - i * 0.41, 2.36, 0.17 + i * 0.34, 0.45);
    if (i % 2 === 0) models.rod(rail, 2.16, 0.17 + i * 0.34, -3.9 - i * 0.41, 2.16, 1.04 + i * 0.31, -3.9 - i * 0.41, 0.037);
  }
  models.rod(rail, 2.16, 1.04, -3.9, 2.16, 3.58, -7.36, 0.052);
  models.rod(rail, 2.16, 0.84, -3.9, 2.16, 3.38, -7.36, 0.025);

  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 6; i++) {
      models.box(dark, -4.43, 1.45 + j * 0.44, 0.91 - 0.46 * i, 0.35, 0.401, 0.432);
      models.box(grout, -4.247, 1.46 + j * 0.44, 0.91 - 0.46 * i, 0.035, 0.362, 0.394);
      models.box(black, -4.225, 1.53 + j * 0.44, 0.91 - 0.46 * i, 0.039, 0.038, 0.23);
    }
  }
  for (let i = 0; i < 14; i++) models.box(grout, 4.4, 0.62, 1.8 - 0.132 * i, 0.34, 0.83, 0.083);
  models.rod(rail, 4.4, 0.81, -0.22, 4.4, 0.81, 3.2, 0.05);
  models.rod(rail, 4.4, 0.81, 3.2, 4.4, 3.89, 3.2, 0.05);
  models.box(black, 0.15, 4.115, -0.96, 1.4, 0.13, 0.38);
  models.box(warm, 0.15, 4.044, -0.96, 1.29, 0.07, 0.31);
  const ceilingHaze = new T.Sprite(new T.SpriteMaterial({ map: glow, color: 0xffb875, opacity: 0.44, blending: T.AdditiveBlending, depthWrite: false }));
  ceilingHaze.position.set(0.15, 3.91, -0.91);
  ceilingHaze.scale.set(5.2, 2.3, 1);
  scene.add(ceilingHaze);
  const treeShade = models.mesh(models.plane, new T.MeshBasicMaterial({ map: glow, color: 0x1a1119, transparent: true, depthWrite: false }), FOYER.treeX, 0.016, FOYER.treeZ, 4.9, 3.7, 1);
  treeShade.rotation.x = -PI / 2;
  scene.add(treeShade);

  const rand = randomSource(19220);
  const tree = [models.lit(0x1f3c40, 0x1b352e, 0.38), models.lit(0x2c4946, 0x1e3d36, 0.29), models.lit(0x34564d, 0x1c3832, 0.32)];
  models.add(models.tubeGeo, wood, FOYER.treeX, 0.38, FOYER.treeZ, 0.16, 0.72, 0.16);
  models.box(wood, FOYER.treeX, 0.09, FOYER.treeZ, 1.09, 0.18, 0.29, PI / 4);
  models.box(wood, FOYER.treeX, 0.09, FOYER.treeZ, 1.09, 0.18, 0.29, -PI / 4);
  for (let i = 0; i < 6; i++) {
    const y = 0.93 + i * 0.418;
    const radius = 1.28 - i * 0.193;
    models.add(models.coneGeo, tree[i % 3], FOYER.treeX, y, FOYER.treeZ, radius, 1.32 - i * 0.12, radius, i * 0.44);
    for (let j = 0; j < 12; j++) {
      const angle = j * PI / 6 + rand() * 0.3;
      const r = radius * (0.67 + rand() * 0.29);
      models.add(models.tipGeo, tree[(j + i) % 3], FOYER.treeX + Math.sin(angle) * r, y - 0.2 + rand() * 0.17, FOYER.treeZ + Math.cos(angle) * r, radius * 0.25, radius * 0.51 + 0.11, radius * 0.18, angle, -(0.65 + rand() * 0.36));
    }
  }
  const topper = makeOrnament(models, { ...ITEMS[1], color: 0xffd892 });
  topper.position.set(FOYER.treeX, 3.58, FOYER.treeZ + 0.07);
  topper.scale.setScalar(0.73);
  const starGlow = new T.Sprite(new T.SpriteMaterial({ map: glow, color: 0xffb760, opacity: 0.55, depthWrite: false, blending: T.AdditiveBlending }));
  starGlow.scale.set(2.8, 2.8, 1);
  topper.add(starGlow);
  topper.visible = false;
  scene.add(topper);

  const hung = ITEMS.map((item, index) => {
    if (item.kind === 'garland') {
      const group = new T.Group();
      const lit = models.plain(item.color);
      const colors = [lit, models.plain(0xf4d288), models.plain(0xf3919b), models.plain(0x9dc7ff)];
      const level = index < 8 ? 2.02 : 1.17;
      const radius = index < 8 ? 0.848 : 1.24;
      const points: T.Vector3[] = [];
      for (let j = 0; j <= 54; j++) {
        const angle = (j / 54) * PI * 2;
        const y = level + 0.107 * Math.cos(angle * 2.4);
        const r = radius + 0.059 * Math.sin(angle * 3.95);
        points.push(new T.Vector3(Math.sin(angle) * r, y, Math.cos(angle) * r));
        if (j % 2 === 0) group.add(models.mesh(models.coarseGeo, colors[j % 8 / 2], Math.sin(angle) * (r + 0.025), y, Math.cos(angle) * (r + 0.025), 0.055, 0.083, 0.055));
      }
      const wire = new T.TubeGeometry(new T.CatmullRomCurve3(points, true), 48, 0.018, 3, true);
      group.add(models.mesh(wire, dark, 0, 0, 0));
      models.fuse(group);
      group.position.set(FOYER.treeX, 0, FOYER.treeZ);
      group.visible = false;
      scene.add(group);
      return group;
    }
    const group = makeOrnament(models, item);
    const positions = [[-0.65, 1.31], [0.55, 2.76], [0.41, 1.09], [0.92, 2.16], [0, 0], [-0.27, 2.28], [0.12, 1.68], [1.03, 1.47], [0, 0], [-1.08, 1.76], [-0.68, 2.63], [-0.13, 0.99], [0.62, 1.92]];
    const [angle, y] = positions[index];
    const radius = 1.47 - (y - 0.64) * 0.426;
    group.position.set(FOYER.treeX + Math.sin(angle) * radius, y, FOYER.treeZ + Math.cos(angle) * radius);
    group.rotation.y = angle * 0.54;
    group.scale.setScalar(0.62);
    group.visible = false;
    scene.add(group);
    return group;
  });

  for (const [x, y, z, mat] of [[-2.52, 0.57, -3.89, pink], [2.0, 0.57, -2.99, warm]] as const) {
    models.box(wood, x, 0.24, z, 0.46, 0.48, 0.43);
    models.box(mat, x, y, z, 0.07, 0.13, 0.07);
    const candle = new T.Sprite(new T.SpriteMaterial({ map: glow, color: 0xff9f63, opacity: 0.32, depthWrite: false, blending: T.AdditiveBlending }));
    candle.position.set(x, y, z);
    candle.scale.set(1.28, 1.18, 1);
    scene.add(candle);
  }

  models.flush(scene);
  return { scene, hung, topper, bulb };
}