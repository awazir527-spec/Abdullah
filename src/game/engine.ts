import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { soundEngine } from './audio';
import { computeWeaponStats, ENEMIES, MISSIONS, OPERATIVES, WEAPON_MAP } from './data';
import { buildEnemyRig, buildTacticalArena, buildWeaponRig, EnemyRig, WeaponRig } from './models';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import {
  ArStatus,
  EnemyIndicator,
  EnemyType,
  FloatingDamage,
  GameMode,
  GraphicsQuality,
  HudSnapshot,
  MatchPhase,
  PlayerProgress,
  WeaponId,
} from './types';

// Reusable scratch math objects (zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _ndcCenter = new THREE.Vector2(0, 0);
const _up = new THREE.Vector3(0, 1, 0);

interface ActiveEnemy {
  id: number;
  type: EnemyType;
  rig: EnemyRig;
  health: number;
  maxHealth: number;
  speed: number;
  damage: number;
  attackCooldown: number;
  attackTimer: number;
  scoreValue: number;
  coinDrop: number;
  xpDrop: number;
  strafePhase: number;
  strafeDir: number;
  preferredDist: number;
  flyingHeight: number;
  hitFlashTimer: number;
}

interface LaserBeam {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface EnemyProjectile {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  damage: number;
  life: number;
}

interface Particle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onMatchEnd: (summary: HudSnapshot) => void;
  onArStreamChange: (stream: MediaStream | null, status: ArStatus, error: string | null) => void;
  onContextLost: (lost: boolean) => void;
}

export class LightWarsEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: ProceduralTextureSet;
  private isSoftwareGl = false;
  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;

  private arenaGroup!: THREE.Group;
  private arFloorPlane!: THREE.Mesh;
  private arReticle!: THREE.Group;
  private showcaseGroup!: THREE.Group;
  private showcaseDrones: { rig: EnemyRig; angle: number; radius: number; height: number }[] = [];

  private weaponRigs: Partial<Record<WeaponId, WeaponRig>> = {};
  private currentWeaponRig: WeaponRig | null = null;
  private currentWeaponId: WeaponId = 'laser_gun';

  private raycaster = new THREE.Raycaster();
  private enemies: ActiveEnemy[] = [];
  private hitboxes: THREE.Mesh[] = [];
  private beams: LaserBeam[] = [];
  private enemyProjectiles: EnemyProjectile[] = [];
  private particles: Particle[] = [];

  private beamGeo = new THREE.CylinderGeometry(0.018, 0.018, 1, 6);
  private projGeo = new THREE.SphereGeometry(0.16, 8, 8);
  private particleGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);

  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private elapsedTotal = 0;
  private lastHudPush = 0;
  private fpsSamples = 0;
  private fpsTimer = 0;
  private currentFps = 60;

  // Match & state
  private inMenu = true;
  private phase: MatchPhase = 'active';
  private mode: GameMode = 'survival';
  private missionId: number | null = null;
  private missionTitle = '';
  private objectiveText = '';
  private progress: PlayerProgress;

  private wave = 1;
  private totalWaves = 5;
  private waveQueue: { enemy: EnemyType; count: number }[] = [];
  private spawnTimer = 0;
  private pendingWaveSpawns: EnemyType[] = [];
  private difficultyScale = 1.0;

  private health = 115;
  private maxHealth = 115;
  private shield = 50;
  private maxShield = 50;
  private shieldRegenDelay = 0;
  private score = 0;
  private combo = 0;
  private comboTimer = 0;
  private enemiesKilled = 0;
  private bossKills = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private headshots = 0;
  private elapsedMatch = 0;
  private earnedCoins = 0;
  private earnedXp = 0;
  private starsEarned = 0;
  private unlockedWeaponReward: WeaponId | null = null;

  private ammoMap: Record<WeaponId, { mag: number; reserve: number }> = {
    laser_gun: { mag: 16, reserve: 160 },
    plasma_rifle: { mag: 30, reserve: 240 },
    energy_blaster: { mag: 8, reserve: 64 },
    sniper_rail: { mag: 6, reserve: 48 },
    heavy_pulse: { mag: 20, reserve: 140 },
  };
  private fireCooldown = 0;
  private reloading = false;
  private reloadTimer = 0;
  private reloadDuration = 1.2;
  private isFiringHeld = false;

  // Camera & input
  private yaw = 0;
  private pitch = 0;
  private playerPos = new THREE.Vector3(0, 1.65, 0);
  private shakeAmp = 0;
  private recoilOffset = 0;
  private recoilPitch = 0;
  private muzzleFlashTimer = 0;
  private hitMarkerTick = 0;
  private hitMarkerCrit = false;
  private damageFlashTick = 0;
  private floatingDamages: { data: FloatingDamage; life: number }[] = [];
  private nextEnemyId = 1;
  private nextFloatId = 1;

  private keysPressed = new Set<string>();
  private draggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerIdLook: number | null = null;

  // AR camera state
  private arStatus: ArStatus = 'off';
  private arError: string | null = null;
  private arStream: MediaStream | null = null;
  private anchorPlaced = true;
  private arWanted = false;
  private gyroBaseAlpha: number | null = null;

  // Bound event listeners
  private onResizeBound = () => this.handleResize();
  private onKeyDownBound = (e: KeyboardEvent) => this.handleKeyDown(e);
  private onKeyUpBound = (e: KeyboardEvent) => this.handleKeyUp(e);
  private onPointerDownBound = (e: PointerEvent) => this.handlePointerDown(e);
  private onPointerMoveBound = (e: PointerEvent) => this.handlePointerMove(e);
  private onPointerUpBound = (e: PointerEvent) => this.handlePointerUp(e);
  private onMouseMoveLockBound = (e: MouseEvent) => this.handlePointerLockMove(e);
  private onDeviceOrientationBound = (e: DeviceOrientationEvent) => this.handleDeviceOrientation(e);

  constructor(container: HTMLElement, initialProgress: PlayerProgress, callbacks: EngineCallbacks) {
    this.container = container;
    this.progress = initialProgress;
    this.callbacks = callbacks;
    this.currentWeaponId = initialProgress.selectedWeapon;

    this.initScene();
    this.bindEvents();
    this.applyGraphicsQuality(initialProgress.settings.graphics);
    this.buildShowcase();
    this.startLoop();
  }

  private initScene(): void {
    this.isSoftwareGl = (() => {
      try {
        const probeCanvas = document.createElement('canvas');
        const gl = probeCanvas.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setClearColor(0x070b12, 1);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.container.appendChild(this.renderer.domElement);

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.callbacks.onContextLost(true);
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.callbacks.onContextLost(false);
    });

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070b12);
    this.scene.fog = new THREE.FogExp2(0x070b12, 0.0175);

    this.camera = new THREE.PerspectiveCamera(64, w / h, 0.08, 220);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    // Zero-dependency procedural studio environment reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Warm/cool 3-point tactical lighting rig
    this.hemiLight = new THREE.HemisphereLight(0x9bd2ff, 0x1e2532, 0.9);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffe6c4, 1.9);
    this.keyLight.position.set(14, 24, 16);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 70;
    const d = 24;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x38bdf8, 0.95);
    this.rimLight.position.set(-16, 12, -18);
    this.scene.add(this.rimLight);

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.beamGeo.rotateX(Math.PI / 2);

    this.arenaGroup = buildTacticalArena(this.textures);
    this.scene.add(this.arenaGroup);

    // AR surface detection hex plane & anchor reticle
    this.arFloorPlane = new THREE.Mesh(
      new THREE.CircleGeometry(18, 48),
      new THREE.MeshBasicMaterial({
        map: this.textures.arGridMap,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.arFloorPlane.rotation.x = -Math.PI / 2;
    this.arFloorPlane.position.y = 0.02;
    this.arFloorPlane.visible = false;
    this.scene.add(this.arFloorPlane);

    this.arReticle = new THREE.Group();
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(1.4, 1.56, 40),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
    );
    outerRing.rotation.x = -Math.PI / 2;
    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.56, 28),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false }),
    );
    innerRing.rotation.x = -Math.PI / 2;
    this.arReticle.add(outerRing, innerRing);
    this.arReticle.position.set(0, 0.04, -6.5);
    this.arReticle.visible = false;
    this.scene.add(this.arReticle);

    // Pre-build raycaster layer config
    this.raycaster.layers.set(1);

    // Pre-warm weapon rig
    this.equipWeapon(this.currentWeaponId, false);
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private buildShowcase(): void {
    this.showcaseGroup = new THREE.Group();
    const types: EnemyType[] = ['alien_robot', 'flying_drone', 'combat_robot'];
    types.forEach((type, i) => {
      const rig = buildEnemyRig(type, this.textures, 9000 + i);
      rig.healthBarGroup.visible = false;
      const angle = (i / types.length) * Math.PI * 2;
      const radius = type === 'flying_drone' ? 7.5 : 10.5;
      const height = ENEMIES[type].flyingHeight;
      rig.group.position.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius - 4);
      rig.group.lookAt(0, height, 0);
      this.showcaseGroup.add(rig.group);
      this.showcaseDrones.push({ rig, angle, radius, height });
    });
    this.scene.add(this.showcaseGroup);
  }

  public updateProgress(progress: PlayerProgress): void {
    const prevGraphics = this.progress.settings.graphics;
    this.progress = progress;
    if (prevGraphics !== progress.settings.graphics) {
      this.applyGraphicsQuality(progress.settings.graphics);
    }
    soundEngine.setVolumes(progress.settings.sfxVolume, progress.settings.musicVolume);
    if (this.inMenu && this.currentWeaponId !== progress.selectedWeapon) {
      this.equipWeapon(progress.selectedWeapon, false);
    }
  }

  public applyGraphicsQuality(quality: GraphicsQuality): void {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.keyLight.castShadow = false;
      return;
    }
    const dpr = window.devicePixelRatio || 1;
    if (quality === 'low') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.keyLight.castShadow = false;
    } else if (quality === 'medium') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.5));
      this.renderer.shadowMap.enabled = true;
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(512, 512);
    } else {
      this.renderer.setPixelRatio(Math.min(dpr, 2));
      this.renderer.shadowMap.enabled = true;
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
    }
    this.handleResize();
  }

  public async requestArCamera(enable: boolean): Promise<void> {
    this.arWanted = enable;
    if (!enable) {
      this.stopArCamera();
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.arStatus = 'unavailable';
      this.arError = 'Camera API not supported on this device. Using 3D Tactical Arena.';
      this.applyArenaBackgroundMode();
      this.callbacks.onArStreamChange(null, this.arStatus, this.arError);
      return;
    }
    this.arStatus = 'initializing';
    this.arError = null;
    this.callbacks.onArStreamChange(null, this.arStatus, null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      if (this.disposed || !this.arWanted) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      this.arStream = stream;
      this.arStatus = 'active';
      this.arError = null;
      this.applyArenaBackgroundMode();
      this.callbacks.onArStreamChange(stream, this.arStatus, null);
    } catch {
      this.arStream = null;
      this.arStatus = 'unavailable';
      this.arError = 'Camera access unavailable or declined. Using 3D Tactical Arena.';
      this.applyArenaBackgroundMode();
      this.callbacks.onArStreamChange(null, this.arStatus, this.arError);
    }
  }

  private stopArCamera(): void {
    if (this.arStream) {
      this.arStream.getTracks().forEach((t) => t.stop());
      this.arStream = null;
    }
    this.arStatus = 'off';
    this.arError = null;
    this.applyArenaBackgroundMode();
    this.callbacks.onArStreamChange(null, this.arStatus, null);
  }

  private applyArenaBackgroundMode(): void {
    const arLive = this.arStatus === 'active';
    if (arLive) {
      this.scene.background = null;
      this.scene.fog = null;
      this.renderer.setClearColor(0x000000, 0);
      this.arenaGroup.visible = false;
      this.arFloorPlane.visible = !this.inMenu;
    } else {
      this.scene.background = new THREE.Color(0x070b12);
      this.scene.fog = new THREE.FogExp2(0x070b12, 0.0175);
      this.renderer.setClearColor(0x070b12, 1);
      this.arenaGroup.visible = true;
      this.arFloorPlane.visible = false;
    }
  }

  public startMatch(mode: GameMode, missionId: number | null, useArCamera: boolean): void {
    soundEngine.unlock();
    soundEngine.startMusic();
    this.clearCombatEntities();
    this.inMenu = false;
    this.showcaseGroup.visible = false;
    this.mode = mode;
    this.missionId = missionId;

    const operative = OPERATIVES.find((o) => o.id === this.progress.selectedOperative) ?? OPERATIVES[0];
    this.maxHealth = 100 + operative.healthBonus;
    this.health = this.maxHealth;
    this.maxShield = 50;
    this.shield = this.maxShield;
    this.shieldRegenDelay = 0;

    this.score = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.enemiesKilled = 0;
    this.bossKills = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.headshots = 0;
    this.elapsedMatch = 0;
    this.earnedCoins = 0;
    this.earnedXp = 0;
    this.starsEarned = 0;
    this.unlockedWeaponReward = null;
    this.reloading = false;
    this.fireCooldown = 0;
    this.isFiringHeld = false;
    this.yaw = 0;
    this.pitch = 0;
    this.playerPos.set(0, 1.65, 0);
    this.gyroBaseAlpha = null;

    // Reset ammo across all weapons
    for (const id of Object.keys(WEAPON_MAP) as WeaponId[]) {
      const up = this.progress.weaponUpgrades[id];
      const stats = computeWeaponStats(id, up, operative.damageBonusPct, operative.reloadBonusPct);
      this.ammoMap[id] = { mag: stats.magSize, reserve: stats.reserveAmmo };
    }
    this.equipWeapon(this.progress.selectedWeapon, false);
    if (this.currentWeaponRig) this.currentWeaponRig.root.visible = true;

    // Configure waves per mode
    this.wave = 1;
    if (mode === 'mission' && missionId !== null) {
      const mission = MISSIONS.find((m) => m.id === missionId) ?? MISSIONS[0];
      this.missionTitle = `Mission ${mission.id}: ${mission.title}`;
      this.objectiveText = mission.objective;
      this.difficultyScale = mission.difficulty;
      this.waveQueue = [...mission.waves];
      this.totalWaves = mission.waves.length;
    } else if (mode === 'survival') {
      this.missionTitle = 'AR Survival';
      this.objectiveText = 'Survive 5 escalating waves of enemy units.';
      this.difficultyScale = 1.05;
      this.waveQueue = [
        { enemy: 'alien_robot', count: 4 },
        { enemy: 'flying_drone', count: 5 },
        { enemy: 'combat_robot', count: 2 },
        { enemy: 'alien_robot', count: 6 },
        { enemy: 'boss_titan', count: 1 },
      ];
      this.totalWaves = this.waveQueue.length;
    } else if (mode === 'endless') {
      this.missionTitle = 'Endless Mode';
      this.objectiveText = 'Hold out as long as possible for a high score.';
      this.difficultyScale = 1.0;
      this.waveQueue = [];
      this.totalWaves = 999;
    } else if (mode === 'boss') {
      this.missionTitle = 'Boss Battle';
      this.objectiveText = 'Defeat the armored Overlord Titan and escorts.';
      this.difficultyScale = 1.25;
      this.waveQueue = [
        { enemy: 'boss_titan', count: 1 },
        { enemy: 'flying_drone', count: 4 },
      ];
      this.totalWaves = 1;
    } else {
      this.missionTitle = 'Training Range';
      this.objectiveText = 'Practice aiming, weak points, and reloads.';
      this.difficultyScale = 0.72;
      this.waveQueue = [{ enemy: 'alien_robot', count: 3 }];
      this.totalWaves = 99;
    }

    if (useArCamera) {
      void this.requestArCamera(true);
      this.phase = 'placing';
      this.anchorPlaced = false;
      this.arReticle.visible = true;
    } else {
      this.stopArCamera();
      this.phase = 'active';
      this.anchorPlaced = true;
      this.arReticle.visible = false;
      this.spawnCurrentWave();
    }

    this.pushHudSnapshot();
  }

  public confirmArAnchor(): void {
    if (this.phase !== 'placing') return;
    soundEngine.playUiClick();
    this.anchorPlaced = true;
    this.arReticle.visible = false;
    this.phase = 'active';
    this.spawnCurrentWave();
    this.pushHudSnapshot();
  }

  public returnToMenu(): void {
    this.clearCombatEntities();
    this.inMenu = true;
    this.phase = 'active';
    this.isFiringHeld = false;
    this.showcaseGroup.visible = true;
    this.arReticle.visible = false;
    this.arFloorPlane.visible = false;
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }
    this.stopArCamera();
    soundEngine.stopMusic();
    this.pushHudSnapshot();
  }

  public togglePause(): void {
    if (this.inMenu || this.phase === 'victory' || this.phase === 'gameover' || this.phase === 'placing') return;
    soundEngine.playUiClick();
    this.phase = this.phase === 'paused' ? 'active' : 'paused';
    if (this.phase === 'paused') {
      this.isFiringHeld = false;
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock();
      }
    }
    this.pushHudSnapshot();
  }

  public setFiring(active: boolean): void {
    soundEngine.unlock();
    this.isFiringHeld = active;
    if (active && this.phase === 'active' && !this.inMenu) {
      this.tryFire();
    }
  }

  public triggerReload(): void {
    if (this.inMenu || this.phase !== 'active' || this.reloading) return;
    const stats = this.getActiveWeaponStats();
    const ammo = this.ammoMap[this.currentWeaponId];
    if (ammo.mag >= stats.magSize || ammo.reserve <= 0) return;
    this.reloading = true;
    this.reloadDuration = stats.reloadTime;
    this.reloadTimer = stats.reloadTime;
    soundEngine.playReload();
    this.pushHudSnapshot();
  }

  public equipWeapon(weaponId: WeaponId, playSound = true): void {
    if (!this.progress.unlockedWeapons.includes(weaponId) && !this.inMenu) return;
    if (this.currentWeaponRig) {
      this.camera.remove(this.currentWeaponRig.root);
    }
    if (!this.weaponRigs[weaponId]) {
      this.weaponRigs[weaponId] = buildWeaponRig(weaponId, this.textures);
    }
    this.currentWeaponId = weaponId;
    this.currentWeaponRig = this.weaponRigs[weaponId]!;
    this.camera.add(this.currentWeaponRig.root);
    this.currentWeaponRig.root.visible = !this.inMenu;
    this.reloading = false;
    this.reloadTimer = 0;
    if (playSound) soundEngine.playUiClick();
    if (!this.inMenu) this.pushHudSnapshot();
  }

  public requestPointerLock(): void {
    if (this.inMenu || this.phase !== 'active') return;
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // Ignore if pointer lock is restricted inside iframe.
    }
  }

  private getActiveWeaponStats() {
    const operative = OPERATIVES.find((o) => o.id === this.progress.selectedOperative) ?? OPERATIVES[0];
    const up = this.progress.weaponUpgrades[this.currentWeaponId];
    return computeWeaponStats(this.currentWeaponId, up, operative.damageBonusPct, operative.reloadBonusPct);
  }

  private spawnCurrentWave(): void {
    this.pendingWaveSpawns = [];
    if (this.mode === 'boss') {
      this.pendingWaveSpawns.push('boss_titan');
      for (let i = 0; i < 4; i++) this.pendingWaveSpawns.push('flying_drone');
    } else if (this.mode === 'training') {
      this.pendingWaveSpawns.push('alien_robot', 'flying_drone', 'combat_robot');
    } else if (this.mode === 'endless') {
      const baseCount = 3 + Math.min(10, Math.floor(this.wave * 1.4));
      for (let i = 0; i < baseCount; i++) {
        const r = Math.random();
        if (r < 0.45) this.pendingWaveSpawns.push('alien_robot');
        else if (r < 0.8) this.pendingWaveSpawns.push('flying_drone');
        else this.pendingWaveSpawns.push('combat_robot');
      }
      if (this.wave % 4 === 0) this.pendingWaveSpawns.push('boss_titan');
      this.difficultyScale = 1 + (this.wave - 1) * 0.12;
    } else {
      const waveData = this.waveQueue[this.wave - 1];
      if (waveData) {
        for (let i = 0; i < waveData.count; i++) this.pendingWaveSpawns.push(waveData.enemy);
        // Add supporting drone on boss waves
        if (waveData.enemy === 'boss_titan' && this.mode === 'survival') {
          this.pendingWaveSpawns.push('flying_drone', 'flying_drone');
        }
      }
    }
    this.spawnTimer = 0.25;
  }

  private spawnEnemy(type: EnemyType): void {
    const def = ENEMIES[type];
    const id = this.nextEnemyId++;
    const rig = buildEnemyRig(type, this.textures, id);

    // Spawn in front arc relative to player heading so enemies appear naturally in AR view
    const arc = (Math.random() - 0.5) * Math.PI * 1.15;
    const angle = this.yaw + arc;
    const dist = type === 'boss_titan' ? 19 : 13 + Math.random() * 8;
    const x = this.playerPos.x - Math.sin(angle) * dist;
    const z = this.playerPos.z - Math.cos(angle) * dist;
    const y = def.flyingHeight;

    rig.group.position.set(x, y, z);
    rig.group.lookAt(this.playerPos.x, y, this.playerPos.z);
    this.scene.add(rig.group);

    const maxHealth = Math.round(def.baseHealth * this.difficultyScale);
    const active: ActiveEnemy = {
      id,
      type,
      rig,
      health: maxHealth,
      maxHealth,
      speed: def.speed * (0.94 + Math.random() * 0.14),
      damage: Math.round(def.damage * (0.85 + this.difficultyScale * 0.22)),
      attackCooldown: Math.max(0.85, def.attackCooldown / (0.85 + this.difficultyScale * 0.15)),
      attackTimer: 1.0 + Math.random() * 1.1,
      scoreValue: def.scoreValue,
      coinDrop: def.coinDrop,
      xpDrop: def.xpDrop,
      strafePhase: Math.random() * Math.PI * 2,
      strafeDir: Math.random() < 0.5 ? -1 : 1,
      preferredDist: type === 'boss_titan' ? 12 : type === 'flying_drone' ? 8.5 : 7.5 + Math.random() * 3,
      flyingHeight: def.flyingHeight,
      hitFlashTimer: 0,
    };

    this.enemies.push(active);
    this.hitboxes.push(...rig.hitboxes);
    this.spawnBurst(rig.group.position, def.accentColor, 8);
  }

  private tryFire(): void {
    if (this.inMenu || this.phase !== 'active' || this.reloading || this.fireCooldown > 0) return;
    const weapon = WEAPON_MAP[this.currentWeaponId];
    const stats = this.getActiveWeaponStats();
    const ammo = this.ammoMap[this.currentWeaponId];

    if (ammo.mag <= 0) {
      if (ammo.reserve > 0 && this.progress.settings.autoReload) this.triggerReload();
      return;
    }

    ammo.mag = Math.max(0, ammo.mag - 1);
    this.fireCooldown = 1 / stats.fireRate;
    this.recoilOffset = Math.min(0.16, this.recoilOffset + weapon.recoilKick);
    this.recoilPitch = Math.min(0.08, this.recoilPitch + weapon.recoilKick * 0.45);
    this.shakeAmp = Math.max(this.shakeAmp, weapon.recoilKick * 0.4);
    this.muzzleFlashTimer = 0.055;

    if (this.currentWeaponRig) {
      this.currentWeaponRig.muzzleLight.intensity = 5.5;
      this.currentWeaponRig.muzzleSprite.material.opacity = 1;
      const s = 0.36 + Math.random() * 0.18;
      this.currentWeaponRig.muzzleSprite.scale.set(s, s, s);
      this.currentWeaponRig.muzzlePoint.getWorldPosition(_v1);
    } else {
      _v1.copy(this.camera.position);
    }

    soundEngine.playWeaponFire(this.currentWeaponId);

    for (let p = 0; p < weapon.pellets; p++) {
      this.shotsFired++;
      const spreadX = (Math.random() - 0.5) * weapon.spread * 2;
      const spreadY = (Math.random() - 0.5) * weapon.spread * 2;
      _ndcCenter.set(spreadX, spreadY);
      this.raycaster.setFromCamera(_ndcCenter, this.camera);
      this.raycaster.far = weapon.range;

      const hits = this.raycaster.intersectObjects(this.hitboxes, false);
      if (hits.length > 0) {
        const hit = hits[0];
        this.shotsHit++;
        const enemyId = hit.object.userData.enemyId as number;
        const isCrit = Boolean(hit.object.userData.isCrit);
        const enemy = this.enemies.find((e) => e.id === enemyId);
        this.spawnBeam(_v1, hit.point, weapon.beamColor);
        this.spawnBurst(hit.point, isCrit ? '#fbbf24' : weapon.beamColor, isCrit ? 9 : 5);
        if (enemy) {
          const dmg = Math.round(stats.damage * (isCrit ? weapon.critMultiplier : 1));
          this.applyDamageToEnemy(enemy, dmg, isCrit, hit.point);
        }
      } else {
        _v2.copy(this.raycaster.ray.origin).addScaledVector(this.raycaster.ray.direction, 65);
        this.spawnBeam(_v1, _v2, weapon.beamColor);
      }
    }

    if (ammo.mag === 0 && ammo.reserve > 0 && this.progress.settings.autoReload) {
      this.triggerReload();
    }
    this.pushHudSnapshot();
  }

  private applyDamageToEnemy(enemy: ActiveEnemy, amount: number, crit: boolean, worldPoint: THREE.Vector3): void {
    enemy.health = Math.max(0, enemy.health - amount);
    enemy.hitFlashTimer = 0.08;
    enemy.rig.coreMaterial.emissiveIntensity = 5.5;

    this.hitMarkerTick++;
    this.hitMarkerCrit = crit;
    if (crit) this.headshots++;
    soundEngine.playHit(crit);

    if (this.progress.settings.showDamageNumbers) {
      _v3.copy(worldPoint).project(this.camera);
      if (_v3.z < 1) {
        this.floatingDamages.push({
          data: {
            id: this.nextFloatId++,
            x: ((_v3.x + 1) / 2) * 100,
            y: (-(_v3.y - 1) / 2) * 100,
            amount,
            crit,
          },
          life: 0.62,
        });
      }
    }

    const ratio = enemy.maxHealth > 0 ? enemy.health / enemy.maxHealth : 0;
    enemy.rig.healthBarFill.scale.x = Math.max(0.001, ratio);

    if (enemy.health <= 0) {
      this.destroyEnemy(enemy);
    }
  }

  private destroyEnemy(enemy: ActiveEnemy): void {
    const pos = enemy.rig.group.position;
    const isBoss = enemy.type === 'boss_titan';
    this.spawnBurst(pos, ENEMIES[enemy.type].accentColor, isBoss ? 28 : 14);
    soundEngine.playExplosion(isBoss);
    this.shakeAmp = Math.max(this.shakeAmp, isBoss ? 0.24 : 0.07);

    // Clean remove
    this.scene.remove(enemy.rig.group);
    this.hitboxes = this.hitboxes.filter((h) => h.userData.enemyId !== enemy.id);
    this.enemies = this.enemies.filter((e) => e.id !== enemy.id);

    this.enemiesKilled++;
    if (isBoss) this.bossKills++;
    this.combo++;
    this.comboTimer = 4.2;
    const mult = 1 + Math.min(2, (this.combo - 1) * 0.1);
    this.score += Math.round(enemy.scoreValue * mult);
    this.earnedCoins += enemy.coinDrop;
    this.earnedXp += enemy.xpDrop;

    // Slight shield recharge on kill
    this.shield = Math.min(this.maxShield, this.shield + (isBoss ? 30 : 6));
  }

  private spawnBeam(start: THREE.Vector3, end: THREE.Vector3, colorHex: string): void {
    const dist = start.distanceTo(end);
    if (dist < 0.05) return;
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.beamGeo, mat);
    mesh.scale.set(1, 1, dist);
    mesh.position.copy(start).lerp(end, 0.5);
    mesh.lookAt(end);
    this.scene.add(mesh);
    this.beams.push({ mesh, life: 0.095, maxLife: 0.095 });
  }

  private spawnBurst(origin: THREE.Vector3, colorHex: string, count: number): void {
    const cap = this.isSoftwareGl ? Math.min(count, 8) : count;
    for (let i = 0; i < cap; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.copy(origin);
      const scale = 0.55 + Math.random() * 1.1;
      mesh.scale.set(scale, scale, scale);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 9,
          2 + Math.random() * 6,
          (Math.random() - 0.5) * 9,
        ),
        life: 0.4 + Math.random() * 0.35,
        maxLife: 0.75,
        gravity: 13.5,
      });
    }
  }

  private fireEnemyProjectile(enemy: ActiveEnemy): void {
    enemy.rig.muzzleOrigin.getWorldPosition(_v1);
    const target = _v2.copy(this.playerPos);
    target.y -= 0.12;
    const dir = target.sub(_v1).normalize();
    const mat = new THREE.MeshBasicMaterial({
      color: enemy.type === 'boss_titan' ? '#ef4444' : ENEMIES[enemy.type].accentColor,
    });
    const mesh = new THREE.Mesh(this.projGeo, mat);
    mesh.position.copy(_v1);
    const speed = enemy.type === 'boss_titan' ? 14 : 11;
    if (enemy.type === 'boss_titan') mesh.scale.set(1.9, 1.9, 1.9);
    this.scene.add(mesh);
    this.enemyProjectiles.push({
      mesh,
      velocity: dir.multiplyScalar(speed),
      damage: enemy.damage,
      life: 4.5,
    });
    soundEngine.playEnemyShot();
  }

  private applyPlayerDamage(amount: number): void {
    if (this.mode === 'training') return; // Training mode protects player health
    this.shieldRegenDelay = 3.8;
    let remaining = amount;
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, remaining);
      this.shield -= absorbed;
      remaining -= absorbed;
    }
    this.health = Math.max(0, this.health - remaining);
    this.damageFlashTick++;
    this.shakeAmp = Math.max(this.shakeAmp, 0.18);
    soundEngine.playPlayerDamage();

    if (this.health <= 0) {
      this.finishMatch(false);
    }
  }

  private finishMatch(victory: boolean): void {
    this.phase = victory ? 'victory' : 'gameover';
    this.isFiringHeld = false;
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }
    soundEngine.playOutcome(victory);

    if (victory && this.mode === 'mission' && this.missionId !== null) {
      const mission = MISSIONS.find((m) => m.id === this.missionId);
      if (mission) {
        this.earnedCoins += mission.rewardCoins;
        this.earnedXp += mission.rewardXp;
        if (mission.unlockWeaponId && !this.progress.unlockedWeapons.includes(mission.unlockWeaponId)) {
          this.unlockedWeaponReward = mission.unlockWeaponId;
        }
      }
      const hpRatio = this.health / this.maxHealth;
      this.starsEarned = hpRatio >= 0.72 ? 3 : hpRatio >= 0.38 ? 2 : 1;
    } else if (victory && this.mode === 'survival') {
      this.earnedCoins += 260;
      this.earnedXp += 210;
      this.starsEarned = 3;
    } else if (victory && this.mode === 'boss') {
      this.earnedCoins += 320;
      this.earnedXp += 260;
      this.starsEarned = 3;
    }

    const snap = this.buildHudSnapshot();
    this.callbacks.onHudUpdate(snap);
    this.callbacks.onMatchEnd(snap);
  }

  private clearCombatEntities(): void {
    for (const e of this.enemies) this.scene.remove(e.rig.group);
    this.enemies = [];
    this.hitboxes = [];
    for (const b of this.beams) {
      this.scene.remove(b.mesh);
      (b.mesh.material as THREE.Material).dispose();
    }
    this.beams = [];
    for (const p of this.enemyProjectiles) {
      this.scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.enemyProjectiles = [];
    for (const pt of this.particles) {
      this.scene.remove(pt.mesh);
      (pt.mesh.material as THREE.Material).dispose();
    }
    this.particles = [];
    this.floatingDamages = [];
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const rawDt = this.clock.getDelta();
      const dt = Math.min(rawDt, 0.05);
      this.elapsedTotal += dt;

      this.fpsSamples++;
      this.fpsTimer += rawDt;
      if (this.fpsTimer >= 0.5) {
        this.currentFps = Math.round(this.fpsSamples / this.fpsTimer);
        this.fpsSamples = 0;
        this.fpsTimer = 0;
      }

      if (this.inMenu) {
        this.updateShowcase(dt);
      } else if (this.phase === 'placing') {
        this.updatePlacement(dt);
      } else if (this.phase === 'active') {
        this.updateCombat(dt);
      }

      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  private updateShowcase(dt: number): void {
    const orbitAng = this.elapsedTotal * 0.12;
    this.camera.position.set(Math.sin(orbitAng) * 14, 3.6 + Math.sin(this.elapsedTotal * 0.4) * 0.35, Math.cos(orbitAng) * 14 - 2);
    this.camera.lookAt(0, 1.4, -3);

    this.showcaseDrones.forEach((entry, idx) => {
      entry.angle += dt * (idx === 1 ? 0.55 : 0.2);
      entry.rig.group.position.set(
        Math.cos(entry.angle) * entry.radius,
        entry.height + (idx === 1 ? Math.sin(this.elapsedTotal * 2.5) * 0.28 : 0),
        Math.sin(entry.angle) * entry.radius - 3,
      );
      entry.rig.group.lookAt(0, entry.height, -3);
      if (entry.rig.rotors) {
        const flicker = 0.82 + Math.sin(this.elapsedTotal * 26 + idx) * 0.24;
        entry.rig.rotors.forEach((r) => { r.scale.set(1, flicker, 1); });
      } else if (entry.rig.leftLeg && entry.rig.rightLeg) {
        const s = Math.sin(this.elapsedTotal * 3 + idx) * 0.28;
        entry.rig.leftLeg.rotation.x = s;
        entry.rig.rightLeg.rotation.x = -s;
      }
    });
  }

  private updatePlacement(dt: number): void {
    const s = 1 + Math.sin(this.elapsedTotal * 4) * 0.06;
    this.arReticle.scale.set(s, s, s);
    this.arReticle.rotation.y += dt * 0.7;
    this.camera.position.copy(this.playerPos);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    // Keep reticle anchored ahead on the ground plane
    _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.arReticle.position.set(
      this.playerPos.x + _forward.x * 7,
      0.04,
      this.playerPos.z + _forward.z * 7,
    );
  }

  private updateCombat(dt: number): void {
    this.elapsedMatch += dt;

    // 1. Player movement (WASD / arrows inside safe combat ring)
    const moveSpeed = 5.6;
    _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.crossVectors(_forward, _up).normalize();
    _v1.set(0, 0, 0);
    if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) _v1.add(_forward);
    if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) _v1.sub(_forward);
    if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) _v1.add(_right);
    if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) _v1.sub(_right);
    if (_v1.lengthSq() > 0) {
      _v1.normalize().multiplyScalar(moveSpeed * dt);
      this.playerPos.add(_v1);
      const r = Math.hypot(this.playerPos.x, this.playerPos.z);
      if (r > 10.5) {
        this.playerPos.x = (this.playerPos.x / r) * 10.5;
        this.playerPos.z = (this.playerPos.z / r) * 10.5;
      }
    }

    // 2. Camera orientation & damped shake/recoil
    this.recoilPitch = THREE.MathUtils.damp(this.recoilPitch, 0, 14, dt);
    this.recoilOffset = THREE.MathUtils.damp(this.recoilOffset, 0, 16, dt);
    this.shakeAmp = THREE.MathUtils.damp(this.shakeAmp, 0, 12, dt);

    const sx = (Math.random() - 0.5) * this.shakeAmp;
    const sy = (Math.random() - 0.5) * this.shakeAmp;
    this.camera.position.set(this.playerPos.x + sx * 0.4, this.playerPos.y + sy * 0.4, this.playerPos.z);
    this.camera.rotation.set(
      THREE.MathUtils.clamp(this.pitch + this.recoilPitch + sy * 0.25, -Math.PI / 2.4, Math.PI / 2.5),
      this.yaw + sx * 0.25,
      0,
      'YXZ',
    );

    // 3. Weapon animation, reload, and auto-fire
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.isFiringHeld && WEAPON_MAP[this.currentWeaponId].automatic) {
      this.tryFire();
    }

    if (this.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.reloading = false;
        const stats = this.getActiveWeaponStats();
        const ammo = this.ammoMap[this.currentWeaponId];
        const needed = stats.magSize - ammo.mag;
        const loaded = Math.min(needed, ammo.reserve);
        ammo.mag += loaded;
        ammo.reserve -= loaded;
      }
    }

    if (this.currentWeaponRig) {
      const rig = this.currentWeaponRig;
      const moving = _v1.lengthSq() > 0;
      const bobX = moving ? Math.sin(this.elapsedTotal * 9.5) * 0.014 : Math.sin(this.elapsedTotal * 1.8) * 0.004;
      const bobY = moving ? Math.abs(Math.cos(this.elapsedTotal * 9.5)) * 0.015 : Math.cos(this.elapsedTotal * 2.2) * 0.004;
      const reloadProgress = this.reloading ? 1 - this.reloadTimer / Math.max(0.01, this.reloadDuration) : 0;
      const reloadDip = this.reloading ? Math.sin(reloadProgress * Math.PI) * -0.14 : 0;
      const reloadTilt = this.reloading ? Math.sin(reloadProgress * Math.PI) * -0.52 : 0;

      rig.root.position.set(
        rig.basePos.x + bobX,
        rig.basePos.y + bobY + reloadDip,
        rig.basePos.z + this.recoilOffset,
      );
      rig.root.rotation.x = THREE.MathUtils.damp(rig.root.rotation.x, reloadTilt + this.recoilPitch * 1.35, 16, dt);
      rig.magMesh.position.y = this.reloading ? -0.26 * Math.sin(reloadProgress * Math.PI) - 0.08 : rig.magMesh.userData.restY ?? rig.magMesh.position.y;
      if (rig.magMesh.userData.restY === undefined) {
        rig.magMesh.userData.restY = rig.magMesh.position.y;
      }

      if (this.muzzleFlashTimer > 0) {
        this.muzzleFlashTimer -= dt;
        if (this.muzzleFlashTimer <= 0) {
          rig.muzzleSprite.material.opacity = 0;
          rig.muzzleLight.intensity = 0;
        }
      }
    }

    // 4. Shield regen & combo decay
    if (this.shieldRegenDelay > 0) {
      this.shieldRegenDelay -= dt;
    } else if (this.shield < this.maxShield) {
      this.shield = Math.min(this.maxShield, this.shield + 9 * dt);
    }
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    // 5. Wave spawning
    if (this.pendingWaveSpawns.length > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && this.enemies.length < 7) {
        const nextType = this.pendingWaveSpawns.shift()!;
        this.spawnEnemy(nextType);
        this.spawnTimer = 1.05;
      }
    } else if (this.enemies.length === 0) {
      if (this.mode === 'training') {
        this.wave++;
        this.spawnCurrentWave();
      } else if (this.mode === 'endless') {
        this.wave++;
        this.earnedCoins += 45;
        this.spawnCurrentWave();
      } else if (this.wave < this.totalWaves) {
        this.wave++;
        this.health = Math.min(this.maxHealth, this.health + 18);
        this.spawnCurrentWave();
      } else {
        this.finishMatch(true);
        return;
      }
    }

    // 6. Enemy AI, animation, and attacks
    for (const enemy of this.enemies) {
      const pos = enemy.rig.group.position;
      const dx = this.playerPos.x - pos.x;
      const dz = this.playerPos.z - pos.z;
      const dist = Math.hypot(dx, dz) || 1;
      const dirX = dx / dist;
      const dirZ = dz / dist;

      enemy.strafePhase += dt * (enemy.type === 'flying_drone' ? 1.8 : 0.9);
      const strafeX = -dirZ * Math.sin(enemy.strafePhase) * enemy.strafeDir;
      const strafeZ = dirX * Math.sin(enemy.strafePhase) * enemy.strafeDir;

      if (dist > enemy.preferredDist + 0.8) {
        pos.x += (dirX * 0.85 + strafeX * 0.35) * enemy.speed * dt;
        pos.z += (dirZ * 0.85 + strafeZ * 0.35) * enemy.speed * dt;
      } else if (dist < enemy.preferredDist - 2.2) {
        pos.x -= dirX * enemy.speed * 0.5 * dt;
        pos.z -= dirZ * enemy.speed * 0.5 * dt;
      } else {
        pos.x += strafeX * enemy.speed * 0.55 * dt;
        pos.z += strafeZ * enemy.speed * 0.55 * dt;
      }

      if (enemy.type === 'flying_drone') {
        pos.y = enemy.flyingHeight + Math.sin(this.elapsedTotal * 2.8 + enemy.id) * 0.42;
        if (enemy.rig.rotors) {
          const flicker = 0.78 + Math.sin(this.elapsedTotal * 30 + enemy.id) * 0.26;
          enemy.rig.rotors.forEach((r) => { r.scale.set(1, flicker, 1); });
        }
      } else if (enemy.rig.leftLeg && enemy.rig.rightLeg) {
        const swing = Math.sin(this.elapsedTotal * 4.5 + enemy.id) * 0.35;
        enemy.rig.leftLeg.rotation.x = swing;
        enemy.rig.rightLeg.rotation.x = -swing;
      }

      if (enemy.rig.shieldRing) {
        enemy.rig.shieldRing.rotation.z += dt * 1.4;
      }

      enemy.rig.group.lookAt(this.playerPos.x, pos.y, this.playerPos.z);
      enemy.rig.healthBarGroup.lookAt(this.camera.position);

      if (enemy.hitFlashTimer > 0) {
        enemy.hitFlashTimer -= dt;
        if (enemy.hitFlashTimer <= 0) {
          enemy.rig.coreMaterial.emissiveIntensity = 2.4;
        }
      }

      enemy.attackTimer -= dt;
      if (enemy.attackTimer <= 0) {
        this.fireEnemyProjectile(enemy);
        enemy.attackTimer = enemy.attackCooldown + Math.random() * 0.45;
      }
    }

    // 7. Update enemy projectiles
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const p = this.enemyProjectiles[i];
      p.life -= dt;
      p.mesh.position.addScaledVector(p.velocity, dt);
      if (p.mesh.position.distanceTo(this.playerPos) < 0.72) {
        this.applyPlayerDamage(p.damage);
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.enemyProjectiles.splice(i, 1);
      } else if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.enemyProjectiles.splice(i, 1);
      }
    }

    // 8. Update laser beams
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.scene.remove(b.mesh);
        (b.mesh.material as THREE.Material).dispose();
        this.beams.splice(i, 1);
      } else {
        (b.mesh.material as THREE.MeshBasicMaterial).opacity = b.life / b.maxLife;
      }
    }

    // 9. Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        (pt.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
      } else {
        pt.velocity.y -= pt.gravity * dt;
        pt.mesh.position.addScaledVector(pt.velocity, dt);
        if (pt.mesh.position.y < 0.06) {
          pt.mesh.position.y = 0.06;
          pt.velocity.y *= -0.35;
        }
        pt.mesh.rotation.x += dt * 7;
        pt.mesh.rotation.y += dt * 5;
        (pt.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, pt.life / pt.maxLife);
      }
    }

    // 10. Floating damage expiration
    for (let i = this.floatingDamages.length - 1; i >= 0; i--) {
      this.floatingDamages[i].life -= dt;
      if (this.floatingDamages[i].life <= 0) this.floatingDamages.splice(i, 1);
    }

    // Throttled React HUD update (~15 Hz)
    this.lastHudPush += dt;
    if (this.lastHudPush >= 0.065) {
      this.lastHudPush = 0;
      this.pushHudSnapshot();
    }
  }

  private buildHudSnapshot(): HudSnapshot {
    const stats = this.getActiveWeaponStats();
    const ammo = this.ammoMap[this.currentWeaponId];
    const boss = this.enemies.find((e) => e.type === 'boss_titan');

    const indicators: EnemyIndicator[] = this.enemies.slice(0, 6).map((enemy) => {
      const dx = enemy.rig.group.position.x - this.playerPos.x;
      const dz = enemy.rig.group.position.z - this.playerPos.z;
      const worldAng = Math.atan2(-dx, -dz);
      let rel = worldAng - this.yaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      return {
        id: enemy.id,
        angleDeg: (rel * 180) / Math.PI,
        distance: Math.round(Math.hypot(dx, dz)),
        isBoss: enemy.type === 'boss_titan',
      };
    });

    const accuracy = this.shotsFired > 0 ? Math.min(100, Math.round((this.shotsHit / this.shotsFired) * 100)) : 0;

    return {
      phase: this.phase,
      mode: this.mode,
      missionId: this.missionId,
      missionTitle: this.missionTitle,
      objectiveText: this.objectiveText,
      health: Math.round(this.health),
      maxHealth: this.maxHealth,
      shield: Math.round(this.shield),
      maxShield: this.maxShield,
      score: this.score,
      combo: this.combo,
      wave: this.wave,
      totalWaves: this.totalWaves,
      enemiesRemaining: this.enemies.length + this.pendingWaveSpawns.length,
      enemiesKilled: this.enemiesKilled,
      bossName: boss ? ENEMIES.boss_titan.name : null,
      bossHealth: boss ? Math.round(boss.health) : 0,
      bossMaxHealth: boss ? boss.maxHealth : 0,
      weaponId: this.currentWeaponId,
      ammo: ammo.mag,
      magSize: stats.magSize,
      reserveAmmo: ammo.reserve,
      reloading: this.reloading,
      reloadProgress: this.reloading ? Math.min(1, 1 - this.reloadTimer / Math.max(0.01, this.reloadDuration)) : 0,
      hitMarkerTick: this.hitMarkerTick,
      hitMarkerCrit: this.hitMarkerCrit,
      damageFlashTick: this.damageFlashTick,
      indicators,
      floatingDamages: this.floatingDamages.map((f) => f.data),
      arStatus: this.arStatus,
      arError: this.arError,
      anchorPlaced: this.anchorPlaced,
      accuracy,
      elapsedSeconds: Math.floor(this.elapsedMatch),
      earnedCoins: this.earnedCoins,
      earnedXp: this.earnedXp,
      starsEarned: this.starsEarned,
      unlockedWeaponReward: this.unlockedWeaponReward,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      headshots: this.headshots,
      bossKills: this.bossKills,
      fps: this.currentFps,
    };
  }

  private pushHudSnapshot(): void {
    this.callbacks.onHudUpdate(this.buildHudSnapshot());
  }

  // Input handlers
  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    this.keysPressed.add(e.code);
    if (this.inMenu) return;
    if (e.code === 'KeyR') this.triggerReload();
    if (e.code === 'Escape' || e.code === 'KeyP') this.togglePause();
    if (e.code === 'Space' && this.phase === 'active') {
      e.preventDefault();
      this.setFiring(true);
    }
    const digitMap: Record<string, WeaponId> = {
      Digit1: 'laser_gun',
      Digit2: 'plasma_rifle',
      Digit3: 'energy_blaster',
      Digit4: 'sniper_rail',
      Digit5: 'heavy_pulse',
    };
    if (digitMap[e.code]) this.equipWeapon(digitMap[e.code]);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keysPressed.delete(e.code);
    if (e.code === 'Space') this.setFiring(false);
  }

  private handlePointerDown(e: PointerEvent): void {
    if (this.inMenu || this.phase !== 'active') return;
    soundEngine.unlock();
    this.draggingLook = true;
    this.pointerIdLook = e.pointerId;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    // Left mouse click fires immediately on desktop
    if (e.pointerType === 'mouse' && e.button === 0) {
      this.setFiring(true);
    }
  }

  private handlePointerMove(e: PointerEvent): void {
    if (!this.draggingLook || this.pointerIdLook !== e.pointerId || this.inMenu || this.phase !== 'active') return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    const sens = 0.0038 * this.progress.settings.sensitivity;
    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens, -Math.PI / 2.6, Math.PI / 2.6);
  }

  private handlePointerUp(e: PointerEvent): void {
    if (this.pointerIdLook === e.pointerId) {
      this.draggingLook = false;
      this.pointerIdLook = null;
      if (e.pointerType === 'mouse') this.setFiring(false);
    }
  }

  private handlePointerLockMove(e: MouseEvent): void {
    if (document.pointerLockElement !== this.renderer.domElement || this.inMenu || this.phase !== 'active') return;
    const sens = 0.0024 * this.progress.settings.sensitivity;
    this.yaw -= e.movementX * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * sens, -Math.PI / 2.6, Math.PI / 2.6);
  }

  private handleDeviceOrientation(e: DeviceOrientationEvent): void {
    if (!this.progress.settings.gyroAim || this.inMenu || (this.phase !== 'active' && this.phase !== 'placing')) return;
    if (e.alpha === null || e.beta === null) return;
    if (this.gyroBaseAlpha === null) this.gyroBaseAlpha = e.alpha;
    const relAlpha = THREE.MathUtils.degToRad(e.alpha - this.gyroBaseAlpha);
    const relPitch = THREE.MathUtils.degToRad((e.beta - 75) * 0.65);
    this.yaw = relAlpha;
    this.pitch = THREE.MathUtils.clamp(relPitch, -Math.PI / 3, Math.PI / 3);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('mousemove', this.onMouseMoveLockBound);
    window.addEventListener('deviceorientation', this.onDeviceOrientationBound);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.onPointerDownBound);
    canvas.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    soundEngine.stopMusic();
    this.stopArCamera();

    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('mousemove', this.onMouseMoveLockBound);
    window.removeEventListener('deviceorientation', this.onDeviceOrientationBound);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onPointerDownBound);
    canvas.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);

    this.clearCombatEntities();
    this.beamGeo.dispose();
    this.projGeo.dispose();
    this.particleGeo.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
