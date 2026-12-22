import * as THREE from "three";

export type RaceSceneState = {
  playerProgress: number; // 0..1
  botsProgress: number[]; // length 3, 0..1
  wpm: number;
  nitroActive: boolean;
  errorJitter: number; // 0..1
};

function createRacerMesh(primaryHex: number, glowHex: number): {
  group: THREE.Group;
  thruster: THREE.Mesh;
} {
  const group = new THREE.Group();

  const bodyGeo = new THREE.BoxGeometry(0.95, 0.34, 2.2);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: primaryHex,
    metalness: 0.72,
    roughness: 0.22,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = 0.25;
  group.add(body);

  // Cockpit canopy
  const cockpitGeo = new THREE.BoxGeometry(0.62, 0.26, 0.95);
  const cockpitMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: glowHex,
    emissiveIntensity: 0.35,
    metalness: 0.9,
    roughness: 0.1,
  });
  const cockpit = new THREE.Mesh(cockpitGeo, cockpitMat);
  cockpit.position.set(0, 0.48, -0.05);
  group.add(cockpit);

  // Rear Wing Spoiler
  const wingGeo = new THREE.BoxGeometry(1.15, 0.08, 0.32);
  const wingMat = new THREE.MeshStandardMaterial({
    color: glowHex,
    emissive: glowHex,
    emissiveIntensity: 0.4,
  });
  const wing = new THREE.Mesh(wingGeo, wingMat);
  wing.position.set(0, 0.56, 0.95);
  group.add(wing);

  // Glowing Exhaust Thruster
  const thrusterGeo = new THREE.ConeGeometry(0.2, 0.7, 12);
  const thrusterMat = new THREE.MeshBasicMaterial({
    color: glowHex,
    transparent: true,
    opacity: 0.85,
  });
  const thruster = new THREE.Mesh(thrusterGeo, thrusterMat);
  thruster.rotation.x = Math.PI / 2;
  thruster.position.set(0, 0.25, 1.38);
  group.add(thruster);

  return { group, thruster };
}

/**
 * Three.js 3D Cyber Highway Race renderer ("3D Kiber Poyga").
 */
export class CyberRaceScene {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private playerCar: { group: THREE.Group; thruster: THREE.Mesh };
  private botCars: { group: THREE.Group; thruster: THREE.Mesh }[] = [];
  private stripes: THREE.Mesh[] = [];
  private arches: THREE.Mesh[] = [];
  private rafId = 0;
  private disposed = false;
  private container: HTMLElement;
  private resizeObserver: ResizeObserver;

  private state: RaceSceneState = {
    playerProgress: 0,
    botsProgress: [0, 0, 0],
    wpm: 0,
    nitroActive: false,
    errorJitter: 0,
  };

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
    this.scene.fog = new THREE.FogExp2(0x060b19, 0.025);

    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 140);
    this.camera.position.set(0, 2.7, 5.8);
    this.camera.lookAt(0, 0.6, -12);

    this.scene.add(new THREE.AmbientLight(0xcbd5e1, 1.0));
    const keyLight = new THREE.DirectionalLight(0x38bdf8, 2.4);
    keyLight.position.set(6, 12, 8);
    this.scene.add(keyLight);

    const sunMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    const horizonSun = new THREE.Mesh(new THREE.CircleGeometry(7, 36), sunMat);
    horizonSun.position.set(0, 5.5, -75);
    this.scene.add(horizonSun);

    // 4-Lane Cyber Highway Deck
    const roadGeo = new THREE.PlaneGeometry(11, 140);
    const roadMat = new THREE.MeshStandardMaterial({
      color: 0x0b1120,
      metalness: 0.4,
      roughness: 0.6,
    });
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.z = -50;
    this.scene.add(road);

    // Neon Side Rails
    const railGeo = new THREE.BoxGeometry(0.16, 0.25, 140);
    const leftRail = new THREE.Mesh(
      railGeo,
      new THREE.MeshBasicMaterial({ color: 0x22d3ee }),
    );
    leftRail.position.set(-5.5, 0.12, -50);
    this.scene.add(leftRail);

    const rightRail = new THREE.Mesh(
      railGeo,
      new THREE.MeshBasicMaterial({ color: 0xa855f7 }),
    );
    rightRail.position.set(5.5, 0.12, -50);
    this.scene.add(rightRail);

    // Scrolling Center Lane Stripes
    const stripeGeo = new THREE.PlaneGeometry(0.14, 2.4);
    const stripeMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.7,
    });
    for (let z = 6; z > -95; z -= 6) {
      for (const x of [-2.7, 0, 2.7]) {
        const s = new THREE.Mesh(stripeGeo, stripeMat);
        s.rotation.x = -Math.PI / 2;
        s.position.set(x, 0.02, z);
        this.stripes.push(s);
        this.scene.add(s);
      }
    }

    // Neon Overpass Arches
    const archGeo = new THREE.TorusGeometry(6.2, 0.09, 10, 40, Math.PI);
    const archMat = new THREE.MeshBasicMaterial({
      color: 0x6366f1,
      transparent: true,
      opacity: 0.55,
    });
    for (let i = 0; i < 6; i++) {
      const arch = new THREE.Mesh(archGeo, archMat);
      arch.position.set(0, 0, -i * 18);
      this.arches.push(arch);
      this.scene.add(arch);
    }

    // Player Car (Lane -1.35 or center-left)
    this.playerCar = createRacerMesh(0x4f46e5, 0x22d3ee);
    this.playerCar.group.position.set(-1.35, 0, 0.5);
    this.scene.add(this.playerCar.group);

    // 3 Rival AI Cars in lanes
    const botSpecs = [
      { lane: -4.05, body: 0xd97706, glow: 0xfbbf24 },
      { lane: 1.35, body: 0x059669, glow: 0x34d399 },
      { lane: 4.05, body: 0xbe123c, glow: 0xf43f5e },
    ];
    for (const spec of botSpecs) {
      const bot = createRacerMesh(spec.body, spec.glow);
      bot.group.position.set(spec.lane, 0, 0.5);
      this.botCars.push(bot);
      this.scene.add(bot.group);
    }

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

  public updateState(next: RaceSceneState): void {
    this.state = next;
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = window.requestAnimationFrame(this.animate);

    const speed = Math.max(0.25, Math.min(2.2, 0.3 + this.state.wpm / 55));

    // Scroll stripes & arches
    for (const s of this.stripes) {
      s.position.z += speed * 0.85;
      if (s.position.z > 8) s.position.z -= 102;
    }
    for (const a of this.arches) {
      a.position.z += speed * 0.85;
      if (a.position.z > 8) a.position.z -= 108;
    }

    // Dynamic camera FOV warp with speed & nitro
    const targetFov = this.state.nitroActive
      ? 74
      : Math.min(72, 58 + this.state.wpm * 0.14);
    this.camera.fov += (targetFov - this.camera.fov) * 0.08;
    this.camera.updateProjectionMatrix();

    // Error jitter on player car
    const jitterX =
      this.state.errorJitter > 0.05
        ? Math.sin(performance.now() * 0.09) * 0.14 * this.state.errorJitter
        : 0;
    this.playerCar.group.position.x = -1.35 + jitterX;
    this.playerCar.thruster.scale.y = this.state.nitroActive
      ? 2.2
      : 0.8 + Math.min(1.1, this.state.wpm / 80);

    // Position AI cars relative to player along track
    const scaleTrack = 48; // 100% diff = 48 units ahead/behind
    this.botCars.forEach((bot, idx) => {
      const botProg = this.state.botsProgress[idx] ?? 0;
      const diff = botProg - this.state.playerProgress;
      const targetZ = 0.5 - diff * scaleTrack;
      const clampedZ = Math.max(-55, Math.min(7, targetZ));
      bot.group.position.z += (clampedZ - bot.group.position.z) * 0.1;
      bot.group.position.y = Math.sin(performance.now() * 0.004 + idx) * 0.03;
    });

    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.renderer.dispose();
  }
}
