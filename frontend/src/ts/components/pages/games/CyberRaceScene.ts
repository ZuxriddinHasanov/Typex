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
    ctx.fillStyle = "#111827";
    ctx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 6500; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const v = Math.floor(20 + Math.random() * 26);
      ctx.fillStyle = `rgb(${v},${v + 5},${v + 12})`;
      ctx.fillRect(x, y, 2, 2);
    }

    const grad = ctx.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0, "rgba(0,0,0,0.35)");
    grad.addColorStop(0.25, "rgba(56,189,248,0.06)");
    grad.addColorStop(0.5, "rgba(249,115,22,0.08)");
    grad.addColorStop(0.75, "rgba(56,189,248,0.06)");
    grad.addColorStop(1, "rgba(0,0,0,0.35)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Orange racing curbs
    ctx.fillStyle = "#f97316";
    ctx.fillRect(14, 0, 8, 512);
    ctx.fillRect(490, 0, 8, 512);

    // Crisp dashed lane dividers
    ctx.fillStyle = "rgba(226, 232, 240, 0.78)";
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

function createTireTreadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#090d16";
    ctx.fillRect(0, 0, 64, 128);
    ctx.fillStyle = "#334155";
    for (let y = 0; y < 128; y += 16) {
      ctx.fillRect(6, y, 22, 7);
      ctx.fillRect(36, y + 6, 22, 7);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export class CyberRaceScene {
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private roadTex: THREE.CanvasTexture;
  private tireTex: THREE.CanvasTexture;

  private playerCar: THREE.Group;
  private playerFlames: THREE.Mesh[] = [];
  private allWheels: THREE.Group[] = [];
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
    this.scene.fog = new THREE.FogExp2(0x060914, 0.011);

    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 450);
    this.camera.position.set(0, 2.35, 3.6);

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

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.8,
      0.4,
      0.7,
    );
    this.composer.addPass(this.bloomPass);

    // Horizon Glow Sunset + Stars Sky Shader
    this.skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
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
        varying vec3 vWorldDir;

        void main() {
          float h = clamp(vWorldDir.y, -0.2, 1.0);
          vec3 zenith = vec3(0.015, 0.025, 0.075);
          vec3 mid = vec3(0.055, 0.06, 0.18);
          vec3 horizon = mix(vec3(0.95, 0.34, 0.08), vec3(0.08, 0.65, 0.95), 0.35 + 0.2 * sin(uTime * 0.2));

          vec3 col = mix(horizon, mid, smoothstep(-0.02, 0.18, h));
          col = mix(col, zenith, smoothstep(0.14, 0.65, h));

          vec3 sunDir = normalize(vec3(0.0, 0.12, -1.0));
          float sunDot = max(dot(normalize(vWorldDir), sunDir), 0.0);
          float sunDisc = smoothstep(0.9965, 0.9978, sunDot);
          float sunHalo = pow(sunDot, 22.0) * 0.6;
          col += vec3(1.0, 0.48, 0.14) * (sunDisc * 1.3 + sunHalo);

          float star = fract(sin(dot(floor(vWorldDir.xz * 260.0), vec2(12.9898, 78.233))) * 43758.5453);
          if (h > 0.18 && star > 0.993) {
            col += vec3(0.85, 0.92, 1.0) * (0.4 + 0.4 * sin(uTime * 2.5 + star * 20.0));
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.scene.add(
      new THREE.Mesh(new THREE.SphereGeometry(260, 32, 24), this.skyMaterial),
    );

    // Rich Lighting
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 1.4);
    this.scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xfef3c7, 2.2);
    keyLight.position.set(16, 28, 12);
    this.scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.8);
    rimLight.position.set(-18, 12, -26);
    this.scene.add(rimLight);

    // Wet Asphalt Procedural Road + Ground Plane
    this.roadTex = createAsphaltTexture();
    this.tireTex = createTireTreadTexture();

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

    const terrain = new THREE.Mesh(
      new THREE.PlaneGeometry(360, 300),
      new THREE.MeshStandardMaterial({
        color: 0x070c18,
        roughness: 0.85,
        metalness: 0.3,
      }),
    );
    terrain.rotation.x = -Math.PI / 2;
    terrain.position.set(0, -0.04, -100);
    this.scene.add(terrain);

    for (let i = 0; i < 36; i++) {
      const seg = this.createTrackSegment(-i * 7.2);
      this.scene.add(seg);
      this.segments.push(seg);
    }

    for (let i = 0; i < 7; i++) {
      const gantry = this.createHighwayGantry(-i * 38);
      this.scene.add(gantry);
      this.gantries.push(gantry);
    }

    // Player GT Le Mans Prototype Supercar — clearly visible cleanly above typing box!
    this.playerCar = this.buildRealisticRaceCar(0x2563eb, 0xf97316, true);
    this.playerCar.scale.setScalar(0.68);
    this.playerCar.position.set(0, 0, -3.6);
    this.scene.add(this.playerCar);

    // 3 Rival AI Race Cars
    const botThemes: [number, number][] = [
      [0xe11d48, 0xfb7185],
      [0x059669, 0x34d399],
      [0x7c3aed, 0xc084fc],
    ];
    const lanes = [-3.6, 3.6, -1.8];
    botThemes.forEach(([bodyCol, glowCol], idx) => {
      const bot = this.buildRealisticRaceCar(bodyCol, glowCol, false);
      bot.scale.setScalar(0.66);
      bot.position.set(lanes[idx] ?? 0, 0, -9);
      this.scene.add(bot);
      this.botCars.push(bot);
    });

    // Exhaust / Tire Smoke Spark Pool
    const sparkGeo = new THREE.BoxGeometry(0.08, 0.08, 0.24);
    for (let i = 0; i < 48; i++) {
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

    // Motion Blur Perimeter Streaks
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
    this.speedParticles = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({
        color: 0xe2e8f0,
        size: 0.14,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.scene.add(this.speedParticles);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.animate();
  }

  private buildSpinningWheel(accentColor: number): THREE.Group {
    const wheelPivot = new THREE.Group();

    const tireMat = new THREE.MeshStandardMaterial({
      map: this.tireTex,
      roughness: 0.72,
      metalness: 0.15,
    });
    const tire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.4, 0.34, 24).rotateZ(Math.PI / 2),
      tireMat,
    );
    wheelPivot.add(tire);

    // Metallic rim & 5 spinning alloy spokes + glowing brake rotor
    const alloyMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.92,
      roughness: 0.15,
    });
    const rimRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.035, 8, 20).rotateY(Math.PI / 2),
      alloyMat,
    );
    rimRing.position.x = 0.16;
    wheelPivot.add(rimRing);

    const rimRingInner = rimRing.clone();
    rimRingInner.position.x = -0.16;
    wheelPivot.add(rimRingInner);

    for (let s = 0; s < 5; s++) {
      const angle = (s / 5) * Math.PI * 2;
      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.44, 0.045),
        alloyMat,
      );
      spoke.rotation.x = angle;
      wheelPivot.add(spoke);
    }

    // Glowing brake disc inside hub
    const brakeGlow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.24, 16).rotateZ(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: accentColor }),
    );
    wheelPivot.add(brakeGlow);

    this.allWheels.push(wheelPivot);
    return wheelPivot;
  }

  private buildRealisticRaceCar(
    primaryColor: number,
    accentColor: number,
    isPlayer: boolean,
  ): THREE.Group {
    const group = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: primaryColor,
      metalness: 0.85,
      roughness: 0.16,
    });
    const carbonMat = new THREE.MeshStandardMaterial({
      color: 0x0b0f17,
      metalness: 0.55,
      roughness: 0.35,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x020617,
      metalness: 0.96,
      roughness: 0.06,
    });
    const accentGlowMat = new THREE.MeshBasicMaterial({ color: accentColor });

    // Sculpted Extrude Side Profile (Aerodynamic Sloped Nose -> Teardrop Canopy -> Diffuser)
    const sideProfile = new THREE.Shape();
    sideProfile.moveTo(-2.35, 0.18);
    sideProfile.lineTo(-2.42, 0.32);
    sideProfile.quadraticCurveTo(-1.85, 0.56, -1.0, 0.62);
    sideProfile.quadraticCurveTo(-0.4, 1.02, 0.35, 1.0);
    sideProfile.lineTo(1.65, 0.72);
    sideProfile.lineTo(2.38, 0.66);
    sideProfile.lineTo(2.42, 0.22);
    sideProfile.lineTo(-2.35, 0.18);

    const chassisGeo = new THREE.ExtrudeGeometry(sideProfile, {
      depth: 1.88,
      bevelEnabled: true,
      bevelThickness: 0.12,
      bevelSize: 0.1,
      bevelSegments: 3,
    });
    // Rotate so length goes along Z (-Z forward, +Z rear) and center width on X
    chassisGeo.translate(0, 0, -0.94);
    chassisGeo.rotateY(-Math.PI / 2);
    const chassis = new THREE.Mesh(chassisGeo, bodyMat);
    group.add(chassis);

    // Wide Wheel Arch Side Skirts
    for (const sx of [-1.02, 1.02]) {
      const skirt = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.22, 4.35),
        carbonMat,
      );
      skirt.position.set(sx, 0.24, 0);
      group.add(skirt);
    }

    // Front Carbon Aero Splitter
    const splitter = new THREE.Mesh(
      new THREE.BoxGeometry(2.26, 0.08, 0.55),
      carbonMat,
    );
    splitter.position.set(0, 0.16, -2.36);
    group.add(splitter);

    // Smoked Bubble Canopy Cockpit
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.38, 0.38, 1.75),
      glassMat,
    );
    cabin.position.set(0, 0.86, 0.05);
    group.add(cabin);

    // Neon Center Racing Stripe
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.04, 2.3),
      accentGlowMat,
    );
    stripe.position.set(0, 0.62, -1.25);
    group.add(stripe);

    // High-Downforce Swan-Neck GT Rear Wing
    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(2.38, 0.07, 0.48),
      carbonMat,
    );
    wing.position.set(0, 1.16, 2.12);
    group.add(wing);

    const wingTipMat = accentGlowMat;
    for (const sx of [-1.18, 1.18]) {
      const endplate = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.36, 0.56),
        wingTipMat,
      );
      endplate.position.set(sx, 1.14, 2.12);
      group.add(endplate);
    }
    for (const sx of [-0.65, 0.65]) {
      const strut = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 0.48, 0.22),
        carbonMat,
      );
      strut.position.set(sx, 0.88, 2.08);
      group.add(strut);
    }

    // 4 Real Spinning Multi-Spoke Wheels + Glowing Calipers
    const wheelCoords: [number, number][] = [
      [-1.08, -1.45],
      [1.08, -1.45],
      [-1.08, 1.42],
      [1.08, 1.42],
    ];
    for (const [wx, wz] of wheelCoords) {
      const wGroup = this.buildSpinningWheel(
        isPlayer ? 0xf97316 : accentColor,
      );
      wGroup.position.set(wx, 0.4, wz);
      group.add(wGroup);
    }

    // Glowing LED Taillight Strip + Rear Diffuser
    const tailBar = new THREE.Mesh(
      new THREE.BoxGeometry(1.94, 0.14, 0.1),
      new THREE.MeshBasicMaterial({
        color: isPlayer ? 0xf97316 : 0xf43f5e,
      }),
    );
    tailBar.position.set(0, 0.55, 2.42);
    group.add(tailBar);

    const diffuser = new THREE.Mesh(
      new THREE.BoxGeometry(1.65, 0.18, 0.28),
      carbonMat,
    );
    diffuser.position.set(0, 0.22, 2.38);
    group.add(diffuser);

    // Underglow Aura
    const under = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 4.4),
      new THREE.MeshBasicMaterial({
        color: isPlayer ? 0x38bdf8 : accentColor,
        transparent: true,
        opacity: isPlayer ? 0.36 : 0.22,
        side: THREE.DoubleSide,
      }),
    );
    under.rotation.x = -Math.PI / 2;
    under.position.y = 0.04;
    group.add(under);

    // Twin Volumetric Nitro Afterburner Exhaust Cones
    if (isPlayer) {
      for (const ex of [-0.46, 0.46]) {
        const pipe = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.11, 0.3, 10).rotateX(Math.PI / 2),
          carbonMat,
        );
        pipe.position.set(ex, 0.32, 2.44);
        group.add(pipe);

        const coneGeo = new THREE.ConeGeometry(0.16, 1.05, 10).rotateX(
          Math.PI / 2,
        );
        const flame = new THREE.Mesh(
          coneGeo,
          new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.9,
          }),
        );
        flame.position.set(ex, 0.32, 2.9);
        group.add(flame);
        this.playerFlames.push(flame);
      }
    }

    return group;
  }

  private createTrackSegment(zPos: number): THREE.Group {
    const seg = new THREE.Group();
    seg.position.z = zPos;

    for (const side of [-1, 1]) {
      const col = side === -1 ? 0x0ea5e9 : 0xf97316;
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
      strip.position.set(tower.position.x - side * 3.28, bh * 0.48, 1.2);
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
    const ox = (Math.random() - 0.5) * 1.1;
    slot.mesh.position.set(
      this.playerCar.position.x + ox,
      0.24 + Math.random() * 0.18,
      this.playerCar.position.z + 1.85,
    );
    slot.vel.set(
      (Math.random() - 0.5) * 1.6,
      0.4 + Math.random() * 1.3,
      9 + Math.random() * 12,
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

    const targetSpd = Math.min(28 + this.targetState.wpm * 0.85, 165);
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

    // Spin EVERY car wheel & tread realistically based on km/h!
    const wheelSpin = dz * 2.4;
    for (const w of this.allWheels) {
      w.rotation.x -= wheelSpin;
    }

    this.roadTex.offset.y = -this.roadScroll * 0.25;

    const curveX = (z: number): number =>
      Math.sin(this.turnAngle + z * 0.028) * 3.8;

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

    // Player race car placed FURTHER FORWARD in clear center-lower third above visor!
    const pZ = -3.8;
    const targetPX = curveX(pZ) + Math.sin(this.turnAngle * 1.4) * 1.0;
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

    const flameScaleZ = this.targetState.nitroActive
      ? 1.9 + Math.random() * 0.65
      : 0.45 + (this.currentSpeed / 180) * 0.85;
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
    if (
      this.currentSpeed > 40 &&
      Math.random() < (this.targetState.nitroActive ? 0.88 : 0.4)
    ) {
      this.spawnExhaustSpark();
    }
    for (const sp of this.exhaustPool) {
      if (sp.life <= 0) continue;
      sp.life -= dt;
      sp.mesh.position.addScaledVector(sp.vel, dt);
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(
        0,
        sp.life / sp.maxLife,
      );
      if (sp.life <= 0) sp.mesh.visible = false;
    }

    const laneOffsets = [-3.6, 3.6, -1.7];
    this.botCars.forEach((bot, idx) => {
      const botProg = this.targetState.botsProgress[idx] ?? 0;
      const diff = botProg - this.targetState.playerProgress - 0.04;
      const targetZ = pZ - THREE.MathUtils.clamp(diff * 125, -12, 42);
      bot.position.z = THREE.MathUtils.lerp(bot.position.z, targetZ, 0.08);
      bot.position.x = THREE.MathUtils.lerp(
        bot.position.x,
        curveX(bot.position.z) + (laneOffsets[idx] ?? 0),
        0.09,
      );
    });

    const posAttr = this.speedParticles.geometry.getAttribute(
      "position",
    ) as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      let z = posAttr.getZ(i) + dz * 1.45 * (this.particleVel[i] ?? 1);
      if (z > 8) z = -140 - Math.random() * 20;
      posAttr.setZ(i, z);
    }
    posAttr.needsUpdate = true;

    const jitterX =
      (Math.random() - 0.5) * this.targetState.errorJitter * 0.45;
    const jitterY =
      (Math.random() - 0.5) * this.targetState.errorJitter * 0.25;

    const desiredCamX = this.playerCar.position.x * 0.85 + jitterX;
    this.camera.position.x = THREE.MathUtils.lerp(
      this.camera.position.x,
      desiredCamX,
      0.1,
    );
    this.camera.position.y = 2.4 + jitterY;
    this.camera.position.z = 3.5;
    this.camera.rotation.z = THREE.MathUtils.lerp(
      this.camera.rotation.z,
      -steer * 0.2,
      0.1,
    );
    this.camera.lookAt(
      curveX(-24) * 0.72 + this.playerCar.position.x * 0.28,
      0.65,
      -24,
    );

    const desiredFov =
      58 +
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
    this.tireTex.dispose();
    this.renderer.dispose();
  }
}
