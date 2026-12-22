import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

export type RaceSceneState = {
  playerProgress: number; // 0..1
  botsProgress: number[]; // length 3, 0..1
  wpm: number;
  nitroActive: boolean;
  errorJitter: number; // 0..1
};

function createAsphaltTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#0a0d14";
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4500; i++) {
      const shade = 14 + Math.floor(Math.random() * 24);
      ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 3);
    }
    // Clean highway shoulder & dashed lines
    ctx.fillStyle = "rgba(226, 232, 240, 0.55)";
    ctx.fillRect(14, 0, 4, 512);
    ctx.fillRect(494, 0, 4, 512);
    ctx.fillStyle = "rgba(248, 250, 252, 0.42)";
    for (const x of [134, 254, 374]) {
      ctx.fillRect(x, 0, 4, 230);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createRealisticTowerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#060912";
    ctx.fillRect(0, 0, 128, 256);
    for (let y = 10; y < 246; y += 14) {
      for (let x = 8; x < 120; x += 16) {
        const warm = Math.random() > 0.65;
        const lit = Math.random() > 0.42;
        if (!lit) {
          ctx.fillStyle = "#0b1120";
        } else if (warm) {
          ctx.fillStyle = "rgba(253, 230, 138, 0.68)";
        } else {
          ctx.fillStyle = "rgba(186, 230, 253, 0.55)";
        }
        ctx.fillRect(x, y, 9, 8);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

type CarRig = {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  flames: THREE.Mesh[];
};

function createSculptedSupercar(paintHex: number, trimHex: number): CarRig {
  const group = new THREE.Group();
  const wheels: THREE.Mesh[] = [];
  const flames: THREE.Mesh[] = [];

  // Sleek aerodynamic GT silhouette using ExtrudeGeometry
  const shape = new THREE.Shape();
  shape.moveTo(-1.35, 0.14);
  shape.lineTo(-1.3, 0.36);
  shape.lineTo(-0.55, 0.48);
  shape.lineTo(-0.1, 0.78);
  shape.lineTo(0.58, 0.76);
  shape.lineTo(1.22, 0.52);
  shape.lineTo(1.32, 0.36);
  shape.lineTo(1.32, 0.14);
  shape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.06,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.05,
    bevelThickness: 0.05,
  });
  bodyGeo.center();
  // Rotate so length is along Z (-Z is forward)
  bodyGeo.rotateY(Math.PI / 2);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: paintHex,
    metalness: 0.85,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
  bodyMesh.position.y = 0.42;
  group.add(bodyMesh);

  // Dark tinted windshield + cockpit roof inset
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x050811,
    metalness: 0.9,
    roughness: 0.05,
    clearcoat: 1.0,
  });
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.22, 0.98), glassMat);
  cabin.position.set(0, 0.65, 0.04);
  group.add(cabin);

  // Carbon Rear Spoiler
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    metalness: 0.6,
    roughness: 0.35,
  });
  const spoiler = new THREE.Mesh(
    new THREE.BoxGeometry(1.16, 0.04, 0.26),
    carbonMat,
  );
  spoiler.position.set(0, 0.72, 1.18);
  group.add(spoiler);

  // Glowing Crimson LED Taillights
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2a55 });
  for (const x of [-0.36, 0.36]) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.055, 0.06), tailMat);
    tail.position.set(x, 0.44, 1.38);
    group.add(tail);
  }

  // Xenon Headlights
  const headMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
  for (const x of [-0.38, 0.38]) {
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.055, 0.06), headMat);
    head.position.set(x, 0.34, -1.38);
    group.add(head);
  }

  // 4 Alloy Wheels with subtle brake caliper rim
  const tireGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.18, 20);
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.75,
  });
  const rimGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.19, 12);
  const rimMat = new THREE.MeshStandardMaterial({
    color: trimHex,
    metalness: 0.9,
    roughness: 0.2,
  });
  const coords: [number, number, number][] = [
    [-0.56, 0.24, -0.82],
    [0.56, 0.24, -0.82],
    [-0.56, 0.24, 0.82],
    [0.56, 0.24, 0.82],
  ];
  for (const [x, y, z] of coords) {
    const wheel = new THREE.Mesh(tireGeo, tireMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(x, y, z);
    wheel.add(new THREE.Mesh(rimGeo, rimMat));
    wheels.push(wheel);
    group.add(wheel);
  }

  // Twin Afterburner Exhaust Flames
  const flameGeo = new THREE.ConeGeometry(0.09, 0.65, 10);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
  });
  for (const x of [-0.22, 0.22]) {
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.rotation.x = Math.PI / 2;
    flame.position.set(x, 0.26, 1.55);
    flames.push(flame);
    group.add(flame);
  }

  // Compact realistic scale so highway looks spacious and realistic ("poygani kichraytir")
  group.scale.setScalar(0.68);
  return { group, wheels, flames };
}

/**
 * Photorealistic Three.js 3D Racing Engine with winding S-curve turns,
 * ACES Filmic lighting, UnrealBloomPass, sculpted supercars & motion-blur streaks.
 */
export class CyberRaceScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private roadSegments: { mesh: THREE.Mesh; baseZ: number }[] = [];
  private lightPoles: { group: THREE.Group; baseZ: number; side: number }[] = [];
  private towers: { mesh: THREE.Mesh; baseZ: number; xOffset: number }[] = [];
  private motionStreaks: THREE.LineSegments;
  private streakCount = 140;
  private playerCar: CarRig;
  private botCars: CarRig[] = [];
  private rafId = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private trackTravel = 0;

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

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    container.innerHTML = "";
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x03060f);
    this.scene.fog = new THREE.FogExp2(0x03060f, 0.013);

    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 220);
    this.camera.position.set(0, 2.3, 5.2);

    // Post-Processing Bloom for realistic headlights, taillights & streetlamps
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.75,
      0.5,
      0.7,
    );
    this.composer.addPass(this.bloomPass);

    // Night Highway Atmosphere Lighting
    this.scene.add(new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.85));
    const moonLight = new THREE.DirectionalLight(0xe0f2fe, 2.1);
    moonLight.position.set(14, 24, 12);
    this.scene.add(moonLight);

    // Winding Highway Segments (smooth continuous curve ahead)
    const asphaltTex = createAsphaltTexture();
    const segGeo = new THREE.PlaneGeometry(11.8, 2.4);
    const segMat = new THREE.MeshStandardMaterial({
      map: asphaltTex,
      metalness: 0.55,
      roughness: 0.42,
    });

    for (let i = 0; i < 65; i++) {
      const z = 8 - i * 2.35;
      const seg = new THREE.Mesh(segGeo, segMat);
      seg.rotation.x = -Math.PI / 2;
      this.roadSegments.push({ mesh: seg, baseZ: z });
      this.scene.add(seg);
    }

    // Highway Streetlight Poles + Warm Sodium/LED Glow
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    for (let i = 0; i < 16; i++) {
      for (const side of [-1, 1]) {
        const g = new THREE.Group();
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.6, 8), poleMat);
        post.position.y = 2.3;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.06), poleMat);
        arm.position.set(-side * 0.5, 4.5, 0);
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.07, 0.14), bulbMat);
        bulb.position.set(-side * 0.85, 4.44, 0);
        g.add(post, arm, bulb);
        this.lightPoles.push({ group: g, baseZ: 6 - i * 9.5, side });
        this.scene.add(g);
      }
    }

    // City Glass-Curtain Towers flanking the highway curve
    const towerTex = createRealisticTowerTexture();
    const towerMat = new THREE.MeshStandardMaterial({
      map: towerTex,
      roughness: 0.3,
      metalness: 0.65,
    });
    for (let i = 0; i < 20; i++) {
      for (const side of [-1, 1]) {
        const h = 14 + ((i * 7 + (side > 0 ? 5 : 0)) % 22);
        const m = new THREE.Mesh(new THREE.BoxGeometry(6.5, h, 7), towerMat);
        this.towers.push({
          mesh: m,
          baseZ: 10 - i * 7.8,
          xOffset: side * (12.5 + (i % 2) * 3.5),
        });
        this.scene.add(m);
      }
    }

    // Radial Speed / Motion Blur Streaks around windshield
    const lineGeo = new THREE.BufferGeometry();
    const linePositions = new Float32Array(this.streakCount * 6);
    for (let i = 0; i < this.streakCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 2.5 + Math.random() * 8;
      const x = Math.cos(ang) * rad;
      const y = Math.abs(Math.sin(ang)) * rad * 0.6 + 0.5;
      const z = -Math.random() * 80;
      linePositions[i * 6] = x;
      linePositions[i * 6 + 1] = y;
      linePositions[i * 6 + 2] = z;
      linePositions[i * 6 + 3] = x;
      linePositions[i * 6 + 4] = y;
      linePositions[i * 6 + 5] = z + 2.4;
    }
    lineGeo.setAttribute("position", new THREE.BufferAttribute(linePositions, 3));
    this.motionStreaks = new THREE.LineSegments(
      lineGeo,
      new THREE.LineBasicMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.15,
      }),
    );
    this.scene.add(this.motionStreaks);

    // Compact Sculpted Player GT Coupe + 3 Rivals
    this.playerCar = createSculptedSupercar(0x1d4ed8, 0x93c5fd);
    this.scene.add(this.playerCar.group);

    const rivals = [
      { body: 0xb45309, trim: 0xfde68a }, // Amber GT
      { body: 0x065f46, trim: 0x6ee7b7 }, // British Racing Green
      { body: 0x9f1239, trim: 0xfda4af }, // Crimson GT
    ];
    for (const r of rivals) {
      const bot = createSculptedSupercar(r.body, r.trim);
      this.botCars.push(bot);
      this.scene.add(bot.group);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    this.animate();
  }

  /**
   * Continuous smooth S-curve road spine for realistic steering turns ("burilishlar").
   */
  private getCurveX(worldZ: number): number {
    return Math.sin(worldZ * 0.028) * 6.5 + Math.cos(worldZ * 0.013) * 3.2;
  }

  private getCurveSlope(worldZ: number): number {
    return (
      Math.cos(worldZ * 0.028) * 6.5 * 0.028 -
      Math.sin(worldZ * 0.013) * 3.2 * 0.013
    );
  }

  public getTurnPan(): number {
    return Math.max(-0.85, Math.min(0.85, this.getCurveSlope(this.trackTravel) * 2.8));
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 320);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
  }

  public updateState(next: RaceSceneState): void {
    this.state = next;
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = window.requestAnimationFrame(this.animate);

    const speed = Math.max(0.28, Math.min(2.6, 0.32 + this.state.wpm / 44));
    this.trackTravel += speed;

    // Curve offset at player position (anchor camera & player seamlessly to curve!)
    const playerWorldZ = this.trackTravel;
    const baseRoadX = this.getCurveX(playerWorldZ);
    const baseSlope = this.getCurveSlope(playerWorldZ);

    // Position curved highway segments relative to player
    const segSpan = 65 * 2.35;
    for (const seg of this.roadSegments) {
      seg.baseZ += speed;
      if (seg.baseZ > 12) seg.baseZ -= segSpan;
      const worldZ = playerWorldZ - seg.baseZ;
      seg.mesh.position.set(this.getCurveX(worldZ) - baseRoadX, 0, seg.baseZ);
      seg.mesh.rotation.z = -this.getCurveSlope(worldZ) * 0.85;
    }

    // Light poles along outer highway shoulders
    const poleSpan = 16 * 9.5;
    for (const lp of this.lightPoles) {
      lp.baseZ += speed;
      if (lp.baseZ > 12) lp.baseZ -= poleSpan;
      const worldZ = playerWorldZ - lp.baseZ;
      lp.group.position.set(
        this.getCurveX(worldZ) - baseRoadX + lp.side * 6.3,
        0,
        lp.baseZ,
      );
      lp.group.rotation.y = -this.getCurveSlope(worldZ);
    }

    // Towers along outer city corridor
    const towerSpan = 20 * 7.8;
    for (const tw of this.towers) {
      tw.baseZ += speed;
      if (tw.baseZ > 16) tw.baseZ -= towerSpan;
      const worldZ = playerWorldZ - tw.baseZ;
      const h = (tw.mesh.geometry as THREE.BoxGeometry).parameters.height;
      tw.mesh.position.set(
        this.getCurveX(worldZ) - baseRoadX + tw.xOffset,
        h / 2 - 0.1,
        tw.baseZ,
      );
    }

    // Radial Motion-Blur Speed Streaks scale length & opacity by real WPM speed
    const streakAttr = this.motionStreaks.geometry.getAttribute(
      "position",
    ) as THREE.BufferAttribute;
    const streakMat = this.motionStreaks.material as THREE.LineBasicMaterial;
    const intensity = Math.min(1, this.state.wpm / 110 + (this.state.nitroActive ? 0.35 : 0));
    streakMat.opacity = 0.08 + intensity * 0.52;
    const streakLength = 1.6 + intensity * 5.2;

    for (let i = 0; i < this.streakCount; i++) {
      let z = streakAttr.getZ(i * 2) + speed * 1.9;
      if (z > 8) z = -80;
      streakAttr.setZ(i * 2, z);
      streakAttr.setZ(i * 2 + 1, z + streakLength);
    }
    streakAttr.needsUpdate = true;

    // Spin wheels & scale flames
    for (const w of this.playerCar.wheels) w.rotation.x -= speed * 0.42;
    for (const bot of this.botCars) {
      for (const w of bot.wheels) w.rotation.x -= speed * 0.38;
    }

    const flameLen = this.state.nitroActive
      ? 2.1 + Math.random() * 0.35
      : 0.55 + Math.min(0.9, this.state.wpm / 85);
    for (const f of this.playerCar.flames) {
      f.scale.set(1, flameLen, 1);
    }

    // Player Car sits in lane -1.45, steering & banking cleanly into turns
    const jitterX =
      this.state.errorJitter > 0.04
        ? Math.sin(performance.now() * 0.12) * 0.16 * this.state.errorJitter
        : 0;
    const pZ = 0.6;
    const pWorldZ = playerWorldZ - pZ;
    this.playerCar.group.position.set(
      this.getCurveX(pWorldZ) - baseRoadX - 1.45 + jitterX,
      0,
      pZ,
    );
    this.playerCar.group.rotation.y = -this.getCurveSlope(pWorldZ) * 0.9;
    this.playerCar.group.rotation.z = -baseSlope * 0.45 - jitterX * 0.25;

    // Position 3 Rivals dynamically along the curving S-bend track
    const botLanes = [-3.9, 1.45, 3.9];
    const scaleTrack = 64;
    this.botCars.forEach((bot, idx) => {
      const botProg = this.state.botsProgress[idx] ?? 0;
      const diff = botProg - this.state.playerProgress;
      const zPos = Math.max(-72, Math.min(7.5, pZ - diff * scaleTrack));
      const bWorldZ = playerWorldZ - zPos;
      bot.group.position.set(
        this.getCurveX(bWorldZ) - baseRoadX + (botLanes[idx] ?? 0),
        0,
        zPos,
      );
      bot.group.rotation.y = -this.getCurveSlope(bWorldZ) * 0.9;
      bot.group.rotation.z = -this.getCurveSlope(bWorldZ) * 0.35;
    });

    // Camera dynamically leans into corners + widens FOV blur with speed
    const targetFov = this.state.nitroActive
      ? 78
      : Math.min(73, 58 + this.state.wpm * 0.15);
    this.camera.fov += (targetFov - this.camera.fov) * 0.08;
    this.camera.updateProjectionMatrix();

    const lookWorldZ = playerWorldZ + 22;
    this.camera.position.set(-1.1 + baseSlope * 1.4, 2.35, 5.2);
    this.camera.lookAt(
      this.getCurveX(lookWorldZ) - baseRoadX - 0.5,
      0.7,
      -22,
    );

    this.bloomPass.strength = this.state.nitroActive ? 1.05 : 0.72;
    this.composer.render();
  };

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
