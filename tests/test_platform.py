"""End-to-end verification tests for Multi-Crop Agricultural Digital Twin."""
from __future__ import annotations

import os
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

from app.agronomy_analytics import analyze_soil_and_environment, compare_greenhouse_vs_open_field
from app.disease_engine import analyze_crop_image
from app.fertigation import solve_fertigation_plan
from app.gis_heatmap import build_field_heatmaps, export_google_earth_kml
from app.main import app
from app.yield_model import optimize_production_conditions, predict_yield
from simulator.engine import generate_spore_cam_image, generate_telemetry_packet


class TestMultiCropPlatform(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls._tmp = tempfile.TemporaryDirectory()
        os.environ["SQLITE_PATH"] = str(Path(cls._tmp.name) / "test_twin.sqlite")
        cls.client = TestClient(app)

    @classmethod
    def tearDownClass(cls) -> None:
        cls._tmp.cleanup()

    def test_all_six_crop_environment_simulations(self) -> None:
        res = self.client.post("/api/v1/simulator/seed-all?scenario=normal")
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["seeded"], 6)
        fields = self.client.get("/api/v1/fields").json()
        self.assertEqual(len(fields), 6)
        for f in fields:
            twin = self.client.get(f"/api/v1/twins/{f['field_id']}").json()
            self.assertEqual(twin["crop"], f["crop"])
            self.assertEqual(twin["system"], f["system"])
            self.assertIn("yield_forecast", twin)
            self.assertIn("fertigation_plan", twin)
            self.assertEqual(len(twin["hardware_devices"]), 5)

        for sys_mode in ("greenhouse", "open_field"):
            u = self.client.get(f"/api/v1/unified/{sys_mode}")
            self.assertEqual(u.status_code, 200)
            crops = u.json()["crops"]
            self.assertEqual(set(crops.keys()), {"tomato", "capsicum", "gerbera"})

    def test_gerbera_metrics_and_botrytis_spore_alert(self) -> None:
        pkt = generate_telemetry_packet("ger-gh-01", scenario="spore_outbreak")
        r = self.client.post("/api/v1/telemetry", json=pkt.model_dump(mode="json"))
        self.assertEqual(r.status_code, 200)
        twin = self.client.get("/api/v1/twins/ger-gh-01").json()
        codes = {a["code"] for a in twin["alerts"]}
        self.assertIn("SPORE_CAM_SPIKE", codes)
        self.assertIn("CROWN_WET", codes)
        self.assertEqual(twin["yield_forecast"]["prediction"]["unit"], "stems/m2/year")

    def test_soil_suitability_and_gh_vs_of_comparison(self) -> None:
        s_ger_black = analyze_soil_and_environment("gerbera", "open_field", "black_cotton_vertisol", 26.0, 16.0, 72.0)
        s_ger_red = analyze_soil_and_environment("gerbera", "greenhouse", "red_sandy_loam", 23.5, 14.0, 72.0)
        self.assertGreater(s_ger_red["overall_feasibility_score"], s_ger_black["overall_feasibility_score"])
        comp = compare_greenhouse_vs_open_field("capsicum", "red_sandy_loam", 25.0, 18.0, 70.0)
        self.assertGreater(comp["productivity_ratio_gh_vs_of"], 1.5)

    def test_fertigation_ab_tank_solver(self) -> None:
        for crop, system, dat in [("tomato", "greenhouse", 55), ("capsicum", "open_field", 45), ("gerbera", "greenhouse", 40)]:
            plan = solve_fertigation_plan(crop, system, dat, area_m2=1000.0)
            self.assertTrue(len(plan["tank_a"]) > 0 or len(plan["tank_b"]) > 0)
            self.assertTrue(plan["approval_required"])

    def test_yield_prediction_and_optimization(self) -> None:
        subopt = {
            "mean_day_temp_c": 33.0,
            "mean_vpd_kpa": 1.85,
            "dli_mol_m2": 13.0,
            "co2_ppm": 410.0,
            "soil_ph": 7.4,
            "root_ec_ds_m": 2.9,
            "water_stress_ks": 0.72,
            "npk_adequacy_ratio": 0.78,
            "disease_pressure_idx": 0.22,
        }
        pred = predict_yield("tomato", "greenhouse", **subopt)
        self.assertIsNotNone(pred["yield_equation"])
        opt = optimize_production_conditions("tomato", "greenhouse", subopt)
        self.assertGreater(opt["optimized_yield"], opt["current_yield"])

    def test_spore_cam_cv_and_gis_kml(self) -> None:
        img = generate_spore_cam_image("monsoon_blight", "tomato")
        cv = analyze_crop_image(img, crop="tomato", system="greenhouse", air_temp_c=21.0, rh_pct=92.0, leaf_wet_hours=11.0, spore_count_m3=700.0)
        self.assertGreater(cv["severity_pct"], 2.0)
        self.assertIn("overlay_png_base64", cv)

        hm = build_field_heatmaps("tom-of-01")
        self.assertEqual(len(hm["layers"]["temperature_c"]), 12)
        kml = export_google_earth_kml("tom-of-01")
        self.assertIn("<kml", kml)

    def test_overview_forecast_anomalies_microscope_and_rag(self) -> None:
        ov = self.client.get("/api/v1/overview")
        self.assertEqual(ov.status_code, 200)
        self.assertEqual(ov.json()["total_zones_and_plots"], 6)

        fc = self.client.get("/api/v1/analytics/forecast/tom-gh-01?horizon_hours=24")
        self.assertEqual(fc.status_code, 200)
        self.assertGreaterEqual(len(fc.json()["points"]), 7)

        # Verify disconnected sensor is flagged as UNAVAILABLE, never coerced to 0
        pkt_fault = generate_telemetry_packet("cap-of-01", scenario="sensor_fault")
        self.assertIsNone(pkt_fault.soil_vwc_15)
        r = self.client.post("/api/v1/telemetry", json=pkt_fault.model_dump(mode="json"))
        self.assertEqual(r.status_code, 200)
        anom = self.client.get("/api/v1/analytics/anomalies/cap-of-01").json()
        self.assertGreaterEqual(anom["disconnected_sensors"], 2)

        mic = self.client.get("/api/v1/spore-cam/microscope/ger-gh-01?scenario=spore_outbreak").json()
        self.assertIn("slide_png_base64", mic)
        self.assertEqual(mic["candidate_category"], "botrytis_cinerea")

        rag = self.client.post("/api/v1/assistant/ask", json={"question": "Compare greenhouse and open-field crop performance.", "field_id": "tom-gh-01"})
        self.assertEqual(rag.status_code, 200)
        self.assertGreater(len(rag.json()["evidence"]), 0)


if __name__ == "__main__":
    unittest.main()
