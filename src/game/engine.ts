import * as T from 'three';
import { YardAudio } from './audio';
import { ENTRANCE, FOYER, INITIAL_VIEW, INTRO, ITEMS, START, TIME_LIMIT, type GameEvent, type GameView, type Prompt, type Result } from './data';
import { createFoyer, createWorld } from './world';

const ALL = ITEMS.length;
const PI2 = Math.PI * 2;
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const approach = (from: number, to: number, speed: number) => from + (to - from) * speed;

type Mode = 'idle' | 'playing' | 'paused' | 'outro';
type Target = { prompt: Prompt; index?: number };
type Spark = { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; duration: number; color: T.Color; size: number };

class Sparks {
  private readonly group = new T.BufferGeometry();
  private readonly xyz = new Float32Array(216 * 3);
  private readonly rgb = new Float32Array(216 * 3);
  private readonly style = new Float32Array(216 * 2);
  private readonly particles: Spark[] = [];
  readonly cloud: T.Points;

  constructor() {
    this.group.setAttribute('position', new T.BufferAttribute(this.xyz, 3).setUsage(T.DynamicDrawUsage));
    this.group.setAttribute('tint', new T.BufferAttribute(this.rgb, 3).setUsage(T.DynamicDrawUsage));
    this.group.setAttribute('style', new T.BufferAttribute(this.style, 2).setUsage(T.DynamicDrawUsage));
    this.group.setDrawRange(0, 0);
    this.cloud = new T.Points(this.group, new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
        attribute vec3 tint;
        attribute vec2 style;
        varying vec3 vColor;
        varying float alpha;
        void main(){
          vec4 v=modelViewMatrix*vec4(position,1.);
          vColor=tint;
          alpha=style.x;
          gl_PointSize=clamp(style.y*3.7/max(1.,-v.z),1.4,10.);
          gl_Position=projectionMatrix*v;
        }`,
      fragmentShader: `
        varying vec3 vColor;
        varying float alpha;
        void main(){
          vec2 d=abs(gl_PointCoord-.5);
          if (d.x+d.y>.54) discard;
          gl_FragColor=vec4(vColor,alpha*(1.-.8*(d.x+d.y)));
          #include <colorspace_fragment>
        }`,
    }));
    this.cloud.frustumCulled = false;
    this.cloud.visible = false;
    this.cloud.renderOrder = 21;
  }

  burst(x: number, y: number, z: number, color: number, amount: number, speed = 1) {
    const tint = new T.Color(color);
    const white = new T.Color(0xf5e8ff);
    for (let i = 0; i < amount; i++) {
      if (this.particles.length === 216) this.particles.shift();
      const angle = Math.random() * PI2;
      const force = 0.65 + Math.random() * 2.4;
      const duration = 0.42 + Math.random() * 0.75;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 0.2, y, z: z + (Math.random() - 0.5) * 0.2,
        vx: Math.cos(angle) * force * speed, vy: (0.6 + Math.random() * 3.1) * speed, vz: Math.sin(angle) * force * speed,
        t: duration, duration, color: i % 4 === 0 ? white : tint, size: 1.4 + Math.random() * 6.4,
      });
    }
    this.cloud.visible = true;
  }

  update(dt: number) {
    if (!this.particles.length) return;
    let i = 0;
    while (i < this.particles.length) {
      const p = this.particles[i];
      p.t -= dt;
      if (p.t <= 0) {
        this.particles[i] = this.particles[this.particles.length - 1];
        this.particles.pop();
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= 4.1 * dt;
      p.vx *= 1 - dt * 1.15;
      p.vz *= 1 - dt * 1.15;
      const vertex = i * 3;
      this.xyz[vertex] = p.x;
      this.xyz[vertex + 1] = p.y;
      this.xyz[vertex + 2] = p.z;
      this.rgb[vertex] = p.color.r;
      this.rgb[vertex + 1] = p.color.g;
      this.rgb[vertex + 2] = p.color.b;
      this.style[i * 2] = Math.min(1, p.t / p.duration * 2);
      this.style[i * 2 + 1] = p.size * Math.min(1, p.t * 2.6);
      i++;
    }
    this.group.setDrawRange(0, i);
    for (const key of ['position', 'tint', 'style']) this.group.attributes[key].needsUpdate = true;
    this.cloud.visible = i > 0;
  }

  clear() {
    this.particles.length = 0;
    this.group.setDrawRange(0, 0);
    this.cloud.visible = false;
  }
}

export class YardGame {
  private readonly renderer: T.WebGLRenderer;
  private readonly world: ReturnType<typeof createWorld>;
  private readonly foyer: ReturnType<typeof createFoyer>;
  private readonly camera = new T.PerspectiveCamera(64, 1, 0.058, 180);
  private readonly audio: YardAudio;
  private readonly sparks = new Sparks();
  private readonly keys = new Set<string>();
  private readonly resized: ResizeObserver;
  private readonly reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly software: boolean;
  private readonly light = new T.SpotLight(0xe4e9ff, 0, 25, 0.44, 0.62, 1.45);
  private readonly direction = new T.Vector3();
  private readonly collected = new Set<number>();
  private readonly order: number[] = [];
  private mode: Mode = 'idle';
  private last = 0;
  private raf = 0;
  private dirty = true;
  private coarse = false;
  private locked = false;
  private dragging = -1;
  private dragX = 0;
  private dragY = 0;
  private dragDistance = 0;
  private stickX = 0;
  private stickY = 0;
  private touchingAction = false;
  private quality = 1;
  private frameDebt = 0;
  private lastQualityAt = 0;
  private readonly player = { x: START.x, z: START.z, vx: 0, vz: 0, yaw: -0.087, pitch: -0.126 };
  private remaining = TIME_LIMIT;
  private spent = 0;
  private seconds = 0;
  private indoors = false;
  private lantern = false;
  private points = 0;
  private hung = 0;
  private footTime = 0;
  private windWait = 0;
  private bob = 0;
  private hike = 0;
  private shake = 0;
  private catPetAt = -10;
  private hintNumber = 0;
  private nextAction = 0;
  private nextView = 0;
  private lastView = INITIAL_VIEW;
  private animator: { index: number; at: number }[] = [];
  private ending?: { time: number; result: Result; x: number; z: number; pitch: number; yaw: number };

  constructor(
    private readonly host: HTMLDivElement,
    private readonly onView: (view: GameView) => void,
    private readonly onEvent: (event: GameEvent) => void,
    muted: boolean,
  ) {
    this.renderer = new T.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false });
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.setPixelRatio(1);
    this.renderer.toneMapping = T.NoToneMapping;
    const gl = this.renderer.getContext();
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    this.software = !!debug && /swiftshader|llvmpipe|software/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL));
    if (this.software) this.quality = 0.66;
    const canvas = this.renderer.domElement;
    canvas.setAttribute('aria-label', 'Трёхмерный зимний двор');
    canvas.setAttribute('role', 'img');
    host.appendChild(canvas);
    this.world = createWorld(this.software);
    this.foyer = createFoyer(this.world.models, this.world.glow);
    this.world.scene.add(this.light, this.light.target, this.sparks.cloud);
    this.audio = new YardAudio(muted);
    this.light.visible = false;
    this.resized = new ResizeObserver(this.resize);
    this.resized.observe(host);

    document.addEventListener('keydown', this.keydown);
    document.addEventListener('keyup', this.keyup);
    document.addEventListener('pointerlockchange', this.lockChange);
    document.addEventListener('mousemove', this.mouseMove);
    document.addEventListener('visibilitychange', this.visibility);
    window.addEventListener('blur', this.blur);
    canvas.addEventListener('pointerdown', this.pointerDown);
    canvas.addEventListener('pointermove', this.pointerMove);
    canvas.addEventListener('pointerup', this.pointerUp);
    canvas.addEventListener('pointercancel', this.pointerCancel);
    canvas.addEventListener('lostpointercapture', this.pointerCancel);
    canvas.addEventListener('webglcontextlost', this.contextLost);
    this.resize();
  }

  start(coarse: boolean, pointer = true) {
    this.coarse = coarse;
    this.remaining = TIME_LIMIT;
    this.spent = this.seconds = 0;
    this.indoors = this.lantern = false;
    this.points = this.hung = this.hintNumber = 0;
    this.nextAction = this.nextView = 0;
    this.bob = this.footTime = this.shake = this.windWait = this.hike = 0;
    this.catPetAt = -10;
    this.collected.clear();
    this.order.length = 0;
    this.animator = [];
    this.ending = undefined;
    this.lastView = INITIAL_VIEW;
    this.resetInputs();
    Object.assign(this.player, { x: START.x, z: START.z, vx: 0, vz: 0, yaw: -0.087, pitch: -0.126 });
    const { scene, cat, items } = this.world;
    scene.add(cat.group, this.sparks.cloud);
    cat.group.position.set(1.58, 0, 33.15);
    cat.group.rotation.y = -0.39;
    cat.body.position.set(0, 0, 0);
    this.light.intensity = 0;
    this.light.visible = false;
    items.forEach(({ group }, i) => {
      group.visible = true;
      group.position.y = ITEMS[i].y;
    });
    this.foyer.hung.forEach((item) => { item.visible = false; });
    this.foyer.topper.visible = false;
    this.sparks.clear();
    this.mode = 'playing';
    this.last = performance.now();
    this.resize();
    this.audio.wake();
    this.audio.room(0.62);
    this.onView({ ...INITIAL_VIEW });
    this.onEvent({ type: 'hint', text: INTRO });
    this.requestFrame();
    if (!coarse && pointer) this.capture();
  }

  pause(report = false) {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    this.resetInputs();
    this.release();
    this.audio.room(0.065);
    if (report) this.onEvent({ type: 'pause' });
  }

  resume(coarse: boolean, pointer = true) {
    if (this.mode !== 'paused') return;
    this.coarse = coarse;
    this.mode = 'playing';
    this.last = performance.now();
    this.audio.wake();
    this.audio.room(this.indoors ? 0.14 : 0.62);
    this.requestFrame();
    if (!coarse && pointer) this.capture();
  }

  stop() {
    this.mode = 'idle';
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.resetInputs();
    this.release();
    this.audio.room(0);
  }

  setMuted(value: boolean) { this.audio.mute(value); }

  move(x: number, y: number) {
    this.stickX = Math.abs(x) < 0.08 ? 0 : x;
    this.stickY = Math.abs(y) < 0.08 ? 0 : y;
  }

  touchAction(down: boolean) {
    this.touchingAction = down;
    if (down) this.act();
  }

  pet() {
    if (this.mode !== 'playing' || this.seconds - this.catPetAt < 1.43) return;
    this.catPetAt = this.seconds;
    this.hintNumber++;
    this.audio.purr();
    const cat = this.world.cat.group.position;
    this.sparks.burst(cat.x, cat.y + 0.69, cat.z, 0xc5b3ff, 15, 0.4);
    let text: string;
    if (this.indoors) text = this.hung === 0 ? 'Тут тепло. Давай нарядим её вместе?' : 'Мур. С каждым огоньком становится светлее.';
    else if (this.collected.size === ALL) text = 'Все игрушки с нами! Нам к тёплому свету, в подъезд 02.';
    else {
      const candidates = ITEMS.map((item, index) => ({ item, index, distance: Math.hypot(item.x - this.player.x, item.z - this.player.z) }))
        .filter(({ index }) => !this.collected.has(index)).sort((a, b) => a.distance - b.distance);
      const { item, distance } = candidates[0];
      const angle = wrap(Math.atan2(this.player.x - item.x, this.player.z - item.z) - this.player.yaw);
      if (candidates.length > 2 && this.hintNumber % 4 === 3 && distance > 6 && this.collected.size > 0) {
        const side = angle > 0 ? 'справа' : 'слева';
        text = `Может, где-то ${side}? Хотя... тут пахнет только снегом.`;
      } else if (distance < 4.7) {
        text = `Мур. Блестит совсем рядом, ${item.place}.`;
      } else {
        const side = Math.abs(angle) < 0.44 ? 'прямо' : Math.abs(angle) > 2.46 ? 'за нами' : angle > 0 ? 'левее' : 'правее';
        const leads = [`Кажется, ${side}.`, `Может, ${side}?`, `Я бы поискал ${side}.`];
        text = `${leads[(this.hintNumber - 1) % 3]} Посмотри ${item.place}.`;
      }
    }
    this.onEvent({ type: 'hint', text, pet: true });
  }

  toggleLantern() {
    if (this.mode !== 'playing' || this.indoors) return;
    this.lantern = !this.lantern;
    this.light.intensity = this.lantern ? 98 : 0;
    this.light.visible = this.lantern;
    this.publish(true);
  }

  private readonly resize = () => {
    const width = Math.max(1, this.host.clientWidth);
    const height = Math.max(1, this.host.clientHeight);
    const mobile = this.coarse || width < 620;
    const density = mobile ? Math.min(window.devicePixelRatio || 1, 1.26) * 0.9 : 0.88;
    const scale = Math.min(density, (mobile ? 850 : 1080) / width, (mobile ? 650 : 700) / height) * this.quality;
    this.renderer.setSize(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)), false);
    this.camera.aspect = width / height;
    this.camera.fov = width / height < 0.76 ? 80 : width / height < 1.18 ? 69 : 63;
    this.camera.updateProjectionMatrix();
    this.world.snow.material.uniforms.sizeScale.value = mobile ? 0.82 : 1.12;
    this.world.snow.geometry.setDrawRange(0, this.software ? 540 : mobile ? 710 : 970);
    this.dirty = true;
    if (this.mode !== 'idle') this.requestFrame();
  };

  private resetInputs() {
    this.keys.clear();
    this.dragging = -1;
    this.stickX = this.stickY = 0;
    this.touchingAction = false;
  }

  private capture() {
    const canvas = this.renderer.domElement;
    if (!canvas.requestPointerLock || document.pointerLockElement) return;
    try { void canvas.requestPointerLock()?.catch?.(() => undefined); } catch { /* Mouse drag remains available. */ }
  }

  private release() {
    if (document.pointerLockElement === this.renderer.domElement) {
      this.locked = false;
      document.exitPointerLock?.();
    }
  }

  private readonly lockChange = () => {
    const before = this.locked;
    this.locked = document.pointerLockElement === this.renderer.domElement;
    if (before && !this.locked) this.pause(true);
    if (this.locked && this.mode !== 'playing') this.release();
  };

  private readonly visibility = () => { if (document.hidden) this.pause(true); };
  private readonly blur = () => { if (this.mode === 'playing') this.resetInputs(); };
  private readonly contextLost = (event: Event) => {
    event.preventDefault();
    this.stop();
    this.onEvent({ type: 'graphics' });
  };

  private readonly keydown = (event: KeyboardEvent) => {
    if (this.mode !== 'playing' || event.altKey || event.ctrlKey || event.metaKey) return;
    const code = event.code;
    if (code === 'Escape') {
      event.preventDefault();
      this.pause(true);
      return;
    }
    if (!['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyF', 'KeyL', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].includes(code)) return;
    event.preventDefault();
    this.keys.add(code);
    if (event.repeat) return;
    if (code === 'KeyE' || code === 'Space') this.act();
    if (code === 'KeyF') this.pet();
    if (code === 'KeyL') this.toggleLantern();
  };

  private readonly keyup = (event: KeyboardEvent) => { this.keys.delete(event.code); };

  private look(dx: number, dy: number, touch: boolean) {
    const factor = touch ? 0.006 : 0.00245;
    this.player.yaw = wrap(this.player.yaw - clamp(dx, -100, 100) * factor);
    this.player.pitch = clamp(this.player.pitch - clamp(dy, -100, 100) * factor, -1.27, 1.27);
  }

  private readonly mouseMove = (event: MouseEvent) => {
    if (this.mode === 'playing' && this.locked) this.look(event.movementX, event.movementY, false);
  };

  private readonly pointerDown = (event: PointerEvent) => {
    if (this.mode !== 'playing' || event.button > 0) return;
    if (this.locked) {
      this.act();
      return;
    }
    if (this.dragging !== -1) return;
    this.dragging = event.pointerId;
    this.dragX = event.clientX;
    this.dragY = event.clientY;
    this.dragDistance = 0;
    try { this.renderer.domElement.setPointerCapture(event.pointerId); } catch { /* The pointer may already be gone. */ }
  };

  private readonly pointerMove = (event: PointerEvent) => {
    if (this.mode !== 'playing' || this.dragging !== event.pointerId || this.locked) return;
    const dx = event.clientX - this.dragX;
    const dy = event.clientY - this.dragY;
    this.dragX = event.clientX;
    this.dragY = event.clientY;
    this.dragDistance += Math.abs(dx) + Math.abs(dy);
    this.look(dx, dy, event.pointerType === 'touch');
  };

  private readonly pointerUp = (event: PointerEvent) => {
    if (this.dragging !== event.pointerId) return;
    this.dragging = -1;
    if (this.dragDistance < 8 && this.mode === 'playing') this.act();
  };

  private readonly pointerCancel = (event: PointerEvent) => { if (this.dragging === event.pointerId) this.dragging = -1; };

  private canWalk(x: number, z: number, radius: number) {
    if (this.indoors) {
      if (x < -4.6 + radius || x > 4.6 - radius || z > 5.78 - radius || z < -7.56 + radius) return false;
      if (x > 2.22 - radius && z < -3.87 + radius) return false;
      return Math.hypot(x - FOYER.treeX, z - FOYER.treeZ) > 0.91 + radius;
    }
    if (x < -48.5 + radius || x > 46.5 - radius || z > 47.9 - radius || z < -49 + radius) return false;
    for (const body of this.world.colliders) {
      const dx = x - body.x;
      const dz = z - body.z;
      const r = Math.max(body.w, body.d) * 1.43 + radius;
      if (Math.abs(dx) > r || Math.abs(dz) > r) continue;
      const u = Math.abs(dx * body.cos - dz * body.sin);
      const v = Math.abs(dx * body.sin + dz * body.cos);
      const bu = Math.max(0, u - body.w);
      const bv = Math.max(0, v - body.d);
      if (bu * bu + bv * bv < radius * radius) return false;
    }
    return true;
  }

  private target(): Target | null {
    const { x, z, yaw } = this.player;
    const forwardX = -Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    if (this.indoors) {
      const d = Math.hypot(x - FOYER.treeX, z - FOYER.treeZ);
      return d < 3.58 && this.hung < ALL ? { prompt: { type: 'hang', text: 'Повесить игрушку' } } : null;
    }
    if (Math.hypot(x - ENTRANCE.x, z - ENTRANCE.z) < 3.05) {
      return { prompt: { type: 'door', text: this.collected.size === ALL ? 'Войти в подъезд' : 'Проверить дверь' } };
    }
    let best = 4;
    let choice: Target | null = null;
    for (let i = 0; i < ALL; i++) {
      if (this.collected.has(i)) continue;
      const item = ITEMS[i];
      const dx = item.x - x;
      const dz = item.z - z;
      const d = Math.hypot(dx, dz);
      if (d > (i === 0 ? 3.86 : 3.02) || d > best || (d > 1.34 && (forwardX * dx + forwardZ * dz) / d < 0.36)) continue;
      best = d;
      choice = { prompt: { type: 'take', text: i === 0 ? 'Подобрать алый шар' : `Подобрать: ${item.name.toLowerCase()}` }, index: i };
    }
    return choice;
  }

  act() {
    if (this.mode !== 'playing' || this.seconds < this.nextAction) return;
    const target = this.target();
    if (!target) return;
    this.nextAction = this.seconds + 0.22;
    if (target.prompt.type === 'take' && target.index !== undefined) {
      const index = target.index;
      const item = ITEMS[index];
      const garland = item.kind === 'garland';
      const points = garland ? 150 : 100;
      this.points += points;
      this.order.push(index);
      this.collected.add(index);
      this.world.items[index].group.visible = false;
      this.shake = garland ? 0.49 : 0.37;
      this.sparks.burst(item.x, item.y, item.z, item.color, garland ? 39 : 31);
      this.audio.collect(garland);
      this.onEvent({ type: 'pickup', item, points });
      if (this.collected.size === 1) this.onEvent({ type: 'hint', text: 'Первая! Погладь меня, если нужно подсказать, куда дальше.' });
      if (this.collected.size === ALL) this.onEvent({ type: 'hint', text: 'Все 13! Тёплая дверь в дальнем доме. Подъезд 02.' });
    } else if (target.prompt.type === 'door') {
      if (this.collected.size < ALL) {
        this.onEvent({ type: 'hint', text: 'Это наш подъезд. Вернёмся, когда соберём все игрушки.' });
      } else this.enter();
    } else if (target.prompt.type === 'hang') this.decorate();
    this.publish(true);
  }

  private enter() {
    this.indoors = true;
    this.lantern = false;
    this.light.intensity = 0;
    this.light.visible = false;
    this.audio.room(0.14);
    this.audio.door();
    this.sparks.clear();
    this.foyer.scene.add(this.world.cat.group, this.sparks.cloud);
    this.world.cat.group.position.set(0.96, 0, FOYER.z - 2.83);
    Object.assign(this.player, { x: FOYER.x, z: FOYER.z, vx: 0, vz: 0, yaw: 0, pitch: -0.03 });
    this.onEvent({ type: 'enter' });
    this.onEvent({ type: 'hint', text: 'Вот она. Подойди к ёлке и повесь всё, что мы нашли.' });
  }

  private decorate() {
    const index = this.order[this.hung];
    if (index === undefined) return;
    const item = ITEMS[index];
    const mesh = this.foyer.hung[index];
    mesh.visible = true;
    mesh.scale.setScalar(0.03);
    this.animator.push({ index, at: this.seconds });
    this.hung++;
    this.points += 20;
    this.shake = 0.22;
    this.audio.hang(this.hung - 1);
    this.sparks.burst(mesh.position.x, index === 4 || index === 8 ? 1.61 : mesh.position.y, mesh.position.z + 0.22, item.color, 21, 0.64);
    this.onEvent({ type: 'hang', item });
    if (this.hung === ALL) this.finish(true);
  }

  private finish(won: boolean) {
    if (this.mode !== 'playing') return;
    if (won) {
      this.points += 500 + Math.floor(this.remaining) * 2;
      this.foyer.topper.visible = true;
      this.shake = 0.43;
      for (let i = 0; i < 6; i++) this.sparks.burst(FOYER.treeX + (i - 2.5) * 0.51, 1.7 + i * 0.23, FOYER.treeZ + 0.73, ITEMS[i].color, 28, 0.91);
    }
    this.audio.finish(won);
    this.resetInputs();
    this.release();
    this.mode = 'outro';
    const { x, z, yaw, pitch } = this.player;
    this.ending = { time: this.seconds + (won ? 1.55 : 0.58), result: { won, score: this.points, collected: this.collected.size, hung: this.hung, elapsed: Math.floor(this.spent) }, x, z, yaw, pitch };
    this.publish(true);
  }

  private place() {
    const { x, z } = this.player;
    if (this.indoors) return 'Подъезд 02';
    if (z < -34) return 'Северный корпус';
    if (x < -16 && z < 13) return 'Старая парковка';
    if (x > 9 && z < 12 && z > -22) return 'Детская площадка';
    if (z > 25) return 'Въезд во двор';
    return 'Между домами';
  }

  private publish(force = false) {
    if (!force && this.seconds < this.nextView) return;
    this.nextView = this.seconds + 0.092;
    const previous = this.lastView;
    const relative = wrap(Math.atan2(this.player.x - ENTRANCE.x, this.player.z - ENTRANCE.z) - this.player.yaw);
    const view: GameView = {
      collected: this.collected.size,
      hung: this.hung,
      score: this.points,
      remaining: Math.ceil(this.remaining),
      indoors: this.indoors,
      prompt: this.mode === 'outro' ? null : this.target()?.prompt ?? null,
      place: this.place(),
      lantern: this.lantern,
      bearing: this.collected.size === ALL && !this.indoors ? Math.round(-relative * 180 / Math.PI / 6) * 6 : 0,
    };
    if (force || previous.score !== view.score || previous.remaining !== view.remaining || previous.prompt?.text !== view.prompt?.text || previous.place !== view.place || previous.bearing !== view.bearing) {
      this.lastView = view;
      this.onView(view);
    }
  }

  private walk(dt: number) {
    const p = this.player;
    const left = this.keys.has('ArrowLeft') ? 1 : 0;
    const right = this.keys.has('ArrowRight') ? 1 : 0;
    p.yaw = wrap(p.yaw + (left - right) * dt * 1.94);
    const forward = Number(this.keys.has('KeyW') || this.keys.has('ArrowUp')) - Number(this.keys.has('KeyS') || this.keys.has('ArrowDown')) + this.stickY;
    const side = Number(this.keys.has('KeyD')) - Number(this.keys.has('KeyA')) + this.stickX;
    const amount = Math.hypot(side, forward);
    const running = !this.indoors && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || Math.hypot(this.stickX, this.stickY) > 0.91);
    const speed = (this.indoors ? 3.75 : running ? 8.0 : 5.15) / Math.max(1, amount);
    const yawX = Math.sin(p.yaw);
    const yawZ = Math.cos(p.yaw);
    const ease = 1 - Math.exp(-dt * (amount > 0.025 ? 17 : 23));
    p.vx = approach(p.vx, (side * yawZ - forward * yawX) * speed, ease);
    p.vz = approach(p.vz, (-side * yawX - forward * yawZ) * speed, ease);
    const nx = p.x + p.vx * dt;
    const nz = p.z + p.vz * dt;
    if (this.canWalk(nx, p.z, 0.32)) p.x = nx;
    else p.vx *= 0.32;
    if (this.canWalk(p.x, nz, 0.32)) p.z = nz;
    else p.vz *= 0.32;
    const stride = Math.hypot(p.vx, p.vz);
    this.hike = approach(this.hike, Math.min(1.25, stride / 5.3), Math.min(1, dt * 13));
    this.bob += dt * (stride * 1.27 + 1.75);
    this.footTime += dt * stride;
    if (this.footTime >= (running ? 3.0 : 2.18)) {
      this.footTime = 0;
      this.audio.step(this.indoors, running);
    }
    if (this.indoors && (this.keys.has('KeyE') || this.keys.has('Space') || this.touchingAction)) this.act();
  }

  private actors(dt: number) {
    const p = this.player;
    const { cat, figures } = this.world;
    const position = cat.group.position;
    const dist = Math.hypot(p.x - position.x, p.z - position.z);
    const petting = this.seconds - this.catPetAt < 1.35;
    const hasMoved = Math.abs(p.vx) + Math.abs(p.vz) > 0.24;
    const ct = Math.cos(p.yaw);
    const st = Math.sin(p.yaw);
    const extra = petting ? 0.51 : 1.11;
    const lead = petting ? 2.47 : 3.08;
    const tx = p.x + ct * extra - st * lead;
    const tz = p.z - st * extra - ct * lead;
    const path = Math.hypot(tx - position.x, tz - position.z);
    let stepping = false;
    if (dist > 4.5 || (path > 0.41 && (petting || hasMoved))) {
      const step = Math.min(1, dt * (dist > 5 ? 6.5 : 4.1));
      const ax = (tx - position.x) * step;
      const az = (tz - position.z) * step;
      if (this.canWalk(position.x + ax, position.z, 0.13)) position.x += ax;
      if (this.canWalk(position.x, position.z + az, 0.13)) position.z += az;
      stepping = Math.abs(ax) + Math.abs(az) > 0.019;
      if (dist > 12 && this.canWalk(tx, tz, 0.13)) position.set(tx, 0, tz);
    }
    const angle = stepping && hasMoved && !petting ? Math.atan2(tx - position.x, tz - position.z) : Math.atan2(p.x - position.x, p.z - position.z);
    cat.group.rotation.y += wrap(angle - cat.group.rotation.y) * Math.min(1, dt * 9);
    const petProgress = clamp((this.seconds - this.catPetAt) / 1.35, 0, 1);
    cat.body.position.y = stepping ? Math.abs(Math.sin(this.seconds * 18)) * 0.043 : petting ? Math.sin(petProgress * Math.PI) * 0.066 : 0;
    cat.head.rotation.x = petting ? -Math.sin(petProgress * Math.PI) * 0.28 : -0.064 + Math.sin(this.seconds * 1.82) * 0.047;
    cat.head.rotation.z = petting ? Math.sin(petProgress * Math.PI) * 0.16 : Math.sin(this.seconds * 0.98) * 0.045;
    cat.tail.rotation.y = Math.sin(this.seconds * (petting ? 8.4 : 3.8)) * (petting ? 0.62 : 0.32);
    cat.feet.forEach((foot, i) => { foot.rotation.x = approach(foot.rotation.x, stepping ? Math.sin(this.seconds * 22 + ((i === 0 || i === 3) ? Math.PI : 0)) * 0.67 : 0, Math.min(1, dt * 18)); });
    if (this.indoors) return;

    figures.forEach((figure, index) => {
      let progress = (this.seconds * figure.speed + figure.phase) % figure.length;
      let segment = 0;
      while (progress > figure.lengths[segment]) progress -= figure.lengths[segment++];
      const [ax, az] = figure.points[segment];
      const [bx, bz] = figure.points[(segment + 1) % figure.points.length];
      const t = progress / figure.lengths[segment];
      const x = approach(ax, bx, t);
      const z = approach(az, bz, t);
      const range = Math.hypot(x - p.x, z - p.z);
      figure.group.visible = range < 65;
      if (!figure.group.visible) return;
      figure.group.position.set(x, 0, z);
      const yaw = Math.atan2(bx - ax, bz - az);
      figure.group.rotation.y += wrap(yaw - figure.group.rotation.y) * Math.min(1, dt * 5.2);
      const phase = this.seconds * (5.7 + figure.speed * 1.55) + index;
      const stride = Math.sin(phase) * 0.36;
      figure.top.position.y = Math.abs(Math.cos(phase)) * 0.031;
      figure.limbs[0].rotation.x = stride;
      figure.limbs[1].rotation.x = -stride * 0.57;
      figure.limbs[2].rotation.x = -stride;
      figure.limbs[3].rotation.x = stride * 0.57;
      if (this.seconds > this.windWait && range < 4.1) {
        this.windWait = this.seconds + 5.7;
        this.audio.near();
      }
    });
  }

  private requestFrame() {
    if (!this.raf) this.raf = requestAnimationFrame(this.frame);
  }

  private readonly frame = (now: number) => {
    this.raf = 0;
    if (this.mode === 'idle') return;
    const delta = this.last === 0 ? 0.016 : Math.max(0, (now - this.last) / 1000);
    this.last = now;
    const dt = clamp(delta, 0.001, 0.13);
    if (this.mode !== 'paused') {
      this.seconds += dt;
      if (this.mode === 'playing') {
        this.spent += Math.min(0.6, delta);
        if (!this.indoors) this.remaining = Math.max(0, this.remaining - Math.min(0.6, delta));
        if (this.remaining <= 0) this.finish(false);
        else {
          const steps = Math.ceil(dt / 0.04);
          for (let i = 0; i < steps && this.mode === 'playing'; i++) this.walk(dt / steps);
        }
      }
      this.actors(dt);
      this.sparks.update(dt);
      if (this.indoors) {
        this.animator = this.animator.filter(({ index, at }) => {
          const t = clamp((this.seconds - at) / 0.43, 0, 1);
          const scale = index === 4 || index === 8 ? 1 : 0.62;
          const pop = 1 + 2.3 * (t - 1) ** 3 + 1.3 * (t - 1) ** 2;
          this.foyer.hung[index].scale.setScalar(Math.max(0.03, pop) * scale);
          return t < 1;
        });
        this.foyer.bulb.intensity = 31 + this.hung * 1.46 + Math.sin(this.seconds * 3.2) * 1.02;
      } else {
        this.world.snow.material.uniforms.time.value = this.seconds;
        this.world.items.forEach(({ group, object, aura, gleam }, i) => {
          if (!group.visible) return;
          const dx = group.position.x - this.player.x;
          const dz = group.position.z - this.player.z;
          const distanceSq = dx * dx + dz * dz;
          object.visible = distanceSq < 27 ** 2;
          gleam.visible = distanceSq < 20 ** 2;
          aura.visible = distanceSq < 41 ** 2;
          if (!aura.visible) return;
          const phase = this.seconds + i * 0.74;
          group.position.y = ITEMS[i].y + Math.sin(phase * 2.45) * 0.105;
          object.rotation.y = phase * 1.18;
          aura.material.opacity = 0.37 + Math.sin(phase * 2.45) * 0.15;
          gleam.position.set(Math.sin(phase * 2.4) * 0.48, 0.24 + Math.sin(phase * 3.15) * 0.15, Math.cos(phase * 2.4) * 0.48);
          gleam.scale.y = 0.045 + Math.abs(Math.sin(phase * 3.8)) * 0.067;
        });
      }
      if (this.ending?.result.won) {
        const { time, x, z, yaw, pitch } = this.ending;
        const t = clamp(1 - (time - this.seconds) / 1.55, 0, 1);
        const glide = this.reduced ? 1 : t * t * (3 - 2 * t);
        this.player.x = approach(x, 0, glide);
        this.player.z = approach(z, 0.71, glide);
        this.player.yaw = yaw - wrap(yaw) * glide;
        this.player.pitch = approach(pitch, 0.047, glide);
      }
      if (this.ending && this.seconds >= this.ending.time) {
        const { result } = this.ending;
        this.ending = undefined;
        this.mode = 'paused';
        this.onEvent({ type: 'result', result });
      }
      if (this.mode === 'playing') this.publish();

      this.frameDebt = clamp(this.frameDebt + (delta > 0.024 ? Math.min(0.14, delta) : -dt * 1.68), 0, 1.6);
      const minimumQuality = this.software ? 0.43 : 0.5;
      if (this.frameDebt > 0.63 && now - this.lastQualityAt > 2200 && this.quality > minimumQuality) {
        this.quality = Math.max(minimumQuality, this.quality * (delta > 0.043 ? 0.76 : 0.87));
        this.frameDebt = 0;
        this.lastQualityAt = now;
        this.resize();
      }
      this.dirty = true;
    }
    if (this.mode !== 'paused') this.requestFrame();
    if (!this.dirty) return;
    this.dirty = false;
    const p = this.player;
    this.shake = Math.max(0, this.shake - dt * 1.85);
    const shake = this.reduced ? 0 : this.shake * 0.075;
    const hike = this.reduced ? 0 : this.hike * 0.034;
    this.camera.rotation.set(p.pitch + Math.sin(this.seconds * 49) * shake, p.yaw + Math.sin(this.seconds * 63) * shake, Math.sin(this.bob) * hike * 0.29, 'YXZ');
    this.camera.position.set(p.x + Math.sin(this.bob) * hike, 1.65 + Math.sin(this.bob * 2) * hike + Math.sin(this.seconds * 74) * shake, p.z);
    if (this.lantern && !this.indoors) {
      this.light.position.copy(this.camera.position);
      this.camera.getWorldDirection(this.direction);
      this.light.target.position.copy(this.camera.position).addScaledVector(this.direction, 12);
    }
    this.renderer.render(this.indoors ? this.foyer.scene : this.world.scene, this.camera);
  };

  dispose() {
    this.stop();
    this.resized.disconnect();
    document.removeEventListener('keydown', this.keydown);
    document.removeEventListener('keyup', this.keyup);
    document.removeEventListener('pointerlockchange', this.lockChange);
    document.removeEventListener('mousemove', this.mouseMove);
    document.removeEventListener('visibilitychange', this.visibility);
    window.removeEventListener('blur', this.blur);
    this.audio.dispose();
    const geometries = new Set<T.BufferGeometry>();
    const materials = new Set<T.Material>();
    const textures = new Set<T.Texture>();
    for (const scene of [this.world.scene, this.foyer.scene]) {
      scene.traverse((obj) => {
        if (obj instanceof T.Mesh || obj instanceof T.Points) geometries.add(obj.geometry);
        if (obj instanceof T.Mesh || obj instanceof T.Points || obj instanceof T.Sprite) {
          const arr = Array.isArray(obj.material) ? obj.material : [obj.material];
          arr.forEach((material: T.Material & { map?: T.Texture }) => {
            materials.add(material);
            if (material.map) textures.add(material.map);
          });
        }
        if (obj instanceof T.InstancedMesh) obj.dispose();
      });
    }
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    textures.forEach((texture) => texture.dispose());
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}