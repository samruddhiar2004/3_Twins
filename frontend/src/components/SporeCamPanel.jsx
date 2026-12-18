import React, { useEffect, useState } from 'react';
import { BookOpen, Camera, Microscope, ShieldAlert, ShieldCheck, UploadCloud } from 'lucide-react';
import { api } from '../api';

function RiskSpeedometer({ prob = 0, level = 'LOW', threat = 'Healthy' }) {
  const pct = Math.max(0, Math.min(100, Math.round(prob * 100)));
  const r = 54;
  const halfC = Math.PI * r;
  const color = pct >= 60 ? '#B83A3A' : pct >= 30 ? '#B7791F' : '#2E6F40';
  const angle = -90 + (pct / 100) * 180;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, padding: '9px 12px' }}>
      <svg width="136" height="82" viewBox="0 0 136 82" style={{ flexShrink: 0 }}>
        <path d="M 14 70 A 54 54 0 0 1 122 70" fill="none" stroke="#e1e4dd" strokeWidth="10" strokeLinecap="round" />
        <path
          d="M 14 70 A 54 54 0 0 1 122 70"
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={halfC}
          strokeDashoffset={halfC * (1 - pct / 100)}
          style={{ transition: 'stroke-dashoffset 0.6s ease' }}
        />
        <g transform={`translate(68,70) rotate(${angle})`} style={{ transition: 'transform 0.6s ease' }}>
          <line x1="0" y1="0" x2="0" y2="-40" stroke="#252B27" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="0" cy="0" r="4" fill="#252B27" />
        </g>
        <text x="68" y="61" textAnchor="middle" fontSize="14" fontWeight="700" fill={color}>{pct}%</text>
      </svg>
      <div style={{ minWidth: 0 }}>
        <span className={`badge ${pct >= 60 ? 'danger' : pct >= 30 ? 'warn' : ''}`}>{level} RISK · 72H FORECAST</span>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)', marginTop: 4 }}>{threat || 'Canopy Healthy'}</div>
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>Inoculum + Temp/RH + Leaf Wetness Fusion</div>
      </div>
    </div>
  );
}

export default function SporeCamPanel({ twin, scenario }) {
  const [cvResult, setCvResult] = useState(null);
  const [micro, setMicro] = useState(null);
  const [pathogens, setPathogens] = useState([]);
  const [showLib, setShowLib] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!twin?.field_id) return;
    api.microscope(twin.field_id, scenario).then(setMicro).catch(() => {});
    api.pathogens().then(setPathogens).catch(() => {});
  }, [twin?.field_id, scenario]);

  if (!twin) return null;
  const spore = twin.last_spore_cam || {};
  const dis = twin.disease_risk || {};
  const sampleUrl = `/api/v1/spore-cam/sample/${encodeURIComponent(twin.field_id)}?scenario=${encodeURIComponent(scenario)}`;

  const runSampleAnalysis = async () => {
    setBusy(true);
    setErr('');
    try {
      const [res, mRes] = await Promise.all([
        api.analyzeSporeSample(twin.field_id, scenario),
        api.microscope(twin.field_id, scenario),
      ]);
      setCvResult(res);
      setMicro(mRes);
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

  return (
    <div className="grid-2x2" style={{ gridTemplateColumns: '1.15fr 1fr' }}>
      {/* LEFT: Microscopic Spore-Trap + Canopy Vision + Segmentation */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Microscope size={16} color="#234B37" />
            SporeCam Trap &amp; Canopy Vision ({spore.camera_id || 'sporecam-01'})
          </h2>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn-primary" onClick={runSampleAnalysis} disabled={busy}>
              {busy ? 'Scanning...' : 'Run Spore + Leaf CV'}
            </button>
            <label className="btn" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer', background: '#fff', border: '1px solid #d5d9d0', borderRadius: 7, padding: '5px 9px', fontSize: 12, fontWeight: 600 }}>
              <UploadCloud size={13} />
              Upload Leaf
              <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleUpload} />
            </label>
          </div>
        </div>

        {err && <div className="alert-item high">{err}</div>}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          <div>
            <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--muted)', marginBottom: 4 }}>400× Air Spore Slide (Sim)</div>
            {micro?.slide_png_base64 ? (
              <img src={`data:image/png;base64,${micro.slide_png_base64}`} alt="Microscopic spore trap" style={{ width: '100%', height: 185, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)' }} />
            ) : (
              <div style={{ height: 185, background: 'var(--bg)', borderRadius: 8, border: '1px solid var(--border)' }} />
            )}
          </div>
          <div>
            <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--muted)', marginBottom: 4 }}>Canopy RGB Frame (Sim)</div>
            <img src={sampleUrl} alt="Canopy RGB frame" style={{ width: '100%', height: 185, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)' }} />
          </div>
          <div>
            <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--muted)', marginBottom: 4 }}>Lesion Segmentation Mask</div>
            {cvResult?.overlay_png_base64 ? (
              <img src={`data:image/png;base64,${cvResult.overlay_png_base64}`} alt="Lesion segmentation" style={{ width: '100%', height: 185, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)' }} />
            ) : (
              <div style={{ height: 185, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)', borderRadius: 8, border: '1px dashed var(--border)', color: 'var(--muted)', fontSize: 11, padding: 10, textAlign: 'center', gap: 5 }}>
                <Camera size={20} color="#78977A" />
                <span>Click <strong>Run Spore + Leaf CV</strong></span>
              </div>
            )}
          </div>
        </div>

        <div style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 10px', fontSize: 11.5 }}>
          <strong>Spore Classification (Simulated):</strong> {micro?.pathogen_label || 'Loading...'} · Est. <strong>{micro?.estimated_spores_m3 ?? spore.spore_count_m3} spores/m³</strong> (Conf. {Math.round((micro?.confidence || 0.9) * 100)}%)
          <div style={{ fontSize: 10.5, color: 'var(--warn)', marginTop: 3 }}>
            Scientific Note: Airborne spore presence measures inoculum load only — it does NOT confirm plant infection without conducive wetness and foliar verification.
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 'auto' }}>
          <div className="mini-stat">
            <div className="k">Sampler Health</div>
            <div className="v" style={{ fontSize: 13 }}>ACTIVE · Simulated</div>
            <div className="s">Cyclone 12 L/min</div>
          </div>
          <div className="mini-stat">
            <div className="k">Canopy Thermal Δ</div>
            <div className="v">{spore.canopy_thermal_delta_c ?? 0}°C</div>
            <div className="s">MLX90640 IR delta</div>
          </div>
          <div className="mini-stat">
            <div className="k">Leaf Wetness</div>
            <div className="v">{twin.leaf_wet ? 'WET' : 'DRY'}</div>
            <div className="s">PHYTOS-31</div>
          </div>
        </div>
      </div>

      {/* RIGHT: Scientific Risk Gauge + Pathogen Library Toggle + Action Matrix */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0 }}>Disease Risk Assessment &amp; Library</h2>
          <button className="btn" onClick={() => setShowLib(!showLib)} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <BookOpen size={12} />
            {showLib ? 'Risk View' : 'Pathogen Library'}
          </button>
        </div>

        {showLib ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7, overflowY: 'auto' }}>
            {pathogens.map((p) => (
              <div key={p.id} style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 10px', fontSize: 11.5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{p.name}</strong>
                  <span className="badge muted">Alert ≥ {p.threshold_spores_m3}/m³</span>
                </div>
                <div style={{ color: 'var(--muted)', fontSize: 11, marginTop: 3 }}>Morphology: {p.spore_morphology}</div>
                <div style={{ color: 'var(--brand)', fontSize: 11, marginTop: 2 }}>{p.note}</div>
              </div>
            ))}
          </div>
        ) : (
          <>
            <RiskSpeedometer prob={riskProb} level={riskLevel} threat={threatName} />

            <div style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, padding: '9px 11px' }}>
              <h3>Visual Lesion Breakdown</h3>
              {[
                ['Necrotic / Blight Lesions', cvResult?.breakdown_pct?.necrotic_lesions ?? Number(((spore.foliar_lesion_pct || 0.4) * 0.65).toFixed(1)), '#B83A3A'],
                ['Powdery Mildew Spores', cvResult?.breakdown_pct?.powdery_spores ?? Number(((spore.foliar_lesion_pct || 0.4) * 0.2).toFixed(1)), '#2B6CB0'],
                ['Chlorosis / Viral Halo', cvResult?.breakdown_pct?.chlorosis_halo ?? Number(((spore.foliar_lesion_pct || 0.4) * 0.15).toFixed(1)), '#B7791F'],
              ].map(([lbl, val, col]) => (
                <div key={lbl} style={{ marginBottom: 6, fontSize: 11.5 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>{lbl}</span>
                    <strong>{val}%</strong>
                  </div>
                  <div className="bar-meter" style={{ height: 6 }}>
                    <div style={{ width: `${Math.min(100, val * 4)}%`, background: col }} />
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 'auto' }}>
              <div style={{ background: 'var(--info-soft)', border: '1px solid #c7ddef', borderRadius: 8, padding: '9px 10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 700, color: 'var(--info)', marginBottom: 5 }}>
                  <ShieldCheck size={14} />
                  PREVENTIVE PROTOCOL
                </div>
                {prevList.slice(0, 2).map((m, i) => (
                  <div key={i} title={m} style={{ fontSize: 11, color: '#1e4b7a', marginBottom: 4 }}>• {m}</div>
                ))}
              </div>

              <div style={{ background: 'var(--warn-soft)', border: '1px solid #eed9ad', borderRadius: 8, padding: '9px 10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 700, color: 'var(--warn)', marginBottom: 5 }}>
                  <ShieldAlert size={14} />
                  CORRECTIVE ACTION
                </div>
                {corrList.slice(0, 2).map((m, i) => (
                  <div key={i} title={m} style={{ fontSize: 11, color: '#6e4710', marginBottom: 4 }}>• {m}</div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
