import * as THREE from 'three';
import { buildCropZone } from './crops';
import { addConnectedLine, buildFertigationRoom, buildScadaAndSolar, buildWeatherStation } from './infrastructure';
import { buildIotDevices } from './iotDevices';
import {
  createConcreteTexture,
  createCoolPadTexture,
  createInsectNetTexture,
  createLeafTextureSet,
  createSubstrateTexture,
  createWeedMatTexture,
} from './materials';

/**
 * Full-scale 3-span Galvanized Sawtooth Polyhouse (36m x 25.6m) matching the crisp Gerbera blueprint:
 * - Bright galvanized GI steel columns, trusses, longitudinal gutters & sawtooth ridge vents
 * - Translucent LDPE polyfilm roof (opacity 0.14), insect-net vents, roll-up side curtains
 * - Entry airlock vestibule with blue sanitation footbath
 * - White woven weed-mat floor, cocopeat+perlite substrate beds, white UV cocopeat grow-bags, & 4-channel NFT bench
 * - Overhead high-wire trellis support bars, mist fogger cones, HAF circulation fans, & West/North glass Utility Annex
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
  const substrateTex = createSubstrateTexture();
  const concreteTex = createConcreteTexture();
  const padTex = createCoolPadTexture();
  const weedMatTex = createWeedMatTexture();
  const insectNetTex = createInsectNetTexture();

  // Sunlit meadow surround + concrete apron
  const siteGround = new THREE.Mesh(
    new THREE.PlaneGeometry(140, 120),
    new THREE.MeshStandardMaterial({ color: 0xb7c9a3, roughness: 0.96 })
  );
  siteGround.rotation.x = -Math.PI / 2;
  siteGround.receiveShadow = true;
  scene.add(siteGround);

  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(46, 0.04, 36),
    new THREE.MeshStandardMaterial({ color: 0xdce1e6, roughness: 0.92 })
  );
  apron.position.set(0, 0.02, -2);
  apron.receiveShadow = true;
  scene.add(apron);

  const ghW = 36;
  const ghL = 25.6;
  const colH = 4.6;
  const ridgeH = 6.4;

  // Bright galvanized GI steel frame (NO heavy pitch-black trusses!)
  const giMat = new THREE.MeshStandardMaterial({ color: 0xc9d3dc, metalness: 0.62, roughness: 0.28 });
  const giDarkMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.55, roughness: 0.34 });
  const polyfilmMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6f2f8,
    transparent: true,
    opacity: 0.14,
    roughness: 0.10,
    metalness: 0.06,
    clearcoat: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const insectNetMat = new THREE.MeshStandardMaterial({
    map: insectNetTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.62,
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  const curtainMat = new THREE.MeshPhysicalMaterial({
    color: 0xe8f0f2,
    transparent: true,
    opacity: 0.38,
    roughness: 0.25,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Main concrete floor slab + white woven weed-mat bay floor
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

  // Concrete dwarf perimeter curb wall
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xcbd2d9, roughness: 0.88 });
  for (const cz of [-13.8, 11.8]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(ghW + 0.2, 0.42, 0.20), curbMat);
    curb.position.set(0, 0.23, cz);
    curb.castShadow = true;
    scene.add(curb);
  }
  for (const cx of [-18, 18]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.42, ghL + 0.2), curbMat);
    curb.position.set(cx, 0.23, -1.0);
    curb.castShadow = true;
    scene.add(curb);
  }

  // Entry Airlock Vestibule + Sanitation Footbath (West entrance)
  const airlock = new THREE.Mesh(new THREE.BoxGeometry(3.0, 3.1, 3.2), polyfilmMat);
  airlock.position.set(-ghW / 2 - 1.5, 1.6, 7.8);
  scene.add(airlock);
  for (const ax of [-ghW / 2 - 3.0, -ghW / 2]) {
    for (const az of [6.2, 9.4]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.1, 8), giMat);
      p.position.set(ax, 1.6, az);
      scene.add(p);
    }
  }
  const footbath = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.08, 1.1),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.2 })
  );
  footbath.position.set(-ghW / 2 - 1.5, 0.09, 7.8);
  scene.add(footbath);

  const spanXs = [-18, -6, 6, 18];
  const bayZs = [-13.8, -7.6, -1.4, 4.8, 11.8];

  // Galvanized Columns, Footplates, and Longitudinal Gutter Beams
  for (const x of spanXs) {
    for (const z of bayZs) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.08, colH, 8), giMat);
      col.position.set(x, colH / 2, z);
      col.castShadow = true;
      scene.add(col);
      const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.06, 0.30), giDarkMat);
      basePlate.position.set(x, 0.10, z);
      scene.add(basePlate);
    }
    const gutter = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, ghL), giMat);
    gutter.position.set(x, colH, -1.0);
    scene.add(gutter);
  }

  // Sawtooth Rainwater Downspout routed to Harvesting Tank
  addConnectedLine({
    scene,
    points: [[-6.0, colH, -13.5], [-6.0, 2.3, -13.5], [-11.4, 2.2, -10.8]],
    color: 0x0284c7,
    radius: 0.044,
    pulseCount: 3,
    speed: 0.2,
    flowPaths,
  });

  const ventOpenAngle = triggers.ventsOpen ? 0.55 : 0.20;

  // 3 Sawtooth Polyhouse Spans (Galvanized Sawtooth Trusses + Insect-Net Roof Vents + LDPE Cladding)
  for (let s = 0; s < 3; s++) {
    const x0 = spanXs[s];
    const x1 = spanXs[s + 1];
    const xm = (x0 + x1) / 2;
    const spanW = x1 - x0;
    const ventX = x0 + spanW * 0.78;
    const leftLen = Math.hypot(ventX - x0, ridgeH - colH);
    const leftAng = Math.atan2(ridgeH - colH, ventX - x0);

    for (const z of bayZs) {
      const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, spanW, 6), giMat);
      tie.rotation.z = Math.PI / 2;
      tie.position.set(xm, colH, z);
      scene.add(tie);

      // Sawtooth main sloping rafter + vertical vent strut
      const rafter = new THREE.Mesh(new THREE.BoxGeometry(leftLen, 0.07, 0.07), giMat);
      rafter.position.set((x0 + ventX) / 2, (colH + ridgeH) / 2, z);
      rafter.rotation.z = leftAng;
      scene.add(rafter);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, ridgeH - colH, 6), giMat);
      post.position.set(ventX, (colH + ridgeH) / 2, z);
      scene.add(post);

      const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, Math.hypot(x1 - ventX, ridgeH - colH), 6), giMat);
      brace.position.set((ventX + x1) / 2, (colH + ridgeH) / 2, z);
      brace.rotation.z = Math.atan2(x1 - ventX, ridgeH - colH);
      scene.add(brace);
    }

    // Glazing mullions every 2.2m
    for (let mz = -12.8; mz <= 10.8; mz += 2.2) {
      const purlin = new THREE.Mesh(new THREE.BoxGeometry(leftLen, 0.026, 0.026), giMat);
      purlin.position.set((x0 + ventX) / 2, (colH + ridgeH) / 2, mz);
      purlin.rotation.z = leftAng;
      scene.add(purlin);
    }

    // Translucent LDPE Polyfilm roof plane
    const polyRoof = new THREE.Mesh(new THREE.PlaneGeometry(leftLen, ghL), polyfilmMat);
    polyRoof.position.set((x0 + ventX) / 2, (colH + ridgeH) / 2, -1.0);
    polyRoof.rotation.x = -Math.PI / 2;
    polyRoof.rotation.y = -leftAng;
    scene.add(polyRoof);

    // Sawtooth insect-net vertical vent strip + hinged exhaust flap
    const netStrip = new THREE.Mesh(new THREE.PlaneGeometry(ghL, ridgeH - colH), insectNetMat);
    netStrip.position.set(ventX, (colH + ridgeH) / 2, -1.0);
    netStrip.rotation.y = Math.PI / 2;
    scene.add(netStrip);

    const flap = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.04, ghL * 0.85), polyfilmMat);
    flap.position.set(ventX + 0.45, ridgeH - 0.1, -1.0);
    flap.rotation.z = -ventOpenAngle;
    scene.add(flap);
  }

  // Sidewalls: Insect-net vents + Roll-up side curtains
  for (const zSide of [-13.8, 11.8]) {
    const netWall = new THREE.Mesh(new THREE.PlaneGeometry(ghW, colH - 0.4), insectNetMat);
    netWall.position.set(0, colH / 2 + 0.2, zSide);
    scene.add(netWall);
    const curtainH = triggers.ventsOpen ? 1.2 : 2.5;
    const curtain = new THREE.Mesh(new THREE.PlaneGeometry(ghW, curtainH), curtainMat);
    curtain.position.set(0, 0.42 + curtainH / 2, zSide + (zSide > 0 ? 0.03 : -0.03));
    scene.add(curtain);
  }
  for (const xSide of [-18, 18]) {
    const sideWall = new THREE.Mesh(new THREE.PlaneGeometry(ghL, colH - 0.4), insectNetMat);
    sideWall.position.set(xSide, colH / 2 + 0.2, -1.0);
    sideWall.rotation.y = Math.PI / 2;
    scene.add(sideWall);
  }

  // Retractable Aluminized Thermal / Shade Screen + 3 HAF Fans + Overhead High-Wire Trellis + Fogger Mist Cones
  const shadeExtended = (twin.solar_radiation_w_m2 || 0) > 420 || (twin.air_temp_c || 0) >= 28;
  const coolingOn = triggers.coolingOn || twin.air_temp_c >= 29;
  const shadeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, transparent: true, opacity: shadeExtended ? 0.30 : 0.10, roughness: 0.45, side: THREE.DoubleSide });
  const mistMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: coolingOn ? 0.22 : 0.0, side: THREE.DoubleSide, depthWrite: false });

  [-12.0, 0.0, 12.0].forEach((bx, bIdx) => {
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(11.4, shadeExtended ? 14.8 : 3.0), shadeMat);
    shade.rotation.x = -Math.PI / 2;
    shade.position.set(bx, 4.45, shadeExtended ? 2.0 : -4.2);
    scene.add(shade);

    if (bIdx < 2) {
      [-3.5, 0, 3.5].forEach((dx) => {
        const wireBar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 14.8, 6), giMat);
        wireBar.rotation.x = Math.PI / 2;
        wireBar.position.set(bx + dx * 0.72, 4.05, 2.0);
        scene.add(wireBar);
      });
    }

    // HAF Horizontal Airflow Fan
    const hafDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.24, 14, 1, true), giMat);
    hafDrum.rotation.x = Math.PI / 2;
    hafDrum.position.set(bx, 3.6, -2.5);
    const hafHub = new THREE.Group();
    hafHub.position.set(bx, 3.6, -2.5);
    for (let k = 0; k < 3; k++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.02), giDarkMat);
      blade.rotation.z = (k / 3) * Math.PI;
      hafHub.add(blade);
    }
    scene.add(hafDrum, hafHub);
    spinningParts.push({ mesh: hafHub, axis: 'z', speed: 0.22 });

    // Overhead Fogger Mist Pipe & Nozzles
    const fogLine = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 13.0, 6), giMat);
    fogLine.rotation.x = Math.PI / 2;
    fogLine.position.set(bx, 3.35, 2.0);
    scene.add(fogLine);
    if (coolingOn) {
      [-2.5, 2.0, 6.5].forEach((fz) => {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.45, 12, 1, true), mistMat);
        cone.position.set(bx, 2.6, fz);
        scene.add(cone);
      });
    }
  });

  // Evaporative Cooling Pad Wall (West) + 4 Galvanized Exhaust Fans (South)
  const padWall = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 2.2, 13.0),
    new THREE.MeshStandardMaterial({ map: padTex, color: coolingOn ? 0x9bd1e8 : 0xffffff, roughness: 0.82 })
  );
  padWall.position.set(-17.85, 1.5, 1.5);
  scene.add(padWall);
  const padGutter = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 13.2), giMat);
  padGutter.position.set(-17.85, 0.30, 1.5);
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
    const shroud = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.42, 0.36), giMat);
    shroud.position.set(fx, 2.35, 11.78);
    scene.add(shroud);
    const hub = new THREE.Group();
    hub.position.set(fx, 2.35, 11.98);
    for (let b = 0; b < 3; b++) {
      const bl = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.17, 0.04), new THREE.MeshStandardMaterial({ color: coolingOn ? 0x0284c7 : 0x475569 }));
      bl.rotation.z = (b / 3) * Math.PI;
      hub.add(bl);
    }
    scene.add(hub);
    spinningParts.push({ mesh: hub, axis: 'z', speed: coolingOn ? 0.28 : 0.09 });
    onRegisterClick(shroud, {
      category: 'Ventilation & Cooling',
      title: `VFD Exhaust Fan #${f + 1}`,
      status: coolingOn ? 'HIGH SPEED (TRIGGERED)' : 'LOW VENT',
      hardware: '1.42m Galvanized Box Fan + Motorized Louver',
      data_source: 'Simulated telemetry',
      metrics: [
        { label: 'Air Temp', value: twin.air_temp_c, unit: '°C' },
        { label: 'Fan RPM', value: coolingOn ? '1420' : '640', unit: 'RPM' },
      ],
    });
  }

  // Head-house Annex (Glass Fertigation, SCADA/Solar, Germination Nursery) + AWS
  buildFertigationRoom({ scene, twin, flowPaths, onRegisterClick });
  buildScadaAndSolar({ scene, twin, flowPaths, onRegisterClick });
  buildWeatherStation({ scene, twin, pos: [-22.5, 0, 12.2], spinningParts, onRegisterClick });

  const cropsData = unifiedData?.crops || {};
  const soilBedMat = new THREE.MeshStandardMaterial({ map: substrateTex, roughness: 0.94 });
  const cocoBagMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
  const dripTubeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 });
  const emitterMat = new THREE.MeshStandardMaterial({ color: triggers.irrigationOpen ? 0x0ea5e9 : 0x0284c7, roughness: 0.3 });
  const pvcHeaderMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4 });
  const valveMat = new THREE.MeshStandardMaterial({ color: triggers.irrigationOpen ? 0x2e6f40 : 0xb83a3a });

  const buildBedsAndDrip = (xCenters, zStart, zEnd, plantStep, media) => {
    const posList = [];
    const bedLen = zEnd - zStart;
    const zMid = (zStart + zEnd) / 2;

    const subHeader = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, Math.abs(xCenters[xCenters.length - 1] - xCenters[0]) + 1.2, 8),
      pvcHeaderMat
    );
    subHeader.rotation.z = Math.PI / 2;
    subHeader.position.set((xCenters[0] + xCenters[xCenters.length - 1]) / 2, 0.22, zStart - 0.35);
    scene.add(subHeader);

    xCenters.forEach((x) => {
      const valve = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), valveMat);
      valve.position.set(x, 0.26, zStart - 0.35);
      scene.add(valve);

      if (media === 'cocopeat') {
        const gutter = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, bedLen), giMat);
        gutter.position.set(x, 0.24, zMid);
        scene.add(gutter);
        for (let bz = zStart + 0.55; bz < zEnd - 0.3; bz += 1.05) {
          const bag = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.96), cocoBagMat);
          bag.position.set(x, 0.34, bz);
          bag.castShadow = true;
          bag.receiveShadow = true;
          scene.add(bag);
          const coirTop = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, 0.82), soilBedMat);
          coirTop.position.set(x, 0.415, bz);
          scene.add(coirTop);
        }
      } else {
        const bed = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.28, bedLen), soilBedMat);
        bed.position.set(x, 0.20, zMid);
        bed.receiveShadow = true;
        bed.castShadow = true;
        scene.add(bed);
        for (const sx of [-0.48, 0.48]) {
          const edge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, bedLen + 0.02), giMat);
          edge.position.set(x + sx, 0.19, zMid);
          scene.add(edge);
        }
      }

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

        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.004, 0.09, 5), emitterMat);
        stake.position.set(px + 0.04, yBase + 0.04, z);
        scene.add(stake);
      }
    });
    return posList;
  };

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
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.85, 6), giMat);
        leg.position.set(cx, 0.425, lz);
        scene.add(leg);
      }

      const nP = Math.floor((len - 0.6) / 0.48);
      for (let i = 0; i < nP; i++) {
        nftPos.push({ x: cx, yBase: 0.94, z: zStart + 0.35 + i * 0.48 });
      }
    }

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
    const tomPos = buildBedsAndDrip([-15.0, -12.6, -10.2], -5.2, 9.2, 0.68, 'soil');
    buildCropZone({ scene, crop: 'tomato', twinData: cropsData.tomato || twin, positions: tomPos, leafTex, isGreenhouse: true, media: 'soil', showHeatmap, heatGrid, stageOverride, onRegisterClick });
    placementsForIot.push({ crop: 'tomato', x: -12.6, yBase: 0.32, z: 2.0 });

    const capPos = buildBedsAndDrip([-3.0, -0.4, 2.2], -5.2, 9.2, 0.62, 'cocopeat');
    buildCropZone({ scene, crop: 'capsicum', twinData: cropsData.capsicum || twin, positions: capPos, leafTex, isGreenhouse: true, media: 'cocopeat', showHeatmap, heatGrid, stageOverride, onRegisterClick });
    placementsForIot.push({ crop: 'capsicum', x: -0.4, yBase: 0.42, z: 2.0 });

    const gerPos = buildBedsAndDrip([7.8, 10.2], -5.2, 9.2, 0.50, 'soil');
    buildCropZone({ scene, crop: 'gerbera', twinData: cropsData.gerbera || twin, positions: gerPos, leafTex, isGreenhouse: true, media: 'soil', showHeatmap, heatGrid, stageOverride, onRegisterClick });
    const nftPos = buildNftChannels(13.2, -4.8, 8.8, 4);
    buildCropZone({ scene, crop: 'gerbera', twinData: cropsData.gerbera || twin, positions: nftPos, leafTex, isGreenhouse: true, media: 'nft', showHeatmap, heatGrid, stageOverride, onRegisterClick });
    placementsForIot.push({ crop: 'gerbera', x: 9.0, yBase: 0.32, z: 2.0 });
  } else {
    const media = twin.media || (twin.crop === 'capsicum' ? 'cocopeat' : 'soil');
    const pos = buildBedsAndDrip([-14.0, -10.0, -6.0, -2.0, 2.0, 6.0, 10.0], -5.2, 9.2, 0.60, media);
    buildCropZone({ scene, crop: twin.crop, twinData: twin, positions: pos, leafTex, isGreenhouse: true, media, showHeatmap, heatGrid, stageOverride, onRegisterClick });
    const nftPos = buildNftChannels(13.2, -4.8, 8.8, 4);
    buildCropZone({ scene, crop: twin.crop, twinData: twin, positions: nftPos, leafTex, isGreenhouse: true, media: 'nft', showHeatmap, heatGrid, stageOverride, onRegisterClick });
    placementsForIot.push({ crop: twin.crop, x: 0.0, yBase: 0.32, z: 2.0 });
  }

  buildIotDevices({ scene, twin, placements: placementsForIot, isGreenhouse: true, camHeads, onRegisterClick });

  return () => {
    leafTex.dispose();
    substrateTex.dispose();
    concreteTex.dispose();
    padTex.dispose();
    weedMatTex.dispose();
    insectNetTex.dispose();
  };
}
