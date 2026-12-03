import * as THREE from "three";

/**
 * The entrance: the two gold rings from the logo plus a loop of pearls. Scrolling turns the gold
 * band to face the visitor, and the camera travels through it into the shop.
 */

export type RingsFrame = {
  /** Screen position and radius (px) of the opening in the gold band. */
  x: number;
  y: number;
  radius: number;
};

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ramp = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const lerp = THREE.MathUtils.lerp;

const BAND_RADIUS = 1.75;
const BAND_TUBE = 0.115;

/** A dark room with a few soft boxes. Gold is almost entirely reflection, so this sets its colour. */
function studioEnvironment(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#35200f");
  const panel = (color: string, strength: number, size: [number, number], position: [number, number, number]) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(...size),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide }),
    );
    mesh.position.set(...position);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
  };
  panel("#fff4df", 5.5, [9, 3], [0, 7, 2]);
  panel("#ffe3b0", 3.2, [2.4, 10], [-8, 1, 2]);
  panel("#ffffff", 4, [1, 9], [7, 2, 4]);
  panel("#ffd9a0", 2.1, [12, 5], [3, -6, 3]);
  panel("#fff9ee", 2.2, [5, 5], [2, 2, 10]);
  panel("#c99a63", 1.1, [10, 6], [-4, -2, -8]);
  panel("#e9c48c", 1.3, [9, 9], [9, -1, -3]);
  panel("#ffffff", 6, [0.5, 6], [-3, 4, 7]);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(scene, 0.015);
  pmrem.dispose();
  scene.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  });
  return target;
}

function glintTexture() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d")!;
  const glow = g.createRadialGradient(64, 64, 0, 64, 64, 22);
  glow.addColorStop(0, "rgba(255,250,235,1)");
  glow.addColorStop(1, "rgba(255,225,170,0)");
  g.fillStyle = glow;
  g.fillRect(0, 0, size, size);
  for (const [w, h] of [[128, 3], [3, 128]]) {
    const line = g.createLinearGradient(64 - w / 2, 64 - h / 2, 64 + w / 2, 64 + h / 2);
    line.addColorStop(0, "rgba(255,240,210,0)");
    line.addColorStop(0.5, "rgba(255,250,240,0.95)");
    line.addColorStop(1, "rgba(255,240,210,0)");
    g.fillStyle = line;
    g.fillRect(64 - w / 2, 64 - h / 2, w, h);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createRingsScene(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const environment = studioEnvironment(renderer);
  scene.environment = environment.texture;
  const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 100);

  const gold = new THREE.MeshPhysicalMaterial({ color: "#e2b873", metalness: 1, roughness: 0.17, clearcoat: 0.5, clearcoatRoughness: 0.2 });
  const paleGold = new THREE.MeshPhysicalMaterial({ color: "#f0d6a6", metalness: 1, roughness: 0.12 });
  const crystal = new THREE.MeshPhysicalMaterial({ color: "#ffffff", metalness: 0.9, roughness: 0.02, flatShading: true, envMapIntensity: 2.2, iridescence: 0.5 });
  const pearl = new THREE.MeshPhysicalMaterial({ color: "#f4ece0", metalness: 0.15, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.08, iridescence: 0.65, iridescenceIOR: 1.35, sheen: 0.6, sheenColor: new THREE.Color("#ffd9e2") });

  // 1. The gold band the visitor walks through: a flattened torus, like a broad bangle.
  const band = new THREE.Group();
  const bandMesh = new THREE.Mesh(new THREE.TorusGeometry(BAND_RADIUS, BAND_TUBE, 48, 260), gold);
  bandMesh.scale.z = 1.85;
  band.add(bandMesh);
  for (const z of [-0.205, 0.205]) {
    const edge = new THREE.Mesh(new THREE.TorusGeometry(BAND_RADIUS + 0.045, 0.024, 12, 260), paleGold);
    edge.position.z = z;
    band.add(edge);
  }

  // 2. The finer ring set with a line of stones, as on the logo.
  const pave = new THREE.Group();
  const paveRadius = 1.28;
  pave.add(new THREE.Mesh(new THREE.TorusGeometry(paveRadius, 0.062, 32, 200), gold));
  const stoneCount = 108;
  const stones = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.036, 1), crystal, stoneCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < stoneCount; i++) {
    const a = (i / stoneCount) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * paveRadius, Math.sin(a) * paveRadius, 0.066);
    dummy.rotation.set(i * 1.7, i * 0.9, a);
    dummy.updateMatrix();
    stones.setMatrixAt(i, dummy.matrix);
  }
  pave.add(stones);

  // 3. A loop of pearls with tiny gold spacers.
  const pearls = new THREE.Group();
  const pearlCount = 34;
  const pearlRadius = 1.06;
  const bead = new THREE.SphereGeometry(0.088, 40, 28);
  const spacer = new THREE.TorusGeometry(0.036, 0.014, 10, 24);
  for (let i = 0; i < pearlCount; i++) {
    const a = (i / pearlCount) * Math.PI * 2;
    const p = new THREE.Mesh(bead, pearl);
    p.position.set(Math.cos(a) * pearlRadius, Math.sin(a) * pearlRadius, 0);
    pearls.add(p);
    const b = a + Math.PI / pearlCount;
    const s = new THREE.Mesh(spacer, paleGold);
    s.position.set(Math.cos(b) * pearlRadius, Math.sin(b) * pearlRadius, 0);
    s.rotation.set(Math.PI / 2, 0, b);
    pearls.add(s);
  }

  const jewels = new THREE.Group();
  jewels.add(band, pave, pearls);
  scene.add(jewels);

  const key = new THREE.DirectionalLight("#fff1d8", 1.4);
  key.position.set(-3, 4, 5);
  const rim = new THREE.DirectionalLight("#ffc9b0", 0.45);
  rim.position.set(4, -2, -3);
  scene.add(key, rim);

  // Light catching on the pieces: a few four-point glints that breathe in and out.
  const glintMap = glintTexture();
  const glints = Array.from({ length: 7 }, (_, i) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glintMap, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    const host = i < 3 ? band : pave;
    const radius = i < 3 ? BAND_RADIUS + 0.12 : paveRadius;
    const a = 0.6 + i * 2.27;
    sprite.position.set(Math.cos(a) * radius, Math.sin(a) * radius, i < 3 ? 0.2 : 0.1);
    host.add(sprite);
    return { sprite, phase: i * 1.31 };
  });

  const dustCount = 240;
  const dustPositions = new Float32Array(dustCount * 3);
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < dustCount; i++) {
    dustPositions.set([(random() - 0.5) * 16, (random() - 0.5) * 10, random() * 11 - 5], i * 3);
  }
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
  const dust = new THREE.Points(dustGeometry, new THREE.PointsMaterial({ map: glintMap, color: "#f3d9a8", size: 0.075, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(dust);

  let width = 1;
  let height = 1;
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  const centre = new THREE.Vector3();

  return {
    resize(w: number, h: number) {
      width = w;
      height = h;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, w < 768 ? 1.6 : 1.85));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    setPointer(x: number, y: number) {
      pointer.x = x;
      pointer.y = y;
    },
    /** `progress` runs 0..1 over the pinned scroll; `time` is seconds. */
    render(progress: number, time: number): RingsFrame {
      const portrait = camera.aspect < 0.9;
      const turn = ramp(0.04, 0.44, progress); // band swings round to face us
      const travel = ramp(0.4, 0.82, progress); // camera walks through it
      const scatter = ramp(0.08, 0.5, progress); // the other loops step aside

      pointer.sx += (pointer.x - pointer.sx) * 0.045;
      pointer.sy += (pointer.y - pointer.sy) * 0.045;
      const calm = 1 - turn;

      // Opening composition: to the right of the headline on wide screens, above it on phones.
      const squat = portrait && height < 720; // short phones need the rings higher and smaller
      const restX = portrait ? 0 : Math.min(2.5, camera.aspect * 1.3);
      const restY = squat ? 1.85 : portrait ? 1.45 : 0.05;
      const restScale = squat ? 0.55 : portrait ? 0.7 : 1;
      jewels.position.set(lerp(restX, 0, turn), lerp(restY, 0, turn), 0);
      jewels.scale.setScalar(lerp(restScale, 1, turn));

      band.rotation.set(
        lerp(1.08 + Math.sin(time * 0.35) * 0.07, 0, turn) + pointer.sy * 0.16 * calm,
        lerp(-0.42 + Math.sin(time * 0.24) * 0.16, 0, turn) + pointer.sx * 0.22 * calm,
        lerp(-0.34, 0, turn) + time * 0.05 * calm,
      );

      pave.position.set(0.78 + scatter * 4.4, 0.7 + scatter * 2.1 + Math.sin(time * 0.6) * 0.07, 0.35 - scatter * 1.2);
      pave.rotation.set(0.9 + time * 0.12 + pointer.sy * 0.2, 0.55 + Math.sin(time * 0.4) * 0.35, 0.4 + time * 0.07);

      pearls.position.set(-0.74 - scatter * 4.6, -0.74 - scatter * 2.3 + Math.cos(time * 0.5) * 0.08, 0.6 - scatter);
      pearls.rotation.set(1.18 + Math.sin(time * 0.3) * 0.12 + pointer.sy * 0.12, -0.3 + pointer.sx * 0.15, time * 0.11);

      for (const { sprite, phase } of glints) {
        const pulse = Math.pow(Math.max(0, Math.sin(time * 1.15 + phase * 2.4)), 14);
        sprite.material.opacity = pulse * (1 - travel);
        sprite.scale.setScalar(0.25 + pulse * 0.6);
        sprite.material.rotation = phase * 0.2;
      }
      dust.rotation.y = time * 0.014 + pointer.sx * 0.05;
      dust.position.y = Math.sin(time * 0.17) * 0.18;

      // Pull back far enough on narrow screens that the whole band is in frame before we enter.
      const fit = (BAND_RADIUS + 0.35) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / Math.min(1, camera.aspect);
      const near = Math.max(7.6, fit);
      const start = portrait ? 11.4 : 9.6;
      const approach = lerp(start, near, turn);
      camera.position.set(pointer.sx * 0.3 * calm, -pointer.sy * 0.2 * calm, lerp(approach, 0.06, Math.pow(travel, 1.5)));
      camera.lookAt(0, 0, camera.position.z - 10);

      renderer.render(scene, camera);

      jewels.updateWorldMatrix(true, true);
      band.getWorldPosition(centre);
      const distance = Math.max(0.02, camera.position.z - centre.z);
      centre.project(camera);
      const inner = (BAND_RADIUS - BAND_TUBE * 0.8) * jewels.scale.x;
      const radius = (inner / (distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)))) * (height / 2);
      return { x: (centre.x * 0.5 + 0.5) * width, y: (-centre.y * 0.5 + 0.5) * height, radius };
    },
    dispose() {
      const materials = new Set<THREE.Material>();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points) o.geometry.dispose();
        const m = (o as THREE.Mesh).material;
        if (m) for (const one of Array.isArray(m) ? m : [m]) materials.add(one);
      });
      materials.forEach((m) => m.dispose());
      stones.dispose();
      glintMap.dispose();
      environment.dispose();
      renderer.dispose();
    },
  };
}

export const ringsRamp = ramp;
