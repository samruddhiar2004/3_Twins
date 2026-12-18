import * as THREE from 'three';

/**
 * Place dense, realistic physical IoT sensors across all bays:
 * - 2 Canopy Climate/CO2/PAR nodes per zone (North & South transects)
 * - 2 Dual-depth TEROS-12 soil probes per zone (15 & 30 cm)
 * - Leaf & Crown Wetness + IR Canopy sensors
 * - Inline Water Pressure / Flow transducers
 * - Rail / Tripod Spore Cams
 */
export function buildIotDevices({ scene, twin, placements, isGreenhouse, camHeads, onRegisterClick }) {
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.35 });
  const climateAccent = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3 });
  const soilAccent = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.3 });
  const leafAccent = new THREE.MeshStandardMaterial({ color: 0x7c3aed, roughness: 0.3 });

  const spore = twin.last_spore_cam || {};
  const sporeAlert = (spore.spore_count_m3 || 0) >= 450 || (spore.foliar_lesion_pct || 0) >= 3.0;

  placements.forEach((p) => {
    // Place 2 transect Climate/CO2/PAR stations per crop zone (front & back)
    for (const zOff of [-3.6, 3.6]) {
      const climGrp = new THREE.Group();
      climGrp.position.set(p.x - 0.5, p.yBase, p.z + zOff);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.5, 8), darkMetal);
      pole.position.y = 0.75;
      climGrp.add(pole);

      const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.25, 12), whiteMat);
      shield.position.y = 1.35;
      climGrp.add(shield);

      const parHead = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.06, 10), climateAccent);
      parHead.position.y = 1.52;
      climGrp.add(parHead);

      // LoRa / MQTT antenna
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.008, 0.24, 5), darkMetal);
      ant.position.set(0.08, 1.56, 0);
      climGrp.add(ant);

      scene.add(climGrp);
      onRegisterClick(climGrp, {
        category: 'Env IoT',
        title: `Canopy Climate, CO2 & PAR Node (${p.crop.toUpperCase()})`,
        status: 'SIMULATED ONLINE',
        hardware: 'Sensirion SHT35 + MH-Z19B CO2 + Apogee SQ-500 PAR',
        data_source: 'Simulated telemetry',
        metrics: [
          { label: 'Air Temp', value: twin.air_temp_c, unit: '°C' },
          { label: 'Rel. Humidity', value: twin.rh_pct, unit: '%' },
          { label: 'Air VPD', value: twin.vpd_kpa, unit: 'kPa' },
          { label: 'CO2', value: twin.co2_ppm ?? '--', unit: 'ppm' },
          { label: 'PAR', value: twin.par_umol_m2_s ?? '--', unit: 'µmol/m²/s' },
        ],
      });
    }

    // Place 2 Dual-Depth Soil Moisture / EC / pH Probes per zone
    for (const [dx, dz] of [[0.45, -1.8], [-0.35, 2.6]]) {
      const probeGrp = new THREE.Group();
      probeGrp.position.set(p.x + dx, p.yBase, p.z + dz);

      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.14, 10), soilAccent);
      collar.position.y = 0.07;
      probeGrp.add(collar);

      const logger = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.1), whiteMat);
      logger.position.set(0.11, 0.24, 0);
      probeGrp.add(logger);

      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.18, 5), darkMetal);
      ant.position.set(0.11, 0.41, 0);
      probeGrp.add(ant);

      scene.add(probeGrp);
      onRegisterClick(probeGrp, {
        category: 'Root Zone',
        title: `Dual-Depth Soil Probe (${p.crop.toUpperCase()})`,
        status: 'SIMULATED ONLINE',
        hardware: 'METER TEROS-12 (15 cm & 30 cm VWC/EC/Temp) + Root pH',
        data_source: 'Simulated telemetry',
        metrics: [
          { label: 'VWC 15cm', value: twin.soil_vwc_15 ?? '--', unit: 'm³/m³' },
          { label: 'VWC 30cm', value: twin.soil_vwc_30 ?? '--', unit: 'm³/m³' },
          { label: 'Soil Temp', value: twin.soil_temp_c ?? '--', unit: '°C' },
          { label: 'Root EC', value: twin.root_ec_ds_m ?? '--', unit: 'dS/m' },
          { label: 'Root pH', value: twin.root_ph ?? '--', unit: 'pH' },
        ],
      });
    }

    // Leaf & Crown Wetness + IR Canopy Sensor
    const leafGrp = new THREE.Group();
    leafGrp.position.set(p.x + 0.25, p.yBase + 0.48, p.z - 0.1);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.08), leafAccent);
    blade.rotation.x = 0.25;
    leafGrp.add(blade);
    scene.add(leafGrp);
    onRegisterClick(leafGrp, {
      category: 'Crop Health IoT',
      title: `Leaf & Crown Wetness + IR (${p.crop.toUpperCase()})`,
      status: twin.leaf_wet || twin.crown_wet ? 'WET WARNING' : 'SIMULATED ONLINE',
      hardware: 'PHYTOS-31 Dielectric Leaf Wetness + MLX90614 IR Canopy Temp',
      data_source: 'Simulated telemetry',
      metrics: [
        { label: 'Leaf Temp', value: twin.leaf_temp_c ?? '--', unit: '°C' },
        { label: 'Leaf VPD', value: twin.leaf_vpd_kpa ?? '--', unit: 'kPa' },
        { label: 'Leaf Wet', value: twin.leaf_wet ? 'WET' : 'DRY', unit: '' },
        { label: 'Crown Wet', value: twin.crown_wet ? 'WET' : 'DRY', unit: '' },
      ],
    });
  });

  // Spore Cam & Thermal Canopy Vision Units
  const camPositions = isGreenhouse
    ? [
        [-12.6, 4.15, 1.0],
        [-0.4, 4.15, 1.0],
        [9.0, 4.15, 1.0],
      ]
    : [
        [-11.9, 2.5, 1.5],
        [0.0, 2.5, 1.5],
        [11.9, 2.5, 1.5],
      ];

  camPositions.forEach((cp, idx) => {
    const camGrp = new THREE.Group();
    camGrp.position.set(cp[0], cp[1], cp[2]);

    if (!isGreenhouse) {
      const tripod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, cp[1], 8), darkMetal);
      tripod.position.y = -cp[1] / 2;
      camGrp.add(tripod);
    } else {
      const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 6), darkMetal);
      hanger.position.y = 0.27;
      camGrp.add(hanger);
    }

    const housing = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.22, 0.28),
      new THREE.MeshStandardMaterial({ color: sporeAlert ? 0xdc2626 : 0x0f172a, roughness: 0.35 })
    );
    camGrp.add(housing);

    const intake = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 10), darkMetal);
    intake.position.set(0.16, -0.14, 0);
    camGrp.add(intake);

    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.09, 12), climateAccent);
    lens.position.set(-0.08, -0.13, 0);
    camGrp.add(lens);

    scene.add(camGrp);
    camHeads.push(camGrp);
    onRegisterClick(camGrp, {
      category: 'Spore Cam',
      title: `Spore Cam & Thermal Vision #${idx + 1} (${spore.camera_id || 'cam'})`,
      status: sporeAlert ? 'SPORE ALERT (SIMULATED)' : 'SCANNING (SIMULATED)',
      hardware: '12MP IMX477 RGB + Cyclone Air Spore Sampler + MLX90640 IR',
      data_source: 'Simulated telemetry',
      metrics: [
        { label: 'Airborne Spores', value: spore.spore_count_m3 ?? 0, unit: 'spores/m³' },
        { label: 'Foliar Lesion', value: spore.foliar_lesion_pct ?? 0, unit: '%' },
        { label: 'Canopy ΔT', value: spore.canopy_thermal_delta_c ?? 0, unit: '°C' },
        { label: 'CV Pathogen', value: spore.dominant_spore_class || 'none', unit: '' },
      ],
    });
  });
}
