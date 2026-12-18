from datetime import date, datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator

class Strict(BaseModel):
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False)
class Daily(Strict):
    day: date
    tmin_c: float = Field(ge=-10,le=55)
    tmax_c: float = Field(ge=-10,le=65)
    coverage_pct: float = Field(ge=0,le=100)
    eto_mm: float|None = Field(None,ge=0,le=25)
    effective_rain_mm: float|None = Field(None,ge=0,le=300)
    leaf_wet_hours: float|None = Field(None,ge=0,le=24)
    wet_mean_temp_c: float|None = Field(None,ge=0,le=60)
    late_blight_consecutive_hours: float|None = Field(None,ge=0,le=24)
    rh85_hours: float|None = Field(None,ge=0,le=24)
    radiation_mj_m2: float|None = Field(None,ge=0,le=45)
    mean_day_vpd_kpa: float|None = Field(None,ge=0,le=8)
    @model_validator(mode='after')
    def check(self):
        if self.tmin_c>self.tmax_c: raise ValueError('Tmin exceeds Tmax')
        return self
class Scout(Strict):
    observed_at: datetime
    plants: int = Field(ge=1,le=10000)
    fruit_borer_eggs: int|None = Field(None,ge=0)
    fruit_borer_larvae: int|None = Field(None,ge=0)
    fruits_examined: int|None = Field(None,ge=1)
    fruits_borer_damaged: int|None = Field(None,ge=0)
    active_tuta_mines: int|None = Field(None,ge=0)
    whitefly_per_leaf: float|None = Field(None,ge=0)
    thrips_per_flower: float|None = Field(None,ge=0)
    mites_per_leaflet: float|None = Field(None,ge=0)
    symptoms: list[Literal['damping_off','early_blight','late_blight','leaf_curl','wilt','powdery_mildew','leaf_mould','grey_mould','septoria','bacterial_spot','fruit_rot','mosaic','root_gall','blossom_end_rot','cracking','sunscald']] = Field(default_factory=list,max_length=30)
    @model_validator(mode='after')
    def check(self):
        if self.observed_at.utcoffset() is None: raise ValueError('scout time requires timezone')
        if self.fruits_borer_damaged is not None and (self.fruits_examined is None or self.fruits_borer_damaged>self.fruits_examined): raise ValueError('invalid fruit denominator')
        return self
class Telemetry(Strict):
    schema_version: Literal['1.0']='1.0'
    event_id: str = Field(pattern=r'^[A-Za-z0-9_-]{1,96}$')
    device_id: str = Field(pattern=r'^[A-Za-z0-9_-]{1,96}$')
    field_id: str = Field(pattern=r'^[A-Za-z0-9_-]{1,96}$')
    system: Literal['open_field','greenhouse']
    timestamp: datetime
    air_temp_c: float = Field(ge=-10,le=65)
    rh_pct: float = Field(ge=0,le=100)
    soil_vwc_15: float|None = Field(None,ge=0,le=0.8)
    soil_vwc_30: float|None = Field(None,ge=0,le=0.8)
    root_ec_ds_m: float|None = Field(None,ge=0,le=30)
    leaf_temp_c: float|None = Field(None,ge=-10,le=75)
    leaf_wet: bool|None = None
    observed_stage: Literal['establishment','vegetative','flowering','fruit_set','fruit_enlargement','harvest']|None = None
    fruit_load_per_plant: float|None = Field(None,ge=0,le=1000)
    canopy_height_cm: float|None = Field(None,ge=0,le=1200)
    daily: Daily|None = None
    scouting: Scout|None = None
    @model_validator(mode='after')
    def check(self):
        if self.timestamp.utcoffset() is None: raise ValueError('timestamp requires timezone')
        if self.scouting and self.scouting.observed_at>self.timestamp: raise ValueError('future scout')
        return self
