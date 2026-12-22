import * as THREE from "three";

export type AsteroidProjection = {
  id: string;
  word: string;
  typedLen: number;
  screenX: number; // % 0..100
  screenY: number; // % 0..100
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

type LaserBeam = {
  line: THREE.Line;
  life: number;
};

type BlastSpark = {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
};

/**
 * Three.js 3D Meteor Shower Orbital Defense renderer ("3D Meteorit Yomg'iri").
 */
export class MeteorDefenseScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private planetArc: THREE.Mesh;
  private stars: THREE.Points;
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

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    container.innerHTML = "";
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x030712);
    this.scene.fog = new THREE.FogExp2(0x030712, 0.025);

    this.camera = new THREE.PerspectiveCamera(56, width / height, 0.1, 100);
    this.camera.position.set(0, 0.5, 11);
    this.camera.lookAt(0, 0.5, 0);

    this.scene.add(new THREE.AmbientLight(0x94a3b8, 0.9));
    const sunLight = new THREE.DirectionalLight(0xf97316, 2.2);
    sunLight.position.set(6, 10, 6);
    this.scene.add(sunLight);

    const rimLight = new THREE.PointLight(0x38bdf8, 16, 30);
    rimLight.position.set(0, -4, 4);
    this.scene.add(rimLight);

    // Starfield backdrop
    const starCount = 500;
    const pos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 38;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 26;
      pos[i * 3 + 2] = -Math.random() * 25 - 4;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xbae6fd, size: 0.08, opacity: 0.8, transparent: true }),
    );
    this.scene.add(this.stars);

    // Orbital Planetary Shield Horizon at bottom
    this.planetArc = new THREE.Mesh(
      new THREE.TorusGeometry(14, 0.12, 16, 96, Math.PI),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.65 }),
    );
    this.planetArc.position.set(0, -17.2, 0);
    this.scene.add(this.planetArc);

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

    const geo = new THREE.DodecahedronGeometry(0.68, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      emissive: 0xea580c,
      emissiveIntensity: 0.45,
      metalness: 0.45,
      roughness: 0.6,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(
      (Math.random() - 0.5) * 11,
      5.2 + Math.random() * 1.2,
      (Math.random() - 0.5) * 2.5,
    );
    this.scene.add(mesh);

    this.asteroids.push({
      id: `${Date.now()}-${Math.random()}`,
      word: nextWord,
      typedLen: 0,
      mesh,
      speed: (0.015 + Math.random() * 0.008) * this.asteroidSpeedMult,
      rotVel: new THREE.Vector2(
        0.015 + Math.random() * 0.02,
        0.015 + Math.random() * 0.02,
      ),
    });
  }

  /**
   * Process single typed key character against locked or matching asteroid.
   * Returns { hit, destroyed, pan, remainingWords }.
   */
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
      if (target) {
        this.lockedId = target.id;
      }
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
      const pan = Math.max(-0.9, Math.min(0.9, target.mesh.position.x / 6));
      return {
        hit: false,
        destroyed: false,
        pan,
        remainingCount: this.asteroids.length + this.wordQueue.length,
      };
    }

    target.typedLen += 1;
    const pan = Math.max(-0.9, Math.min(0.9, target.mesh.position.x / 6));
    this.fireLaserTo(target.mesh.position);
    (target.mesh.material as THREE.MeshStandardMaterial).emissive.setHex(
      0x22d3ee,
    );

    if (target.typedLen >= target.word.length) {
      this.spawnExplosion(target.mesh.position, 0x22d3ee);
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
    const points = [new THREE.Vector3(0, -3.8, 4.5), dest.clone()];
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const mat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.95,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.beams.push({ line, life: 1 });
  }

  private spawnExplosion(origin: THREE.Vector3, hex: number): void {
    const geo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({
          color: hex,
          transparent: true,
          opacity: 1,
        }),
      );
      m.position.copy(origin);
      this.scene.add(m);
      this.sparks.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 0.25,
          (Math.random() - 0.5) * 0.25,
          (Math.random() - 0.5) * 0.25,
        ),
        life: 1,
      });
    }
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = window.requestAnimationFrame(this.animate);

    this.stars.rotation.z += 0.0004;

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
      if (this.active) {
        a.mesh.position.y -= a.speed;
      }
      a.mesh.rotation.x += a.rotVel.x;
      a.mesh.rotation.y += a.rotVel.y;

      if (a.mesh.position.y <= -3.3) {
        const pan = Math.max(-0.9, Math.min(0.9, a.mesh.position.x / 6));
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

    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.clearAsteroids();
    this.renderer.dispose();
  }
}
