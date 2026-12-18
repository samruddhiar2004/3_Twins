const BASE = '';

async function req(url, options = {}) {
  const res = await fetch(BASE + url, options);
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`${res.status}: ${txt}`);
  }
  return res.json();
}

export const api = {
  health: () => req('/api/v1/health'),
  catalog: () => req('/api/v1/catalog'),
  fields: () => req('/api/v1/fields'),
  twin: (fieldId) => req(`/api/v1/twins/${encodeURIComponent(fieldId)}`),
  unified: (system) => req(`/api/v1/unified/${encodeURIComponent(system)}`),
  heatmaps: (fieldId) => req(`/api/v1/gis/heatmaps/${encodeURIComponent(fieldId)}`),
  stepSim: (field_id, scenario, hour_override = null) =>
    req('/api/v1/simulator/step', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ field_id, scenario, hour_override }),
    }),
  seedAll: (scenario = 'normal') =>
    req(`/api/v1/simulator/seed-all?scenario=${encodeURIComponent(scenario)}`, { method: 'POST' }),
  soilFeasibility: (payload) =>
    req('/api/v1/analytics/soil-feasibility', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  compareSystems: (payload) =>
    req('/api/v1/analytics/compare-systems', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  solveFertigation: (payload) =>
    req('/api/v1/fertigation/solve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  predictYield: (payload) =>
    req('/api/v1/yield/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  optimizeYield: (payload) =>
    req('/api/v1/yield/optimize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  analyzeSporeSample: (fieldId, scenario) =>
    req(`/api/v1/spore-cam/sample/${encodeURIComponent(fieldId)}?scenario=${encodeURIComponent(scenario)}&analyze=true`),
  uploadDiseaseImage: async (file, meta) => {
    const fd = new FormData();
    fd.append('file', file);
    Object.entries(meta).forEach(([k, v]) => fd.append(k, String(v)));
    return req('/api/v1/disease/analyze-image', { method: 'POST', body: fd });
  },
  approveAdvisory: (payload) =>
    req('/api/v1/approvals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  listApprovals: (fieldId) => req(`/api/v1/approvals/${encodeURIComponent(fieldId)}`),
  overview: () => req('/api/v1/overview'),
  forecast: (fieldId, horizon = 24) => req(`/api/v1/analytics/forecast/${encodeURIComponent(fieldId)}?horizon_hours=${horizon}`),
  anomalies: (fieldId) => req(`/api/v1/analytics/anomalies/${encodeURIComponent(fieldId)}`),
  pathogens: () => req('/api/v1/spore-cam/pathogens'),
  microscope: (fieldId, scenario = 'normal') =>
    req(`/api/v1/spore-cam/microscope/${encodeURIComponent(fieldId)}?scenario=${encodeURIComponent(scenario)}`),
  askAssistant: (question, field_id) =>
    req('/api/v1/assistant/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, field_id }),
    }),
};
