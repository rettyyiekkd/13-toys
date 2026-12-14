import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Ornament } from './data';

const UP = new T.Vector3(0, 1, 0);

export class Models {
  readonly boxGeo = new T.BoxGeometry(1, 1, 1);
  readonly ballGeo = new T.IcosahedronGeometry(1, 1);
  readonly coarseGeo = new T.IcosahedronGeometry(1, 0);
  readonly tubeGeo = new T.CylinderGeometry(1, 1, 1, 8);
  readonly twigGeo = new T.CylinderGeometry(1, 1, 1, 4, 1, true);
  readonly coneGeo = new T.ConeGeometry(1, 1, 8);
  readonly tipGeo = new T.ConeGeometry(1, 1, 4);
  readonly plane = new T.PlaneGeometry(1, 1);
  private readonly entries = new Map<string, { g: T.BufferGeometry; m: T.Material; data: { matrix: T.Matrix4; color?: T.Color }[] }>();
  private readonly mats = new Map<string, T.Material>();
  private readonly fused = new Map<string, T.Material>();
  private readonly instanceMats = new Map<string, T.Material>();
  private readonly transform = new T.Object3D();
  private readonly from = new T.Vector3();
  private readonly to = new T.Vector3();

  plain(color: number) {
    const key = `b${color}`;
    if (!this.mats.has(key)) this.mats.set(key, new T.MeshBasicMaterial({ color }));
    return this.mats.get(key)!;
  }

  lit(color: number, emissive = 0, intensity = 0) {
    const key = `${color}:${emissive}:${intensity}`;
    if (!this.mats.has(key)) this.mats.set(key, new T.MeshLambertMaterial({ color, emissive, emissiveIntensity: intensity, flatShading: true }));
    return this.mats.get(key)!;
  }

  mesh(geo: T.BufferGeometry, mat: T.Material | T.Material[], x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) {
    const mesh = new T.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    return mesh;
  }

  add(g: T.BufferGeometry, m: T.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number, yaw = 0, pitch = 0, roll = 0) {
    this.transform.position.set(x, y, z);
    this.transform.rotation.set(pitch, yaw, roll, 'YXZ');
    this.transform.scale.set(sx, sy, sz);
    this.save(g, m);
  }

  box(m: T.Material, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0, pitch = 0, roll = 0) {
    this.add(this.boxGeo, m, x, y, z, w, h, d, yaw, pitch, roll);
  }

  rod(m: T.Material, ax: number, ay: number, az: number, bx: number, by: number, bz: number, width: number) {
    this.from.set(ax, ay, az);
    this.to.set(bx - ax, by - ay, bz - az);
    const length = this.to.length();
    if (length < 0.001) return;
    this.transform.position.copy(this.from).addScaledVector(this.to, 0.5);
    this.transform.quaternion.setFromUnitVectors(UP, this.to.normalize());
    this.transform.scale.set(width, length, width);
    this.save(width <= 0.036 ? this.twigGeo : this.tubeGeo, m);
  }

  private save(g: T.BufferGeometry, m: T.Material) {
    let color: T.Color | undefined;
    let materialKey = `material-${m.id}`;
    if ((m instanceof T.MeshLambertMaterial || m instanceof T.MeshBasicMaterial) && !m.map && !m.transparent) {
      color = m.color;
      const lambert = m instanceof T.MeshLambertMaterial;
      materialKey = lambert ? `l-${m.emissive.getHex()}-${m.emissiveIntensity}` : 'b';
      if (!this.instanceMats.has(materialKey)) {
        this.instanceMats.set(materialKey, lambert ? new T.MeshLambertMaterial({ emissive: m.emissive, emissiveIntensity: m.emissiveIntensity, flatShading: true }) : new T.MeshBasicMaterial());
      }
    }
    const id = `${g.id}:${materialKey}`;
    if (!this.entries.has(id)) this.entries.set(id, { g, m: color ? this.instanceMats.get(materialKey)! : m, data: [] });
    this.transform.updateMatrix();
    this.entries.get(id)!.data.push({ matrix: this.transform.matrix.clone(), color });
  }

  flush(group: T.Object3D) {
    for (const { g, m, data } of this.entries.values()) {
      const mesh = new T.InstancedMesh(g, m, data.length);
      data.forEach(({ matrix, color }, index) => {
        mesh.setMatrixAt(index, matrix);
        if (color) mesh.setColorAt(index, color);
      });
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
    this.entries.clear();
  }

  fuse(group: T.Group) {
    type Part = T.Mesh<T.BufferGeometry, T.MeshLambertMaterial | T.MeshBasicMaterial>;
    const bins = new Map<string, Part[]>();
    for (const child of group.children) {
      if (!(child instanceof T.Mesh) || child.geometry.hasAttribute('color')) continue;
      const { material } = child;
      if (!(material instanceof T.MeshLambertMaterial || material instanceof T.MeshBasicMaterial) || material.map || material.transparent) continue;
      const key = material instanceof T.MeshBasicMaterial ? 'basic' : `${material.emissive.getHex()}:${material.emissiveIntensity}`;
      if (!bins.has(key)) bins.set(key, []);
      bins.get(key)!.push(child as Part);
    }
    for (const [key, parts] of bins) {
      if (parts.length < 2) continue;
      const geometries = parts.map((part) => {
        part.updateMatrix();
        const geo = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
        geo.applyMatrix4(part.matrix);
        const { r, g, b } = part.material.color;
        const colors = new Float32Array(geo.attributes.position.count * 3);
        for (let i = 0; i < colors.length; i += 3) {
          colors[i] = r;
          colors[i + 1] = g;
          colors[i + 2] = b;
        }
        geo.setAttribute('color', new T.BufferAttribute(colors, 3));
        return geo;
      });
      const geometry = mergeGeometries(geometries);
      geometries.forEach((geo) => geo.dispose());
      if (!geometry) continue;
      if (!this.fused.has(key)) {
        const mat = parts[0].material;
        this.fused.set(key, mat instanceof T.MeshBasicMaterial ? new T.MeshBasicMaterial({ vertexColors: true }) : new T.MeshLambertMaterial({ vertexColors: true, emissive: mat.emissive, emissiveIntensity: mat.emissiveIntensity, flatShading: true }));
      }
      group.remove(...parts);
      group.add(new T.Mesh(geometry, this.fused.get(key)!));
    }
  }
}

const ornaments = new Map<string, T.BufferGeometry>();

function extrude(shape: T.Shape, depth = 0.073) {
  const geometry = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 8 });
  geometry.translate(0, 0, -depth / 2);
  return geometry;
}

function ornamentGeo(kind: Ornament['kind'], model: Models) {
  if (kind === 'ball') return model.ballGeo;
  if (kind === 'lantern' || kind === 'garland') return model.boxGeo;
  if (kind === 'cone' || kind === 'drop') return model.coarseGeo;
  const shared = ornaments.get(kind);
  if (shared) return shared;
  const shape = new T.Shape();
  let geometry: T.BufferGeometry;
  switch (kind) {
    case 'star':
      for (let i = 0; i < 10; i++) {
        const angle = Math.PI / 2 + i * Math.PI / 5;
        const radius = i % 2 ? 0.15 : 0.34;
        if (i === 0) shape.moveTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
        else shape.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
      }
      shape.closePath();
      geometry = extrude(shape);
      break;
    case 'moon':
      shape.moveTo(0.18, 0.3);
      shape.quadraticCurveTo(-0.28, 0.28, -0.24, -0.08);
      shape.quadraticCurveTo(-0.15, -0.39, 0.22, -0.26);
      shape.quadraticCurveTo(-0.05, -0.22, -0.08, 0.03);
      shape.quadraticCurveTo(-0.08, 0.19, 0.18, 0.3);
      geometry = extrude(shape);
      break;
    case 'heart':
      shape.moveTo(0, -0.3);
      shape.bezierCurveTo(-0.62, 0.12, -0.25, 0.46, 0, 0.16);
      shape.bezierCurveTo(0.25, 0.46, 0.62, 0.12, 0, -0.3);
      geometry = extrude(shape, 0.16);
      break;
    case 'bell':
      geometry = new T.LatheGeometry([[0, 0.25], [0.09, 0.25], [0.16, 0.13], [0.18, -0.07], [0.3, -0.21], [0.28, -0.26], [0.14, -0.25], [0, -0.25]].map(([x, y]) => new T.Vector2(x, y)), 10);
      break;
    case 'ice':
      geometry = new T.OctahedronGeometry(1, 0);
      break;
    case 'snow':
      for (let i = 0; i < 24; i++) {
        const angle = Math.PI / 2 + i * Math.PI / 12;
        const radius = [0.34, 0.21, 0.08, 0.21][i % 4];
        if (i === 0) shape.moveTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
        else shape.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
      }
      shape.closePath();
      geometry = extrude(shape, 0.062);
      break;
  }
  ornaments.set(kind, geometry!);
  return geometry!;
}

export function makeOrnament(models: Models, item: Ornament) {
  const group = new T.Group();
  const core = models.lit(item.color, item.color, 0.37);
  const pale = models.plain(item.color);
  const gold = models.lit(0xa7937f, 0xb29661, 0.23);
  const add = (geo: T.BufferGeometry, mat: T.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) =>
    group.add(models.mesh(geo, mat, x, y, z, sx, sy, sz));
  const body = ornamentGeo(item.kind, models);

  if (item.kind === 'garland') {
    const wire = new T.TorusGeometry(0.245, 0.034, 5, 13);
    add(wire, models.lit(0x283c42), 0, 0, 0, 1.24, 0.9, 1);
    for (let i = 0; i < 9; i++) {
      const angle = i * Math.PI * 2 / 9;
      add(models.coarseGeo, i % 3 === 0 ? models.plain(0xffdca8) : pale, Math.cos(angle) * 0.313, Math.sin(angle) * 0.235, Math.cos(angle * 3) * 0.058, 0.082, 0.073, 0.067);
    }
    models.fuse(group);
    return group;
  }

  let dimensions: [number, number, number] = [1, 1, 1];
  if (item.kind === 'ball') dimensions = [0.255, 0.262, 0.255];
  if (item.kind === 'ice') dimensions = [0.14, 0.36, 0.14];
  if (item.kind === 'drop') dimensions = [0.22, 0.33, 0.22];
  if (item.kind === 'lantern') dimensions = [0.36, 0.43, 0.29];
  if (item.kind === 'cone') dimensions = [0.21, 0.3, 0.21];
  add(body, core, 0, 0, 0, ...dimensions);
  add(models.tubeGeo, gold, 0, item.kind === 'ice' ? 0.36 : 0.293, 0, 0.063, 0.075, 0.063);
  if (item.kind === 'ball') {
    add(models.boxGeo, models.plain(0xffb5bd), -0.105, 0.1, 0.215, 0.062, 0.056, 0.027);
    add(models.boxGeo, models.plain(0xffd6c4), -0.035, 0.17, 0.19, 0.045, 0.037, 0.027);
  }
  if (item.kind === 'lantern') {
    add(models.boxGeo, pale, 0, 0.02, 0.151, 0.23, 0.34, 0.012);
    add(models.boxGeo, gold, 0, -0.199, 0, 0.37, 0.034, 0.31);
  }
  if (item.kind === 'cone') {
    for (let i = 0; i < 10; i++) {
      const a = i * 1.96;
      const r = 0.14 + Math.sin(i / 12 * Math.PI) * 0.07;
      const mesh = models.mesh(models.coarseGeo, i % 2 ? core : gold, Math.sin(a) * r, 0.15 - i * 0.038, Math.cos(a) * r, 0.105, 0.045, 0.091);
      mesh.rotation.y = a;
      group.add(mesh);
    }
  }
  models.fuse(group);
  return group;
}

function shadow(models: Models, glow: T.Texture, x: number, sx: number, sz: number, opacity: number) {
  const mat = new T.MeshBasicMaterial({ map: glow, color: 0x080911, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const object = models.mesh(models.plane, mat, x, 0.012, 0, sx, sz, 1);
  object.rotation.x = -Math.PI / 2;
  return object;
}

export function makeCat(models: Models, glow: T.Texture) {
  const group = new T.Group();
  const body = new T.Group();
  const head = new T.Group();
  const tail = new T.Group();
  const feet: T.Group[] = [];
  const fur = models.lit(0xe4e8f2, 0xa5b8db, 0.23);
  const chest = models.lit(0xf8f1f5, 0xd6def5, 0.29);
  const spot = models.lit(0xa6aac7, 0x8a92af, 0.16);
  const eyes = models.plain(0x92f1d8);
  const dark = models.plain(0x171929);
  const pink = models.lit(0xbc819a, 0xde819c, 0.25);
  const ellipse = (parent: T.Object3D, g: T.BufferGeometry, m: T.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
    const obj = models.mesh(g, m, x, y, z, sx, sy, sz);
    parent.add(obj);
    return obj;
  };
  group.add(shadow(models, glow, 0.05, 0.95, 1.05, 0.83), body);
  ellipse(body, models.ballGeo, fur, 0, 0.3, -0.035, 0.213, 0.193, 0.326);
  ellipse(body, models.ballGeo, chest, 0, 0.32, 0.155, 0.173, 0.179, 0.19);
  head.position.set(0, 0.46, 0.22);
  body.add(head);
  ellipse(head, models.ballGeo, fur, 0, 0.035, 0.016, 0.226, 0.182, 0.18);
  for (const side of [-1, 1]) {
    const ear = ellipse(head, models.tipGeo, fur, side * 0.145, 0.194, 0.017, 0.105, 0.205, 0.09);
    ear.rotation.z = -side * 0.26;
    const inner = ellipse(head, models.tipGeo, pink, side * 0.151, 0.195, 0.073, 0.061, 0.136, 0.031);
    inner.rotation.z = -side * 0.26;
    ellipse(head, models.ballGeo, dark, side * 0.102, 0.055, 0.163, 0.059, 0.042, 0.031);
    ellipse(head, models.boxGeo, eyes, side * 0.102, 0.057, 0.187, 0.065, 0.048, 0.016);
    ellipse(head, models.boxGeo, dark, side * 0.102, 0.057, 0.196, 0.018, 0.048, 0.009);
    ellipse(head, models.ballGeo, chest, side * 0.047, -0.043, 0.166, 0.078, 0.049, 0.048);
    for (let i = 0; i < 2; i++) {
      const whisker = ellipse(head, models.boxGeo, spot, side * 0.16, -0.038 - i * 0.021, 0.178 - i * 0.01, 0.115, 0.006, 0.006);
      whisker.rotation.z = side * (i === 0 ? 0.11 : -0.17);
    }
    for (const z of [-0.19, 0.17]) {
      const foot = new T.Group();
      foot.position.set(side * 0.133, 0.22, z);
      ellipse(foot, models.ballGeo, z < 0 ? fur : chest, 0, -0.087, 0.016, 0.072, 0.118, 0.08);
      ellipse(foot, models.ballGeo, chest, 0, -0.168, 0.037, 0.073, 0.045, 0.089);
      feet.push(foot);
      body.add(foot);
    }
  }
  ellipse(head, models.coarseGeo, pink, 0, -0.023, 0.203, 0.043, 0.026, 0.023);
  ellipse(head, models.boxGeo, dark, 0, -0.057, 0.202, 0.045, 0.008, 0.008);
  tail.position.set(0.028, 0.3, -0.268);
  const curve = new T.CatmullRomCurve3([[0, 0, 0], [0.046, 0.072, -0.15], [0.13, 0.19, -0.252], [0.226, 0.277, -0.284], [0.287, 0.285, -0.271]].map(([x, y, z]) => new T.Vector3(x, y, z)));
  const tube = new T.TubeGeometry(curve, 8, 0.055, 5, false);
  const positions = tube.getAttribute('position');
  for (let i = 0; i <= 8; i++) {
    const center = curve.getPointAt(i / 8);
    const narrow = 1.28 - i * 0.087;
    for (let j = 0; j <= 5; j++) {
      const k = i * 6 + j;
      positions.setXYZ(k, center.x + (positions.getX(k) - center.x) * narrow, center.y + (positions.getY(k) - center.y) * narrow, center.z + (positions.getZ(k) - center.z) * narrow);
    }
  }
  ellipse(tail, tube, fur, 0, 0, 0, 1, 1, 1);
  ellipse(tail, models.ballGeo, chest, 0.287, 0.285, -0.271, 0.034, 0.034, 0.034);
  body.add(tail);
  models.fuse(head);
  models.fuse(body);
  for (const foot of feet) models.fuse(foot);
  return { group, body, head, tail, feet };
}

export function makeFigure(models: Models, glow: T.Texture, seed: number) {
  const group = new T.Group();
  const top = new T.Group();
  const limbs: T.Group[] = [];
  const coat = models.lit(seed % 2 ? 0x151928 : 0x151824, 0x111320, 0.12);
  const pants = models.lit(0x10131e);
  const black = models.plain(0x0d101a);
  group.add(shadow(models, glow, 0, 1.5, 1.25, 0.62), top);
  top.add(models.mesh(models.ballGeo, coat, 0, 1.38, 0, 0.331, 0.485, 0.207));
  top.add(models.mesh(models.coarseGeo, coat, 0, 1.175, 0, 0.344, 0.305, 0.218));
  top.add(models.mesh(models.ballGeo, coat, 0, 1.925, 0.03, 0.213, 0.27, 0.203));
  top.add(models.mesh(models.coarseGeo, black, 0, 1.91, 0.122, 0.147, 0.17, 0.153));
  for (const side of [-1, 1]) {
    const leg = new T.Group();
    leg.position.set(side * 0.15, 1.035, 0);
    leg.add(models.mesh(models.ballGeo, pants, 0, -0.48, 0, 0.132, 0.51, 0.136));
    leg.add(models.mesh(models.boxGeo, black, 0, -0.923, 0.072, 0.225, 0.135, 0.367));
    const arm = new T.Group();
    arm.position.set(side * 0.297, 1.59, 0);
    arm.rotation.z = side * 0.114;
    arm.add(models.mesh(models.ballGeo, coat, side * 0.052, -0.34, 0, 0.126, 0.398, 0.124));
    arm.add(models.mesh(models.ballGeo, black, side * 0.05, -0.697, 0.016, 0.077, 0.112, 0.076));
    limbs.push(leg, arm);
    top.add(leg, arm);
  }
  models.fuse(top);
  group.scale.setScalar(0.9 + seed * 0.073);
  return { group, top, limbs };
}