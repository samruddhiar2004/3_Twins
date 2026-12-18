import * as THREE from 'three';
import { buildCropZone, buildRealisticTree } from './crops';
import { addConnectedLine, buildWeatherStation } from './infrastructure';
import { buildIotDevices } from './iotDevices';
import { createLeafTextureSet, createSoilTexture, openFieldHeight } from './materials';

/**
 * Build realistic Open-Field Agricultural Site with contoured natural soil terrain,
 * compacted farm access tracks, perimeter shelterbelt trees, 3 crop blocks rooted in soil,
 * PVC main/sub-main drip network, solar pump & A/B skid, AWS mast, and tripod Spore Cam.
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
  const fieldSoilTex = createSoilTexture(14, 12, 'loam');
  const redBedTex = createSoilTexture(6, 2, 'red');

  // Natural contoured terrain (NO flat grid floor!)
  const terrainGeo = new THREE.PlaneGeometry(82, 70, 56, 48);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    posAttr.setY(i, openFieldHeight(x, z));
  }
  terrainGeo.computeVertexNormals();

  const terrain = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshStandardMaterial({ map: fieldSoilTex, roughness: 0.96, metalness: 0.0 })
  );
  terrain.receiveShadow = true;
  scene.add(terrain);

  // Compacted farm access paths separating the 3 plots
  const pathMat = new THREE.MeshStandardMaterial({ color: 0xc2b29b, roughness: 0.92 });
  for (const px of [-6.0, 6.0]) {
    const path = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 22), pathMat);
    path.position.set(px, openFieldHeight(px, 0) + 0.03, 0.5);
    path.receiveShadow = true;
    scene.add(path);
  }
  const mainTrack = new THREE.Mesh(new THREE.BoxGeometry(38, 0.06, 2.4), pathMat);
  mainTrack.position.set(0, 0.08, -10.8);
  mainTrack.receiveShadow = true;
  scene.add(mainTrack);

  // Perimeter windbreak trees (non-spherical multi-branching!)
  for (let tx = -24; tx <= 24; tx += 7.5) {
    scene.add(buildRealisticTree(tx, -19.5, 1.05 + (Math.abs(tx) % 3) * 0.12, leafTex));
  }
  for (let tz = -14; tz <= 14; tz += 8.0) {
    scene.add(buildRealisticTree(-26, tz, 0.95, leafTex));
  }

  // Open-Field Solar Pump, Filtration & Fertigation Skid (North-West header pad)
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.35 });
  const skidPad = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.16, 4.5), new THREE.MeshStandardMaterial({ color: 0xdbe2e8, roughness: 0.85 }));
  skidPad.position.set(-10.5, 0.12, -14.2);
  skidPad.receiveShadow = true;
  scene.add(skidPad);

  // Elevated Raw Water Tank + A/B Fertigation Tanks + Disc Filter
  const rawTank = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.95, 2.2, 20),
    new THREE.MeshPhysicalMaterial({ color: 0x0284c7, roughness: 0.28, clearcoat: 0.35 })
  );
  rawTank.position.set(-13.8, 1.3, -14.2);
  rawTank.castShadow = true;
  scene.add(rawTank);
  onRegisterClick(rawTank, {
    category: 'Water Storage',
    title: 'Open-Field Borewell / Farm Pond Reservoir (5,000 L)',
    status: 'ONLINE (SIMULATED)',
    hardware: 'Elevated Storage Tank + Solar Submersible Supply + Disc Filter',
    data_source: 'Simulated telemetry',
    metrics: [
      { label: 'FAO-56 ETo Ref', value: twin.irrigation?.gross_l_reference ?? '--', unit: 'L/day' },
      { label: 'Water Stress Ks', value: twin.irrigation?.water_stress_ks ?? '--', unit: '0–1' },
    ],
  });

  const tankA = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.5, 16), new THREE.MeshStandardMaterial({ color: 0x0d9488 }));
  tankA.position.set(-11.2, 0.95, -14.2);
  const tankB = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.5, 16), new THREE.MeshStandardMaterial({ color: 0x15803d }));
  tankB.position.set(-9.8, 0.95, -14.2);
  const filterUnit = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.0, 12), steelMat);
  filterUnit.position.set(-8.2, 0.7, -14.2);
  scene.add(tankA, tankB, filterUnit);

  // Solar PV Pump Array
  for (let s = 0; s < 3; s++) {
    const pv = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.06, 1.5),
      new THREE.MeshPhysicalMaterial({ color: 0x1e3a8a, metalness: 0.6, clearcoat: 0.7 })
    );
    pv.position.set(-2.5 + s * 2.6, 1.55, -14.5);
    pv.rotation.x = 0.42;
    pv.castShadow = true;
    scene.add(pv);
    onRegisterClick(pv, {
      category: 'Solar Energy',
      title: `Open-Field Solar Irrigation PV #${s + 1}`,
      status: 'GENERATING (SIMULATED)',
      hardware: '3 kWp Solar Pump Array + VFD Pump Controller',
      data_source: 'Simulated telemetry',
      metrics: [{ label: 'Solar Rad', value: twin.solar_radiation_w_m2 ?? 620, unit: 'W/m²' }],
    });
  }

  // PVC Main & Sub-main Header + Drip Pipeline
  addConnectedLine({ scene, points: [[-13.8, 0.4, -13.0], [-8.2, 0.35, -13.0], [-8.2, 0.2, -9.0]], color: 0x0284c7, radius: 0.048, pulseCount: 4, speed: 0.25, flowPaths });
  addConnectedLine({ scene, points: [[-8.2, 0.2, -9.0], [-12.0, 0.22, -8.5], [12.0, 0.22, -8.5]], color: 0x0d9488, radius: 0.042, pulseCount: 8, speed: 0.25, flowPaths });
  addConnectedLine({ scene, points: [[-2.0, 1.2, -13.8], [-8.2, 0.8, -14.0]], color: 0xd97706, radius: 0.028, pulseCount: 4, speed: 0.32, flowPaths });

  // Open-Field Automated Weather Station (AWS)
  buildWeatherStation({ scene, twin, pos: [-19.5, openFieldHeight(-19.5, 9.5), 9.5], spinningParts, onRegisterClick });

  // Build raised soil ridges rooted directly into the terrain heightfield
  const cropsData = unifiedData?.crops || {};
  const ridgeMat = new THREE.MeshStandardMaterial({ map: redBedTex, roughness: 0.94 });
  const mulchMat = new THREE.MeshStandardMaterial({ color: 0x27303f, roughness: 0.42, metalness: 0.12 });
  const dripMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });

  const emitterMat = new THREE.MeshStandardMaterial({ color: triggers.irrigationOpen ? 0x0ea5e9 : 0x0284c7, roughness: 0.3 });
  const valveMat = new THREE.MeshStandardMaterial({ color: triggers.irrigationOpen ? 0x16a34a : 0xdc2626 });

  const buildFieldRidges = (xCenters, zStart, zEnd, plantStep, useMulch) => {
    const list = [];
    const len = zEnd - zStart;
    const zMid = (zStart + zEnd) / 2;
    xCenters.forEach((x) => {
      const yTerrain = openFieldHeight(x, zMid);
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.24, len), ridgeMat);
      ridge.position.set(x, yTerrain + 0.09, zMid);
      ridge.receiveShadow = true;
      ridge.castShadow = true;
      scene.add(ridge);

      const valve = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), valveMat);
      valve.position.set(x, yTerrain + 0.24, zStart - 0.35);
      scene.add(valve);

      if (useMulch) {
        const mulch = new THREE.Mesh(new THREE.BoxGeometry(0.87, 0.02, len + 0.02), mulchMat);
        mulch.position.set(x, yTerrain + 0.215, zMid);
        scene.add(mulch);
      }
      for (const dx of [-0.14, 0.14]) {
        const drip = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, len, 6), dripMat);
        drip.rotation.x = Math.PI / 2;
        drip.position.set(x + dx, yTerrain + 0.23, zMid);
        scene.add(drip);
      }

      const n = Math.floor((len - 0.8) / plantStep);
      for (let i = 0; i < n; i++) {
        const z = zStart + 0.45 + i * plantStep;
        const px = x + (i % 2 === 0 ? -0.14 : 0.14);
        const yBase = openFieldHeight(px, z) + 0.21;
        list.push({ x: px, yBase, z });
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.004, 0.09, 5), emitterMat);
        stake.position.set(px + 0.04, yBase + 0.04, z);
        scene.add(stake);
      }
    });
    return list;
  };

  const placements = [];
  if (viewMode === 'unified') {
    const tPos = buildFieldRidges([-15.5, -13.1, -10.7, -8.3], -7.5, 9.5, 0.78, true);
    buildCropZone({ scene, crop: 'tomato', twinData: cropsData.tomato || twin, positions: tPos, leafTex, isGreenhouse: false, media: 'soil', showHeatmap, heatGrid, stageOverride, onRegisterClick });
    placements.push({ crop: 'tomato', x: -11.9, yBase: openFieldHeight(-11.9, 1.0) + 0.21, z: 1.0 });

    const cPos = buildFieldRidges([-3.6, -1.2, 1.2, 3.6], -7.5, 9.5, 0.70, true);
    buildCropZone({ scene, crop: 'capsicum', twinData: cropsData.capsicum || twin, positions: cPos, leafTex, isGreenhouse: false, media: 'soil', showHeatmap, heatGrid, stageOverride, onRegisterClick });
    placements.push({ crop: 'capsicum', x: 0.0, yBase: openFieldHeight(0.0, 1.0) + 0.21, z: 1.0 });

    const gPos = buildFieldRidges([8.3, 10.7, 13.1, 15.5], -7.5, 9.5, 0.62, false);
    buildCropZone({ scene, crop: 'gerbera', twinData: cropsData.gerbera || twin, positions: gPos, leafTex, isGreenhouse: false, media: 'soil', showHeatmap, heatGrid, stageOverride, onRegisterClick });
    placements.push({ crop: 'gerbera', x: 11.9, yBase: openFieldHeight(11.9, 1.0) + 0.21, z: 1.0 });
  } else {
    const pos = buildFieldRidges([-12.5, -9.5, -6.5, -3.5, -0.5, 2.5, 5.5, 8.5, 11.5], -7.5, 9.5, 0.70, twin.crop !== 'gerbera');
    buildCropZone({ scene, crop: twin.crop, twinData: twin, positions: pos, leafTex, isGreenhouse: false, media: 'soil', showHeatmap, heatGrid, stageOverride, onRegisterClick });
    placements.push({ crop: twin.crop, x: 0.0, yBase: openFieldHeight(0.0, 1.0) + 0.21, z: 1.0 });
  }

  // Impact Micro-Sprinkler Risers along walkways
  const sprinklerMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.6, roughness: 0.35 });
  const riserMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5 });
  [[-6.0, -3.5], [-6.0, 4.5], [6.0, -3.5], [6.0, 4.5]].forEach(([sx, sz], idx) => {
    const sy = openFieldHeight(sx, sz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.05, 8), riserMat);
    pole.position.set(sx, sy + 0.525, sz);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.02, 0.09, 8), sprinklerMat);
    nozzle.position.set(sx, sy + 1.08, sz);
    scene.add(pole, nozzle);
    if (triggers.irrigationOpen) {
      const arc = new THREE.Mesh(
        new THREE.RingGeometry(0.35, 1.25, 20),
        new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.18, side: THREE.DoubleSide })
      );
      arc.rotation.x = -Math.PI / 2;
      arc.position.set(sx, sy + 1.02, sz);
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

  // Agricultural Multispectral Monitoring Drone (Simulated NDVI / NDRE / EVI reconnaissance)
  const drone = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.36), new THREE.MeshStandardMaterial({ color: 0x252b27, roughness: 0.4 }));
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 12), new THREE.MeshStandardMaterial({ color: 0x234b37, metalness: 0.5 }));
  pod.position.y = -0.11;
  drone.add(body, pod);
  [[-0.36, -0.3], [0.36, -0.3], [-0.36, 0.3], [0.36, 0.3]].forEach(([ax, az]) => {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.52, 6), riserMat);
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
    fieldSoilTex.dispose();
    redBedTex.dispose();
  };
}
