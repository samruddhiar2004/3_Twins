import React, { useState } from 'react';

function ArcGauge({ label, value, unit, optMin, optMax, absMin, absMax }) {
  const valid = value !== null && value !== undefined && !Number.isNaN(Number(value));
  const num = valid ? Number(value) : optMin;
  const frac = Math.max(0.03, Math.min(1, (num - absMin) / Math.max(0.001, absMax - absMin)));
  const inOpt = valid && num >= optMin && num <= optMax;
  const col = !valid ? '#94a3b8' : inOpt ? '#16a34a' : '#d97706';

  const r = 32;
  const circ = Math.PI * r;
  const dash = frac * circ;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '5px 4px', background: '#f8fafc', borderRadius: 10, border: '1px solid #e5e7eb' }}>
      <svg width="86" height="50" viewBox="0 0 86 50">
        <path d="M 11 43 A 32 32 0 0 1 75 43" fill="none" stroke="#e2e8f0" strokeWidth="6.5" strokeLinecap="round" />
        <path d="M 11 43 A 32 32 0 0 1 75 43" fill="none" stroke={col} strokeWidth="6.5" strokeLinecap="round" strokeDasharray={`${dash} ${circ}`} />
        <text x="43" y="40" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#0f172a">
          {valid ? num : '--'}
        </text>
      </svg>
      <div style={{ fontSize: 10.5, fontWeight: 600, color: '#334155' }}>{label}</div>
      <div style={{ fontSize: 9.5, color: '#64748b' }}>Opt {optMin}–{optMax} {unit}</div>
    </div>
  );
}

/** Grouped Vertical SVG Bar Graph comparing Tomato, Capsicum, and Gerbera */
function GroupedCropBarGraph({ cropsMap, fallbackTwin }) {
  const names = ['tomato', 'capsicum', 'gerbera'];
  const items = names.map((n) => {
    const c = cropsMap[n] || (fallbackTwin?.crop === n ? fallbackTwin : null);
    const pred = c?.yield_forecast?.prediction || {};
    const opt = pred.benchmark_optimal || 100;
    const yieldPct = Math.min(100, Math.round(((pred.predicted_yield || 0) / Math.max(1, opt)) * 100));
    const waterPct = Math.round((c?.irrigation?.water_stress_ks || 0.95) * 100);
    const healthPct = Math.max(0, 100 - Math.round((c?.disease_risk?.risk_probability_72h || 0) * 100));
    return {
      name: n.charAt(0).toUpperCase() + n.slice(1),
      valText: `${pred.predicted_yield ?? '--'} ${pred.unit || ''}`,
      bars: [
        { v: yieldPct, col: '#16a34a', lbl: 'Yield' },
        { v: waterPct, col: '#0284c7', lbl: 'Moisture' },
        { v: healthPct, col: '#0d9488', lbl: 'Health' },
      ],
    };
  });

  const W = 440;
  const H = 168;
  const base = 138;
  const top = 14;
  const chartH = base - top;

  return (
    <div>
      <div style={{ display: 'flex', gap: 14, fontSize: 11, color: '#475569', marginBottom: 6 }}>
        <span className="leg-dot"><i style={{ background: '#16a34a' }} /> Yield % Target</span>
        <span className="leg-dot"><i style={{ background: '#0284c7' }} /> Moisture Ks %</span>
        <span className="leg-dot"><i style={{ background: '#0d9488' }} /> Disease Safety %</span>
      </div>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ background: '#f8fafc', borderRadius: 10, border: '1px solid #e5e7eb' }}>
        {[25, 50, 75, 100].map((pct) => {
          const y = base - (pct / 100) * chartH;
          return (
            <g key={pct}>
              <line x1="34" x2={W - 12} y1={y} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
              <text x="28" y={y + 3} textAnchor="end" fontSize="9.5" fill="#64748b">{pct}%</text>
            </g>
          );
        })}
        {items.map((it, gi) => {
          const gx = 68 + gi * 130;
          return (
            <g key={it.name}>
              {it.bars.map((b, bi) => {
                const bh = Math.max(3, (b.v / 100) * chartH);
                const bx = gx + bi * 24;
                const by = base - bh;
                return (
                  <g key={bi}>
                    <rect x={bx} y={by} width="18" height={bh} rx="4" fill={b.col} />
                    <text x={bx + 9} y={by - 3} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#334155">{b.v}</text>
                  </g>
                );
              })}
              <text x={gx + 33} y={base + 14} textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f172a">{it.name}</text>
              <text x={gx + 33} y={base + 25} textAnchor="middle" fontSize="9" fill="#15803d">{it.valText}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Smooth Shaded Area Graph for Live Diurnal Telemetry */
function ShadedAreaTrend({ history }) {
  const rows = history || [];
  if (rows.length < 2) {
    return (
      <div style={{ height: 168, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8fafc', borderRadius: 10, border: '1px dashed #cbd5e1', fontSize: 12, color: '#64748b' }}>
        Click Simulate 2+ times to render trend graphs.
      </div>
    );
  }
  const W = 440;
  const H = 165;
  const padL = 34;
  const padR = 12;
  const padT = 14;
  const padB = 22;

  const buildSeries = (key) => {
    const vals = rows.map((r) => Number(r[key] ?? 0));
    const minV = Math.min(...vals) * 0.96;
    const maxV = Math.max(...vals) * 1.04 + 0.01;
    const coords = vals.map((v, i) => {
      const x = padL + (i / (vals.length - 1)) * (W - padL - padR);
      const y = H - padB - ((v - minV) / Math.max(0.01, maxV - minV)) * (H - padT - padB);
      return [x, y];
    });
    const linePts = coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const areaPts = `${padL},${H - padB} ${linePts} ${W - padR},${H - padB}`;
    return { linePts, areaPts, latest: vals[vals.length - 1] };
  };

  const sTemp = buildSeries('air_temp_c');
  const sVpd = buildSeries('vpd_kpa');
  const sVwc = buildSeries('soil_vwc');

  return (
    <div>
      <div style={{ display: 'flex', gap: 14, fontSize: 11, color: '#475569', marginBottom: 6 }}>
        <span className="leg-dot"><i style={{ background: '#dc2626' }} /> Temp ({sTemp.latest}°C)</span>
        <span className="leg-dot"><i style={{ background: '#0284c7' }} /> VPD ({sVpd.latest} kPa)</span>
        <span className="leg-dot"><i style={{ background: '#16a34a' }} /> VWC ({sVwc.latest})</span>
      </div>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ background: '#f8fafc', borderRadius: 10, border: '1px solid #e5e7eb' }}>
        <defs>
          <linearGradient id="gTemp" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#dc2626" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#dc2626" stopOpacity="0.01" />
          </linearGradient>
          <linearGradient id="gVpd" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0284c7" stopOpacity="0.20" />
            <stop offset="100%" stopColor="#0284c7" stopOpacity="0.01" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={padL} x2={W - padR} y1={padT + f * (H - padT - padB)} y2={padT + f * (H - padT - padB)} stroke="#e2e8f0" strokeDasharray="3 3" />
        ))}
        <polygon points={sTemp.areaPts} fill="url(#gTemp)" />
        <polygon points={sVpd.areaPts} fill="url(#gVpd)" />
        <polyline fill="none" stroke="#dc2626" strokeWidth="2.2" points={sTemp.linePts} />
        <polyline fill="none" stroke="#0284c7" strokeWidth="2.2" points={sVpd.linePts} />
        <polyline fill="none" stroke="#16a34a" strokeWidth="2.2" points={sVwc.linePts} />
        <text x={padL} y={H - 6} fontSize="9.5" fill="#64748b">-{rows.length}h</text>
        <text x={W - padR} y={H - 6} textAnchor="end" fontSize="9.5" fill="#64748b">Now (Simulated)</text>
      </svg>
    </div>
  );
}

function EnergyAndTriggersCard({ twin, triggers = {} }) {
  const e = twin.energy_summary || {};
  const gen = e.solar_generation_kw || 4.2;
  const load = e.total_load_kw || 3.2;
  const ratio = Math.min(1, gen / Math.max(0.1, gen + load));
  const r = 32;
  const circ = 2 * Math.PI * r;
  const fert = twin.fertigation_plan?.target_npk_kg_field_week || { N: 0, P2O5: 0, K2O: 0 };

  const triggerRows = [
    ['Temp ≥ 29°C → Cooling Pads/Fans', triggers.coolingOn ? 'TRIGGERED' : 'ARMED', triggers.coolingOn],
    ['VWC ≤ Trigger → Drip Solenoid', triggers.irrigationOpen ? 'TRIGGERED' : 'ARMED', triggers.irrigationOpen],
    ['RH ≥ 84% → Ridge Roof Vents', triggers.ventsOpen ? 'TRIGGERED' : 'ARMED', triggers.ventsOpen],
    ['Spores ≥ 450/m³ → Spore-Cam Alert', (twin.last_spore_cam?.spore_count_m3 || 0) >= 450 ? 'TRIGGERED' : 'ARMED', (twin.last_spore_cam?.spore_count_m3 || 0) >= 450],
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '100px 1fr', gap: 10, alignItems: 'center' }}>
        <svg width="94" height="94" viewBox="0 0 94 94">
          <circle cx="47" cy="47" r={r} fill="none" stroke="#e2e8f0" strokeWidth="10" />
          <circle cx="47" cy="47" r={r} fill="none" stroke="#d97706" strokeWidth="10" strokeDasharray={`${ratio * circ} ${circ}`} transform="rotate(-90 47 47)" />
          <text x="47" y="45" textAnchor="middle" fontSize="12" fontWeight="700" fill="#0f172a">{gen} kW</text>
          <text x="47" y="58" textAnchor="middle" fontSize="9" fill="#64748b">Solar PV</text>
        </svg>
        <div style={{ fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: '#475569' }}>Load / Net Balance</span>
            <strong>{load} kW · <span style={{ color: (e.net_balance_kw || 0) >= 0 ? '#16a34a' : '#d97706' }}>{(e.net_balance_kw || 0) >= 0 ? '+' : ''}{e.net_balance_kw} kW</span></strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: '#475569' }}>Water Ref / AWS Wind</span>
            <strong>{twin.irrigation?.gross_l_reference ?? '--'} L/d · {twin.wind_speed_m_s ?? 0} m/s</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: '#475569' }}>Weekly NPK Target</span>
            <strong>{fert.N}:{fert.P2O5}:{fert.K2O} kg</strong>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
        {triggerRows.map(([name, st, active]) => (
          <div key={name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10.5, padding: '5px 8px', borderRadius: 7, background: active ? '#dcfce7' : '#f8fafc', border: '1px solid #e5e7eb' }}>
            <span style={{ color: '#334155', fontWeight: 600 }}>{name.split(' → ')[0]}</span>
            <span className={`badge ${active ? '' : 'sky'}`}>{st}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function TelemetryVisualsPanel({ twin, unifiedData, triggers = {}, selectedDeviceId, onSelectDevice }) {
  const [subTab, setSubTab] = useState('charts');
  if (!twin) return null;

  const clim = twin.crop_config?.climate || {};
  const sreq = twin.crop_config?.soil_requirements || {};
  const devices = twin.hardware_devices || [];
  const cropsMap = unifiedData?.crops || {};
  const yf = twin.yield_forecast || {};
  const pred = yf.prediction || {};
  const dr = twin.disease_risk || {};
  const riskPct = Math.round((dr.risk_probability_72h || 0) * 100);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, flex: 1, minHeight: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div className="seg-group">
          <button className={`seg-btn ${subTab === 'charts' ? 'active' : ''}`} onClick={() => setSubTab('charts')}>
            Graphs &amp; Gauges
          </button>
          <button className={`seg-btn ${subTab === 'ai' ? 'active' : ''}`} onClick={() => setSubTab('ai')}>
            AI / ML Insights
          </button>
          <button className={`seg-btn ${subTab === 'devices' ? 'active' : ''}`} onClick={() => setSubTab('devices')}>
            IoT Hardware ({devices.length})
          </button>
        </div>
        <span className="badge sky">Source: {twin.data_source} · {twin.crop.toUpperCase()} ({twin.system === 'greenhouse' ? 'Greenhouse' : 'Open Field'})</span>
      </div>

      {subTab === 'charts' && (
        <div className="grid-2x2">
          <div className="card">
            <h2>Live Sensor Envelope Gauges</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              <ArcGauge label="Temp" value={twin.air_temp_c} unit="°C" optMin={clim.day_temp_opt_c?.[0] ?? 20} optMax={clim.day_temp_opt_c?.[1] ?? 28} absMin={8} absMax={42} />
              <ArcGauge label="Humidity" value={twin.rh_pct} unit="%" optMin={clim.rh_opt_pct?.[0] ?? 60} optMax={clim.rh_opt_pct?.[1] ?? 80} absMin={20} absMax={100} />
              <ArcGauge label="VPD" value={twin.vpd_kpa} unit="kPa" optMin={clim.vpd_opt_kpa?.[0] ?? 0.5} optMax={clim.vpd_opt_kpa?.[1] ?? 1.3} absMin={0.1} absMax={2.8} />
              <ArcGauge label="Soil VWC" value={twin.soil_vwc} unit="" optMin={twin.farm?.pwp ?? 0.15} optMax={twin.farm?.fc ?? 0.35} absMin={0.05} absMax={0.65} />
              <ArcGauge label="Root EC" value={twin.root_ec_ds_m} unit="dS/m" optMin={sreq.ec_opt_ds_m?.[0] ?? 1.2} optMax={sreq.ec_opt_ds_m?.[1] ?? 2.4} absMin={0.3} absMax={4.0} />
              <ArcGauge label="Root pH" value={twin.root_ph} unit="" optMin={sreq.ph_opt?.[0] ?? 5.5} optMax={sreq.ph_opt?.[1] ?? 6.8} absMin={4.5} absMax={8.5} />
            </div>
          </div>

          <div className="card">
            <h2>Unified 3-Crop Vertical Bar Graph</h2>
            <GroupedCropBarGraph cropsMap={cropsMap} fallbackTwin={twin} />
          </div>

          <div className="card">
            <h2>Multi-Sensor Shaded Area Graph</h2>
            <ShadedAreaTrend history={twin.history} />
          </div>

          <div className="card">
            <h2>Solar Energy, Triggers &amp; Fertigation Balance</h2>
            <EnergyAndTriggersCard twin={twin} triggers={triggers} />
          </div>
        </div>
      )}

      {subTab === 'ai' && (
        <div className="grid-2x2">
          <div className="card">
            <h2>AI Yield Prediction &amp; Sensitivity Drivers</h2>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginBottom: 10 }}>
              <span style={{ fontSize: 28, fontWeight: 800, color: '#15803d' }}>{pred.predicted_yield}</span>
              <span style={{ fontSize: 13, color: '#475569', fontWeight: 600 }}>{pred.unit} (Benchmark Opt: {pred.benchmark_optimal})</span>
              <span className="badge">R² {yf.validation_metrics?.r2 ?? '--'}</span>
            </div>
            <div style={{ fontSize: 11.5, color: '#64748b', marginBottom: 10 }}>
              Model: HistGradientBoosting + Ridge · Source: {yf.provenance}
            </div>
            {Object.entries(yf.feature_sensitivities || {}).slice(0, 6).map(([k, v]) => (
              <div key={k} style={{ marginBottom: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span>{k}</span>
                  <strong style={{ color: v >= 0 ? '#16a34a' : '#dc2626' }}>{v >= 0 ? '+' : ''}{v}</strong>
                </div>
                <div className="bar-meter">
                  <div style={{ width: `${Math.min(100, Math.abs(v) * 4.5)}%`, background: v >= 0 ? '#16a34a' : '#dc2626' }} />
                </div>
              </div>
            ))}
          </div>

          <div className="card">
            <h2>Disease Early Warning &amp; Media Intelligence</h2>
            <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: 14, alignItems: 'center', marginBottom: 12 }}>
              <ArcGauge label="72h Risk %" value={riskPct} unit="%" optMin={0} optMax={35} absMin={0} absMax={100} />
              <div style={{ fontSize: 12.5 }}>
                <div><strong>Threat:</strong> {dr.primary_threat} ({dr.risk_level})</div>
                <div><strong>Spores:</strong> {twin.last_spore_cam?.spore_count_m3 ?? 0}/m³ · Lesion {twin.last_spore_cam?.foliar_lesion_pct ?? 0}%</div>
                <div style={{ fontSize: 11, color: '#64748b', marginTop: 3 }}>Model: Grouped-CV Classifier (Literature benchmark, review-only)</div>
              </div>
            </div>
            <div className="alert-item info" style={{ marginBottom: 8 }}>
              <strong>Preventive Action:</strong> {(dr.preventive_measures || [])[0]}
            </div>
            <div className="alert-item" style={{ marginBottom: 0 }}>
              <strong>Cultivation Media ({twin.media_suitability?.active_media}):</strong> {twin.media_suitability?.rationale}
            </div>
          </div>
        </div>
      )}

      {subTab === 'devices' && (
        <div className="grid-3">
          {devices.map((dev) => (
            <div
              key={dev.id}
              className={`device-card ${selectedDeviceId === dev.id ? 'selected' : ''}`}
              onClick={() => onSelectDevice && onSelectDevice(dev.id)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <strong style={{ fontSize: 13 }}>{dev.name}</strong>
                <span className={`badge ${dev.status.includes('ALERT') ? 'danger' : dev.status.includes('WARN') ? 'warn' : ''}`}>
                  {dev.status}
                </span>
              </div>
              <div style={{ fontSize: 11, color: '#64748b', marginTop: 3 }}>
                {dev.hardware} · {dev.data_source}
              </div>
              <div className="metric-grid">
                {dev.metrics.slice(0, 4).map((m, idx) => (
                  <div key={idx} className="metric-chip">
                    <div className="k">{m.label}</div>
                    <div className="v">{m.value ?? '--'} {m.unit}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
