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
type BlastSpark = { mesh: THREE.Mesh; vel: THREE.Vector3; life: number };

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
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      ctx.fillStyle = Math.random() > 0.65 ? "#1e293b" : "#475569";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Subtle magma fissures
    ctx.strokeStyle = "#ea580c";
    ctx.lineWidth = 2;
    for (let i = 0; i < 10; i++) {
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
      Math.sin(vx * 5.2 + vy * 3.1) * 0.14 +
      Math.cos(vz * 4.8 + vx * 2.4) * 0.12;
    pos.setXYZ(i, vx * noise, vy * noise, vz * noise);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Photorealistic Displaced Cratered 3D Asteroids + Atmospheric Glow + Bloom.
 */
export class MeteorDefenseScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private planetHorizon: THREE.Mesh;
  private stars: THREE.Points;
  private rockTex: THREE.CanvasTexture;
  private asteroids: AsteroidEntity[] = [];
  private beams: LaserBeam[] = [];
  private sparks: BlastSpark[] = [];
  private rafId = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private wordQueue: string[] = [];
  private spawnTimer = 0;
  private spawnInterval = 2.0;
  private asteroidSpeedMult = 1;
  private lockedId: string | null = null;
  private active = false;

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
    this.scene.background = new THREE.Color(0x02050d);
    this.scene.fog = new THREE.FogExp2(0x02050d, 0.02);

    this.camera = new THREE.PerspectiveCamera(56, width / height, 0.1, 120);
    this.camera.position.set(0, 0.4, 11.2);
    this.camera.lookAt(0, 0.4, 0);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.85,
      0.5,
      0.65,
    );
    this.composer.addPass(this.bloomPass);

    this.scene.add(new THREE.HemisphereLight(0x94a3b8, 0x0f172a, 0.8));
    const sun = new THREE.DirectionalLight(0xfdba74, 2.5);
    sun.position.set(7, 11, 7);
    this.scene.add(sun);

    const earthGlow = new THREE.PointLight(0x38bdf8, 22, 32);
    earthGlow.position.set(0, -5, 4);
    this.scene.add(earthGlow);

    const starCount = 620;
    const pos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 44;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 28;
      pos[i * 3 + 2] = -Math.random() * 28 - 4;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xe2e8f0, size: 0.08, opacity: 0.82, transparent: true }),
    );
    this.scene.add(this.stars);

    // Earth Atmosphere Limb & Orbital Shield Horizon
    this.planetHorizon = new THREE.Mesh(
      new THREE.SphereGeometry(14.5, 48, 32),
      new THREE.MeshPhysicalMaterial({
        color: 0x0c4a6e,
        emissive: 0x0284c7,
        emissiveIntensity: 0.45,
        roughness: 0.5,
        metalness: 0.3,
      }),
    );
    this.planetHorizon.position.set(0, -17.9, -1);
    this.scene.add(this.planetHorizon);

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
      createDisplacedRockGeometry(0.68),
      new THREE.MeshStandardMaterial({
        map: this.rockTex,
        bumpMap: this.rockTex,
        bumpScale: 0.14,
        emissive: 0x9a3412,
        emissiveIntensity: 0.35,
        roughness: 0.85,
        metalness: 0.15,
      }),
    );
    mesh.position.set(
      (Math.random() - 0.5) * 10.5,
      5.0 + Math.random() * 1.1,
      (Math.random() - 0.5) * 2.2,
    );
    this.scene.add(mesh);

    this.asteroids.push({
      id: `${Date.now()}-${Math.random()}`,
      word: nextWord,
      typedLen: 0,
      mesh,
      speed: (0.014 + Math.random() * 0.008) * this.asteroidSpeedMult,
      rotVel: new THREE.Vector2(
        0.012 + Math.random() * 0.018,
        0.012 + Math.random() * 0.018,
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
    (target.mesh.material as THREE.MeshStandardMaterial).emissive.setHex(
      0x0284c7,
    );

    if (target.typedLen >= target.word.length) {
      this.spawnExplosion(target.mesh.position, 0x38bdf8);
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
    const points = [new THREE.Vector3(0, -3.7, 4.5), dest.clone()];
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const line = new THREE.Line(
      geo,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 1 }),
    );
    this.scene.add(line);
    this.beams.push({ line, life: 1 });
  }

  private spawnExplosion(origin: THREE.Vector3, hex: number): void {
    const geo = new THREE.IcosahedronGeometry(0.1, 0);
    for (let i = 0; i < 20; i++) {
      const m = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 1 }),
      );
      m.position.copy(origin);
      this.scene.add(m);
      this.sparks.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 0.24,
          (Math.random() - 0.5) * 0.24,
          (Math.random() - 0.5) * 0.24,
        ),
        life: 1,
      });
    }
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = window.requestAnimationFrame(this.animate);

    this.stars.rotation.z += 0.0003;
    this.planetHorizon.rotation.y += 0.0012;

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

      if (a.mesh.position.y <= -3.3) {
        const pan = Math.max(-0.9, Math.min(0.9, a.mesh.position.x / 5.5));
        this.spawnExplosion(a.mesh.position, 0xf43f5e);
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
        screenY: Math.max(12, Math.min(82, (-v.y * 0.5 + 0.5) * 100)),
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

    this.composer.render();
  };

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.clearAsteroids();
    this.rockTex.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
