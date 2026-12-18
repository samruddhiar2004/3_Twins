import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowUpRight, Building2, Droplets, Microscope, Sprout, Trees } from 'lucide-react';
import { api } from '../api';

function StatusDot({ level }) {
  const color = level === 'critical' ? '#B83A3A' : level === 'warn' ? '#B7791F' : level === 'unavail' ? '#6B7280' : '#2E6F40';
  return <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, display: 'inline-block', flexShrink: 0 }} />;
}

function EnvironmentPanel({ title, icon: Icon, cropsMap, onInspectField }) {
  const list = ['tomato', 'capsicum', 'gerbera'].map((c) => cropsMap?.[c]).filter(Boolean);
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Icon size={17} color="#234B37" />
          <h2 style={{ margin: 0 }}>{title}</h2>
        </div>
        <span className="badge muted">{list.length} active zones</span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {list.map((t) => {
          const alerts = t.alerts || [];
          const hasHigh = alerts.some((a) => a.level === 'high');
          const unavail = t.soil_vwc == null || t.air_temp_c == null;
          const level = unavail ? 'unavail' : hasHigh ? 'critical' : alerts.length > 0 ? 'warn' : 'ok';
          const pred = t.yield_forecast?.prediction || {};
          const vwcPct = t.soil_vwc != null ? Math.min(100, Math.round((t.soil_vwc / (t.farm?.fc || 0.45)) * 100)) : 0;

          return (
            <button
              key={t.field_id}
              type="button"
              onClick={() => onInspectField(t.field_id, t.system)}
              style={{
                textAlign: 'left',
                background: 'var(--bg)',
                border: '1px solid var(--border)',
                borderRadius: 8,
                padding: '9px 11px',
                cursor: 'pointer',
                display: 'grid',
                gridTemplateColumns: '1.45fr 0.88fr 0.78fr 0.88fr 20px',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                  <StatusDot level={level} />
                  <strong style={{ fontSize: 12.5, color: 'var(--text)', flexShrink: 0 }}>{t.crop.toUpperCase()}</strong>
                  <span style={{ fontSize: 10.5, color: 'var(--muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>· {t.stage.replace(/_/g, ' ')} ({t.dat}d)</span>
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--muted)', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {t.farm?.area_m2} m² · {t.farm?.plant_count?.toLocaleString()} plants · {t.media}
                </div>
              </div>

              <div>
                <div style={{ fontSize: 10, color: 'var(--muted)' }}>Climate / VPD</div>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text)' }}>
                  {t.air_temp_c ?? '--'}°C · {t.vpd_kpa ?? '--'} kPa
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--muted)' }}>
                  <span>VWC</span>
                  <strong style={{ color: 'var(--text)' }}>{t.soil_vwc ?? 'N/A'}</strong>
                </div>
                <div className="bar-meter" style={{ height: 5 }}>
                  <div style={{ width: `${vwcPct}%`, background: level === 'unavail' ? '#6B7280' : '#234B37' }} />
                </div>
              </div>

              <div>
                <div style={{ fontSize: 10, color: 'var(--muted)' }}>Yield &amp; Risk</div>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text)' }}>
                  {pred.predicted_yield ?? '--'} <span style={{ fontSize: 10, fontWeight: 500, color: 'var(--muted)' }}>{pred.unit?.split('/')[0]}</span>
                </div>
              </div>

              <ArrowUpRight size={15} color="#747D76" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function OverviewPanel({ onNavigateTwin }) {
  const [ov, setOv] = useState(null);

  useEffect(() => {
    api.overview().then(setOv).catch(() => {});
  }, []);

  if (!ov) {
    return (
      <div className="card" style={{ color: 'var(--muted)', fontSize: 12.5 }}>
        Loading unified greenhouse &amp; open-field operational summary...
      </div>
    );
  }

  const ghCrops = Object.values(ov.greenhouse || {});
  const ofCrops = Object.values(ov.open_field || {});
  const all = [...ghCrops, ...ofCrops];
  const avgSpore = Math.round(all.reduce((s, t) => s + (t.last_spore_cam?.spore_count_m3 || 0), 0) / Math.max(1, all.length));
  const totalWaterL = Math.round(all.reduce((s, t) => s + (t.irrigation?.gross_l_reference || 0), 0));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, flex: 1, minHeight: 0 }}>
      {/* Top Operational Answer Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 10 }}>
        <div className="card" style={{ padding: '10px 14px' }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase' }}>Cultivated Footprint</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--text)', marginTop: 3 }}>{ov.total_area_m2.toLocaleString()} m²</div>
          <div style={{ fontSize: 11, color: 'var(--muted)' }}>GH {ov.greenhouse_area_m2} m² · OF {ov.open_field_area_m2} m²</div>
        </div>
        <div className="card" style={{ padding: '10px 14px' }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase' }}>Active Crop Zones</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--text)', marginTop: 3 }}>{ov.total_zones_and_plots} Units</div>
          <div style={{ fontSize: 11, color: 'var(--muted)' }}>{ov.total_plants.toLocaleString()} total plants tracked</div>
        </div>
        <div className="card" style={{ padding: '10px 14px' }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase' }}>Irrigation Demand</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--brand)', marginTop: 3 }}>{totalWaterL.toLocaleString()} L/day</div>
          <div style={{ fontSize: 11, color: 'var(--muted)' }}>Stage-calibrated across 6 plots</div>
        </div>
        <div className="card" style={{ padding: '10px 14px' }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase' }}>SporeCam Mean</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: avgSpore >= 300 ? 'var(--warn)' : 'var(--ok)', marginTop: 3 }}>{avgSpore} /m³</div>
          <div style={{ fontSize: 11, color: 'var(--muted)' }}>Airborne inoculum (Simulated)</div>
        </div>
        <div className="card" style={{ padding: '10px 14px' }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase' }}>Priority Alerts</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: ov.active_alert_count > 0 ? 'var(--danger)' : 'var(--ok)', marginTop: 3 }}>
            {ov.active_alert_count} Active
          </div>
          <div style={{ fontSize: 11, color: 'var(--muted)' }}>Human-in-the-loop gate active</div>
        </div>
      </div>

      {/* Main Split: Greenhouse vs Open-Field Operational Status */}
      <div className="grid-2x2" style={{ gridTemplateColumns: '1fr 1fr', flex: '0 0 auto' }}>
        <EnvironmentPanel
          title="Greenhouse Facility (Venlo Polyhouse)"
          icon={Building2}
          cropsMap={ov.greenhouse}
          onInspectField={(fid) => onNavigateTwin(fid, 'greenhouse')}
        />
        <EnvironmentPanel
          title="Open-Field Cultivation Plots"
          icon={Trees}
          cropsMap={ov.open_field}
          onInspectField={(fid) => onNavigateTwin(fid, 'open_field')}
        />
      </div>

      {/* Bottom: Operational Alerts & Immediate Operator Guidance */}
      <div className="grid-2x2" style={{ gridTemplateColumns: '1.35fr 1fr', flex: 1 }}>
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
              <AlertTriangle size={15} color="#B7791F" />
              Active Alerts &amp; Recommended Operator Actions
            </h2>
            <span className="badge muted">Simulated Telemetry</span>
          </div>
          {ov.priority_alerts.length === 0 ? (
            <div style={{ background: 'var(--brand-soft)', color: 'var(--ok)', padding: '12px 14px', borderRadius: 8, fontSize: 12.5, fontWeight: 600 }}>
              All six greenhouse and open-field cultivation units are operating within configured climate, moisture, EC, and spore thresholds.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, overflowY: 'auto' }}>
              {ov.priority_alerts.slice(0, 4).map((a, i) => (
                <div key={i} className={`alert-item ${a.level}`} style={{ marginBottom: 0 }}>
                  <strong>{a.farm_name}</strong> · {a.code}: {a.action}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 8 }}>
          <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Sprout size={15} color="#234B37" />
            Data Provenance &amp; Safety Standard
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 11.5 }}>
            <div style={{ background: 'var(--bg)', padding: '8px 10px', borderRadius: 7, border: '1px solid var(--border)' }}>
              <strong style={{ color: 'var(--brand)' }}><Droplets size={12} style={{ verticalAlign: -2 }} /> Telemetry Source</strong>
              <div style={{ color: 'var(--muted)', marginTop: 2 }}>Simulated diurnal &amp; stress replay (Azure IoT ready)</div>
            </div>
            <div style={{ background: 'var(--bg)', padding: '8px 10px', borderRadius: 7, border: '1px solid var(--border)' }}>
              <strong style={{ color: 'var(--brand)' }}><Microscope size={12} style={{ verticalAlign: -2 }} /> SporeCam Rule</strong>
              <div style={{ color: 'var(--muted)', marginTop: 2 }}>Spore load ≠ confirmed infection; requires leaf verify</div>
            </div>
          </div>
          <div style={{ fontSize: 11, color: 'var(--muted)' }}>
            Click any crop row above to open its 3D Digital Twin zone, or use the left navigation for Soil/Fertigation, SporeCam microscopy, and AI Intelligence.
          </div>
        </div>
      </div>
    </div>
  );
}
