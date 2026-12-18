import * as THREE from 'three';
import { buildCropZone, buildRealisticTree } from './crops';
import { addConnectedLine, buildWeatherStation } from './infrastructure';
import { buildIotDevices } from './iotDevices';
import {
  createLeafTextureSet,
  createOpenFieldTerrainTexture,
  createSoilTexture,
  createSolarCellTexture,
  openFieldPlateauHeight,
} from './materials';

/**
 * Seamless Precision Open-Field Agricultural Farmstead:
 * - Laser-graded farmstead plateau smoothly blending into rolling green pasture hills (no clipped paths!)
 * - Post-and-wire perimeter boundary fence, farm lanes, & natural windbreak shelterbelt trees
 * - HDPE-lined Rainwater Farm Pond feeding Glass-Cylinder Raw/Nutrient Tank Skid + Solar PV array
 * - Bright Galvanized + Forest-Green Grading & Harvest Crate Shelter
 * - Bamboo + GI-Wire Trellised Tomato/Capsicum Ridges, Multi-Petal Gerbera Beds, Brass Sprinklers, & UAV Drone
 */
export function buildOpenFieldSite({
  scene,
  twin,
  unifiedData,
  viewMode,
  heatGrid,
  showHeatmap,
  stageOverride = 'auto',
  triggers = {},
  spinningParts,
  camHeads,
  flowPaths,
  droneObjects = [],
  onRegisterClick,
}) {
  const leafTex = createLeafTextureSet();
  const terrainTex = createOpenFieldTerrainTexture();
  const redBedTex = createSoilTexture(6, 2, 'red');
  const solarTex = createSolarCellTexture();

  // Seamless terrain mesh: level cultivated farmstead inside, gentle rolling hills outside
  const terrainGeo = new THREE.PlaneGeometry(115, 95, 64, 52);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    posAttr.setY(i, openFieldPlateauHeight(x, z));
  }
  terrainGeo.computeVertexNormals();

  const terrain = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshStandardMaterial({ map: terrainTex, roughness: 0.94, metalness: 0.0 })
  );
  terrain.receiveShadow = true;
  scene.add(terrain);

  const giMat = new THREE.MeshStandardMaterial({ color: 0xc9d3dc, metalness: 0.62, roughness: 0.28 });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x71573f, roughness: 0.9 });
  const wireMat = new THREE.MeshStandardMaterial({ color: 0xb8c4cf, metalness: 0.6 });

  // Clean level compacted limestone farm lanes (zero terrain clipping!)
  const pathMat = new THREE.MeshStandardMaterial({ color: 0xd6cfc2, roughness: 0.90 });
  for (const px of [-6.0, 6.0]) {
    const path = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.05, 20.5), pathMat);
    path.position.set(px, 0.025, 0.6);
    path.receiveShadow = true;
    scene.add(path);
  }
  const mainTrack = new THREE.Mesh(new THREE.BoxGeometry(38.5, 0.05, 2.3), pathMat);
  mainTrack.position.set(0, 0.025, -10.8);
  mainTrack.receiveShadow = true;
  scene.add(mainTrack);

  // Farm Perimeter Post-and-Wire Fence cleanly following terrain elevation
  const addFenceRun = (x0, z0, x1, z1, steps) => {
    for (let s = 0; s <= steps; s++) {
      const fx = x0 + ((x1 - x0) * s) / steps;
      const fz = z0 + ((z1 - z0) * s) / steps;
      const fy = openFieldPlateauHeight(fx, fz);
      const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.15, 6), postMat);
      fp.position.set(fx, fy + 0.55, fz);
      fp.castShadow = true;
      scene.add(fp);
    }
    const len = Math.hypot(x1 - x0, z1 - z0);
    const ang = Math.atan2(x1 - x0, z1 - z0);
    for (const wy of [0.45, 0.88]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, len, 5), wireMat);
      rail.rotation.x = Math.PI / 2;
      rail.rotation.z = -ang;
      rail.position.set((x0 + x1) / 2, wy + 0.05, (z0 + z1) / 2);
      scene.add(rail);
    }
  };
  addFenceRun(-21.5, -18.5, 21.5, -18.5, 11);
  addFenceRun(-21.5, 13.5, 21.5, 13.5, 11);
  addFenceRun(-21.5, -18.5, -21.5, 13.5, 8);
  addFenceRun(21.5, -18.5, 21.5, 13.5, 8);

  // Perimeter windbreak trees seated on plateau elevation
  for (let tx = -24; tx <= 24; tx += 7.5) {
    const ty = openFieldPlateauHeight(tx, -21.0);
    const tr = buildRealisticTree(tx, -21.0, 1.05 + (Math.abs(tx) % 3) * 0.14, leafTex);
    tr.position.y = ty;
    scene.add(tr);
  }
  for (let tz = -14; tz <= 12; tz += 8.5) {
    const ty = openFieldPlateauHeight(-25.5, tz);
    const tr = buildRealisticTree(-25.5, tz, 0.96, leafTex);
    tr.position.y = ty;
    scene.add(tr);
  }

  // Lined Geomembrane Rainwater Farm Pond (North-West)
  const bund = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.42, 5.2), new THREE.MeshStandardMaterial({ color: 0x73614d, roughness: 0.94 }));
  bund.position.set(-18.8, 0.16, -14.4);
  bund.receiveShadow = true;
  const pondLiner = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.46, 4.0), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 }));
  pondLiner.position.set(-18.8, 0.17, -14.4);
  const pondWater = new THREE.Mesh(
    new THREE.PlaneGeometry(5.3, 3.7),
    new THREE.MeshPhysicalMaterial({ color: 0x0284c7, roughness: 0.10, metalness: 0.12, clearcoat: 0.95 })
  );
  pondWater.rotation.x = -Math.PI / 2;
  pondWater.position.set(-18.8, 0.41, -14.4);
  scene.add(bund, pondLiner, pondWater);
  addConnectedLine({ scene, points: [[-16.2, 0.36, -14.4], [-13.6, 0.42, -14.4]], color: 0x0284c7, radius: 0.044, pulseCount: 4, speed: 0.25, flowPaths });
  onRegisterClick(pondWater, {
    category: 'Water Harvesting',
    title: 'HDPE-Lined Rainwater Farm Pond (120,000 L)',
    status: 'RECHARGED (SIMULATED)',
    hardware: '500-Micron Geomembrane Pond + Silt Trap + Suction Intake',
    data_source: 'Simulated telemetry',
    metrics: [
      { label: 'Pond Depth', value: '2.4', unit: 'm' },
      { label: 'Daily ETo Ref', value: twin.irrigation?.gross_l_reference ?? '--', unit: 'L/day' },
    ],
  });

  // Open-Field Glass-Cylinder Tank Skid, Disc Filters & Pump
  const skidPad = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.14, 4.4), new THREE.MeshStandardMaterial({ color: 0xe6eaee, roughness: 0.84 }));
  skidPad.position.set(-10.2, 0.07, -14.4);
  skidPad.receiveShadow = true;
  scene.add(skidPad);

  const glassShellMat = new THREE.MeshPhysicalMaterial({ color: 0xe6f4fa, transparent: true, opacity: 0.28, roughness: 0.06, clearcoat: 1.0, depthWrite: false });
  [
    { x: -13.4, r: 0.88, h: 2.1, col: 0x0ea5e9, fill: 0.84, title: 'Open-Field Borewell / Pond Reservoir (5,000 L)' },
    { x: -11.0, r: 0.44, h: 1.45, col: 0x10b981, fill: 0.80, title: 'Field Stock Tank A' },
    { x: -9.7, r: 0.44, h: 1.45, col: 0x3b82f6, fill: 0.76, title: 'Field Stock Tank B' },
  ].forEach((tk) => {
    const liqH = (tk.h - 0.15) * tk.fill;
    const liq = new THREE.Mesh(
      new THREE.CylinderGeometry(tk.r * 0.90, tk.r * 0.90, liqH, 18),
      new THREE.MeshPhysicalMaterial({ color: tk.col, transparent: true, opacity: 0.84, roughness: 0.15 })
    );
    liq.position.set(tk.x, 0.15 + liqH / 2, -14.4);
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(tk.r, tk.r, tk.h, 22), glassShellMat);
    shell.position.set(tk.x, 0.14 + tk.h / 2, -14.4);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(tk.r * 0.95, tk.r * 0.95, 0.06, 18), giMat);
    lid.position.set(tk.x, 0.14 + tk.h, -14.4);
    scene.add(liq, shell, lid);
    onRegisterClick(shell, {
      category: 'Water Storage',
      title: tk.title,
      status: 'ONLINE (SIMULATED)',
      hardware: 'Translucent Storage Cylinder + Disc Filtration Skid',
      data_source: 'Simulated telemetry',
      metrics: [
        { label: 'FAO-56 ETo Ref', value: twin.irrigation?.gross_l_reference ?? '--', unit: 'L/day' },
        { label: 'Water Stress Ks', value: twin.irrigation?.water_stress_ks ?? '--', unit: '0–1' },
      ],
    });
  });

  const filterUnit = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.0, 12), giMat);
  filterUnit.position.set(-8.1, 0.65, -14.4);
  const pumpUnit = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.7, 0.55), new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.45 }));
  pumpUnit.position.set(-6.7, 0.50, -14.4);
  scene.add(filterUnit, pumpUnit);

  // Solar PV Pump Array with Silicon Wafer Grid
  for (let s = 0; s < 3; s++) {
    const pvFrame = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.05, 1.6), giMat);
    pvFrame.position.set(-2.5 + s * 2.6, 1.54, -14.5);
    pvFrame.rotation.x = 0.42;
    const pv = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.06, 1.5),
      new THREE.MeshPhysicalMaterial({ map: solarTex, color: 0xffffff, metalness: 0.32, roughness: 0.15, clearcoat: 0.85 })
    );
    pv.position.set(-2.5 + s * 2.6, 1.56, -14.5);
    pv.rotation.x = 0.42;
    pv.castShadow = true;
    const pvPost = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.5, 6), giMat);
    pvPost.position.set(-2.5 + s * 2.6, 0.75, -14.5);
    scene.add(pvFrame, pv, pvPost);
    onRegisterClick(pv, {
      category: 'Solar Energy',
      title: `Open-Field Solar Irrigation PV #${s + 1}`,
      status: 'GENERATING (SIMULATED)',
      hardware: '3 kWp Monocrystalline Solar Pump Array + VFD Controller',
      data_source: 'Simulated telemetry',
      metrics: [{ label: 'Solar Rad', value: twin.solar_radiation_w_m2 ?? 620, unit: 'W/m²' }],
    });
  }

  // Bright Galvanized + Deep Forest-Green Field Grading & Harvest Canopy (North-East)
  const shedPad = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.12, 4.4), new THREE.MeshStandardMaterial({ color: 0xe6eaee, roughness: 0.86 }));
  shedPad.position.set(11.5, 0.06, -14.4);
  shedPad.receiveShadow = true;
  scene.add(shedPad);
  for (const sx of [8.2, 14.8]) {
    for (const sz of [-16.3, -12.5]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.7, 8), giMat);
      col.position.set(sx, 1.4, sz);
      col.castShadow = true;
      scene.add(col);
    }
  }
  const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.09, 4.8), new THREE.MeshStandardMaterial({ color: 0x234b37, roughness: 0.42 }));
  shedRoof.position.set(11.5, 2.8, -14.4);
  shedRoof.rotation.x = 0.08;
  shedRoof.castShadow = true;
  scene.add(shedRoof);
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x2e6f40, roughness: 0.65 });
  for (let c = 0; c < 4; c++) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.35, 0.44), crateMat);
    crate.position.set(9.8 + (c % 2) * 0.72, 0.30 + Math.floor(c / 2) * 0.36, -14.4);
    crate.castShadow = true;
    scene.add(crate);
  }
  onRegisterClick(shedRoof, {
    category: 'Post-Harvest Staging',
    title: 'Field Grading & Crate Shade Canopy',
    status: 'OPERATIONAL',
    hardware: 'Galvanized Field Grading Canopy + Ventilated Harvest Crates',
    data_source: 'Facility layout',
    metrics: [
      { label: 'Capacity', value: '48', unit: 'crates/batch' },
      { label: 'Shade Temp', value: twin.air_temp_c ? (twin.air_temp_c - 2.1).toFixed(1) : '--', unit: '°C' },
    ],
  });

  // PVC Main & Sub-main Header + Drip Pipeline
  addConnectedLine({ scene, points: [[-13.4, 0.36, -13.3], [-8.1, 0.35, -13.3], [-8.1, 0.2, -9.0]], color: 0x0284c7, radius: 0.045, pulseCount: 4, speed: 0.25, flowPaths });
  addConnectedLine({ scene, points: [[-8.1, 0.2, -9.0], [-12.0, 0.22, -8.5], [12.0, 0.22, -8.5]], color: 0x0d9488, radius: 0.040, pulseCount: 8, speed: 0.25, flowPaths });
  addConnectedLine({ scene, points: [[-2.0, 1.2, -13.8], [-6.7, 0.75, -14.2]], color: 0xd97706, radius: 0.026, pulseCount: 4, speed: 0.32, flowPaths });

  // Open-Field Automated Weather Station (AWS)
  buildWeatherStation({ scene, twin, pos: [-19.5, 0, 9.5], spinningParts, onRegisterClick });

  // Raised soil ridges on laser-graded plot plateau
  const cropsData = unifiedData?.crops || {};
  const ridgeMat = new THREE.MeshStandardMaterial({ map: redBedTex, roughness: 0.94 });
  const mulchMat = new THREE.MeshStandardMaterial({ color: 0x262f3b, roughness: 0.42, metalness: 0.14 });
  const dripMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });
  const emitterMat = new THREE.MeshStandardMaterial({ color: triggers.irrigationOpen ? 0x0ea5e9 : 0x0284c7, roughness: 0.3 });
  const valveMat = new THREE.MeshStandardMaterial({ color: triggers.irrigationOpen ? 0x2e6f40 : 0xb83a3a });

  const buildFieldRidges = (xCenters, zStart, zEnd, plantStep, useMulch, trellisH = 0) => {
    const list = [];
    const len = zEnd - zStart;
    const zMid = (zStart + zEnd) / 2;
    const bambooMat = new THREE.MeshStandardMaterial({ color: 0xa28758, roughness: 0.85 });
    xCenters.forEach((x) => {
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.22, len), ridgeMat);
      ridge.position.set(x, 0.11, zMid);
      ridge.receiveShadow = true;
      ridge.castShadow = true;
      scene.add(ridge);

      for (const sx of [-0.47, 0.47]) {
        const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, len), ridgeMat);
        shoulder.position.set(x + sx, 0.05, zMid);
        shoulder.rotation.z = sx < 0 ? 0.55 : -0.55;
        scene.add(shoulder);
      }

      if (trellisH > 0) {
        for (const tz of [zStart + 0.2, zStart + len * 0.34, zStart + len * 0.67, zEnd - 0.2]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.030, trellisH, 6), bambooMat);
          post.position.set(x, trellisH / 2 + 0.18, tz);
          post.castShadow = true;
          scene.add(post);
        }
        const topWire = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, len, 5), wireMat);
        topWire.rotation.x = Math.PI / 2;
        topWire.position.set(x, trellisH + 0.14, zMid);
        scene.add(topWire);
      }

      const valve = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), valveMat);
      valve.position.set(x, 0.24, zStart - 0.35);
      scene.add(valve);

      if (useMulch) {
        const mulch = new THREE.Mesh(new THREE.BoxGeometry(0.87, 0.02, len + 0.02), mulchMat);
        mulch.position.set(x, 0.225, zMid);
        scene.add(mulch);
      }
      for (const dx of [-0.14, 0.14]) {
        const drip = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, len, 6), dripMat);
        drip.rotation.x = Math.PI / 2;
        drip.position.set(x + dx, 0.24, zMid);
        scene.add(drip);
      }

      const n = Math.floor((len - 0.8) / plantStep);
      for (let i = 0; i < n; i++) {
        const z = zStart + 0.45 + i * plantStep;
        const px = x + (i % 2 === 0 ? -0.14 : 0.14);
        list.push({ x: px, yBase: 0.22, z });
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.004, 0.09, 5), emitterMat);
        stake.position.set(px + 0.04, 0.26, z);
        scene.add(stake);
      }
    });
    return list;
  };

  const placements = [];
  if (viewMode === 'unified') {
    const tPos = buildFieldRidges([-15.5, -13.1, -10.7, -8.3], -7.5, 9.5, 0.65, true, 1.55);
    buildCropZone({ scene, crop: 'tomato', twinData: cropsData.tomato || twin, positions: tPos, leafTex, isGreenhouse: false, media: 'soil', showHeatmap, heatGrid, stageOverride, onRegisterClick });
    placements.push({ crop: 'tomato', x: -11.9, yBase: 0.22, z: 1.0 });

    const cPos = buildFieldRidges([-3.6, -1.2, 1.2, 3.6], -7.5, 9.5, 0.60, true, 0.9);
    buildCropZone({ scene, crop: 'capsicum', twinData: cropsData.capsicum || twin, positions: cPos, leafTex, isGreenhouse: false, media: 'soil', showHeatmap, heatGrid, stageOverride, onRegisterClick });
    placements.push({ crop: 'capsicum', x: 0.0, yBase: 0.22, z: 1.0 });

    const gPos = buildFieldRidges([8.3, 10.7, 13.1, 15.5], -7.5, 9.5, 0.50, false, 0);
    buildCropZone({ scene, crop: 'gerbera', twinData: cropsData.gerbera || twin, positions: gPos, leafTex, isGreenhouse: false, media: 'soil', showHeatmap, heatGrid, stageOverride, onRegisterClick });
    placements.push({ crop: 'gerbera', x: 11.9, yBase: 0.22, z: 1.0 });
  } else {
    const th = twin.crop === 'tomato' ? 1.55 : twin.crop === 'capsicum' ? 0.9 : 0;
    const pos = buildFieldRidges([-12.5, -9.5, -6.5, -3.5, -0.5, 2.5, 5.5, 8.5, 11.5], -7.5, 9.5, 0.60, twin.crop !== 'gerbera', th);
    buildCropZone({ scene, crop: twin.crop, twinData: twin, positions: pos, leafTex, isGreenhouse: false, media: 'soil', showHeatmap, heatGrid, stageOverride, onRegisterClick });
    placements.push({ crop: twin.crop, x: 0.0, yBase: 0.22, z: 1.0 });
  }

  // Impact Micro-Sprinkler Risers along gravel walkways
  const sprinklerMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.6, roughness: 0.35 });
  [[-6.0, -3.5], [-6.0, 4.5], [6.0, -3.5], [6.0, 4.5]].forEach(([sx, sz], idx) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 1.05, 8), giMat);
    pole.position.set(sx, 0.525, sz);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.02, 0.09, 8), sprinklerMat);
    nozzle.position.set(sx, 1.08, sz);
    scene.add(pole, nozzle);
    if (triggers.irrigationOpen) {
      const arc = new THREE.Mesh(
        new THREE.RingGeometry(0.35, 1.35, 24),
        new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.22, side: THREE.DoubleSide })
      );
      arc.rotation.x = -Math.PI / 2;
      arc.position.set(sx, 1.02, sz);
      scene.add(arc);
    }
    onRegisterClick(nozzle, {
      category: 'Sprinkler Irrigation',
      title: `Field Impact Micro-Sprinkler #${idx + 1}`,
      status: triggers.irrigationOpen ? 'SPRAYING (TRIGGERED)' : 'STANDBY',
      hardware: 'Brass Impact Nozzle on 1.05m Galvanized Riser',
      data_source: 'Simulated telemetry',
      metrics: [
        { label: 'Line Pressure', value: triggers.irrigationOpen ? '2.4' : '0.0', unit: 'bar' },
        { label: 'Flow Rate', value: triggers.irrigationOpen ? '420' : '0', unit: 'L/h' },
      ],
    });
  });

  // Agricultural Multispectral Monitoring Drone
  const drone = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.36), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35 }));
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 12), new THREE.MeshStandardMaterial({ color: 0x234b37, metalness: 0.5 }));
  pod.position.y = -0.11;
  drone.add(body, pod);
  [[-0.36, -0.3], [0.36, -0.3], [-0.36, 0.3], [0.36, 0.3]].forEach(([ax, az]) => {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.52, 6), giMat);
    arm.rotation.z = Math.PI / 2;
    arm.rotation.y = Math.atan2(az, ax);
    arm.position.set(ax * 0.5, 0.02, az * 0.5);
    const rotor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.01, 0.045), new THREE.MeshStandardMaterial({ color: 0x78977a }));
    rotor.position.set(ax, 0.07, az);
    drone.add(arm, rotor);
    spinningParts.push({ mesh: rotor, axis: 'y', speed: 0.48 });
  });
  drone.position.set(0, 6.2, 1.0);
  scene.add(drone);
  droneObjects.push(drone);
  onRegisterClick(drone, {
    category: 'Drone Monitoring',
    title: 'UAV Multispectral Scouting Drone (Simulated)',
    status: 'RECONNAISSANCE ACTIVE',
    hardware: 'Quadcopter + 5-Band Multispectral Sensor (NDVI / NDRE / EVI)',
    data_source: 'Simulated example (no live UAV link)',
    metrics: [
      { label: 'Mean NDVI', value: '0.76', unit: '0–1' },
      { label: 'Mean NDRE', value: '0.44', unit: '0–1' },
      { label: 'Altitude', value: '6.2', unit: 'm AGL' },
    ],
  });

  buildIotDevices({ scene, twin, placements, isGreenhouse: false, camHeads, onRegisterClick });

  return () => {
    leafTex.dispose();
    terrainTex.dispose();
    redBedTex.dispose();
    solarTex.dispose();
  };
}
