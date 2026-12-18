import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

type CampusMode = 'greenhouse' | 'combined' | 'open_field';
type TabId = 'overview' | 'climate' | 'fertigation' | 'techniques' | 'aiml';

const API_BASE =
  (import.meta as any).env?.VITE_API_BASE ||
  (window.location.port === '8080'
    ? ''
    : localStorage.getItem('twin_gateway_url') || 'http://10.0.2.2:8080');

interface CampusState {
  location: { name: string; lat: number; lon: number };
  updated_utc: string;
  dat: number;
  approval_required: boolean;
  climate: any;
  aws_open_field: any;
  polyhouse_daily: any;
  fertigation: any;
  ml: any;
  forecast_48h: any[];
  twins: Record<string, any>;
  hotspots: Record<string, { title: string; crop: string; farming_techniques: string[]; scouting_sop: string }>;
}

const CAMERA_PRESETS: Record<string, { pos: [number, number, number]; target: [number, number, number]; label: string }> = {
  gh_overview: { pos: [-17, 9, 13], target: [2, 1.3, 0], label: 'Polyhouse Overview' },
  tomato_gh: { pos: [-9.5, 2.7, -4.0], target: [2.5, 1.1, -4.0], label: 'Tomato GH' },
  gerbera_gh: { pos: [-9.5, 2.2, 0.0], target: [2.5, 0.6, 0.0], label: 'Gerbera GH' },
  capsicum_gh: { pos: [-9.5, 2.6, 4.0], target: [2.5, 1.0, 4.0], label: 'Capsicum GH' },
  iot_room: { pos: [21.5, 3.2, 6.2], target: [16.0, 1.1, 0.5], label: 'IoT & Fertigation Room' },
  climate_hw: { pos: [17.0, 3.8, -8.5], target: [6.0, 1.8, 0.0], label: 'Fans & Cooling Pad' },
  open_field: { pos: [19.0, 9.5, 28.0], target: [2.0, 0.7, 17.0], label: 'Open Field + AWS' },
  full_campus: { pos: [28.0, 21.0, 29.0], target: [2.0, 0.8, 6.0], label: 'Combined Campus' },
};

const appEl = document.getElementById('app')!;
appEl.innerHTML = `
  <div class="layout">
    <header class="topbar">
      <div class="brand">
        <h1>Baramati 3D Digital Twin</h1>
        <span class="badge">REVIEW ONLY • NO AUTO-ACTUATION</span>
        <span class="badge ok" id="conn-badge">Loading Live Data...</span>
      </div>
      <div class="controls-row">
        <button class="btn active" data-mode="greenhouse">Greenhouse Twin</button>
        <button class="btn" data-mode="combined">Combined Campus</button>
        <button class="btn" data-mode="open_field">Open-Field Model</button>
        <button class="btn" id="toggle-thermal">Thermal Overlay</button>
        <button class="btn" id="toggle-ndvi">Sentinel-2 NDVI</button>
        <button class="btn" id="refresh-btn">Refresh Live</button>
      </div>
    </header>

    <div class="viewport-wrap">
      <canvas id="three-canvas"></canvas>
      <div class="hud-chips" id="hud-chips"></div>
      <div class="toast" id="pick-toast">Click any crop bed, tank, fan, IoT rack, or AWS mast in 3D to inspect SOP &amp; telemetry.</div>
      <div class="camera-bar" id="camera-bar"></div>
    </div>

    <aside class="sidebar">
      <div class="tabs">
        <button class="tab-btn active" data-tab="overview">Crops</button>
        <button class="tab-btn" data-tab="climate">Climate</button>
        <button class="tab-btn" data-tab="fertigation">Fertigation</button>
        <button class="tab-btn" data-tab="techniques">SOPs</button>
        <button class="tab-btn" data-tab="aiml">AI / ML</button>
      </div>
      <div class="panel-body" id="panel-body"></div>
    </aside>
  </div>
`;

// Three.js Scene Setup
const canvas = document.getElementById('three-canvas') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d1b15);
scene.fog = new THREE.FogExp2(0x0d1b15, 0.009);

const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 250);
camera.position.set(...CAMERA_PRESETS.gh_overview.pos);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.maxPolarAngle = Math.PI / 2 - 0.03;
controls.target.set(...CAMERA_PRESETS.gh_overview.target);

// Lighting
scene.add(new THREE.HemisphereLight(0xd9f7ff, 0x263829, 0.95));
const sunLight = new THREE.DirectionalLight(0xfff4dd, 2.2);
sunLight.position.set(24, 34, 18);
sunLight.castShadow = true;
scene.add(sunLight);
const fillLight = new THREE.DirectionalLight(0x9be2ff, 0.55);
fillLight.position.set(-20, 14, -15);
scene.add(fillLight);

// Ground Plane
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(140, 140),
  new THREE.MeshStandardMaterial({ color: 0x16261d, roughness: 0.95 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.11;
scene.add(ground);

// Model Groups & Animated References
const polyhouseGroup = new THREE.Group();
const iotGroup = new THREE.Group();
const openFieldGroup = new THREE.Group();
const ndviGroup = new THREE.Group();
ndviGroup.visible = false;
scene.add(polyhouseGroup, iotGroup, openFieldGroup, ndviGroup);

const animRefs = {
  exhaustRotors: [] as THREE.Object3D[],
  circRotors: [] as THREE.Object3D[],
  shadeScreen: null as THREE.Object3D | null,
  coolingPad: null as THREE.Mesh | null,
  tankALiquid: null as THREE.Object3D | null,
  tankBLiquid: null as THREE.Object3D | null,
  iotLeds: null as THREE.Mesh | null,
  anemometer: null as THREE.Object3D | null,
  dripPipes: [] as THREE.Mesh[],
  thermalTargets: [] as { mesh: THREE.Mesh; origColor: THREE.Color }[],
};

let campusMode: CampusMode = 'greenhouse';
let activeTab: TabId = 'overview';
let selectedHotspot = 'Bed_Gerbera_GH';
let thermalEnabled = false;
let ndviEnabled = false;
let liveState: CampusState | null = null;
let simOverride: any = null;
let targetCamPos = new THREE.Vector3(...CAMERA_PRESETS.gh_overview.pos);
let targetLookAt = new THREE.Vector3(...CAMERA_PRESETS.gh_overview.target);
let cameraAnimating = false;

function flyTo(presetKey: string) {
  const p = CAMERA_PRESETS[presetKey];
  if (!p) return;
  targetCamPos.set(...p.pos);
  targetLookAt.set(...p.target);
  cameraAnimating = true;
}

function setMode(mode: CampusMode) {
  campusMode = mode;
  document.querySelectorAll('[data-mode]').forEach((el) => {
    el.classList.toggle('active', (el as HTMLElement).dataset.mode === mode);
  });
  if (mode === 'greenhouse') {
    openFieldGroup.visible = false;
    polyhouseGroup.visible = true;
    iotGroup.visible = true;
    flyTo('gh_overview');
  } else if (mode === 'open_field') {
    openFieldGroup.visible = true;
    polyhouseGroup.visible = true;
    iotGroup.visible = true;
    flyTo('open_field');
  } else {
    openFieldGroup.visible = true;
    polyhouseGroup.visible = true;
    iotGroup.visible = true;
    flyTo('full_campus');
  }
  renderSidebar();
}

// Render Camera Buttons
const camBar = document.getElementById('camera-bar')!;
Object.entries(CAMERA_PRESETS).forEach(([key, cfg]) => {
  const b = document.createElement('button');
  b.className = 'btn';
  b.textContent = cfg.label;
  b.onclick = () => {
    if (key === 'open_field' || key === 'full_campus') {
      openFieldGroup.visible = true;
    }
    flyTo(key);
  };
  camBar.appendChild(b);
});

// Load Blender .glb Models
const loader = new GLTFLoader();
function loadGlb(url: string, targetGroup: THREE.Group) {
  loader.load(url, (gltf) => {
    targetGroup.add(gltf.scene);
    gltf.scene.traverse((obj) => {
      if (obj.name.startsWith('Exhaust_Fan_Rotor')) animRefs.exhaustRotors.push(obj);
      if (obj.name.startsWith('Circ_Fan_Rotor')) animRefs.circRotors.push(obj);
      if (obj.name === 'Shade_Screen_Mesh') animRefs.shadeScreen = obj;
      if (obj.name === 'Cooling_Pad_Wall' && (obj as THREE.Mesh).isMesh) animRefs.coolingPad = obj as THREE.Mesh;
      if (obj.name === 'Tank_A_Liquid') animRefs.tankALiquid = obj;
      if (obj.name === 'Tank_B_Liquid') animRefs.tankBLiquid = obj;
      if (obj.name === 'IoT_Status_LEDs' && (obj as THREE.Mesh).isMesh) animRefs.iotLeds = obj as THREE.Mesh;
      if (obj.name === 'AWS_Anemometer_Rotor') animRefs.anemometer = obj;
      if (obj.name.startsWith('Drip_Line_') && (obj as THREE.Mesh).isMesh) animRefs.dripPipes.push(obj as THREE.Mesh);
      if (obj.name.startsWith('Bed_') && (obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        const mat = m.material as THREE.MeshStandardMaterial;
        if (mat && mat.color) animRefs.thermalTargets.push({ mesh: m, origColor: mat.color.clone() });
      }
    });
  });
}

loadGlb('/models/polyhouse_greenhouse.glb', polyhouseGroup);
loadGlb('/models/iot_fertigation_room.glb', iotGroup);
loadGlb('/models/open_field_zone.glb', openFieldGroup);
openFieldGroup.visible = false; // Start in Greenhouse focus per user workflow

// Load Sentinel-2 NDVI Terrain Grid onto Open-Field Plot
async function buildNdviGrid() {
  try {
    const res = await fetch(`${API_BASE}/api/maps/grid`);
    const data = await res.json();
    const ndvi: number[][] = data.layers.ndvi;
    const rows = ndvi.length;
    const cols = ndvi[0].length;
    const cellW = 1.65;
    const cellH = 1.25;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const val = ndvi[r][c] ?? 0.5;
        const col = new THREE.Color().setHSL(THREE.MathUtils.clamp((val - 0.1) * 0.4, 0, 0.36), 0.85, 0.45);
        const tile = new THREE.Mesh(
          new THREE.PlaneGeometry(cellW * 0.94, cellH * 0.94),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
        );
        tile.rotation.x = -Math.PI / 2;
        tile.position.set((c - cols / 2 + 0.5) * cellW, 0.35, 17.0 + (r - rows / 2 + 0.5) * cellH);
        ndviGroup.add(tile);
      }
    }
  } catch (e) {
    console.warn('NDVI grid unavailable', e);
  }
}
buildNdviGrid();

// Raycaster for Clicking 3D Objects
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
canvas.addEventListener('pointerdown', (ev) => {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects([polyhouseGroup, iotGroup, openFieldGroup], true);
  if (!hits.length) return;
  for (const h of hits) {
    let cur: THREE.Object3D | null = h.object;
    while (cur) {
      if (liveState?.hotspots && liveState.hotspots[cur.name]) {
        selectedHotspot = cur.name;
        activeTab = 'techniques';
        document.querySelectorAll('.tab-btn').forEach((t) => t.classList.toggle('active', (t as HTMLElement).dataset.tab === 'techniques'));
        document.getElementById('pick-toast')!.textContent = `Selected: ${liveState.hotspots[cur.name].title}`;
        renderSidebar();
        return;
      }
      if (cur.name.includes('Tank_') || cur.name.includes('IoT') || cur.name.includes('Fertigation')) {
        selectedHotspot = 'IoT_Room_Structure';
        activeTab = 'fertigation';
        document.querySelectorAll('.tab-btn').forEach((t) => t.classList.toggle('active', (t as HTMLElement).dataset.tab === 'fertigation'));
        document.getElementById('pick-toast')!.textContent = `Selected: ${cur.name} (IoT & Fertigation Room)`;
        renderSidebar();
        return;
      }
      if (cur.name.includes('Tomato_Plant_GH')) {
        selectedHotspot = 'Bed_Tomato_GH';
        renderSidebar();
        return;
      }
      if (cur.name.includes('Gerbera_Plant_GH')) {
        selectedHotspot = 'Bed_Gerbera_GH';
        renderSidebar();
        return;
      }
      if (cur.name.includes('Capsicum_Plant_GH')) {
        selectedHotspot = 'Bed_Capsicum_GH';
        renderSidebar();
        return;
      }
      cur = cur.parent;
    }
  }
});

// UI Wiring
document.querySelectorAll('[data-mode]').forEach((btn) => {
  btn.addEventListener('click', () => setMode((btn as HTMLElement).dataset.mode as CampusMode));
});

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeTab = (btn as HTMLElement).dataset.tab as TabId;
    document.querySelectorAll('.tab-btn').forEach((t) => t.classList.toggle('active', t === btn));
    renderSidebar();
  });
});

document.getElementById('toggle-thermal')!.addEventListener('click', (e) => {
  thermalEnabled = !thermalEnabled;
  (e.currentTarget as HTMLElement).classList.toggle('active', thermalEnabled);
  applyThermalOverlay();
});

document.getElementById('toggle-ndvi')!.addEventListener('click', (e) => {
  ndviEnabled = !ndviEnabled;
  (e.currentTarget as HTMLElement).classList.toggle('active', ndviEnabled);
  if (ndviEnabled) {
    openFieldGroup.visible = true;
    flyTo('open_field');
  }
  ndviGroup.visible = ndviEnabled;
});

document.getElementById('refresh-btn')!.addEventListener('click', () => loadCampusState(true));

function applyThermalOverlay() {
  const climate = (simOverride?.climate) || liveState?.climate;
  const temp = climate?.indoor_temp_c ?? 30;
  const tNorm = THREE.MathUtils.clamp((temp - 18) / 20, 0, 1);
  const heatColor = new THREE.Color().setHSL(0.62 - tNorm * 0.62, 0.9, 0.45);
  animRefs.thermalTargets.forEach(({ mesh, origColor }) => {
    const mat = mesh.material as THREE.MeshStandardMaterial;
    mat.color.copy(thermalEnabled ? heatColor : origColor);
  });
}

function renderHudChips() {
  const el = document.getElementById('hud-chips')!;
  if (!liveState) {
    el.innerHTML = `<div class="chip">Loading Baramati Telemetry...</div>`;
    return;
  }
  const cl = simOverride?.climate || liveState.climate;
  const aws = liveState.aws_open_field;
  el.innerHTML = `
    <div class="chip">Polyhouse Temp<strong>${cl.indoor_temp_c}°C (Δ +${cl.delta_temp_c}°C)</strong></div>
    <div class="chip">Polyhouse VPD<strong>${cl.indoor_vpd_kpa} kPa • RH ${cl.indoor_rh_pct}%</strong></div>
    <div class="chip">Fans / Shade<strong>${cl.hardware_drivers.exhaust_fan_duty_pct}% / ${cl.hardware_drivers.shade_screen_pct}%</strong></div>
    <div class="chip">AWS Outdoor<strong>${aws.air_temp_c}°C • ETo ${aws.completed_day.eto_mm}mm</strong></div>
    <div class="chip">Stage Age<strong>DAT ${liveState.dat}</strong></div>
  `;
}

function renderForecastSvg(curve: any[]): string {
  if (!curve?.length) return '';
  const w = 350, h = 110, pad = 16;
  const ptsT = curve.map((d, i) => {
    const x = pad + (i / Math.max(1, curve.length - 1)) * (w - pad * 2);
    const y = h - pad - THREE.MathUtils.clamp((d.gh_temp_c - 10) / 35, 0, 1) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  const ptsRisk = curve.map((d, i) => {
    const x = pad + (i / Math.max(1, curve.length - 1)) * (w - pad * 2);
    const y = h - pad - THREE.MathUtils.clamp(d.gh_early_blight_risk, 0, 1) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  return `
    <svg viewBox="0 0 ${w} ${h}" style="width:100%;background:#0a1510;border-radius:8px;">
      <polyline fill="none" stroke="#ff8a4c" stroke-width="2" points="${ptsT}" />
      <polyline fill="none" stroke="#4db8ff" stroke-width="2" points="${ptsRisk}" />
      <text x="10" y="12" fill="#ff8a4c" font-size="9">GH Temp (10-45C)</text>
      <text x="140" y="12" fill="#4db8ff" font-size="9">72h Fungal Risk (0-1)</text>
    </svg>
  `;
}

function renderSidebar() {
  const el = document.getElementById('panel-body')!;
  if (!liveState) {
    el.innerHTML = `<div class="card"><h3>Connecting to Twin Gateway (port 8080)...</h3></div>`;
    return;
  }
  const cl = simOverride?.climate || liveState.climate;
  const ml = simOverride?.ml || liveState.ml;
  const tw = liveState.twins || {};
  const fert = liveState.fertigation;

  if (activeTab === 'overview') {
    const tomGh = tw.tomato_greenhouse || {};
    const gerGh = tw.gerbera_greenhouse || {};
    const capGh = tw.capsicum_greenhouse || {};
    const tomOf = tw.tomato_open_field || {};
    const capOf = tw.capsicum_open_field || {};
    const allAlerts = [...(tomGh.alerts || []), ...(gerGh.alerts || []), ...(tomOf.alerts || [])];

    el.innerHTML = `
      <div class="card">
        <h3>Greenhouse Crops (DAT ${liveState.dat}) <span class="badge ok">Polyhouse</span></h3>
        <div class="kv-grid">
          <div class="kv"><small>Tomato GH</small><span>${tomGh.stage || 'fruit_enlargement'}</span></div>
          <div class="kv"><small>Gerbera GH</small><span>${gerGh.stage || 'bud_development'}</span></div>
          <div class="kv"><small>Capsicum GH</small><span>${capGh.stage || 'fruit_fill'}</span></div>
          <div class="kv"><small>VWC 15 / 30cm</small><span>${liveState.aws_open_field.soil_vwc_15} / ${liveState.aws_open_field.soil_vwc_30}</span></div>
        </div>
      </div>
      <div class="card">
        <h3>Open-Field Crops (Baramati AWS) <span class="badge">Open Field</span></h3>
        <div class="kv-grid">
          <div class="kv"><small>Tomato Open Field</small><span>${tomOf.stage || 'fruit_enlargement'}</span></div>
          <div class="kv"><small>Capsicum Open Field</small><span>${capOf.stage || 'fruit_fill'}</span></div>
          <div class="kv"><small>Tomato ETc / Irrig</small><span>${tomOf.irrigation?.etc_mm ?? '-'}mm / ${tomOf.irrigation?.gross_l_reference ?? '-'}L</span></div>
          <div class="kv"><small>Capsicum Irrig Ref</small><span>${capOf.irrigation_candidate_l ? Math.round(capOf.irrigation_candidate_l) + 'L' : '-'}</span></div>
        </div>
      </div>
      <div class="card">
        <h3>Active Review Alerts (${allAlerts.length})</h3>
        ${allAlerts.slice(0, 6).map((a: any) => `<div class="alert-item ${a.level === 'high' ? 'high' : ''}"><strong>${a.code}</strong>: ${a.action}</div>`).join('') || '<small>No active alerts.</small>'}
      </div>
    `;
  } else if (activeTab === 'climate') {
    const hw = cl.hardware_drivers;
    el.innerHTML = `
      <div class="card">
        <h3>Polyhouse Temperature &amp; VPD Control</h3>
        <div class="kv-grid">
          <div class="kv"><small>Indoor / Outdoor</small><span>${cl.indoor_temp_c}°C / ${cl.outdoor_temp_c}°C</span></div>
          <div class="kv"><small>Indoor RH / VPD</small><span>${cl.indoor_rh_pct}% / ${cl.indoor_vpd_kpa} kPa</span></div>
          <div class="kv"><small>Exhaust Fans</small><span>${hw.exhaust_fan_duty_pct}% Duty</span></div>
          <div class="kv"><small>Cooling Pad</small><span>${hw.cooling_pad_active ? 'RECOMMENDED' : 'STANDBY'}</span></div>
          <div class="kv"><small>Shade Screen</small><span>${hw.shade_screen_pct}% Closed</span></div>
          <div class="kv"><small>Side Curtains</small><span>${hw.side_curtain_open_pct}% Open</span></div>
        </div>
      </div>
      <div class="card">
        <h3>What-If Climate Simulator (Drives 3D Scene)</h3>
        <div class="slider-row">
          <label>Ambient Temp (°C) <strong id="lbl-amb-t">${simOverride?._ambT ?? cl.outdoor_temp_c}</strong></label>
          <input id="sl-amb-t" type="range" min="12" max="42" step="0.5" value="${simOverride?._ambT ?? cl.outdoor_temp_c}">
        </div>
        <div class="slider-row">
          <label>Ambient RH (%) <strong id="lbl-amb-rh">${simOverride?._ambRh ?? cl.outdoor_rh_pct}</strong></label>
          <input id="sl-amb-rh" type="range" min="15" max="95" step="1" value="${simOverride?._ambRh ?? cl.outdoor_rh_pct}">
        </div>
        <div class="slider-row">
          <label>Solar Radiation (W/m²) <strong id="lbl-sol">${simOverride?._sol ?? cl.solar_w_m2}</strong></label>
          <input id="sl-sol" type="range" min="0" max="1000" step="25" value="${simOverride?._sol ?? cl.solar_w_m2}">
        </div>
        <button class="btn" id="reset-sim-btn" style="width:100%">Reset to Live Baramati Open-Meteo</button>
      </div>
      <div class="card">
        <h3>Review-Only Climate Actions</h3>
        <ul class="sop-list">${cl.recommended_actions.map((x: string) => `<li>${x}</li>`).join('')}</ul>
      </div>
    `;
    const runSim = async () => {
      const t = parseFloat((document.getElementById('sl-amb-t') as HTMLInputElement).value);
      const rh = parseFloat((document.getElementById('sl-amb-rh') as HTMLInputElement).value);
      const sol = parseFloat((document.getElementById('sl-sol') as HTMLInputElement).value);
      const resp = await fetch(`${API_BASE}/api/campus/simulate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amb_temp_c: t, amb_rh_pct: rh, solar_w_m2: sol }),
      });
      simOverride = await resp.json();
      simOverride._ambT = t; simOverride._ambRh = rh; simOverride._sol = sol;
      applyThermalOverlay();
      renderHudChips();
      renderSidebar();
    };
    ['sl-amb-t', 'sl-amb-rh', 'sl-sol'].forEach((id) => {
      document.getElementById(id)?.addEventListener('change', runSim);
    });
    document.getElementById('reset-sim-btn')?.addEventListener('click', () => {
      simOverride = null;
      applyThermalOverlay();
      renderHudChips();
      renderSidebar();
    });
  } else if (activeTab === 'fertigation') {
    const g = fert.gerbera_ab_tanks;
    el.innerHTML = `
      <div class="card">
        <h3>IoT &amp; Two-Tank Fertigation (Week ${fert.current_week})</h3>
        <div class="alert-item">${fert.incompatibility_rule}</div>
        <small style="color:var(--muted)">${fert.schedule_pattern}</small>
      </div>
      <div class="card">
        <h3>Tank A — Calcium &amp; Nitrate (${g.bed_area_m2} m²)</h3>
        <table class="table">
          <tr><th>Product</th><th>g/event</th><th>kg/wk</th></tr>
          ${g.tank_a_products.map((p: any) => `<tr><td>${p.product}</td><td>${p.g_per_event}</td><td>${p.kg_week}</td></tr>`).join('')}
        </table>
      </div>
      <div class="card">
        <h3>Tank B — Phosphates, Sulfates &amp; Micros</h3>
        <table class="table">
          <tr><th>Product</th><th>g/event</th><th>kg/wk</th></tr>
          ${g.tank_b_products.map((p: any) => `<tr><td>${p.product}</td><td>${p.g_per_event}</td><td>${p.kg_week}</td></tr>`).join('')}
        </table>
      </div>
      <div class="card">
        <h3>Tomato &amp; Capsicum Cycle NPK Budgets (kg/ha)</h3>
        <ul class="sop-list">
          <li><strong>Tomato GH:</strong> ${fert.tomato_greenhouse_npk.total_kg_ha.join(':')} (138 DAT)</li>
          <li><strong>Tomato OF:</strong> ${fert.tomato_open_field_npk.total_kg_ha.join(':')} (150 DAT)</li>
          <li><strong>Capsicum GH:</strong> ${fert.capsicum_budgets.greenhouse_kg_ha.N}:${fert.capsicum_budgets.greenhouse_kg_ha.P2O5}:${fert.capsicum_budgets.greenhouse_kg_ha.K2O}</li>
        </ul>
      </div>
    `;
  } else if (activeTab === 'techniques') {
    const hs = liveState.hotspots[selectedHotspot] || Object.values(liveState.hotspots)[0];
    const buttons = Object.entries(liveState.hotspots).map(([k, v]) =>
      `<button class="btn ${k === selectedHotspot ? 'active' : ''}" data-hs="${k}" style="font-size:11px;padding:4px 7px;">${v.crop}</button>`
    ).join('');
    el.innerHTML = `
      <div class="card">
        <h3>3D Hotspot &amp; Farming Techniques</h3>
        <div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:10px;">${buttons}</div>
        <h4 style="color:#fff;font-size:13px;margin-bottom:6px;">${hs.title}</h4>
        <ul class="sop-list">${hs.farming_techniques.map((t: string) => `<li>${t}</li>`).join('')}</ul>
      </div>
      <div class="card">
        <h3>IPM Scouting Protocol</h3>
        <p style="font-size:12px;line-height:1.5;color:#dceee3;">${hs.scouting_sop}</p>
      </div>
    `;
    el.querySelectorAll('[data-hs]').forEach((b) => {
      b.addEventListener('click', () => {
        selectedHotspot = (b as HTMLElement).dataset.hs!;
        renderSidebar();
      });
    });
  } else if (activeTab === 'aiml') {
    el.innerHTML = `
      <div class="card">
        <h3>AI / ML Risk &amp; Yield Models <span class="badge">${ml.status}</span></h3>
        <div class="kv-grid">
          <div class="kv"><small>Tomato GH Early Blight 72h</small><span>${(ml.tomato_gh_early_blight_72h_prob * 100).toFixed(1)}%</span></div>
          <div class="kv"><small>Tomato OF Early Blight 72h</small><span>${(ml.tomato_of_early_blight_72h_prob * 100).toFixed(1)}%</span></div>
          <div class="kv"><small>Gerbera GH Botrytis 72h</small><span>${(ml.gerbera_gh_botrytis_72h_prob * 100).toFixed(1)}%</span></div>
          <div class="kv"><small>Capsicum GH Scenario</small><span>${ml.capsicum_gh_yield_scenario_kg_m2} kg/m²</span></div>
        </div>
        <p style="font-size:11px;color:#ffd37a;margin-top:8px;">${ml.disclaimer}</p>
      </div>
      <div class="card">
        <h3>48h Open-Meteo + Polyhouse Forecast Curve</h3>
        ${renderForecastSvg(liveState.forecast_48h)}
      </div>
    `;
  }
}

async function loadCampusState(force = false) {
  const badge = document.getElementById('conn-badge')!;
  badge.textContent = 'Syncing Baramati...';
  try {
    const res = await fetch(`${API_BASE}/api/campus/state${force ? '?refresh=true' : ''}`);
    liveState = await res.json();
    badge.textContent = `Live: Baramati (${liveState!.location.lat}, ${liveState!.location.lon})`;
    applyThermalOverlay();
    renderHudChips();
    renderSidebar();
  } catch (err) {
    badge.textContent = 'Gateway Offline';
    console.error(err);
  }
}
loadCampusState();

// Resize & Animation Loop
function resize() {
  const wrap = canvas.parentElement!;
  const w = wrap.clientWidth;
  const h = wrap.clientHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
window.addEventListener('resize', resize);
resize();

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();
  const elapsed = clock.getElapsedTime();

  const hw = (simOverride?.climate || liveState?.climate)?.hardware_drivers;
  const fanSpeed = ((hw?.exhaust_fan_duty_pct ?? 40) / 100) * 14.0;
  const hafSpeed = ((hw?.haf_circulation_duty_pct ?? 50) / 100) * 10.0;
  const shadePct = (hw?.shade_screen_pct ?? 50) / 100;

  animRefs.exhaustRotors.forEach((r) => { r.rotation.x += dt * fanSpeed; });
  animRefs.circRotors.forEach((r) => { r.rotation.x += dt * hafSpeed; });
  if (animRefs.anemometer) {
    animRefs.anemometer.rotation.y += dt * 4.5;
  }
  if (animRefs.shadeScreen) {
    const targetScaleX = Math.max(0.08, shadePct);
    animRefs.shadeScreen.scale.x += (targetScaleX - animRefs.shadeScreen.scale.x) * 0.08;
  }
  if (animRefs.coolingPad) {
    const mat = animRefs.coolingPad.material as THREE.MeshStandardMaterial;
    if (hw?.cooling_pad_active) {
      mat.emissive.setHex(0x0c4a6e);
      mat.emissiveIntensity = 0.35 + 0.15 * Math.sin(elapsed * 3.0);
    } else {
      mat.emissive.setHex(0x000000);
      mat.emissiveIntensity = 0.0;
    }
  }
  if (animRefs.iotLeds) {
    const mat = animRefs.iotLeds.material as THREE.MeshStandardMaterial;
    mat.emissiveIntensity = 1.5 + 1.5 * Math.sin(elapsed * 5.0);
  }
  if (animRefs.dripPipes.length) {
    const pulse = 0.15 + 0.15 * Math.sin(elapsed * 2.5);
    animRefs.dripPipes.forEach((p) => {
      const m = p.material as THREE.MeshStandardMaterial;
      if (m) { m.emissive.setHex(0x12486b); m.emissiveIntensity = pulse; }
    });
  }

  if (cameraAnimating) {
    camera.position.lerp(targetCamPos, 0.08);
    controls.target.lerp(targetLookAt, 0.08);
    if (camera.position.distanceTo(targetCamPos) < 0.08) {
      cameraAnimating = false;
    }
  }
  controls.update();
  renderer.render(scene, camera);
}
animate();
