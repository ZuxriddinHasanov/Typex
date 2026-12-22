import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

export type AsteroidProjection = {
  id: string;
  word: string;
  typedLen: number;
  screenX: number;
  screenY: number;
  locked: boolean;
};

type AsteroidEntity = {
  id: string;
  word: string;
  typedLen: number;
  mesh: THREE.Mesh;
  speed: number;
  rotVel: THREE.Vector2;
};

type LaserBeam = { line: THREE.Line; life: number };
type DebrisParticle = { mesh: THREE.Mesh; vel: THREE.Vector3; life: number };
type ShockRing = { mesh: THREE.Mesh; scale: number; opacity: number };

type CityBuilding = {
  mesh: THREE.Mesh;
  damaged: boolean;
  tiltTarget: number;
  sinkY: number;
};

function createCityWindowTexture(darkRatio = 0.3): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#080c16";
    ctx.fillRect(0, 0, 128, 256);
    for (let y = 10; y < 246; y += 14) {
      for (let x = 8; x < 118; x += 16) {
        if (Math.random() > darkRatio) {
          ctx.fillStyle =
            Math.random() > 0.72
              ? "rgba(253, 224, 71, 0.8)"
              : "rgba(147, 197, 253, 0.65)";
        } else {
          ctx.fillStyle = "#0f172a";
        }
        ctx.fillRect(x, y, 9, 8);
      }
    }
  }
  return new THREE.CanvasTexture(c);
}

function createCraterRockTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#334155";
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 45; i++) {
      const r = 6 + Math.random() * 18;
      ctx.fillStyle = Math.random() > 0.6 ? "#1e293b" : "#475569";
      ctx.beginPath();
      ctx.arc(Math.random() * 256, Math.random() * 256, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = "#f97316";
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 12; i++) {
      ctx.beginPath();
      ctx.moveTo(Math.random() * 256, Math.random() * 256);
      ctx.lineTo(Math.random() * 256, Math.random() * 256);
      ctx.stroke();
    }
  }
  return new THREE.CanvasTexture(canvas);
}

function createDisplacedRockGeometry(radius: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const noise =
      1 +
      Math.sin(vx * 5.2 + vy * 3.1) * 0.16 +
      Math.cos(vz * 4.8 + vx * 2.4) * 0.14;
    pos.setXYZ(i, vx * noise, vy * noise, vz * noise);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Photorealistic 3D City Shield Meteor Defense with:
 * - Living 3D Metropolis Skyline & Protective Dome
 * - Progressive Meteor Fracture as user types ("buzila boshlasin")
 * - City Buildings tilting, cracking & burning on each impact
 * - Cataclysmic City Super-Explosion when 0 hearts remain
 */
export class MeteorDefenseScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private shieldDome: THREE.Mesh;
  private buildings: CityBuilding[] = [];
  private stars: THREE.Points;
  private rockTex: THREE.CanvasTexture;
  private cityTex: THREE.CanvasTexture;
  private asteroids: AsteroidEntity[] = [];
  private beams: LaserBeam[] = [];
  private particles: DebrisParticle[] = [];
  private rings: ShockRing[] = [];
  private rafId = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private wordQueue: string[] = [];
  private spawnTimer = 0;
  private spawnInterval = 2.0;
  private asteroidSpeedMult = 1;
  private lockedId: string | null = null;
  private active = false;
  private cameraShake = 0;

  private onImpactCallback: (word: string, pan: number) => void;
  private onProjectionsCallback: (items: AsteroidProjection[]) => void;

  constructor(
    container: HTMLElement,
    onImpact: (word: string, pan: number) => void,
    onProjections: (items: AsteroidProjection[]) => void,
  ) {
    this.container = container;
    this.onImpactCallback = onImpact;
    this.onProjectionsCallback = onProjections;
    this.rockTex = createCraterRockTexture();
    this.cityTex = createCityWindowTexture(0.35);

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
    this.scene.background = new THREE.Color(0x030611);
    this.scene.fog = new THREE.FogExp2(0x030611, 0.018);

    this.camera = new THREE.PerspectiveCamera(56, width / height, 0.1, 140);
    this.camera.position.set(0, 1.2, 12.2);
    this.camera.lookAt(0, 0.2, 0);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.9,
      0.55,
      0.62,
    );
    this.composer.addPass(this.bloomPass);

    this.scene.add(new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.85));
    const sun = new THREE.DirectionalLight(0xfdba74, 2.3);
    sun.position.set(7, 12, 7);
    this.scene.add(sun);

    const cityGlow = new THREE.PointLight(0x38bdf8, 18, 28);
    cityGlow.position.set(0, -3.2, 4);
    this.scene.add(cityGlow);

    // Stars
    const sCount = 580;
    const sPos = new Float32Array(sCount * 3);
    for (let i = 0; i < sCount; i++) {
      sPos[i * 3] = (Math.random() - 0.5) * 46;
      sPos[i * 3 + 1] = Math.random() * 24 - 4;
      sPos[i * 3 + 2] = -Math.random() * 30 - 5;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute("position", new THREE.BufferAttribute(sPos, 3));
    this.stars = new THREE.Points(
      sGeo,
      new THREE.PointsMaterial({ color: 0xe2e8f0, size: 0.08, opacity: 0.8, transparent: true }),
    );
    this.scene.add(this.stars);

    // City Foundation Ground Plane
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 14),
      new THREE.MeshStandardMaterial({ color: 0x070b14, roughness: 0.7 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -4.3, 0);
    this.scene.add(ground);

    // Build 3D Metropolis Skyline across the bottom horizon
    for (let i = 0; i < 28; i++) {
      const h = 1.4 + Math.random() * 2.5;
      const w = 0.65 + Math.random() * 0.65;
      const d = 0.7 + Math.random() * 0.6;
      const mat = new THREE.MeshStandardMaterial({
        map: this.cityTex,
        emissive: 0x1e293b,
        emissiveIntensity: 0.35,
        metalness: 0.5,
        roughness: 0.35,
      });
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      const x = -8.8 + (i / 27) * 17.6 + (Math.random() - 0.5) * 0.35;
      const z = (Math.random() - 0.5) * 3.5;
      m.position.set(x, -4.3 + h / 2, z);
      this.buildings.push({ mesh: m, damaged: false, tiltTarget: 0, sinkY: 0 });
      this.scene.add(m);
    }

    // Translucent Protective City Energy Dome over skyline
    this.shieldDome = new THREE.Mesh(
      new THREE.SphereGeometry(9.8, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2.6),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        wireframe: true,
        transparent: true,
        opacity: 0.16,
      }),
    );
    this.shieldDome.position.set(0, -5.8, 0);
    this.scene.add(this.shieldDome);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    this.animate();
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(this.container.clientWidth, 320);
    const h = Math.max(this.container.clientHeight, 320);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
  }

  public startWave(words: string[], speedMult: number, intervalSec: number): void {
    this.clearAsteroids();
    // Restore city skyline cleanly
    this.shieldDome.visible = true;
    for (const b of this.buildings) {
      b.damaged = false;
      b.tiltTarget = 0;
      b.sinkY = 0;
      b.mesh.rotation.z = 0;
      const mat = b.mesh.material as THREE.MeshStandardMaterial;
      mat.emissive.setHex(0x1e293b);
      mat.emissiveIntensity = 0.35;
    }

    this.wordQueue = [...words];
    this.asteroidSpeedMult = speedMult;
    this.spawnInterval = intervalSec;
    this.spawnTimer = 0.2;
    this.lockedId = null;
    this.active = true;
    this.spawnOne();
  }

  public stop(): void {
    this.active = false;
  }

  public triggerCityCataclysm(): void {
    this.active = false;
    this.shieldDome.visible = false;
    this.cameraShake = 0.7;
    // Ruin multiple skyline buildings & unleash massive firestorm
    this.buildings.forEach((b, idx) => {
      b.damaged = true;
      b.tiltTarget = (idx % 2 === 0 ? 1 : -1) * (0.15 + Math.random() * 0.28);
      b.sinkY = 0.55;
      const mat = b.mesh.material as THREE.MeshStandardMaterial;
      mat.emissive.setHex(0xea580c);
      mat.emissiveIntensity = 0.9;
      if (idx % 3 === 0) {
        this.spawnExplosion(b.mesh.position.clone().add(new THREE.Vector3(0, 0.8, 0)), 0xf97316, 16);
      }
    });
    this.spawnShockRing(new THREE.Vector3(0, -2.5, 1), 0xf97316);
  }

  private damageCityAt(xPos: number): void {
    this.cameraShake = 0.35;
    this.spawnShockRing(new THREE.Vector3(xPos, -2.6, 0.5), 0xf43f5e);
    // Find nearest undamaged buildings to strike & tilt
    for (const b of this.buildings) {
      if (Math.abs(b.mesh.position.x - xPos) < 2.4 && !b.damaged) {
        b.damaged = true;
        b.tiltTarget = (Math.random() - 0.5) * 0.36;
        b.sinkY = 0.35;
        const mat = b.mesh.material as THREE.MeshStandardMaterial;
        mat.emissive.setHex(0x991b1b);
        mat.emissiveIntensity = 0.7;
      }
    }
  }

  private spawnShockRing(origin: THREE.Vector3, hex: number): void {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(0.3, 0.48, 40),
      new THREE.MeshBasicMaterial({
        color: hex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.95,
      }),
    );
    m.position.copy(origin);
    this.scene.add(m);
    this.rings.push({ mesh: m, scale: 1, opacity: 0.95 });
  }

  private clearAsteroids(): void {
    for (const a of this.asteroids) {
      this.scene.remove(a.mesh);
      a.mesh.geometry.dispose();
      (a.mesh.material as THREE.Material).dispose();
    }
    this.asteroids = [];
  }

  private spawnOne(): void {
    if (this.wordQueue.length === 0 || this.asteroids.length >= 5) return;
    const nextWord = this.wordQueue.shift();
    if (!nextWord) return;

    const mesh = new THREE.Mesh(
      createDisplacedRockGeometry(0.7),
      new THREE.MeshStandardMaterial({
        map: this.rockTex,
        bumpMap: this.rockTex,
        bumpScale: 0.16,
        emissive: 0x9a3412,
        emissiveIntensity: 0.4,
        roughness: 0.82,
        metalness: 0.18,
      }),
    );
    mesh.position.set(
      (Math.random() - 0.5) * 10.5,
      5.2 + Math.random() * 1.1,
      (Math.random() - 0.5) * 1.8,
    );
    this.scene.add(mesh);

    this.asteroids.push({
      id: `${Date.now()}-${Math.random()}`,
      word: nextWord,
      typedLen: 0,
      mesh,
      speed: (0.014 + Math.random() * 0.008) * this.asteroidSpeedMult,
      rotVel: new THREE.Vector2(
        0.014 + Math.random() * 0.02,
        0.014 + Math.random() * 0.02,
      ),
    });
  }

  public typeChar(ch: string): {
    hit: boolean;
    destroyed: boolean;
    pan: number;
    remainingCount: number;
  } {
    let target = this.asteroids.find((a) => a.id === this.lockedId);
    if (!target) {
      target = this.asteroids.find(
        (a) => a.word[0]?.toLowerCase() === ch.toLowerCase(),
      );
      if (target) this.lockedId = target.id;
    }

    if (!target) {
      return {
        hit: false,
        destroyed: false,
        pan: 0,
        remainingCount: this.asteroids.length + this.wordQueue.length,
      };
    }

    const expected = target.word[target.typedLen];
    if (expected?.toLowerCase() !== ch.toLowerCase()) {
      const pan = Math.max(-0.9, Math.min(0.9, target.mesh.position.x / 5.5));
      return {
        hit: false,
        destroyed: false,
        pan,
        remainingCount: this.asteroids.length + this.wordQueue.length,
      };
    }

    target.typedLen += 1;
    const pan = Math.max(-0.9, Math.min(0.9, target.mesh.position.x / 5.5));
    this.fireLaserTo(target.mesh.position);

    // Progressive fracture feedback ("meteor yopilib buzila boshlasin"):
    // chips shards off asteroid and intensifies blue/white core glow!
    const frac = target.typedLen / Math.max(1, target.word.length);
    target.mesh.scale.setScalar(1 - frac * 0.25);
    const mat = target.mesh.material as THREE.MeshStandardMaterial;
    mat.emissive.setHex(0x38bdf8);
    mat.emissiveIntensity = 0.5 + frac * 1.4;
    this.spawnExplosion(target.mesh.position, 0x38bdf8, 5);

    if (target.typedLen >= target.word.length) {
      this.spawnExplosion(target.mesh.position, 0xfbbf24, 22);
      this.spawnExplosion(target.mesh.position, 0x38bdf8, 12);
      this.scene.remove(target.mesh);
      target.mesh.geometry.dispose();
      (target.mesh.material as THREE.Material).dispose();
      this.asteroids = this.asteroids.filter((a) => a.id !== target.id);
      this.lockedId = null;
      return {
        hit: true,
        destroyed: true,
        pan,
        remainingCount: this.asteroids.length + this.wordQueue.length,
      };
    }

    return {
      hit: true,
      destroyed: false,
      pan,
      remainingCount: this.asteroids.length + this.wordQueue.length,
    };
  }

  private fireLaserTo(dest: THREE.Vector3): void {
    const points = [new THREE.Vector3(0, -3.5, 4.5), dest.clone()];
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 1 }),
    );
    this.scene.add(line);
    this.beams.push({ line, life: 1 });
  }

  private spawnExplosion(origin: THREE.Vector3, hex: number, count: number): void {
    const geo = new THREE.IcosahedronGeometry(0.11, 0);
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 1 }),
      );
      m.position.copy(origin);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 0.26,
          (Math.random() - 0.5) * 0.26 + 0.04,
          (Math.random() - 0.5) * 0.26,
        ),
        life: 1,
      });
    }
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = window.requestAnimationFrame(this.animate);

    this.stars.rotation.z += 0.0003;
    this.shieldDome.rotation.y += 0.002;
    this.cameraShake *= 0.85;
    this.camera.position.x = (Math.random() - 0.5) * this.cameraShake;
    this.camera.position.y = 1.2 + (Math.random() - 0.5) * this.cameraShake;

    // Animate damaged skyscraper tilts smoothly
    for (const b of this.buildings) {
      if (b.damaged) {
        b.mesh.rotation.z += (b.tiltTarget - b.mesh.rotation.z) * 0.08;
        b.mesh.position.y -= b.sinkY * 0.02;
        b.sinkY *= 0.92;
      }
    }

    if (this.active) {
      this.spawnTimer -= 0.016;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = this.spawnInterval;
        this.spawnOne();
      }
    }

    const projections: AsteroidProjection[] = [];

    for (let i = this.asteroids.length - 1; i >= 0; i--) {
      const a = this.asteroids[i];
      if (!a) continue;
      if (this.active) a.mesh.position.y -= a.speed;
      a.mesh.rotation.x += a.rotVel.x;
      a.mesh.rotation.y += a.rotVel.y;

      if (a.mesh.position.y <= -2.1) {
        const pan = Math.max(-0.9, Math.min(0.9, a.mesh.position.x / 5.5));
        this.damageCityAt(a.mesh.position.x);
        this.spawnExplosion(a.mesh.position, 0xf97316, 22);
        this.scene.remove(a.mesh);
        a.mesh.geometry.dispose();
        (a.mesh.material as THREE.Material).dispose();
        this.asteroids.splice(i, 1);
        if (this.lockedId === a.id) this.lockedId = null;
        this.onImpactCallback(a.word, pan);
        continue;
      }

      const v = a.mesh.position.clone().project(this.camera);
      projections.push({
        id: a.id,
        word: a.word,
        typedLen: a.typedLen,
        screenX: Math.max(8, Math.min(92, (v.x * 0.5 + 0.5) * 100)),
        screenY: Math.max(12, Math.min(78, (-v.y * 0.5 + 0.5) * 100)),
        locked: this.lockedId === a.id,
      });
    }

    this.onProjectionsCallback(projections);

    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      if (!b) continue;
      b.life -= 0.14;
      (b.line.material as THREE.LineBasicMaterial).opacity = Math.max(0, b.life);
      if (b.life <= 0) {
        this.scene.remove(b.line);
        b.line.geometry.dispose();
        (b.line.material as THREE.Material).dispose();
        this.beams.splice(i, 1);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const sp = this.particles[i];
      if (!sp) continue;
      sp.mesh.position.add(sp.vel);
      sp.life -= 0.04;
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, sp.life);
      if (sp.life <= 0) {
        this.scene.remove(sp.mesh);
        (sp.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
      }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      if (!r) continue;
      r.scale += 0.35;
      r.opacity -= 0.045;
      r.mesh.scale.setScalar(r.scale);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, r.opacity);
      if (r.opacity <= 0) {
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        (r.mesh.material as THREE.Material).dispose();
        this.rings.splice(i, 1);
      }
    }

    this.composer.render();
  };

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.clearAsteroids();
    this.rockTex.dispose();
    this.cityTex.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
