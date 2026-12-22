import * as THREE from "three";

export type RaceSceneState = {
  playerProgress: number; // 0..1
  botsProgress: number[]; // length 3, 0..1
  wpm: number;
  nitroActive: boolean;
  errorJitter: number; // 0..1
};

function createBuildingTexture(accentColor: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#080d1c";
    ctx.fillRect(0, 0, 128, 256);
    for (let y = 12; y < 248; y += 16) {
      for (let x = 10; x < 118; x += 18) {
        const lit = Math.random() > 0.35;
        ctx.fillStyle = lit
          ? Math.random() > 0.8
            ? accentColor
            : "rgba(186, 230, 253, 0.72)"
          : "rgba(15, 23, 42, 0.85)";
        ctx.fillRect(x, y, 10, 9);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createRoadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#070b15";
    ctx.fillRect(0, 0, 512, 512);
    // Subtle asphalt grain
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle =
        Math.random() > 0.5
          ? "rgba(255,255,255,0.03)"
          : "rgba(56,189,248,0.025)";
      ctx.fillRect(
        Math.random() * 512,
        Math.random() * 512,
        2,
        8 + Math.random() * 14,
      );
    }
    // Outer bright lane edges
    ctx.fillStyle = "rgba(34, 211, 238, 0.7)";
    ctx.fillRect(10, 0, 6, 512);
    ctx.fillStyle = "rgba(168, 85, 247, 0.7)";
    ctx.fillRect(496, 0, 6, 512);
    // Dashed lane markers
    ctx.fillStyle = "rgba(56, 189, 248, 0.45)";
    for (const x of [130, 254, 378]) {
      for (let y = 0; y < 512; y += 64) {
        ctx.fillRect(x, y, 4, 34);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 14);
  return tex;
}

type CarRig = {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  flames: THREE.Mesh[];
};

function createSupercarMesh(bodyHex: number, neonHex: number): CarRig {
  const group = new THREE.Group();
  const wheels: THREE.Mesh[] = [];
  const flames: THREE.Mesh[] = [];

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyHex,
    metalness: 0.78,
    roughness: 0.18,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x090d16,
    metalness: 0.65,
    roughness: 0.3,
  });
  const neonMat = new THREE.MeshBasicMaterial({ color: neonHex });

  // Lower splitter / chassis skirt
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.12, 2.55), trimMat);
  skirt.position.set(0, 0.16, 0);
  group.add(skirt);

  // Main sculpted chassis
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.24, 2.35), bodyMat);
  hull.position.set(0, 0.3, 0.04);
  group.add(hull);

  // Sloped front nose
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.16, 0.78), bodyMat);
  nose.position.set(0, 0.24, -1.05);
  nose.rotation.x = 0.16;
  group.add(nose);

  // Cockpit glass canopy
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x020617,
    emissive: neonHex,
    emissiveIntensity: 0.22,
    metalness: 0.95,
    roughness: 0.08,
  });
  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.26, 1.05),
    canopyMat,
  );
  canopy.position.set(0, 0.48, -0.05);
  group.add(canopy);

  // Twin side air intakes
  for (const sx of [-0.58, 0.58]) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 1.15), bodyMat);
    pod.position.set(sx, 0.28, 0.15);
    group.add(pod);

    const sideStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.05, 1.8),
      neonMat,
    );
    sideStrip.position.set(sx * 1.06, 0.16, 0);
    group.add(sideStrip);
  }

  // Rear carbon spoiler + glowing edge
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.06, 0.34), neonMat);
  wing.position.set(0, 0.62, 1.08);
  group.add(wing);

  for (const wx of [-0.45, 0.45]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.25, 0.18), trimMat);
    strut.position.set(wx, 0.48, 1.05);
    group.add(strut);
  }

  // Taillight bar + dual headlights
  const tailBar = new THREE.Mesh(
    new THREE.BoxGeometry(1.02, 0.06, 0.06),
    new THREE.MeshBasicMaterial({ color: 0xf43f5e }),
  );
  tailBar.position.set(0, 0.34, 1.21);
  group.add(tailBar);

  for (const hx of [-0.36, 0.36]) {
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.06, 0.06),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe }),
    );
    lamp.position.set(hx, 0.24, -1.32);
    group.add(lamp);
  }

  // 4 Tires with glowing brake rims
  const wheelGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.18, 16);
  const wheelMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.7,
  });
  const rimGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.19, 10);
  const wheelCoords: [number, number, number][] = [
    [-0.62, 0.22, -0.78],
    [0.62, 0.22, -0.78],
    [-0.62, 0.22, 0.78],
    [0.62, 0.22, 0.78],
  ];
  for (const [x, y, z] of wheelCoords) {
    const tire = new THREE.Mesh(wheelGeo, wheelMat);
    tire.rotation.z = Math.PI / 2;
    tire.position.set(x, y, z);
    const rim = new THREE.Mesh(rimGeo, neonMat);
    tire.add(rim);
    wheels.push(tire);
    group.add(tire);
  }

  // Twin rear afterburner flames
  const flameGeo = new THREE.ConeGeometry(0.14, 0.85, 12);
  const flameMat = new THREE.MeshBasicMaterial({
    color: neonHex,
    transparent: true,
    opacity: 0.85,
  });
  for (const fx of [-0.26, 0.26]) {
    const f = new THREE.Mesh(flameGeo, flameMat);
    f.rotation.x = Math.PI / 2;
    f.position.set(fx, 0.24, 1.52);
    flames.push(f);
    group.add(f);
  }

  return { group, wheels, flames };
}

/**
 * AAA Three.js 3D Cyber Drift Racing Engine with procedural neon skyline,
 * wet reflective road texture, multi-part supercars & speed-warp particles.
 */
export class CyberRaceScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private roadTex: THREE.CanvasTexture;
  private playerCar: CarRig;
  private botCars: CarRig[] = [];
  private skylineLeft: THREE.Mesh[] = [];
  private skylineRight: THREE.Mesh[] = [];
  private gantries: THREE.Group[] = [];
  private finishArch: THREE.Group;
  private speedLines: THREE.Points;
  private rafId = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;

  private state: RaceSceneState = {
    playerProgress: 0,
    botsProgress: [0, 0, 0],
    wpm: 0,
    nitroActive: false,
    errorJitter: 0,
  };

  constructor(container: HTMLElement) {
    this.container = container;
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    container.innerHTML = "";
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040712);
    this.scene.fog = new THREE.FogExp2(0x040712, 0.015);

    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.1, 200);
    this.camera.position.set(-0.6, 3.05, 6.4);
    this.camera.lookAt(-0.2, 0.15, -18);

    // Cinematic Synthwave Lighting
    this.scene.add(new THREE.AmbientLight(0x94a3b8, 1.0));
    const keyLight = new THREE.DirectionalLight(0x38bdf8, 2.8);
    keyLight.position.set(10, 18, 10);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xf43f5e, 1.6);
    rimLight.position.set(-14, 10, -25);
    this.scene.add(rimLight);

    // Synthwave Horizon Sun & Glow Halo
    const sun = new THREE.Mesh(
      new THREE.CircleGeometry(14, 48),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e }),
    );
    sun.position.set(0, 10, -135);
    this.scene.add(sun);

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(14.5, 22, 48),
      new THREE.MeshBasicMaterial({
        color: 0xa855f7,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.25,
      }),
    );
    halo.position.set(0, 10, -136);
    this.scene.add(halo);

    // Wet Reflective Highway Road
    this.roadTex = createRoadTexture();
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(13, 220),
      new THREE.MeshStandardMaterial({
        map: this.roadTex,
        metalness: 0.65,
        roughness: 0.35,
      }),
    );
    road.rotation.x = -Math.PI / 2;
    road.position.z = -90;
    this.scene.add(road);

    // Side Cyber Grid Plains
    const groundMat = new THREE.MeshBasicMaterial({
      color: 0x1e1b4b,
      wireframe: true,
      transparent: true,
      opacity: 0.24,
    });
    const gridFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(120, 220, 36, 40),
      groundMat,
    );
    gridFloor.rotation.x = -Math.PI / 2;
    gridFloor.position.set(0, -0.04, -90);
    this.scene.add(gridFloor);

    // Illuminated Cyberpunk Skyscrapers flanking the highway
    const texCyan = createBuildingTexture("#22d3ee");
    const texRose = createBuildingTexture("#f43f5e");
    const texEmerald = createBuildingTexture("#34d399");
    const textures = [texCyan, texRose, texEmerald];

    for (let i = 0; i < 16; i++) {
      const hL = 10 + ((i * 7) % 18);
      const bL = new THREE.Mesh(
        new THREE.BoxGeometry(5.5, hL, 6.5),
        new THREE.MeshStandardMaterial({
          map: textures[i % textures.length],
          roughness: 0.35,
          metalness: 0.5,
        }),
      );
      bL.position.set(-12 - (i % 2) * 3.2, hL / 2 - 0.1, -i * 12);
      this.skylineLeft.push(bL);
      this.scene.add(bL);

      const hR = 11 + ((i * 11) % 19);
      const bR = new THREE.Mesh(
        new THREE.BoxGeometry(5.5, hR, 6.5),
        new THREE.MeshStandardMaterial({
          map: textures[(i + 1) % textures.length],
          roughness: 0.35,
          metalness: 0.5,
        }),
      );
      bR.position.set(12 + (i % 2) * 3.2, hR / 2 - 0.1, -i * 12 - 5);
      this.skylineRight.push(bR);
      this.scene.add(bR);
    }

    // Neon Highway Arches
    for (let i = 0; i < 8; i++) {
      const gantry = new THREE.Group();
      const postGeo = new THREE.BoxGeometry(0.32, 7.2, 0.32);
      const postMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x22d3ee : 0xa855f7,
      });
      const pL = new THREE.Mesh(postGeo, postMat);
      pL.position.set(-6.6, 3.6, 0);
      const pR = new THREE.Mesh(postGeo, postMat);
      pR.position.set(6.6, 3.6, 0);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.36, 0.36), postMat);
      beam.position.set(0, 7.1, 0);
      gantry.add(pL, pR, beam);
      gantry.position.z = -i * 24;
      this.gantries.push(gantry);
      this.scene.add(gantry);
    }

    // Finish Line Checkered Arch (moves closer as playerProgress -> 1)
    this.finishArch = new THREE.Group();
    const finMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    const fL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.8, 0.45), finMat);
    fL.position.set(-6.6, 3.9, 0);
    const fR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.8, 0.45), finMat);
    fR.position.set(6.6, 3.9, 0);
    const finTop = new THREE.Mesh(new THREE.BoxGeometry(13.8, 1.1, 0.45), finMat);
    finTop.position.set(0, 7.4, 0);
    this.finishArch.add(fL, fR, finTop);
    this.finishArch.position.z = -120;
    this.scene.add(this.finishArch);

    // High-speed warp star particles
    const pCount = 260;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 30;
      pPos[i * 3 + 1] = Math.random() * 14 + 0.5;
      pPos[i * 3 + 2] = -Math.random() * 140;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    this.speedLines = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({
        color: 0x38bdf8,
        size: 0.14,
        transparent: true,
        opacity: 0.75,
      }),
    );
    this.scene.add(this.speedLines);

    // Player Supercar (Center-Left Lane)
    this.playerCar = createSupercarMesh(0x312e81, 0x22d3ee);
    this.playerCar.group.position.set(-1.55, 0, 0.4);
    this.scene.add(this.playerCar.group);

    // 3 Rival AI Supercars
    const botSpecs = [
      { lane: -4.65, body: 0xb45309, neon: 0xfbbf24 },
      { lane: 1.55, body: 0x047857, neon: 0x34d399 },
      { lane: 4.65, body: 0x9f1239, neon: 0xf43f5e },
    ];
    for (const spec of botSpecs) {
      const bot = createSupercarMesh(spec.body, spec.neon);
      bot.group.position.set(spec.lane, 0, 0.4);
      this.botCars.push(bot);
      this.scene.add(bot.group);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    this.animate();
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 320);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  public updateState(next: RaceSceneState): void {
    this.state = next;
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = window.requestAnimationFrame(this.animate);

    const speed = Math.max(0.35, Math.min(2.8, 0.4 + this.state.wpm / 42));

    // Scroll road texture & environment seamlessly
    this.roadTex.offset.y -= speed * 0.045;

    for (const b of this.skylineLeft) {
      b.position.z += speed * 0.95;
      if (b.position.z > 16) b.position.z -= 192;
    }
    for (const b of this.skylineRight) {
      b.position.z += speed * 0.95;
      if (b.position.z > 16) b.position.z -= 192;
    }
    for (const g of this.gantries) {
      g.position.z += speed * 0.95;
      if (g.position.z > 14) g.position.z -= 192;
    }

    // Move warp particles faster when racing quickly
    const posAttr = this.speedLines.geometry.getAttribute(
      "position",
    ) as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      let z = posAttr.getZ(i) + speed * 1.4;
      if (z > 8) z = -140;
      posAttr.setZ(i, z);
    }
    posAttr.needsUpdate = true;

    // Spin wheels on all cars
    for (const w of this.playerCar.wheels) {
      w.rotation.x -= speed * 0.35;
    }
    for (const bot of this.botCars) {
      for (const w of bot.wheels) w.rotation.x -= speed * 0.3;
    }

    // Finish arch moves smoothly into view as player approaches 100%
    this.finishArch.position.z =
      -95 + this.state.playerProgress * 95;

    // Dynamic FOV warp & subtle steering bank
    const targetFov = this.state.nitroActive
      ? 78
      : Math.min(74, 60 + this.state.wpm * 0.14);
    this.camera.fov += (targetFov - this.camera.fov) * 0.08;
    this.camera.updateProjectionMatrix();

    const jitterX =
      this.state.errorJitter > 0.05
        ? Math.sin(performance.now() * 0.11) * 0.18 * this.state.errorJitter
        : 0;
    this.playerCar.group.position.x = -1.55 + jitterX;
    this.playerCar.group.rotation.z = -jitterX * 0.35;

    const flameLen = this.state.nitroActive
      ? 2.4 + Math.random() * 0.45
      : 0.75 + Math.min(1.2, this.state.wpm / 75);
    for (const f of this.playerCar.flames) {
      f.scale.set(
        this.state.nitroActive ? 1.35 : 1,
        flameLen,
        this.state.nitroActive ? 1.35 : 1,
      );
    }

    // Position rival bots ahead/behind relative to player along 3D highway
    const scaleTrack = 64;
    this.botCars.forEach((bot, idx) => {
      const botProg = this.state.botsProgress[idx] ?? 0;
      const diff = botProg - this.state.playerProgress;
      const targetZ = 0.4 - diff * scaleTrack;
      const clampedZ = Math.max(-72, Math.min(8.5, targetZ));
      bot.group.position.z += (clampedZ - bot.group.position.z) * 0.1;
      bot.group.position.y = Math.sin(performance.now() * 0.005 + idx) * 0.025;
    });

    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.roadTex.dispose();
    this.renderer.dispose();
  }
}
