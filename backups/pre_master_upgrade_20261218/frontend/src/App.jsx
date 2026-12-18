import React, { useEffect, useState } from 'react';
import { Box, Camera, Cpu, Droplets, Map as MapIcon, Sprout, TrendingUp } from 'lucide-react';
import { api } from './api';
import Scene3D from './components/Scene3D';
import TelemetryVisualsPanel from './components/TelemetryVisualsPanel';
import SporeCamPanel from './components/SporeCamPanel';
import GisHeatmapPanel from './components/GisHeatmapPanel';
import YieldOptPanel from './components/YieldOptPanel';
import FertigationPanel from './components/FertigationPanel';

const NAV_ITEMS = [
  { id: 'twin3d', label: '3D Twin', Icon: Box },
  { id: 'iot', label: 'Dashboard', Icon: Cpu },
  { id: 'fertigation', label: 'Fertigation', Icon: Droplets },
  { id: 'yield', label: 'Yield AI', Icon: TrendingUp },
  { id: 'sporecam', label: 'SporeCam', Icon: Camera },
  { id: 'gis', label: 'GIS Map', Icon: MapIcon },
];

export default function App() {
  const [fields, setFields] = useState([]);
  const [catalog, setCatalog] = useState(null);
  const [systemMode, setSystemMode] = useState('greenhouse');
  const [viewMode, setViewMode] = useState('unified');
  const [selectedField, setSelectedField] = useState('tom-gh-01');
  const [twin, setTwin] = useState(null);
  const [unifiedData, setUnifiedData] = useState(null);
  const [heatmaps, setHeatmaps] = useState(null);
  const [tab, setTab] = useState('twin3d');
  const [scenario, setScenario] = useState('normal');
  const [autoStream, setAutoStream] = useState(false);
  const [activeLayer, setActiveLayer] = useState('temperature_c');
  const [showHeatmap3D, setShowHeatmap3D] = useState(false);
  const [inspectedEntity, setInspectedEntity] = useState(null);
  const [selectedDeviceId, setSelectedDeviceId] = useState('spore-cam');
  const [triggers, setTriggers] = useState({ coolingOn: false, irrigationOpen: false, ventsOpen: false });

  const loadData = async (fid, sys) => {
    const [t, h, u] = await Promise.all([api.twin(fid), api.heatmaps(fid), api.unified(sys)]);
    setTwin(t);
    setHeatmaps(h);
    setUnifiedData(u);
    const codes = new Set((t.alerts || []).map((a) => a.code));
    setTriggers((prev) => ({
      coolingOn: prev.coolingOn || codes.has('TEMP_EXTREME') || codes.has('HEAT_REPRO') || t.air_temp_c >= 29,
      irrigationOpen: prev.irrigationOpen || codes.has('SOIL_DEPLETION'),
      ventsOpen: prev.ventsOpen || codes.has('CONDENSATION_RISK') || codes.has('HUMID_NIGHT') || t.rh_pct >= 84,
    }));
  };

  useEffect(() => {
    Promise.all([api.fields(), api.catalog()]).then(([f, c]) => {
      setFields(f);
      setCatalog(c);
      if (f.length > 0) loadData(f[0].field_id, f[0].system);
    });
  }, []);

  useEffect(() => {
    if (selectedField) loadData(selectedField, systemMode);
  }, [selectedField, systemMode]);

  const handleSystemSwitch = (nextSys) => {
    setSystemMode(nextSys);
    setInspectedEntity(null);
    const currentCrop = twin?.crop || 'tomato';
    const match = fields.find((f) => f.system === nextSys && f.crop === currentCrop) || fields.find((f) => f.system === nextSys);
    if (match) setSelectedField(match.field_id);
  };

  useEffect(() => {
    if (!autoStream) return;
    const id = setInterval(async () => {
      if (viewMode === 'unified') await api.seedAll(scenario);
      else await api.stepSim(selectedField, scenario);
      await loadData(selectedField, systemMode);
    }, 5000);
    return () => clearInterval(id);
  }, [autoStream, selectedField, systemMode, viewMode, scenario]);

  const handleStep = async () => {
    if (viewMode === 'unified') await api.seedAll(scenario);
    else await api.stepSim(selectedField, scenario);
    await loadData(selectedField, systemMode);
  };

  const yfPred = twin?.yield_forecast?.prediction;

  return (
    <div className="app-frame">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon"><Sprout size={18} /></div>
          <div>
            <div className="brand-title">AI Agricultural Digital Twin</div>
            <div className="brand-sub">
              {twin?.farm_name || 'Loading...'} · {systemMode === 'greenhouse' ? 'Venlo Polyhouse' : 'Open-Field Plot'} · Simulated Data
            </div>
          </div>
        </div>

        <div className="toolbar">
          <div className="seg-group">
            <button className={`seg-btn ${systemMode === 'greenhouse' ? 'active' : ''}`} onClick={() => handleSystemSwitch('greenhouse')}>
              Greenhouse
            </button>
            <button className={`seg-btn ${systemMode === 'open_field' ? 'active' : ''}`} onClick={() => handleSystemSwitch('open_field')}>
              Open Field
            </button>
          </div>

          <div className="seg-group">
            <button className={`seg-btn ${viewMode === 'unified' ? 'active' : ''}`} onClick={() => setViewMode('unified')}>
              All 3 Crops
            </button>
            <button className={`seg-btn ${viewMode === 'single' ? 'active' : ''}`} onClick={() => setViewMode('single')}>
              Single Crop
            </button>
          </div>

          <select
            value={selectedField}
            onChange={(e) => {
              const f = fields.find((x) => x.field_id === e.target.value);
              if (f) setSystemMode(f.system);
              setSelectedField(e.target.value);
            }}
          >
            {fields
              .filter((f) => f.system === systemMode)
              .map((f) => (
                <option key={f.field_id} value={f.field_id}>
                  {f.crop.toUpperCase()} · {f.cultivar}
                </option>
              ))}
          </select>

          <select value={scenario} onChange={(e) => setScenario(e.target.value)}>
            <option value="normal">Optimal Diurnal</option>
            <option value="heatwave">Heatwave Stress</option>
            <option value="monsoon_blight">Monsoon / Blight</option>
            <option value="spore_outbreak">Spore Outbreak</option>
            <option value="drought_stress">Moisture Deficit</option>
            <option value="salinity_spike">Salinity / pH Drift</option>
          </select>

          <button className="btn-primary" onClick={handleStep}>Simulate</button>
          <button className="btn" onClick={() => setAutoStream(!autoStream)}>
            {autoStream ? 'Pause' : 'Live 5s'}
          </button>
        </div>
      </header>

      <div className="workspace">
        <aside className="rail">
          {NAV_ITEMS.map(({ id, label, Icon }) => (
            <button key={id} className={`rail-btn ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)} title={label}>
              <Icon size={18} />
              <span>{label}</span>
            </button>
          ))}
        </aside>

        <main className="content">
          {tab === 'twin3d' && twin && (
            <div className="twin-stage">
              <Scene3D
                twin={twin}
                unifiedData={unifiedData}
                viewMode={viewMode}
                heatmaps={heatmaps}
                activeLayer={activeLayer}
                showHeatmap={showHeatmap3D}
                triggers={triggers}
                onSelectEntity={(ent) => setInspectedEntity(ent)}
              />

              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto' }}>
                <div className="mini-stats">
                  <div className="mini-stat">
                    <div className="k">Climate &amp; VPD</div>
                    <div className="v">{twin.air_temp_c}°C · {twin.rh_pct}%</div>
                    <div className="s">VPD {twin.vpd_kpa} kPa</div>
                  </div>
                  <div className="mini-stat">
                    <div className="k">Root VWC &amp; EC</div>
                    <div className="v">{twin.soil_vwc ?? '--'}</div>
                    <div className="s">EC {twin.root_ec_ds_m ?? '--'} dS/m</div>
                  </div>
                  <div className="mini-stat">
                    <div className="k">Spore Cam</div>
                    <div className="v">{twin.last_spore_cam?.spore_count_m3 ?? 0}/m³</div>
                    <div className="s">Risk {Math.round((twin.disease_risk?.risk_probability_72h || 0) * 100)}%</div>
                  </div>
                  <div className="mini-stat">
                    <div className="k">AI Yield</div>
                    <div className="v">{yfPred?.predicted_yield ?? '--'}</div>
                    <div className="s">{yfPred?.unit}</div>
                  </div>
                </div>

                <div style={{ borderTop: '1px solid #e5e7eb', paddingTop: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <h2 style={{ margin: 0 }}>{inspectedEntity ? inspectedEntity.title : '3D Inspector'}</h2>
                    {inspectedEntity && (
                      <button className="btn" style={{ padding: '2px 7px', fontSize: 11 }} onClick={() => setInspectedEntity(null)}>Clear</button>
                    )}
                  </div>

                  {inspectedEntity ? (
                    <>
                      <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
                        <span className="badge sky">{inspectedEntity.category}</span>
                        <span className={`badge ${inspectedEntity.status?.includes('ALERT') ? 'danger' : ''}`}>{inspectedEntity.status}</span>
                      </div>
                      <div style={{ fontSize: 11.5, color: '#475569', marginBottom: 6 }}>{inspectedEntity.hardware}</div>
                      <div className="metric-grid">
                        {(inspectedEntity.metrics || []).slice(0, 4).map((m, i) => (
                          <div key={i} className="metric-chip">
                            <div className="k">{m.label}</div>
                            <div className="v">{m.value ?? '--'} {m.unit}</div>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <div style={{ fontSize: 12, color: '#64748b' }}>
                      Click any 3D crop bay, tank, fan, cooling pad, solar panel, weather station, or IoT probe.
                    </div>
                  )}
                </div>

                <div style={{ borderTop: '1px solid #e5e7eb', paddingTop: 10 }}>
                  <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, marginBottom: 6 }}>
                    <input type="checkbox" checked={showHeatmap3D} onChange={(e) => setShowHeatmap3D(e.target.checked)} />
                    3D Canopy Heatmap
                  </label>
                  <select value={activeLayer} onChange={(e) => setActiveLayer(e.target.value)} style={{ width: '100%' }}>
                    <option value="temperature_c">Temperature (°C)</option>
                    <option value="soil_vwc">Soil Moisture (VWC)</option>
                    <option value="nutrient_ec_ds_m">Nutrient EC (dS/m)</option>
                    <option value="disease_risk">Disease Risk</option>
                    <option value="yield_suitability_pct">Yield Distribution %</option>
                    <option value="ndvi">NDVI Canopy Vigor</option>
                  </select>
                </div>

                <div style={{ borderTop: '1px solid #e5e7eb', paddingTop: 10 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', marginBottom: 6 }}>ACTIVE TRIGGERS (3D LINKED)</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    {[
                      ['coolingOn', 'Cooling Pads & Fans (Temp ≥ 29°C)'],
                      ['irrigationOpen', 'Drip Solenoid Valves (VWC Trigger)'],
                      ['ventsOpen', 'Ridge Roof Vents (RH ≥ 84%)'],
                    ].map(([k, lbl]) => (
                      <label key={k} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, background: triggers[k] ? '#dcfce7' : '#f8fafc', padding: '5px 8px', borderRadius: 7, border: '1px solid #e5e7eb', cursor: 'pointer' }}>
                        <span>{lbl}</span>
                        <input
                          type="checkbox"
                          checked={triggers[k]}
                          onChange={(e) => setTriggers({ ...triggers, [k]: e.target.checked })}
                        />
                      </label>
                    ))}
                  </div>
                </div>

                <div style={{ borderTop: '1px solid #e5e7eb', paddingTop: 10 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', marginBottom: 6 }}>STATUS ({twin.alerts?.length || 0} ALERTS)</div>
                  {twin.alerts?.length === 0 ? (
                    <div className="alert-item info" style={{ marginBottom: 0 }}>All parameters inside target bounds.</div>
                  ) : (
                    twin.alerts.slice(0, 2).map((a, i) => (
                      <div key={i} className={`alert-item ${a.level}`}>
                        <strong>{a.code}</strong> — {a.action}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'iot' && twin && (
            <TelemetryVisualsPanel
              twin={twin}
              unifiedData={unifiedData}
              triggers={triggers}
              selectedDeviceId={selectedDeviceId}
              onSelectDevice={setSelectedDeviceId}
            />
          )}

          {tab === 'sporecam' && <SporeCamPanel twin={twin} scenario={scenario} />}
          {tab === 'gis' && <GisHeatmapPanel twin={twin} heatmaps={heatmaps} activeLayer={activeLayer} setActiveLayer={setActiveLayer} />}
          {tab === 'yield' && <YieldOptPanel twin={twin} />}
          {tab === 'fertigation' && <FertigationPanel twin={twin} catalog={catalog} />}
        </main>
      </div>
    </div>
  );
}
