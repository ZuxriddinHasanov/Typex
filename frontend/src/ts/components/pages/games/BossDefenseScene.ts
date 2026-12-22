import * as THREE from "three";

type Bolt = {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
};

type Spark = {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
};

type Shockwave = {
  mesh: THREE.Mesh;
  scale: number;
  opacity: number;
};

function createPlayerFighter(): THREE.Group {
  const ship = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    metalness: 0.78,
    roughness: 0.2,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.85,
    roughness: 0.15,
  });

  // Main fuselage
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.35, 6), hullMat);
  body.rotation.x = -Math.PI / 2;
  ship.add(body);

  // Delta wings
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.06, 0.55), hullMat);
  wing.position.set(0, -0.02, 0.22);
  ship.add(wing);

  // Canopy
  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.16, 0.45),
    darkMat,
  );
  canopy.position.set(0, 0.14, 0.05);
  ship.add(canopy);

  // Dual thruster glow
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  for (const x of [-0.2, 0.2]) {
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.08, 0.45, 8),
      glowMat,
    );
    flame.rotation.x = Math.PI / 2;
    flame.position.set(x, 0, 0.75);
    ship.add(flame);
  }

  return ship;
}

/**
 * AAA Three.js 3D Galactic Dreadnought Boss Battle renderer.
 */
export class BossDefenseScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private playerShip: THREE.Group;
  private bossGroup: THREE.Group;
  private bossCore: THREE.Mesh;
  private innerRing: THREE.Mesh;
  private outerRing: THREE.Mesh;
  private drones: THREE.Mesh[] = [];
  private starField: THREE.Points;
  private bolts: Bolt[] = [];
  private sparks: Spark[] = [];
  private shockwaves: Shockwave[] = [];
  private rafId = 0;
  private disposed = false;

  private bossRecoil = 0;
  private bossFlash = 0;
  private lungeFactor = 0;
  private dangerRatio = 0;
  private victoryBurst = false;
  private barrelSide = 1;
  private cameraShake = 0;
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement) {
    this.container = container;
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    container.innerHTML = "";
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040611);
    this.scene.fog = new THREE.FogExp2(0x040611, 0.032);

    this.camera = new THREE.PerspectiveCamera(54, width / height, 0.1, 140);
    this.camera.position.set(0, 1.5, 8.6);
    this.camera.lookAt(0, 0.35, -2);

    this.scene.add(new THREE.AmbientLight(0x94a3b8, 0.9));
    const crimson = new THREE.PointLight(0xf43f5e, 26, 35);
    crimson.position.set(3.5, 4, 2);
    this.scene.add(crimson);

    const cyan = new THREE.PointLight(0x22d3ee, 18, 30);
    cyan.position.set(-4, -1, 5);
    this.scene.add(cyan);

    // Deep Starfield
    const starCount = 650;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 48;
      starPos[i * 3 + 1] = (Math.random() - 0.5) * 32;
      starPos[i * 3 + 2] = -Math.random() * 48 - 2;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    this.starField = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        color: 0x7dd3fc,
        size: 0.09,
        transparent: true,
        opacity: 0.85,
      }),
    );
    this.scene.add(this.starField);

    // Player Starfighter positioned clearly above cockpit visor
    this.playerShip = createPlayerFighter();
    this.playerShip.position.set(0, -0.45, 4.3);
    this.scene.add(this.playerShip);

    // Boss Dreadnought Assembly
    this.bossGroup = new THREE.Group();
    this.bossGroup.position.set(0, 0.85, -3.2);

    // Core Reactor
    this.bossCore = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.15, 1),
      new THREE.MeshStandardMaterial({
        color: 0x3b0764,
        emissive: 0xf43f5e,
        emissiveIntensity: 1.0,
        metalness: 0.7,
        roughness: 0.2,
      }),
    );
    this.bossGroup.add(this.bossCore);

    // Inner & Outer Armored Gyro Rings
    this.innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.85, 0.08, 12, 64),
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        emissive: 0x9333ea,
        emissiveIntensity: 0.55,
        metalness: 0.85,
        roughness: 0.2,
      }),
    );
    this.bossGroup.add(this.innerRing);

    this.outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.45, 0.1, 14, 72),
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: 0xe11d48,
        emissiveIntensity: 0.45,
        metalness: 0.9,
        roughness: 0.18,
      }),
    );
    this.bossGroup.add(this.outerRing);

    // 8 Armored Sentinel Drones
    const droneGeo = new THREE.OctahedronGeometry(0.28, 0);
    for (let i = 0; i < 8; i++) {
      const d = new THREE.Mesh(
        droneGeo,
        new THREE.MeshStandardMaterial({
          color: 0x1e1b4b,
          emissive: i % 2 === 0 ? 0xf43f5e : 0xa855f7,
          emissiveIntensity: 0.75,
          metalness: 0.8,
          roughness: 0.2,
        }),
      );
      this.drones.push(d);
      this.bossGroup.add(d);
    }

    this.scene.add(this.bossGroup);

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

  public setState(progressRatio: number, dangerRatio: number): void {
    this.dangerRatio = Math.max(0, Math.min(1, dangerRatio));
    if (!this.victoryBurst) {
      const scale = Math.max(0.75, 1.05 - progressRatio * 0.22);
      this.bossGroup.scale.setScalar(scale);
    }
  }

  public firePlayerLaser(): number {
    if (this.disposed) return 0;
    this.barrelSide *= -1;
    const startPos = new THREE.Vector3(
      this.playerShip.position.x + this.barrelSide * 0.55,
      this.playerShip.position.y + 0.05,
      this.playerShip.position.z - 0.5,
    );

    const bolt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.75, 8),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee }),
    );
    bolt.rotation.x = Math.PI / 2;
    bolt.position.copy(startPos);

    const dir = this.bossGroup.position
      .clone()
      .sub(startPos)
      .normalize()
      .multiplyScalar(0.55);

    this.scene.add(bolt);
    this.bolts.push({ mesh: bolt, vel: dir, life: 1.0 });

    this.bossRecoil = 0.22;
    this.bossFlash = 1.0;
    return this.barrelSide * 0.55;
  }

  private spawnSparks(origin: THREE.Vector3, hex: number, count: number): void {
    const geo = new THREE.BoxGeometry(0.09, 0.09, 0.09);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 1,
      });
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(origin);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 0.26,
        (Math.random() - 0.5) * 0.26,
        (Math.random() - 0.5) * 0.26,
      );
      this.scene.add(m);
      this.sparks.push({ mesh: m, vel, life: 1.0 });
    }
  }

  public triggerBossAttack(): void {
    if (this.disposed) return;
    this.lungeFactor = 1.0;
    this.cameraShake = 0.35;
    const wave = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.62, 48),
      new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      }),
    );
    wave.position.copy(this.bossGroup.position);
    this.scene.add(wave);
    this.shockwaves.push({ mesh: wave, scale: 1, opacity: 0.9 });
  }

  public triggerVictoryExplosion(): void {
    this.victoryBurst = true;
    this.cameraShake = 0.45;
    this.spawnSparks(this.bossGroup.position, 0x34d399, 34);
    this.spawnSparks(this.bossGroup.position, 0xfbbf24, 24);
    const mat = this.bossCore.material as THREE.MeshStandardMaterial;
    mat.emissive.setHex(0x10b981);
    mat.emissiveIntensity = 2.0;
  }

  public reset(): void {
    this.victoryBurst = false;
    this.dangerRatio = 0;
    this.bossRecoil = 0;
    this.lungeFactor = 0;
    this.cameraShake = 0;
    this.bossGroup.scale.setScalar(1);
    const mat = this.bossCore.material as THREE.MeshStandardMaterial;
    mat.emissive.setHex(0xf43f5e);
    mat.emissiveIntensity = 1.0;
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = window.requestAnimationFrame(this.animate);

    const t = performance.now() * 0.001;

    // Scroll stars forward
    const sAttr = this.starField.geometry.getAttribute(
      "position",
    ) as THREE.BufferAttribute;
    for (let i = 0; i < sAttr.count; i++) {
      let z = sAttr.getZ(i) + 0.08;
      if (z > 6) z = -48;
      sAttr.setZ(i, z);
    }
    sAttr.needsUpdate = true;

    // Player fighter subtle hover + banking
    this.playerShip.position.y = -0.45 + Math.sin(t * 2.5) * 0.08;
    this.playerShip.position.x = Math.sin(t * 1.1) * 0.45;
    this.playerShip.rotation.z = -Math.cos(t * 1.1) * 0.16;

    // Boss core + gyro rings
    this.bossCore.rotation.y += 0.015;
    this.bossCore.rotation.x += 0.009;
    this.innerRing.rotation.x = t * 1.1;
    this.innerRing.rotation.y = t * 0.6;
    this.outerRing.rotation.y = -t * 0.7;
    this.outerRing.rotation.z = Math.sin(t * 0.8) * 0.4;

    this.bossRecoil *= 0.84;
    this.lungeFactor *= 0.88;
    this.bossFlash *= 0.85;
    this.cameraShake *= 0.86;

    this.camera.position.x = (Math.random() - 0.5) * this.cameraShake;
    this.camera.position.y = 1.5 + (Math.random() - 0.5) * this.cameraShake;

    this.bossGroup.position.z =
      -3.2 + this.dangerRatio * 2.6 + this.lungeFactor * 1.8 - this.bossRecoil;
    this.bossGroup.position.y = 0.85 + Math.sin(t * 1.9) * 0.18;

    if (this.victoryBurst) {
      this.bossGroup.scale.multiplyScalar(0.94);
    }

    const coreMat = this.bossCore.material as THREE.MeshStandardMaterial;
    if (!this.victoryBurst) {
      coreMat.emissiveIntensity =
        0.9 + this.bossFlash * 1.3 + this.dangerRatio * 0.7;
    }

    this.drones.forEach((d, idx) => {
      const ang = t * 1.35 + (idx * Math.PI * 2) / this.drones.length;
      const rad = this.victoryBurst ? 6 : 2.95;
      d.position.set(
        Math.cos(ang) * rad,
        Math.sin(ang * 1.6) * 0.65,
        Math.sin(ang) * rad,
      );
      d.rotation.y += 0.05;
    });

    // Advance bolts & trigger impact sparks
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      if (!b) continue;
      b.mesh.position.add(b.vel);
      b.life -= 0.05;
      if (
        b.life <= 0 ||
        b.mesh.position.distanceTo(this.bossGroup.position) < 1.3
      ) {
        this.spawnSparks(b.mesh.position, 0x22d3ee, 5);
        this.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        (b.mesh.material as THREE.Material).dispose();
        this.bolts.splice(i, 1);
      }
    }

    // Update impact sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      if (!sp) continue;
      sp.mesh.position.add(sp.vel);
      sp.life -= 0.05;
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(
        0,
        sp.life,
      );
      if (sp.life <= 0) {
        this.scene.remove(sp.mesh);
        (sp.mesh.material as THREE.Material).dispose();
        this.sparks.splice(i, 1);
      }
    }

    // Shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const w = this.shockwaves[i];
      if (!w) continue;
      w.scale += 0.35;
      w.opacity -= 0.038;
      w.mesh.scale.setScalar(w.scale);
      (w.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(
        0,
        w.opacity,
      );
      if (w.opacity <= 0) {
        this.scene.remove(w.mesh);
        w.mesh.geometry.dispose();
        (w.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
      }
    }

    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.renderer.dispose();
  }
}
