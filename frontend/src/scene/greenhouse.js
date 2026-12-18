import * as THREE from 'three';
import { buildCropZone } from './crops';
import { addConnectedLine, buildFertigationRoom, buildScadaAndSolar, buildWeatherStation } from './infrastructure';
import { buildIotDevices } from './iotDevices';
import { createConcreteTexture, createCoolPadTexture, createLeafTextureSet, createSoilTexture, createWeedMatTexture } from './materials';

/**
 * Full-scale 3-span commercial Venlo Glasshouse (36m x 26m) with:
 * - Realistic reflective glass roof, curtain walls, glazing mullions & hinged ridge vents
 * - Zone 1: Tomato in raised loam soil beds + vertical trellis + drip laterals & emitter stakes
 * - Zone 2: Capsicum in white UV Cocopeat grow-bag slabs on drainage gutters + drip stakes
 * - Zone 3: Gerbera in porous raised soil beds + adjacent elevated NFT Hydroponic Channel bench
 * - More distributed IoT sensors, Cooling Pads, 4 VFD Exhaust Fans, Fertigation Room, SCADA & Solar, and AWS.
 */
export function buildCommercialGreenhouse({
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
  onRegisterClick,
}) {
  const leafTex = createLeafTextureSet();
  const soilTex = createSoilTexture(6, 2, 'red');
  const concreteTex = createConcreteTexture();
  const padTex = createCoolPadTexture();
  const weedMatTex = createWeedMatTexture();

  // Exterior sunlit meadow grass surround + gravel service apron
  const siteGround = new THREE.Mesh(
    new THREE.PlaneGeometry(125, 110),
    new THREE.MeshStandardMaterial({ color: 0xb7c9a6, roughness: 0.96 })
  );
  siteGround.rotation.x = -Math.PI / 2;
  siteGround.receiveShadow = true;
  scene.add(siteGround);

  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(46, 0.04, 36),
    new THREE.MeshStandardMaterial({ color: 0xd6dce2, roughness: 0.92 })
  );
  apron.position.set(0, 0.02, -2);
  apron.receiveShadow = true;
  scene.add(apron);

  const ghW = 36;
  const ghL = 25.6;
  const colH = 4.8;
  const ridgeH = 6.5;

  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.30 });
  const galvMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.65, roughness: 0.32 });
  const mullionMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.5, roughness: 0.35 });
  // Realistic reflective commercial Venlo glass
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xb8dff2,
    transparent: true,
    opacity: 0.30,
    roughness: 0.06,
    metalness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const insectNetMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    transparent: true,
    opacity: 0.44,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });

  // Main concrete floor slab + white breathable weed-mat fabric in the growing bays
  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(ghW + 0.4, 0.08, ghL + 0.4),
    new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.85 })
  );
  slab.position.set(0, 0.04, -1.0);
  slab.receiveShadow = true;
  scene.add(slab);

  const weedFloor = new THREE.Mesh(
    new THREE.BoxGeometry(34.2, 0.015, 16.5),
    new THREE.MeshStandardMaterial({ map: weedMatTex, roughness: 0.86 })
  );
  weedFloor.position.set(0, 0.085, 2.1);
  weedFloor.receiveShadow = true;
  scene.add(weedFloor);

  // Concrete perimeter dwarf stem-wall (real commercial greenhouse masonry base)
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xc8cfd6, roughness: 0.88 });
  for (const cz of [-13.8, 11.8]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(ghW + 0.2, 0.44, 0.22), curbMat);
    curb.position.set(0, 0.24, cz);
    curb.castShadow = true;
    curb.receiveShadow = true;
    scene.add(curb);
  }
  for (const cx of [-18, 18]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.44, ghL + 0.2), curbMat);
    curb.position.set(cx, 0.24, -1.0);
    curb.castShadow = true;
    curb.receiveShadow = true;
    scene.add(curb);
  }

  // Entry Airlock Vestibule (West side)
  const airlock = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.2, 3.4), glassMat);
  airlock.position.set(-ghW / 2 - 1.6, 1.6, 7.5);
  scene.add(airlock);
  const airlockRoof = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 3.6), steelMat);
  airlockRoof.position.set(-ghW / 2 - 1.6, 3.25, 7.5);
  scene.add(airlockRoof);

  const spanXs = [-18, -6, 6, 18];
  const bayZs = [-13.8, -7.6, -1.4, 4.8, 11.8];

  for (const x of spanXs) {
    for (const z of bayZs) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.18, colH, 0.18), steelMat);
      col.position.set(x, colH / 2, z);
      col.castShadow = true;
      scene.add(col);
      const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.34), galvMat);
      basePlate.position.set(x, 0.10, z);
      scene.add(basePlate);
    }
    const gutter = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, ghL), steelMat);
    gutter.position.set(x, colH, -1.0);
    scene.add(gutter);
  }

  // Retractable Aluminized Thermal / Shade Screen + 3 HAF Horizontal Airflow Fans
  const shadeExtended = (twin.solar_radiation_w_m2 || 0) > 420 || (twin.air_temp_c || 0) >= 28;
  const shadeMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, transparent: true, opacity: shadeExtended ? 0.36 : 0.12, roughness: 0.5, side: THREE.DoubleSide });
  [-12.0, 0.0, 12.0].forEach((bx, bIdx) => {
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(11.4, shadeExtended ? 14.8 : 3.2), shadeMat);
    shade.rotation.x = -Math.PI / 2;
    shade.position.set(bx, 4.52, shadeExtended ? 2.0 : -4.2);
    scene.add(shade);

    // Overhead galvanized high-wire crop support bar (for Tomato & Capsicum trellis twine)
    if (bIdx < 2) {
      [-3.5, 0, 3.5].forEach((dx) => {
        const wireBar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 14.8, 6), galvMat);
        wireBar.rotation.x = Math.PI / 2;
        wireBar.position.set(bx + dx * 0.72, 4.12, 2.0);
        scene.add(wireBar);
      });
    }

    // Suspended HAF Horizontal Airflow Circulation Basket Fan
    const hafDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.26, 14, 1, true), steelMat);
    hafDrum.rotation.x = Math.PI / 2;
    hafDrum.position.set(bx, 3.65, -2.5);
    const hafHub = new THREE.Group();
    hafHub.position.set(bx, 3.65, -2.5);
    for (let k = 0; k < 3; k++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.02), galvMat);
      blade.rotation.z = (k / 3) * Math.PI;
      hafHub.add(blade);
    }
    scene.add(hafDrum, hafHub);
    spinningParts.push({ mesh: hafHub, axis: 'z', speed: 0.22 });
  });

  // Gutter rainwater downspout routed to Rainwater Harvesting Tank
  addConnectedLine({
    scene,
    points: [[-6.0, colH, -13.5], [-6.0, 2.3, -13.5], [-11.4, 2.2, -10.8]],
    color: 0x0284c7,
    radius: 0.048,
    pulseCount: 3,
    speed: 0.2,
    flowPaths,
  });

  const ventOpenAngle = triggers.ventsOpen ? 0.55 : 0.22;

  // Venlo Roof Trusses, Glass Panels, Glazing Mullions & Hinged Ridge Vents
  for (let s = 0; s < 3; s++) {
    const x0 = spanXs[s];
    const x1 = spanXs[s + 1];
    const xm = (x0 + x1) / 2;
    const spanW = x1 - x0;
    const slopeLen = Math.hypot(spanW / 2, ridgeH - colH);
    const slopeAng = Math.atan2(ridgeH - colH, spanW / 2);

    for (const z of bayZs) {
      const tie = new THREE.Mesh(new THREE.BoxGeometry(spanW, 0.08, 0.08), steelMat);
      tie.position.set(xm, colH, z);
      scene.add(tie);
      const king = new THREE.Mesh(new THREE.BoxGeometry(0.08, ridgeH - colH, 0.08), steelMat);
      king.position.set(xm, (colH + ridgeH) / 2, z);
      scene.add(king);
      for (const dir of [-1, 1]) {
        const rafter = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.08, 0.08), steelMat);
        rafter.position.set(xm + (dir * spanW) / 4, (colH + ridgeH) / 2, z);
        rafter.rotation.z = -dir * slopeAng;
        scene.add(rafter);
      }
    }

    // Glazing mullions every 2.1m along the roof length for crisp glasshouse definition
    for (let mz = -12.6; mz <= 10.6; mz += 2.1) {
      for (const dir of [-1, 1]) {
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.03, 0.03), mullionMat);
        mullion.position.set(xm + (dir * spanW) / 4, (colH + ridgeH) / 2, mz);
        mullion.rotation.z = -dir * slopeAng;
        scene.add(mullion);
      }
    }

    for (const dir of [-1, 1]) {
      const roof = new THREE.Mesh(new THREE.PlaneGeometry(slopeLen, ghL), glassMat);
      roof.position.set(xm + (dir * spanW) / 4, (colH + ridgeH) / 2, -1.0);
      roof.rotation.x = -Math.PI / 2;
      roof.rotation.y = dir * slopeAng;
      scene.add(roof);
    }

    // Hinged Ridge Vent flap (opens wider when vent trigger active!)
    const vent = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, ghL * 0.72), glassMat);
    vent.position.set(xm + 0.55, ridgeH + 0.16, 1.5);
    vent.rotation.z = -ventOpenAngle;
    scene.add(vent);
  }

  // Perimeter Glass Curtain Walls + Vertical Mullions + Insect-Screen Vents
  for (const zSide of [-13.8, 11.8]) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(ghW, colH), glassMat);
    wall.position.set(0, colH / 2, zSide);
    scene.add(wall);
    for (let mx = -16; mx <= 16; mx += 2.0) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.04, colH, 0.04), mullionMat);
      m.position.set(mx, colH / 2, zSide);
      scene.add(m);
    }
  }
  for (const xSide of [-18, 18]) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(ghL, colH), glassMat);
    wall.position.set(xSide, colH / 2, -1.0);
    wall.rotation.y = Math.PI / 2;
    scene.add(wall);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(ghL, 1.4), insectNetMat);
    screen.position.set(xSide, 3.6, -1.0);
    screen.rotation.y = Math.PI / 2;
    scene.add(screen);
  }

  // Cooling System: Evaporative Honeycomb Pad Wall (West) + 4 VFD Exhaust Fans (South)
  const coolingOn = triggers.coolingOn || twin.air_temp_c >= 29;
  const padWall = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 2.2, 13.0),
    new THREE.MeshStandardMaterial({ map: padTex, color: coolingOn ? 0x9bd1e8 : 0xffffff, roughness: 0.82 })
  );
  padWall.position.set(-17.85, 1.45, 1.5);
  scene.add(padWall);
  const padGutter = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.25, 13.2), steelMat);
  padGutter.position.set(-17.85, 0.22, 1.5);
  scene.add(padGutter);
  onRegisterClick(padWall, {
    category: 'Cooling System',
    title: 'Evaporative Cooling Pad Wall & Sump',
    status: coolingOn ? 'COOLING ACTIVE' : 'STANDBY',
    hardware: '13m Cellulose Honeycomb Pad + Submersible Circulation Pump',
    data_source: 'Simulated telemetry',
    metrics: [
      { label: 'Bay Temp', value: twin.air_temp_c, unit: '°C' },
      { label: 'Bay RH', value: twin.rh_pct, unit: '%' },
      { label: 'Pad Pump', value: coolingOn ? 'ON' : 'OFF', unit: '' },
    ],
  });

  for (let f = 0; f < 4; f++) {
    const fx = -12.0 + f * 8.0;
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.45, 0.4), steelMat);
    box.position.set(fx, 2.4, 11.75);
    scene.add(box);
    const hub = new THREE.Group();
    hub.position.set(fx, 2.4, 11.98);
    for (let b = 0; b < 3; b++) {
      const bl = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.18, 0.04), new THREE.MeshStandardMaterial({ color: coolingOn ? 0x0284c7 : 0x64748b }));
      bl.rotation.z = (b / 3) * Math.PI;
      hub.add(bl);
    }
    scene.add(hub);
    spinningParts.push({ mesh: hub, axis: 'z', speed: coolingOn ? 0.28 : 0.09 });
    onRegisterClick(box, {
      category: 'Ventilation & Cooling',
      title: `VFD Exhaust Fan #${f + 1}`,
      status: coolingOn ? 'HIGH SPEED (TRIGGERED)' : 'LOW VENT',
      hardware: '1.45m Galvanized Cone Fan + Motorized Louver',
      data_source: 'Simulated telemetry',
      metrics: [
        { label: 'Air Temp', value: twin.air_temp_c, unit: '°C' },
        { label: 'Fan RPM', value: coolingOn ? '1420' : '640', unit: 'RPM' },
      ],
    });
  }

  // Head-house Infrastructure: Fertigation Room + SCADA/Solar + Outdoor AWS
  buildFertigationRoom({ scene, twin, flowPaths, onRegisterClick });
  buildScadaAndSolar({ scene, twin, flowPaths, onRegisterClick });
  buildWeatherStation({ scene, twin, pos: [-22.5, 0, 12.2], spinningParts, onRegisterClick });

  const cropsData = unifiedData?.crops || {};
  const soilBedMat = new THREE.MeshStandardMaterial({ map: soilTex, roughness: 0.92 });
  const gutterMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.45, roughness: 0.4 });
  const cocoBagMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
  const coirFillMat = new THREE.MeshStandardMaterial({ color: 0x4b3423, roughness: 0.95 });
  const dripTubeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 });
  const emitterMat = new THREE.MeshStandardMaterial({ color: triggers.irrigationOpen ? 0x0ea5e9 : 0x0284c7, roughness: 0.3 });
  const pvcHeaderMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4 });
  const valveMat = new THREE.MeshStandardMaterial({ color: triggers.irrigationOpen ? 0x16a34a : 0xdc2626 });

  const buildBedsAndDrip = (xCenters, zStart, zEnd, plantStep, media) => {
    const posList = [];
    const bedLen = zEnd - zStart;
    const zMid = (zStart + zEnd) / 2;

    // Cross PVC sub-header + solenoid valve at bed entrance
    const subHeader = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, Math.abs(xCenters[xCenters.length - 1] - xCenters[0]) + 1.2, 8),
      pvcHeaderMat
    );
    subHeader.rotation.z = Math.PI / 2;
    subHeader.position.set((xCenters[0] + xCenters[xCenters.length - 1]) / 2, 0.22, zStart - 0.35);
    scene.add(subHeader);

    xCenters.forEach((x) => {
      // Solenoid control valve per bed
      const valve = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), valveMat);
      valve.position.set(x, 0.26, zStart - 0.35);
      scene.add(valve);

      if (media === 'cocopeat') {
        // Elevated metal drainage gutter + individual white UV Cocopeat grow-bag slabs
        const gutter = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, bedLen), gutterMat);
        gutter.position.set(x, 0.24, zMid);
        scene.add(gutter);
        for (let bz = zStart + 0.55; bz < zEnd - 0.3; bz += 1.05) {
          const bag = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.96), cocoBagMat);
          bag.position.set(x, 0.34, bz);
          bag.castShadow = true;
          bag.receiveShadow = true;
          scene.add(bag);
          const coirTop = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, 0.82), coirFillMat);
          coirTop.position.set(x, 0.415, bz);
          scene.add(coirTop);
        }
      } else {
        // Raised porous soil bed with galvanized steel retaining edging
        const bed = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.28, bedLen), soilBedMat);
        bed.position.set(x, 0.20, zMid);
        bed.receiveShadow = true;
        bed.castShadow = true;
        scene.add(bed);
        for (const sx of [-0.48, 0.48]) {
          const edge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, bedLen + 0.02), galvMat);
          edge.position.set(x + sx, 0.19, zMid);
          scene.add(edge);
        }
      }

      // Twin Drip Irrigation Laterals along bed
      const yTube = media === 'cocopeat' ? 0.43 : 0.34;
      for (const dx of [-0.14, 0.14]) {
        const lat = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, bedLen, 6), dripTubeMat);
        lat.rotation.x = Math.PI / 2;
        lat.position.set(x + dx, yTube, zMid);
        scene.add(lat);
      }

      const nPlants = Math.floor((bedLen - 0.8) / plantStep);
      for (let i = 0; i < nPlants; i++) {
        const z = zStart + 0.45 + i * plantStep;
        const px = x + (i % 2 === 0 ? -0.14 : 0.14);
        const yBase = media === 'cocopeat' ? 0.42 : 0.32;
        posList.push({ x: px, yBase, z });

        // Physical micro-tube dripper stake right next to plant root
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.004, 0.09, 5), emitterMat);
        stake.position.set(px + 0.04, yBase + 0.04, z);
        scene.add(stake);
      }
    });
    return posList;
  };

  // Build Elevated NFT Hydroponic Gully Channels (Zone 3B / Propagation & Leafy Trial Bench)
  const buildNftChannels = (xStart, zStart, zEnd, channels = 4) => {
    const len = zEnd - zStart;
    const zMid = (zStart + zEnd) / 2;
    const waterMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.25 });
    const nftPos = [];

    for (let c = 0; c < channels; c++) {
      const cx = xStart + c * 0.65;
      const gully = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, len), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
      gully.position.set(cx, 0.88, zMid);
      gully.castShadow = true;
      scene.add(gully);

      const stream = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, len - 0.1), waterMat);
      stream.position.set(cx, 0.945, zMid);
      scene.add(stream);

      for (const lz of [zStart + 0.6, zMid, zEnd - 0.6]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.85, 6), steelMat);
        leg.position.set(cx, 0.425, lz);
        scene.add(leg);
      }

      const nP = Math.floor((len - 0.6) / 0.55);
      for (let i = 0; i < nP; i++) {
        nftPos.push({ x: cx, yBase: 0.94, z: zStart + 0.35 + i * 0.55 });
      }
    }

    // NFT Sump Tank & Recirculation Pump
    const nftSump = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.75, 0.85), new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3 }));
    nftSump.position.set(xStart + 0.95, 0.38, zStart - 0.75);
    scene.add(nftSump);
    addConnectedLine({
      scene,
      points: [[xStart + 0.95, 0.75, zStart - 0.75], [xStart + 0.95, 0.92, zStart], [xStart + 0.95, 0.92, zEnd]],
      color: 0x0ea5e9,
      radius: 0.025,
      pulseCount: 5,
      speed: 0.35,
      flowPaths,
    });
    onRegisterClick(nftSump, {
      category: 'NFT Hydroponics',
      title: 'NFT Channel Recirculation Bench & Sump',
      status: 'FLOWING (SIMULATED)',
      hardware: '4 White PVC NFT Gullies + Submersible Pump + Inline EC/pH',
      data_source: 'Simulated telemetry',
      metrics: [
        { label: 'Solution EC', value: '1.85', unit: 'dS/m' },
        { label: 'Solution pH', value: '5.9', unit: 'pH' },
        { label: 'Flow Rate', value: '2.0', unit: 'L/min/ch' },
      ],
    });
    return nftPos;
  };

  const placementsForIot = [];

  if (viewMode === 'unified') {
    // ZONE 1: TOMATO (Soil Raised Beds)
    const tomPos = buildBedsAndDrip([-15.0, -12.6, -10.2], -5.2, 9.2, 0.82, 'soil');
    buildCropZone({ scene, crop: 'tomato', twinData: cropsData.tomato || twin, positions: tomPos, leafTex, isGreenhouse: true, media: 'soil', showHeatmap, heatGrid, stageOverride, onRegisterClick });
    placementsForIot.push({ crop: 'tomato', x: -12.6, yBase: 0.32, z: 2.0 });

    // ZONE 2: CAPSICUM (Cocopeat Grow-Bag Slabs)
    const capPos = buildBedsAndDrip([-3.0, -0.4, 2.2], -5.2, 9.2, 0.72, 'cocopeat');
    buildCropZone({ scene, crop: 'capsicum', twinData: cropsData.capsicum || twin, positions: capPos, leafTex, isGreenhouse: true, media: 'cocopeat', showHeatmap, heatGrid, stageOverride, onRegisterClick });
    placementsForIot.push({ crop: 'capsicum', x: -0.4, yBase: 0.42, z: 2.0 });

    // ZONE 3A: GERBERA (Porous 30cm Raised Beds) + ZONE 3B: NFT Channel Bench
    const gerPos = buildBedsAndDrip([7.8, 10.2], -5.2, 9.2, 0.62, 'soil');
    buildCropZone({ scene, crop: 'gerbera', twinData: cropsData.gerbera || twin, positions: gerPos, leafTex, isGreenhouse: true, media: 'soil', showHeatmap, heatGrid, stageOverride, onRegisterClick });
    const nftPos = buildNftChannels(13.2, -4.8, 8.8, 4);
    buildCropZone({ scene, crop: 'gerbera', twinData: cropsData.gerbera || twin, positions: nftPos, leafTex, isGreenhouse: true, media: 'nft', showHeatmap, heatGrid, stageOverride, onRegisterClick });
    placementsForIot.push({ crop: 'gerbera', x: 9.0, yBase: 0.32, z: 2.0 });
  } else {
    const media = twin.media || (twin.crop === 'capsicum' ? 'cocopeat' : 'soil');
    const pos = buildBedsAndDrip([-14.0, -10.0, -6.0, -2.0, 2.0, 6.0, 10.0], -5.2, 9.2, 0.72, media);
    buildCropZone({ scene, crop: twin.crop, twinData: twin, positions: pos, leafTex, isGreenhouse: true, media, showHeatmap, heatGrid, stageOverride, onRegisterClick });
    const nftPos = buildNftChannels(13.2, -4.8, 8.8, 4);
    buildCropZone({ scene, crop: twin.crop, twinData: twin, positions: nftPos, leafTex, isGreenhouse: true, media: 'nft', showHeatmap, heatGrid, stageOverride, onRegisterClick });
    placementsForIot.push({ crop: twin.crop, x: 0.0, yBase: 0.32, z: 2.0 });
  }

  buildIotDevices({ scene, twin, placements: placementsForIot, isGreenhouse: true, camHeads, onRegisterClick });

  return () => {
    leafTex.dispose();
    soilTex.dispose();
    concreteTex.dispose();
    padTex.dispose();
    weedMatTex.dispose();
  };
}
