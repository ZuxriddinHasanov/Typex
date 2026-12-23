import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

type LaserBolt = {
  mesh: THREE.Group;
  vel: THREE.Vector3;
  life: number;
};

type ExplosionParticle = {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
};

type SpaceAsteroid = {
  mesh: THREE.Mesh;
  rotSpeed: THREE.Vector3;
  speedZ: number;
};

export class BossDefenseScene {
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private nebulaMat: THREE.ShaderMaterial;
  private planetGroup: THREE.Group;
  private starField: THREE.Points;
  private spaceRocks: SpaceAsteroid[] = [];

  private playerShip: THREE.Group;
  private playerFlames: THREE.Mesh[] = [];
  private enemyUFOs: {
    group: THREE.Group;
    rimRing: THREE.Group;
    shieldMat: THREE.ShaderMaterial;
    alive: boolean;
    explodeAt: number;
    laneOffset: number;
    speedPhase: number;
    baseZ: number;
    isMothership: boolean;
  }[] = [];

  private playerBolts: LaserBolt[] = [];
  private enemyBolts: LaserBolt[] = [];
  private particlePool: ExplosionParticle[] = [];
  private bossLaserFlash = 0;

  private targetEnemyIdx = 0;
  private dangerLevel = 0;
  private progressLevel = 0;
  private shootCooldown = 0;
  private barrelSide = 1;
  private playerRecoilZ = 0;
  private cameraShake = 0;

  private animFrameId = 0;
  private lastTime = performance.now();
  private container: HTMLElement;
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement) {
    this.container = container;
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 260);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.1, 450);
    this.camera.position.set(0, 2.2, 7.6);
    this.camera.lookAt(0, 0.85, -16);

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
      0.95,
      0.45,
      0.62,
    );
    this.composer.addPass(this.bloomPass);

    // Volumetric Deep-Space Nebula Dome
    this.nebulaMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uDanger: { value: 0 },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uDanger;
        varying vec3 vDir;

        float hash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        float noise(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
                         mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                         mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
        }

        float fbm(vec3 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p *= 2.05;
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 d = normalize(vDir);
          float n1 = fbm(d * 2.8 + vec3(0.0, uTime * 0.02, 0.0));
          float n2 = fbm(d * 5.2 - vec3(uTime * 0.015, 0.0, 0.0));

          vec3 baseSpace = vec3(0.012, 0.018, 0.055);
          vec3 violetNebula = vec3(0.22, 0.07, 0.38) * smoothstep(0.35, 0.85, n1);
          vec3 cyanNebula = vec3(0.04, 0.32, 0.52) * smoothstep(0.45, 0.9, n2);
          vec3 dangerGlow = vec3(0.55, 0.08, 0.12) * uDanger * smoothstep(0.3, 0.85, n1);

          vec3 col = baseSpace + violetNebula + cyanNebula + dangerGlow;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.scene.add(
      new THREE.Mesh(new THREE.SphereGeometry(240, 32, 24), this.nebulaMat),
    );

    // Distant Ringed Exoplanet
    this.planetGroup = new THREE.Group();
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(22, 36, 36),
      new THREE.MeshStandardMaterial({
        color: 0x312e81,
        emissive: 0x1e1b4b,
        emissiveIntensity: 0.45,
        roughness: 0.65,
        metalness: 0.25,
      }),
    );
    this.planetGroup.add(planet);

    const ringGeo = new THREE.RingGeometry(27, 41, 64);
    ringGeo.rotateX(Math.PI / 2.4);
    const ring = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
      }),
    );
    this.planetGroup.add(ring);
    this.planetGroup.position.set(-46, 22, -130);
    this.planetGroup.rotation.z = 0.28;
    this.scene.add(this.planetGroup);

    // Space Lighting
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 1.35);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfef3c7, 2.4);
    sun.position.set(18, 24, 14);
    this.scene.add(sun);
    const rim = new THREE.DirectionalLight(0x38bdf8, 1.6);
    rim.position.set(-16, -6, -32);
    this.scene.add(rim);

    // Parallax Starfield
    const starCount = 1500;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 180;
      starPos[i * 3 + 1] = (Math.random() - 0.5) * 110;
      starPos[i * 3 + 2] = -Math.random() * 190 + 10;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    this.starField = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        color: 0xe2e8f0,
        size: 0.24,
        transparent: true,
        opacity: 0.85,
      }),
    );
    this.scene.add(this.starField);

    // 32 Drifting 3D Space Asteroids
    const rockGeo = new THREE.IcosahedronGeometry(0.65, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.85,
      metalness: 0.2,
      flatShading: true,
    });
    for (let i = 0; i < 32; i++) {
      const m = new THREE.Mesh(rockGeo, rockMat);
      const side = i % 2 === 0 ? -1 : 1;
      m.position.set(
        side * (7.0 + Math.random() * 24),
        (Math.random() - 0.5) * 18,
        -Math.random() * 140,
      );
      m.scale.setScalar(0.4 + Math.random() * 1.4);
      this.scene.add(m);
      this.spaceRocks.push({
        mesh: m,
        rotSpeed: new THREE.Vector3(
          (Math.random() - 0.5) * 1.8,
          (Math.random() - 0.5) * 1.8,
          (Math.random() - 0.5) * 1.8,
        ),
        speedZ: 24 + Math.random() * 22,
      });
    }

    // HERO PLAYER STARFIGHTER — clearly elevated & pushed forward in center view!
    this.playerShip = this.buildPlayerStarfighter();
    this.playerShip.position.set(0, 0.35, 0.5);
    this.scene.add(this.playerShip);

    // 2 Swift Alien Flying Saucer Scouts + 1 Massive Alien Mothership Flying Saucer!
    const shipConfigs = [
      { laneOffset: -4.4, speedPhase: 0.0, explodeAt: 0.34, baseZ: -14.0, isMothership: false },
      { laneOffset: 4.4, speedPhase: 2.1, explodeAt: 0.67, baseZ: -15.5, isMothership: false },
      { laneOffset: 0.0, speedPhase: 4.0, explodeAt: 0.99, baseZ: -20.0, isMothership: true },
    ];
    for (const cfg of shipConfigs) {
      const ufo = this.buildFlyingSaucer(cfg.isMothership);
      ufo.group.position.set(cfg.laneOffset, 1.35, cfg.baseZ);
      this.scene.add(ufo.group);
      this.enemyUFOs.push({
        group: ufo.group,
        rimRing: ufo.rimRing,
        shieldMat: ufo.shieldMat,
        alive: true,
        explodeAt: cfg.explodeAt,
        laneOffset: cfg.laneOffset,
        speedPhase: cfg.speedPhase,
        baseZ: cfg.baseZ,
        isMothership: cfg.isMothership,
      });
    }

    // Explosion Particle Pool
    const partGeo = new THREE.OctahedronGeometry(0.18, 0);
    for (let i = 0; i < 95; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xf97316 : i % 3 === 1 ? 0x38bdf8 : 0xf43f5e,
        transparent: true,
        opacity: 0,
      });
      const mesh = new THREE.Mesh(partGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particlePool.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.85,
      });
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.animate();
  }

  private createUFOSaucerShieldMaterial(hexCol: number): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(hexCol) },
        uHitGlow: { value: 0 },
      },
      vertexShader: `
        varying vec3 vNorm;
        varying vec3 vView;
        void main() {
          vNorm = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        uniform float uHitGlow;
        varying vec3 vNorm;
        varying vec3 vView;
        void main() {
          float f = pow(1.0 - max(dot(vNorm, vView), 0.0), 2.5);
          float pulse = 0.72 + 0.28 * sin(uTime * 5.0);
          float alpha = (f * 0.52 + uHitGlow * 0.55) * pulse;
          gl_FragColor = vec4(uColor + vec3(uHitGlow * 0.8), clamp(alpha, 0.0, 0.9));
        }
      `,
    });
  }

  private buildPlayerStarfighter(): THREE.Group {
    const ship = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.78,
      roughness: 0.2,
    });
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.65,
      roughness: 0.3,
    });
    const accentMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });

    // Forward aerodynamic nose
    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.36, 2.5, 6),
      hullMat,
    );
    nose.rotation.x = -Math.PI / 2;
    nose.scale.set(1.25, 1, 0.58);
    ship.add(nose);

    const cockpit = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.26, 0.9),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.95,
        metalness: 0.9,
        roughness: 0.08,
      }),
    );
    cockpit.position.set(0, 0.2, -0.05);
    ship.add(cockpit);

    // Wide Delta Wings
    const wings = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.1, 1.0),
      wingMat,
    );
    wings.position.set(0, -0.02, 0.32);
    ship.add(wings);

    for (const sx of [-1.52, 1.52]) {
      const cannon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.08, 1.35, 8).rotateX(Math.PI / 2),
        hullMat,
      );
      cannon.position.set(sx, 0.03, -0.18);
      ship.add(cannon);

      const muzzleGlow = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
      );
      muzzleGlow.position.set(sx, 0.03, -0.86);
      ship.add(muzzleGlow);

      const tip = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.26, 0.78),
        accentMat,
      );
      tip.position.set(sx * 1.07, 0.05, 0.32);
      ship.add(tip);
    }

    // Twin Rear Thruster Flames
    for (const ex of [-0.42, 0.42]) {
      const pod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.2, 0.8, 10).rotateX(Math.PI / 2),
        wingMat,
      );
      pod.position.set(ex, 0, 0.78);
      ship.add(pod);

      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.15, 0.95, 10).rotateX(Math.PI / 2),
        new THREE.MeshBasicMaterial({
          color: 0xf97316,
          transparent: true,
          opacity: 0.95,
        }),
      );
      flame.position.set(ex, 0, 1.52);
      ship.add(flame);
      this.playerFlames.push(flame);
    }

    return ship;
  }

  private buildFlyingSaucer(isMothership: boolean): {
    group: THREE.Group;
    rimRing: THREE.Group;
    shieldMat: THREE.ShaderMaterial;
  } {
    const group = new THREE.Group();
    const scale = isMothership ? 1.85 : 1.0;

    // LatheGeometry: True 3D Flying Saucer Disc Profile!
    const points = [
      new THREE.Vector2(0.01, -0.45),
      new THREE.Vector2(0.85, -0.38),
      new THREE.Vector2(2.05, -0.08),
      new THREE.Vector2(2.25, 0.0),
      new THREE.Vector2(2.0, 0.14),
      new THREE.Vector2(1.05, 0.34),
      new THREE.Vector2(0.75, 0.42),
      new THREE.Vector2(0.01, 0.48),
    ];
    const saucerGeo = new THREE.LatheGeometry(points, 32);
    const hullMat = new THREE.MeshStandardMaterial({
      color: isMothership ? 0x1e293b : 0x334155,
      metalness: 0.9,
      roughness: 0.18,
    });
    const saucerBody = new THREE.Mesh(saucerGeo, hullMat);
    group.add(saucerBody);

    // Translucent Glowing Upper Alien Bridge Dome
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.92, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: isMothership ? 0xf97316 : 0x38bdf8,
        emissive: isMothership ? 0xea580c : 0x0284c7,
        emissiveIntensity: 1.4,
        roughness: 0.12,
        metalness: 0.6,
      }),
    );
    dome.position.y = 0.28;
    group.add(dome);

    // Underside Plasma Core Ring
    const coreRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.85, 0.09, 10, 24).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: isMothership ? 0xf43f5e : 0x38bdf8,
      }),
    );
    coreRing.position.y = -0.38;
    group.add(coreRing);

    // Rotating Ring of Glowing Saucer Rim Lights!
    const rimRing = new THREE.Group();
    const bulbCount = 12;
    const bulbGeo = new THREE.SphereGeometry(0.11, 8, 8);
    const bulbMat = new THREE.MeshBasicMaterial({
      color: isMothership ? 0xfbbf24 : 0x38bdf8,
    });
    for (let i = 0; i < bulbCount; i++) {
      const a = (i / bulbCount) * Math.PI * 2;
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(Math.cos(a) * 2.1, 0.04, Math.sin(a) * 2.1);
      rimRing.add(bulb);
    }
    group.add(rimRing);

    group.scale.setScalar(scale);
    // Slightly tilt forward so player sees the unmistakable iconic 3D Flying Saucer silhouette!
    group.rotation.x = 0.24;

    const shieldMat = this.createUFOSaucerShieldMaterial(
      isMothership ? 0xf97316 : 0x38bdf8,
    );
    const shield = new THREE.Mesh(
      new THREE.SphereGeometry(2.5, 24, 18),
      shieldMat,
    );
    shield.scale.set(1.05, 0.52, 1.05);
    group.add(shield);

    return { group, rimRing, shieldMat };
  }

  public firePlayerLaser(): number {
    this.firePlayerShot(true);
    const target =
      this.enemyUFOs[this.targetEnemyIdx] ?? this.enemyUFOs[2];
    return target
      ? THREE.MathUtils.clamp(target.group.position.x / 6, -0.8, 0.8)
      : 0;
  }

  public firePlayerShot(correct: boolean): void {
    this.shootCooldown = 0.08;
    this.playerRecoilZ = 0.22;

    const target =
      this.enemyUFOs[this.targetEnemyIdx] ?? this.enemyUFOs[2];
    const targetPos = target?.alive
      ? target.group.position.clone()
      : new THREE.Vector3(0, 1.2, -18);

    const wingX = this.barrelSide * 1.52;
    this.barrelSide *= -1;

    const start = new THREE.Vector3(
      this.playerShip.position.x + wingX,
      this.playerShip.position.y + 0.08,
      this.playerShip.position.z - 0.86,
    );
    const dir = targetPos.clone().sub(start).normalize();

    // Thick, High-Contrast Layered Plasma Shot (Inner White Core + Bright Cyan/Orange Glow)
    const boltGroup = new THREE.Group();
    const outerBolt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.14, 2.8, 10).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: correct ? 0x38bdf8 : 0xf43f5e,
        transparent: true,
        opacity: 0.92,
      }),
    );
    const innerCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 2.9, 8).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    boltGroup.add(outerBolt, innerCore);
    boltGroup.position.copy(start);
    boltGroup.lookAt(start.clone().add(dir));
    this.scene.add(boltGroup);

    this.playerBolts.push({
      mesh: boltGroup,
      vel: dir.multiplyScalar(68),
      life: 0.85,
    });

    // Muzzle spark burst right at gun barrel + shield ripple at UFO
    this.spawnBurst(start, correct ? 0xf97316 : 0xf43f5e, 4, 3.5);
    if (correct && target?.alive) {
      const hitU = target.shieldMat.uniforms["uHitGlow"];
      if (hitU) hitU.value = 1.0;
      this.spawnBurst(target.group.position, 0x38bdf8, 6, 6.5);
    } else if (!correct) {
      this.cameraShake = 0.35;
    }
  }

  public triggerBossAttack(): void {
    this.bossLaserFlash = 1.0;
    this.cameraShake = 0.7;

    const active =
      this.enemyUFOs.find((s) => s.alive) ?? this.enemyUFOs[2];
    const start = active
      ? active.group.position.clone()
      : new THREE.Vector3(0, 1.4, -18);
    const end = this.playerShip.position.clone();
    const dir = end.sub(start).normalize();

    for (const spread of [-0.45, 0, 0.45]) {
      const boltGroup = new THREE.Group();
      const outer = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.14, 2.4, 8).rotateX(Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0xf43f5e }),
      );
      boltGroup.add(outer);
      boltGroup.position.copy(start);
      boltGroup.position.x += spread * 1.8;
      boltGroup.lookAt(this.playerShip.position);
      this.scene.add(boltGroup);
      this.enemyBolts.push({
        mesh: boltGroup,
        vel: dir.clone().multiplyScalar(42),
        life: 0.9,
      });
    }
    this.spawnBurst(this.playerShip.position, 0xf43f5e, 18, 9);
  }

  public triggerVictoryExplosion(): void {
    for (const s of this.enemyUFOs) {
      if (s.alive) {
        s.alive = false;
        s.group.visible = false;
        this.spawnBurst(s.group.position, 0xf97316, 28, 16);
      }
    }
    this.cameraShake = 0.9;
  }

  public setState(progress: number, dangerRatio: number): void {
    this.progressLevel = THREE.MathUtils.clamp(progress, 0, 1);
    this.dangerLevel = THREE.MathUtils.clamp(dangerRatio, 0, 1);

    for (let i = 0; i < this.enemyUFOs.length; i++) {
      const s = this.enemyUFOs[i];
      if (s && s.alive && this.progressLevel >= s.explodeAt) {
        s.alive = false;
        s.group.visible = false;
        this.spawnBurst(
          s.group.position,
          i === 2 ? 0xf97316 : 0x38bdf8,
          i === 2 ? 38 : 24,
          i === 2 ? 18 : 13,
        );
        this.cameraShake = Math.max(this.cameraShake, 0.55);
      }
    }

    const nextAlive = this.enemyUFOs.findIndex((s) => s.alive);
    this.targetEnemyIdx = nextAlive >= 0 ? nextAlive : 2;
  }

  public reset(): void {
    this.progressLevel = 0;
    this.dangerLevel = 0;
    this.targetEnemyIdx = 0;
    this.cameraShake = 0;
    for (const s of this.enemyUFOs) {
      s.alive = true;
      s.group.visible = true;
    }
  }

  private spawnBurst(
    origin: THREE.Vector3,
    hexColor: number,
    count: number,
    speed: number,
  ): void {
    let spawned = 0;
    for (const p of this.particlePool) {
      if (p.life > 0) continue;
      p.life = p.maxLife;
      p.mesh.visible = true;
      p.mesh.position.copy(origin);
      (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(hexColor);
      p.vel.set(
        (Math.random() - 0.5) * speed * 2,
        (Math.random() - 0.5) * speed * 2,
        (Math.random() - 0.5) * speed * 1.6,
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
    const t = now * 0.001;
    this.lastTime = now;

    const nebTime = this.nebulaMat.uniforms["uTime"];
    if (nebTime) nebTime.value = t;
    const nebDanger = this.nebulaMat.uniforms["uDanger"];
    if (nebDanger) {
      nebDanger.value = THREE.MathUtils.lerp(
        nebDanger.value as number,
        this.dangerLevel,
        0.08,
      );
    }

    this.planetGroup.rotation.y += dt * 0.025;

    const starAttr = this.starField.geometry.getAttribute(
      "position",
    ) as THREE.BufferAttribute;
    for (let i = 0; i < starAttr.count; i++) {
      let z = starAttr.getZ(i) + dt * 52;
      if (z > 14) z = -190;
      starAttr.setZ(i, z);
    }
    starAttr.needsUpdate = true;

    for (const r of this.spaceRocks) {
      r.mesh.position.z += dt * r.speedZ;
      if (r.mesh.position.z > 12) r.mesh.position.z = -140;
      r.mesh.rotation.x += dt * r.rotSpeed.x;
      r.mesh.rotation.y += dt * r.rotSpeed.y;
    }

    // Alien Flying Saucers spinning & evading
    this.enemyUFOs.forEach((s) => {
      s.rimRing.rotation.y += dt * (s.isMothership ? 2.4 : 4.2);
      const uT = s.shieldMat.uniforms["uTime"];
      if (uT) uT.value = t;
      const uH = s.shieldMat.uniforms["uHitGlow"];
      if (uH) uH.value = Math.max(0, (uH.value as number) - dt * 4.5);
      if (!s.alive) return;

      const phase = t * 1.4 + s.speedPhase;
      const evasiveX =
        s.laneOffset + Math.sin(phase) * (s.isMothership ? 2.6 : 2.1);
      const evasiveY = 1.45 + Math.cos(phase * 1.3) * 0.75;
      const targetZ =
        s.baseZ - Math.sin(phase * 0.5) * 1.6 - this.progressLevel * 2.5;

      s.group.position.x = THREE.MathUtils.lerp(
        s.group.position.x,
        evasiveX,
        0.05,
      );
      s.group.position.y = THREE.MathUtils.lerp(
        s.group.position.y,
        evasiveY,
        0.05,
      );
      s.group.position.z = THREE.MathUtils.lerp(
        s.group.position.z,
        targetZ,
        0.05,
      );
      s.group.rotation.z = -(evasiveX - s.group.position.x) * 0.3;
    });

    // Player Starfighter positioned clearly HIGH & FORWARD above bottom typing box!
    const targetObj = this.enemyUFOs[this.targetEnemyIdx];
    const desiredPX = targetObj?.alive
      ? targetObj.group.position.x * 0.42
      : 0;
    const prevPX = this.playerShip.position.x;
    this.playerShip.position.x = THREE.MathUtils.lerp(prevPX, desiredPX, 0.09);
    this.playerRecoilZ = THREE.MathUtils.lerp(this.playerRecoilZ, 0, 0.22);
    this.playerShip.position.z = 0.5 + this.playerRecoilZ;
    this.playerShip.position.y = 0.42 + Math.sin(t * 2.8) * 0.08;
    const bank = this.playerShip.position.x - prevPX;
    this.playerShip.rotation.z = THREE.MathUtils.lerp(
      this.playerShip.rotation.z,
      -bank * 1.8,
      0.14,
    );

    const flZ =
      1.0 + Math.sin(t * 28) * 0.25 + (this.shootCooldown > 0 ? 0.55 : 0);
    for (const fl of this.playerFlames) fl.scale.set(1, 1, flZ);

    for (let i = this.playerBolts.length - 1; i >= 0; i--) {
      const b = this.playerBolts[i];
      if (!b) continue;
      b.life -= dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      if (b.life <= 0) {
        this.scene.remove(b.mesh);
        this.playerBolts.splice(i, 1);
      }
    }
    for (let i = this.enemyBolts.length - 1; i >= 0; i--) {
      const b = this.enemyBolts[i];
      if (!b) continue;
      b.life -= dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      if (b.life <= 0) {
        this.scene.remove(b.mesh);
        this.enemyBolts.splice(i, 1);
      }
    }

    for (const p of this.particlePool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 4;
      p.mesh.rotation.y += dt * 5;
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(
        0,
        p.life / p.maxLife,
      );
      if (p.life <= 0) p.mesh.visible = false;
    }

    this.shootCooldown = Math.max(0, this.shootCooldown - dt);
    this.bossLaserFlash = Math.max(0, this.bossLaserFlash - dt * 2.5);
    this.cameraShake = Math.max(0, this.cameraShake - dt * 2.6);

    const shakeX = (Math.random() - 0.5) * this.cameraShake * 0.45;
    const shakeY = (Math.random() - 0.5) * this.cameraShake * 0.35;
    this.camera.position.set(
      this.playerShip.position.x * 0.45 + shakeX,
      2.2 + shakeY,
      7.6,
    );
    this.camera.lookAt(desiredPX * 0.35, 0.85, -16);

    this.composer.render();
  };

  public dispose(): void {
    window.cancelAnimationFrame(this.animFrameId);
    this.resizeObserver.disconnect();
    this.renderer.dispose();
  }
}
