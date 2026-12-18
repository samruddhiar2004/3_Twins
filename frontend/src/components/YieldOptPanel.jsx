import React, { useEffect, useState } from 'react';
import { ArrowRight, Code2, Sparkles, TrendingUp } from 'lucide-react';
import { api } from '../api';

function MiniRing({ pct = 0, value, label, sub, color = '#16a34a' }) {
  const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
  const r = 28;
  const c = 2 * Math.PI * r;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#f8fafc', border: '1px solid #e5e7eb', borderRadius: 12, padding: '8px 10px' }}>
      <svg width="68" height="68" viewBox="0 0 68 68" style={{ flexShrink: 0 }}>
        <circle cx="34" cy="34" r={r} fill="none" stroke="#e2e8f0" strokeWidth="6.5" />
        <circle
          cx="34"
          cy="34"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="6.5"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - clamped / 100)}
          strokeLinecap="round"
          transform="rotate(-90 34 34)"
          style={{ transition: 'stroke-dashoffset 0.7s ease' }}
        />
        <text x="34" y="37" textAnchor="middle" fontSize="13" fontWeight="800" fill="#0f172a">
          {value}
        </text>
      </svg>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>{label}</div>
        <div style={{ fontSize: 11.5, fontWeight: 600, color: '#0f172a', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sub}</div>
      </div>
    </div>
  );
}

function CompareBarChart({ compRes }) {
  if (!compRes) return null;
  const gh = compRes.greenhouse;
  const of = compRes.open_field;
  const maxY = Math.max(1, gh.optimal_yield, of.optimal_yield);
  const rows = [
    { label: 'Feasibility', ghVal: gh.feasibility_score, ofVal: of.feasibility_score, ghPct: gh.feasibility_score, ofPct: of.feasibility_score, suffix: '/100' },
    { label: 'Optimal Yield', ghVal: gh.optimal_yield, ofVal: of.optimal_yield, ghPct: (gh.optimal_yield / maxY) * 100, ofPct: (of.optimal_yield / maxY) * 100, suffix: '' },
    { label: 'Marketable', ghVal: Math.round(gh.marketable_fraction * 100), ofVal: Math.round(of.marketable_fraction * 100), ghPct: gh.marketable_fraction * 100, ofPct: of.marketable_fraction * 100, suffix: '%' },
  ];

  return (
    <div style={{ background: '#f8fafc', border: '1px solid #e5e7eb', borderRadius: 12, padding: '10px 12px', marginTop: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <strong style={{ fontSize: 12, color: '#0f172a' }}>Greenhouse vs Open-Field Performance</strong>
        <div style={{ display: 'flex', gap: 10, fontSize: 11, fontWeight: 600 }}>
          <span style={{ color: '#16a34a' }}>● Greenhouse ({compRes.productivity_ratio_gh_vs_of}×)</span>
          <span style={{ color: '#0284c7' }}>● Open Field</span>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {rows.map((r) => (
          <div key={r.label} style={{ display: 'grid', gridTemplateColumns: '88px 1fr', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: 11.5, fontWeight: 600, color: '#334155' }}>{r.label}</span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <div className="bar-meter" style={{ flex: 1, height: 7, marginTop: 0 }}>
                  <div className="anim-bar" style={{ width: `${Math.min(100, Math.round(r.ghPct))}%`, background: '#16a34a' }} />
                </div>
                <span style={{ fontSize: 11, fontWeight: 700, color: '#166534', width: 52, textAlign: 'right' }}>{r.ghVal}{r.suffix}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <div className="bar-meter" style={{ flex: 1, height: 7, marginTop: 0 }}>
                  <div className="anim-bar" style={{ width: `${Math.min(100, Math.round(r.ofPct))}%`, background: '#0284c7' }} />
                </div>
                <span style={{ fontSize: 11, fontWeight: 700, color: '#0369a1', width: 52, textAlign: 'right' }}>{r.ofVal}{r.suffix}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function YieldOptPanel({ twin }) {
  const [params, setParams] = useState(null);
  const [optRes, setOptRes] = useState(null);
  const [compRes, setCompRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showEq, setShowEq] = useState(false);

  useEffect(() => {
    if (!twin) return;
    const init = {
      crop: twin.crop,
      system: twin.system,
      mean_day_temp_c: twin.air_temp_c,
      mean_vpd_kpa: twin.vpd_kpa,
      dli_mol_m2: Number(((twin.par_umol_m2_s || 500) * 0.032).toFixed(1)),
      co2_ppm: twin.co2_ppm || 420,
      soil_ph: twin.root_ph || 6.3,
      root_ec_ds_m: twin.root_ec_ds_m || 1.6,
      water_stress_ks: twin.irrigation?.water_stress_ks || 0.95,
      npk_adequacy_ratio: 1.0,
      disease_pressure_idx: Number(Math.min(0.5, (twin.last_spore_cam?.foliar_lesion_pct || 0.5) / 20).toFixed(2)),
      area_m2: twin.farm.area_m2,
    };
    setParams(init);
    setOptRes(null);
    api.compareSystems({
      crop: twin.crop,
      soil_type: twin.farm.soil_type || 'red_sandy_loam',
      day_temp_c: twin.air_temp_c,
      night_temp_c: Math.max(12, twin.air_temp_c - 7),
      rh_pct: twin.rh_pct,
      rain_mm_day: (twin.rain_mm_hr || 0) * 4,
    }).then(setCompRes).catch(() => {});
  }, [twin?.field_id]);

  if (!twin || !params) return null;
  const yf = twin.yield_forecast || {};
  const pred = yf.prediction || {};

  const runOptimize = async () => {
    setBusy(true);
    try {
      const [o, c] = await Promise.all([
        api.optimizeYield(params),
        api.compareSystems({
          crop: twin.crop,
          soil_type: twin.farm.soil_type || 'red_sandy_loam',
          day_temp_c: params.mean_day_temp_c,
          night_temp_c: Math.max(12, params.mean_day_temp_c - 7),
          rh_pct: twin.rh_pct,
          rain_mm_day: (twin.rain_mm_hr || 0) * 4,
        }),
      ]);
      setOptRes(o);
      setCompRes(c);
    } finally {
      setBusy(false);
    }
  };

  const sens = Object.entries(yf.feature_sensitivities || {});
  const maxSens = Math.max(1, ...sens.map(([, v]) => Math.abs(Number(v) || 0)));
  const r2Pct = Math.round((yf.validation_metrics?.r2 || 0.8) * 100);
  const mktPct = pred.predicted_marketable_pct ?? 88;
  const yieldScale = pred.unit?.includes('stems') ? 210 : twin.system === 'greenhouse' ? 160 : 85;
  const yieldPct = Math.min(100, Math.round(((pred.predicted_yield || 0) / yieldScale) * 100));

  return (
    <div className="grid-2x2" style={{ gridTemplateColumns: '1fr 1.15fr' }}>
      {/* LEFT: Yield Rings & Diverging Tornado Chart */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
            <TrendingUp size={16} color="#16a34a" />
            AI Yield Intelligence ({twin.crop.toUpperCase()})
          </h2>
          <button className="btn" onClick={() => setShowEq(!showEq)} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Code2 size={12} />
            {showEq ? 'Hide Formula' : 'Formula'}
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          <MiniRing
            pct={yieldPct}
            value={pred.predicted_yield}
            label="AI Yield"
            sub={pred.unit}
            color="#234B37"
          />
          <MiniRing
            pct={mktPct}
            value={`${mktPct}%`}
            label="Grade-A"
            sub={twin.crop === 'gerbera' ? `${pred.flowers_per_plant_yr} fl/pl` : `${pred.marketable_kg_for_area} kg`}
            color="#2B6CB0"
          />
          <MiniRing
            pct={r2Pct}
            value={yf.validation_metrics?.r2 ?? '--'}
            label="Model R²"
            sub={`MAE ${yf.validation_metrics?.mae ?? '--'}`}
            color="#78977A"
          />
        </div>

        {showEq && (
          <div className="eq-box">
            {yf.yield_equation || 'Loading...'}
            <div style={{ fontSize: 10, color: '#64748b', marginTop: 4 }}>Provenance: {yf.provenance}</div>
          </div>
        )}

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <h3 style={{ margin: 0 }}>Yield Impact Drivers (Diverging Tornado Graph)</h3>
            <span style={{ fontSize: 10.5, color: '#64748b' }}>− Suppresses | + Boosts</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7, background: '#f8fafc', border: '1px solid #e5e7eb', borderRadius: 12, padding: '10px 12px' }}>
            {sens.map(([k, v]) => {
              const num = Number(v) || 0;
              const pct = Math.min(100, Math.round((Math.abs(num) / maxSens) * 100));
              const pos = num >= 0;
              return (
                <div key={k} style={{ display: 'grid', gridTemplateColumns: '132px 1fr 48px', alignItems: 'center', gap: 8, fontSize: 11.5 }}>
                  <span style={{ fontWeight: 600, color: '#334155', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {k.replace(/_/g, ' ')}
                  </span>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 2px 1fr', alignItems: 'center', height: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', height: 9, background: '#e2e8f0', borderRadius: '99px 0 0 99px', overflow: 'hidden' }}>
                      {!pos && <div className="anim-bar" style={{ width: `${pct}%`, background: '#ef4444', transformOrigin: 'right center' }} />}
                    </div>
                    <div style={{ width: 2, height: 14, background: '#94a3b8' }} />
                    <div style={{ display: 'flex', justifyContent: 'flex-start', height: 9, background: '#e2e8f0', borderRadius: '0 99px 99px 0', overflow: 'hidden' }}>
                      {pos && <div className="anim-bar" style={{ width: `${pct}%`, background: '#16a34a' }} />}
                    </div>
                  </div>
                  <span style={{ textAlign: 'right', fontWeight: 700, color: pos ? '#16a34a' : '#dc2626' }}>
                    {pos ? '+' : ''}{num}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* RIGHT: Interactive Sliders + Visual GH vs OF Bar Chart */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Sparkles size={16} color="#0284c7" />
            Interactive Scenario Tuning &amp; Comparison
          </h2>
          {optRes && (
            <span className="badge">
              {optRes.current_yield} → {optRes.optimized_yield} {optRes.unit} (+{optRes.projected_gain_pct}%)
            </span>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {[
            ['mean_day_temp_c', 'Day Temp (°C)', 12, 38, 0.5],
            ['mean_vpd_kpa', 'VPD (kPa)', 0.3, 2.2, 0.05],
            ['dli_mol_m2', 'Light DLI (mol/m²/d)', 8, 34, 0.5],
            ['co2_ppm', 'CO₂ (ppm)', 380, 1000, 10],
            ['soil_ph', 'Soil pH', 4.8, 8.0, 0.1],
            ['root_ec_ds_m', 'Root EC (dS/m)', 0.6, 3.5, 0.1],
            ['water_stress_ks', 'Water Ks', 0.5, 1.0, 0.02],
            ['npk_adequacy_ratio', 'NPK Ratio', 0.6, 1.2, 0.02],
          ].map(([key, label, min, max, step]) => (
            <label key={key} style={{ background: '#f8fafc', border: '1px solid #e5e7eb', borderRadius: 9, padding: '5px 9px', fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#475569', fontWeight: 600 }}>{label}</span>
                <strong style={{ color: '#0f172a' }}>{params[key]}</strong>
              </div>
              <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={params[key]}
                onChange={(e) => setParams({ ...params, [key]: Number(e.target.value) })}
                style={{ padding: 0, border: 0, accentColor: '#16a34a' }}
              />
            </label>
          ))}
        </div>

        <button className="btn-primary" onClick={runOptimize} disabled={busy} style={{ width: '100%', padding: '8px 12px' }}>
          {busy ? 'Running AI Yield Optimizer...' : 'Run AI Optimizer & Update Comparison Graph'}
        </button>

        {optRes && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 6 }}>
            {optRes.recommended_adjustments.slice(0, 4).map((adj) => (
              <div key={adj.parameter} style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 9, padding: '6px 9px', fontSize: 11 }}>
                <div style={{ color: '#166534', fontWeight: 700 }}>{adj.label}</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 2, fontWeight: 700, color: '#0f172a' }}>
                  <span style={{ color: '#64748b', fontWeight: 500 }}>{adj.current}</span>
                  <ArrowRight size={11} color="#16a34a" />
                  <span style={{ color: '#16a34a' }}>{adj.recommended} {adj.unit}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        <CompareBarChart compRes={compRes} />
      </div>
    </div>
  );
}
