import React, { useEffect, useState } from 'react';
import { Activity, AlertCircle, Bot, CloudSun, MessageSquare, Send, TrendingUp } from 'lucide-react';
import { api } from '../api';
import YieldOptPanel from './YieldOptPanel';

function ForecastLineChart({ forecast }) {
  const pts = forecast?.points || [];
  if (!pts.length) {
    return (
      <div style={{ padding: 20, background: 'var(--bg)', borderRadius: 8, border: '1px solid var(--border)', fontSize: 12, color: 'var(--muted)' }}>
        {forecast?.reason || 'Forecast unavailable due to missing telemetry.'}
      </div>
    );
  }
  const w = 640;
  const h = 190;
  const padL = 34;
  const padR = 14;
  const padT = 14;
  const padB = 26;
  const pw = w - padL - padR;
  const ph = h - padT - padB;

  const temps = pts.map((p) => p.temp_c);
  const rhs = pts.map((p) => p.rh_pct);
  const tMin = Math.floor(Math.min(...temps, 12) - 1);
  const tMax = Math.ceil(Math.max(...temps, 34) + 1);

  const xAt = (i) => padL + (i / Math.max(1, pts.length - 1)) * pw;
  const yTemp = (v) => padT + ph - ((v - tMin) / Math.max(1, tMax - tMin)) * ph;
  const yRh = (v) => padT + ph - (v / 100) * ph;

  const tempPath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yTemp(p.temp_c)}`).join(' ');
  const rhPath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yRh(p.rh_pct)}`).join(' ');
  const bandPts = [
    ...pts.map((p, i) => `${xAt(i)},${yTemp(p.temp_band_c[1])}`),
    ...[...pts].reverse().map((p, i) => `${xAt(pts.length - 1 - i)},${yTemp(p.temp_band_c[0])}`),
  ].join(' ');

  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
      {[0, 0.5, 1].map((f) => {
        const y = padT + f * ph;
        const tVal = Math.round(tMax - f * (tMax - tMin));
        return (
          <g key={f}>
            <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#e1e4dd" strokeDasharray="3 3" />
            <text x={padL - 5} y={y + 4} textAnchor="end" fontSize="10" fill="#747d76">{tVal}°</text>
          </g>
        );
      })}
      <polygon points={bandPts} fill="#234B37" opacity="0.12" />
      <path d={tempPath} fill="none" stroke="#234B37" strokeWidth="2.3" />
      <path d={rhPath} fill="none" stroke="#2B6CB0" strokeWidth="2" strokeDasharray="5 3" />
      {pts.map((p, i) => (
        <g key={i}>
          <circle cx={xAt(i)} cy={yTemp(p.temp_c)} r="3" fill="#234B37" />
          <text x={xAt(i)} y={h - 6} textAnchor="middle" fontSize="9.5" fill="#747d76">{p.label}</text>
        </g>
      ))}
    </svg>
  );
}

const QUICK_PROMPTS = [
  'How are tomato plants performing today?',
  'Which open-field plots have low soil moisture?',
  'Is there an increase in airborne fungal spores?',
  'Why is VPD outside range or how is climate?',
  'Compare greenhouse and open-field crop performance.',
];

export default function AiIntelligencePanel({ twin }) {
  const [subTab, setSubTab] = useState('yield');
  const [forecast, setForecast] = useState(null);
  const [anomalies, setAnomalies] = useState(null);
  const [question, setQuestion] = useState(QUICK_PROMPTS[0]);
  const [ragRes, setRagRes] = useState(null);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    if (!twin?.field_id) return;
    api.forecast(twin.field_id, 24).then(setForecast).catch(() => {});
    api.anomalies(twin.field_id).then(setAnomalies).catch(() => {});
  }, [twin?.field_id, twin?.timestamp]);

  if (!twin) return null;

  const ask = async (qText = question) => {
    if (!qText.trim()) return;
    setAsking(true);
    try {
      const res = await api.askAssistant(qText, twin.field_id);
      setRagRes(res);
    } finally {
      setAsking(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1, minHeight: 0 }}>
      {/* Clean Sub-Workspace Switcher */}
      <div className="card" style={{ padding: '8px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div className="seg-group">
          {[
            ['yield', 'Yield & What-If Simulator', TrendingUp],
            ['forecast', '24h Microclimate Forecast', CloudSun],
            ['anomalies', `Sensor Anomalies (${anomalies?.anomaly_count ?? 0})`, AlertCircle],
            ['assistant', 'AI Agronomist Assistant', Bot],
          ].map(([id, label, Icon]) => (
            <button key={id} className={`seg-btn ${subTab === id ? 'active' : ''}`} onClick={() => setSubTab(id)} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Icon size={13} />
              {label}
            </button>
          ))}
        </div>
        <div style={{ fontSize: 11, color: 'var(--muted)' }}>
          Active Unit: <strong style={{ color: 'var(--text)' }}>{twin.farm_name}</strong> · Provenance: Simulated / Calibrated
        </div>
      </div>

      {subTab === 'yield' && <YieldOptPanel twin={twin} />}

      {subTab === 'forecast' && (
        <div className="grid-2x2" style={{ gridTemplateColumns: '1.35fr 1fr' }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0 }}>24-Hour Microclimate Projection ({twin.crop.toUpperCase()})</h2>
              <div style={{ display: 'flex', gap: 10, fontSize: 11, fontWeight: 600 }}>
                <span style={{ color: '#234B37' }}>— Temp (°C ± band)</span>
                <span style={{ color: '#2B6CB0' }}>-- RH (%)</span>
              </div>
            </div>
            <ForecastLineChart forecast={forecast} />
            <div style={{ fontSize: 11, color: 'var(--muted)' }}>
              {forecast?.model_name} · {forecast?.confidence_note}
            </div>
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h2 style={{ margin: 0 }}>Projected 3-Hour Windows</h2>
            <table>
              <thead>
                <tr><th>Time</th><th>Temp</th><th>RH</th><th>VPD</th><th>VWC</th></tr>
              </thead>
              <tbody>
                {(forecast?.points || []).slice(0, 7).map((p) => (
                  <tr key={p.hour_offset}>
                    <td><strong>{p.label}</strong></td>
                    <td>{p.temp_c}°C</td>
                    <td>{p.rh_pct}%</td>
                    <td>{p.vpd_kpa} kPa</td>
                    <td>{p.soil_vwc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'anomalies' && (
        <div className="grid-2x2" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0 }}>Telemetry Integrity &amp; Anomaly Detection</h2>
              <span className={`badge ${anomalies?.anomaly_count > 0 ? 'warn' : ''}`}>{anomalies?.status || 'CHECKING'}</span>
            </div>
            <div className="mini-stats">
              <div className="mini-stat">
                <div className="k">Data Quality</div>
                <div className="v" style={{ fontSize: 13 }}>{anomalies?.data_quality}</div>
              </div>
              <div className="mini-stat">
                <div className="k">Disconnected Sensors</div>
                <div className="v" style={{ color: anomalies?.disconnected_sensors > 0 ? 'var(--danger)' : 'var(--ok)' }}>
                  {anomalies?.disconnected_sensors ?? 0}
                </div>
              </div>
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)', background: 'var(--bg)', padding: '9px 11px', borderRadius: 7, border: '1px solid var(--border)' }}>
              <strong>Zero-Coercion Rule:</strong> Missing or disconnected sensor channels remain explicitly flagged as <code>UNAVAILABLE (null)</code> rather than substituted with <code>0</code>. Select <em>Disconnected Sensor Fault</em> in the top scenario menu and click <strong>Simulate</strong> to test fault detection.
            </div>
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h2 style={{ margin: 0 }}>Detected Sensor &amp; Drift Events</h2>
            {(anomalies?.anomalies || []).length === 0 ? (
              <div style={{ padding: 14, background: 'var(--brand-soft)', color: 'var(--ok)', borderRadius: 8, fontSize: 12.5, fontWeight: 600 }}>
                <Activity size={14} style={{ verticalAlign: -2, marginRight: 6 }} />
                All telemetry channels connected with normal diurnal gradients.
              </div>
            ) : (
              anomalies.anomalies.map((a, i) => (
                <div key={i} className={`alert-item ${a.severity === 'high' ? 'high' : ''}`} style={{ marginBottom: 0 }}>
                  <div><strong>{a.code}</strong> · {a.sensor}</div>
                  <div style={{ fontSize: 11, marginTop: 2 }}>Observed: <strong>{a.observed}</strong> (Expected: {a.expected})</div>
                  <div style={{ fontSize: 11, opacity: 0.9, marginTop: 2 }}>{a.explanation}</div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {subTab === 'assistant' && (
        <div className="grid-2x2" style={{ gridTemplateColumns: '1fr 1.2fr' }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
              <MessageSquare size={15} color="#234B37" />
              AI Agronomist Query (Grounded RAG)
            </h2>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && ask()}
                placeholder="Ask about crop performance, low moisture, spores, VPD, yield..."
                style={{ flex: 1 }}
              />
              <button className="btn-primary" onClick={() => ask()} disabled={asking} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Send size={12} />
                {asking ? 'Analyzing...' : 'Ask'}
              </button>
            </div>
            <div>
              <h3>Operational Question Templates</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {QUICK_PROMPTS.map((qp) => (
                  <button
                    key={qp}
                    type="button"
                    className="btn"
                    onClick={() => { setQuestion(qp); ask(qp); }}
                    style={{ textAlign: 'left', whiteSpace: 'normal', fontWeight: 500, fontSize: 12 }}
                  >
                    {qp}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0 }}>Evidence-Backed Agronomic Response</h2>
              <span className="badge sky">Structured Farm Data RAG</span>
            </div>
            {!ragRes ? (
              <div style={{ padding: 20, background: 'var(--bg)', borderRadius: 8, border: '1px solid var(--border)', fontSize: 12, color: 'var(--muted)' }}>
                Select a question or enter a query on the left to retrieve evidence from all 6 greenhouse &amp; open-field telemetry records, disease risk models, and yield predictions.
              </div>
            ) : (
              <>
                <div style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, padding: '10px 12px', fontSize: 12.5, lineHeight: 1.5, color: 'var(--text)' }}>
                  {ragRes.answer}
                </div>
                <div>
                  <h3>Supporting Evidence &amp; Provenance</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    {ragRes.evidence.map((ev, i) => (
                      <div key={i} style={{ fontSize: 11.5, padding: '6px 9px', background: 'var(--surface-alt)', borderRadius: 6, border: '1px solid var(--border)' }}>
                        <span className="badge muted" style={{ marginRight: 6 }}>{ev.source}</span>
                        {ev.detail}
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <h3>Recommended Next Actions (Human Approval Required)</h3>
                  {ragRes.recommended_actions.map((act, i) => (
                    <div key={i} className="alert-item info" style={{ marginBottom: 4 }}>{act}</div>
                  ))}
                  <div style={{ fontSize: 10.5, color: 'var(--muted)', marginTop: 4 }}>{ragRes.safety_notice}</div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
