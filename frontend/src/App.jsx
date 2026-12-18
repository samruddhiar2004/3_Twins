import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  Building2,
  Droplets,
  LayoutDashboard,
  Map as MapIcon,
  Microscope,
  Sprout,
  Trees,
} from 'lucide-react';
import { api } from './api';
import Scene3D from './components/Scene3D';
import OverviewPanel from './components/OverviewPanel';
import TelemetryVisualsPanel from './components/TelemetryVisualsPanel';
import SporeCamPanel from './components/SporeCamPanel';
import GisHeatmapPanel from './components/GisHeatmapPanel';
import AiIntelligencePanel from './components/AiIntelligencePanel';
import FertigationPanel from './components/FertigationPanel';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { id: 'greenhouse', label: 'Greenhouse', Icon: Building2 },
  { id: 'open_field', label: 'Open Field', Icon: Trees },
  { id: 'iot', label: 'Telemetry', Icon: Activity },
  { id: 'fertigation', label: 'Soil & Fert', Icon: Droplets },
  { id: 'sporecam', label: 'SporeCam', Icon: Microscope },
  { id: 'ai', label: 'AI & RAG', Icon: Bot },
  { id: 'gis', label: 'GIS & Maps', Icon: MapIcon },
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
  const [tab, setTab] = useState('overview');
  const [scenario, setScenario] = useState('normal');
  const [stageOverride, setStageOverride] = useState('auto');
  const [autoStream, setAutoStream] = useState(false);
  const [activeLayer, setActiveLayer] = useState('temperature_c');
  const [showHeatmap3D, setShowHeatmap3D] = useState(false);
  const [inspectorTab, setInspectorTab] = useState('inspect');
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
      coolingOn: prev.coolingOn || codes.has('TEMP_EXTREME') || codes.has('HEAT_REPRO') || (t.air_temp_c ?? 0) >= 29,
      irrigationOpen: prev.irrigationOpen || codes.has('SOIL_DEPLETION'),
      ventsOpen: prev.ventsOpen || codes.has('CONDENSATION_RISK') || codes.has('HUMID_NIGHT') || (t.rh_pct ?? 0) >= 84,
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

  const handleSystemSwitch = (nextSys, nextTab = null) => {
    setSystemMode(nextSys);
    setInspectedEntity(null);
    if (nextTab) setTab(nextTab);
    const currentCrop = twin?.crop || 'tomato';
    const match = fields.find((f) => f.system === nextSys && f.crop === currentCrop) || fields.find((f) => f.system === nextSys);
    if (match) setSelectedField(match.field_id);
  };

  const handleNavigateTwin = (fid, sys) => {
    setSystemMode(sys);
    setSelectedField(fid);
    setTab(sys);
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

  const is3dTab = tab === 'greenhouse' || tab === 'open_field';
  const yfPred = twin?.yield_forecast?.prediction;
  const climOpt = twin?.crop_config?.climate;

  return (
    <div className="app-frame">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon"><Sprout size={18} /></div>
          <div>
            <div className="brand-title">AgriTwin</div>
            <div className="brand-sub">
              {twin?.farm_name || 'Loading...'} · Simulated Telemetry
            </div>
          </div>
        </div>

        <div className="toolbar">
          <select
            value={selectedField}
            onChange={(e) => {
              const f = fields.find((x) => x.field_id === e.target.value);
              if (f) {
                setSystemMode(f.system);
                if (is3dTab) setTab(f.system);
              }
              setSelectedField(e.target.value);
            }}
          >
            {fields.map((f) => (
              <option key={f.field_id} value={f.field_id}>
                {f.system === 'greenhouse' ? 'GH' : 'OF'} · {f.crop.toUpperCase()}
              </option>
            ))}
          </select>

          <select value={scenario} onChange={(e) => setScenario(e.target.value)}>
            <option value="normal">Optimal Conditions</option>
            <option value="heatwave">Heatwave Stress</option>
            <option value="monsoon_blight">Monsoon / Blight</option>
            <option value="spore_outbreak">Spore Outbreak</option>
            <option value="drought_stress">Moisture Deficit</option>
            <option value="salinity_spike">Salinity / pH Drift</option>
            <option value="sensor_fault">Disconnected Sensor</option>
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
            <button
              key={id}
              className={`rail-btn ${tab === id ? 'active' : ''}`}
              onClick={() => {
                if (id === 'greenhouse' || id === 'open_field') {
                  handleSystemSwitch(id, id);
                } else {
                  setTab(id);
                }
              }}
              title={label}
            >
              <Icon size={17} />
              <span>{label}</span>
            </button>
          ))}
        </aside>

        <main className="content">
          {tab === 'overview' && <OverviewPanel onNavigateTwin={handleNavigateTwin} />}

          {is3dTab && twin && (
            <div className="twin-stage">
              <Scene3D
                twin={twin}
                unifiedData={unifiedData}
                viewMode={viewMode}
                heatmaps={heatmaps}
                activeLayer={activeLayer}
                showHeatmap={showHeatmap3D}
                stageOverride={stageOverride}
                triggers={triggers}
                onSelectEntity={(ent) => { setInspectedEntity(ent); setInspectorTab('inspect'); }}
              />

              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto' }}>
                <div className="mini-stats">
                  <div className="mini-stat">
                    <div className="k">Climate</div>
                    <div className="v">{twin.air_temp_c ?? 'N/A'}°C · {twin.rh_pct ?? '--'}%</div>
                    <div className="s">VPD {twin.vpd_kpa ?? '--'} kPa (Opt {climOpt?.vpd_opt_kpa?.join('–')})</div>
                  </div>
                  <div className="mini-stat">
                    <div className="k">Root Zone</div>
                    <div className="v" style={{ color: twin.soil_vwc == null ? 'var(--unavail)' : 'var(--text)' }}>
                      {twin.soil_vwc ?? 'UNAVAILABLE'}
                    </div>
                    <div className="s">EC {twin.root_ec_ds_m ?? 'N/A'} dS/m · pH {twin.root_ph ?? '--'}</div>
                  </div>
                  <div className="mini-stat">
                    <div className="k">Spore Load</div>
                    <div className="v">{twin.last_spore_cam?.spore_count_m3 ?? 0}/m³</div>
                    <div className="s">72h Risk {Math.round((twin.disease_risk?.risk_probability_72h || 0) * 100)}%</div>
                  </div>
                  <div className="mini-stat">
                    <div className="k">Est. Yield</div>
                    <div className="v">{yfPred?.predicted_yield ?? '--'}</div>
                    <div className="s">{yfPred?.unit}</div>
                  </div>
                </div>

                {/* Clean 2-tab switch inside the 3D sidebar to eliminate crowding */}
                <div className="seg-group" style={{ width: '100%' }}>
                  <button className={`seg-btn ${inspectorTab === 'inspect' ? 'active' : ''}`} style={{ flex: 1 }} onClick={() => setInspectorTab('inspect')}>
                    Inspect
                  </button>
                  <button className={`seg-btn ${inspectorTab === 'controls' ? 'active' : ''}`} style={{ flex: 1 }} onClick={() => setInspectorTab('controls')}>
                    3D Controls
                  </button>
                </div>

                {inspectorTab === 'inspect' ? (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <h2 style={{ margin: 0, fontSize: 13.5 }}>{inspectedEntity ? inspectedEntity.title : twin.farm_name}</h2>
                      {inspectedEntity && (
                        <button className="btn" style={{ padding: '2px 7px', fontSize: 11 }} onClick={() => setInspectedEntity(null)}>Reset</button>
                      )}
                    </div>

                    {inspectedEntity ? (
                      <>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <span className="badge sky">{inspectedEntity.category}</span>
                          <span className={`badge ${inspectedEntity.status?.includes('ALERT') ? 'danger' : ''}`}>{inspectedEntity.status}</span>
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{inspectedEntity.hardware}</div>
                        <div className="metric-grid">
                          {(inspectedEntity.metrics || []).slice(0, 4).map((m, i) => (
                            <div key={i} className="metric-chip">
                              <div className="k">{m.label}</div>
                              <div className="v">{m.value ?? 'N/A'} {m.unit}</div>
                            </div>
                          ))}
                        </div>
                      </>
                    ) : (
                      <div className="metric-grid">
                        <div className="metric-chip"><div className="k">Cultivar</div><div className="v" style={{ fontSize: 11.5 }}>{twin.farm?.cultivar?.split('/')[0]}</div></div>
                        <div className="metric-chip"><div className="k">Stage</div><div className="v" style={{ fontSize: 11.5 }}>{twin.stage}</div></div>
                        <div className="metric-chip"><div className="k">Plants</div><div className="v">{twin.farm?.plant_count?.toLocaleString()}</div></div>
                        <div className="metric-chip"><div className="k">Area / Media</div><div className="v">{twin.farm?.area_m2} m² · {twin.media}</div></div>
                      </div>
                    )}

                    <div style={{ marginTop: 'auto', borderTop: '1px solid var(--border)', paddingTop: 10 }}>
                      <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--muted)', marginBottom: 6 }}>STATUS</div>
                      {twin.alerts?.length === 0 ? (
                        <div className="alert-item info" style={{ marginBottom: 0 }}>All connected sensors inside target bounds.</div>
                      ) : (
                        twin.alerts.slice(0, 2).map((a, i) => (
                          <div key={i} className={`alert-item ${a.level}`}>
                            <strong>{a.code}</strong> — {a.action}
                          </div>
                        ))
                      )}
                    </div>
                  </>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div>
                      <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--muted)', marginBottom: 5 }}>3D LAYOUT &amp; GROWTH STAGE</div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <div className="seg-group" style={{ width: '100%' }}>
                          <button className={`seg-btn ${viewMode === 'unified' ? 'active' : ''}`} style={{ flex: 1 }} onClick={() => setViewMode('unified')}>
                            All 3 Crops
                          </button>
                          <button className={`seg-btn ${viewMode === 'single' ? 'active' : ''}`} style={{ flex: 1 }} onClick={() => setViewMode('single')}>
                            Single Crop
                          </button>
                        </div>
                        <select value={stageOverride} onChange={(e) => setStageOverride(e.target.value)} style={{ width: '100%' }}>
                          <option value="auto">Growth Stage: Auto (DAT)</option>
                          <option value="seedling">Growth Stage: Seedling</option>
                          <option value="vegetative">Growth Stage: Vegetative</option>
                          <option value="flowering">Growth Stage: Flowering</option>
                          <option value="fruiting">Growth Stage: Fruiting / Harvest</option>
                        </select>
                      </div>
                    </div>

                    <div style={{ borderTop: '1px solid var(--border)', paddingTop: 8 }}>
                      <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, marginBottom: 6 }}>
                        <input type="checkbox" checked={showHeatmap3D} onChange={(e) => setShowHeatmap3D(e.target.checked)} />
                        3D Canopy Heatmap
                      </label>
                      <select value={activeLayer} onChange={(e) => setActiveLayer(e.target.value)} style={{ width: '100%' }}>
                        <option value="temperature_c">Temperature (°C)</option>
                        <option value="soil_vwc">Soil Moisture (VWC)</option>
                        <option value="nutrient_ec_ds_m">Nutrient EC (dS/m)</option>
                        <option value="disease_risk">Disease Risk (0–1)</option>
                        <option value="yield_suitability_pct">Yield Distribution (%)</option>
                        <option value="ndvi">NDVI Canopy Vigor</option>
                      </select>
                    </div>

                    <div style={{ borderTop: '1px solid var(--border)', paddingTop: 8 }}>
                      <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--muted)', marginBottom: 6 }}>3D ACTUATOR TRIGGERS</div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                        {[
                          ['coolingOn', 'Cooling Pads & Fans'],
                          ['irrigationOpen', 'Drip & Sprinkler Valves'],
                          ['ventsOpen', 'Ridge Roof Vents'],
                        ].map(([k, lbl]) => (
                          <label key={k} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, background: triggers[k] ? 'var(--brand-soft)' : 'var(--bg)', padding: '6px 9px', borderRadius: 6, border: '1px solid var(--border)', cursor: 'pointer' }}>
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
                  </div>
                )}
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

          {tab === 'fertigation' && <FertigationPanel twin={twin} catalog={catalog} />}
          {tab === 'sporecam' && <SporeCamPanel twin={twin} scenario={scenario} />}
          {tab === 'ai' && <AiIntelligencePanel twin={twin} />}
          {tab === 'gis' && <GisHeatmapPanel twin={twin} heatmaps={heatmaps} activeLayer={activeLayer} setActiveLayer={setActiveLayer} />}
        </main>
      </div>
    </div>
  );
}
