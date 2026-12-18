import * as THREE from 'three';
import { createSolarCellTexture } from './materials';

/**
 * Add a physically routed pipeline or electrical conduit with subtle directional flow markers.
 * Colors:
 *  - Raw/Filtered Water: #0284c7
 *  - Nutrient Solution:  #0d9488
 *  - Drain Return:       #64748b
 *  - Electrical / Solar: #d97706
 */
export function addConnectedLine({ scene, points, color, radius = 0.032, pulseCount = 4, speed = 0.22, flowPaths }) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const tube = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 24, radius, 8, false),
    new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.2 })
  );
  tube.castShadow = true;
  scene.add(tube);

  if (pulseCount > 0 && flowPaths) {
    const markerMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const pulses = [];
    for (let i = 0; i < pulseCount; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.45, 7, 7), markerMat);
      scene.add(m);
      pulses.push({ mesh: m, t: i / pulseCount });
    }
    flowPaths.push({ curve, pulses, speed });
  }
}

/** Build glass-partitioned Fertigation & Water Management Room with complete water pathway. */
export function buildFertigationRoom({ scene, twin, flowPaths, onRegisterClick }) {
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6f2f8,
    transparent: true,
    opacity: 0.18,
    roughness: 0.08,
    side: THREE.DoubleSide,
  });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.35 });

  // Head-house room enclosure (x: -14.5..-2.5, z: -12.6..-7.8)
  const roomShell = new THREE.Mesh(new THREE.BoxGeometry(12.2, 3.6, 4.8), glassMat);
  roomShell.position.set(-8.5, 1.8, -10.2);
  scene.add(roomShell);

  const floorPad = new THREE.Mesh(
    new THREE.BoxGeometry(12.4, 0.08, 5.0),
    new THREE.MeshStandardMaterial({ color: 0xdbe2e8, roughness: 0.8 })
  );
  floorPad.position.set(-8.5, 0.04, -10.2);
  floorPad.receiveShadow = true;
  scene.add(floorPad);

  // Structural corner mullions & top fascia beam for Fertigation room
  for (const fx of [-14.6, -8.5, -2.4]) {
    for (const fz of [-12.6, -7.8]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.6, 0.12), frameMat);
      post.position.set(fx, 1.8, fz);
      scene.add(post);
    }
  }
  const fertFascia = new THREE.Mesh(new THREE.BoxGeometry(12.3, 0.14, 4.9), frameMat);
  fertFascia.position.set(-8.5, 3.6, -10.2);
  scene.add(fertFascia);

  const fert = twin.fertigation_plan || {};
  const irr = twin.irrigation || {};

  // 1. Raw Water Tank + Rainwater Harvesting Tank + Sight-Glass Level Tubes
  const tanks = [
    { x: -13.3, z: -10.8, r: 0.78, h: 2.4, col: 0x0284c7, fill: 0.82, title: 'Raw Water Reservoir (5,000 L)', hw: 'HDPE UV-Stabilized Storage + Level Transmitter' },
    { x: -11.4, z: -10.8, r: 0.62, h: 2.1, col: 0x0369a1, fill: 0.76, title: 'Rainwater Harvesting Tank (3,000 L)', hw: 'Roof Gutter Downspout Collector + First-Flush Diverter' },
    { x: -7.8, z: -10.8, r: 0.50, h: 1.75, col: 0x0d9488, fill: 0.85, title: 'Tank A — Calcium & Iron Concentrate', hw: 'Calcium Nitrate + KNO3 + Fe-EDTA + Dosatron Injector' },
    { x: -6.4, z: -10.8, r: 0.50, h: 1.75, col: 0x15803d, fill: 0.80, title: 'Tank B — Phosphate, Sulfate & Micros', hw: 'MAP + MKP + SOP + MgSO4 + Trace Elements' },
    { x: -5.0, z: -10.8, r: 0.40, h: 1.45, col: 0xd97706, fill: 0.68, title: 'Acid / pH Buffer Tank', hw: 'Dilute Acid Dosing Reservoir (Review-Only)' },
  ];

  tanks.forEach((tk) => {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(tk.r, tk.r, tk.h, 24),
      new THREE.MeshPhysicalMaterial({ color: tk.col, roughness: 0.25, clearcoat: 0.45 })
    );
    body.position.set(tk.x, tk.h / 2 + 0.08, tk.z);
    body.castShadow = true;
    scene.add(body);

    // Ribbed structural hoops + sight-glass gauge on front face
    const hoop = new THREE.Mesh(new THREE.CylinderGeometry(tk.r + 0.02, tk.r + 0.02, 0.06, 24), frameMat);
    hoop.position.set(tk.x, tk.h * 0.52, tk.z);
    const sight = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, tk.h * 0.78, 8), new THREE.MeshStandardMaterial({ color: 0xe2e8f0 }));
    sight.position.set(tk.x, tk.h * 0.48, tk.z + tk.r + 0.02);
    const sightFill = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, tk.h * 0.74 * tk.fill, 8), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    sightFill.position.set(tk.x, 0.14 + (tk.h * 0.74 * tk.fill) / 2, tk.z + tk.r + 0.03);
    scene.add(hoop, sight, sightFill);

    const lid = new THREE.Mesh(new THREE.CylinderGeometry(tk.r * 0.4, tk.r * 0.4, 0.1, 14), frameMat);
    lid.position.set(tk.x, tk.h + 0.12, tk.z);
    scene.add(lid);

    onRegisterClick(body, {
      category: 'Fertigation & Water',
      title: tk.title,
      status: 'ONLINE (SIMULATED)',
      hardware: tk.hw,
      data_source: 'Simulated telemetry',
      metrics: [
        { label: 'Tank Level', value: '82', unit: '%' },
        { label: 'Daily Irrig Ref', value: irr.gross_l_reference ?? '--', unit: 'L/day' },
        { label: 'Est Feed EC', value: fert.estimated_feed_ec_ds_m ?? '--', unit: 'dS/m' },
        { label: 'Target pH', value: fert.target_ph_range?.join('–') || '5.5–6.5', unit: 'pH' },
      ],
    });
  });

  // 2. Sand & Disc Filtration Skid
  const filterGroup = new THREE.Group();
  for (let i = 0; i < 2; i++) {
    const canister = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 1.15, 14),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.55, roughness: 0.35 })
    );
    canister.position.set(-9.7 + i * 0.65, 0.66, -10.4);
    canister.castShadow = true;
    filterGroup.add(canister);
  }
  scene.add(filterGroup);
  onRegisterClick(filterGroup, {
    category: 'Water Filtration',
    title: 'Dual-Media Sand & 130µm Disc Filter Skid',
    status: 'ONLINE (SIMULATED)',
    hardware: 'Twin Media Vessels + Backwash Valve + Differential Pressure Gauge',
    data_source: 'Simulated telemetry',
    metrics: [
      { label: 'Inlet Pressure', value: '2.4', unit: 'bar' },
      { label: 'ΔP Across Filter', value: '0.18', unit: 'bar' },
    ],
  });

  // 3. Main Irrigation Pump + Dosing Skid + Inline EC/pH + Flowmeter + Fertigation Controller
  const pump = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.26, 0.62, 14),
    new THREE.MeshStandardMaterial({ color: 0x0369a1, metalness: 0.6, roughness: 0.3 })
  );
  pump.rotation.z = Math.PI / 2;
  pump.position.set(-9.4, 0.42, -9.0);
  pump.castShadow = true;
  scene.add(pump);
  onRegisterClick(pump, {
    category: 'Water Pumping',
    title: 'Main VFD Irrigation Pump & Manifold',
    status: 'STANDBY / SCHEDULED',
    hardware: '3 HP Stainless Multistage Pump + Inline Flowmeter + Pressure Sensor',
    data_source: 'Simulated telemetry',
    metrics: [
      { label: 'Flow Capacity', value: '68', unit: 'L/min' },
      { label: 'Line Pressure', value: '2.1', unit: 'bar' },
      { label: 'Daily Ref', value: irr.gross_l_reference ?? '--', unit: 'L/day' },
    ],
  });

  // Inline EC / pH Probe Manifold + Automated Fertigation Controller Cabinet
  const fertCtrl = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 1.85, 0.55),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35 })
  );
  fertCtrl.position.set(-3.6, 1.0, -9.2);
  fertCtrl.castShadow = true;
  scene.add(fertCtrl);
  const hmi = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 0.45), new THREE.MeshBasicMaterial({ color: 0x0ea5e9 }));
  hmi.position.set(-3.6, 1.35, -8.91);
  scene.add(hmi);

  onRegisterClick(fertCtrl, {
    category: 'Fertigation Controller',
    title: 'Automated Fertigation & EC/pH Controller',
    status: 'REVIEW-ONLY (NO AUTO-DOSING)',
    hardware: 'Inline EC/pH Probes + Venturi Dosing Pumps + 3-Zone Solenoid Manifold',
    data_source: 'Simulated telemetry',
    metrics: [
      { label: 'Feed EC', value: twin.feed_ec_ds_m ?? fert.estimated_feed_ec_ds_m ?? '--', unit: 'dS/m' },
      { label: 'Feed pH', value: twin.feed_ph ?? '6.1', unit: 'pH' },
      { label: 'Weekly Schedule', value: `Week ${fert.week ?? '--'}`, unit: 'A/B Split' },
    ],
  });

  // Physically Connected Water -> Filtration -> Dosing -> Zone Distribution Headers
  addConnectedLine({ scene, points: [[-13.3, 0.4, -10.0], [-10.2, 0.4, -10.0], [-9.4, 0.4, -9.0]], color: 0x0284c7, radius: 0.045, pulseCount: 4, speed: 0.25, flowPaths });
  addConnectedLine({ scene, points: [[-9.0, 0.4, -9.0], [-6.8, 0.4, -9.0], [-4.2, 0.4, -9.0]], color: 0x0d9488, radius: 0.045, pulseCount: 5, speed: 0.24, flowPaths });
  // Sub-main distribution headers to Zone 1 (Tomato), Zone 2 (Capsicum), Zone 3 (Gerbera)
  addConnectedLine({ scene, points: [[-4.2, 0.35, -8.6], [-11.5, 0.25, -7.2], [-11.5, 0.25, -5.0]], color: 0x0d9488, radius: 0.036, pulseCount: 4, speed: 0.22, flowPaths });
  addConnectedLine({ scene, points: [[-4.2, 0.35, -8.6], [0.0, 0.25, -7.2], [0.0, 0.25, -5.0]], color: 0x0d9488, radius: 0.036, pulseCount: 4, speed: 0.22, flowPaths });
  addConnectedLine({ scene, points: [[-4.2, 0.35, -8.6], [11.5, 0.25, -7.2], [11.5, 0.25, -5.0]], color: 0x0d9488, radius: 0.036, pulseCount: 4, speed: 0.22, flowPaths });
}

/** Build SCADA Controller Room + Solar PV Array + Inverter + Energy Flow Conduits. */
export function buildScadaAndSolar({ scene, twin, flowPaths, onRegisterClick }) {
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.3 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6f2f8,
    transparent: true,
    opacity: 0.18,
    roughness: 0.08,
    side: THREE.DoubleSide,
  });

  // SCADA & Electrical Control Room (x: 1.5..8.5, z: -12.6..-7.8)
  const room = new THREE.Mesh(new THREE.BoxGeometry(7.0, 3.6, 4.8), glassMat);
  room.position.set(5.0, 1.8, -10.2);
  scene.add(room);

  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 0.08, 5.0),
    new THREE.MeshStandardMaterial({ color: 0xdbe2e8, roughness: 0.8 })
  );
  floor.position.set(5.0, 0.04, -10.2);
  floor.receiveShadow = true;
  scene.add(floor);

  const scadaRack = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 2.2, 1.1),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.38 })
  );
  scadaRack.position.set(4.5, 1.15, -10.4);
  scadaRack.castShadow = true;
  scene.add(scadaRack);

  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.85), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
  screen.position.set(4.5, 1.55, -9.83);
  scene.add(screen);

  // Inverter + Distribution Breaker Panel
  const invBox = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 1.7, 0.55),
    new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.5 })
  );
  invBox.position.set(7.0, 0.95, -10.4);
  scene.add(invBox);

  const solarKw = twin.solar_radiation_w_m2 ? Number((twin.solar_radiation_w_m2 * 0.016).toFixed(2)) : 5.4;
  onRegisterClick(scadaRack, {
    category: 'SCADA & Energy',
    title: 'SCADA Controller & Electrical Room',
    status: 'ONLINE (SIMULATED)',
    hardware: 'Industrial PLC + Azure IoT Edge Gateway + Managed Switch + 15kWp Hybrid Inverter',
    data_source: 'Simulated telemetry',
    metrics: [
      { label: 'Solar Output', value: solarKw, unit: 'kW' },
      { label: 'Facility Load', value: '4.1', unit: 'kW' },
      { label: 'Net Balance', value: `+${(solarKw - 4.1).toFixed(2)}`, unit: 'kW' },
      { label: 'Gateway Link', value: 'MQTT/TLS', unit: 'Ready' },
    ],
  });

  // Solar PV Array outside back wall (5 ground-mounted monocrystalline bifacial tables)
  const solarTex = createSolarCellTexture();
  for (let i = 0; i < 5; i++) {
    const px = -1.5 + i * 3.1;
    const panelFrame = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.05, 1.82), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.7, roughness: 0.25 }));
    panelFrame.position.set(px, 1.54, -15.6);
    panelFrame.rotation.x = 0.44;
    panelFrame.castShadow = true;
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.06, 1.7),
      new THREE.MeshPhysicalMaterial({ map: solarTex, color: 0xffffff, metalness: 0.35, roughness: 0.14, clearcoat: 0.85 })
    );
    panel.position.set(px, 1.56, -15.6);
    panel.rotation.x = 0.44;
    panel.castShadow = true;
    scene.add(panelFrame, panel);

    for (const dx of [-0.95, 0.95]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.55, 6), frameMat);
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

  // Amber Electrical Conduits: Solar -> Inverter/SCADA -> Fertigation Pump & Exhaust Fans
  addConnectedLine({ scene, points: [[4.7, 1.2, -14.8], [7.0, 1.2, -10.6], [4.5, 1.4, -10.4]], color: 0xd97706, radius: 0.028, pulseCount: 5, speed: 0.30, flowPaths });
  addConnectedLine({ scene, points: [[4.5, 2.2, -10.4], [-3.6, 1.8, -9.2]], color: 0xd97706, radius: 0.024, pulseCount: 4, speed: 0.28, flowPaths });
  addConnectedLine({ scene, points: [[4.5, 2.2, -10.4], [4.5, 4.4, 0.0], [0.0, 2.8, 11.8]], color: 0xd97706, radius: 0.024, pulseCount: 5, speed: 0.26, flowPaths });
}

/** Build detailed Outdoor Automated Weather Station (AWS). */
export function buildWeatherStation({ scene, twin, pos = [-21.5, 0, 11.5], spinningParts, onRegisterClick }) {
  const grp = new THREE.Group();
  grp.position.set(pos[0], pos[1], pos[2]);

  const metalMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.72, roughness: 0.28 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });

  // Galvanized mast + concrete footing
  const footing = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.16, 0.9), new THREE.MeshStandardMaterial({ color: 0xcbd5e1 }));
  footing.position.y = 0.08;
  grp.add(footing);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 4.0, 10), metalMat);
  mast.position.y = 2.08;
  mast.castShadow = true;
  grp.add(mast);

  // Cross-arm
  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.05), metalMat);
  arm.position.y = 3.55;
  grp.add(arm);

  // Louvered radiation shield (Temp/RH)
  const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.36, 12), whiteMat);
  shield.position.set(-0.52, 3.25, 0);
  grp.add(shield);

  // Pyranometer (solar radiation sensor)
  const pyra = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.08, 12), metalMat);
  pyra.position.set(0.55, 3.63, 0);
  grp.add(pyra);

  // Wind direction vane arrow
  const vane = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.36, 6), new THREE.MeshStandardMaterial({ color: 0x0284c7 }));
  vane.rotation.z = -Math.PI / 2;
  vane.position.set(-0.62, 3.72, 0);
  grp.add(vane);

  // Spinning 3-cup anemometer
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

  // Tipping-bucket rain gauge on lower bracket
  const rainGauge = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.32, 12), whiteMat);
  rainGauge.position.set(0.45, 2.15, 0);
  grp.add(rainGauge);

  // Solar power panel + telemetry enclosure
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
