import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Droplets, FlaskConical, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { api } from '../api';

function compactSoilTag(note = '', score = 50) {
  const n = note.toLowerCase();
  if (n.includes('substrate')) return 'GH Substrate · Pulse Drip';
  if (n.includes('warms fast')) return 'Fast Warmup · Low Wilt';
  if (n.includes('nutrient retention')) return 'High Fertility · Balanced';
  if (n.includes('ph <5.6') || n.includes('lime')) return 'Needs Dolomite / pH Lift';
  if (n.includes('raised beds') || n.includes('waterlogging')) return 'Needs 25cm Raised Beds';
  return score >= 80 ? 'Optimal Root Zone' : score >= 65 ? 'Manageable' : 'Marginal';
}

function ScoreDonut({ score = 0, label, sub }) {
  const pct = Math.max(0, Math.min(100, Number(score) || 0));
  const r = 34;
  const c = 2 * Math.PI * r;
  const color = pct >= 80 ? '#16a34a' : pct >= 60 ? '#0284c7' : '#d97706';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      <svg width="86" height="86" viewBox="0 0 86 86">
        <circle cx="43" cy="43" r={r} fill="none" stroke="#e2e8f0" strokeWidth="8" />
        <circle
          cx="43"
          cy="43"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
          strokeLinecap="round"
          transform="rotate(-90 43 43)"
          style={{ transition: 'stroke-dashoffset 0.7s ease' }}
        />
        <text x="43" y="45" textAnchor="middle" fontSize="17" fontWeight="800" fill="#0f172a">
          {Math.round(pct)}
        </text>
        <text x="43" y="57" textAnchor="middle" fontSize="8.5" fontWeight="600" fill="#64748b">
          /100
        </text>
      </svg>
      <div>
        <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>{label}</div>
        <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>{sub}</div>
      </div>
    </div>
  );
}

function FertigationFlowSvg({ estEc, phRange, tankAGrams, tankBGrams }) {
  const ecVal = estEc ?? '--';
  const phStr = Array.isArray(phRange) ? phRange.join('–') : '6.0–6.8';
  return (
    <svg viewBox="0 0 560 118" style={{ width: '100%', height: 118, background: '#f8fafc', borderRadius: 12, border: '1px solid #e5e7eb', marginBottom: 10 }}>
      {/* Animated Flow Pipelines */}
      <path d="M 88 58 L 154 34" stroke="#bae6fd" strokeWidth="5" fill="none" />
      <path d="M 88 58 L 154 34" className="flow-pipe" stroke="#0284c7" strokeWidth="2.5" fill="none" />

      <path d="M 88 58 L 154 84" stroke="#bbf7d0" strokeWidth="5" fill="none" />
      <path d="M 88 58 L 154 84" className="flow-pipe" stroke="#16a34a" strokeWidth="2.5" fill="none" />

      <path d="M 244 34 L 314 58" stroke="#bbf7d0" strokeWidth="5" fill="none" />
      <path d="M 244 34 L 314 58" className="flow-pipe" stroke="#16a34a" strokeWidth="2.5" fill="none" />

      <path d="M 244 84 L 314 58" stroke="#bae6fd" strokeWidth="5" fill="none" />
      <path d="M 244 84 L 314 58" className="flow-pipe" stroke="#0284c7" strokeWidth="2.5" fill="none" />

      <path d="M 424 58 L 474 58" stroke="#99f6e4" strokeWidth="6" fill="none" />
      <path d="M 424 58 L 474 58" className="flow-pipe" stroke="#0d9488" strokeWidth="3" fill="none" />

      {/* Raw Water Tank */}
      <rect x="16" y="24" width="72" height="68" rx="9" fill="#ffffff" stroke="#0284c7" strokeWidth="1.5" />
      <rect x="20" y="46" width="64" height="42" rx="6" fill="#bae6fd" opacity="0.85" />
      <text x="52" y="40" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#0369a1">RAW WATER</text>
      <text x="52" y="69" textAnchor="middle" fontSize="9" fontWeight="700" fill="#0f172a">Filtered</text>

      {/* Tank A (Ca + NO3 + Fe) */}
      <rect x="154" y="12" width="90" height="44" rx="8" fill="#ffffff" stroke="#16a34a" strokeWidth="1.5" />
      <rect x="157" y="26" width="84" height="27" rx="5" fill="#bbf7d0" opacity="0.85" />
      <text x="199" y="24" textAnchor="middle" fontSize="9" fontWeight="800" fill="#166534">TANK A (Ca/N)</text>
      <text x="199" y="44" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#0f172a">{Math.round(tankAGrams)} g</text>

      {/* Tank B (P + K + Mg + S) */}
      <rect x="154" y="64" width="90" height="44" rx="8" fill="#ffffff" stroke="#0284c7" strokeWidth="1.5" />
      <rect x="157" y="78" width="84" height="27" rx="5" fill="#bae6fd" opacity="0.85" />
      <text x="199" y="76" textAnchor="middle" fontSize="9" fontWeight="800" fill="#0369a1">TANK B (P/K/Mg)</text>
      <text x="199" y="96" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#0f172a">{Math.round(tankBGrams)} g</text>

      {/* Mixing Manifold */}
      <rect x="314" y="26" width="110" height="64" rx="10" fill="#ffffff" stroke="#0d9488" strokeWidth="1.8" />
      <circle cx="325" cy="40" r="3.5" fill="#16a34a" className="pulse-dot" />
      <text x="378" y="43" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#0f766e">EC / pH MIXER</text>
      <text x="369" y="62" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#0f172a">{ecVal} dS/m</text>
      <text x="369" y="77" textAnchor="middle" fontSize="9" fontWeight="600" fill="#64748b">Target pH {phStr}</text>

      {/* Drip Zone */}
      <rect x="474" y="26" width="72" height="64" rx="10" fill="#ecfdf5" stroke="#16a34a" strokeWidth="1.5" />
      <text x="510" y="51" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#166534">DRIP</text>
      <text x="510" y="65" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#166534">EMITTERS</text>
      <text x="510" y="80" textAnchor="middle" fontSize="8" fontWeight="600" fill="#0d9488">Root Zone</text>
    </svg>
  );
}

export default function FertigationPanel({ twin, catalog }) {
  const [soilType, setSoilType] = useState(twin?.farm?.soil_type || 'red_sandy_loam');
  const [soilFeas, setSoilFeas] = useState(null);
  const [credits, setCredits] = useState({ n: 0, p: 0, k: 0, water_ec: 0.4 });
  const [fertPlan, setFertPlan] = useState(twin?.fertigation_plan || null);
  const [approver, setApprover] = useState('Agronomist Lead');
  const [approvals, setApprovals] = useState([]);
  const [showCredits, setShowCredits] = useState(false);

  useEffect(() => {
    if (!twin) return;
    setSoilType(twin.farm.soil_type || 'red_sandy_loam');
    setFertPlan(twin.fertigation_plan);
    api.soilFeasibility({
      crop: twin.crop,
      system: twin.system,
      soil_type: twin.farm.soil_type || 'red_sandy_loam',
      day_temp_c: twin.air_temp_c,
      night_temp_c: Math.max(12, twin.air_temp_c - 6),
      rh_pct: twin.rh_pct,
      soil_ph: twin.root_ph,
      soil_ec_ds_m: twin.root_ec_ds_m,
    }).then(setSoilFeas).catch(() => {});
    api.listApprovals(twin.field_id).then(setApprovals).catch(() => {});
  }, [twin?.field_id]);

  if (!twin) return null;

  const runSoilCheck = async (st) => {
    setSoilType(st);
    const res = await api.soilFeasibility({
      crop: twin.crop,
      system: twin.system,
      soil_type: st,
      day_temp_c: twin.air_temp_c,
      night_temp_c: Math.max(12, twin.air_temp_c - 6),
      rh_pct: twin.rh_pct,
      soil_ph: twin.root_ph,
      soil_ec_ds_m: twin.root_ec_ds_m,
    });
    setSoilFeas(res);
  };

  const reSolveFertigation = async () => {
    const res = await api.solveFertigation({
      crop: twin.crop,
      system: twin.system,
      dat: twin.dat,
      area_m2: twin.farm.area_m2,
      soil_n_credit_kg_ha: credits.n,
      soil_p_credit_kg_ha: credits.p,
      soil_k_credit_kg_ha: credits.k,
      water_ec_ds_m: credits.water_ec,
    });
    setFertPlan(res);
  };

  const submitApproval = async (decision) => {
    await api.approveAdvisory({
      field_id: twin.field_id,
      advisory_type: 'fertigation_irrigation_plan',
      decision,
      approved_by: approver,
      notes: `DAT ${twin.dat} (${twin.stage}), est EC ${fertPlan?.estimated_feed_ec_ds_m} dS/m`,
    });
    const list = await api.listApprovals(twin.field_id);
    setApprovals(list);
  };

  const soils = catalog?.soils || {};
  const products = [...(fertPlan?.tank_a || []), ...(fertPlan?.tank_b || [])];
  const maxKg = Math.max(1, ...products.map((p) => Number(p.kg_per_week) || 0));
  const tankAGrams = (fertPlan?.tank_a || []).reduce((acc, r) => acc + (Number(r.g_per_event) || 0), 0);
  const tankBGrams = (fertPlan?.tank_b || []).reduce((acc, r) => acc + (Number(r.g_per_event) || 0), 0);
  const latestApproval = approvals[0];

  return (
    <div className="grid-2x2" style={{ gridTemplateColumns: '1fr 1.15fr' }}>
      {/* LEFT: Visual Soil Ranking Bars & Feasibility Gauge */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <h2 style={{ margin: 0 }}>Soil &amp; Media Match ({twin.crop.toUpperCase()})</h2>
          <select value={soilType} onChange={(e) => runSoilCheck(e.target.value)} style={{ maxWidth: 210 }}>
            {Object.entries(soils).map(([id, s]) => (
              <option key={id} value={id}>{s.name}</option>
            ))}
          </select>
        </div>

        {soilFeas && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc', borderRadius: 12, padding: '10px 14px', border: '1px solid #e5e7eb' }}>
              <ScoreDonut
                score={soilFeas.overall_feasibility_score}
                label={`${soilFeas.feasibility_class} Suitability`}
                sub={`VPD ${soilFeas.vpd_day_kpa} kPa · Root pH ${twin.root_ph ?? '--'}`}
              />
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                <span className="badge">{twin.system === 'greenhouse' ? 'Controlled Polyhouse' : 'Open Field'}</span>
                <span className="badge sky">Root EC {twin.root_ec_ds_m ?? '--'} dS/m</span>
              </div>
            </div>

            <div>
              <h3 style={{ marginTop: 2 }}>Substrate &amp; Soil Ranking (Click Bar to Test)</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {soilFeas.soil_ranking_for_crop.map((s) => {
                  const active = s.soil_id === soilType;
                  const barColor = s.suitability_score >= 80 ? '#16a34a' : s.suitability_score >= 65 ? '#0284c7' : '#d97706';
                  return (
                    <button
                      key={s.soil_id}
                      type="button"
                      title={s.note}
                      onClick={() => runSoilCheck(s.soil_id)}
                      style={{
                        textAlign: 'left',
                        background: active ? '#f0fdf4' : '#ffffff',
                        border: active ? '1.5px solid #16a34a' : '1px solid #e5e7eb',
                        borderRadius: 10,
                        padding: '7px 10px',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, marginBottom: 4 }}>
                        <strong style={{ color: '#0f172a' }}>{s.name.split('(')[0].trim()}</strong>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: 10.5, color: '#64748b' }}>{compactSoilTag(s.note, s.suitability_score)}</span>
                          <span className={`badge ${s.suitability_score >= 80 ? '' : s.suitability_score >= 65 ? 'sky' : 'warn'}`}>
                            {s.suitability_score}%
                          </span>
                        </div>
                      </div>
                      <div className="bar-meter" style={{ height: 8, marginTop: 0 }}>
                        <div className="anim-bar" style={{ width: `${s.suitability_score}%`, background: barColor }} />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ marginTop: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {(soilFeas.recommendations || []).slice(0, 2).map((r, i) => (
                <div key={i} className="badge sky" style={{ padding: '5px 10px', borderRadius: 8, fontSize: 11, whiteSpace: 'normal', lineHeight: 1.3 }}>
                  <ShieldCheck size={13} style={{ marginRight: 5, flexShrink: 0 }} />
                  {r.length > 78 ? `${r.slice(0, 76)}…` : r}
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* RIGHT: Animated A/B Tank Flow + Horizontal Dosing Bars */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
            <FlaskConical size={16} color="#16a34a" />
            A/B Fertigation Flow (Week {fertPlan?.week})
          </h2>
          <button className="btn" onClick={() => setShowCredits(!showCredits)} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <SlidersHorizontal size={12} />
            {showCredits ? 'Hide Credits' : 'Soil Credits'}
          </button>
        </div>

        {showCredits && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6, background: '#f8fafc', padding: 8, borderRadius: 10, border: '1px solid #e5e7eb', alignItems: 'end' }}>
            {[
              ['n', 'Soil N'],
              ['p', 'P₂O₅'],
              ['k', 'K₂O'],
              ['water_ec', 'Water EC'],
            ].map(([k, lbl]) => (
              <label key={k} style={{ fontSize: 10.5, color: '#64748b', fontWeight: 600 }}>
                {lbl}
                <input
                  type="number"
                  step="0.1"
                  value={credits[k]}
                  onChange={(e) => setCredits({ ...credits, [k]: Number(e.target.value) })}
                  style={{ width: '100%', marginTop: 2 }}
                />
              </label>
            ))}
            <button className="btn-primary" onClick={reSolveFertigation}>Update</button>
          </div>
        )}

        {fertPlan && (
          <>
            <FertigationFlowSvg
              estEc={fertPlan.estimated_feed_ec_ds_m}
              phRange={fertPlan.target_ph_range}
              tankAGrams={tankAGrams}
              tankBGrams={tankBGrams}
            />

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>Weekly Nutrient Dosing Bars (Tank A vs Tank B)</h3>
              <span style={{ fontSize: 11, color: '#64748b' }}>
                <Droplets size={12} style={{ verticalAlign: -2, marginRight: 3, color: '#0284c7' }} />
                Sequential Pulse Injection
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {products.map((row, idx) => {
                const isA = row.tank === 'A';
                const w = Math.max(8, Math.round(((Number(row.kg_per_week) || 0) / maxKg) * 100));
                const shortName = row.product.replace(/\s*\([^)]*\)/g, '');
                return (
                  <div key={idx} style={{ display: 'grid', gridTemplateColumns: '32px 150px 1fr 112px', alignItems: 'center', gap: 8, fontSize: 11.5 }}>
                    <span className={`badge ${isA ? '' : 'sky'}`} style={{ justifyContent: 'center' }}>{row.tank}</span>
                    <span style={{ fontWeight: 600, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={row.product}>
                      {shortName}
                    </span>
                    <div className="bar-meter" style={{ height: 10, marginTop: 0 }}>
                      <div
                        className="anim-bar"
                        style={{
                          width: `${w}%`,
                          background: isA ? 'linear-gradient(90deg, #16a34a, #22c55e)' : 'linear-gradient(90deg, #0284c7, #38bdf8)',
                        }}
                      />
                    </div>
                    <span style={{ textAlign: 'right', fontWeight: 700, color: '#334155', whiteSpace: 'nowrap' }}>
                      {row.kg_per_week} kg <span style={{ color: '#64748b', fontWeight: 500 }}>({row.g_per_event}g)</span>
                    </span>
                  </div>
                );
              })}
            </div>

            <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingTop: 8, borderTop: '1px solid #e5e7eb', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input value={approver} onChange={(e) => setApprover(e.target.value)} style={{ width: 130 }} placeholder="Reviewer" />
                <button className="btn-primary" onClick={() => submitApproval('APPROVED')}>Approve</button>
                <button className="btn" onClick={() => submitApproval('HOLD_FOR_LAB')}>Hold Lab</button>
              </div>
              {latestApproval ? (
                <span className={`badge ${latestApproval.decision === 'APPROVED' ? '' : 'warn'}`} style={{ gap: 4 }}>
                  {latestApproval.decision === 'APPROVED' ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                  {latestApproval.decision} · {latestApproval.approved_by}
                </span>
              ) : (
                <span style={{ fontSize: 11, color: '#64748b' }}>Awaiting sign-off</span>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
