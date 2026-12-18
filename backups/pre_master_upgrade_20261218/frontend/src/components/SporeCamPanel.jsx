import React, { useState } from 'react';
import { Activity, Camera, ShieldAlert, ShieldCheck, UploadCloud } from 'lucide-react';
import { api } from '../api';

function RiskSpeedometer({ prob = 0, level = 'LOW', threat = 'Healthy' }) {
  const pct = Math.max(0, Math.min(100, Math.round(prob * 100)));
  const r = 56;
  const halfC = Math.PI * r;
  const color = pct >= 60 ? '#dc2626' : pct >= 30 ? '#d97706' : '#16a34a';
  const angle = -90 + (pct / 100) * 180;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, background: '#f8fafc', border: '1px solid #e5e7eb', borderRadius: 12, padding: '10px 14px' }}>
      <svg width="144" height="86" viewBox="0 0 144 86" style={{ flexShrink: 0 }}>
        <path d="M 16 74 A 56 56 0 0 1 128 74" fill="none" stroke="#e2e8f0" strokeWidth="11" strokeLinecap="round" />
        <path
          d="M 16 74 A 56 56 0 0 1 128 74"
          fill="none"
          stroke={color}
          strokeWidth="11"
          strokeLinecap="round"
          strokeDasharray={halfC}
          strokeDashoffset={halfC * (1 - pct / 100)}
          style={{ transition: 'stroke-dashoffset 0.7s ease' }}
        />
        <g transform={`translate(72,74) rotate(${angle})`} style={{ transition: 'transform 0.7s ease' }}>
          <line x1="0" y1="0" x2="0" y2="-44" stroke="#0f172a" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="0" cy="0" r="4.5" fill="#0f172a" />
        </g>
        <text x="72" y="64" textAnchor="middle" fontSize="15" fontWeight="800" fill={color}>{pct}%</text>
      </svg>
      <div style={{ minWidth: 0 }}>
        <span className={`badge ${pct >= 60 ? 'danger' : pct >= 30 ? 'warn' : ''}`}>{level} RISK · 72H FORECAST</span>
        <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a', marginTop: 4 }}>{threat || 'Canopy Healthy'}</div>
        <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>Fused Spore-Trap + Microclimate + Thermal Δ</div>
      </div>
    </div>
  );
}

function PathologyDonut({ breakdown }) {
  const nec = Number(breakdown?.necrotic_lesions || 0);
  const pow = Number(breakdown?.powdery_spores || 0);
  const chl = Number(breakdown?.chlorosis_halo || 0);
  const healthy = Math.max(0, Number((100 - nec - pow - chl).toFixed(1)));
  const items = [
    { label: 'Healthy Canopy', val: healthy, color: '#16a34a' },
    { label: 'Necrotic / Blight', val: nec, color: '#dc2626' },
    { label: 'Powdery Spores', val: pow, color: '#0284c7' },
    { label: 'Chlorosis Halo', val: chl, color: '#f59e0b' },
  ];
  const r = 34;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 12, padding: '10px 12px' }}>
      <svg width="88" height="88" viewBox="0 0 88 88" style={{ flexShrink: 0 }}>
        {items.map((it) => {
          const seg = (it.val / 100) * c;
          const dashOffset = -offset;
          offset += seg;
          return (
            <circle
              key={it.label}
              cx="44"
              cy="44"
              r={r}
              fill="none"
              stroke={it.color}
              strokeWidth="10"
              strokeDasharray={`${seg} ${c}`}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 44 44)"
            />
          );
        })}
        <text x="44" y="47" textAnchor="middle" fontSize="13" fontWeight="800" fill="#0f172a">{healthy}%</text>
      </svg>
      <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
        {items.map((it) => (
          <div key={it.label} style={{ fontSize: 11, display: 'flex', alignItems: 'center', gap: 5 }}>
            <span style={{ width: 8, height: 8, borderRadius: 2, background: it.color, flexShrink: 0 }} />
            <span style={{ color: '#475569' }}>{it.label}:</span>
            <strong style={{ color: '#0f172a' }}>{it.val}%</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function SporeCamPanel({ twin, scenario }) {
  const [cvResult, setCvResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  if (!twin) return null;
  const spore = twin.last_spore_cam || {};
  const dis = twin.disease_risk || {};
  const sampleUrl = `/api/v1/spore-cam/sample/${encodeURIComponent(twin.field_id)}?scenario=${encodeURIComponent(scenario)}`;

  const runSampleAnalysis = async () => {
    setBusy(true);
    setErr('');
    try {
      const res = await api.analyzeSporeSample(twin.field_id, scenario);
      setCvResult(res);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleUpload = async (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setErr('');
    try {
      const res = await api.uploadDiseaseImage(file, {
        crop: twin.crop,
        system: twin.system,
        air_temp_c: twin.air_temp_c,
        rh_pct: twin.rh_pct,
        leaf_wet_hours: twin.leaf_wet ? 8 : 2,
        spore_count_m3: spore.spore_count_m3 || 120,
      });
      setCvResult(res);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const riskProb = cvResult ? cvResult.fused_disease_risk : dis.risk_probability_72h || 0;
  const riskLevel = cvResult ? (cvResult.severity_pct >= 8 ? 'HIGH' : cvResult.severity_pct >= 2 ? 'MODERATE' : 'LOW') : dis.risk_level || 'LOW';
  const threatName = cvResult ? `${cvResult.detected_class} (${Math.round(cvResult.visual_confidence * 100)}%)` : dis.primary_threat;
  const prevList = cvResult?.preventive_measures || dis.preventive_measures || [];
  const corrList = cvResult?.corrective_measures || dis.corrective_measures || [];

  const breakdown = cvResult?.breakdown_pct || {
    necrotic_lesions: Number(((spore.foliar_lesion_pct || 0.4) * 0.65).toFixed(1)),
    powdery_spores: Number(((spore.foliar_lesion_pct || 0.4) * 0.2).toFixed(1)),
    chlorosis_halo: Number(((spore.foliar_lesion_pct || 0.4) * 0.15).toFixed(1)),
  };

  return (
    <div className="grid-2x2" style={{ gridTemplateColumns: '1fr 1.05fr' }}>
      {/* LEFT: Live Vision + Segmentation */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Camera size={16} color="#0284c7" />
            Spore-Cam Optical &amp; Thermal ({spore.camera_id || 'sporecam-01'})
          </h2>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn-primary" onClick={runSampleAnalysis} disabled={busy}>
              {busy ? 'Scanning...' : 'Run CV Scan'}
            </button>
            <label className="btn" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer', background: '#fff', border: '1px solid #d1d5db', borderRadius: 8, padding: '5px 10px', fontSize: 12, fontWeight: 600 }}>
              <UploadCloud size={13} />
              Upload Leaf
              <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleUpload} />
            </label>
          </div>
        </div>

        {err && <div className="alert-item high">{err}</div>}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 600, color: '#64748b', marginBottom: 4 }}>Live Camera Feed</div>
            <img src={sampleUrl} alt="Spore Cam live frame" style={{ width: '100%', height: 225, objectFit: 'cover', borderRadius: 10, border: '1px solid #cbd5e1' }} />
          </div>
          <div>
            <div style={{ fontSize: 11, fontWeight: 600, color: '#64748b', marginBottom: 4 }}>AI Lesion Segmentation</div>
            {cvResult?.overlay_png_base64 ? (
              <img
                src={`data:image/png;base64,${cvResult.overlay_png_base64}`}
                alt="Lesion segmentation overlay"
                style={{ width: '100%', height: 225, objectFit: 'cover', borderRadius: 10, border: '1px solid #cbd5e1' }}
              />
            ) : (
              <div style={{ height: 225, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#f8fafc', borderRadius: 10, border: '1px dashed #cbd5e1', color: '#64748b', fontSize: 12, padding: 14, textAlign: 'center', gap: 6 }}>
                <Activity size={24} color="#0284c7" />
                <span>Click <strong>Run CV Scan</strong> to generate lesion overlay mask</span>
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 'auto' }}>
          <div className="mini-stat">
            <div className="k">Airborne Spores</div>
            <div className="v">{spore.spore_count_m3 ?? 0} <span style={{ fontSize: 11, fontWeight: 500 }}>/m³</span></div>
            <div className="s">{spore.dominant_spore_class || 'baseline'}</div>
          </div>
          <div className="mini-stat">
            <div className="k">Thermal Δ Canopy</div>
            <div className="v">{spore.canopy_thermal_delta_c ?? 0}°C</div>
            <div className="s">MLX90640 IR delta</div>
          </div>
          <div className="mini-stat">
            <div className="k">Leaf Wetness</div>
            <div className="v">{twin.leaf_wet ? 'WET' : 'DRY'}</div>
            <div className="s">PHYTOS-31 status</div>
          </div>
        </div>
      </div>

      {/* RIGHT: Speedometer Gauge + Donut + Visual Action Tiles */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 style={{ margin: 0 }}>Disease Risk Gauge &amp; Action Matrix</h2>
        <RiskSpeedometer prob={riskProb} level={riskLevel} threat={threatName} />
        <PathologyDonut breakdown={breakdown} />

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 'auto' }}>
          <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: 10, padding: '9px 11px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 700, color: '#0369a1', marginBottom: 6 }}>
              <ShieldCheck size={14} />
              PREVENTIVE ACTIONS
            </div>
            {prevList.slice(0, 2).map((m, i) => (
              <div key={i} title={m} style={{ fontSize: 11.5, color: '#0c4a6e', marginBottom: 4, display: 'flex', gap: 5 }}>
                <span>•</span>
                <span>{m.length > 62 ? `${m.slice(0, 60)}…` : m}</span>
              </div>
            ))}
          </div>

          <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, padding: '9px 11px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 700, color: '#b45309', marginBottom: 6 }}>
              <ShieldAlert size={14} />
              CORRECTIVE RESPONSE
            </div>
            {corrList.slice(0, 2).map((m, i) => (
              <div key={i} title={m} style={{ fontSize: 11.5, color: '#78350f', marginBottom: 4, display: 'flex', gap: 5 }}>
                <span>•</span>
                <span>{m.length > 62 ? `${m.slice(0, 60)}…` : m}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
