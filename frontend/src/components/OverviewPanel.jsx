import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowUpRight, Building2, CheckCircle2, Trees } from 'lucide-react';
import { api } from '../api';

function StatusDot({ level }) {
  const color = level === 'critical' ? '#B83A3A' : level === 'warn' ? '#B7791F' : level === 'unavail' ? '#6B7280' : '#2E6F40';
  return <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, display: 'inline-block', flexShrink: 0 }} />;
}

function EnvironmentPanel({ title, icon: Icon, cropsMap, onInspectField }) {
  const list = ['tomato', 'capsicum', 'gerbera'].map((c) => cropsMap?.[c]).filter(Boolean);
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Icon size={17} color="#234B37" />
          <h2 style={{ margin: 0 }}>{title}</h2>
        </div>
        <span style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 500 }}>Open 3D →</span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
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
                padding: '10px 14px',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: 7,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                  <StatusDot level={level} />
                  <strong style={{ fontSize: 13.5, color: 'var(--text)' }}>
                    {t.crop.charAt(0).toUpperCase() + t.crop.slice(1)}
                  </strong>
                  <span style={{ fontSize: 11, color: 'var(--muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    · {t.stage.replace(/_/g, ' ')} (Day {t.dat})
                  </span>
                </div>
                <ArrowUpRight size={15} color="#747D76" style={{ flexShrink: 0 }} />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
                <div>
                  <div style={{ fontSize: 10.5, color: 'var(--muted)' }}>Climate</div>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text)' }}>
                    {t.air_temp_c ?? '--'}°C · {t.vpd_kpa ?? '--'} kPa
                  </div>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, fontSize: 10.5, color: 'var(--muted)' }}>
                    <span>Moisture</span>
                    <strong style={{ color: 'var(--text)' }}>{t.soil_vwc != null ? Number(t.soil_vwc).toFixed(2) : 'N/A'}</strong>
                  </div>
                  <div className="bar-meter" style={{ height: 5, marginTop: 4 }}>
                    <div style={{ width: `${vwcPct}%`, background: level === 'unavail' ? '#6B7280' : '#234B37' }} />
                  </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 10.5, color: 'var(--muted)' }}>Est. Yield</div>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--brand)' }}>
                    {pred.predicted_yield ?? '--'}{' '}
                    <span style={{ fontSize: 10, fontWeight: 500, color: 'var(--muted)' }}>{pred.unit?.split('/')[0]}</span>
                  </div>
                </div>
              </div>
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
      <div className="card" style={{ color: 'var(--muted)', fontSize: 13 }}>
        Loading farm overview...
      </div>
    );
  }

  const ghCrops = Object.values(ov.greenhouse || {});
  const ofCrops = Object.values(ov.open_field || {});
  const all = [...ghCrops, ...ofCrops];
  const avgSpore = Math.round(all.reduce((s, t) => s + (t.last_spore_cam?.spore_count_m3 || 0), 0) / Math.max(1, all.length));
  const totalWaterL = Math.round(all.reduce((s, t) => s + (t.irrigation?.gross_l_reference || 0), 0));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, flex: 1, minHeight: 0 }}>
      {/* Clean 3-Card Headline Summary */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
        <div className="card" style={{ padding: '12px 16px' }}>
          <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--muted)' }}>TOTAL FARM FOOTPRINT</div>
          <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--text)', marginTop: 3 }}>{ov.total_area_m2.toLocaleString()} m²</div>
          <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>
            {ov.total_zones_and_plots} active zones · {ov.total_plants.toLocaleString()} plants
          </div>
        </div>

        <div className="card" style={{ padding: '12px 16px' }}>
          <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--muted)' }}>DAILY WATER &amp; SPORE LOAD</div>
          <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--brand)', marginTop: 3 }}>{totalWaterL.toLocaleString()} L/day</div>
          <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>
            Mean airborne spore count: {avgSpore} /m³
          </div>
        </div>

        <div className="card" style={{ padding: '12px 16px' }}>
          <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--muted)' }}>SYSTEM HEALTH</div>
          <div style={{ fontSize: 20, fontWeight: 700, color: ov.active_alert_count > 0 ? 'var(--warn)' : 'var(--ok)', marginTop: 3 }}>
            {ov.active_alert_count > 0 ? `${ov.active_alert_count} Attention Items` : 'All Zones Optimal'}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>
            {ov.active_alert_count > 0 ? 'Review priority alerts below' : 'Climate, soil & risk inside targets'}
          </div>
        </div>
      </div>

      {/* Side-by-Side Greenhouse & Open Field (Responsive!) */}
      <div className="grid-eq" style={{ flex: '0 0 auto', gap: 14 }}>
        <EnvironmentPanel
          title="Greenhouse (Venlo Polyhouse)"
          icon={Building2}
          cropsMap={ov.greenhouse}
          onInspectField={(fid) => onNavigateTwin(fid, 'greenhouse')}
        />
        <EnvironmentPanel
          title="Open Field (Cultivation Plots)"
          icon={Trees}
          cropsMap={ov.open_field}
          onInspectField={(fid) => onNavigateTwin(fid, 'open_field')}
        />
      </div>

      {/* Clean Priority Action Strip */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5 }}>
            {ov.priority_alerts.length > 0 ? <AlertTriangle size={15} color="#B7791F" /> : <CheckCircle2 size={15} color="#2E6F40" />}
            {ov.priority_alerts.length > 0 ? 'Top Recommended Actions' : 'Operational Status'}
          </h2>
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>Simulated telemetry · Human approval required for actions</span>
        </div>

        {ov.priority_alerts.length === 0 ? (
          <div style={{ fontSize: 12.5, color: 'var(--ok)', fontWeight: 500 }}>
            All greenhouse bays and open-field plots are operating smoothly inside their target climate, root-zone, and disease thresholds.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10 }}>
            {ov.priority_alerts.slice(0, 2).map((a, i) => (
              <div key={i} className={`alert-item ${a.level}`} style={{ marginBottom: 0 }}>
                <strong>{a.farm_name}</strong>: {a.action}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
