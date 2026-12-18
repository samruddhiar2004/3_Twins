import * as THREE from 'three';
import { createCurvedLeafGeometry, createDoubleRingFlowerGeometry, heatColor, sampleHeatGrid } from './materials';

/**
 * High-speed instanced botanical renderer for Tomato, Capsicum, and Gerbera:
 * - Supports 4 visual growth stages (seedling, vegetative, flowering, fruiting)
 * - Golden-angle phyllotaxis (2.39996 rad), clustered tomato trusses, forked Y-branch capsicum,
 *   and 3-layer double-ring Gerbera daisy flower heads.
 */
export function buildCropZone({
  scene,
  crop,
  twinData,
  positions,
  leafTex,
  isGreenhouse,
  media = 'soil',
  showHeatmap = false,
  heatGrid = null,
  stageOverride = 'auto',
  onRegisterClick,
}) {
  const count = positions.length;
  if (count === 0) return;

  const dat = twinData?.dat ?? 75;
  const rawStage = stageOverride && stageOverride !== 'auto' ? stageOverride : (twinData?.stage || '').toLowerCase();
  const phase = rawStage.includes('seed') || rawStage.includes('estab')
    ? 'seedling'
    : rawStage.includes('veg')
    ? 'vegetative'
    : rawStage.includes('flow') || rawStage.includes('bud')
    ? 'flowering'
    : rawStage.includes('fruit') || rawStage.includes('harv') || rawStage.includes('ripen')
    ? 'fruiting'
    : dat < 20
    ? 'seedling'
    : dat < 42
    ? 'vegetative'
    : dat < 62
    ? 'flowering'
    : 'fruiting';

  const growth = phase === 'seedling' ? 0.30 : phase === 'vegetative' ? 0.66 : phase === 'flowering' ? 0.90 : 1.06;
  const showFlowers = phase === 'flowering' || phase === 'fruiting';
  const showFruits = phase === 'fruiting';

  const leafMat = new THREE.MeshStandardMaterial({
    map: leafTex,
    color: 0xffffff,
    roughness: 0.48,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x3f702d, roughness: 0.68 });
  const dummy = new THREE.Object3D();

  const jitter = (i, k) => {
    const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
    return s - Math.floor(s);
  };

  if (crop === 'tomato') {
    const leavesPerPlant = phase === 'seedling' ? 5 : 14;
    const fruitsPerPlant = showFruits ? 8 : 0;
    const flowersPerPlant = showFlowers ? 4 : 0;
    const stemGeo = new THREE.CylinderGeometry(0.015, 0.026, 1.9 * growth, 6);
    const leafGeo = createCurvedLeafGeometry(0.36 * (phase === 'seedling' ? 0.55 : 1), 0.16);
    const fruitGeo = new THREE.SphereGeometry(0.045, 10, 8);
    const flowerGeo = new THREE.OctahedronGeometry(0.022, 0);
    const twineGeo = new THREE.CylinderGeometry(0.0025, 0.0025, isGreenhouse ? 3.7 : 1.65, 5);

    const stems = new THREE.InstancedMesh(stemGeo, stemMat, count);
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, count * leavesPerPlant);
    const fruits = fruitsPerPlant > 0 ? new THREE.InstancedMesh(
      fruitGeo,
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.16, clearcoat: 0.65 }),
      count * fruitsPerPlant
    ) : null;
    const flowers = flowersPerPlant > 0 ? new THREE.InstancedMesh(
      flowerGeo,
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 }),
      count * flowersPerPlant
    ) : null;
    const twines = new THREE.InstancedMesh(
      twineGeo,
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.75 }),
      count
    );

    stems.castShadow = true;
    leaves.castShadow = true;

    const colRipe = new THREE.Color(0xd92626);
    const colTurn = new THREE.Color(0xf97316);
    const colGreen = new THREE.Color(0x65a30d);

    positions.forEach((p, idx) => {
      const hVar = 0.88 + jitter(idx, 1) * 0.24;
      const h = 1.9 * growth * hVar;
      const yaw = jitter(idx, 2) * Math.PI * 2;

      dummy.position.set(p.x, p.yBase + h / 2, p.z);
      dummy.rotation.set((jitter(idx, 3) - 0.5) * 0.05, yaw, (jitter(idx, 4) - 0.5) * 0.05);
      dummy.scale.set(1, hVar, 1);
      dummy.updateMatrix();
      stems.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, p.yBase + (isGreenhouse ? 1.85 : 0.82), p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      twines.setMatrixAt(idx, dummy.matrix);

      const fx = Math.min(1, Math.max(0, (p.x + 16) / 32));
      const fz = Math.min(1, Math.max(0, (p.z + 11) / 22));
      const hmCol = showHeatmap ? heatColor(sampleHeatGrid(heatGrid, fx, fz)) : new THREE.Color(0xffffff);

      for (let l = 0; l < leavesPerPlant; l++) {
        const ly = p.yBase + 0.14 + (l / leavesPerPlant) * (h * 0.86);
        const la = yaw + l * 2.39996;
        dummy.position.set(p.x + Math.cos(la) * 0.02, ly, p.z + Math.sin(la) * 0.02);
        dummy.rotation.set(-0.22 + (l % 3) * 0.12, la, 0);
        const ls = 0.88 + jitter(idx, 10 + l) * 0.34;
        dummy.scale.set(ls, ls, ls);
        dummy.updateMatrix();
        const li = idx * leavesPerPlant + l;
        leaves.setMatrixAt(li, dummy.matrix);
        leaves.setColorAt(li, hmCol);
      }

      if (flowers) {
        for (let fl = 0; fl < flowersPerPlant; fl++) {
          const fy = p.yBase + h * (0.55 + fl * 0.09);
          const fa = yaw + fl * 1.9;
          dummy.position.set(p.x + Math.cos(fa) * 0.09, fy, p.z + Math.sin(fa) * 0.09);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          flowers.setMatrixAt(idx * flowersPerPlant + fl, dummy.matrix);
        }
      }

      if (fruits) {
        // Grouped 2-3 berries per hanging truss node
        for (let f = 0; f < fruitsPerPlant; f++) {
          const truss = Math.floor(f / 2);
          const fy = p.yBase + 0.28 + truss * (h * 0.18) - (f % 2) * 0.05;
          const fa = yaw + truss * 1.75 + (f % 2) * 0.35;
          dummy.position.set(p.x + Math.cos(fa) * 0.10, fy, p.z + Math.sin(fa) * 0.10);
          dummy.rotation.set(0, fa, 0);
          dummy.scale.set(1.06, 0.92, 1.06);
          dummy.updateMatrix();
          const fi = idx * fruitsPerPlant + f;
          fruits.setMatrixAt(fi, dummy.matrix);
          fruits.setColorAt(fi, truss <= 1 ? colRipe : truss === 2 ? colTurn : colGreen);
        }
      }
    });

    [stems, leaves, fruits, flowers, twines].filter(Boolean).forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      scene.add(m);
    });
    onRegisterClick(leaves, buildZoneClickPayload('tomato', twinData, media, isGreenhouse, phase));
    return;
  }

  if (crop === 'capsicum') {
    const leavesPerPlant = phase === 'seedling' ? 5 : 14;
    const fruitsPerPlant = showFruits ? 4 : 0;
    const flowersPerPlant = showFlowers ? 3 : 0;
    const stemGeo = new THREE.CylinderGeometry(0.015, 0.024, 0.56 * growth, 6);
    const branchGeo = new THREE.CylinderGeometry(0.009, 0.014, 0.48 * growth, 6);
    const leafGeo = createCurvedLeafGeometry(0.30 * (phase === 'seedling' ? 0.55 : 1), 0.16);
    const fruitGeo = new THREE.CylinderGeometry(0.044, 0.036, 0.098, 8);
    const flowerGeo = new THREE.OctahedronGeometry(0.020, 0);

    const stems = new THREE.InstancedMesh(stemGeo, stemMat, count);
    const branches = new THREE.InstancedMesh(branchGeo, stemMat, count * 2);
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, count * leavesPerPlant);
    const fruits = fruitsPerPlant > 0 ? new THREE.InstancedMesh(
      fruitGeo,
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.14, clearcoat: 0.78 }),
      count * fruitsPerPlant
    ) : null;
    const flowers = flowersPerPlant > 0 ? new THREE.InstancedMesh(
      flowerGeo,
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }),
      count * flowersPerPlant
    ) : null;

    stems.castShadow = true;
    leaves.castShadow = true;

    const pepGreen = new THREE.Color(0x15803d);
    const pepYellow = new THREE.Color(0xeab308);
    const pepRed = new THREE.Color(0xdc2626);
    const defaultCol = twinData?.cultivar?.toLowerCase().includes('yellow')
      ? pepYellow
      : twinData?.cultivar?.toLowerCase().includes('red')
      ? pepRed
      : pepGreen;

    positions.forEach((p, idx) => {
      const hVar = 0.88 + jitter(idx, 1) * 0.24;
      const h = 0.96 * growth * hVar;
      const yaw = jitter(idx, 2) * Math.PI * 2;

      dummy.position.set(p.x, p.yBase + (0.28 * growth * hVar), p.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, hVar, 1);
      dummy.updateMatrix();
      stems.setMatrixAt(idx, dummy.matrix);

      // Y-forked canopy branches
      for (let br = 0; br < 2; br++) {
        const sign = br === 0 ? -1 : 1;
        dummy.position.set(p.x + Math.cos(yaw) * sign * 0.08, p.yBase + h * 0.64, p.z + Math.sin(yaw) * sign * 0.08);
        dummy.rotation.set(0.32 * sign * Math.sin(yaw), yaw, -0.32 * sign * Math.cos(yaw));
        dummy.scale.set(1, hVar, 1);
        dummy.updateMatrix();
        branches.setMatrixAt(idx * 2 + br, dummy.matrix);
      }

      const fx = Math.min(1, Math.max(0, (p.x + 16) / 32));
      const fz = Math.min(1, Math.max(0, (p.z + 11) / 22));
      const hmCol = showHeatmap ? heatColor(sampleHeatGrid(heatGrid, fx, fz)) : new THREE.Color(0xffffff);

      for (let l = 0; l < leavesPerPlant; l++) {
        const ly = p.yBase + 0.14 + (l / leavesPerPlant) * (h * 0.82);
        const la = yaw + l * 2.39996;
        dummy.position.set(p.x + Math.cos(la) * 0.05, ly, p.z + Math.sin(la) * 0.05);
        dummy.rotation.set(-0.22 + (l % 3) * 0.14, la, 0);
        const ls = 0.86 + jitter(idx, 20 + l) * 0.34;
        dummy.scale.set(ls, ls, ls);
        dummy.updateMatrix();
        const li = idx * leavesPerPlant + l;
        leaves.setMatrixAt(li, dummy.matrix);
        leaves.setColorAt(li, hmCol);
      }

      if (flowers) {
        for (let fl = 0; fl < flowersPerPlant; fl++) {
          const fy = p.yBase + h * (0.58 + fl * 0.13);
          const fa = yaw + fl * 2.2;
          dummy.position.set(p.x + Math.cos(fa) * 0.08, fy, p.z + Math.sin(fa) * 0.08);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          flowers.setMatrixAt(idx * flowersPerPlant + fl, dummy.matrix);
        }
      }

      if (fruits) {
        for (let f = 0; f < fruitsPerPlant; f++) {
          const fy = p.yBase + h * (0.36 + (f % 2) * 0.22);
          const fa = yaw + f * 1.57;
          dummy.position.set(p.x + Math.cos(fa) * 0.095, fy, p.z + Math.sin(fa) * 0.095);
          dummy.rotation.set(0.08, fa, 0.08);
          dummy.scale.set(1.12, 1.0, 0.95);
          dummy.updateMatrix();
          const fi = idx * fruitsPerPlant + f;
          fruits.setMatrixAt(fi, dummy.matrix);
          fruits.setColorAt(fi, f === 3 ? pepRed : f === 2 ? pepYellow : defaultCol);
        }
      }
    });

    [stems, branches, leaves, fruits, flowers].filter(Boolean).forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      scene.add(m);
    });
    onRegisterClick(leaves, buildZoneClickPayload('capsicum', twinData, media, isGreenhouse, phase));
    return;
  }

  // GERBERA: Dense 16-leaf golden-angle basal rosette + curved scapes + double-ring flower capitulum
  const leavesPerPlant = phase === 'seedling' ? 7 : 16;
  const bloomsPerPlant = showFruits ? 3 : showFlowers ? 2 : 0;
  const leafGeo = createCurvedLeafGeometry(0.34 * (phase === 'seedling' ? 0.55 : phase === 'vegetative' ? 0.85 : 1), 0.14);
  const stalkGeo = new THREE.CylinderGeometry(0.007, 0.011, 0.48 * growth, 6);
  const outerGeo = showFruits ? createDoubleRingFlowerGeometry(0.095, 16) : new THREE.CylinderGeometry(0.032, 0.02, 0.036, 12);
  const innerGeo = showFruits ? createDoubleRingFlowerGeometry(0.068, 12) : null;
  const discGeo = new THREE.SphereGeometry(0.028, 10, 8);

  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, count * leavesPerPlant);
  const stalks = bloomsPerPlant > 0 ? new THREE.InstancedMesh(stalkGeo, stemMat, count * bloomsPerPlant) : null;
  const outerHeads = bloomsPerPlant > 0 ? new THREE.InstancedMesh(
    outerGeo,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.36, side: THREE.DoubleSide }),
    count * bloomsPerPlant
  ) : null;
  const innerHeads = innerGeo && bloomsPerPlant > 0 ? new THREE.InstancedMesh(
    innerGeo,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.36, side: THREE.DoubleSide }),
    count * bloomsPerPlant
  ) : null;
  const discs = showFruits && bloomsPerPlant > 0 ? new THREE.InstancedMesh(
    discGeo,
    new THREE.MeshStandardMaterial({ color: 0x422a16, roughness: 0.82 }),
    count * bloomsPerPlant
  ) : null;

  leaves.castShadow = true;
  if (stalks) stalks.castShadow = true;

  const colRuby = new THREE.Color(0xd92638);
  const colPink = new THREE.Color(0xec4899);
  const colYellow = new THREE.Color(0xfacc15);
  const colOrange = new THREE.Color(0xea580c);

  positions.forEach((p, idx) => {
    const yaw = jitter(idx, 2) * Math.PI * 2;
    const fx = Math.min(1, Math.max(0, (p.x + 16) / 32));
    const fz = Math.min(1, Math.max(0, (p.z + 11) / 22));
    const hmCol = showHeatmap ? heatColor(sampleHeatGrid(heatGrid, fx, fz)) : new THREE.Color(0xffffff);

    for (let l = 0; l < leavesPerPlant; l++) {
      const la = yaw + l * 2.39996;
      const elev = -0.28 + (l % 4) * 0.14;
      dummy.position.set(p.x, p.yBase + 0.03 + (l % 4) * 0.012, p.z);
      dummy.rotation.set(elev, la, 0);
      const ls = 0.84 + jitter(idx, 30 + l) * 0.34;
      dummy.scale.set(ls, ls, ls);
      dummy.updateMatrix();
      const li = idx * leavesPerPlant + l;
      leaves.setMatrixAt(li, dummy.matrix);
      leaves.setColorAt(li, hmCol);
    }

    if (stalks && outerHeads) {
      for (let b = 0; b < bloomsPerPlant; b++) {
        const ba = yaw + b * 2.15;
        const bh = (0.38 + jitter(idx, 50 + b) * 0.14) * growth;
        const bx = p.x + Math.cos(ba) * 0.06;
        const bz = p.z + Math.sin(ba) * 0.06;

        dummy.position.set(bx, p.yBase + bh / 2, bz);
        dummy.rotation.set((jitter(idx, 60 + b) - 0.5) * 0.12, ba, (jitter(idx, 70 + b) - 0.5) * 0.12);
        dummy.scale.set(1, bh / (0.48 * growth), 1);
        dummy.updateMatrix();
        const bi = idx * bloomsPerPlant + b;
        stalks.setMatrixAt(bi, dummy.matrix);

        dummy.position.set(bx, p.yBase + bh, bz);
        dummy.rotation.set(0.16 * Math.sin(ba), ba, -0.16 * Math.cos(ba));
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        outerHeads.setMatrixAt(bi, dummy.matrix);

        const bloomCol =
          twinData?.flower_color === 'red' && b < 2
            ? colRuby
            : b === 0
            ? colRuby
            : b === 1
            ? colPink
            : idx % 2 === 0
            ? colYellow
            : colOrange;
        outerHeads.setColorAt(bi, bloomCol);

        if (innerHeads) {
          dummy.position.set(bx, p.yBase + bh + 0.008, bz);
          dummy.rotation.set(0.16 * Math.sin(ba), ba + 0.22, -0.16 * Math.cos(ba));
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          innerHeads.setMatrixAt(bi, dummy.matrix);
          innerHeads.setColorAt(bi, bloomCol.clone().lerp(new THREE.Color(0xffffff), 0.18));
        }

        if (discs) {
          dummy.position.set(bx, p.yBase + bh + 0.015, bz);
          dummy.scale.set(1, 0.55, 1);
          dummy.updateMatrix();
          discs.setMatrixAt(bi, dummy.matrix);
        }
      }
    }
  });

  [leaves, stalks, outerHeads, innerHeads, discs].filter(Boolean).forEach((m) => {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    scene.add(m);
  });
  onRegisterClick(leaves, buildZoneClickPayload('gerbera', twinData, media, isGreenhouse, phase));
}

function buildZoneClickPayload(crop, twinData, media, isGreenhouse, phase) {
  const yf = twinData?.yield_forecast?.prediction || {};
  const mediaLabel =
    media === 'cocopeat'
      ? 'Cocopeat-Perlite (70:30) Substrate Troughs + Drain Return'
      : isGreenhouse
      ? 'Porous Raised Soil/Cocopeat Beds + Drip Laterals'
      : 'Open-Field Raised Loam Ridges + Drip Laterals';
  return {
    category: 'Crop Cultivation Zone',
    title: `${crop.toUpperCase()} Zone (${twinData?.cultivar || ''})`,
    status: (twinData?.alerts || []).some((a) => a.level === 'high') ? 'ALERT' : 'OPTIMAL',
    hardware: mediaLabel,
    data_source: 'Simulated telemetry (local engine)',
    metrics: [
      { label: 'Growth Stage', value: phase || twinData?.stage || '--', unit: `DAT ${twinData?.dat ?? '--'}` },
      { label: 'Air Temp', value: twinData?.air_temp_c, unit: '°C' },
      { label: 'Root VWC', value: twinData?.soil_vwc, unit: 'm³/m³' },
      { label: 'Root EC / pH', value: `${twinData?.root_ec_ds_m ?? '--'} / ${twinData?.root_ph ?? '--'}`, unit: 'dS/m' },
      { label: 'AI Yield Forecast', value: yf.predicted_yield, unit: yf.unit || '' },
    ],
  };
}

/** Natural multi-branching windbreak tree with layered varied foliage tones. */
export function buildRealisticTree(x, z, scale = 1.0, leafTex) {
  const grp = new THREE.Group();
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.92 });
  const greens = [0x3d6d34, 0x4b7e3c, 0x2f5a29];

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13 * scale, 0.22 * scale, 2.1 * scale, 7), barkMat);
  trunk.position.y = 1.05 * scale;
  trunk.castShadow = true;
  grp.add(trunk);

  const branchAngles = [0.2, 1.5, 2.9, 4.3, 5.4];
  branchAngles.forEach((a, i) => {
    const len = (1.1 + (i % 2) * 0.35) * scale;
    const br = new THREE.Mesh(new THREE.CylinderGeometry(0.045 * scale, 0.095 * scale, len, 5), barkMat);
    br.position.set(Math.cos(a) * 0.32 * scale, (1.85 + (i % 2) * 0.25) * scale, Math.sin(a) * 0.32 * scale);
    br.rotation.z = -Math.cos(a) * 0.65;
    br.rotation.x = Math.sin(a) * 0.65;
    grp.add(br);

    const foliageMat = new THREE.MeshStandardMaterial({
      map: leafTex,
      color: greens[i % greens.length],
      roughness: 0.85,
      side: THREE.DoubleSide,
    });
    for (let c = 0; c < 3; c++) {
      const cl = new THREE.Mesh(new THREE.IcosahedronGeometry((0.68 - c * 0.12) * scale, 1), foliageMat);
      cl.scale.set(1.25, 0.65, 1.15);
      cl.position.set(
        Math.cos(a + c * 0.3) * (0.62 + c * 0.2) * scale,
        (2.35 + (i % 2) * 0.32 + c * 0.22) * scale,
        Math.sin(a + c * 0.3) * (0.62 + c * 0.2) * scale
      );
      cl.castShadow = true;
      grp.add(cl);
    }
  });

  grp.position.set(x, 0, z);
  return grp;
}
