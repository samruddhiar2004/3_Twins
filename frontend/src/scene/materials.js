import * as THREE from 'three';

/** Deterministic terrain height function for open-field natural elevation undulation. */
export function openFieldHeight(x, z) {
  return (
    0.16 * Math.sin(x * 0.085) * Math.cos(z * 0.075) +
    0.07 * Math.sin(x * 0.21 + z * 0.14)
  );
}

/** Generate realistic veined botanical leaf texture + matching bump map. */
export function createLeafTextureSet() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');

  const grad = g.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#2a6429');
  grad.addColorStop(0.5, '#3b7e34');
  grad.addColorStop(1, '#265926');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);

  // Subtle organic mottling
  for (let i = 0; i < 650; i++) {
    g.fillStyle = i % 2 === 0 ? 'rgba(95,155,70,0.08)' : 'rgba(20,55,20,0.08)';
    g.beginPath();
    g.arc((i * 73) % 256, (i * 137) % 256, 4 + (i % 7), 0, Math.PI * 2);
    g.fill();
  }

  // Midrib & secondary veins
  g.strokeStyle = 'rgba(178, 224, 132, 0.55)';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(128, 8);
  g.lineTo(128, 248);
  g.stroke();

  g.lineWidth = 1.8;
  for (let y = 26; y < 235; y += 22) {
    g.beginPath();
    g.moveTo(128, y);
    g.quadraticCurveTo(78, y - 10, 24, y - 24);
    g.moveTo(128, y);
    g.quadraticCurveTo(178, y - 10, 232, y - 24);
    g.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/** Generate natural tilled loam soil texture with clods and organic variation. */
export function createSoilTexture(repeatX = 6, repeatY = 6, tone = 'loam') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = tone === 'red' ? '#6c4530' : '#584433';
  g.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 4000; i++) {
    const x = (i * 97 + (i % 19) * 13) % 256;
    const y = (i * 53 + (i % 23) * 17) % 256;
    const r = 1 + (i % 3);
    if (tone === 'red') {
      g.fillStyle = i % 3 === 0 ? '#523221' : i % 3 === 1 ? '#7d523a' : '#8d6248';
    } else {
      g.fillStyle = i % 3 === 0 ? '#423224' : i % 3 === 1 ? '#69523e' : '#7a624c';
    }
    g.fillRect(x, y, r, r);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Generate brushed concrete slab texture for greenhouse service aisles and head-house. */
export function createConcreteTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#dde2e7';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2500; i++) {
    const x = (i * 71) % 256;
    const y = (i * 113) % 256;
    g.fillStyle = i % 2 === 0 ? 'rgba(180,190,200,0.22)' : 'rgba(245,248,250,0.25)';
    g.fillRect(x, y, 2, 2);
  }
  // Expansion joint lines
  g.strokeStyle = 'rgba(148,163,184,0.45)';
  g.lineWidth = 2;
  g.strokeRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Generate cellulose honeycomb evaporative cooling pad texture. */
export function createCoolPadTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#7b5b3c';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#3d2a19';
  g.lineWidth = 2;
  for (let i = -128; i < 256; i += 8) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + 128, 128);
    g.moveTo(i + 128, 0);
    g.lineTo(i, 128);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Create curved botanical leaf blade geometry with midrib fold and natural droop. */
export function createCurvedLeafGeometry(length = 0.24, width = 0.11) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(width * 0.9, length * 0.32, width * 0.52, length * 0.76);
  shape.quadraticCurveTo(0, length * 1.04, 0, length);
  shape.quadraticCurveTo(0, length * 1.04, -width * 0.52, length * 0.76);
  shape.quadraticCurveTo(-width * 0.9, length * 0.32, 0, 0);

  const geo = new THREE.ShapeGeometry(shape, 7);
  geo.rotateX(Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const x = pos.getX(i);
    const nz = z / Math.max(0.01, length);
    const arch = Math.sin(nz * Math.PI) * 0.04 - nz * nz * 0.075;
    const vFold = Math.abs(x) * 0.2;
    pos.setY(i, arch + vFold);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Create soft sunlit agricultural sky dome gradient (horizon haze to pale cerulean). */
export function createSkyDome() {
  const geo = new THREE.SphereGeometry(145, 32, 20);
  const pos = geo.attributes.position;
  const cols = [];
  const topCol = new THREE.Color(0x9ac6e8);
  const midCol = new THREE.Color(0xd7e7f2);
  const horCol = new THREE.Color(0xf3f5f0);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const h = Math.max(0, Math.min(1, y / 145));
    if (h < 0.25) c.copy(horCol).lerp(midCol, h / 0.25);
    else c.copy(midCol).lerp(topCol, (h - 0.25) / 0.75);
    cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  return new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false })
  );
}

/** Generate commercial white woven weed-mat ground cover texture for polyhouse bays. */
export function createWeedMatTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ecefe9';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(180, 188, 176, 0.45)';
  g.lineWidth = 1;
  for (let i = 0; i < 256; i += 8) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i, 256);
    g.moveTo(0, i);
    g.lineTo(256, i);
    g.stroke();
  }
  // Faint green planting guide lines every 64px
  g.strokeStyle = 'rgba(35, 75, 55, 0.28)';
  g.lineWidth = 2;
  for (let x = 32; x < 256; x += 64) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 256);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 12);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Generate realistic monocrystalline PV solar cell grid texture. */
export function createSolarCellTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#132752';
  g.fillRect(0, 0, 256, 256);
  // Subtle silicon wafer cells + silver busbars
  g.strokeStyle = 'rgba(203, 213, 225, 0.65)';
  g.lineWidth = 2;
  for (let x = 0; x <= 256; x += 42.6) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 256);
    g.stroke();
  }
  for (let y = 0; y <= 256; y += 32) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(256, y);
    g.stroke();
  }
  g.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  g.lineWidth = 1;
  for (let x = 14; x < 256; x += 42.6) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 256);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Create genuine 14-petal radial Gerbera daisy ray-floret geometry (instead of flat disc cylinder). */
export function createGerberaBloomGeometry(radius = 0.088, petals = 14) {
  const shape = new THREE.Shape();
  for (let i = 0; i < petals; i++) {
    const a0 = (i / petals) * Math.PI * 2;
    const aMid = ((i + 0.5) / petals) * Math.PI * 2;
    const rBase = radius * 0.24;
    const rTip = radius * (i % 2 === 0 ? 1.0 : 0.92);
    const x0 = Math.cos(a0) * rBase;
    const y0 = Math.sin(a0) * rBase;
    const xTip = Math.cos(aMid) * rTip;
    const yTip = Math.sin(aMid) * rTip;
    const aL = aMid - (Math.PI / petals) * 0.55;
    const aR = aMid + (Math.PI / petals) * 0.55;
    if (i === 0) shape.moveTo(x0, y0);
    else shape.lineTo(x0, y0);
    shape.quadraticCurveTo(Math.cos(aL) * rTip * 0.72, Math.sin(aL) * rTip * 0.72, xTip, yTip);
    shape.quadraticCurveTo(Math.cos(aR) * rTip * 0.72, Math.sin(aR) * rTip * 0.72, Math.cos(((i + 1) / petals) * Math.PI * 2) * rBase, Math.sin(((i + 1) / petals) * Math.PI * 2) * rBase);
  }
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape, 4);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const d = Math.hypot(pos.getX(i), pos.getZ(i)) / radius;
    pos.setY(i, 0.014 * d * d);
  }
  geo.computeVertexNormals();
  return geo;
}

export function heatColor(norm) {
  const t = Math.max(0, Math.min(1, norm));
  const c = new THREE.Color();
  if (t < 0.5) {
    const k = t * 2;
    c.setRGB(0.12 + k * 0.8, 0.58 + k * 0.24, 0.2 * (1 - k));
  } else {
    const k = (t - 0.5) * 2;
    c.setRGB(0.92, 0.82 * (1 - k) + 0.12, 0.12);
  }
  return c;
}

export function sampleHeatGrid(grid, fx, fz) {
  if (!grid || !grid.length) return 0.25;
  const r = Math.min(grid.length - 1, Math.max(0, Math.floor(fz * grid.length)));
  const c = Math.min(grid[0].length - 1, Math.max(0, Math.floor(fx * grid[0].length)));
  const flat = grid.flat();
  const minV = Math.min(...flat);
  const maxV = Math.max(...flat);
  return maxV > minV ? (grid[r][c] - minV) / (maxV - minV) : 0.25;
}
