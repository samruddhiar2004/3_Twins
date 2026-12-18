import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Download, Layers, MapPin } from 'lucide-react';

const LAYER_LABELS = {
  temperature_c: 'Temperature (°C)',
  humidity_pct: 'Humidity (%)',
  soil_vwc: 'Soil Moisture VWC (m³/m³)',
  nutrient_ec_ds_m: 'Nutrient EC (dS/m)',
  crop_stress: 'Crop Stress Index (0-1)',
  disease_risk: 'Disease Risk (0-1)',
  yield_suitability_pct: 'Yield Suitability (%)',
  ndvi: 'NDVI Proxy (-1 to 1)',
  ndmi: 'NDMI Moisture Index',
  ndre: 'NDRE Red-Edge Index',
};

function heatRgb(norm) {
  const c = Math.max(0, Math.min(1, norm));
  if (c < 0.5) {
    const k = c * 2;
    return `rgb(${Math.round(30 + k * 215)}, ${Math.round(140 + k * 80)}, ${Math.round(220 - k * 150)})`;
  }
  const k = (c - 0.5) * 2;
  return `rgb(${Math.round(245)}, ${Math.round(220 - k * 180)}, ${Math.round(70 - k * 50)})`;
}

export default function GisHeatmapPanel({ twin, heatmaps, activeLayer, setActiveLayer }) {
  const mapEl = useRef(null);
  const mapRef = useRef(null);
  const [hoveredCell, setHoveredCell] = useState(null);

  useEffect(() => {
    if (!mapEl.current || !heatmaps) return;
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const { lat, lon } = heatmaps.center;
    const map = L.map(mapEl.current, { center: [lat, lon], zoom: 18 });
    mapRef.current = map;

    const satellite = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      { attribution: 'Esri World Imagery / Satellite', maxZoom: 20 }
    );
    const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: 'OpenStreetMap',
      maxZoom: 19,
    });
    satellite.addTo(map);
    L.control.layers({ 'Satellite (Google Earth style)': satellite, 'Street Map': osm }).addTo(map);

    const poly = L.polygon(heatmaps.polygon, {
      color: '#22c55e',
      weight: 2.5,
      fillColor: '#22c55e',
      fillOpacity: 0.16,
    }).addTo(map);
    poly.bindPopup(`<b>${twin.farm_name}</b><br/>Crop: ${twin.crop} (${twin.system})<br/>Area: ${twin.farm.area_m2} m²`);

    L.circleMarker([lat, lon], { radius: 7, color: '#38bdf8', fillColor: '#38bdf8', fillOpacity: 0.9 })
      .addTo(map)
      .bindPopup(`Spore Cam & IoT Gateway<br/>Temp: ${twin.air_temp_c}°C | VPD: ${twin.vpd_kpa} kPa`);

    map.fitBounds(poly.getBounds().pad(0.45), { maxZoom: 17 });

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [heatmaps, twin?.field_id]);

  if (!heatmaps) return null;
  const grid = heatmaps.layers[activeLayer] || [];
  const flat = grid.flat();
  const minV = flat.length ? Math.min(...flat) : 0;
  const maxV = flat.length ? Math.max(...flat) : 1;

  return (
    <div className="grid-2x2" style={{ gridTemplateColumns: '1fr 1fr' }}>
      {/* LEFT: Live Satellite Imagery & KML Export */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
            <MapPin size={16} color="#16a34a" />
            Satellite Geo-Twin &amp; Google Earth
          </h2>
          <a
            href={`/api/v1/gis/kml/${encodeURIComponent(heatmaps.field_id)}`}
            download={`${heatmaps.field_id}.kml`}
            style={{ background: '#16a34a', color: '#fff', padding: '5px 11px', borderRadius: 8, textDecoration: 'none', fontSize: 11.5, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 5 }}
          >
            <Download size={12} />
            Google Earth (.KML)
          </a>
        </div>
        <div ref={mapEl} style={{ flex: 1, minHeight: 330, borderRadius: 12, border: '1px solid #cbd5e1', overflow: 'hidden' }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: '#475569' }}>
          <span>{heatmaps.center.lat.toFixed(4)}°N, {heatmaps.center.lon.toFixed(4)}°E ({heatmaps.location_name})</span>
          <strong>{heatmaps.dimensions_m.width}m × {heatmaps.dimensions_m.height}m</strong>
        </div>
      </div>

      {/* RIGHT: Interactive Spatial Heatmap + Visual Node Spark Cards */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Layers size={16} color="#0284c7" />
            Spatial Heatmap ({heatmaps.grid_shape.rows}×{heatmaps.grid_shape.cols})
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {hoveredCell && (
              <span className="badge sky">Cell ({hoveredCell.r},{hoveredCell.c}): {hoveredCell.val}</span>
            )}
            <select value={activeLayer} onChange={(e) => setActiveLayer(e.target.value)}>
              {Object.entries(LAYER_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>{lbl}</option>
              ))}
            </select>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${heatmaps.grid_shape.cols}, 1fr)`,
            gap: 2,
            background: '#f8fafc',
            padding: 8,
            borderRadius: 10,
            border: '1px solid #e5e7eb',
          }}
        >
          {grid.map((row, r) =>
            row.map((val, c) => {
              const norm = maxV > minV ? (val - minV) / (maxV - minV) : 0.5;
              return (
                <div
                  key={`${r}-${c}`}
                  onMouseEnter={() => setHoveredCell({ r, c, val })}
                  style={{ height: 21, background: heatRgb(norm), borderRadius: 2, cursor: 'crosshair', transition: 'transform 0.1s' }}
                />
              );
            })
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: '#475569' }}>
          <strong>{minV}</strong>
          <div style={{ flex: 1, height: 8, borderRadius: 99, background: 'linear-gradient(90deg, rgb(30,140,220), rgb(245,220,70), rgb(245,40,20))' }} />
          <strong>{maxV}</strong>
        </div>

        <h3 style={{ margin: '2px 0 0 0' }}>Sensor Grid Nodes (Visual Micro-Meters)</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: 7, marginTop: 'auto' }}>
          {heatmaps.sensor_nodes.map((n) => (
            <div key={n.node_id} style={{ background: '#f8fafc', border: '1px solid #e5e7eb', borderRadius: 10, padding: '7px 9px', fontSize: 11 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <strong style={{ color: '#0f172a' }}>{n.node_id}</strong>
                <span style={{ color: '#64748b' }}>({n.x_m}m, {n.y_m}m)</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
                <div>
                  <span style={{ color: '#64748b' }}>T:</span> <strong>{n.air_temp_c}°C</strong>
                  <div className="bar-meter" style={{ height: 4 }}><div style={{ width: `${Math.min(100, n.air_temp_c * 2.5)}%`, background: '#f59e0b' }} /></div>
                </div>
                <div>
                  <span style={{ color: '#64748b' }}>VWC:</span> <strong>{n.soil_vwc}</strong>
                  <div className="bar-meter" style={{ height: 4 }}><div style={{ width: `${Math.min(100, n.soil_vwc * 240)}%`, background: '#0284c7' }} /></div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
