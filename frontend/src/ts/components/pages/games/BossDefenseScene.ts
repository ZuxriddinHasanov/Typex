import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

type Bolt = { mesh: THREE.Mesh; vel: THREE.Vector3; life: number };
type Spark = { mesh: THREE.Mesh; vel: THREE.Vector3; life: number };
type Shockwave = { mesh: THREE.Mesh; scale: number; opacity: number };

function createArmorBumpTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = "#090d16";
    ctx.lineWidth = 4;
    for (let y = 0; y < 256; y += 32) {
      ctx.strokeRect(0, y, 256, 32);
    }
    for (let x = 0; x < 256; x += 64) {
      ctx.strokeRect(x, 0, 64, 256);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createStealthInterceptor(): THREE.Group {
  const ship = new THREE.Group();
  const hullMat = new THREE.MeshPhysicalMaterial({
    color: 0x334155,
    metalness: 0.88,
    roughness: 0.2,
    clearcoat: 0.9,
  });

  // Sculpted stealth fuselage
  const fuselage = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 1.45, 4),
    hullMat,
  );
  fuselage.rotation.x = -Math.PI / 2;
  fuselage.rotation.z = Math.PI / 4;
  ship.add(fuselage);

  const wings = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.045, 0.52),
    hullMat,
  );
  wings.position.set(0, -0.02, 0.25);
  ship.add(wings);

  // Dark cockpit visor
  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.12, 0.42),
    new THREE.MeshPhysicalMaterial({
      color: 0x020617,
      metalness: 0.95,
      roughness: 0.05,
    }),
  );
  canopy.position.set(0, 0.11, 0.06);
  ship.add(canopy);

  // Engine afterburners
  const flameMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  for (const x of [-0.18, 0.18]) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.36, 8), flameMat);
    f.rotation.x = Math.PI / 2;
    f.position.set(x, 0, 0.78);
    ship.add(f);
  }

  ship.scale.setScalar(0.85);
  return ship;
}

/**
 * Photorealistic PBR Three.js 3D Mothership Boss Siege with UnrealBloomPass.
 */
export class BossDefenseScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private playerShip: THREE.Group;
  private bossGroup: THREE.Group;
  private bossCore: THREE.Mesh;
  private armorShell: THREE.Mesh;
  private outerRing: THREE.Mesh;
  private turrets: THREE.Mesh[] = [];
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

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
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
    this.scene.background = new THREE.Color(0x03050d);
    this.scene.fog = new THREE.FogExp2(0x03050d, 0.024);

    this.camera = new THREE.PerspectiveCamera(54, width / height, 0.1, 160);
    this.camera.position.set(0, 1.45, 8.8);
    this.camera.lookAt(0, 0.45, -2.5);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.9,
      0.55,
      0.6,
    );
    this.composer.addPass(this.bloomPass);

    this.scene.add(new THREE.HemisphereLight(0x94a3b8, 0x090d16, 0.75));
    const coreSpot = new THREE.PointLight(0xf43f5e, 34, 38);
    coreSpot.position.set(2.5, 3, 2);
    this.scene.add(coreSpot);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 1.8);
    rimLight.position.set(-8, 6, 8);
    this.scene.add(rimLight);

    // Starfield
    const sCount = 720;
    const sPos = new Float32Array(sCount * 3);
    for (let i = 0; i < sCount; i++) {
      sPos[i * 3] = (Math.random() - 0.5) * 56;
      sPos[i * 3 + 1] = (Math.random() - 0.5) * 36;
      sPos[i * 3 + 2] = -Math.random() * 55 - 2;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute("position", new THREE.BufferAttribute(sPos, 3));
    this.starField = new THREE.Points(
      sGeo,
      new THREE.PointsMaterial({ color: 0xe2e8f0, size: 0.085, opacity: 0.85, transparent: true }),
    );
    this.scene.add(this.starField);

    // Player Stealth Interceptor visible cleanly above cockpit visor
    this.playerShip = createStealthInterceptor();
    this.playerShip.position.set(0, -0.35, 4.4);
    this.scene.add(this.playerShip);

    // Armored PBR Mothership Boss
    const armorTex = createArmorBumpTexture();
    this.bossGroup = new THREE.Group();
    this.bossGroup.position.set(0, 0.95, -3.5);

    this.bossCore = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.95, 2),
      new THREE.MeshStandardMaterial({
        color: 0x450a0a,
        emissive: 0xff2a55,
        emissiveIntensity: 1.6,
        roughness: 0.25,
      }),
    );
    this.bossGroup.add(this.bossCore);

    this.armorShell = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.48, 1),
      new THREE.MeshPhysicalMaterial({
        color: 0x1e293b,
        bumpMap: armorTex,
        bumpScale: 0.08,
        metalness: 0.9,
        roughness: 0.25,
        wireframe: true,
      }),
    );
    this.bossGroup.add(this.armorShell);

    this.outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.3, 0.13, 18, 80),
      new THREE.MeshPhysicalMaterial({
        color: 0x0f172a,
        bumpMap: armorTex,
        bumpScale: 0.05,
        emissive: 0x9f1239,
        emissiveIntensity: 0.45,
        metalness: 0.92,
        roughness: 0.2,
      }),
    );
    this.bossGroup.add(this.outerRing);

    const turretGeo = new THREE.OctahedronGeometry(0.24, 1);
    const turretMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e293b,
      emissive: 0xe11d48,
      emissiveIntensity: 0.65,
      metalness: 0.88,
      roughness: 0.22,
    });
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(turretGeo, turretMat);
      this.turrets.push(m);
      this.bossGroup.add(m);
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
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
  }

  public setState(progressRatio: number, dangerRatio: number): void {
    this.dangerRatio = Math.max(0, Math.min(1, dangerRatio));
    if (!this.victoryBurst) {
      this.bossGroup.scale.setScalar(Math.max(0.76, 1.0 - progressRatio * 0.18));
    }
  }

  public firePlayerLaser(): number {
    if (this.disposed) return 0;
    this.barrelSide *= -1;
    const startPos = new THREE.Vector3(
      this.playerShip.position.x + this.barrelSide * 0.45,
      this.playerShip.position.y,
      this.playerShip.position.z - 0.5,
    );

    const bolt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.85, 8),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    );
    bolt.rotation.x = Math.PI / 2;
    bolt.position.copy(startPos);

    const dir = this.bossGroup.position
      .clone()
      .sub(startPos)
      .normalize()
      .multiplyScalar(0.65);

    this.scene.add(bolt);
    this.bolts.push({ mesh: bolt, vel: dir, life: 1 });
    this.bossRecoil = 0.2;
    this.bossFlash = 1;
    return this.barrelSide * 0.55;
  }

  private spawnSparks(origin: THREE.Vector3, hex: number, count: number): void {
    const geo = new THREE.BoxGeometry(0.075, 0.075, 0.075);
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 1 }),
      );
      m.position.copy(origin);
      this.scene.add(m);
      this.sparks.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 0.28,
          (Math.random() - 0.5) * 0.28,
          (Math.random() - 0.5) * 0.28,
        ),
        life: 1,
      });
    }
  }

  public triggerBossAttack(): void {
    if (this.disposed) return;
    this.lungeFactor = 0.9;
    this.cameraShake = 0.32;
    const wave = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 0.62, 56),
      new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      }),
    );
    wave.position.copy(this.bossGroup.position);
    this.scene.add(wave);
    this.shockwaves.push({ mesh: wave, scale: 1, opacity: 0.85 });
  }

  public triggerVictoryExplosion(): void {
    this.victoryBurst = true;
    this.cameraShake = 0.45;
    this.spawnSparks(this.bossGroup.position, 0x38bdf8, 36);
    this.spawnSparks(this.bossGroup.position, 0xfbbf24, 28);
    const mat = this.bossCore.material as THREE.MeshStandardMaterial;
    mat.emissive.setHex(0x10b981);
    mat.emissiveIntensity = 2.4;
  }

  public reset(): void {
    this.victoryBurst = false;
    this.dangerRatio = 0;
    this.bossRecoil = 0;
    this.lungeFactor = 0;
    this.cameraShake = 0;
    this.bossGroup.scale.setScalar(1);
    const mat = this.bossCore.material as THREE.MeshStandardMaterial;
    mat.emissive.setHex(0xff2a55);
    mat.emissiveIntensity = 1.6;
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = window.requestAnimationFrame(this.animate);
    const t = performance.now() * 0.001;

    const sAttr = this.starField.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < sAttr.count; i++) {
      let z = sAttr.getZ(i) + 0.07;
      if (z > 6) z = -55;
      sAttr.setZ(i, z);
    }
    sAttr.needsUpdate = true;

    this.playerShip.position.y = -0.35 + Math.sin(t * 2.4) * 0.07;
    this.playerShip.position.x = Math.sin(t * 1.1) * 0.42;
    this.playerShip.rotation.z = -Math.cos(t * 1.1) * 0.14;

    this.bossCore.rotation.y += 0.014;
    this.armorShell.rotation.y -= 0.01;
    this.outerRing.rotation.x = Math.sin(t * 0.6) * 0.35;
    this.outerRing.rotation.y = t * 0.45;

    this.bossRecoil *= 0.85;
    this.lungeFactor *= 0.88;
    this.bossFlash *= 0.85;
    this.cameraShake *= 0.86;

    this.camera.position.x = (Math.random() - 0.5) * this.cameraShake;
    this.camera.position.y = 1.45 + (Math.random() - 0.5) * this.cameraShake;

    this.bossGroup.position.z =
      -3.5 + this.dangerRatio * 2.5 + this.lungeFactor * 1.7 - this.bossRecoil;
    this.bossGroup.position.y = 0.95 + Math.sin(t * 1.6) * 0.16;

    if (this.victoryBurst) this.bossGroup.scale.multiplyScalar(0.94);

    const coreMat = this.bossCore.material as THREE.MeshStandardMaterial;
    if (!this.victoryBurst) {
      coreMat.emissiveIntensity = 1.2 + this.bossFlash * 1.4 + this.dangerRatio * 0.7;
    }

    this.turrets.forEach((tr, idx) => {
      const ang = t * 1.2 + (idx * Math.PI * 2) / this.turrets.length;
      const rad = this.victoryBurst ? 5.5 : 2.85;
      tr.position.set(Math.cos(ang) * rad, Math.sin(ang * 1.4) * 0.55, Math.sin(ang) * rad);
      tr.rotation.y += 0.04;
    });

    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      if (!b) continue;
      b.mesh.position.add(b.vel);
      b.life -= 0.05;
      if (b.life <= 0 || b.mesh.position.distanceTo(this.bossGroup.position) < 1.25) {
        this.spawnSparks(b.mesh.position, 0x38bdf8, 5);
        this.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        (b.mesh.material as THREE.Material).dispose();
        this.bolts.splice(i, 1);
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      if (!sp) continue;
      sp.mesh.position.add(sp.vel);
      sp.life -= 0.05;
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, sp.life);
      if (sp.life <= 0) {
        this.scene.remove(sp.mesh);
        (sp.mesh.material as THREE.Material).dispose();
        this.sparks.splice(i, 1);
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const w = this.shockwaves[i];
      if (!w) continue;
      w.scale += 0.35;
      w.opacity -= 0.04;
      w.mesh.scale.setScalar(w.scale);
      (w.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, w.opacity);
      if (w.opacity <= 0) {
        this.scene.remove(w.mesh);
        w.mesh.geometry.dispose();
        (w.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
      }
    }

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
