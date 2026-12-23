import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

export type RaceSceneState = {
  playerProgress: number; // 0..1
  botsProgress: [number, number, number];
  wpm: number;
  nitroActive: boolean;
  errorJitter: number;
};

type ExhaustParticle = {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
};

function createAsphaltTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    // Rich dark wet asphalt base
    ctx.fillStyle = "#101622";
    ctx.fillRect(0, 0, 512, 512);

    // Asphalt micro-grain noise
    for (let i = 0; i < 6500; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const v = Math.floor(20 + Math.random() * 28);
      ctx.fillStyle = `rgb(${v},${v + 5},${v + 12})`;
      ctx.fillRect(x, y, 2, 2);
    }

    // Center subtle oil sheen
    const grad = ctx.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0, "rgba(0,0,0,0.35)");
    grad.addColorStop(0.25, "rgba(56,189,248,0.06)");
    grad.addColorStop(0.5, "rgba(249,115,22,0.08)");
    grad.addColorStop(0.75, "rgba(56,189,248,0.06)");
    grad.addColorStop(1, "rgba(0,0,0,0.35)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Bright edge racing stripes
    ctx.fillStyle = "#f97316";
    ctx.fillRect(14, 0, 8, 512);
    ctx.fillRect(490, 0, 8, 512);

    // Crisp dashed lane dividers (4 lanes)
    ctx.fillStyle = "rgba(226, 232, 240, 0.72)";
    for (let y = 16; y < 512; y += 64) {
      ctx.fillRect(132, y, 6, 34);
      ctx.fillRect(253, y, 6, 34);
      ctx.fillRect(374, y, 6, 34);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 14);
  return tex;
}

export class CyberRaceScene {
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private roadTex: THREE.CanvasTexture;

  private playerCar: THREE.Group;
  private playerFlames: THREE.Mesh[] = [];
  private botCars: THREE.Group[] = [];

  private segments: THREE.Group[] = [];
  private gantries: THREE.Group[] = [];
  private speedParticles: THREE.Points;
  private particleVel: Float32Array;
  private exhaustPool: ExhaustParticle[] = [];

  private skyMaterial: THREE.ShaderMaterial;
  private roadScroll = 0;
  private currentSpeed = 0;
  private turnAngle = 0;
  private targetState: RaceSceneState = {
    playerProgress: 0,
    botsProgress: [0, 0, 0],
    wpm: 0,
    nitroActive: false,
    errorJitter: 0,
  };

  private animFrameId = 0;
  private lastTime = performance.now();
  private container: HTMLElement;
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement) {
    this.container = container;
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 260);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x060914, 0.0115);

    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.1, 450);
    this.camera.position.set(0, 2.35, 5.2);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    container.innerHTML = "";
    container.appendChild(this.renderer.domElement);

    // Post-processing HDR Bloom
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.85,
      0.42,
      0.68,
    );
    this.composer.addPass(this.bloomPass);

    // Dramatic Night Horizon + Cyber Sunset Sky Dome
    this.skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uSpeedRatio: { value: 0 },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(wp.xyz);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uSpeedRatio;
        varying vec3 vWorldDir;

        void main() {
          float h = clamp(vWorldDir.y, -0.2, 1.0);
          vec3 zenith = vec3(0.015, 0.025, 0.075);
          vec3 mid = vec3(0.055, 0.06, 0.18);
          vec3 horizon = mix(vec3(0.95, 0.34, 0.08), vec3(0.08, 0.65, 0.95), 0.35 + 0.2 * sin(uTime * 0.2));

          vec3 col = mix(horizon, mid, smoothstep(-0.02, 0.18, h));
          col = mix(col, zenith, smoothstep(0.14, 0.65, h));

          // Distant Glowing Cyber Sun near -Z horizon
          vec3 sunDir = normalize(vec3(0.0, 0.12, -1.0));
          float sunDot = max(dot(normalize(vWorldDir), sunDir), 0.0);
          float sunDisc = smoothstep(0.9965, 0.9978, sunDot);
          float sunHalo = pow(sunDot, 22.0) * 0.65;
          col += vec3(1.0, 0.48, 0.14) * (sunDisc * 1.4 + sunHalo);

          // Twinkling horizon stars
          float star = fract(sin(dot(floor(vWorldDir.xz * 260.0), vec2(12.9898, 78.233))) * 43758.5453);
          if (h > 0.18 && star > 0.993) {
            col += vec3(0.85, 0.92, 1.0) * (0.4 + 0.4 * sin(uTime * 2.5 + star * 20.0));
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(260, 32, 24),
      this.skyMaterial,
    );
    this.scene.add(skyDome);

    // Rich Lighting
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 1.3);
    this.scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xfef3c7, 2.1);
    keyLight.position.set(16, 28, 12);
    this.scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.8);
    rimLight.position.set(-18, 12, -26);
    this.scene.add(rimLight);

    // Wet Asphalt Procedural Road + Ground Plane
    this.roadTex = createAsphaltTexture();
    const roadGeo = new THREE.PlaneGeometry(14.6, 260, 24, 60);
    roadGeo.rotateX(-Math.PI / 2);
    const roadMat = new THREE.MeshStandardMaterial({
      map: this.roadTex,
      roughness: 0.28,
      metalness: 0.45,
    });
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.position.set(0, 0, -90);
    this.scene.add(roadMesh);

    // Glowing Side Neon Curbs
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.35, 260),
        new THREE.MeshStandardMaterial({
          color: side === -1 ? 0x0ea5e9 : 0xf97316,
          emissive: side === -1 ? 0x0284c7 : 0xea580c,
          emissiveIntensity: 1.9,
          roughness: 0.2,
          metalness: 0.8,
        }),
      );
      rail.position.set(side * 7.45, 0.18, -90);
      this.scene.add(rail);
    }

    // Highway Side Cyber Grid Terrain
    const terrainMat = new THREE.MeshStandardMaterial({
      color: 0x070c18,
      roughness: 0.85,
      metalness: 0.3,
    });
    const terrain = new THREE.Mesh(
      new THREE.PlaneGeometry(360, 300),
      terrainMat,
    );
    terrain.rotation.x = -Math.PI / 2;
    terrain.position.set(0, -0.04, -100);
    this.scene.add(terrain);

    // Repeating Highway Metropolis + Light Towers (36 segments)
    for (let i = 0; i < 36; i++) {
      const seg = this.createTrackSegment(-i * 7.2);
      this.scene.add(seg);
      this.segments.push(seg);
    }

    // Overhead Illuminated Cyber Gantries (every 36m)
    for (let i = 0; i < 7; i++) {
      const gantry = this.createHighwayGantry(-i * 38);
      this.scene.add(gantry);
      this.gantries.push(gantry);
    }

    // Player TypeX GT Supercar (Compact & Sleek, Always Leading Ahead!)
    this.playerCar = this.buildSupercar(0x2563eb, 0xf97316, true);
    this.playerCar.scale.setScalar(0.6);
    this.playerCar.position.set(0, 0, 1.0);
    this.scene.add(this.playerCar);

    // 3 Rival AI Supercars
    const botThemes: [number, number][] = [
      [0xe11d48, 0xfb7185],
      [0x059669, 0x34d399],
      [0x7c3aed, 0xc084fc],
    ];
    const lanes = [-3.6, 3.6, -1.8];
    botThemes.forEach(([bodyCol, glowCol], idx) => {
      const bot = this.buildSupercar(bodyCol, glowCol, false);
      bot.scale.setScalar(0.58);
      bot.position.set(lanes[idx] ?? 0, 0, -5);
      this.scene.add(bot);
      this.botCars.push(bot);
    });

    // Exhaust / Spark Particle Pool
    const sparkGeo = new THREE.BoxGeometry(0.08, 0.08, 0.24);
    for (let i = 0; i < 42; i++) {
      const mesh = new THREE.Mesh(
        sparkGeo,
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xf97316 : 0x38bdf8,
          transparent: true,
          opacity: 0,
        }),
      );
      mesh.visible = false;
      this.scene.add(mesh);
      this.exhaustPool.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.4,
      });
    }

    // Warp-speed Motion Blur Streaks (subtle perimeter)
    const pCount = 120;
    const pPos = new Float32Array(pCount * 3);
    this.particleVel = new Float32Array(pCount);
    for (let i = 0; i < pCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      pPos[i * 3] = side * (6.5 + Math.random() * 14);
      pPos[i * 3 + 1] = 0.6 + Math.random() * 9;
      pPos[i * 3 + 2] = -Math.random() * 140;
      this.particleVel[i] = 0.8 + Math.random() * 0.9;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xe2e8f0,
      size: 0.14,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
    });
    this.speedParticles = new THREE.Points(pGeo, pMat);
    this.scene.add(this.speedParticles);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.animate();
  }

  private buildSupercar(
    primaryColor: number,
    accentColor: number,
    isPlayer: boolean,
  ): THREE.Group {
    const group = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: primaryColor,
      metalness: 0.82,
      roughness: 0.18,
    });
    const carbonMat = new THREE.MeshStandardMaterial({
      color: 0x0b0f17,
      metalness: 0.55,
      roughness: 0.38,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x020617,
      metalness: 0.95,
      roughness: 0.08,
    });
    const accentGlowMat = new THREE.MeshBasicMaterial({ color: accentColor });

    // Lower chassis & front splitter
    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(2.04, 0.42, 4.55),
      bodyMat,
    );
    chassis.position.set(0, 0.4, 0);
    group.add(chassis);

    const splitter = new THREE.Mesh(
      new THREE.BoxGeometry(2.14, 0.1, 0.6),
      carbonMat,
    );
    splitter.position.set(0, 0.2, -2.25);
    group.add(splitter);

    // Sculpted Aero Canopy
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.52, 0.4, 2.15),
      glassMat,
    );
    cabin.position.set(0, 0.78, 0.12);
    group.add(cabin);

    // Center Neon Racing Stripe
    const hoodStripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.03, 1.85),
      accentGlowMat,
    );
    hoodStripe.position.set(0, 0.62, -1.22);
    group.add(hoodStripe);

    // Carbon GT Wing & Pylons
    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.08, 0.45),
      carbonMat,
    );
    wing.position.set(0, 1.05, 2.02);
    group.add(wing);

    for (const sx of [-0.72, 0.72]) {
      const pylon = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.42, 0.26),
        carbonMat,
      );
      pylon.position.set(sx, 0.82, 1.98);
      group.add(pylon);
    }

    // 4 Wide Performance Tires + Glowing Brake Discs
    const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 18);
    wheelGeo.rotateZ(Math.PI / 2);
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.9,
      roughness: 0.2,
    });
    const wheelCoords: [number, number][] = [
      [-1.02, -1.36],
      [1.02, -1.36],
      [-1.02, 1.38],
      [1.02, 1.38],
    ];
    for (const [wx, wz] of wheelCoords) {
      const tire = new THREE.Mesh(wheelGeo, carbonMat);
      tire.position.set(wx, 0.36, wz);
      group.add(tire);
      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.2, 0.3, 10).rotateZ(Math.PI / 2),
        rimMat,
      );
      rim.position.copy(tire.position);
      group.add(rim);
    }

    // LED Taillight Bar + Exhaust Afterburner Cones
    const tailMat = new THREE.MeshBasicMaterial({
      color: isPlayer ? 0xf97316 : 0xf43f5e,
    });
    const tailBar = new THREE.Mesh(
      new THREE.BoxGeometry(1.88, 0.12, 0.08),
      tailMat,
    );
    tailBar.position.set(0, 0.52, 2.29);
    group.add(tailBar);

    // Underglow Aura
    const under = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 4.1),
      new THREE.MeshBasicMaterial({
        color: isPlayer ? 0x38bdf8 : accentColor,
        transparent: true,
        opacity: isPlayer ? 0.35 : 0.2,
        side: THREE.DoubleSide,
      }),
    );
    under.rotation.x = -Math.PI / 2;
    under.position.y = 0.04;
    group.add(under);

    if (isPlayer) {
      for (const ex of [-0.46, 0.46]) {
        const coneGeo = new THREE.ConeGeometry(0.14, 0.9, 10);
        coneGeo.rotateX(Math.PI / 2);
        const flame = new THREE.Mesh(
          coneGeo,
          new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.85,
          }),
        );
        flame.position.set(ex, 0.32, 2.65);
        group.add(flame);
        this.playerFlames.push(flame);
      }
    }

    return group;
  }

  private createTrackSegment(zPos: number): THREE.Group {
    const seg = new THREE.Group();
    seg.position.z = zPos;

    // Alternating Neon Pylons + Towers on left & right
    for (const side of [-1, 1]) {
      const col = side === -1 ? 0x0ea5e9 : 0xf97316;
      // Sleek light pole
      const pole = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 4.4, 0.14),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8 }),
      );
      pole.position.set(side * 8.1, 2.2, 0);
      seg.add(pole);

      const beacon = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.1, 0.18),
        new THREE.MeshBasicMaterial({ color: col }),
      );
      beacon.position.set(side * 7.55, 4.35, 0);
      seg.add(beacon);

      // Background skyline building
      const bh = 8 + ((Math.abs(zPos * 19 + side * 7) % 24) | 0);
      const tower = new THREE.Mesh(
        new THREE.BoxGeometry(6.5, bh, 5.2),
        new THREE.MeshStandardMaterial({
          color: 0x0b1222,
          roughness: 0.7,
          metalness: 0.4,
        }),
      );
      tower.position.set(side * (16 + Math.random() * 5), bh / 2, 0);
      seg.add(tower);

      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, bh * 0.85, 0.25),
        new THREE.MeshBasicMaterial({ color: col }),
      );
      strip.position.set(
        tower.position.x - side * 3.28,
        bh * 0.48,
        1.2,
      );
      seg.add(strip);
    }

    return seg;
  }

  private createHighwayGantry(zPos: number): THREE.Group {
    const g = new THREE.Group();
    g.position.z = zPos;

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.85,
      roughness: 0.25,
    });
    const pillarGeo = new THREE.BoxGeometry(0.45, 7.2, 0.45);
    const leftP = new THREE.Mesh(pillarGeo, frameMat);
    leftP.position.set(-7.9, 3.6, 0);
    g.add(leftP);

    const rightP = new THREE.Mesh(pillarGeo, frameMat);
    rightP.position.set(7.9, 3.6, 0);
    g.add(rightP);

    const arch = new THREE.Mesh(
      new THREE.BoxGeometry(16.4, 0.55, 0.65),
      frameMat,
    );
    arch.position.set(0, 7.1, 0);
    g.add(arch);

    // Center glowing neon bar
    const neonBar = new THREE.Mesh(
      new THREE.BoxGeometry(12.0, 0.14, 0.7),
      new THREE.MeshBasicMaterial({ color: 0xf97316 }),
    );
    neonBar.position.set(0, 6.85, 0);
    g.add(neonBar);

    return g;
  }

  private spawnExhaustSpark(): void {
    const slot = this.exhaustPool.find((p) => p.life <= 0);
    if (!slot) return;
    slot.life = slot.maxLife;
    slot.mesh.visible = true;
    const ox = (Math.random() - 0.5) * 0.9;
    slot.mesh.position.set(
      this.playerCar.position.x + ox,
      0.22 + Math.random() * 0.18,
      this.playerCar.position.z + 1.55,
    );
    slot.vel.set(
      (Math.random() - 0.5) * 1.4,
      0.4 + Math.random() * 1.2,
      8 + Math.random() * 10,
    );
  }

  public updateState(next: RaceSceneState): void {
    this.targetState = next;
  }

  public getTurnPan(): number {
    return THREE.MathUtils.clamp(Math.sin(this.turnAngle) * 0.7, -0.8, 0.8);
  }

  private handleResize(): void {
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 260);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
  }

  private animate = (): void => {
    this.animFrameId = window.requestAnimationFrame(this.animate);
    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    const targetSpd = Math.min(28 + this.targetState.wpm * 0.82, 165);
    const boostMult = this.targetState.nitroActive ? 1.38 : 1.0;
    this.currentSpeed = THREE.MathUtils.lerp(
      this.currentSpeed,
      targetSpd * boostMult,
      0.1,
    );

    const dz = this.currentSpeed * dt;
    this.roadScroll += dz * 0.12;
    this.turnAngle += dz * 0.02;
    const uTime = this.skyMaterial.uniforms["uTime"];
    if (uTime) uTime.value = now * 0.001;
    const uSpeed = this.skyMaterial.uniforms["uSpeedRatio"];
    if (uSpeed) uSpeed.value = this.currentSpeed / 180;

    // Scroll asphalt texture seamlessly
    this.roadTex.offset.y = -this.roadScroll * 0.25;

    // Dynamic winding curve wave
    const curveX = (z: number): number =>
      Math.sin(this.turnAngle + z * 0.028) * 3.8;

    // Recycle side skyline segments & gantries
    for (const seg of this.segments) {
      seg.position.z += dz;
      if (seg.position.z > 12) seg.position.z -= 36 * 7.2;
      seg.position.x = curveX(seg.position.z);
    }
    for (const g of this.gantries) {
      g.position.z += dz;
      if (g.position.z > 10) g.position.z -= 7 * 38;
      g.position.x = curveX(g.position.z);
    }

    // Player supercar smoothly ahead on track (framed cleanly above visor)
    const pZ = -0.9;
    const targetPX = curveX(pZ) + Math.sin(this.turnAngle * 1.4) * 1.1;
    const prevX = this.playerCar.position.x;
    this.playerCar.position.x = THREE.MathUtils.lerp(prevX, targetPX, 0.14);
    this.playerCar.position.z = pZ;
    const steer = this.playerCar.position.x - prevX;
    this.playerCar.rotation.z = THREE.MathUtils.lerp(
      this.playerCar.rotation.z,
      -steer * 0.35,
      0.18,
    );
    this.playerCar.rotation.y = THREE.MathUtils.lerp(
      this.playerCar.rotation.y,
      -steer * 0.45,
      0.16,
    );

    // Exhaust flames + sparks on Nitro / Speed
    const flameScaleZ = this.targetState.nitroActive
      ? 1.85 + Math.random() * 0.65
      : 0.4 + (this.currentSpeed / 180) * 0.8;
    for (const fl of this.playerFlames) {
      fl.scale.set(
        this.targetState.nitroActive ? 1.3 : 0.85,
        this.targetState.nitroActive ? 1.3 : 0.85,
        flameScaleZ,
      );
      (fl.material as THREE.MeshBasicMaterial).color.setHex(
        this.targetState.nitroActive ? 0xf97316 : 0x38bdf8,
      );
    }
    if (this.currentSpeed > 45 && Math.random() < (this.targetState.nitroActive ? 0.85 : 0.35)) {
      this.spawnExhaustSpark();
    }
    for (const sp of this.exhaustPool) {
      if (sp.life <= 0) continue;
      sp.life -= dt;
      sp.mesh.position.addScaledVector(sp.vel, dt);
      const m = sp.mesh.material as THREE.MeshBasicMaterial;
      m.opacity = Math.max(0, sp.life / sp.maxLife);
      if (sp.life <= 0) sp.mesh.visible = false;
    }

    // Bots positioned accurately by real progress delta
    const laneOffsets = [-3.6, 3.6, -1.7];
    this.botCars.forEach((bot, idx) => {
      const botProg = this.targetState.botsProgress[idx] ?? 0;
      const diff = botProg - this.targetState.playerProgress - 0.04;
      const targetZ = pZ - THREE.MathUtils.clamp(diff * 125, -18, 42);
      bot.position.z = THREE.MathUtils.lerp(bot.position.z, targetZ, 0.08);
      bot.position.x = THREE.MathUtils.lerp(
        bot.position.x,
        curveX(bot.position.z) + (laneOffsets[idx] ?? 0),
        0.09,
      );
    });

    // Warp particles along side walls
    const posAttr = this.speedParticles.geometry.getAttribute(
      "position",
    ) as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      let z = posAttr.getZ(i) + dz * 1.45 * (this.particleVel[i] ?? 1);
      if (z > 8) z = -140 - Math.random() * 20;
      posAttr.setZ(i, z);
    }
    posAttr.needsUpdate = true;

    // Cinematic Spring-Damper Chase Camera + Speed FOV Surge
    const jitterX =
      (Math.random() - 0.5) * this.targetState.errorJitter * 0.45;
    const jitterY =
      (Math.random() - 0.5) * this.targetState.errorJitter * 0.25;

    const desiredCamX = this.playerCar.position.x * 0.86 + jitterX;
    this.camera.position.x = THREE.MathUtils.lerp(
      this.camera.position.x,
      desiredCamX,
      0.1,
    );
    this.camera.position.y = 2.32 + jitterY;
    this.camera.position.z = 5.1;
    this.camera.rotation.z = THREE.MathUtils.lerp(
      this.camera.rotation.z,
      -steer * 0.2,
      0.1,
    );
    this.camera.lookAt(
      curveX(-24) * 0.72 + this.playerCar.position.x * 0.28,
      1.05,
      -18,
    );

    const desiredFov =
      60 +
      Math.min(18, (this.currentSpeed / 160) * 14) +
      (this.targetState.nitroActive ? 6 : 0);
    if (Math.abs(this.camera.fov - desiredFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, desiredFov, 0.08);
      this.camera.updateProjectionMatrix();
    }

    this.composer.render();
  };

  public dispose(): void {
    window.cancelAnimationFrame(this.animFrameId);
    this.resizeObserver.disconnect();
    this.roadTex.dispose();
    this.renderer.dispose();
  }
}
