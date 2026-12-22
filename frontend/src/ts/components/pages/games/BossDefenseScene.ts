import * as THREE from "three";

type Bolt = {
  mesh: THREE.Mesh;
  progress: number;
};

type Shockwave = {
  mesh: THREE.Mesh;
  scale: number;
  opacity: number;
};

/**
 * Three.js 3D Boss Defense Arena renderer ("Yovuz Matn Hujumi").
 */
export class BossDefenseScene {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private bossGroup: THREE.Group;
  private bossCore: THREE.Mesh;
  private bossWire: THREE.Mesh;
  private shards: THREE.Mesh[] = [];
  private shieldRing: THREE.Mesh;
  private starField: THREE.Points;
  private bolts: Bolt[] = [];
  private shockwaves: Shockwave[] = [];
  private rafId = 0;
  private disposed = false;

  private bossRecoil = 0;
  private bossFlash = 0;
  private lungeFactor = 0;
  private dangerRatio = 0;
  private victoryBurst = false;
  private container: HTMLElement;
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement) {
    this.container = container;
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 260);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    container.innerHTML = "";
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x070913, 0.045);

    this.camera = new THREE.PerspectiveCamera(52, width / height, 0.1, 100);
    this.camera.position.set(0, 1.4, 7.6);
    this.camera.lookAt(0, 0.4, 0);

    // Lighting
    const ambient = new THREE.AmbientLight(0x94a3b8, 0.9);
    this.scene.add(ambient);

    const crimsonLight = new THREE.PointLight(0xf43f5e, 18, 25);
    crimsonLight.position.set(2.8, 3.2, 3.5);
    this.scene.add(crimsonLight);

    const cyanLight = new THREE.PointLight(0x22d3ee, 14, 25);
    cyanLight.position.set(-3.2, -1.5, 4.5);
    this.scene.add(cyanLight);

    // Starfield
    const starCount = 420;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 32;
      starPos[i * 3 + 1] = (Math.random() - 0.5) * 20;
      starPos[i * 3 + 2] = -Math.random() * 26 - 2;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0x38bdf8,
      size: 0.075,
      transparent: true,
      opacity: 0.75,
    });
    this.starField = new THREE.Points(starGeo, starMat);
    this.scene.add(this.starField);

    // Villain Boss Monolith Group
    this.bossGroup = new THREE.Group();
    this.bossGroup.position.set(0, 0.65, -1.2);

    const coreGeo = new THREE.IcosahedronGeometry(1.15, 0);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x1e1b4b,
      emissive: 0xe11d48,
      emissiveIntensity: 0.75,
      metalness: 0.65,
      roughness: 0.25,
    });
    this.bossCore = new THREE.Mesh(coreGeo, coreMat);
    this.bossGroup.add(this.bossCore);

    const wireGeo = new THREE.IcosahedronGeometry(1.42, 1);
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      wireframe: true,
      transparent: true,
      opacity: 0.45,
    });
    this.bossWire = new THREE.Mesh(wireGeo, wireMat);
    this.bossGroup.add(this.bossWire);

    // Orbiting Obsidian Shards
    const shardGeo = new THREE.OctahedronGeometry(0.24, 0);
    for (let i = 0; i < 6; i++) {
      const shardMat = new THREE.MeshStandardMaterial({
        color: 0x312e81,
        emissive: 0x9333ea,
        emissiveIntensity: 0.65,
        metalness: 0.7,
        roughness: 0.2,
      });
      const shard = new THREE.Mesh(shardGeo, shardMat);
      this.shards.push(shard);
      this.bossGroup.add(shard);
    }
    this.scene.add(this.bossGroup);

    // Player Defense Shield Ring
    const ringGeo = new THREE.TorusGeometry(1.55, 0.045, 16, 72);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.65,
    });
    this.shieldRing = new THREE.Mesh(ringGeo, ringMat);
    this.shieldRing.position.set(0, -1.65, 4.2);
    this.shieldRing.rotation.x = Math.PI / 2.25;
    this.scene.add(this.shieldRing);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.animate();
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 260);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  public setState(progressRatio: number, dangerRatio: number): void {
    this.dangerRatio = Math.max(0, Math.min(1, dangerRatio));
    const scale = Math.max(0.55, 1 - progressRatio * 0.32);
    if (!this.victoryBurst) {
      this.bossGroup.scale.setScalar(scale);
    }
  }

  public firePlayerLaser(): void {
    if (this.disposed) return;
    const geo = new THREE.SphereGeometry(0.11, 10, 10);
    const mat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
    const bolt = new THREE.Mesh(geo, mat);
    bolt.position.set((Math.random() - 0.5) * 1.4, -1.2, 4.1);
    this.scene.add(bolt);
    this.bolts.push({ mesh: bolt, progress: 0 });
    this.bossRecoil = 0.28;
    this.bossFlash = 1;
  }

  public triggerBossAttack(): void {
    if (this.disposed) return;
    this.lungeFactor = 0.8;
    const waveGeo = new THREE.RingGeometry(0.42, 0.5, 48);
    const waveMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const wave = new THREE.Mesh(waveGeo, waveMat);
    wave.position.set(0, 0.35, 1.4);
    this.scene.add(wave);
    this.shockwaves.push({ mesh: wave, scale: 1, opacity: 0.85 });
  }

  public triggerVictoryExplosion(): void {
    this.victoryBurst = true;
    const mat = this.bossCore.material as THREE.MeshStandardMaterial;
    mat.emissive.setHex(0x10b981);
    mat.emissiveIntensity = 1.6;
  }

  public reset(): void {
    this.victoryBurst = false;
    this.dangerRatio = 0;
    this.bossRecoil = 0;
    this.lungeFactor = 0;
    this.bossGroup.scale.setScalar(1);
    const mat = this.bossCore.material as THREE.MeshStandardMaterial;
    mat.emissive.setHex(0xe11d48);
    mat.emissiveIntensity = 0.75;
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = window.requestAnimationFrame(this.animate);

    const t = performance.now() * 0.001;

    this.starField.rotation.z = t * 0.03;

    // Boss hovering & rotation
    this.bossCore.rotation.y += 0.014;
    this.bossCore.rotation.x += 0.008;
    this.bossWire.rotation.y -= 0.01;
    this.bossWire.rotation.z += 0.006;

    this.bossRecoil *= 0.85;
    this.lungeFactor *= 0.88;
    this.bossFlash *= 0.86;

    const zApproach = -1.2 + this.dangerRatio * 2.2 + this.lungeFactor * 1.4 - this.bossRecoil;
    this.bossGroup.position.z = zApproach;
    this.bossGroup.position.y = 0.65 + Math.sin(t * 2.1) * 0.16;

    if (this.victoryBurst) {
      this.bossGroup.scale.multiplyScalar(0.95);
    }

    const coreMat = this.bossCore.material as THREE.MeshStandardMaterial;
    if (!this.victoryBurst) {
      coreMat.emissiveIntensity = 0.65 + this.bossFlash * 1.1 + this.dangerRatio * 0.5;
    }

    this.shards.forEach((shard, idx) => {
      const ang = t * 1.4 + (idx * Math.PI * 2) / this.shards.length;
      const rad = this.victoryBurst ? 3.5 + t * 0.2 : 1.9;
      shard.position.set(
        Math.cos(ang) * rad,
        Math.sin(ang * 1.5) * 0.55,
        Math.sin(ang) * rad,
      );
      shard.rotation.y += 0.04;
    });

    this.shieldRing.rotation.z = t * 0.8;

    // Move laser bolts toward boss
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      if (!b) continue;
      b.progress += 0.14;
      b.mesh.position.lerp(this.bossGroup.position, 0.24);
      if (b.progress >= 1) {
        this.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        (b.mesh.material as THREE.Material).dispose();
        this.bolts.splice(i, 1);
      }
    }

    // Expand shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const w = this.shockwaves[i];
      if (!w) continue;
      w.scale += 0.25;
      w.opacity -= 0.035;
      w.mesh.scale.setScalar(w.scale);
      (w.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, w.opacity);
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
