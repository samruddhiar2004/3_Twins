"""Strict Pydantic v2 telemetry contracts for Tomato, Capsicum, and Gerbera across GH & OF."""
from __future__ import annotations

from datetime import date, datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator

CropType = Literal["tomato", "capsicum", "gerbera"]
SystemType = Literal["greenhouse", "open_field"]
MediaType = Literal["soil", "cocopeat"]


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class DailySummary(StrictModel):
    day: date
    tmin_c: float = Field(ge=-10, le=55)
    tmax_c: float = Field(ge=-10, le=65)
    coverage_pct: float = Field(ge=0, le=100)
    leaf_wet_hours: float | None = Field(None, ge=0, le=24)
    wet_mean_temp_c: float | None = Field(None, ge=-10, le=65)
    rh85_hours: float | None = Field(None, ge=0, le=24)
    botrytis_conducive_hours: float | None = Field(None, ge=0, le=24)
    late_blight_consecutive_hours: float | None = Field(None, ge=0, le=24)
    radiation_mj_m2: float | None = Field(None, ge=0, le=45)
    mean_day_vpd_kpa: float | None = Field(None, ge=0, le=8)
    dli_mol_m2: float | None = Field(None, ge=0, le=80)
    eto_mm: float | None = Field(None, ge=0, le=20)
    effective_rain_mm: float | None = Field(None, ge=0, le=300)

    @model_validator(mode="after")
    def validate_daily(self) -> "DailySummary":
        if self.tmin_c > self.tmax_c:
            raise ValueError("tmin_c exceeds tmax_c")
        if self.leaf_wet_hours == 0 and self.wet_mean_temp_c is not None:
            raise ValueError("wet_mean_temp_c provided with zero leaf_wet_hours")
        return self


class ScoutReport(StrictModel):
    observed_at: datetime
    plants: int = Field(ge=1, le=10000)
    thrips_per_flower: float | None = Field(None, ge=0)
    mites_per_leaf: float | None = Field(None, ge=0)
    whitefly_per_leaf: float | None = Field(None, ge=0)
    active_mines: int | None = Field(None, ge=0)
    aphid_colony_plants: int | None = Field(None, ge=0)
    fruit_borer_eggs: int | None = Field(None, ge=0)
    fruit_borer_larvae: int | None = Field(None, ge=0)
    fruits_examined: int | None = Field(None, ge=0)
    fruits_borer_damaged: int | None = Field(None, ge=0)
    symptomatic_plants: int | None = Field(None, ge=0)
    symptoms: list[str] = Field(default_factory=list, max_length=30)

    @model_validator(mode="after")
    def validate_scout(self) -> "ScoutReport":
        if self.observed_at.utcoffset() is None:
            raise ValueError("scout observed_at requires timezone")
        if self.aphid_colony_plants is not None and self.aphid_colony_plants > self.plants:
            raise ValueError("aphid_colony_plants exceeds sampled plants")
        if self.symptomatic_plants is not None and self.symptomatic_plants > self.plants:
            raise ValueError("symptomatic_plants exceeds sampled plants")
        if (
            self.fruits_borer_damaged is not None
            and self.fruits_examined is not None
            and self.fruits_borer_damaged > self.fruits_examined
        ):
            raise ValueError("fruits_borer_damaged exceeds fruits_examined")
        return self


class SporeCamObservation(StrictModel):
    camera_id: str = Field(pattern=r"^[A-Za-z0-9_-]{1,64}$")
    captured_at: datetime
    spore_count_m3: float = Field(ge=0, le=50000)
    dominant_spore_class: str = "none"
    foliar_lesion_pct: float = Field(0.0, ge=0, le=100)
    canopy_thermal_delta_c: float | None = Field(None, ge=-10, le=15)
    image_ref: str | None = None
    cv_confidence: float | None = Field(None, ge=0, le=1)

    @model_validator(mode="after")
    def validate_cam(self) -> "SporeCamObservation":
        if self.captured_at.utcoffset() is None:
            raise ValueError("spore_cam captured_at requires timezone")
        return self


class SpatialSensorPoint(StrictModel):
    node_id: str
    x_m: float = Field(ge=0, le=500)
    y_m: float = Field(ge=0, le=500)
    air_temp_c: float = Field(ge=-10, le=65)
    rh_pct: float = Field(ge=0, le=100)
    soil_vwc: float | None = Field(None, ge=0, le=0.9)
    root_ec_ds_m: float | None = Field(None, ge=0, le=30)
    par_umol_m2_s: float | None = Field(None, ge=0, le=2500)


class Telemetry(StrictModel):
    schema_version: Literal["2.0"] = "2.0"
    crop: CropType
    system: SystemType
    media: MediaType = "soil"
    event_id: str = Field(pattern=r"^[A-Za-z0-9_-]{1,96}$")
    device_id: str = Field(pattern=r"^[A-Za-z0-9_-]{1,96}$")
    field_id: str = Field(pattern=r"^[A-Za-z0-9_-]{1,96}$")
    timestamp: datetime

    # Core microclimate & soil/root zone
    air_temp_c: float = Field(ge=-10, le=65)
    rh_pct: float = Field(ge=0, le=100)
    par_umol_m2_s: float | None = Field(None, ge=0, le=2500)
    co2_ppm: float | None = Field(None, ge=250, le=3000)
    solar_radiation_w_m2: float | None = Field(None, ge=0, le=1400)
    wind_speed_m_s: float | None = Field(None, ge=0, le=50)
    rain_mm_hr: float | None = Field(None, ge=0, le=200)

    soil_vwc_15: float | None = Field(None, ge=0, le=0.9)
    soil_vwc_30: float | None = Field(None, ge=0, le=0.9)
    soil_temp_c: float | None = Field(None, ge=-5, le=55)
    root_ec_ds_m: float | None = Field(None, ge=0, le=30)
    root_ph: float | None = Field(None, ge=0, le=14)
    feed_ec_ds_m: float | None = Field(None, ge=0, le=30)
    feed_ph: float | None = Field(None, ge=0, le=14)
    drain_fraction: float | None = Field(None, ge=0, le=1)
    leaf_temp_c: float | None = Field(None, ge=-10, le=75)
    leaf_wet: bool | None = None
    crown_wet: bool | None = None

    # Crop biometrics & harvest (crop-agnostic + gerbera flower metrics)
    observed_stage: str | None = None
    canopy_height_cm: float | None = Field(None, ge=0, le=350)
    fruit_load_per_plant: float | None = Field(None, ge=0, le=500)
    leaves_per_plant: int | None = Field(None, ge=0, le=250)
    buds_per_plant: int | None = Field(None, ge=0, le=120)
    open_flowers_per_plant: int | None = Field(None, ge=0, le=120)
    stem_length_cm: float | None = Field(None, ge=0, le=150)
    flower_diameter_cm: float | None = Field(None, ge=0, le=40)
    harvest_total: float | None = Field(None, ge=0)
    harvest_marketable: float | None = Field(None, ge=0)
    irrigation_l_since_last_event: float | None = Field(None, ge=0)

    daily: DailySummary | None = None
    scouting: ScoutReport | None = None
    spore_cam: SporeCamObservation | None = None
    spatial_nodes: list[SpatialSensorPoint] = Field(default_factory=list, max_length=64)

    @model_validator(mode="after")
    def validate_telemetry(self) -> "Telemetry":
        if self.timestamp.utcoffset() is None:
            raise ValueError("timestamp requires timezone")
        if self.media == "cocopeat" and self.system != "greenhouse":
            raise ValueError("cocopeat substrate is only supported in greenhouse mode")
        if self.scouting and self.scouting.observed_at > self.timestamp:
            raise ValueError("future scouting timestamp")
        if self.spore_cam and self.spore_cam.captured_at > self.timestamp:
            raise ValueError("future spore_cam timestamp")
        if self.harvest_marketable is not None and (
            self.harvest_total is None or self.harvest_marketable > self.harvest_total
        ):
            raise ValueError("invalid harvest_marketable denominator")
        return self
