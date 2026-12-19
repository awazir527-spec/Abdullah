import * as THREE from 'three';
import { ENEMIES, WEAPON_MAP } from './data';
import { ProceduralTextureSet } from './textures';
import { EnemyType, WeaponId } from './types';

export interface WeaponRig {
  root: THREE.Group;
  barrelGroup: THREE.Group;
  magMesh: THREE.Object3D;
  muzzlePoint: THREE.Object3D;
  muzzleSprite: THREE.Sprite;
  muzzleLight: THREE.PointLight;
  basePos: THREE.Vector3;
}

export interface EnemyRig {
  group: THREE.Group;
  bodyParts: THREE.Mesh[];
  hitboxes: THREE.Mesh[];
  healthBarFill: THREE.Mesh;
  healthBarGroup: THREE.Group;
  headGroup?: THREE.Object3D;
  leftLeg?: THREE.Object3D;
  rightLeg?: THREE.Object3D;
  rotors?: THREE.Object3D[];
  muzzleOrigin: THREE.Object3D;
  shieldRing?: THREE.Mesh;
  coreMaterial: THREE.MeshStandardMaterial;
}

function beveledBox(
  w: number,
  h: number,
  depth: number,
  bevel = 0.025,
  slopeTop = 0,
): THREE.ExtrudeGeometry {
  const hw = w / 2 - bevel;
  const hh = h / 2 - bevel;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw - slopeTop, hh);
  shape.lineTo(-hw + slopeTop, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, depth - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    steps: 1,
  });
  geo.center();
  return geo;
}

function beveledProfile(points: [number, number][], depth: number, bevel = 0.015): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  points.forEach(([x, y], idx) => {
    if (idx === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function addCable(
  parent: THREE.Object3D,
  points: [number, number, number][],
  radius: number,
  material: THREE.Material,
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const geo = new THREE.TubeGeometry(curve, 14, radius, 8, false);
  const mesh = new THREE.Mesh(geo, material);
  parent.add(mesh);
  return mesh;
}

function addPicatinnyRail(
  parent: THREE.Object3D,
  y: number,
  zStart: number,
  length: number,
  width: number,
  mat: THREE.Material,
): void {
  const base = new THREE.Mesh(new THREE.BoxGeometry(width, 0.01, length), mat);
  base.position.set(0, y, zStart - length / 2);
  parent.add(base);
  const slots = Math.max(4, Math.floor(length / 0.032));
  const toothGeo = new THREE.BoxGeometry(width * 0.96, 0.008, 0.014);
  for (let i = 0; i < slots; i++) {
    const tooth = new THREE.Mesh(toothGeo, mat);
    tooth.position.set(0, y + 0.008, zStart - 0.016 - i * (length / slots));
    parent.add(tooth);
  }
}

function makeArmorMat(
  color: string | number,
  textures: ProceduralTextureSet,
  roughness = 0.42,
  metalness = 0.78,
): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness,
    clearcoat: 0.45,
    clearcoatRoughness: 0.28,
    map: textures.armorAlbedo,
    normalMap: textures.armorNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: textures.armorRoughness,
  });
}

function makeCarbonMat(textures: ProceduralTextureSet): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: textures.carbonAlbedo,
    bumpMap: textures.carbonBump,
    bumpScale: 0.012,
    roughness: 0.52,
    metalness: 0.22,
  });
}

function makeBrushedMetalMat(textures: ProceduralTextureSet, color = '#b8c4d4'): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    map: textures.brushedMetal,
    metalness: 0.95,
    roughness: 0.2,
    anisotropy: 0.8,
  });
}

function makeOpticGlass(tint = '#38bdf8'): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: tint,
    metalness: 0.1,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.52,
    ior: 1.55,
  });
}

function makeMuzzleBrake(outerR: number, length: number, mat: THREE.Material): THREE.Mesh {
  const pts = [
    new THREE.Vector2(outerR * 0.62, 0),
    new THREE.Vector2(outerR, length * 0.14),
    new THREE.Vector2(outerR, length * 0.36),
    new THREE.Vector2(outerR * 0.78, length * 0.42),
    new THREE.Vector2(outerR * 0.78, length * 0.58),
    new THREE.Vector2(outerR * 1.06, length * 0.64),
    new THREE.Vector2(outerR * 1.06, length * 0.88),
    new THREE.Vector2(outerR * 0.82, length),
    new THREE.Vector2(outerR * 0.48, length),
  ];
  const geo = new THREE.LatheGeometry(pts, 16);
  geo.rotateX(-Math.PI / 2);
  return new THREE.Mesh(geo, mat);
}

function makeGlowMat(color: string | number, intensity = 2.4): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.18,
    metalness: 0.1,
    emissive: new THREE.Color(color),
    emissiveIntensity: intensity,
  });
}

export function buildWeaponRig(weaponId: WeaponId, textures: ProceduralTextureSet): WeaponRig {
  const def = WEAPON_MAP[weaponId];
  const root = new THREE.Group();
  const barrelGroup = new THREE.Group();
  root.add(barrelGroup);

  const carbonMat = makeCarbonMat(textures);
  const gunmetal = makeArmorMat('#2b3646', textures, 0.38, 0.82);
  const polymerMat = new THREE.MeshStandardMaterial({ color: '#141a23', roughness: 0.86, metalness: 0.08 });
  const brushed = makeBrushedMetalMat(textures, '#cbd5e1');
  const darkSteel = makeBrushedMetalMat(textures, '#475569');
  const accentGlow = makeGlowMat(def.beamColor, 2.3);
  const opticGlass = makeOpticGlass(def.beamColor);

  let magMesh: THREE.Object3D;
  let muzzleZ = -0.8;
  let muzzleY = 0.04;
  const basePos = new THREE.Vector3(0.32, -0.26, -0.52);

  if (weaponId === 'laser_gun') {
    // Contoured ergonomic grip via ExtrudeGeometry
    const gripGeo = beveledProfile(
      [
        [-0.032, 0.0],
        [0.034, 0.0],
        [0.068, -0.175],
        [-0.008, -0.185],
        [-0.025, -0.09],
      ],
      0.044,
      0.011,
    );
    gripGeo.rotateY(Math.PI / 2);
    const grip = new THREE.Mesh(gripGeo, carbonMat);
    grip.position.set(0, -0.095, 0.055);
    root.add(grip);

    // Trigger guard loop
    addCable(
      root,
      [[0, -0.045, -0.02], [0, -0.095, -0.04], [0, -0.105, -0.095], [0, -0.045, -0.11]],
      0.006,
      polymerMat,
    );

    const frame = new THREE.Mesh(beveledBox(0.072, 0.072, 0.34, 0.01), gunmetal);
    frame.position.set(0, -0.012, -0.05);
    root.add(frame);

    const slide = new THREE.Mesh(beveledBox(0.068, 0.062, 0.39, 0.011, 0.008), brushed);
    slide.position.set(0, 0.05, -0.075);
    barrelGroup.add(slide);

    // Machined cooling cuts + energy strips
    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.015, 0.2), accentGlow);
      strip.position.set(side * 0.036, 0.022, -0.12);
      barrelGroup.add(strip);
      const underRail = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.02, 0.14), darkSteel);
      underRail.position.set(side * 0.028, -0.042, -0.17);
      root.add(underRail);
    }

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.14, 16), darkSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.048, -0.3);
    barrelGroup.add(barrel);

    const brake = makeMuzzleBrake(0.027, 0.09, brushed);
    brake.position.set(0, 0.048, -0.36);
    barrelGroup.add(brake);

    // Holographic mini-reflex sight
    const sightFrame = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.004, 8, 4), darkSteel);
    sightFrame.rotation.z = Math.PI / 4;
    sightFrame.position.set(0, 0.106, -0.01);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.022, 16), opticGlass);
    lens.position.set(0, 0.106, -0.01);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.004, 8, 8), accentGlow);
    dot.position.set(0, 0.106, -0.008);
    barrelGroup.add(sightFrame, lens, dot);

    // Energy cell magazine
    const cell = new THREE.Group();
    const cellBody = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.095, 14), brushed);
    const cellBand = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.036, 14), accentGlow);
    cell.add(cellBody, cellBand);
    cell.position.set(0, -0.055, 0.045);
    cell.rotation.x = 0.24;
    root.add(cell);
    magMesh = cell;
    muzzleZ = -0.47;
    muzzleY = 0.048;
  } else if (weaponId === 'plasma_rifle') {
    basePos.set(0.3, -0.25, -0.58);
    // Ergonomic sculpted stock
    const stockGeo = beveledProfile(
      [
        [0, 0.03], [0.22, 0.05], [0.27, 0.06], [0.27, -0.095], [0.19, -0.08], [0, -0.045],
      ],
      0.056,
      0.012,
    );
    stockGeo.rotateY(Math.PI / 2);
    const stock = new THREE.Mesh(stockGeo, carbonMat);
    stock.position.set(0, -0.015, 0.25);
    root.add(stock);

    const receiver = new THREE.Mesh(beveledBox(0.102, 0.125, 0.56, 0.016, 0.01), gunmetal);
    receiver.position.set(0, 0.005, -0.06);
    root.add(receiver);

    addPicatinnyRail(root, 0.072, 0.12, 0.36, 0.042, darkSteel);

    // Beveled ventilated handguard shroud
    const shroud = new THREE.Mesh(beveledBox(0.088, 0.092, 0.44, 0.014, 0.012), carbonMat);
    shroud.position.set(0, 0.022, -0.46);
    barrelGroup.add(shroud);

    // Exposed twin glowing plasma coils
    for (const side of [-1, 1]) {
      const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.34, 12), accentGlow);
      coil.rotation.x = Math.PI / 2;
      coil.position.set(side * 0.042, 0.026, -0.46);
      barrelGroup.add(coil);
    }

    // Power conduit hose from core to shroud
    addCable(
      root,
      [[0.055, -0.01, -0.05], [0.085, -0.04, -0.18], [0.062, -0.01, -0.34]],
      0.009,
      polymerMat,
    );

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.28, 16), brushed);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.032, -0.74);
    barrelGroup.add(barrel);

    const brake = makeMuzzleBrake(0.034, 0.11, darkSteel);
    brake.position.set(0, 0.032, -0.86);
    barrelGroup.add(brake);

    // Angled red-dot holographic scope with glass lenses
    const opticHousing = new THREE.Mesh(beveledBox(0.062, 0.058, 0.16, 0.009, 0.006), darkSteel);
    opticHousing.position.set(0, 0.114, -0.03);
    const lensFront = new THREE.Mesh(new THREE.CircleGeometry(0.022, 16), opticGlass);
    lensFront.position.set(0, 0.114, -0.112);
    const lensBack = lensFront.clone();
    lensBack.position.z = 0.052;
    root.add(opticHousing, lensFront, lensBack);

    const mag = new THREE.Mesh(beveledBox(0.058, 0.19, 0.086, 0.009), polymerMat);
    mag.position.set(0, -0.14, -0.12);
    mag.rotation.x = -0.18;
    root.add(mag);
    magMesh = mag;
    muzzleZ = -0.98;
    muzzleY = 0.032;
  } else if (weaponId === 'energy_blaster') {
    basePos.set(0.32, -0.27, -0.56);
    const chassis = new THREE.Mesh(beveledBox(0.14, 0.145, 0.54, 0.02, 0.015), gunmetal);
    chassis.position.set(0, 0, -0.04);
    root.add(chassis);

    // Tri-barrel magnetic shotgun array
    const offsets: [number, number][] = [[0, 0.045], [-0.046, -0.014], [0.046, -0.014]];
    for (const [ox, oy] of offsets) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.029, 0.44, 16), brushed);
      b.rotation.x = Math.PI / 2;
      b.position.set(ox, oy, -0.46);
      barrelGroup.add(b);
      const tip = makeMuzzleBrake(0.03, 0.075, darkSteel);
      tip.position.set(ox, oy, -0.66);
      barrelGroup.add(tip);
    }

    // Glowing arc capacitor collar rings
    for (const z of [-0.36, -0.52]) {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.01, 10, 24), accentGlow);
      collar.position.set(0, 0.008, z);
      barrelGroup.add(collar);
    }

    // Side braided heat conduits
    for (const side of [-1, 1]) {
      addCable(
        root,
        [[side * 0.075, 0.02, 0.05], [side * 0.1, -0.02, -0.15], [side * 0.078, 0.01, -0.35]],
        0.011,
        carbonMat,
      );
    }

    const battery = new THREE.Group();
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.135, 16), brushed);
    core.rotation.z = Math.PI / 2;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 16), accentGlow);
    band.rotation.z = Math.PI / 2;
    battery.add(core, band);
    battery.position.set(0, -0.088, -0.08);
    root.add(battery);
    magMesh = battery;
    muzzleZ = -0.76;
    muzzleY = 0.022;
  } else if (weaponId === 'sniper_rail') {
    basePos.set(0.28, -0.24, -0.64);
    const body = new THREE.Mesh(beveledBox(0.09, 0.12, 0.64, 0.015, 0.01), gunmetal);
    body.position.set(0, 0, -0.04);
    root.add(body);
    addPicatinnyRail(root, 0.068, 0.15, 0.42, 0.04, darkSteel);

    // Dual electromagnetic accelerator rails
    for (const ry of [0.046, -0.016]) {
      const rail = new THREE.Mesh(beveledBox(0.036, 0.024, 0.78, 0.005), brushed);
      rail.position.set(0, ry, -0.62);
      barrelGroup.add(rail);
    }
    const coreBeam = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.022, 0.74), accentGlow);
    coreBeam.position.set(0, 0.015, -0.6);
    barrelGroup.add(coreBeam);

    // Heat-sink stabilizer fins along rails
    for (let i = 0; i < 6; i++) {
      const fin = new THREE.Mesh(beveledBox(0.062, 0.095, 0.016, 0.003), darkSteel);
      fin.position.set(0, 0.015, -0.34 - i * 0.095);
      barrelGroup.add(fin);
    }

    // Lathe-turned sniper telescopic optic with sunshade & glass lenses
    const scopePts = [
      new THREE.Vector2(0.024, 0),
      new THREE.Vector2(0.028, 0.04),
      new THREE.Vector2(0.019, 0.08),
      new THREE.Vector2(0.019, 0.22),
      new THREE.Vector2(0.032, 0.28),
      new THREE.Vector2(0.035, 0.36),
    ];
    const scopeGeo = new THREE.LatheGeometry(scopePts, 20);
    scopeGeo.rotateX(-Math.PI / 2);
    const scope = new THREE.Mesh(scopeGeo, darkSteel);
    scope.position.set(0, 0.125, 0.12);
    const scopeLens = new THREE.Mesh(new THREE.CircleGeometry(0.031, 20), opticGlass);
    scopeLens.position.set(0, 0.125, -0.242);
    const scopeRing = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.005, 8, 24), accentGlow);
    scopeRing.position.set(0, 0.125, -0.24);
    root.add(scope, scopeLens, scopeRing);

    const mag = new THREE.Mesh(beveledBox(0.052, 0.125, 0.145, 0.008), carbonMat);
    mag.position.set(0, -0.1, -0.12);
    root.add(mag);
    magMesh = mag;
    muzzleZ = -1.04;
    muzzleY = 0.018;
  } else {
    // heavy_pulse: tri-barrel rotary minigun siege cannon
    basePos.set(0.35, -0.29, -0.58);
    const hull = new THREE.Mesh(beveledBox(0.185, 0.185, 0.64, 0.025, 0.018), gunmetal);
    hull.position.set(0, 0, -0.08);
    root.add(hull);

    // Top heavy carry handle arch
    addCable(
      root,
      [[0, 0.09, 0.14], [0, 0.175, 0.04], [0, 0.175, -0.18], [0, 0.09, -0.28]],
      0.016,
      darkSteel,
    );

    // Drum ammo magazine
    const drum = new THREE.Group();
    const drumBody = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.14, 22), carbonMat);
    drumBody.rotation.z = Math.PI / 2;
    const drumCap = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.15, 16), brushed);
    drumCap.rotation.z = Math.PI / 2;
    drum.add(drumBody, drumCap);
    drum.position.set(0, -0.135, -0.04);
    root.add(drum);
    magMesh = drum;

    // 4-barrel rotary Gatling cluster
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI * 2) / 4;
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.6, 14), brushed);
      b.rotation.x = Math.PI / 2;
      b.position.set(Math.cos(ang) * 0.048, Math.sin(ang) * 0.048 + 0.02, -0.58);
      barrelGroup.add(b);
    }
    for (const cz of [-0.46, -0.68, -0.82]) {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.036, 18), darkSteel);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 0.02, cz);
      barrelGroup.add(collar);
    }
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.205, 0.028, 0.34), accentGlow);
    vent.position.set(0, 0.025, -0.16);
    root.add(vent);

    addCable(
      root,
      [[0.08, -0.1, -0.04], [0.13, -0.02, -0.22], [0.09, 0.03, -0.38]],
      0.014,
      polymerMat,
    );
    muzzleZ = -0.92;
    muzzleY = 0.02;
  }

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, muzzleY, muzzleZ);
  barrelGroup.add(muzzlePoint);

  const spriteMat = new THREE.SpriteMaterial({
    map: textures.muzzleFlashMap,
    color: new THREE.Color(def.beamColor),
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const muzzleSprite = new THREE.Sprite(spriteMat);
  muzzleSprite.scale.set(0.45, 0.45, 0.45);
  muzzleSprite.position.set(0, muzzleY, muzzleZ - 0.05);
  barrelGroup.add(muzzleSprite);

  const muzzleLight = new THREE.PointLight(def.beamColor, 0, 6.0, 2);
  muzzleLight.position.set(0, muzzleY, muzzleZ - 0.12);
  barrelGroup.add(muzzleLight);

  root.position.copy(basePos);
  return { root, barrelGroup, magMesh, muzzlePoint, muzzleSprite, muzzleLight, basePos };
}

/** Builds a realistic anatomically proportioned human head with face, eyes, ears, and optional helmet/gear. */
function buildHumanHead(
  skinColor: string,
  hairColor: string,
  gearMat: THREE.Material,
  visorGlass: THREE.Material,
  accentGlow: THREE.Material,
  options: { helmet: boolean; visor: boolean; mask: boolean; beard: boolean; scale: number },
): THREE.Group {
  const head = new THREE.Group();
  const s = options.scale;

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: skinColor,
    roughness: 0.62,
    metalness: 0.0,
    sheen: 0.25,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color('#fca5a5'),
  });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.9, metalness: 0.02 });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.2 });
  const irisMat = new THREE.MeshStandardMaterial({ color: '#1e1b18', roughness: 0.15 });
  const lipMat = new THREE.MeshStandardMaterial({ color: '#9f5d54', roughness: 0.58 });

  // Sculpted neck tapering into torso
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056 * s, 0.068 * s, 0.11 * s, 14), skinMat);
  neck.position.y = 0.04 * s;
  head.add(neck);

  // Cranium + tapered jawline via LatheGeometry
  const skullPts = [
    new THREE.Vector2(0, 0.08 * s),
    new THREE.Vector2(0.058 * s, 0.095 * s),
    new THREE.Vector2(0.094 * s, 0.145 * s),
    new THREE.Vector2(0.112 * s, 0.22 * s),
    new THREE.Vector2(0.106 * s, 0.305 * s),
    new THREE.Vector2(0.072 * s, 0.355 * s),
    new THREE.Vector2(0, 0.37 * s),
  ];
  const skullGeo = new THREE.LatheGeometry(skullPts, 20);
  skullGeo.scale(0.95, 1.0, 1.08);
  const skull = new THREE.Mesh(skullGeo, skinMat);
  skull.castShadow = true;
  head.add(skull);

  // Nose bridge
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.022 * s, 0.062 * s, 8), skinMat);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, 0.205 * s, 0.122 * s);
  head.add(nose);

  // Ears
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.026 * s, 8, 8), skinMat);
    ear.scale.set(0.48, 1.15, 0.8);
    ear.position.set(side * 0.108 * s, 0.215 * s, -0.01 * s);
    head.add(ear);
  }

  // Eyebrows, realistic eyes, and mouth/beard
  for (const side of [-1, 1]) {
    const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.017 * s, 10, 10), eyeWhiteMat);
    eyeW.scale.set(1.15, 0.72, 0.65);
    eyeW.position.set(side * 0.038 * s, 0.232 * s, 0.104 * s);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.009 * s, 8, 8), irisMat);
    iris.position.set(side * 0.038 * s, 0.232 * s, 0.114 * s);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.04 * s, 0.011 * s, 0.016 * s), hairMat);
    brow.position.set(side * 0.038 * s, 0.254 * s, 0.108 * s);
    brow.rotation.z = side * -0.08;
    head.add(eyeW, iris, brow);
  }

  if (options.mask) {
    const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.102 * s, 0.072 * s, 0.125 * s, 16), gearMat);
    mask.scale.set(0.96, 1.0, 1.08);
    mask.position.set(0, 0.135 * s, 0.02 * s);
    head.add(mask);
  } else {
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.048 * s, 0.012 * s, 0.012 * s), lipMat);
    mouth.position.set(0, 0.148 * s, 0.105 * s);
    head.add(mouth);
    if (options.beard) {
      const beard = new THREE.Mesh(new THREE.SphereGeometry(0.088 * s, 14, 12, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), hairMat);
      beard.scale.set(0.98, 0.85, 1.05);
      beard.position.set(0, 0.155 * s, 0.026 * s);
      head.add(beard);
    }
  }

  if (options.helmet) {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.132 * s, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
      gearMat,
    );
    dome.scale.set(1.0, 1.04, 1.12);
    dome.position.set(0, 0.235 * s, -0.01 * s);
    dome.castShadow = true;
    head.add(dome);

    // Side helmet rails & NVG mount
    const mount = new THREE.Mesh(beveledBox(0.056 * s, 0.044 * s, 0.028 * s, 0.005 * s), gearMat);
    mount.position.set(0, 0.305 * s, 0.13 * s);
    head.add(mount);

    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.022 * s, 0.02 * s, 0.2 * s), accentGlow);
    strap.position.set(0, 0.362 * s, -0.01 * s);
    head.add(strap);

    if (options.visor) {
      const goggles = new THREE.Mesh(beveledBox(0.18 * s, 0.064 * s, 0.055 * s, 0.01 * s), visorGlass);
      goggles.position.set(0, 0.235 * s, 0.118 * s);
      head.add(goggles);
    }
  } else {
    // Natural sculpted hair cap
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.12 * s, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      hairMat,
    );
    hair.scale.set(0.98, 1.02, 1.1);
    hair.position.set(0, 0.245 * s, -0.01 * s);
    head.add(hair);
  }

  return head;
}

/** Builds an articulated human leg with thigh, knee pad, shin, and lace-style combat boot. */
function buildHumanLeg(
  side: number,
  hipY: number,
  scale: number,
  pantsMat: THREE.Material,
  padMat: THREE.Material,
  bootMat: THREE.Material,
): THREE.Group {
  const leg = new THREE.Group();
  leg.position.set(side * 0.125 * scale, hipY, 0);

  const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.088 * scale, 0.32 * scale, 8, 14), pantsMat);
  thigh.position.set(0, -0.22 * scale, 0);
  thigh.castShadow = true;
  leg.add(thigh);

  const kneePad = new THREE.Mesh(beveledBox(0.115 * scale, 0.13 * scale, 0.065 * scale, 0.02 * scale), padMat);
  kneePad.position.set(0, -0.44 * scale, 0.072 * scale);
  leg.add(kneePad);

  const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.072 * scale, 0.31 * scale, 8, 14), pantsMat);
  shin.position.set(0, -0.66 * scale, 0);
  shin.castShadow = true;
  leg.add(shin);

  // Realistic ankle + contoured boot + rubber sole
  const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.062 * scale, 0.068 * scale, 0.14 * scale, 12), bootMat);
  ankle.position.set(0, -0.84 * scale, 0);
  const foot = new THREE.Mesh(beveledBox(0.12 * scale, 0.095 * scale, 0.26 * scale, 0.022 * scale), bootMat);
  foot.position.set(0, -hipY + 0.05 * scale, 0.055 * scale);
  foot.castShadow = true;
  const toe = new THREE.Mesh(new THREE.SphereGeometry(0.058 * scale, 12, 10), bootMat);
  toe.scale.set(1.0, 0.72, 1.05);
  toe.position.set(0, -hipY + 0.044 * scale, 0.165 * scale);
  leg.add(ankle, foot, toe);

  return leg;
}

/** Builds a realistic tactical rifle held by the human soldier. */
function buildHeldRifle(
  bodyMat: THREE.Material,
  metalMat: THREE.Material,
  glowMat: THREE.Material,
  scale: number,
  heavy = false,
): THREE.Group {
  const gun = new THREE.Group();
  const body = new THREE.Mesh(beveledBox((heavy ? 0.11 : 0.065) * scale, (heavy ? 0.12 : 0.085) * scale, (heavy ? 0.62 : 0.48) * scale, 0.01 * scale), bodyMat);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry((heavy ? 0.028 : 0.016) * scale, (heavy ? 0.032 : 0.018) * scale, (heavy ? 0.48 : 0.36) * scale, 12), metalMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.015 * scale, (heavy ? 0.48 : 0.36) * scale);
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.042 * scale, 0.13 * scale, 0.065 * scale), metalMat);
  mag.position.set(0, -0.095 * scale, 0.08 * scale);
  mag.rotation.x = 0.22;
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.05 * scale, 0.09 * scale, 0.2 * scale), bodyMat);
  stock.position.set(0, -0.01 * scale, -0.28 * scale);
  const sight = new THREE.Mesh(new THREE.BoxGeometry(0.028 * scale, 0.026 * scale, 0.06 * scale), glowMat);
  sight.position.set(0, (heavy ? 0.08 : 0.06) * scale, 0.02 * scale);
  gun.add(body, barrel, mag, stock, sight);
  return gun;
}

export function buildEnemyRig(type: EnemyType, textures: ProceduralTextureSet, id: number): EnemyRig {
  const def = ENEMIES[type];
  const group = new THREE.Group();
  const bodyParts: THREE.Mesh[] = [];
  const hitboxes: THREE.Mesh[] = [];

  const uniformColor =
    type === 'alien_robot' ? '#3d4c5c' : type === 'flying_drone' ? '#2c3e52' : type === 'combat_robot' ? '#464f42' : '#231f24';
  const vestColor = type === 'boss_titan' ? '#7f1d1d' : '#1e2631';
  const skinColor = type === 'alien_robot' ? '#d4a373' : type === 'flying_drone' ? '#c6936e' : type === 'combat_robot' ? '#b07b56' : '#c99874';
  const hairColor = type === 'boss_titan' ? '#1c1917' : '#29221c';

  const clothMat = new THREE.MeshStandardMaterial({
    color: uniformColor,
    roughness: 0.9,
    metalness: 0.04,
  });
  const vestMat = makeArmorMat(vestColor, textures, 0.48, 0.35);
  const padMat = makeCarbonMat(textures);
  const bootMat = new THREE.MeshStandardMaterial({ color: '#14171c', roughness: 0.72, metalness: 0.08 });
  const brushed = makeBrushedMetalMat(textures, '#94a3b8');
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: skinColor,
    roughness: 0.62,
    metalness: 0.0,
    sheen: 0.25,
    sheenColor: new THREE.Color('#fca5a5'),
  });
  const coreMaterial = makeGlowMat(def.accentColor, 2.2);
  const visorGlass = makeOpticGlass(def.accentColor);

  const registerHitbox = (mesh: THREE.Mesh, isCrit: boolean) => {
    mesh.userData = { enemyId: id, isCrit };
    mesh.layers.set(1);
    hitboxes.push(mesh);
  };

  const s = def.scale;
  const hipY = 0.94 * s;
  const shoulderY = 1.48 * s;

  // Grounded soft contact shadow
  const shadowGeo = new THREE.PlaneGeometry(type === 'boss_titan' ? 2.6 : 1.45, type === 'boss_titan' ? 2.6 : 1.45);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    opacity: type === 'flying_drone' ? 0.32 : 0.62,
    depthWrite: false,
  });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = type === 'flying_drone' ? -def.flyingHeight + 0.03 : 0.03;
  group.add(shadowPlane);

  // Articulated human legs + combat boots
  const leftLeg = buildHumanLeg(-1, hipY, s, clothMat, padMat, bootMat);
  const rightLeg = buildHumanLeg(1, hipY, s, clothMat, padMat, bootMat);
  group.add(leftLeg, rightLeg);

  // Muscular human waist + tactical utility belt + pouches
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.205 * s, 0.22 * s, 16), clothMat);
  waist.scale.set(1.18, 1.0, 0.78);
  waist.position.y = hipY + 0.08 * s;
  waist.castShadow = true;
  group.add(waist);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.215 * s, 0.215 * s, 0.065 * s, 16), bootMat);
  belt.scale.set(1.18, 1.0, 0.8);
  belt.position.y = hipY + 0.02 * s;
  group.add(belt);

  for (const px of [-0.15, -0.05, 0.05, 0.15]) {
    const pouch = new THREE.Mesh(beveledBox(0.075 * s, 0.11 * s, 0.06 * s, 0.01 * s), padMat);
    pouch.position.set(px * s, hipY + 0.04 * s, 0.165 * s);
    group.add(pouch);
  }

  // Broad athletic chest torso
  const torsoWidth = type === 'boss_titan' ? 0.56 : type === 'combat_robot' ? 0.5 : 0.44;
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18 * s, 0.24 * s, 10, 16), clothMat);
  torso.scale.set((torsoWidth / 0.36), 1.08, 0.78);
  torso.position.y = hipY + 0.34 * s;
  torso.castShadow = true;
  group.add(torso);
  bodyParts.push(torso);

  // Sculpted ballistic plate-carrier tactical vest
  const vest = new THREE.Mesh(beveledBox(torsoWidth * s, 0.42 * s, 0.3 * s, 0.045 * s, 0.04 * s), vestMat);
  vest.position.set(0, hipY + 0.36 * s, 0.015 * s);
  vest.castShadow = true;
  group.add(vest);
  bodyParts.push(vest);

  // Chest tactical beacon / ID patch
  const patch = new THREE.Mesh(new THREE.BoxGeometry(0.16 * s, 0.065 * s, 0.025 * s), coreMaterial);
  patch.position.set(0, hipY + 0.42 * s, 0.17 * s);
  group.add(patch);

  // Human arms (upper arm, forearm, hand) gripping rifle
  const buildArm = (side: number, aimForward: boolean) => {
    const armRoot = new THREE.Group();
    armRoot.position.set(side * (torsoWidth * 0.58) * s, shoulderY, 0);

    const shoulderPad = new THREE.Mesh(
      new THREE.SphereGeometry(0.108 * s, 14, 12),
      type === 'combat_robot' || type === 'boss_titan' ? vestMat : clothMat,
    );
    shoulderPad.scale.set(1.05, 0.92, 1.0);
    shoulderPad.castShadow = true;
    armRoot.add(shoulderPad);

    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.066 * s, 0.22 * s, 8, 12), clothMat);
    upper.position.set(0, -0.16 * s, aimForward ? 0.08 * s : 0.03 * s);
    upper.rotation.x = aimForward ? -0.9 : -0.35;
    upper.castShadow = true;
    armRoot.add(upper);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.056 * s, 0.21 * s, 8, 12), clothMat);
    forearm.position.set(side * -0.05 * s, -0.24 * s, aimForward ? 0.26 * s : 0.18 * s);
    forearm.rotation.x = aimForward ? -1.48 : -1.1;
    forearm.rotation.z = side * 0.18;
    forearm.castShadow = true;
    armRoot.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048 * s, 10, 10), skinMat);
    hand.position.set(side * -0.08 * s, -0.24 * s, aimForward ? 0.4 * s : 0.3 * s);
    armRoot.add(hand);

    return armRoot;
  };

  const rightArm = buildArm(1, true);
  const leftArm = buildArm(-1, true);
  group.add(rightArm, leftArm);

  // Rifle held in front right shoulder
  const rifle = buildHeldRifle(
    padMat,
    brushed,
    coreMaterial,
    s,
    type === 'combat_robot' || type === 'boss_titan',
  );
  rifle.position.set(0.18 * s, shoulderY - 0.18 * s, 0.34 * s);
  group.add(rifle);

  // Sculpted human head with skin, eyes, ears, and role-specific helmet/beard
  const headGroup = buildHumanHead(skinColor, hairColor, vestMat, visorGlass, coreMaterial, {
    helmet: type !== 'alien_robot',
    visor: type === 'flying_drone' || type === 'combat_robot',
    mask: type === 'combat_robot',
    beard: type === 'alien_robot' || type === 'boss_titan',
    scale: s,
  });
  headGroup.position.set(0, shoulderY + 0.04 * s, 0.01 * s);
  group.add(headGroup);

  let rotors: THREE.Object3D[] | undefined;
  let shieldRing: THREE.Mesh | undefined;

  // Role-specific equipment
  if (type === 'flying_drone') {
    // Airborne Jetpack Trooper dual thrusters & flame cones
    rotors = [];
    const pack = new THREE.Mesh(beveledBox(0.32 * s, 0.42 * s, 0.18 * s, 0.03 * s), vestMat);
    pack.position.set(0, hipY + 0.34 * s, -0.22 * s);
    group.add(pack);
    for (const side of [-1, 1]) {
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.065 * s, 0.088 * s, 0.24 * s, 14), brushed);
      nozzle.position.set(side * 0.12 * s, hipY + 0.18 * s, -0.25 * s);
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.075 * s, 0.56 * s, 12),
        new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.72 }),
      );
      flame.rotation.x = Math.PI;
      flame.position.set(side * 0.12 * s, hipY - 0.22 * s, -0.25 * s);
      group.add(nozzle, flame);
      rotors.push(flame);
    }
    // Slight forward airborne hover pose on legs
    leftLeg.rotation.x = 0.22;
    rightLeg.rotation.x = -0.18;
  } else if (type === 'boss_titan') {
    // Elite Commander flowing crimson shoulder cape + armored halo ring
    const cape = new THREE.Mesh(
      beveledBox(0.68 * s, 1.05 * s, 0.04 * s, 0.015 * s),
      new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.88, metalness: 0.04 }),
    );
    cape.position.set(0, hipY + 0.05 * s, -0.28 * s);
    cape.rotation.x = 0.12;
    cape.castShadow = true;
    group.add(cape);

    shieldRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.55 * s, 0.032 * s, 10, 32),
      makeGlowMat('#ef4444', 2.0),
    );
    shieldRing.position.set(0, hipY + 0.38 * s, 0.08 * s);
    group.add(shieldRing);
  }

  const muzzleOrigin = new THREE.Object3D();
  muzzleOrigin.position.set(0.18 * s, shoulderY - 0.16 * s, (type === 'boss_titan' ? 0.92 : 0.76) * s);
  group.add(muzzleOrigin);

  // Hitboxes (Headshot critical zone + body zone)
  const bodyHit = new THREE.Mesh(
    new THREE.BoxGeometry(0.85 * s, 1.52 * s, 0.68 * s),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  bodyHit.position.set(0, 0.78 * s, 0);
  registerHitbox(bodyHit, false);

  const headHit = new THREE.Mesh(
    new THREE.SphereGeometry(0.24 * s, 10, 10),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  headHit.position.set(0, shoulderY + 0.25 * s, 0.02 * s);
  registerHitbox(headHit, true);
  group.add(bodyHit, headHit);

  // Diegetic floating health bar
  const barWidth = type === 'boss_titan' ? 1.8 : 0.95;
  const barHeight = type === 'boss_titan' ? 0.14 : 0.085;
  const healthBarGroup = new THREE.Group();
  const barY = shoulderY + 0.62 * s;
  healthBarGroup.position.set(0, barY, 0);

  const bgBar = new THREE.Mesh(
    new THREE.PlaneGeometry(barWidth + 0.07, barHeight + 0.05),
    new THREE.MeshBasicMaterial({ color: 0x050912, transparent: true, opacity: 0.88, side: THREE.DoubleSide }),
  );
  const fillGeo = new THREE.PlaneGeometry(barWidth, barHeight);
  fillGeo.translate(barWidth / 2, 0, 0);
  const healthBarFill = new THREE.Mesh(
    fillGeo,
    new THREE.MeshBasicMaterial({ color: type === 'boss_titan' ? 0xef4444 : 0x22d3ee, side: THREE.DoubleSide }),
  );
  healthBarFill.position.set(-barWidth / 2, 0, 0.01);
  healthBarGroup.add(bgBar, healthBarFill);
  group.add(healthBarGroup);

  return {
    group,
    bodyParts,
    hitboxes,
    healthBarFill,
    healthBarGroup,
    headGroup,
    leftLeg,
    rightLeg,
    rotors,
    muzzleOrigin,
    shieldRing,
    coreMaterial,
  };
}

/**
 * Extended outdoor tactical rooftop / staging yard arena with realistic
 * Jersey blast barriers, military supply crates, lattice beacon towers,
 * and distant skyline ridges fading naturally into horizon fog.
 */
export function buildTacticalArena(textures: ProceduralTextureSet): THREE.Group {
  const arena = new THREE.Group();

  const floorGeo = new THREE.CircleGeometry(145, 56);
  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.groundAlbedo,
    roughnessMap: textures.groundRoughness,
    bumpMap: textures.groundBump,
    bumpScale: 0.04,
    roughness: 0.9,
    metalness: 0.08,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  arena.add(floor);

  // Subtle painted helipad-style landing rings
  const ringMat = new THREE.MeshBasicMaterial({
    color: '#22d3ee',
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  for (const r of [8.5, 16.5, 25.5]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.08, r + 0.08, 64), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.025;
    arena.add(ring);
  }

  const jerseyMat = new THREE.MeshStandardMaterial({
    map: textures.concreteBarrierAlbedo,
    roughness: 0.9,
    metalness: 0.06,
  });
  const steelMat = makeBrushedMetalMat(textures, '#475569');
  const crateMat = makeArmorMat('#3f4c5e', textures, 0.56, 0.45);
  const amberGlow = makeGlowMat('#f59e0b', 1.6);
  const cyanGlow = makeGlowMat('#22d3ee', 1.6);

  // Sloped concrete Jersey blast barriers with hazard bands
  const jerseyProfile = new THREE.Shape();
  jerseyProfile.moveTo(-0.42, 0);
  jerseyProfile.lineTo(0.42, 0);
  jerseyProfile.lineTo(0.32, 0.28);
  jerseyProfile.lineTo(0.16, 0.98);
  jerseyProfile.lineTo(-0.16, 0.98);
  jerseyProfile.lineTo(-0.32, 0.28);
  jerseyProfile.closePath();
  const jerseyGeo = new THREE.ExtrudeGeometry(jerseyProfile, {
    depth: 3.1,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  jerseyGeo.rotateY(Math.PI / 2);
  jerseyGeo.translate(-1.55, 0, 0);

  const barrierAngles = [0.35, 1.15, 2.0, 2.8, 3.6, 4.45, 5.25, 5.95];
  barrierAngles.forEach((ang, idx) => {
    const radius = 13.5 + (idx % 2) * 4.8;
    const bGroup = new THREE.Group();
    const barrier = new THREE.Mesh(jerseyGeo, jerseyMat);
    barrier.castShadow = true;
    barrier.receiveShadow = true;
    bGroup.add(barrier);

    // Armored equipment crate beside alternate barriers
    if (idx % 2 === 0) {
      const crate = new THREE.Mesh(beveledBox(1.15, 0.68, 0.88, 0.04), crateMat);
      crate.position.set(2.35, 0.34, 0.1);
      crate.castShadow = true;
      crate.receiveShadow = true;
      const latch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.04), amberGlow);
      latch.position.set(2.35, 0.56, 0.55);
      bGroup.add(crate, latch);
    }

    bGroup.position.set(Math.cos(ang) * radius, 0, Math.sin(ang) * radius);
    bGroup.lookAt(0, 0, 0);
    arena.add(bGroup);
  });

  // Tapered lattice floodlight / comms towers
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + 0.25;
    const r = 27.5;
    const pGroup = new THREE.Group();
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.38, 0.85, 8), jerseyMat);
    plinth.position.y = 0.425;
    plinth.castShadow = true;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.36, 9.2, 8), steelMat);
    mast.position.y = 5.0;
    mast.castShadow = true;
    const headFrame = new THREE.Mesh(beveledBox(1.85, 0.42, 0.52, 0.04), steelMat);
    headFrame.position.y = 9.7;
    const lightBar = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.16, 0.14), i % 2 === 0 ? cyanGlow : amberGlow);
    lightBar.position.set(0, 9.55, 0.26);
    pGroup.add(plinth, mast, headFrame, lightBar);
    pGroup.position.set(Math.cos(ang) * r, 0, Math.sin(ang) * r);
    pGroup.lookAt(0, 0, 0);
    arena.add(pGroup);
  }

  // Distant monolithic skyline silhouettes fading naturally into fog
  const ridgeMat = new THREE.MeshStandardMaterial({ color: '#0d1420', roughness: 0.9, metalness: 0.25 });
  const instCount = 36;
  const ridgeGeo = new THREE.BoxGeometry(1, 1, 1);
  const ridgeMesh = new THREE.InstancedMesh(ridgeGeo, ridgeMat, instCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < instCount; i++) {
    const ang = (i / instCount) * Math.PI * 2;
    const dist = 72 + (i % 5) * 10;
    const h = 12 + ((i * 19) % 30);
    const w = 8 + ((i * 7) % 10);
    const d = 7 + ((i * 11) % 9);
    dummy.position.set(Math.cos(ang) * dist, h / 2 - 0.5, Math.sin(ang) * dist);
    dummy.rotation.y = ang + Math.PI / 2;
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    ridgeMesh.setMatrixAt(i, dummy.matrix);
  }
  ridgeMesh.computeBoundingSphere();
  arena.add(ridgeMesh);

  return arena;
}
