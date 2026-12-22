import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

type Bullet = { mesh: THREE.Mesh; vel: THREE.Vector3; life: number };
type Spark = { mesh: THREE.Mesh; vel: THREE.Vector3; life: number };
type Shockwave = { mesh: THREE.Mesh; scale: number; opacity: number };

type FleeingShip = {
  group: THREE.Group;
  coreMat: THREE.MeshStandardMaterial;
  baseOffset: THREE.Vector3;
  phase: number;
  destroyed: boolean;
  threshold: number; // 0.33, 0.66, 0.99
};

function createJetFighter(
  bodyHex: number,
  thrusterHex: number,
  facingAway: boolean,
  scaleFactor = 1,
): { group: THREE.Group; coreMat: THREE.MeshStandardMaterial } {
  const ship = new THREE.Group();
  const hullMat = new THREE.MeshPhysicalMaterial({
    color: bodyHex,
    metalness: 0.88,
    roughness: 0.2,
    clearcoat: 0.9,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: thrusterHex,
    emissiveIntensity: 1.2,
    metalness: 0.7,
    roughness: 0.3,
  });

  // Fuselage nose pointing along -Z (flying away from camera!) or +Z
  const fuselage = new THREE.Mesh(
    new THREE.ConeGeometry(0.26, 1.6, 5),
    hullMat,
  );
  fuselage.rotation.x = -Math.PI / 2;
  ship.add(fuselage);

  // Swept delta wings
  const wings = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.05, 0.56), hullMat);
  wings.position.set(0, -0.02, 0.28);
  ship.add(wings);

  // Wingtip cannon pods
  for (const x of [-0.88, 0.88]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.65, 8), coreMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(x, 0, 0.15);
    ship.add(pod);
  }

  // Twin Afterburner nozzles glowing right at rear (+Z)
  const flameMat = new THREE.MeshBasicMaterial({ color: thrusterHex });
  for (const x of [-0.2, 0.2]) {
    const burner = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.55, 8), flameMat);
    burner.rotation.x = Math.PI / 2;
    burner.position.set(x, 0, 0.95);
    ship.add(burner);
  }

  if (!facingAway) {
    ship.rotation.y = 0;
  }
  ship.scale.setScalar(scaleFactor);
  return { group: ship, coreMat };
}

/**
 * Three.js High-Speed Space Chase ("Yovuz Matn: Uchar Kemalar Quvish"):
 * Player gunship hunts and shoots down fleeing enemy squadrons with live
 * tracer bullets, explosions & evasive banking maneuvers!
 */
export class BossDefenseScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private playerShip: THREE.Group;
  private enemies: FleeingShip[] = [];
  private starField: THREE.Points;
  private bullets: Bullet[] = [];
  private sparks: Spark[] = [];
  private shockwaves: Shockwave[] = [];
  private rafId = 0;
  private disposed = false;

  private progressRatio = 0;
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
    this.renderer.toneMappingExposure = 1.25;
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    container.innerHTML = "";
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x03050d);
    this.scene.fog = new THREE.FogExp2(0x03050d, 0.022);

    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.1, 180);
    this.camera.position.set(0, 1.8, 7.6);
    this.camera.lookAt(0, 0.5, -10);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.85,
      0.55,
      0.62,
    );
    this.composer.addPass(this.bloomPass);

    this.scene.add(new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.85));
    const key = new THREE.DirectionalLight(0xfef08a, 2.0);
    key.position.set(8, 14, 6);
    this.scene.add(key);

    // Warp Starfield rushing toward camera
    const sCount = 750;
    const sPos = new Float32Array(sCount * 3);
    for (let i = 0; i < sCount; i++) {
      sPos[i * 3] = (Math.random() - 0.5) * 60;
      sPos[i * 3 + 1] = (Math.random() - 0.5) * 40;
      sPos[i * 3 + 2] = -Math.random() * 80;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute("position", new THREE.BufferAttribute(sPos, 3));
    this.starField = new THREE.Points(
      sGeo,
      new THREE.PointsMaterial({ color: 0xbae6fd, size: 0.09, opacity: 0.85, transparent: true }),
    );
    this.scene.add(this.starField);

    // Player Chase Gunship in lower foreground
    const pRig = createJetFighter(0x1d4ed8, 0x38bdf8, true, 0.72);
    this.playerShip = pRig.group;
    this.playerShip.position.set(0, -0.35, 3.6);
    this.scene.add(this.playerShip);

    // 3 Fleeing Enemy Squadron Ships flying ahead (-Z) & weaving left/right
    const fleetSpecs = [
      { x: -2.4, y: 1.1, z: -4.2, color: 0x9f1239, thr: 0xf43f5e, scale: 0.75, phase: 0.0, threshold: 0.34 },
      { x: 2.3, y: 0.9, z: -5.5, color: 0x7e22ce, thr: 0xe879f9, scale: 0.78, phase: 2.1, threshold: 0.67 },
      { x: 0.0, y: 1.45, z: -8.0, color: 0xbe123c, thr: 0xfb923c, scale: 1.35, phase: 4.2, threshold: 0.99 },
    ];
    for (const sp of fleetSpecs) {
      const rig = createJetFighter(sp.color, sp.thr, true, sp.scale);
      rig.group.position.set(sp.x, sp.y, sp.z);
      this.scene.add(rig.group);
      this.enemies.push({
        group: rig.group,
        coreMat: rig.coreMat,
        baseOffset: new THREE.Vector3(sp.x, sp.y, sp.z),
        phase: sp.phase,
        destroyed: false,
        threshold: sp.threshold,
      });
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
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
  }

  public setState(progressRatio: number, dangerRatio: number): void {
    this.progressRatio = Math.max(0, Math.min(1, progressRatio));
    this.dangerRatio = Math.max(0, Math.min(1, dangerRatio));

    for (const e of this.enemies) {
      if (!e.destroyed && this.progressRatio >= e.threshold) {
        e.destroyed = true;
        e.group.visible = false;
        this.spawnSparks(e.group.position, 0xf97316, 28);
        this.spawnSparks(e.group.position, 0xfef08a, 16);
        this.triggerExplosionRing(e.group.position, 0xf97316);
      }
    }
  }

  public firePlayerLaser(): number {
    if (this.disposed) return 0;
    this.barrelSide *= -1;
    const target = this.enemies.find((e) => !e.destroyed) ?? this.enemies[2];
    const dest = target
      ? target.group.position.clone()
      : new THREE.Vector3(0, 1.2, -8);

    // Gunship slightly aims toward fleeing target
    this.playerShip.position.x += (dest.x * 0.25 - this.playerShip.position.x) * 0.14;

    const startPos = new THREE.Vector3(
      this.playerShip.position.x + this.barrelSide * 0.45,
      this.playerShip.position.y + 0.05,
      this.playerShip.position.z - 0.5,
    );

    const bolt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 0.95, 8),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    );
    bolt.rotation.x = Math.PI / 2;
    bolt.position.copy(startPos);

    const vel = dest.clone().sub(startPos).normalize().multiplyScalar(0.85);
    this.scene.add(bolt);
    this.bullets.push({ mesh: bolt, vel, life: 1 });
    return Math.max(-0.85, Math.min(0.85, dest.x / 4));
  }

  private triggerExplosionRing(origin: THREE.Vector3, hex: number): void {
    const wave = new THREE.Mesh(
      new THREE.RingGeometry(0.35, 0.5, 48),
      new THREE.MeshBasicMaterial({
        color: hex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.95,
      }),
    );
    wave.position.copy(origin);
    this.scene.add(wave);
    this.shockwaves.push({ mesh: wave, scale: 1, opacity: 0.95 });
  }

  private spawnSparks(origin: THREE.Vector3, hex: number, count: number): void {
    const geo = new THREE.BoxGeometry(0.09, 0.09, 0.09);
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
          (Math.random() - 0.5) * 0.3,
          (Math.random() - 0.5) * 0.3,
          (Math.random() - 0.5) * 0.3,
        ),
        life: 1,
      });
    }
  }

  public triggerBossAttack(): void {
    if (this.disposed) return;
    this.cameraShake = 0.38;
    const lead = this.enemies.find((e) => !e.destroyed) ?? this.enemies[2];
    const origin = lead ? lead.group.position.clone() : new THREE.Vector3(0, 1, -5);
    this.triggerExplosionRing(origin, 0xf43f5e);
  }

  public triggerVictoryExplosion(): void {
    this.victoryBurst = true;
    this.cameraShake = 0.5;
    for (const e of this.enemies) {
      if (!e.destroyed) {
        e.destroyed = true;
        e.group.visible = false;
        this.spawnSparks(e.group.position, 0xf97316, 32);
        this.triggerExplosionRing(e.group.position, 0x38bdf8);
      }
    }
  }

  public reset(): void {
    this.victoryBurst = false;
    this.progressRatio = 0;
    this.dangerRatio = 0;
    this.cameraShake = 0;
    for (const e of this.enemies) {
      e.destroyed = false;
      e.group.visible = true;
    }
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = window.requestAnimationFrame(this.animate);
    const t = performance.now() * 0.001;

    // Fast forward chase stars
    const sAttr = this.starField.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < sAttr.count; i++) {
      let z = sAttr.getZ(i) + 0.32;
      if (z > 8) z = -80;
      sAttr.setZ(i, z);
    }
    sAttr.needsUpdate = true;

    // Evasive weaving of fleeing enemy fighters ahead
    for (const e of this.enemies) {
      if (e.destroyed) continue;
      const swayX = Math.sin(t * 1.45 + e.phase) * 2.1;
      const swayY = Math.cos(t * 1.85 + e.phase) * 0.45;
      e.group.position.set(
        e.baseOffset.x + swayX,
        e.baseOffset.y + swayY,
        e.baseOffset.z + this.dangerRatio * 2.0,
      );
      e.group.rotation.z = -Math.cos(t * 1.45 + e.phase) * 0.32;
      e.group.rotation.x = Math.sin(t * 1.85 + e.phase) * 0.08;
    }

    // Player chase banking
    this.playerShip.position.y = -0.35 + Math.sin(t * 2.5) * 0.08;
    this.playerShip.rotation.z = -this.playerShip.position.x * 0.14;

    this.cameraShake *= 0.85;
    this.camera.position.x = (Math.random() - 0.5) * this.cameraShake;
    this.camera.position.y = 1.8 + (Math.random() - 0.5) * this.cameraShake;

    // Tracer bullets flying into fleeing enemy ships
    const activeTarget = this.enemies.find((e) => !e.destroyed);
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      if (!b) continue;
      b.mesh.position.add(b.vel);
      b.life -= 0.045;
      const hitTarget =
        activeTarget &&
        b.mesh.position.distanceTo(activeTarget.group.position) < 1.15;
      if (b.life <= 0 || hitTarget) {
        if (hitTarget) {
          this.spawnSparks(b.mesh.position, 0x38bdf8, 6);
        }
        this.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        (b.mesh.material as THREE.Material).dispose();
        this.bullets.splice(i, 1);
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      if (!sp) continue;
      sp.mesh.position.add(sp.vel);
      sp.life -= 0.045;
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
      w.scale += 0.4;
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
