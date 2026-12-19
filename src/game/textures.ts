import * as THREE from 'three';

export interface ProceduralTextureSet {
  armorAlbedo: THREE.CanvasTexture;
  armorNormal: THREE.CanvasTexture;
  armorRoughness: THREE.CanvasTexture;
  carbonAlbedo: THREE.CanvasTexture;
  carbonBump: THREE.CanvasTexture;
  brushedMetal: THREE.CanvasTexture;
  groundAlbedo: THREE.CanvasTexture;
  groundRoughness: THREE.CanvasTexture;
  groundBump: THREE.CanvasTexture;
  concreteBarrierAlbedo: THREE.CanvasTexture;
  arGridMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  muzzleFlashMap: THREE.CanvasTexture;
  dispose: () => void;
}

/** Convert a grayscale height canvas into a crisp tangent-space normal map. */
function heightCanvasToNormal(heightCanvas: HTMLCanvasElement, strength = 2.6): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const out = outCtx.createImageData(w, h);
  const d = out.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz) || 1;
      const i = (y * w + x) * 4;
      d[i] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      d[i + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      d[i + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      d[i + 3] = 255;
    }
  }
  outCtx.putImageData(out, 0, 0);
  return outCanvas;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.max(1, Math.min(8, maxAnisotropy));

  // 1. Machined armor panel albedo + height -> normal + roughness
  const aSize = 512;
  const armorCanvas = document.createElement('canvas');
  armorCanvas.width = aSize;
  armorCanvas.height = aSize;
  const aCtx = armorCanvas.getContext('2d')!;
  aCtx.fillStyle = '#c8d1dc';
  aCtx.fillRect(0, 0, aSize, aSize);

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = aSize;
  heightCanvas.height = aSize;
  const hCtx = heightCanvas.getContext('2d')!;
  hCtx.fillStyle = '#9a9a9a';
  hCtx.fillRect(0, 0, aSize, aSize);

  const roughCanvasArmor = document.createElement('canvas');
  roughCanvasArmor.width = aSize;
  roughCanvasArmor.height = aSize;
  const arRCtx = roughCanvasArmor.getContext('2d')!;
  arRCtx.fillStyle = '#686868';
  arRCtx.fillRect(0, 0, aSize, aSize);

  // Subtle brushed streaks & micro-wear
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * aSize;
    const y = Math.random() * aSize;
    const len = 8 + Math.random() * 28;
    const v = 188 + Math.floor(Math.random() * 34);
    aCtx.fillStyle = `rgba(${v},${v + 4},${v + 9},0.26)`;
    aCtx.fillRect(x, y, len, 1.5);
    const rv = 88 + Math.floor(Math.random() * 52);
    arRCtx.fillStyle = `rgba(${rv},${rv},${rv},0.22)`;
    arRCtx.fillRect(x, y, len, 2);
  }

  // Panel seams & beveled grooves
  const panels = [
    [16, 16, 480, 480],
    [36, 36, 440, 210],
    [36, 266, 210, 210],
    [266, 266, 210, 210],
  ];
  for (const [px, py, pw, ph] of panels) {
    aCtx.strokeStyle = 'rgba(20,28,40,0.65)';
    aCtx.lineWidth = 4;
    aCtx.strokeRect(px, py, pw, ph);
    // Edge wear highlight
    aCtx.strokeStyle = 'rgba(241,245,249,0.55)';
    aCtx.lineWidth = 1.5;
    aCtx.strokeRect(px + 3, py + 3, pw - 6, ph - 6);

    hCtx.strokeStyle = '#1f1f1f';
    hCtx.lineWidth = 6;
    hCtx.strokeRect(px, py, pw, ph);

    arRCtx.strokeStyle = '#c8c8c8';
    arRCtx.lineWidth = 6;
    arRCtx.strokeRect(px, py, pw, ph);
  }

  // Recessed cooling louvers in top panel
  for (let i = 0; i < 6; i++) {
    const lx = 340;
    const ly = 64 + i * 24;
    aCtx.fillStyle = 'rgba(15,23,42,0.72)';
    aCtx.fillRect(lx, ly, 108, 10);
    hCtx.fillStyle = '#101010';
    hCtx.fillRect(lx, ly, 108, 10);
  }

  // Hex fastener bolts
  const bolts = [
    [52, 52], [460, 52], [52, 230], [460, 230],
    [52, 282], [230, 282], [282, 282], [460, 282],
    [52, 460], [230, 460], [282, 460], [460, 460],
  ];
  for (const [bx, by] of bolts) {
    aCtx.fillStyle = '#334155';
    aCtx.beginPath();
    aCtx.arc(bx, by, 6, 0, Math.PI * 2);
    aCtx.fill();
    aCtx.fillStyle = '#94a3b8';
    aCtx.beginPath();
    aCtx.arc(bx - 1, by - 1, 3, 0, Math.PI * 2);
    aCtx.fill();

    hCtx.fillStyle = '#e8e8e8';
    hCtx.beginPath();
    hCtx.arc(bx, by, 5, 0, Math.PI * 2);
    hCtx.fill();
  }

  const armorAlbedo = new THREE.CanvasTexture(armorCanvas);
  armorAlbedo.colorSpace = THREE.SRGBColorSpace;
  armorAlbedo.wrapS = armorAlbedo.wrapT = THREE.RepeatWrapping;
  armorAlbedo.anisotropy = aniso;

  const armorNormal = new THREE.CanvasTexture(heightCanvasToNormal(heightCanvas, 3.0));
  armorNormal.colorSpace = THREE.NoColorSpace;
  armorNormal.wrapS = armorNormal.wrapT = THREE.RepeatWrapping;
  armorNormal.anisotropy = aniso;

  const armorRoughness = new THREE.CanvasTexture(roughCanvasArmor);
  armorRoughness.colorSpace = THREE.NoColorSpace;
  armorRoughness.wrapS = armorRoughness.wrapT = THREE.RepeatWrapping;
  armorRoughness.anisotropy = aniso;

  // 2. Carbon-fiber twill weave (weapon grips, shrouds, robot joints)
  const cSize = 128;
  const carbonCanvas = document.createElement('canvas');
  carbonCanvas.width = cSize;
  carbonCanvas.height = cSize;
  const cCtx = carbonCanvas.getContext('2d')!;
  const carbonBumpCanvas = document.createElement('canvas');
  carbonBumpCanvas.width = cSize;
  carbonBumpCanvas.height = cSize;
  const cbCtx = carbonBumpCanvas.getContext('2d')!;

  const cell = 8;
  for (let y = 0; y < cSize; y += cell) {
    for (let x = 0; x < cSize; x += cell) {
      const diag = ((x / cell) + (y / cell)) % 2 === 0;
      const g = cCtx.createLinearGradient(x, y, x + cell, y + cell);
      if (diag) {
        g.addColorStop(0, '#10151e');
        g.addColorStop(0.5, '#2b3442');
        g.addColorStop(1, '#10151e');
      } else {
        g.addColorStop(0, '#1b222e');
        g.addColorStop(0.5, '#0b0f17');
        g.addColorStop(1, '#1b222e');
      }
      cCtx.fillStyle = g;
      cCtx.fillRect(x, y, cell, cell);
      cbCtx.fillStyle = diag ? '#d8d8d8' : '#4a4a4a';
      cbCtx.fillRect(x, y, cell, cell);
    }
  }
  const carbonAlbedo = new THREE.CanvasTexture(carbonCanvas);
  carbonAlbedo.colorSpace = THREE.SRGBColorSpace;
  carbonAlbedo.wrapS = carbonAlbedo.wrapT = THREE.RepeatWrapping;
  carbonAlbedo.repeat.set(4, 4);
  carbonAlbedo.anisotropy = aniso;

  const carbonBump = new THREE.CanvasTexture(carbonBumpCanvas);
  carbonBump.colorSpace = THREE.NoColorSpace;
  carbonBump.wrapS = carbonBump.wrapT = THREE.RepeatWrapping;
  carbonBump.repeat.set(4, 4);

  // 3. Brushed titanium / steel grain
  const bmCanvas = document.createElement('canvas');
  bmCanvas.width = 256;
  bmCanvas.height = 256;
  const bmCtx = bmCanvas.getContext('2d')!;
  bmCtx.fillStyle = '#aeb8c6';
  bmCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const shade = 152 + Math.floor(Math.sin(y * 0.42) * 14 + (Math.random() - 0.5) * 34);
    bmCtx.fillStyle = `rgb(${shade},${shade + 4},${shade + 9})`;
    bmCtx.fillRect(0, y, 256, 1);
  }
  const brushedMetal = new THREE.CanvasTexture(bmCanvas);
  brushedMetal.colorSpace = THREE.SRGBColorSpace;
  brushedMetal.wrapS = brushedMetal.wrapT = THREE.RepeatWrapping;
  brushedMetal.anisotropy = aniso;

  // 4. Realistic weathered asphalt / concrete deck floor
  const gSize = 512;
  const groundCanvas = document.createElement('canvas');
  groundCanvas.width = gSize;
  groundCanvas.height = gSize;
  const gCtx = groundCanvas.getContext('2d')!;
  const groundBumpCanvas = document.createElement('canvas');
  groundBumpCanvas.width = gSize;
  groundBumpCanvas.height = gSize;
  const gbCtx = groundBumpCanvas.getContext('2d')!;
  const groundRoughCanvas = document.createElement('canvas');
  groundRoughCanvas.width = gSize;
  groundRoughCanvas.height = gSize;
  const grCtx = groundRoughCanvas.getContext('2d')!;

  gCtx.fillStyle = '#1b222c';
  gCtx.fillRect(0, 0, gSize, gSize);
  gbCtx.fillStyle = '#808080';
  gbCtx.fillRect(0, 0, gSize, gSize);
  grCtx.fillStyle = '#dcdcdc';
  grCtx.fillRect(0, 0, gSize, gSize);

  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * gSize;
    const y = Math.random() * gSize;
    const s = 1 + Math.random() * 2.5;
    const shade = 18 + Math.floor(Math.random() * 28);
    gCtx.fillStyle = `rgba(${shade},${shade + 4},${shade + 9},0.55)`;
    gCtx.fillRect(x, y, s, s);
    const bv = 90 + Math.floor(Math.random() * 80);
    gbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    gbCtx.fillRect(x, y, s, s);
    const rv = 175 + Math.floor(Math.random() * 75);
    grCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    grCtx.fillRect(x, y, s * 1.4, s * 1.4);
  }
  // Subtle damp reflection patches
  for (let i = 0; i < 6; i++) {
    const px = Math.random() * gSize;
    const py = Math.random() * gSize;
    const r = 40 + Math.random() * 90;
    const rg = grCtx.createRadialGradient(px, py, 4, px, py, r);
    rg.addColorStop(0, 'rgba(65,65,65,0.45)');
    rg.addColorStop(1, 'rgba(220,220,220,0)');
    grCtx.fillStyle = rg;
    grCtx.fillRect(px - r, py - r, r * 2, r * 2);
  }
  // Expansion joints
  gCtx.strokeStyle = 'rgba(7,10,16,0.75)';
  gCtx.lineWidth = 4;
  gbCtx.strokeStyle = '#202020';
  gbCtx.lineWidth = 5;
  for (let p = 0; p <= gSize; p += 256) {
    gCtx.beginPath(); gCtx.moveTo(p, 0); gCtx.lineTo(p, gSize); gCtx.stroke();
    gCtx.beginPath(); gCtx.moveTo(0, p); gCtx.lineTo(gSize, p); gCtx.stroke();
    gbCtx.beginPath(); gbCtx.moveTo(p, 0); gbCtx.lineTo(p, gSize); gbCtx.stroke();
    gbCtx.beginPath(); gbCtx.moveTo(0, p); gbCtx.lineTo(gSize, p); gbCtx.stroke();
  }
  // Faint tactical lane markings
  gCtx.strokeStyle = 'rgba(245,158,11,0.12)';
  gCtx.lineWidth = 3;
  gCtx.strokeRect(18, 18, 220, 220);

  const groundAlbedo = new THREE.CanvasTexture(groundCanvas);
  groundAlbedo.colorSpace = THREE.SRGBColorSpace;
  groundAlbedo.wrapS = groundAlbedo.wrapT = THREE.RepeatWrapping;
  groundAlbedo.repeat.set(18, 18);
  groundAlbedo.anisotropy = aniso;

  const groundRoughness = new THREE.CanvasTexture(groundRoughCanvas);
  groundRoughness.colorSpace = THREE.NoColorSpace;
  groundRoughness.wrapS = groundRoughness.wrapT = THREE.RepeatWrapping;
  groundRoughness.repeat.set(18, 18);

  const groundBump = new THREE.CanvasTexture(groundBumpCanvas);
  groundBump.colorSpace = THREE.NoColorSpace;
  groundBump.wrapS = groundBump.wrapT = THREE.RepeatWrapping;
  groundBump.repeat.set(18, 18);

  // 5. Concrete Jersey barrier with diagonal hazard stripes
  const barCanvas = document.createElement('canvas');
  barCanvas.width = 512;
  barCanvas.height = 256;
  const baCtx = barCanvas.getContext('2d')!;
  baCtx.fillStyle = '#475569';
  baCtx.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 6500; i++) {
    const v = 58 + Math.floor(Math.random() * 38);
    baCtx.fillStyle = `rgba(${v},${v + 5},${v + 12},0.48)`;
    baCtx.fillRect(Math.random() * 512, Math.random() * 256, 3, 3);
  }
  // Bottom grime
  const grime = baCtx.createLinearGradient(0, 175, 0, 256);
  grime.addColorStop(0, 'rgba(15,23,42,0)');
  grime.addColorStop(1, 'rgba(10,15,24,0.68)');
  baCtx.fillStyle = grime;
  baCtx.fillRect(0, 175, 512, 81);
  // Caution band
  baCtx.save();
  baCtx.beginPath();
  baCtx.rect(0, 34, 512, 28);
  baCtx.clip();
  baCtx.fillStyle = '#0f172a';
  baCtx.fillRect(0, 34, 512, 28);
  baCtx.fillStyle = '#f59e0b';
  for (let x = -40; x < 560; x += 48) {
    baCtx.beginPath();
    baCtx.moveTo(x, 62);
    baCtx.lineTo(x + 24, 62);
    baCtx.lineTo(x + 40, 34);
    baCtx.lineTo(x + 16, 34);
    baCtx.closePath();
    baCtx.fill();
  }
  baCtx.restore();

  const concreteBarrierAlbedo = new THREE.CanvasTexture(barCanvas);
  concreteBarrierAlbedo.colorSpace = THREE.SRGBColorSpace;
  concreteBarrierAlbedo.anisotropy = aniso;

  // 6. AR Hexagonal scan plane texture
  const arCanvas = document.createElement('canvas');
  arCanvas.width = 512;
  arCanvas.height = 512;
  const arCtx = arCanvas.getContext('2d')!;
  arCtx.clearRect(0, 0, 512, 512);
  arCtx.strokeStyle = 'rgba(34, 211, 238, 0.55)';
  arCtx.lineWidth = 2;
  const size = 32;
  const h = size * Math.sqrt(3);
  for (let row = -1; row < 12; row++) {
    for (let col = -1; col < 12; col++) {
      const cx = col * size * 1.5;
      const cy = row * h + (col % 2 === 0 ? 0 : h / 2);
      arCtx.beginPath();
      for (let s = 0; s < 6; s++) {
        const ang = (Math.PI / 3) * s;
        const x = cx + Math.cos(ang) * (size - 2);
        const y = cy + Math.sin(ang) * (size - 2);
        if (s === 0) arCtx.moveTo(x, y);
        else arCtx.lineTo(x, y);
      }
      arCtx.closePath();
      arCtx.stroke();
    }
  }
  const arGridMap = new THREE.CanvasTexture(arCanvas);
  arGridMap.colorSpace = THREE.SRGBColorSpace;
  arGridMap.wrapS = arGridMap.wrapT = THREE.RepeatWrapping;
  arGridMap.repeat.set(6, 6);
  arGridMap.anisotropy = aniso;

  // 7. Soft radial contact shadow
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 128;
  shCanvas.height = 128;
  const shCtx = shCanvas.getContext('2d')!;
  const shGrad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  shGrad.addColorStop(0, 'rgba(0,0,0,0.74)');
  shGrad.addColorStop(0.5, 'rgba(0,0,0,0.34)');
  shGrad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(shCanvas);
  contactShadowMap.colorSpace = THREE.SRGBColorSpace;

  // 8. Realistic starburst muzzle flash
  const mfCanvas = document.createElement('canvas');
  mfCanvas.width = 128;
  mfCanvas.height = 128;
  const mfCtx = mfCanvas.getContext('2d')!;
  const mfGrad = mfCtx.createRadialGradient(64, 64, 2, 64, 64, 58);
  mfGrad.addColorStop(0, 'rgba(255,255,255,1)');
  mfGrad.addColorStop(0.25, 'rgba(224,242,254,0.95)');
  mfGrad.addColorStop(0.6, 'rgba(34,211,238,0.42)');
  mfGrad.addColorStop(1, 'rgba(34,211,238,0)');
  mfCtx.fillStyle = mfGrad;
  mfCtx.fillRect(0, 0, 128, 128);
  mfCtx.fillStyle = 'rgba(255,255,255,0.92)';
  for (let i = 0; i < 8; i++) {
    mfCtx.save();
    mfCtx.translate(64, 64);
    mfCtx.rotate((Math.PI / 4) * i);
    const l = i % 2 === 0 ? 54 : 36;
    mfCtx.beginPath();
    mfCtx.moveTo(-4, 0);
    mfCtx.lineTo(0, -l);
    mfCtx.lineTo(4, 0);
    mfCtx.closePath();
    mfCtx.fill();
    mfCtx.restore();
  }
  const muzzleFlashMap = new THREE.CanvasTexture(mfCanvas);
  muzzleFlashMap.colorSpace = THREE.SRGBColorSpace;

  return {
    armorAlbedo,
    armorNormal,
    armorRoughness,
    carbonAlbedo,
    carbonBump,
    brushedMetal,
    groundAlbedo,
    groundRoughness,
    groundBump,
    concreteBarrierAlbedo,
    arGridMap,
    contactShadowMap,
    muzzleFlashMap,
    dispose: () => {
      armorAlbedo.dispose();
      armorNormal.dispose();
      armorRoughness.dispose();
      carbonAlbedo.dispose();
      carbonBump.dispose();
      brushedMetal.dispose();
      groundAlbedo.dispose();
      groundRoughness.dispose();
      groundBump.dispose();
      concreteBarrierAlbedo.dispose();
      arGridMap.dispose();
      contactShadowMap.dispose();
      muzzleFlashMap.dispose();
    },
  };
}
