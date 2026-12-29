/**
 * The rack: servers, the modules that run in them, and the power strip on its side. Plain
 * three.js with no React in it. live.tsx loads this file once the page itself is ready.
 */
import {
  BoxGeometry, CanvasTexture, CatmullRomCurve3, CubicBezierCurve3, CylinderGeometry, DirectionalLight, ExtrudeGeometry, Fog, Group,
  HemisphereLight, InstancedMesh, MathUtils, Matrix4, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, NeutralToneMapping, Path, PCFShadowMap,
  PerspectiveCamera, PlaneGeometry, PMREMGenerator, Raycaster, Scene, ShadowMaterial, Shape, SphereGeometry, SRGBColorSpace,
  TubeGeometry, Vector2, Vector3, WebGLRenderer, type BufferGeometry, type Material, type Object3D,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { bay, block, CAMERA, heightOf, MODULE, outline, roomIn, ROW, shelfSpot, stack, STRIP, topOf } from "./layout.ts";
import { hostsOf, type ClusterBox, type ClusterPod } from "./model.ts";
import { Pace } from "./pace.ts";
import { schedule, type Placement } from "./scheduler.ts";

export type Look = "day" | "night";
/** Everything, or the id of one server. */
export type Subject = string;
export const EVERYTHING: Subject = "*";

/** What the pointer is on, and where on the canvas a label can go: above it, or below it when there's no room. */
export interface Pointed {
  /** "main" is the red switch on the power strip. */
  kind: "pod" | "box" | "main";
  id: string;
  x: number;
  above: number;
  below: number;
}

export interface StageOptions {
  boxes: ClusterBox[];
  pods: Omit<ClusterPod, "says">[];
  look: Look;
  /** What the page behind the canvas looks like. Whatever is far away fades into it. */
  backdrop: string;
  /** No idle movement and no flying, for people who asked their device for less motion. */
  still: boolean;
  /** Keeps going on a device that is too slow for it. */
  patient?: boolean;
  fonts: { text: string; display: string; marker: string };
  onPoint?: (pointed: Pointed | null) => void;
  onPick?: (kind: Pointed["kind"], id: string) => void;
  /** The scene has stopped for good: the graphics card gave up, or this device is too slow for it. */
  onLost?: (tooSlow: boolean) => void;
}

const LOOKS = {
  day: { frame: "#161b25", chassis: "#2a3140", hole: "#0a0d13", module: "#f4f6fb", key: 2.7, sky: 0.7, room: 0.62, shadow: 0.2, led: 0.9 },
  night: { frame: "#242c3b", chassis: "#3a4459", hole: "#07090e", module: "#dde4f1", key: 1.7, sky: 0.4, room: 0.5, shadow: 0.55, led: 2.6 },
} as const;

/** How far a server comes out on its rails. */
const DRAWER = 2.2;
/** How far a module stands out of its bay. */
const FACE = 0.055;
const CABLE = { pieces: 40, sides: 8, thick: 0.042 };
/** From where the camera looks at everything, and at one server that's pulled out. */
const VIEWS = { all: new Vector3(CAMERA.x, CAMERA.y, CAMERA.z).normalize(), one: new Vector3(0.36, 0.6, 1).normalize() };

/** A module on its way from one place to another. */
interface Flight {
  from: Vector3;
  time: number;
  length: number;
  roll: number;
}

interface Pod {
  data: StageOptions["pods"][number];
  root: Group;
  led: Mesh;
  flight: Flight | null;
  /** Pulled out a little, from 0 to 1, because somebody points at it or asked to see it. */
  out: number;
  calledAt: number;
  phase: number;
  /** Its place on top of the rack, for one no server has a bay for yet. */
  shelf: number;
}

interface Server {
  data: ClusterBox;
  root: Group;
  /** Everything that comes out when it's pulled. */
  drawer: Group;
  inside: Group | null;
  out: number;
  lights: MeshStandardMaterial;
  plug: Group;
  cable: Mesh;
  /** 0 is plugged in, 1 is pulled out. */
  pulled: number;
}

interface Shot {
  distance: number;
  at: Vector3;
  shift: Vector2;
  from: Vector3;
}

/** Cheap repeatable "randomness", so the same page always looks the same. */
const scatter = (n: number) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

export class ClusterScene {
  readonly #options: StageOptions;
  readonly #canvas: HTMLCanvasElement;
  readonly #renderer: WebGLRenderer;
  readonly #scene = new Scene();
  readonly #camera = new PerspectiveCamera(CAMERA.angle, 1, 0.5, 140);
  readonly #sun = new DirectionalLight("#ffffff", 1);
  readonly #sky = new HemisphereLight("#ffffff", "#c9d3e6", 0.5);
  readonly #floor = new Mesh(new PlaneGeometry(80, 80), new ShadowMaterial());
  readonly #fog = new Fog("#ffffff", 100, 200);

  readonly #frame = new MeshPhysicalMaterial({ roughness: 0.5, metalness: 0.35, clearcoat: 0.2 });
  readonly #chassis = new MeshPhysicalMaterial({ roughness: 0.46, metalness: 0.3, clearcoat: 0.25, clearcoatRoughness: 0.4 });
  readonly #hole = new MeshStandardMaterial({ roughness: 0.95 });
  readonly #casing = new MeshPhysicalMaterial({ roughness: 0.4, clearcoat: 0.35, clearcoatRoughness: 0.4 });
  readonly #steel = new MeshStandardMaterial({ color: "#b9c1cf", metalness: 0.75, roughness: 0.35 });
  readonly #mainSwitch = new MeshStandardMaterial({ color: "#c4141c", emissive: "#ff1a22", roughness: 0.42 });
  readonly #plastics = new Map<string, MeshPhysicalMaterial>();
  /** What the little light on a module can say. */
  readonly #leds = {
    on: new MeshStandardMaterial({ color: "#1fbf66", emissive: "#0fd45f" }),
    busy: new MeshStandardMaterial({ color: "#176b3c", emissive: "#0fd45f" }),
    waiting: new MeshStandardMaterial({ color: "#f5a524", emissive: "#ff9d0a" }),
    off: new MeshStandardMaterial({ color: "#3a4150", roughness: 0.6 }),
  };

  readonly #servers: Server[] = [];
  readonly #pods: Pod[] = [];
  readonly #rocker = new Mesh(new RoundedBoxGeometry(0.24, 0.36, 0.12, 4, 0.045), this.#mainSwitch);
  readonly #top: number;
  readonly #raycaster = new Raycaster();
  readonly #observer: ResizeObserver;
  readonly #visibility: IntersectionObserver;
  readonly #trash: { dispose(): void }[] = [];
  #grille: MeshStandardMaterial | null = null;
  #placements = new Map<string, Placement>();
  #unplugged: ReadonlySet<string> = new Set();
  #pointer: Vector2 | null = null;
  #pointedAt = -Infinity;
  #pointed: Pointed | null = null;
  /** What the mouse pressed last, and where it was at the time. */
  #pressed: { thing: Pointed; x: number; y: number } | null = null;
  readonly #slot: () => DOMRect;
  #subject: Subject = EVERYTHING;
  #shot: Shot | null = null;
  #wanted: Shot | null = null;
  /** How much of the rest has faded away, from 0 to 1, because one server has the stage to itself. */
  #haze = 0;
  /** The camera leans towards the pointer a little. */
  readonly #lean = new Vector2();
  #size = new Vector2(1, 1);
  #time = 0;
  #last = 0;
  #frameId = 0;
  #busyUntil = 2;
  #onScreen = true;
  readonly #pace = new Pace();
  #called = 0;
  #calls = 0;
  /** At most so many dots for each point on the page. Goes down on devices that can't keep up. */
  #sharpness = 2;
  #gone = false;
  #prepared = false;
  #ledStrength = 2;

  /** The graphics card needs a moment to prepare. It does so in the background, so the page keeps answering. */
  readonly ready: Promise<void>;

  /** `slot` is the empty place in the page's layout where the scene should appear. */
  constructor(canvas: HTMLCanvasElement, slot: () => DOMRect, options: StageOptions) {
    this.#canvas = canvas;
    this.#slot = slot;
    this.#options = options;
    this.#top = topOf(options.boxes.map((box) => box.rows));
    this.#renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    this.#renderer.shadowMap.enabled = true;
    this.#renderer.shadowMap.type = PCFShadowMap;
    this.#renderer.shadowMap.autoUpdate = false;
    this.#renderer.toneMapping = NeutralToneMapping;

    const studio = new PMREMGenerator(this.#renderer);
    const room = studio.fromScene(new RoomEnvironment(), 0.04);
    this.#scene.environment = room.texture;
    studio.dispose();
    this.#trash.push(room);
    this.#scene.fog = this.#fog;

    this.#sun.position.set(-4.5, 9.5, 8);
    this.#sun.castShadow = true;
    Object.assign(this.#sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 30 });
    this.#sun.shadow.mapSize.set(2048, 2048);
    this.#sun.shadow.radius = 4;
    this.#sun.shadow.bias = -0.0004;
    this.#sun.shadow.normalBias = 0.02;
    this.#floor.rotation.x = -Math.PI / 2;
    this.#floor.receiveShadow = true;
    this.#scene.add(this.#sun, this.#sky, this.#floor);

    this.#build();
    this.#settle();
    this.setLook(options.look, options.backdrop);

    canvas.addEventListener("webglcontextlost", this.#lost);
    canvas.addEventListener("pointermove", this.#move);
    canvas.addEventListener("pointerleave", this.#leave);
    canvas.addEventListener("click", this.#click);
    this.#observer = new ResizeObserver(() => this.resize());
    this.#observer.observe(canvas);
    this.#visibility = new IntersectionObserver(([entry]) => {
      this.#onScreen = entry!.isIntersecting;
      this.#wake();
    });
    this.#visibility.observe(canvas);
    document.addEventListener("visibilitychange", this.#wake);
    this.resize();
    const background = this.#renderer.extensions.has("KHR_parallel_shader_compile");
    this.ready = (background ? this.#renderer.compileAsync(this.#scene, this.#camera) : Promise.resolve()).then(() => {
      this.#prepared = true;
      this.#wake();
    });
  }

  // ---------------------------------------------------------------- what the page can ask for

  /** Pulls and pushes plugs to match, and sends modules wherever they now have to run. */
  setUnplugged(unplugged: ReadonlySet<string>) {
    this.#unplugged = unplugged;
    const next = schedule(this.#tenants(), hostsOf(this.#options.boxes), unplugged, this.#placements);
    for (const server of this.#servers) this.#light(server);
    this.#lightMain();
    let order = 0;
    for (const pod of this.#pods) {
      const from = this.#placements.get(pod.data.id);
      const to = next.get(pod.data.id);
      if (!to || (from?.box === to.box && from.seat === to.seat)) continue;
      this.#send(pod, 0.1 + order++ * 0.06);
    }
    this.#placements = next;
    this.#busyUntil = this.#time + 2.4 + order * 0.06;
    if (this.#options.still) this.#settle();
    this.#wake();
  }

  setLook(look: Look, backdrop: string) {
    const l = LOOKS[look];
    this.#frame.color.set(l.frame);
    this.#chassis.color.set(l.chassis);
    this.#hole.color.set(l.hole);
    this.#casing.color.set(l.module);
    this.#sun.intensity = l.key;
    this.#sky.intensity = l.sky;
    this.#scene.environmentIntensity = l.room;
    this.#fog.color.set(backdrop);
    (this.#floor.material as ShadowMaterial).opacity = l.shadow;
    this.#ledStrength = l.led;
    this.#leds.on.emissiveIntensity = l.led;
    this.#leds.busy.emissiveIntensity = l.led * 0.12;
    this.#leds.waiting.emissiveIntensity = l.led * 0.8;
    for (const server of this.#servers) this.#light(server);
    this.#lightMain();
    this.#busyUntil = Math.max(this.#busyUntil, this.#time + 0.2);
    this.#wake();
  }

  setBackdrop(color: string) {
    this.#fog.color.set(color);
    this.#wake();
  }

  /** Points the camera at everything, or at one server, which then slides out of the rack. */
  focus(subject: Subject, atOnce = this.#options.still) {
    if (subject === this.#subject) return;
    this.#subject = subject;
    this.#pressed = null;
    const server = this.#servers.find(({ data }) => data.id === subject);
    if (server && !server.inside) this.#fill(server);
    if (atOnce) this.#shot = null;
    this.#aim();
    if (atOnce) this.#settle();
    this.#busyUntil = Math.max(this.#busyUntil, this.#time + 1.8);
    this.#wake();
  }

  /** Slides one module out for a moment, for example when its name is pressed in a list. */
  cheer(id: string) {
    const pod = this.#pods.find((p) => p.data.id === id);
    if (!pod || this.#options.still) return;
    pod.calledAt = this.#time;
    this.#busyUntil = Math.max(this.#busyUntil, this.#time + 1.8);
    this.#wake();
  }

  resize() {
    const { clientWidth: width, clientHeight: height } = this.#canvas;
    if (!width || !height) return;
    this.#size.set(width, height);
    this.#renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.#sharpness));
    this.#renderer.setSize(width, height, false);
    this.#camera.aspect = width / height;
    this.#shot = null;
    this.#aim();
    this.#busyUntil = Math.max(this.#busyUntil, this.#time + 0.2);
    this.#wake();
  }

  /** Draws one finished picture, for the still images made during the build. */
  snapshot() {
    this.#advance(0);
    this.#renderer.render(this.#scene, this.#camera);
  }

  dispose() {
    this.#gone = true;
    cancelAnimationFrame(this.#frameId);
    this.#observer.disconnect();
    this.#visibility.disconnect();
    document.removeEventListener("visibilitychange", this.#wake);
    this.#canvas.removeEventListener("webglcontextlost", this.#lost);
    this.#canvas.removeEventListener("pointermove", this.#move);
    this.#canvas.removeEventListener("pointerleave", this.#leave);
    this.#canvas.removeEventListener("click", this.#click);
    this.#scene.traverse((object) => {
      const mesh = object as Mesh;
      mesh.geometry?.dispose();
      for (const material of [mesh.material ?? []].flat()) material.dispose();
    });
    for (const thing of this.#trash) thing.dispose();
    this.#renderer.dispose();
    // Browsers allow a handful of these at a time, and are slow to notice one isn't used any more.
    this.#renderer.forceContextLoss();
  }

  // ---------------------------------------------------------------- building the rack

  #tenants = () => this.#pods.flatMap(({ data }) => (data.home ? [{ id: data.id, home: data.home }] : []));

  #build() {
    const { boxes, pods } = this.#options;
    this.#buildFrame();
    const bottoms = stack(boxes.map((box) => box.rows));
    const plates = new Map<number, BufferGeometry>();
    boxes.forEach((data, i) => {
      if (!plates.has(data.rows)) plates.set(data.rows, frontPlate(data.rows));
      this.#buildServer(data, bottoms[i]!, plates.get(data.rows)!);
    });
    this.#buildStrip();
    this.#buildPods(pods);
    this.#placements = schedule(this.#tenants(), hostsOf(boxes), this.#unplugged);
  }

  #buildFrame() {
    const top = this.#top;
    const side = ROW.width / 2 + 0.14;
    const back = -ROW.depth - 0.05;
    const add = (shape: BufferGeometry, x: number, y: number, z: number) => {
      const mesh = solid(new Mesh(shape, this.#frame));
      mesh.position.set(x, y, z);
      this.#scene.add(mesh);
    };
    const post = new RoundedBoxGeometry(0.19, top, 0.2, 3, 0.03);
    for (const x of [-side, side]) for (const z of [-0.07, back]) add(post, x, top / 2 + 0.1, z);
    const plate = new RoundedBoxGeometry(ROW.width + 0.56, 0.13, ROW.depth + 0.36, 4, 0.05);
    add(plate, 0, top + 0.055, (back - 0.07) / 2);
    add(plate, 0, 0.2, (back - 0.07) / 2);
    // The side we can see, with the slits every rack has there.
    add(new BoxGeometry(0.03, top - 0.2, ROW.depth - 0.1), side + 0.02, top / 2 + 0.1, back / 2);
    const slits = new InstancedMesh(new BoxGeometry(0.02, 0.05, 0.5), this.#hole, 24);
    const matrix = new Matrix4();
    for (let i = 0; i < 24; i++) slits.setMatrixAt(i, matrix.setPosition(side + 0.04, top * 0.3 + (i % 8) * top * 0.075, back * (0.25 + Math.floor(i / 8) * 0.25)));
    this.#scene.add(slits);
    const foot = new CylinderGeometry(0.13, 0.13, 0.14, 20);
    for (const x of [-side + 0.1, side - 0.1]) for (const z of [-0.2, back + 0.15]) add(foot, x, 0.07, z);
    // The square holes that everything in a rack is screwed into.
    const each = Math.floor((top - 0.3) / (ROW.height / 3));
    const holes = new InstancedMesh(new BoxGeometry(0.055, 0.055, 0.02), this.#hole, each * 2);
    for (let i = 0; i < each * 2; i++) holes.setMatrixAt(i, matrix.setPosition(i % 2 ? side : -side, 0.36 + Math.floor(i / 2) * (ROW.height / 3), 0.031));
    this.#scene.add(holes);
    // Without this you'd look through the gaps between the servers, at the backs of the modules.
    const dark = new Mesh(new PlaneGeometry(side * 2, top), this.#hole);
    dark.position.set(0, top / 2 + 0.1, -0.13);
    this.#scene.add(dark);
  }

  #buildServer(data: ClusterBox, bottom: number, plate: BufferGeometry) {
    const root = new Group();
    const drawer = new Group();
    root.position.y = bottom;
    root.add(drawer);
    this.#scene.add(root);
    const height = heightOf(data.rows);
    const add = <T extends Object3D>(thing: T, x: number, y: number, z: number): T => {
      thing.position.set(x, y, z);
      drawer.add(thing);
      return thing;
    };

    add(solid(new Mesh(plate, this.#chassis)), 0, 0, -0.085);
    // An open tray behind the front. You can see into it once it's pulled out.
    const [wide, deep] = [ROW.width - 0.34, ROW.depth];
    add(solid(new Mesh(new BoxGeometry(wide, 0.04, deep), this.#chassis)), 0, 0.03, -deep / 2 - 0.09);
    const wall = new BoxGeometry(0.04, height - 0.05, deep);
    for (const x of [-1, 1]) add(solid(new Mesh(wall, this.#chassis)), (x * wide) / 2, height / 2, -deep / 2 - 0.09);
    add(solid(new Mesh(new BoxGeometry(wide, height - 0.05, 0.04), this.#chassis)), 0, height / 2, -deep - 0.07);

    // What closes a bay with nothing in it.
    const room = roomIn(data.rows);
    const grilles = new InstancedMesh(new PlaneGeometry(MODULE.width + 0.05, MODULE.height + 0.05), (this.#grille ??= this.#mesh()), room);
    const matrix = new Matrix4();
    for (let i = 0; i < room; i++) {
      const { x, y } = bay(data.rows, i);
      grilles.setMatrixAt(i, matrix.setPosition(x, y, -0.1));
    }
    drawer.add(grilles);

    const grip = new RoundedBoxGeometry(0.06, height * 0.7, 0.07, 3, 0.028);
    const stub = new BoxGeometry(0.045, 0.045, 0.13);
    for (const x of [-1, 1]) {
      add(solid(new Mesh(grip, this.#steel)), x * (ROW.width / 2 - 0.075), height / 2, 0.13);
      for (const y of [-1, 1]) add(new Mesh(stub, this.#steel), x * (ROW.width / 2 - 0.075), height / 2 + y * height * 0.28, 0.06);
    }

    const lights = new MeshStandardMaterial();
    const bulb = new SphereGeometry(0.026, 14, 10);
    const line = height - ROW.height / 2 + (data.tape && data.rows === 1 ? 0.085 : 0);
    for (const y of [-0.045, 0.045]) add(new Mesh(bulb, lights), -ROW.width / 2 + 0.2, line + y, 0.012);
    const name = this.#print(data.label, { width: 0.8, height: 0.2, ink: "#ffffff", font: `750 84px ${this.#options.fonts.display}`, left: true });
    add(name, -ROW.width / 2 + 0.29 + 0.4, line, 0.018);
    if (data.tape) {
      const single = data.rows === 1;
      const tape = this.#print(data.tape.toUpperCase(), { width: 0.88, height: single ? 0.17 : 0.4, paper: "#e9e6dc", ink: "#10131a", font: `400 ${single ? 76 : 88}px ${this.#options.fonts.marker}` });
      add(tape, -ROW.width / 2 + 0.62, single ? line - 0.185 : line - 0.4, 0.02);
      tape.rotation.z = single ? 0.012 : 0.04;
    }

    this.#mark(root, "box", data.id);
    this.#servers.push({ data, root, drawer, inside: null, out: 0, lights, plug: new Group(), cable: new Mesh(), pulled: 0 });
  }

  /** The fine mesh in front of an empty bay, drawn once and used for all of them. */
  #mesh(): MeshStandardMaterial {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [412, 160];
    const pen = canvas.getContext("2d")!;
    pen.fillStyle = "#2b3342";
    pen.fillRect(0, 0, 412, 160);
    pen.fillStyle = "#05070b";
    for (let row = 0; row < 12; row++) {
      for (let x = row % 2 ? 6 : 13; x < 412; x += 14) {
        pen.beginPath();
        pen.arc(x, 6 + row * 13.4, 4.9, 0, Math.PI * 2);
        pen.fill();
      }
    }
    return new MeshStandardMaterial({ map: this.#picture(canvas), roughness: 0.7 });
  }

  /** What's in a server depends on the job. Only built for one that comes out, because nobody can see it before. */
  #fill(server: Server) {
    const inside = new Group();
    const { area, rows } = server.data;
    const tall = heightOf(rows) - 0.12;
    const board = new MeshStandardMaterial({ color: area === "networking" ? "#17324a" : area === "ai" ? "#123a38" : "#1a2c46", roughness: 0.7 });
    const dark = this.#hole;
    const handle = this.#plastic(server.data.color);
    const add = (shape: BufferGeometry, material: Material, x: number, y: number, z: number) => {
      const mesh = solid(new Mesh(shape, material));
      mesh.position.set(x, y, z);
      inside.add(mesh);
    };
    const row = (count: number, shape: BufferGeometry, material: Material, place: (i: number) => [number, number, number]) => {
      const many = new InstancedMesh(shape, material, count);
      const matrix = new Matrix4();
      for (let i = 0; i < count; i++) many.setMatrixAt(i, matrix.setPosition(...place(i)));
      many.castShadow = many.receiveShadow = true;
      inside.add(many);
    };
    /** A block of metal with fins, which is what sits on everything that gets hot. */
    const cooler = (x: number, z: number, width: number, depth: number) => {
      const fins = Math.round(width / 0.062);
      add(new BoxGeometry(width, tall * 0.2, depth), this.#steel, x, 0.06 + tall * 0.1, z);
      row(fins, new BoxGeometry(0.02, tall * 0.8, depth), this.#steel, (i) => [x - width / 2 + (i + 0.5) * (width / fins), 0.06 + tall * 0.5, z]);
    };

    add(new BoxGeometry(ROW.width - 0.46, 0.02, ROW.depth - 0.9), board, 0, 0.062, -ROW.depth / 2 - 0.45);
    if (area === "ai") {
      // Eight graphics cards side by side.
      row(8, new RoundedBoxGeometry(0.5, tall, 1.55, 3, 0.04), dark, (i) => [-2.24 + i * 0.64, 0.06 + tall / 2, -1.85]);
      row(8, new BoxGeometry(0.1, 0.012, 1.4), handle, (i) => [-2.24 + i * 0.64, 0.068 + tall, -1.85]);
      row(16, new BoxGeometry(0.3, 0.012, 0.03), this.#steel, (i) => [-2.24 + (i % 8) * 0.64, 0.07 + tall, i < 8 ? -1.2 : -2.5]);
    } else if (area === "networking") {
      cooler(0, -1.7, 1.5, 1.05);
      row(14, new RoundedBoxGeometry(0.28, tall * 0.5, 0.42, 2, 0.02), this.#steel, (i) => [-2.3 + i * 0.354, 0.06 + tall * 0.25, -0.92]);
      row(10, new BoxGeometry(0.2, 0.05, 0.2), dark, (i) => [i < 5 ? -1.9 + (i % 2) * 0.55 : 1.35 + (i % 2) * 0.55, 0.09, -1.35 - (i % 5) * 0.3]);
    } else {
      for (const x of [-1.15, 1.15]) {
        cooler(x, -1.95, 0.95, 0.85);
        row(8, new BoxGeometry(0.035, tall * 0.72, 0.95), dark, (i) => [x + (i < 4 ? -0.58 - i * 0.085 : 0.58 + (i - 4) * 0.085), 0.06 + tall * 0.36, -1.95]);
        row(8, new BoxGeometry(0.036, 0.012, 0.95), handle, (i) => [x + (i < 4 ? -0.58 - i * 0.085 : 0.58 + (i - 4) * 0.085), 0.068 + tall * 0.72, -1.95]);
      }
      row(6, new RoundedBoxGeometry(0.74, tall * 0.92, 0.24, 3, 0.03), dark, (i) => [-2.1 + i * 0.84, 0.06 + tall * 0.46, -1.05]);
      row(6, new BoxGeometry(0.16, 0.02, 0.1), handle, (i) => [-2.1 + i * 0.84, 0.075 + tall * 0.92, -1.05]);
    }
    server.inside = inside;
    server.drawer.add(inside);
    this.#mark(inside, "box", server.data.id);
  }

  #buildStrip() {
    const height = this.#top + 0.5;
    const front = STRIP.z + 0.14;
    const bar = solid(new Mesh(new RoundedBoxGeometry(STRIP.width, height, 0.28, 4, 0.07), this.#chassis));
    bar.position.set(STRIP.x, height / 2 + 0.1, STRIP.z);
    this.#scene.add(bar);
    const arm = new BoxGeometry(0.4, 0.09, 0.1);
    for (const y of [0.7, this.#top - 0.5]) {
      const bracket = new Mesh(arm, this.#frame);
      bracket.position.set(STRIP.x - 0.35, y, STRIP.z);
      this.#scene.add(bracket);
    }

    const setting = new Mesh(new RoundedBoxGeometry(0.31, 0.44, 0.04, 3, 0.02), this.#hole);
    setting.position.set(STRIP.x, this.#top + 0.28, front);
    this.#rocker.position.set(STRIP.x, this.#top + 0.28, front + 0.03);
    this.#rocker.castShadow = true;
    // The switch is small, so a bit of air around it counts as the switch too.
    const around = new Mesh(new BoxGeometry(0.56, 0.62, 0.4), this.#mainSwitch);
    around.position.copy(this.#rocker.position);
    around.visible = false;
    this.#scene.add(setting, this.#rocker, around);
    for (const part of [this.#rocker, around]) this.#mark(part, "main", "main");

    const socket = new RoundedBoxGeometry(0.26, 0.24, 0.03, 3, 0.015);
    const head = new RoundedBoxGeometry(0.21, 0.19, 0.2, 4, 0.05);
    const neck = new CylinderGeometry(0.044, 0.062, 0.11, 16);
    const pin = new CylinderGeometry(0.018, 0.018, 0.16, 8);
    for (const server of this.#servers) {
      const hole = new Mesh(socket, this.#hole);
      hole.position.set(STRIP.x, this.#socketOf(server), front);
      const plastic = this.#plastic(server.data.color);
      const grip = solid(new Mesh(head, plastic));
      grip.position.z = 0.13;
      const tail = solid(new Mesh(neck, plastic));
      tail.position.set(0, -0.14, 0.13);
      const pins = [-0.055, 0.055].map((x) => {
        const mesh = new Mesh(pin, this.#steel);
        mesh.position.set(x, 0, -0.03);
        mesh.rotation.x = Math.PI / 2;
        return mesh;
      });
      server.plug.add(grip, tail, ...pins);
      server.cable.material = plastic;
      server.cable.castShadow = true;
      this.#scene.add(hole, server.plug, server.cable);
      this.#mark(server.plug, "box", server.data.id);
      this.#mark(server.cable, "box", server.data.id);
    }
  }

  #buildPods(pods: StageOptions["pods"]) {
    const casing = new RoundedBoxGeometry(MODULE.width, MODULE.height, MODULE.depth, 3, 0.04);
    casing.translate(0, 0, -MODULE.depth / 2);
    const latch = new RoundedBoxGeometry(0.1, MODULE.height * 0.8, 0.09, 3, 0.03);
    const bulb = new SphereGeometry(0.022, 12, 8);
    const names = this.#printNames(pods);
    let shelf = 0;
    pods.forEach((data, index) => {
      const root = new Group();
      const clip = solid(new Mesh(latch, this.#plastic(data.color)));
      clip.position.set(-MODULE.width / 2 + 0.085, 0, 0.012);
      const led = new Mesh(bulb, this.#leds.on);
      led.position.set(MODULE.width / 2 - 0.075, 0, 0.002);
      root.add(solid(new Mesh(casing, this.#casing)), clip, new Mesh(names.shapes[index]!, names.ink), led);
      if (data.learning) led.visible = false;
      this.#scene.add(root);
      this.#mark(root, "pod", data.id);
      this.#pods.push({ data, root, led, flight: null, out: 0, calledAt: -Infinity, phase: scatter(index + 1) * 10, shelf: data.home ? -1 : shelf++ });
    });
  }

  #plastic(color: string): MeshPhysicalMaterial {
    let plastic = this.#plastics.get(color);
    if (!plastic) {
      plastic = new MeshPhysicalMaterial({ color, roughness: 0.36, clearcoat: 0.4 });
      this.#plastics.set(color, plastic);
    }
    return plastic;
  }

  #picture(canvas: HTMLCanvasElement): CanvasTexture {
    const picture = new CanvasTexture(canvas);
    picture.colorSpace = SRGBColorSpace;
    picture.anisotropy = 8;
    this.#trash.push(picture);
    return picture;
  }

  /** One line of text, drawn on a small canvas and used as a picture. */
  #print(text: string, o: { width: number; height: number; paper?: string; ink: string; font: string; left?: boolean }): Mesh {
    const canvas = document.createElement("canvas");
    const { width: w, height: h } = Object.assign(canvas, { width: Math.round(o.width * 460), height: Math.round(o.height * 460) });
    const pen = canvas.getContext("2d")!;
    if (o.paper) {
      // Tape, torn off by hand at both ends.
      pen.fillStyle = o.paper;
      pen.beginPath();
      pen.moveTo(4, 3);
      pen.lineTo(w - 4, 3);
      for (let y = 3; y < h - 3; y += 7) pen.lineTo(w - 3 - scatter(y) * 9, y);
      pen.lineTo(w - 4, h - 3);
      pen.lineTo(4, h - 3);
      for (let y = h - 3; y > 3; y -= 7) pen.lineTo(3 + scatter(y + 5) * 9, y);
      pen.fill();
    }
    pen.fillStyle = o.ink;
    pen.textAlign = o.left ? "left" : "center";
    pen.textBaseline = "middle";
    // As many lines as the paper is tall enough for.
    pen.font = o.font;
    const lines = o.height > 0.3 ? halves(pen, text) : [text];
    const longest = lines.reduce((a, b) => (pen.measureText(b).width > pen.measureText(a).width ? b : a));
    pen.font = fitting(pen, o.font, longest, w * (o.left ? 0.98 : 0.84), (h * 0.82) / lines.length);
    const step = Number(pen.font.match(/([\d.]+)px/)![1]) * 1.02;
    lines.forEach((line, i) => pen.fillText(line, o.left ? 2 : w / 2, h / 2 + 3 + (i - (lines.length - 1) / 2) * step));
    return new Mesh(new PlaneGeometry(o.width, o.height), new MeshStandardMaterial({ map: this.#picture(canvas), transparent: true, roughness: 0.8 }));
  }

  /** The names of all modules on one sheet, so the graphics card has one picture to keep and not forty. */
  #printNames(pods: StageOptions["pods"]): { ink: MeshStandardMaterial; shapes: BufferGeometry[] } {
    const [across, w, h] = [4, 400, 144];
    const down = Math.max(1, Math.ceil(pods.length / across));
    const canvas = Object.assign(document.createElement("canvas"), { width: across * w, height: down * h });
    const pen = canvas.getContext("2d")!;
    pen.textBaseline = "middle";
    const [left, wide] = [68, 274];

    const shapes = pods.map((pod, i) => {
      const [x, y] = [(i % across) * w, Math.floor(i / across) * h];
      const room = pod.learning ? wide - 44 : wide;
      pen.fillStyle = "#10151f";
      pen.textAlign = "left";
      const font = `620 47px ${this.#options.fonts.text}`;
      pen.font = font;
      const lines = pen.measureText(pod.name).width > room * 1.08 ? halves(pen, pod.name) : [pod.name];
      const longest = lines.reduce((a, b) => (pen.measureText(b).width > pen.measureText(a).width ? b : a));
      pen.font = fitting(pen, lines.length > 1 ? font.replace("47px", "41px") : font, longest, room, 90);
      lines.forEach((line, n) => pen.fillText(line, x + left, y + h / 2 + 2 + (n - (lines.length - 1) / 2) * 46));
      if (pod.learning) {
        // The plate a learner driver has on the car.
        pen.fillStyle = "#ffffff";
        pen.strokeStyle = "#c3cad8";
        pen.lineWidth = 3;
        pen.beginPath();
        pen.roundRect(x + w - 84, y + h / 2 - 32, 62, 62, 8);
        pen.fill();
        pen.stroke();
        pen.fillStyle = "#d9222a";
        pen.textAlign = "center";
        pen.font = `800 50px ${this.#options.fonts.display}`;
        pen.fillText("L", x + w - 52, y + h / 2 + 2);
      }
      const shape = new PlaneGeometry(MODULE.width, (MODULE.width * h) / w);
      shape.translate(0, 0, 0.003);
      const uv = shape.attributes.uv!;
      for (let n = 0; n < uv.count; n++) uv.setXY(n, ((i % across) + uv.getX(n)) / across, 1 - (Math.floor(i / across) + 1 - uv.getY(n)) / down);
      return shape;
    });
    return { ink: new MeshStandardMaterial({ map: this.#picture(canvas), transparent: true, roughness: 0.6 }), shapes };
  }

  /** Lets a click anywhere on an object find out what it belongs to. */
  #mark(object: Object3D, kind: Pointed["kind"], id: string) {
    object.traverse((part) => (part.userData = { kind, id }));
  }

  // ---------------------------------------------------------------- moving things

  #light({ data, lights }: Server) {
    const off = this.#unplugged.has(data.id);
    lights.color.set(off ? "#3a4150" : "#1fbf66");
    lights.emissive.set("#0fd45f");
    lights.emissiveIntensity = off ? 0 : this.#ledStrength;
  }

  #allOff = () => this.#unplugged.size === this.#servers.length;
  #rockerGoal = () => (this.#allOff() ? 0.26 : -0.26);

  #lightMain() {
    const off = this.#allOff();
    this.#mainSwitch.color.set(off ? "#5c1418" : "#c4141c");
    this.#mainSwitch.emissiveIntensity = off ? 0.1 : this.#ledStrength * 0.06;
  }

  #middleOf = (server: Server) => server.root.position.y + heightOf(server.data.rows) / 2;
  /** Every plug sits at the height of its own server, so nobody has to follow a cable to find it. */
  #socketOf = (server: Server) => this.#middleOf(server) + 0.04;

  #drawCable(server: Server) {
    const y = this.#middleOf(server);
    const start = new Vector3(ROW.width / 2 - 0.2, y - 0.05, server.out * DRAWER + 0.03);
    const end = server.plug.localToWorld(new Vector3(0, -0.18, 0.13));
    const low = Math.max(0.08, Math.min(start.y, end.y) - 0.26);
    const path = new CatmullRomCurve3(
      [
        start,
        start.clone().add(new Vector3(0.1, -0.04, 0.2)),
        new Vector3(MathUtils.lerp(start.x, end.x, 0.5), low, Math.max(end.z, MathUtils.lerp(start.z, end.z, 0.5)) + 0.16),
        end.clone().add(new Vector3(0, -0.11, 0.03)),
        end,
      ],
      false,
      "centripetal",
    );
    server.cable.geometry.dispose();
    server.cable.geometry = new TubeGeometry(path, CABLE.pieces, CABLE.thick, CABLE.sides);
  }

  /** Where a module belongs right now. */
  #restOf(pod: Pod): Vector3 {
    const place = this.#placements.get(pod.data.id);
    if (!place) {
      const { x, y, z } = shelfSpot(pod.shelf, this.#top);
      return new Vector3(x, y, z + pod.out * 0.2);
    }
    const server = this.#servers.find(({ data }) => data.id === place.box)!;
    const { x, y } = bay(server.data.rows, place.seat);
    // One that wants to leave and can't has already come out a little.
    const eager = place.runs || this.#allOff() ? 0 : 0.09;
    return new Vector3(x, server.root.position.y + y, FACE + server.out * DRAWER + Math.max(eager, pod.out * 0.34));
  }

  #send(pod: Pod, delay: number) {
    pod.flight = { from: pod.root.position.clone(), time: -delay, length: 0.95, roll: (scatter(pod.phase) - 0.5) * 0.7 };
  }

  /** Puts everything where it is heading, at once. */
  #settle() {
    for (const server of this.#servers) {
      server.out = this.#subject === server.data.id ? 1 : 0;
      server.drawer.position.z = server.out * DRAWER;
      this.#pull(server, this.#unplugged.has(server.data.id) ? 1 : 0);
    }
    for (const pod of this.#pods) {
      pod.flight = null;
      pod.out = 0;
      pod.root.position.copy(this.#restOf(pod));
      pod.root.rotation.z = 0;
      this.#blink(pod);
    }
    this.#haze = this.#subject === EVERYTHING ? 0 : 1;
    this.#rocker.rotation.x = this.#rockerGoal();
    this.#renderer.shadowMap.needsUpdate = true;
  }

  #pull(server: Server, amount: number) {
    server.pulled = amount;
    const y = this.#socketOf(server);
    server.plug.position.set(STRIP.x + amount * 0.16, Math.max(0.42, y - amount * 0.4), STRIP.z + 0.14 + amount * 0.42);
    server.plug.rotation.set(amount * 0.95, amount * -0.3, amount * 0.35);
    server.plug.updateMatrixWorld(true);
    this.#drawCable(server);
  }

  #blink(pod: Pod) {
    const place = this.#placements.get(pod.data.id);
    const { on, busy, waiting, off } = this.#leds;
    if (!place || this.#allOff()) pod.led.material = off;
    else if (pod.flight || !place.runs) pod.led.material = waiting;
    // Every light flickers in its own time, as if there were work going on in there.
    else pod.led.material = !this.#options.still && scatter(Math.floor(this.#time * 9 + pod.phase * 7)) < 0.3 ? busy : on;
  }

  #advance(dt: number): void {
    this.#time += dt;
    let moving = false;
    /** Moves a value towards where it should be, and remembers that something is still on its way. */
    const ease = (now: number, goal: number, speed: number): number => {
      if (Math.abs(goal - now) < 0.0015) return goal;
      moving = true;
      return MathUtils.damp(now, goal, speed, dt);
    };

    for (const server of this.#servers) {
      const { id } = server.data;
      const pointed = this.#pointed?.kind === "box" && this.#pointed.id === id && !this.#options.still;
      const out = ease(server.out, this.#subject === id ? 1 : pointed && this.#subject === EVERYTHING ? 0.09 : 0, this.#subject === id ? 4 : 8);
      const pulled = ease(server.pulled, this.#unplugged.has(id) ? 1 : 0, 9);
      if (out === server.out && pulled === server.pulled) continue;
      server.out = out;
      server.drawer.position.z = out * DRAWER;
      if (server.inside) server.inside.visible = out > 0.1;
      this.#pull(server, pulled);
    }
    this.#rocker.rotation.x = ease(this.#rocker.rotation.x, this.#rockerGoal(), 18);
    this.#haze = ease(this.#haze, this.#subject === EVERYTHING ? 0 : 1, 5);
    for (const pod of this.#pods) moving = this.#animate(pod, dt) || moving;
    if (moving) this.#renderer.shadowMap.needsUpdate = true;
    this.#moveCamera(dt);
  }

  #animate(pod: Pod, dt: number): boolean {
    this.#blink(pod);
    const called = this.#time - pod.calledAt < 0.7;
    const pointed = this.#pointed?.kind === "pod" && this.#pointed.id === pod.data.id && !this.#options.still;
    const goal = called ? 1 : pointed ? 0.4 : 0;
    const before = pod.out;
    pod.out = Math.abs(goal - pod.out) < 0.002 ? goal : MathUtils.damp(pod.out, goal, 12, dt);
    const at = this.#restOf(pod);
    const { flight, root } = pod;
    if (!flight) {
      const moved = !root.position.equals(at) || before !== pod.out;
      root.position.copy(at);
      return moved;
    }
    flight.time += dt;
    const t = MathUtils.clamp(flight.time / flight.length, 0, 1);
    const eased = MathUtils.smootherstep(t, 0, 1);
    // Straight out of one bay, across in front of the rack, and straight into the other.
    const out = new Vector3(0, 0, 1.15 + flight.from.distanceTo(at) * 0.2);
    new CubicBezierCurve3(flight.from, flight.from.clone().add(out), at.clone().add(out), at).getPoint(eased, root.position);
    root.rotation.z = Math.sin(Math.PI * eased) * flight.roll;
    if (t === 1) pod.flight = null;
    return true;
  }

  // ---------------------------------------------------------------- the camera

  /** The points that have to be in the picture. */
  #corners(subject: Subject): Vector3[] {
    const server = this.#servers.find(({ data }) => data.id === subject);
    const low = server?.root.position.y ?? 0;
    const spots = server
      ? block(-ROW.width / 2, ROW.width / 2, low, low + heightOf(server.data.rows), 0.2, DRAWER + 0.1)
      : outline(this.#top, this.#pods.some((pod) => pod.shelf >= 0));
    return spots.map(({ x, y, z }) => new Vector3(x, y, z));
  }

  /** Works out where the camera has to be for a subject to fill the slot, whatever the screen. */
  #aim() {
    const corners = this.#corners(this.#subject);
    const from = this.#subject === EVERYTHING ? VIEWS.all : VIEWS.one;
    const frame = this.#canvas.getBoundingClientRect();
    const slot = this.#slot();
    const { x: width, y: height } = this.#size;
    const at = corners.reduce((sum, c) => sum.add(c), new Vector3()).divideScalar(corners.length);
    const probe = this.#camera.clone();
    probe.clearViewOffset();
    let distance = 18;
    let box = { left: 0, right: 0, top: 0, bottom: 0 };
    for (let i = 0; i < 6; i++) {
      probe.position.copy(at).addScaledVector(from, distance);
      probe.lookAt(at);
      probe.updateMatrixWorld(true);
      const seen = corners.map((c) => c.clone().project(probe)).map((p) => ({ x: ((p.x + 1) / 2) * width, y: ((1 - p.y) / 2) * height }));
      box = {
        left: Math.min(...seen.map((p) => p.x)), right: Math.max(...seen.map((p) => p.x)),
        top: Math.min(...seen.map((p) => p.y)), bottom: Math.max(...seen.map((p) => p.y)),
      };
      distance *= Math.max((box.right - box.left) / Math.max(slot.width, 1), (box.bottom - box.top) / Math.max(slot.height, 1));
      distance = MathUtils.clamp(distance, 4, 120);
    }
    this.#wanted = {
      distance,
      at,
      from,
      shift: new Vector2((box.left + box.right) / 2 - (slot.left - frame.left + slot.width / 2), (box.top + box.bottom) / 2 - (slot.top - frame.top + slot.height / 2)),
    };
    if (!this.#shot) this.#shot = { distance, at: at.clone(), from: from.clone(), shift: this.#wanted.shift.clone() };
  }

  #moveCamera(dt: number) {
    const now = this.#shot;
    const goal = this.#wanted;
    if (!now || !goal) return;
    const step = 1 - Math.exp(-4.5 * dt);
    now.distance = MathUtils.lerp(now.distance, goal.distance, step);
    now.at.lerp(goal.at, step);
    now.from.lerp(goal.from, step).normalize();
    now.shift.lerp(goal.shift, step);
    const awake = this.#pointer && this.#time - this.#pointedAt < 4 && !this.#options.still;
    this.#lean.lerp(awake ? this.#pointer! : new Vector2(), 1 - Math.exp(-3 * dt));
    const from = now.from.clone().applyAxisAngle(new Vector3(0, 1, 0), this.#lean.x * 0.1);
    from.y += this.#lean.y * 0.05;
    this.#camera.position.copy(now.at).addScaledVector(from.normalize(), now.distance);
    this.#camera.lookAt(now.at);
    this.#camera.setViewOffset(this.#size.x, this.#size.y, now.shift.x, now.shift.y, this.#size.x, this.#size.y);
    this.#camera.updateMatrixWorld(true);
    const clear = (1 - this.#haze) * 60;
    this.#fog.near = now.distance - 0.6 + clear;
    this.#fog.far = this.#fog.near + 3 + clear;
  }

  // ---------------------------------------------------------------- pointer and drawing

  #hit(): Pointed | null {
    if (!this.#pointer) return null;
    this.#raycaster.setFromCamera(this.#pointer, this.#camera);
    const things = [...this.#pods.map(({ root }) => root), ...this.#servers.flatMap(({ root, plug, cable }) => [root, plug, cable]), ...this.#scene.children.filter((child) => child.userData.kind === "main")];
    const [hit] = this.#raycaster.intersectObjects(things);
    const { kind, id } = (hit?.object.userData ?? {}) as Partial<Pointed>;
    if (!kind || !id) return null;
    const pod = this.#pods.find((p) => kind === "pod" && p.data.id === id);
    const half = pod ? MODULE.height / 2 + 0.04 : 0.22;
    const [above, below] = [half, -half].map((up) => (pod?.root.position ?? hit!.point).clone().add(new Vector3(0, up, 0.1)).project(this.#camera)) as [Vector3, Vector3];
    const down = (y: number) => ((1 - y) / 2) * this.#size.y;
    return { kind, id, x: ((above.x + 1) / 2) * this.#size.x, above: down(above.y), below: down(below.y) };
  }

  #track(event: MouseEvent) {
    const frame = this.#canvas.getBoundingClientRect();
    this.#pointer = new Vector2(((event.clientX - frame.left) / frame.width) * 2 - 1, 1 - ((event.clientY - frame.top) / frame.height) * 2);
    this.#pointedAt = this.#time;
  }

  /**
   * What the mouse is on. A press can set the camera moving, and then the red switch would slide
   * away from under it. So until the mouse moves on, it's still on whatever it pressed.
   */
  #under(event: MouseEvent): Pointed | null {
    const last = this.#pressed;
    if (last && Math.hypot(event.clientX - last.x, event.clientY - last.y) < 12) return last.thing;
    this.#pressed = null;
    return this.#hit();
  }

  #move = (event: PointerEvent) => {
    this.#track(event);
    this.#wake();
    if (event.pointerType !== "mouse") return;
    const pointed = this.#under(event);
    this.#canvas.style.cursor = pointed ? "pointer" : "";
    if (pointed || this.#pointed) this.#options.onPoint?.(pointed);
    this.#pointed = pointed;
  };

  /** A finger leaves with every tap, so the next tap is on whatever is there by then. */
  #leave = () => {
    this.#pointed = null;
    this.#pressed = null;
    this.#options.onPoint?.(null);
    this.#wake();
  };

  #click = (event: MouseEvent) => {
    this.#track(event);
    const pointed = this.#under(event);
    this.#options.onPoint?.(pointed);
    if (!pointed) return;
    this.#pressed ??= { thing: pointed, x: event.clientX, y: event.clientY };
    if (pointed.kind === "pod") this.cheer(pointed.id);
    this.#options.onPick?.(pointed.kind, pointed.id);
  };

  #lost = (event: Event) => {
    event.preventDefault();
    this.#stop(false);
  };

  #stop(tooSlow: boolean) {
    cancelAnimationFrame(this.#frameId);
    this.#gone = true;
    this.#options.onLost?.(tooSlow);
  }

  #wake = () => {
    if (this.#frameId || this.#gone || !this.#prepared || !this.#onScreen || document.hidden) return;
    this.#last = this.#called = 0;
    this.#frameId = requestAnimationFrame(this.#tick);
  };

  #tick = (now: number) => {
    this.#frameId = 0;
    if (this.#gone || !this.#onScreen || document.hidden) return;
    if (!this.#keepsUp(now)) return this.#stop(true);
    const passed = this.#last ? (now - this.#last) / 1000 : 1 / 60;
    const busy = this.#time < this.#busyUntil || this.#time - this.#pointedAt < 1.5;
    // When nothing much is going on, half the frames are enough. Kinder to batteries.
    if (!busy && passed < 1 / 32) {
      this.#frameId = requestAnimationFrame(this.#tick);
      return;
    }
    this.#last = now;
    this.#advance(Math.min(passed, 1 / 20));
    this.#renderer.render(this.#scene, this.#camera);
    if (!this.#options.still || busy) this.#frameId = requestAnimationFrame(this.#tick);
  };

  /** A device that can't keep up draws fewer pixels. If that isn't enough either, it gets the picture. */
  #keepsUp(now: number): boolean {
    const gap = this.#called ? (now - this.#called) / 1000 : 0;
    this.#called = now;
    // Setting everything up makes the first few frames slow everywhere.
    if (this.#options.still || this.#options.patient || ++this.#calls < 5) return true;
    const word = this.#pace.judge(gap);
    if (word === "fine") return true;
    // Any fewer than one dot per point and it looks blurry. The photo is better than that.
    if (word === "stop" || Math.min(window.devicePixelRatio, this.#sharpness) <= 1) return false;
    this.#sharpness = 1;
    this.resize();
    return true;
  }
}

function solid<T extends Mesh>(mesh: T): T {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Two lines, cut where the longer one is as short as it can be. A single word stays in one piece. */
function halves(pen: CanvasRenderingContext2D, text: string): string[] {
  const words = text.split(" ");
  if (words.length < 2) return [text];
  const cuts = words.slice(1).map((_, n) => [words.slice(0, n + 1).join(" "), words.slice(n + 1).join(" ")]);
  const longer = (cut: string[]) => Math.max(...cut.map((line) => pen.measureText(line).width));
  return cuts.reduce((a, b) => (longer(b) < longer(a) ? b : a));
}

/** The same font, only as large as the text fits. */
function fitting(pen: CanvasRenderingContext2D, font: string, text: string, width: number, height: number): string {
  const size = Number(font.match(/(\d+)px/)![1]);
  pen.font = font;
  const fit = Math.min(1, width / pen.measureText(text).width, height / size);
  return font.replace(`${size}px`, `${Math.floor(size * fit)}px`);
}

/** The front of a server: one plate with a hole for every bay. */
function frontPlate(rows: number): BufferGeometry {
  const height = heightOf(rows) - 0.025;
  const outline = <T extends Path>(path: T, x: number, y: number, w: number, h: number, r: number): T => {
    const [left, right, low, high] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2];
    path.moveTo(left + r, low);
    path.lineTo(right - r, low);
    path.quadraticCurveTo(right, low, right, low + r);
    path.lineTo(right, high - r);
    path.quadraticCurveTo(right, high, right - r, high);
    path.lineTo(left + r, high);
    path.quadraticCurveTo(left, high, left, high - r);
    path.lineTo(left, low + r);
    path.quadraticCurveTo(left, low, left + r, low);
    return path;
  };
  const shape = outline(new Shape(), 0, heightOf(rows) / 2, ROW.width, height, 0.05);
  for (let i = 0; i < roomIn(rows); i++) {
    const { x, y } = bay(rows, i);
    shape.holes.push(outline(new Path(), x, y, MODULE.width + 0.035, MODULE.height + 0.03, 0.04));
  }
  return new ExtrudeGeometry(shape, { depth: 0.07, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2, curveSegments: 4 });
}
