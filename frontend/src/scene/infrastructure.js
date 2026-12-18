import * as THREE from 'three';
import { createSolarCellTexture } from './materials';

/**
 * Add a physically routed pipeline or electrical conduit with directional flow droplets.
 * Colors:
 *  - Raw/Filtered Water: #0284c7
 *  - Nutrient Solution:  #0d9488
 *  - Electrical / Solar: #d97706
 */
export function addConnectedLine({ scene, points, color, radius = 0.032, pulseCount = 4, speed = 0.22, flowPaths }) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const tube = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 24, radius, 8, false),
    new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.25 })
  );
  tube.castShadow = true;
  scene.add(tube);

  if (pulseCount > 0 && flowPaths) {
    const markerMat = new THREE.MeshBasicMaterial({ color: color === 0xd97706 ? 0xfbbf24 : 0x38bdf8 });
    const pulses = [];
    for (let i = 0; i < pulseCount; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.45, 7, 7), markerMat);
      scene.add(m);
      pulses.push({ mesh: m, t: i / pulseCount });
    }
    flowPaths.push({ curve, pulses, speed });
  }
}

/**
 * Glass-walled West/North Utility Annex:
 * - COMP_FERT: Glass-cylinder liquid tanks (Raw, Rain, Stock A, Stock B, Acid, Mixer) + Venturi + Probes
 * - COMP_CTRL_IOT: SCADA rack, IoT gateway, inverter, battery bank & rooftop Solar PV
 * - COMP_GERM: Multi-tier steel Germination Nursery racks with plug trays & magenta LED bars
 */
export function buildFertigationRoom({ scene, twin, flowPaths, onRegisterClick }) {
  const glassWallMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff2fb,
    transparent: true,
    opacity: 0.20,
    roughness: 0.08,
    clearcoat: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const galvMat = new THREE.MeshStandardMaterial({ color: 0xc9d3dc, metalness: 0.62, roughness: 0.28 });
  const solutionGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6f4fa,
    transparent: true,
    opacity: 0.28,
    roughness: 0.06,
    clearcoat: 1.0,
    depthWrite: false,
  });

  // Clean glass partition enclosure (no heavy opaque dark ceiling!)
  const roomShell = new THREE.Mesh(new THREE.BoxGeometry(12.2, 3.6, 4.8), glassWallMat);
  roomShell.position.set(-8.5, 1.84, -10.2);
  scene.add(roomShell);

  const floorPad = new THREE.Mesh(
    new THREE.BoxGeometry(12.4, 0.08, 5.0),
    new THREE.MeshStandardMaterial({ color: 0xe6eaee, roughness: 0.8 })
  );
  floorPad.position.set(-8.5, 0.04, -10.2);
  floorPad.receiveShadow = true;
  scene.add(floorPad);

  for (const fx of [-14.6, -8.5, -2.4]) {
    for (const fz of [-12.6, -7.8]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 3.6, 8), galvMat);
      post.position.set(fx, 1.84, fz);
      scene.add(post);
    }
  }

  const fert = twin.fertigation_plan || {};
  const irr = twin.irrigation || {};

  // Translucent glass cylinder tanks wrapping colored inner liquid level cylinders
  const tanks = [
    { x: -13.3, z: -10.8, r: 0.76, h: 2.35, col: 0x0ea5e9, fill: 0.82, title: 'Raw Water Reservoir (5,000 L)', hw: 'Glass-Sight HDPE Tank + Level Transmitter' },
    { x: -11.4, z: -10.8, r: 0.60, h: 2.05, col: 0x0284c7, fill: 0.76, title: 'Rainwater Harvesting Tank (3,000 L)', hw: 'Sawtooth Gutter Collector + First-Flush Diverter' },
    { x: -7.9, z: -10.8, r: 0.48, h: 1.75, col: 0x10b981, fill: 0.85, title: 'Stock Tank A (Ca + NO₃ + Fe)', hw: 'Translucent Cylinder + Venturi Dosatron A' },
    { x: -6.5, z: -10.8, r: 0.48, h: 1.75, col: 0x3b82f6, fill: 0.80, title: 'Stock Tank B (P + K + Mg + Micros)', hw: 'Translucent Cylinder + Venturi Dosatron B' },
    { x: -5.2, z: -10.8, r: 0.38, h: 1.45, col: 0xf59e0b, fill: 0.66, title: 'Acid / pH Buffer Tank', hw: 'Dilute Acid Dosing Reservoir (Review-Only)' },
  ];

  tanks.forEach((tk) => {
    const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(tk.r + 0.04, tk.r + 0.04, 0.08, 22), galvMat);
    baseRing.position.set(tk.x, 0.12, tk.z);
    scene.add(baseRing);

    const liquidH = (tk.h - 0.15) * tk.fill;
    const liquid = new THREE.Mesh(
      new THREE.CylinderGeometry(tk.r * 0.90, tk.r * 0.90, liquidH, 20),
      new THREE.MeshPhysicalMaterial({ color: tk.col, roughness: 0.15, transparent: true, opacity: 0.84 })
    );
    liquid.position.set(tk.x, 0.16 + liquidH / 2, tk.z);
    scene.add(liquid);

    const glassShell = new THREE.Mesh(new THREE.CylinderGeometry(tk.r, tk.r, tk.h, 24), solutionGlassMat);
    glassShell.position.set(tk.x, tk.h / 2 + 0.12, tk.z);
    scene.add(glassShell);

    const lid = new THREE.Mesh(new THREE.CylinderGeometry(tk.r * 0.96, tk.r * 0.96, 0.06, 20), galvMat);
    lid.position.set(tk.x, tk.h + 0.12, tk.z);
    scene.add(lid);

    onRegisterClick(glassShell, {
      category: 'Fertigation & Water',
      title: tk.title,
      status: 'ONLINE (SIMULATED)',
      hardware: tk.hw,
      data_source: 'Simulated telemetry',
      metrics: [
        { label: 'Tank Level', value: String(Math.round(tk.fill * 100)), unit: '%' },
        { label: 'Daily Irrig Ref', value: irr.gross_l_reference ?? '--', unit: 'L/day' },
        { label: 'Est Feed EC', value: fert.estimated_feed_ec_ds_m ?? '--', unit: 'dS/m' },
        { label: 'Target pH', value: fert.target_ph_range?.join('–') || '5.5–6.5', unit: 'pH' },
      ],
    });
  });

  // Teal Mixing Tank + Venturi Rack + Glowing EC/pH Probes + Filtration
  const mixTank = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.35, 18), new THREE.MeshPhysicalMaterial({ color: 0x0d9488, roughness: 0.25 }));
  mixTank.position.set(-9.6, 0.78, -9.2);
  scene.add(mixTank);

  for (let i = 0; i < 2; i++) {
    const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.05, 14), galvMat);
    canister.position.set(-10.8 + i * 0.56, 0.62, -9.2);
    scene.add(canister);
  }
  // Glowing inline EC & pH probe indicators
  const probeEc = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.28, 8), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  probeEc.position.set(-8.6, 0.95, -9.0);
  const probePh = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.28, 8), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
  probePh.position.set(-8.3, 0.95, -9.0);
  scene.add(probeEc, probePh);

  // Main Pump + Fertigation HMI Cabinet (bright stainless/slate instead of pitch black)
  const pump = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.58, 14), new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.55, roughness: 0.3 }));
  pump.rotation.z = Math.PI / 2;
  pump.position.set(-12.2, 0.38, -9.0);
  scene.add(pump);
  onRegisterClick(pump, {
    category: 'Water Pumping',
    title: 'Main VFD Irrigation Pump & Venturi Skid',
    status: 'STANDBY / SCHEDULED',
    hardware: '3 HP Stainless Multistage Pump + Inline Flowmeter + EC/pH Probes',
    data_source: 'Simulated telemetry',
    metrics: [
      { label: 'Flow Capacity', value: '68', unit: 'L/min' },
      { label: 'Line Pressure', value: '2.1', unit: 'bar' },
      { label: 'Daily Ref', value: irr.gross_l_reference ?? '--', unit: 'L/day' },
    ],
  });

  const fertCtrl = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.75, 0.48), new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.4, roughness: 0.35 }));
  fertCtrl.position.set(-3.6, 0.95, -9.2);
  scene.add(fertCtrl);
  const hmi = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.42), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
  hmi.position.set(-3.6, 1.32, -8.95);
  scene.add(hmi);
  onRegisterClick(fertCtrl, {
    category: 'Fertigation Controller',
    title: 'Automated Fertigation & EC/pH Controller',
    status: 'REVIEW-ONLY (NO AUTO-DOSING)',
    hardware: 'Inline EC/pH Probes + Venturi Dosing Rack + 3-Zone Solenoid Manifold',
    data_source: 'Simulated telemetry',
    metrics: [
      { label: 'Feed EC', value: twin.feed_ec_ds_m ?? fert.estimated_feed_ec_ds_m ?? '--', unit: 'dS/m' },
      { label: 'Feed pH', value: twin.feed_ph ?? '6.1', unit: 'pH' },
      { label: 'Weekly Schedule', value: `Week ${fert.week ?? '--'}`, unit: 'A/B Split' },
    ],
  });

  // Connected Water -> Filtration -> Mixing -> Zone Distribution Headers
  addConnectedLine({ scene, points: [[-13.3, 0.4, -10.0], [-12.2, 0.4, -9.0], [-9.6, 0.4, -9.2]], color: 0x0284c7, radius: 0.042, pulseCount: 5, speed: 0.25, flowPaths });
  addConnectedLine({ scene, points: [[-9.6, 0.4, -9.2], [-6.8, 0.4, -9.0], [-4.2, 0.4, -9.0]], color: 0x0d9488, radius: 0.042, pulseCount: 5, speed: 0.24, flowPaths });
  addConnectedLine({ scene, points: [[-4.2, 0.35, -8.6], [-11.5, 0.25, -7.2], [-11.5, 0.25, -5.0]], color: 0x0d9488, radius: 0.034, pulseCount: 5, speed: 0.22, flowPaths });
  addConnectedLine({ scene, points: [[-4.2, 0.35, -8.6], [0.0, 0.25, -7.2], [0.0, 0.25, -5.0]], color: 0x0d9488, radius: 0.034, pulseCount: 5, speed: 0.22, flowPaths });
  addConnectedLine({ scene, points: [[-4.2, 0.35, -8.6], [11.5, 0.25, -7.2], [11.5, 0.25, -5.0]], color: 0x0d9488, radius: 0.034, pulseCount: 5, speed: 0.22, flowPaths });
}

/** Build Glass-Partitioned SCADA/IoT Control Room, Germination Nursery (LED shelves), and Solar PV Array. */
export function buildScadaAndSolar({ scene, twin, flowPaths, onRegisterClick }) {
  const galvMat = new THREE.MeshStandardMaterial({ color: 0xc9d3dc, metalness: 0.62, roughness: 0.28 });
  const glassWallMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff2fb,
    transparent: true,
    opacity: 0.20,
    roughness: 0.08,
    clearcoat: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // 1. COMP_CTRL_IOT: SCADA + IoT + Inverter + Battery Bank (x: 1.5..8.5, z: -12.6..-7.8)
  const room = new THREE.Mesh(new THREE.BoxGeometry(7.0, 3.6, 4.8), glassWallMat);
  room.position.set(5.0, 1.84, -10.2);
  scene.add(room);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.08, 5.0), new THREE.MeshStandardMaterial({ color: 0xe6eaee, roughness: 0.8 }));
  floor.position.set(5.0, 0.04, -10.2);
  floor.receiveShadow = true;
  scene.add(floor);

  const scadaRack = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.05, 0.95), new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.35, roughness: 0.38 }));
  scadaRack.position.set(3.8, 1.1, -10.4);
  scadaRack.castShadow = true;
  scene.add(scadaRack);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.8), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
  screen.position.set(3.8, 1.5, -9.91);
  scene.add(screen);

  // Inverter + 48V LiFePO4 Battery Bank
  const invBox = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.5, 0.5), new THREE.MeshStandardMaterial({ color: 0x234b37, roughness: 0.35 }));
  invBox.position.set(6.1, 0.88, -10.4);
  const battBank = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 0.55), galvMat);
  battBank.position.set(7.5, 0.65, -10.4);
  scene.add(invBox, battBank);

  const solarKw = twin.solar_radiation_w_m2 ? Number((twin.solar_radiation_w_m2 * 0.016).toFixed(2)) : 5.4;
  onRegisterClick(scadaRack, {
    category: 'SCADA & Energy',
    title: 'SCADA Controller, Inverter & Battery Room',
    status: 'ONLINE (SIMULATED)',
    hardware: 'Industrial PLC + Azure IoT Edge Gateway + 15kWp Inverter + LiFePO4 Bank',
    data_source: 'Simulated telemetry',
    metrics: [
      { label: 'Solar Output', value: solarKw, unit: 'kW' },
      { label: 'Facility Load', value: '4.1', unit: 'kW' },
      { label: 'Net Balance', value: `+${(solarKw - 4.1).toFixed(2)}`, unit: 'kW' },
      { label: 'Gateway Link', value: 'MQTT/TLS', unit: 'Ready' },
    ],
  });

  // 2. COMP_GERM: Multi-Tier Germination Nursery Rack with Plug Trays & Magenta Grow LEDs (x: 10.2..16.8, z: -12.4..-8.0)
  const germGlass = new THREE.Mesh(new THREE.BoxGeometry(6.6, 3.6, 4.4), glassWallMat);
  germGlass.position.set(13.5, 1.84, -10.2);
  scene.add(germGlass);
  const germFloor = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.08, 4.6), new THREE.MeshStandardMaterial({ color: 0xe6eaee, roughness: 0.8 }));
  germFloor.position.set(13.5, 0.04, -10.2);
  scene.add(germFloor);

  const nurseryRack = new THREE.Group();
  const trayMat = new THREE.MeshStandardMaterial({ color: 0x2e6f40, roughness: 0.7 });
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xd946ef });
  for (const rx of [11.8, 15.2]) {
    for (let tier = 0; tier < 3; tier++) {
      const ty = 0.65 + tier * 0.85;
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.05, 1.6), galvMat);
      shelf.position.set(rx, ty, -10.2);
      const tray = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.08, 1.35), trayMat);
      tray.position.set(rx, ty + 0.06, -10.2);
      const ledBar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.03, 0.14), ledMat);
      ledBar.position.set(rx, ty + 0.56, -10.2);
      nurseryRack.add(shelf, tray, ledBar);
    }
    for (const px of [-1.25, 1.25]) {
      for (const pz of [-0.75, 0.75]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.75, 6), galvMat);
        post.position.set(rx + px, 1.4, -10.2 + pz);
        nurseryRack.add(post);
      }
    }
  }
  scene.add(nurseryRack);
  onRegisterClick(nurseryRack, {
    category: 'Germination Nursery',
    title: 'Multi-Tier Germination & Plug Propagation Nursery',
    status: 'LED PHOTOPERIOD ACTIVE',
    hardware: '3-Tier Galvanized Propagation Racks + Full-Spectrum Magenta LED Bars',
    data_source: 'Facility layout',
    metrics: [
      { label: 'Plug Trays', value: '12', unit: 'trays' },
      { label: 'Nursery Temp', value: '25.5', unit: '°C' },
      { label: 'PPFD', value: '180', unit: 'µmol/m²/s' },
    ],
  });

  // 3. Solar PV Array behind back wall (5 ground-mounted monocrystalline bifacial tables)
  const solarTex = createSolarCellTexture();
  for (let i = 0; i < 5; i++) {
    const px = -1.5 + i * 3.1;
    const panelFrame = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.05, 1.82), galvMat);
    panelFrame.position.set(px, 1.54, -15.6);
    panelFrame.rotation.x = 0.44;
    panelFrame.castShadow = true;
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.06, 1.7),
      new THREE.MeshPhysicalMaterial({ map: solarTex, color: 0xffffff, metalness: 0.32, roughness: 0.14, clearcoat: 0.85 })
    );
    panel.position.set(px, 1.56, -15.6);
    panel.rotation.x = 0.44;
    panel.castShadow = true;
    scene.add(panelFrame, panel);

    for (const dx of [-0.95, 0.95]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.55, 6), galvMat);
      post.position.set(px + dx, 0.78, -15.6);
      scene.add(post);
    }

    onRegisterClick(panel, {
      category: 'Solar Energy',
      title: `Solar PV Array Table #${i + 1}`,
      status: 'GENERATING (SIMULATED)',
      hardware: '450W Monocrystalline Bifacial PV + DC Combiner',
      data_source: 'Simulated telemetry',
      metrics: [
        { label: 'Irradiance', value: twin.solar_radiation_w_m2 ?? 480, unit: 'W/m²' },
        { label: 'Array Power', value: solarKw, unit: 'kW' },
      ],
    });
  }

  // Amber Electrical Conduits
  addConnectedLine({ scene, points: [[4.7, 1.2, -14.8], [6.1, 1.2, -10.6], [3.8, 1.4, -10.4]], color: 0xd97706, radius: 0.026, pulseCount: 5, speed: 0.30, flowPaths });
  addConnectedLine({ scene, points: [[3.8, 2.1, -10.4], [-3.6, 1.7, -9.2]], color: 0xd97706, radius: 0.022, pulseCount: 4, speed: 0.28, flowPaths });
  addConnectedLine({ scene, points: [[3.8, 2.1, -10.4], [3.8, 4.3, 0.0], [0.0, 2.8, 11.8]], color: 0xd97706, radius: 0.022, pulseCount: 5, speed: 0.26, flowPaths });
}

/** Build detailed Outdoor Automated Weather Station (AWS). */
export function buildWeatherStation({ scene, twin, pos = [-21.5, 0, 11.5], spinningParts, onRegisterClick }) {
  const grp = new THREE.Group();
  grp.position.set(pos[0], pos[1], pos[2]);

  const metalMat = new THREE.MeshStandardMaterial({ color: 0xb8c4cf, metalness: 0.68, roughness: 0.28 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });

  const footing = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.16, 0.9), new THREE.MeshStandardMaterial({ color: 0xd5dce2 }));
  footing.position.y = 0.08;
  grp.add(footing);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 4.0, 10), metalMat);
  mast.position.y = 2.08;
  mast.castShadow = true;
  grp.add(mast);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.05), metalMat);
  arm.position.y = 3.55;
  grp.add(arm);

  const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.36, 12), whiteMat);
  shield.position.set(-0.52, 3.25, 0);
  grp.add(shield);

  const pyra = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.08, 12), metalMat);
  pyra.position.set(0.55, 3.63, 0);
  grp.add(pyra);

  const vane = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.36, 6), new THREE.MeshStandardMaterial({ color: 0x0284c7 }));
  vane.rotation.z = -Math.PI / 2;
  vane.position.set(-0.62, 3.72, 0);
  grp.add(vane);

  const anem = new THREE.Group();
  anem.position.set(0, 4.15, 0);
  for (let c = 0; c < 3; c++) {
    const a = (c / 3) * Math.PI * 2;
    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.015, 0.015), metalMat);
    rod.position.set(Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16);
    rod.rotation.y = -a;
    anem.add(rod);
    const cup = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), metalMat);
    cup.position.set(Math.cos(a) * 0.31, 0, Math.sin(a) * 0.31);
    anem.add(cup);
  }
  grp.add(anem);
  spinningParts.push({ mesh: anem, axis: 'y', speed: 0.09 });

  const rainGauge = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.32, 12), whiteMat);
  rainGauge.position.set(0.45, 2.15, 0);
  grp.add(rainGauge);

  const pv = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.03, 0.36),
    new THREE.MeshStandardMaterial({ color: 0x1e3a8a, metalness: 0.5 })
  );
  pv.position.set(0, 2.55, 0.24);
  pv.rotation.x = 0.45;
  grp.add(pv);

  const loggerBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.22), whiteMat);
  loggerBox.position.set(0, 1.75, 0.15);
  grp.add(loggerBox);

  scene.add(grp);
  onRegisterClick(grp, {
    category: 'Outside Weather Station',
    title: 'Automated Weather Station (AWS)',
    status: 'ONLINE (SIMULATED)',
    hardware: '3-Cup Anemometer + Wind Vane + Pyranometer + Tipping Rain Gauge + SHT35 Shield',
    data_source: 'Simulated telemetry',
    metrics: [
      { label: 'Outside Temp', value: twin.air_temp_c, unit: '°C' },
      { label: 'Outside RH', value: twin.rh_pct, unit: '%' },
      { label: 'Solar Radiation', value: twin.solar_radiation_w_m2 ?? 0, unit: 'W/m²' },
      { label: 'Wind Speed', value: twin.wind_speed_m_s ?? 1.8, unit: 'm/s' },
      { label: 'Rain Rate', value: twin.rain_mm_hr ?? 0, unit: 'mm/h' },
    ],
  });
}
