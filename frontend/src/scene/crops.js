import * as THREE from 'three';
import { createCurvedLeafGeometry, heatColor, sampleHeatGrid } from './materials';

/**
 * Render botanically distinct, non-uniformly varied Tomato, Capsicum, or Gerbera rows
 * using instanced curved leaves, stems, fruits/flowers, and optional heatmap coloring.
 */
export function buildCropZone({
  scene,
  crop,
  twinData,
  positions, // array of { x, yBase, z, rowLen }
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

  const growth = phase === 'seedling' ? 0.30 : phase === 'vegetative' ? 0.64 : phase === 'flowering' ? 0.88 : 1.05;
  const showFlowers = phase === 'flowering' || phase === 'fruiting';
  const showFruits = phase === 'fruiting';

  const leafMat = new THREE.MeshStandardMaterial({
    map: leafTex,
    color: 0xffffff,
    roughness: 0.52,
    metalness: 0.03,
    side: THREE.DoubleSide,
  });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x3b6a2c, roughness: 0.72 });
  const dummy = new THREE.Object3D();

  // Deterministic pseudo-random per plant for natural height/orientation variation
  const jitter = (i, k) => {
    const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
    return s - Math.floor(s);
  };

  if (crop === 'tomato') {
    const leavesPerPlant = phase === 'seedling' ? 4 : 10;
    const fruitsPerPlant = showFruits ? 5 : 0;
    const flowersPerPlant = showFlowers ? 4 : 0;
    const stemGeo = new THREE.CylinderGeometry(0.015, 0.024, 1.85 * growth, 6);
    const leafGeo = createCurvedLeafGeometry(0.32 * (phase === 'seedling' ? 0.6 : 1), 0.13);
    const fruitGeo = new THREE.SphereGeometry(0.044, 10, 8);
    const flowerGeo = new THREE.OctahedronGeometry(0.022, 0);
    const twineGeo = new THREE.CylinderGeometry(0.0025, 0.0025, isGreenhouse ? 3.8 : 1.9, 5);

    const stems = new THREE.InstancedMesh(stemGeo, stemMat, count);
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, count * leavesPerPlant);
    const fruits = fruitsPerPlant > 0 ? new THREE.InstancedMesh(
      fruitGeo,
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.18, clearcoat: 0.6 }),
      count * fruitsPerPlant
    ) : null;
    const flowers = flowersPerPlant > 0 ? new THREE.InstancedMesh(
      flowerGeo,
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 }),
      count * flowersPerPlant
    ) : null;
    const twines = new THREE.InstancedMesh(
      twineGeo,
      new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.8 }),
      count
    );

    stems.castShadow = true;
    leaves.castShadow = true;

    const colRipe = new THREE.Color(0xd92626);
    const colTurn = new THREE.Color(0xf97316);
    const colGreen = new THREE.Color(0x65a30d);

    positions.forEach((p, idx) => {
      const hVar = 0.86 + jitter(idx, 1) * 0.28;
      const h = 1.85 * growth * hVar;
      const yaw = jitter(idx, 2) * Math.PI * 2;

      dummy.position.set(p.x, p.yBase + h / 2, p.z);
      dummy.rotation.set((jitter(idx, 3) - 0.5) * 0.06, yaw, (jitter(idx, 4) - 0.5) * 0.06);
      dummy.scale.set(1, hVar, 1);
      dummy.updateMatrix();
      stems.setMatrixAt(idx, dummy.matrix);

      // Trellis twine / open-field bamboo stake
      dummy.position.set(p.x, p.yBase + (isGreenhouse ? 1.9 : 0.95), p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      twines.setMatrixAt(idx, dummy.matrix);

      const fx = Math.min(1, Math.max(0, (p.x + 16) / 32));
      const fz = Math.min(1, Math.max(0, (p.z + 11) / 22));
      const hmCol = showHeatmap ? heatColor(sampleHeatGrid(heatGrid, fx, fz)) : new THREE.Color(0xffffff);

      for (let l = 0; l < leavesPerPlant; l++) {
        const ly = p.yBase + 0.16 + (l / leavesPerPlant) * (h * 0.82);
        const la = yaw + l * 2.399;
        dummy.position.set(p.x + Math.cos(la) * 0.02, ly, p.z + Math.sin(la) * 0.02);
        dummy.rotation.set(-0.18 + (l % 2) * 0.14, la, 0);
        const ls = 0.85 + jitter(idx, 10 + l) * 0.35;
        dummy.scale.set(ls, ls, ls);
        dummy.updateMatrix();
        const li = idx * leavesPerPlant + l;
        leaves.setMatrixAt(li, dummy.matrix);
        leaves.setColorAt(li, hmCol);
      }

      if (flowers) {
        for (let fl = 0; fl < flowersPerPlant; fl++) {
          const fy = p.yBase + h * (0.52 + fl * 0.11);
          const fa = yaw + fl * 1.9;
          dummy.position.set(p.x + Math.cos(fa) * 0.08, fy, p.z + Math.sin(fa) * 0.08);
          dummy.rotation.set(0, fa, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          flowers.setMatrixAt(idx * flowersPerPlant + fl, dummy.matrix);
        }
      }

      if (fruits) {
        for (let f = 0; f < fruitsPerPlant; f++) {
          const fy = p.yBase + 0.28 + (f % 3) * (h * 0.24) + (f >= 3 ? 0.05 : 0);
          const fa = yaw + f * 1.65;
          dummy.position.set(p.x + Math.cos(fa) * 0.09, fy, p.z + Math.sin(fa) * 0.09);
          dummy.rotation.set(0, fa, 0);
          dummy.scale.set(1.05, 0.9, 1.05);
          dummy.updateMatrix();
          const fi = idx * fruitsPerPlant + f;
          fruits.setMatrixAt(fi, dummy.matrix);
          fruits.setColorAt(fi, f % 3 === 0 ? colRipe : f % 3 === 1 ? colTurn : colGreen);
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
    const leavesPerPlant = phase === 'seedling' ? 5 : 11;
    const fruitsPerPlant = showFruits ? 3 : 0;
    const flowersPerPlant = showFlowers ? 3 : 0;
    const stemGeo = new THREE.CylinderGeometry(0.014, 0.022, 0.92 * growth, 6);
    const leafGeo = createCurvedLeafGeometry(0.27 * (phase === 'seedling' ? 0.6 : 1), 0.145);
    const fruitGeo = new THREE.CylinderGeometry(0.038, 0.034, 0.088, 6);
    const flowerGeo = new THREE.OctahedronGeometry(0.02, 0);

    const stems = new THREE.InstancedMesh(stemGeo, stemMat, count);
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, count * leavesPerPlant);
    const fruits = fruitsPerPlant > 0 ? new THREE.InstancedMesh(
      fruitGeo,
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.14, clearcoat: 0.72 }),
      count * fruitsPerPlant
    ) : null;
    const flowers = flowersPerPlant > 0 ? new THREE.InstancedMesh(
      flowerGeo,
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 }),
      count * flowersPerPlant
    ) : null;

    stems.castShadow = true;
    leaves.castShadow = true;

    const pepGreen = new THREE.Color(0x16a34a);
    const pepYellow = new THREE.Color(0xeab308);
    const pepRed = new THREE.Color(0xdc2626);
    const defaultCol = twinData?.cultivar?.toLowerCase().includes('yellow')
      ? pepYellow
      : twinData?.cultivar?.toLowerCase().includes('red')
      ? pepRed
      : pepGreen;

    positions.forEach((p, idx) => {
      const hVar = 0.85 + jitter(idx, 1) * 0.25;
      const h = 0.92 * growth * hVar;
      const yaw = jitter(idx, 2) * Math.PI * 2;

      dummy.position.set(p.x, p.yBase + h / 2, p.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, hVar, 1);
      dummy.updateMatrix();
      stems.setMatrixAt(idx, dummy.matrix);

      const fx = Math.min(1, Math.max(0, (p.x + 16) / 32));
      const fz = Math.min(1, Math.max(0, (p.z + 11) / 22));
      const hmCol = showHeatmap ? heatColor(sampleHeatGrid(heatGrid, fx, fz)) : new THREE.Color(0xffffff);

      for (let l = 0; l < leavesPerPlant; l++) {
        const ly = p.yBase + 0.14 + (l / leavesPerPlant) * (h * 0.78);
        const la = yaw + l * 2.1;
        dummy.position.set(p.x + Math.cos(la) * 0.04, ly, p.z + Math.sin(la) * 0.04);
        dummy.rotation.set(-0.2 + (l % 3) * 0.14, la, 0);
        const ls = 0.85 + jitter(idx, 20 + l) * 0.3;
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
          dummy.position.set(p.x + Math.cos(fa) * 0.075, fy, p.z + Math.sin(fa) * 0.075);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          flowers.setMatrixAt(idx * flowersPerPlant + fl, dummy.matrix);
        }
      }

      if (fruits) {
        for (let f = 0; f < fruitsPerPlant; f++) {
          const fy = p.yBase + h * (0.42 + f * 0.16);
          const fa = yaw + f * 2.09;
          dummy.position.set(p.x + Math.cos(fa) * 0.085, fy, p.z + Math.sin(fa) * 0.085);
          dummy.rotation.set(0.1, fa, 0.1);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          const fi = idx * fruitsPerPlant + f;
          fruits.setMatrixAt(fi, dummy.matrix);
          fruits.setColorAt(fi, f === 2 ? pepRed : defaultCol);
        }
      }
    });

    [stems, leaves, fruits, flowers].filter(Boolean).forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      scene.add(m);
    });
    onRegisterClick(leaves, buildZoneClickPayload('capsicum', twinData, media, isGreenhouse, phase));
    return;
  }

  // GERBERA: Dense curved rosette leaves + tall upright flower stalks + buds or open blooms
  const leavesPerPlant = phase === 'seedling' ? 6 : 12;
  const bloomsPerPlant = showFruits ? 3 : showFlowers ? 2 : 0;
  const leafGeo = createCurvedLeafGeometry(0.31 * (phase === 'seedling' ? 0.55 : phase === 'vegetative' ? 0.85 : 1), 0.12);
  const stalkGeo = new THREE.CylinderGeometry(0.007, 0.01, 0.44 * growth, 6);
  const headRadius = showFruits ? 0.075 : 0.032; // smaller closed bud in flowering phase!
  const headGeo = new THREE.CylinderGeometry(headRadius, 0.022, showFruits ? 0.024 : 0.038, 14);
  const discGeo = new THREE.SphereGeometry(0.024, 8, 6);

  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, count * leavesPerPlant);
  const stalks = bloomsPerPlant > 0 ? new THREE.InstancedMesh(stalkGeo, stemMat, count * bloomsPerPlant) : null;
  const heads = bloomsPerPlant > 0 ? new THREE.InstancedMesh(
    headGeo,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42 }),
    count * bloomsPerPlant
  ) : null;
  const discs = showFruits && bloomsPerPlant > 0 ? new THREE.InstancedMesh(
    discGeo,
    new THREE.MeshStandardMaterial({ color: 0x422a16, roughness: 0.85 }),
    count * bloomsPerPlant
  ) : null;

  if (leaves) leaves.castShadow = true;
  if (stalks) stalks.castShadow = true;

  const colRuby = new THREE.Color(0xd92638);
  const colPink = new THREE.Color(0xec4899);
  const colYellow = new THREE.Color(0xeab308);
  const colOrange = new THREE.Color(0xea580c);

  positions.forEach((p, idx) => {
    const yaw = jitter(idx, 2) * Math.PI * 2;
    const fx = Math.min(1, Math.max(0, (p.x + 16) / 32));
    const fz = Math.min(1, Math.max(0, (p.z + 11) / 22));
    const hmCol = showHeatmap ? heatColor(sampleHeatGrid(heatGrid, fx, fz)) : new THREE.Color(0xffffff);

    for (let l = 0; l < leavesPerPlant; l++) {
      const la = yaw + l * 2.399;
      const elev = -0.25 + (l % 3) * 0.16;
      dummy.position.set(p.x, p.yBase + 0.03 + (l % 3) * 0.014, p.z);
      dummy.rotation.set(elev, la, 0);
      const ls = 0.82 + jitter(idx, 30 + l) * 0.34;
      dummy.scale.set(ls, ls, ls);
      dummy.updateMatrix();
      const li = idx * leavesPerPlant + l;
      leaves.setMatrixAt(li, dummy.matrix);
      leaves.setColorAt(li, hmCol);
    }

    if (stalks && heads) {
      for (let b = 0; b < bloomsPerPlant; b++) {
        const ba = yaw + b * 2.15;
        const bh = (0.36 + jitter(idx, 50 + b) * 0.14) * growth;
        const bx = p.x + Math.cos(ba) * 0.06;
        const bz = p.z + Math.sin(ba) * 0.06;

        dummy.position.set(bx, p.yBase + bh / 2, bz);
        dummy.rotation.set((jitter(idx, 60 + b) - 0.5) * 0.12, ba, (jitter(idx, 70 + b) - 0.5) * 0.12);
        dummy.scale.set(1, bh / (0.44 * growth), 1);
        dummy.updateMatrix();
        const bi = idx * bloomsPerPlant + b;
        stalks.setMatrixAt(bi, dummy.matrix);

        dummy.position.set(bx, p.yBase + bh, bz);
        dummy.rotation.set(0.18 * Math.sin(ba), ba, -0.18 * Math.cos(ba));
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        heads.setMatrixAt(bi, dummy.matrix);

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
        heads.setColorAt(bi, bloomCol);

        if (discs) {
          dummy.position.set(bx, p.yBase + bh + 0.012, bz);
          dummy.scale.set(1, 0.5, 1);
          dummy.updateMatrix();
          discs.setMatrixAt(bi, dummy.matrix);
        }
      }
    }
  });

  [leaves, stalks, heads, discs].filter(Boolean).forEach((m) => {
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
      ? 'Porous Raised Soil Beds + Drip Laterals'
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

/** Realistic multi-branching windbreak tree (NO spherical lollipop trees). */
export function buildRealisticTree(x, z, scale = 1.0, leafTex) {
  const grp = new THREE.Group();
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x56402e, roughness: 0.92 });
  const foliageMat = new THREE.MeshStandardMaterial({
    map: leafTex,
    color: 0x3a6e35,
    roughness: 0.85,
    side: THREE.DoubleSide,
  });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * scale, 0.24 * scale, 2.2 * scale, 7), barkMat);
  trunk.position.y = 1.1 * scale;
  trunk.castShadow = true;
  grp.add(trunk);

  const branchAngles = [0.2, 1.5, 2.9, 4.3, 5.4];
  branchAngles.forEach((a, i) => {
    const len = (1.1 + (i % 2) * 0.35) * scale;
    const br = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * scale, 0.1 * scale, len, 5), barkMat);
    br.position.set(Math.cos(a) * 0.35 * scale, (1.95 + (i % 2) * 0.25) * scale, Math.sin(a) * 0.35 * scale);
    br.rotation.z = -Math.cos(a) * 0.65;
    br.rotation.x = Math.sin(a) * 0.65;
    grp.add(br);

    // Layered angular foliage clusters
    for (let c = 0; c < 3; c++) {
      const cl = new THREE.Mesh(new THREE.IcosahedronGeometry((0.68 - c * 0.12) * scale, 1), foliageMat);
      cl.scale.set(1.25, 0.65, 1.15);
      cl.position.set(
        Math.cos(a + c * 0.3) * (0.65 + c * 0.2) * scale,
        (2.45 + (i % 2) * 0.35 + c * 0.22) * scale,
        Math.sin(a + c * 0.3) * (0.65 + c * 0.2) * scale
      );
      cl.castShadow = true;
      grp.add(cl);
    }
  });

  grp.position.set(x, 0, z);
  return grp;
}
