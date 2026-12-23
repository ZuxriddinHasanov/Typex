import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

export type ProjectedAsteroid = {
  id: number;
  word: string;
  typedLen: number;
  screenX: number;
  screenY: number;
  locked: boolean;
};

export type AsteroidProjection = ProjectedAsteroid;

type AsteroidEntity = {
  id: number;
  word: string;
  typedLen: number;
  group: THREE.Group;
  crust: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  vel: THREE.Vector3;
  rotSpeed: THREE.Vector3;
  targetX: number;
  baseRadius: number;
};

type DefenseTurret = {
  group: THREE.Group;
  barrelPivot: THREE.Group;
  muzzleOffset: THREE.Vector3;
  recoil: number;
};

type TurretLaser = {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
};

type DebrisParticle = {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
};

export class MeteorDefenseScene {
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private shieldMesh: THREE.Mesh;
  private shieldMat: THREE.ShaderMaterial;
  private hitPoints: THREE.Vector3[] = Array.from(
    { length: 5 },
    () => new THREE.Vector3(0, -100, 0),
  );
  private hitTimes: number[] = [-99, -99, -99, -99, -99];
  private hitWriteIdx = 0;
  private shieldHitCount = 0;

  private cityGroup: THREE.Group;
  private buildings: {
    mesh: THREE.Mesh;
    vx: number;
    vy: number;
    rotZ: number;
    damaged: boolean;
  }[] = [];
  private turrets: DefenseTurret[] = [];
  private turretRoundRobin = 0;

  private asteroids: AsteroidEntity[] = [];
  private lockedId: number | null = null;
  private nextId = 1;

  private lasers: TurretLaser[] = [];
  private debrisPool: DebrisParticle[] = [];

  private wordQueue: string[] = [];
  private fallSpeed = 0.55;
  private spawnInterval = 2600;
  private maxConcurrent = 3;
  private spawnTimer = 0;
  private active = true;
  private cataclysmActive = false;
  private cataclysmTime = 0;
  private screenShake = 0;

  private onImpact: (word: string, pan: number) => void;
  private onProjectionUpdate: (items: ProjectedAsteroid[]) => void;

  private animFrameId = 0;
  private lastTime = performance.now();
  private clockStart = performance.now();
  private container: HTMLElement;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    onImpact: (word: string, pan: number) => void,
    onProjectionUpdate: (items: ProjectedAsteroid[]) => void,
  ) {
    this.container = container;
    this.onImpact = onImpact;
    this.onProjectionUpdate = onProjectionUpdate;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 260);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x040714, 0.015);

    this.camera = new THREE.PerspectiveCamera(54, width / height, 0.1, 260);
    this.camera.position.set(0, 2.2, 17.5);
    this.camera.lookAt(0, 0.9, 0);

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
      0.9,
      0.42,
      0.66,
    );
    this.composer.addPass(this.bloomPass);

    // Rich Atmospheric Lighting
    const hemi = new THREE.HemisphereLight(0x60a5fa, 0x090d1a, 1.15);
    this.scene.add(hemi);
    const rimSun = new THREE.DirectionalLight(0xfef3c7, 1.9);
    rimSun.position.set(14, 24, 14);
    this.scene.add(rimSun);
    const cityUnderGlow = new THREE.PointLight(0x0ea5e9, 4.5, 22);
    cityUnderGlow.position.set(0, -1.8, 2);
    this.scene.add(cityUnderGlow);

    // Deep Starry Night Sky
    const starCount = 1200;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 140;
      starPos[i * 3 + 1] = -8 + Math.random() * 68;
      starPos[i * 3 + 2] = -25 - Math.random() * 80;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    this.scene.add(
      new THREE.Points(
        starGeo,
        new THREE.PointsMaterial({
          color: 0xe2e8f0,
          size: 0.2,
          transparent: true,
          opacity: 0.8,
        }),
      ),
    );

    // Cyberpunk Citadel Metropolis Ground + Towers
    this.cityGroup = new THREE.Group();
    const basePlatform = new THREE.Mesh(
      new THREE.CylinderGeometry(11.6, 12.2, 0.7, 36),
      new THREE.MeshStandardMaterial({
        color: 0x090e1d,
        metalness: 0.75,
        roughness: 0.35,
      }),
    );
    basePlatform.position.set(0, -4.4, 0);
    this.cityGroup.add(basePlatform);

    // Subtle Holographic Perimeter Ring
    const perimeterRing = new THREE.Mesh(
      new THREE.TorusGeometry(11.6, 0.08, 8, 64),
      new THREE.MeshBasicMaterial({ color: 0x0ea5e9 }),
    );
    perimeterRing.rotation.x = Math.PI / 2;
    perimeterRing.position.set(0, -4.05, 0);
    this.cityGroup.add(perimeterRing);

    const winTex = this.createWindowTexture();
    const buildingMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      map: winTex,
      emissiveMap: winTex,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.65,
      roughness: 0.4,
      metalness: 0.5,
    });

    for (let i = 0; i < 28; i++) {
      const ang = (i / 28) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
      const dist = i < 6 ? Math.random() * 3.0 : 3.2 + Math.random() * 6.5;
      const bx = Math.cos(ang) * dist;
      const bz = Math.sin(ang) * dist * 0.55;
      const w = 0.75 + Math.random() * 0.85;
      const h = i < 5 ? 3.2 + Math.random() * 2.2 : 1.5 + Math.random() * 2.6;

      const bMesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, w),
        buildingMat.clone(),
      );
      bMesh.position.set(bx, -4.05 + h / 2, bz);
      this.cityGroup.add(bMesh);
      this.buildings.push({
        mesh: bMesh,
        vx: 0,
        vy: 0,
        rotZ: 0,
        damaged: false,
      });

      // Tall spires get aviation warning lights
      if (h > 3.1) {
        const spire = new THREE.Mesh(
          new THREE.ConeGeometry(0.14, 0.75, 4),
          new THREE.MeshBasicMaterial({ color: 0xf97316 }),
        );
        spire.position.set(bx, -4.05 + h + 0.35, bz);
        this.cityGroup.add(spire);
      }
    }

    // 4 Articulated Plasma Defense Turrets mounted around citadel rim!
    const turretAngles = [-2.4, -0.8, 0.8, 2.4];
    for (const ta of turretAngles) {
      const turret = this.buildDefenseTurret();
      turret.group.position.set(
        Math.sin(ta) * 7.8,
        -3.75,
        Math.cos(ta) * 3.4,
      );
      this.cityGroup.add(turret.group);
      this.turrets.push(turret);
    }

    this.scene.add(this.cityGroup);

    // Custom GLSL Fresnel + Grid + Expanding Shockwave Hit Force-Field Dome!
    this.shieldMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color(0x0ea5e9) },
        uTime: { value: 0 },
        uHitPoints: { value: this.hitPoints },
        uHitTimes: { value: this.hitTimes },
        uHitCount: { value: 0 },
        uIntegrity: { value: 1.0 },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewPos;
        varying vec3 vWorldPos;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uTime;
        uniform vec3 uHitPoints[5];
        uniform float uHitTimes[5];
        uniform int uHitCount;
        uniform float uIntegrity;

        varying vec3 vNormal;
        varying vec3 vViewPos;
        varying vec3 vWorldPos;

        float hexGrid(vec3 p) {
          float g1 = abs(sin(p.x * 2.2 + p.z * 1.4));
          float g2 = abs(sin(p.y * 2.4 - p.x * 1.1));
          return smoothstep(0.92, 1.0, max(g1, g2));
        }

        void main() {
          vec3 n = normalize(vNormal);
          vec3 v = normalize(vViewPos);
          float fresnel = pow(clamp(1.0 - abs(dot(n, v)), 0.0, 1.0), 2.3);

          float grid = hexGrid(vWorldPos) * 0.28;
          float scan = smoothstep(0.94, 1.0, sin(vWorldPos.y * 2.5 - uTime * 3.0)) * 0.22;

          float wave = 0.0;
          for (int i = 0; i < 5; i++) {
            if (i >= uHitCount) break;
            float dist = distance(vWorldPos, uHitPoints[i]);
            float age = uTime - uHitTimes[i];
            if (age > 0.0 && age < 1.8) {
              float ring = smoothstep(1.4, 0.0, abs(dist - age * 11.0));
              wave += ring * (1.0 - age / 1.8);
            }
          }

          vec3 baseCol = mix(vec3(0.95, 0.22, 0.18), uColor, clamp(uIntegrity, 0.0, 1.0));
          vec3 finalCol = baseCol + vec3(wave * 1.2, wave * 0.4, wave * 0.4);
          float alpha = (fresnel * 0.68 + grid + scan + wave * 0.95) * 0.72;
          gl_FragColor = vec4(finalCol, clamp(alpha, 0.0, 0.95));
        }
      `,
    });

    this.shieldMesh = new THREE.Mesh(
      new THREE.SphereGeometry(11.8, 48, 32, 0, Math.PI * 2, 0, Math.PI * 0.56),
      this.shieldMat,
    );
    this.shieldMesh.position.set(0, -4.1, 0);
    this.scene.add(this.shieldMesh);

    // Pre-allocated Debris / Spark Pool
    const debGeo = new THREE.DodecahedronGeometry(0.16, 0);
    for (let i = 0; i < 120; i++) {
      const m = new THREE.Mesh(
        debGeo,
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xf97316 : 0x38bdf8,
          transparent: true,
          opacity: 0,
        }),
      );
      m.visible = false;
      this.scene.add(m);
      this.debrisPool.push({
        mesh: m,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.9,
      });
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.animate();
  }

  private createWindowTexture(): THREE.CanvasTexture {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#090d1a";
      ctx.fillRect(0, 0, 64, 128);
      for (let y = 6; y < 122; y += 10) {
        for (let x = 6; x < 58; x += 10) {
          if (Math.random() > 0.35) {
            ctx.fillStyle =
              Math.random() > 0.25 ? "#38bdf8" : "#f97316";
            ctx.fillRect(x, y, 5, 6);
          }
        }
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  private buildDefenseTurret(): DefenseTurret {
    const group = new THREE.Group();
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.85,
      roughness: 0.2,
    });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.56, 0.45, 10),
      metalMat,
    );
    group.add(base);

    const barrelPivot = new THREE.Group();
    barrelPivot.position.y = 0.25;
    group.add(barrelPivot);

    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.3, 0.52),
      metalMat,
    );
    barrelPivot.add(head);

    for (const bx of [-0.14, 0.14]) {
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.06, 0.95, 8).rotateX(Math.PI / 2),
        metalMat,
      );
      barrel.position.set(bx, 0.04, -0.45);
      barrelPivot.add(barrel);

      const tip = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 6, 6),
        glowMat,
      );
      tip.position.set(bx, 0.04, -0.94);
      barrelPivot.add(tip);
    }

    return {
      group,
      barrelPivot,
      muzzleOffset: new THREE.Vector3(0, 0.35, 0),
      recoil: 0,
    };
  }

  public startWave(
    words: string[],
    fallSpeed: number,
    spawnIntervalInput: number,
    maxConcurrent = 3,
  ): void {
    this.wordQueue = [...words];
    this.fallSpeed = fallSpeed;
    this.maxConcurrent = maxConcurrent;
    // GamesPage passes seconds (e.g. 2.6); handle both seconds & ms safely
    this.spawnInterval =
      spawnIntervalInput > 20 ? spawnIntervalInput : spawnIntervalInput * 1000;
    this.spawnTimer = 0;
    this.active = true;
    this.cataclysmActive = false;
    this.shieldHitCount = 0;
    const uHitCnt = this.shieldMat.uniforms["uHitCount"];
    if (uHitCnt) uHitCnt.value = 0;
    const uInteg = this.shieldMat.uniforms["uIntegrity"];
    if (uInteg) uInteg.value = 1.0;
    this.shieldMesh.visible = true;
    this.shieldMesh.scale.setScalar(1);
    this.spawnAsteroid();
  }

  public stop(): void {
    this.active = false;
  }

  public triggerCityCataclysm(): void {
    this.active = false;
    this.cataclysmActive = true;
    this.cataclysmTime = 0;
    this.screenShake = 1.25;
    const uInt = this.shieldMat.uniforms["uIntegrity"];
    if (uInt) uInt.value = 0.0;

    for (const b of this.buildings) {
      b.vx = (Math.random() - 0.5) * 4.5;
      b.vy = -0.6 - Math.random() * 1.4;
      b.rotZ = (Math.random() - 0.5) * 1.8;
    }
    this.spawnBurst(new THREE.Vector3(0, -1.5, 0), 0xf97316, 65, 16);
  }

  private spawnAsteroid(): void {
    if (
      !this.active ||
      this.wordQueue.length === 0 ||
      this.asteroids.length >= this.maxConcurrent
    ) {
      return;
    }
    const word = this.wordQueue.shift() ?? "kiber";

    const grp = new THREE.Group();
    const radius = 0.65 + Math.min(0.45, word.length * 0.05);

    const crustGeo = new THREE.IcosahedronGeometry(radius, 1);
    const pos = crustGeo.attributes["position"] as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const jitter = 0.78 + ((i * 73) % 100) / 260;
      pos.setXYZ(
        i,
        pos.getX(i) * jitter,
        pos.getY(i) * jitter,
        pos.getZ(i) * jitter,
      );
    }
    crustGeo.computeVertexNormals();

    // Solid cratered volcanic rock body with molten magma glow inside!
    const crust = new THREE.Mesh(
      crustGeo,
      new THREE.MeshStandardMaterial({
        color: 0x3b2f2f,
        emissive: 0x9a3412,
        emissiveIntensity: 0.75,
        roughness: 0.85,
        metalness: 0.2,
        flatShading: true,
      }),
    );
    grp.add(crust);

    // Subtle Glowing Molten Lava Core inside craters (smaller than crust!)
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.9,
    });
    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(radius * 0.82, 1),
      coreMat,
    );
    grp.add(core);

    const startX = (Math.random() - 0.5) * 10.5;
    const targetX = (Math.random() - 0.5) * 5.5;
    const startY = 6.2;
    const startZ = -1.4 + Math.random() * 1.8;
    grp.position.set(startX, startY, startZ);

    const dir = new THREE.Vector3(targetX - startX, -3.2 - startY, -startZ)
      .normalize()
      .multiplyScalar(this.fallSpeed);

    this.scene.add(grp);
    this.asteroids.push({
      id: this.nextId++,
      word,
      typedLen: 0,
      group: grp,
      crust,
      coreMat,
      vel: dir,
      rotSpeed: new THREE.Vector3(
        (Math.random() - 0.5) * 2.5,
        (Math.random() - 0.5) * 2.5,
        (Math.random() - 0.5) * 2.5,
      ),
      targetX,
      baseRadius: radius,
    });
  }

  public typeChar(char: string): {
    hit: boolean;
    destroyed: boolean;
    word?: string;
    pan: number;
    remainingCount: number;
  } {
    const res = this.handleKeyInput(char);
    return {
      hit: res.hit,
      destroyed: res.destroyed,
      ...(res.word ? { word: res.word } : {}),
      pan: res.pan ?? 0,
      remainingCount: this.wordQueue.length + this.asteroids.length,
    };
  }

  public handleKeyInput(char: string): {
    hit: boolean;
    destroyed: boolean;
    word?: string;
    pan?: number;
  } {
    if (!this.active) return { hit: false, destroyed: false };

    let target =
      this.lockedId !== null
        ? this.asteroids.find((a) => a.id === this.lockedId)
        : undefined;

    if (!target) {
      const candidates = this.asteroids
        .filter((a) => a.word[0]?.toLowerCase() === char.toLowerCase())
        .sort((a, b) => a.group.position.y - b.group.position.y);
      target = candidates[0];
      if (!target) return { hit: false, destroyed: false };
      this.lockedId = target.id;
    }

    const expected = target.word[target.typedLen];
    if (!expected || expected.toLowerCase() !== char.toLowerCase()) {
      return { hit: false, destroyed: false };
    }

    target.typedLen++;
    const dmgFrac = target.typedLen / Math.max(1, target.word.length);

    // Chip crust, shift magma core glow cyan as defense laser pierces!
    target.crust.scale.setScalar(Math.max(0.45, 1.0 - dmgFrac * 0.48));
    target.coreMat.color.setHex(0x38bdf8);

    // Fire nearest Plasma Defense Turret directly at locked meteor!
    this.fireTurretAt(target.group.position);
    this.spawnBurst(target.group.position, 0x38bdf8, 8, 7);

    const pan = THREE.MathUtils.clamp(target.group.position.x / 8, -0.9, 0.9);

    if (target.typedLen >= target.word.length) {
      const w = target.word;
      this.spawnBurst(target.group.position, 0xf97316, 26, 12);
      this.removeAsteroid(target.id);
      this.lockedId = null;
      return { hit: true, destroyed: true, word: w, pan };
    }

    return { hit: true, destroyed: false, word: target.word, pan };
  }

  private fireTurretAt(worldTarget: THREE.Vector3): void {
    const turret =
      this.turrets[this.turretRoundRobin % this.turrets.length];
    this.turretRoundRobin++;
    if (!turret) return;

    const start = turret.group.position.clone().add(turret.muzzleOffset);
    turret.barrelPivot.lookAt(worldTarget);
    turret.recoil = 0.25;

    const dir = worldTarget.clone().sub(start).normalize();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 2.2, 8).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    );
    beam.position.copy(start);
    beam.lookAt(worldTarget);
    this.scene.add(beam);

    this.lasers.push({
      mesh: beam,
      vel: dir.multiplyScalar(58),
      life: 0.45,
    });
  }

  private registerShieldHit(impactPos: THREE.Vector3): void {
    const t = (performance.now() - this.clockStart) * 0.001;
    const slot = this.hitPoints[this.hitWriteIdx];
    if (slot) slot.copy(impactPos);
    this.hitTimes[this.hitWriteIdx] = t;
    this.hitWriteIdx = (this.hitWriteIdx + 1) % 5;
    this.shieldHitCount = Math.min(5, this.shieldHitCount + 1);
    const uCnt = this.shieldMat.uniforms["uHitCount"];
    if (uCnt) uCnt.value = this.shieldHitCount;

    const uInt = this.shieldMat.uniforms["uIntegrity"];
    if (uInt) {
      const curInt = uInt.value as number;
      uInt.value = Math.max(0, curInt - 0.2);
    }

    // Slightly tilt nearest skyscraper
    let nearest = this.buildings[0];
    let bestD = Infinity;
    for (const b of this.buildings) {
      const d = Math.abs(b.mesh.position.x - impactPos.x);
      if (d < bestD) {
        bestD = d;
        nearest = b;
      }
    }
    if (nearest) {
      nearest.mesh.rotation.z += (Math.random() - 0.5) * 0.16;
    }
  }

  private removeAsteroid(id: number): void {
    const idx = this.asteroids.findIndex((a) => a.id === id);
    if (idx === -1) return;
    const ast = this.asteroids[idx];
    if (!ast) return;
    this.scene.remove(ast.group);
    ast.crust.geometry.dispose();
    (ast.crust.material as THREE.Material).dispose();
    ast.coreMat.dispose();
    this.asteroids.splice(idx, 1);
  }

  private spawnBurst(
    origin: THREE.Vector3,
    hexColor: number,
    count: number,
    speed: number,
  ): void {
    let spawned = 0;
    for (const p of this.debrisPool) {
      if (p.life > 0) continue;
      p.life = p.maxLife;
      p.mesh.visible = true;
      p.mesh.position.copy(origin);
      (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(hexColor);
      p.vel.set(
        (Math.random() - 0.5) * speed * 2,
        (Math.random() - 0.2) * speed * 1.8,
        (Math.random() - 0.5) * speed * 1.4,
      );
      spawned++;
      if (spawned >= count) break;
    }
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
    const t = (now - this.clockStart) * 0.001;
    this.lastTime = now;

    const uT = this.shieldMat.uniforms["uTime"];
    if (uT) uT.value = t;

    if (this.active) {
      this.spawnTimer += dt * 1000;
      if (this.spawnTimer >= this.spawnInterval) {
        this.spawnTimer = 0;
        this.spawnAsteroid();
      }

      const projected: ProjectedAsteroid[] = [];
      for (let i = this.asteroids.length - 1; i >= 0; i--) {
        const ast = this.asteroids[i];
        if (!ast) continue;
        ast.group.position.addScaledVector(ast.vel, dt);
        ast.group.rotation.x += ast.rotSpeed.x * dt;
        ast.group.rotation.y += ast.rotSpeed.y * dt;

        // Atmospheric entry flame sparks
        if (Math.random() < 0.35) {
          this.spawnBurst(ast.group.position, 0xf97316, 1, 2.2);
        }

        // Check Shield Dome collision
        if (ast.group.position.y <= -0.6) {
          const w = ast.word;
          const pan = THREE.MathUtils.clamp(ast.group.position.x / 8, -0.9, 0.9);
          this.registerShieldHit(ast.group.position);
          this.spawnBurst(ast.group.position, 0xf43f5e, 26, 11);
          this.screenShake = 0.75;
          if (this.lockedId === ast.id) this.lockedId = null;
          this.removeAsteroid(ast.id);
          this.onImpact(w, pan);
          continue;
        }

        // Project 3D coordinates to HUD label coordinates
        const v = ast.group.position.clone().project(this.camera);
        projected.push({
          id: ast.id,
          word: ast.word,
          typedLen: ast.typedLen,
          screenX: ((v.x + 1) / 2) * 100,
          screenY: ((-v.y + 1) / 2) * 100 - 4,
          locked: ast.id === this.lockedId,
        });
      }
      this.onProjectionUpdate(projected);
    } else if (this.cataclysmActive) {
      this.cataclysmTime += dt;
      if (this.cataclysmTime < 0.65) {
        this.shieldMesh.scale.setScalar(1 + this.cataclysmTime * 1.4);
      } else {
        this.shieldMesh.visible = false;
      }
      for (const b of this.buildings) {
        b.mesh.position.x += b.vx * dt;
        b.mesh.position.y += b.vy * dt;
        b.mesh.rotation.z += b.rotZ * dt;
      }
      this.onProjectionUpdate([]);
    }

    // Turret recoil recovery
    for (const tr of this.turrets) {
      tr.recoil = THREE.MathUtils.lerp(tr.recoil, 0, 0.2);
      tr.barrelPivot.position.z = tr.recoil;
    }

    // Update Plasma Beams
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const l = this.lasers[i];
      if (!l) continue;
      l.life -= dt;
      l.mesh.position.addScaledVector(l.vel, dt);
      if (l.life <= 0) {
        this.scene.remove(l.mesh);
        l.mesh.geometry.dispose();
        (l.mesh.material as THREE.Material).dispose();
        this.lasers.splice(i, 1);
      }
    }

    // Debris Pool Physics
    for (const p of this.debrisPool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.vel.y -= 5.2 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(
        0,
        p.life / p.maxLife,
      );
      if (p.life <= 0) p.mesh.visible = false;
    }

    this.screenShake = Math.max(0, this.screenShake - dt * 2.5);
    this.camera.position.x = (Math.random() - 0.5) * this.screenShake * 0.65;
    this.camera.position.y =
      2.2 + (Math.random() - 0.5) * this.screenShake * 0.45;
    this.camera.position.z = 17.5;
    this.camera.lookAt(0, 0.9, 0);

    this.composer.render();
  };

  public dispose(): void {
    window.cancelAnimationFrame(this.animFrameId);
    this.resizeObserver.disconnect();
    this.renderer.dispose();
  }
}
