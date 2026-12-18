from datetime import date, datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator
class Strict(BaseModel):
    model_config=ConfigDict(extra='forbid',allow_inf_nan=False)
class Daily(Strict):
    day: date
    tmin_c: float=Field(ge=-10,le=55)
    tmax_c: float=Field(ge=-10,le=65)
    coverage_pct: float=Field(ge=0,le=100)
    leaf_wet_hours: float|None=Field(None,ge=0,le=24)
    wet_mean_temp_c: float|None=Field(None,ge=-10,le=65)
    rh85_hours: float|None=Field(None,ge=0,le=24)
    botrytis_conducive_hours: float|None=Field(None,ge=0,le=24)
    radiation_mj_m2: float|None=Field(None,ge=0,le=45)
    mean_day_vpd_kpa: float|None=Field(None,ge=0,le=8)
    dli_mol_m2: float|None=Field(None,ge=0,le=80)
    @model_validator(mode='after')
    def check(self):
        if self.tmin_c>self.tmax_c: raise ValueError('Tmin exceeds Tmax')
        if self.leaf_wet_hours==0 and self.wet_mean_temp_c is not None: raise ValueError('wet temperature without wet hours')
        return self
class Scout(Strict):
    observed_at: datetime
    plants: int=Field(ge=1,le=10000)
    thrips_per_flower: float|None=Field(None,ge=0)
    mites_per_leaf: float|None=Field(None,ge=0)
    whitefly_per_leaf: float|None=Field(None,ge=0)
    active_mines: int|None=Field(None,ge=0)
    aphid_colony_plants: int|None=Field(None,ge=0)
    symptomatic_plants: int|None=Field(None,ge=0)
    symptoms: list[Literal['crown_rot','root_rot','wilt','grey_mould','powdery_mildew','leaf_spot','bud_rot','virus_suspected','root_gall','stem_bend','flower_deformity','chlorosis','bushiness']]=Field(default_factory=list,max_length=30)
    @model_validator(mode='after')
    def check(self):
        if self.observed_at.utcoffset() is None: raise ValueError('scout timezone required')
        if any(v is not None and v>self.plants for v in [self.aphid_colony_plants,self.symptomatic_plants]): raise ValueError('invalid plant denominator')
        return self
class Telemetry(Strict):
    schema_version: Literal['1.0']='1.0'
    crop: Literal['gerbera']
    system: Literal['greenhouse']
    event_id: str=Field(pattern=r'^[A-Za-z0-9_-]{1,96}$')
    device_id: str=Field(pattern=r'^[A-Za-z0-9_-]{1,96}$')
    field_id: str=Field(pattern=r'^[A-Za-z0-9_-]{1,96}$')
    timestamp: datetime
    air_temp_c: float=Field(ge=-10,le=65)
    rh_pct: float=Field(ge=0,le=100)
    soil_vwc_15: float|None=Field(None,ge=0,le=.8)
    soil_vwc_30: float|None=Field(None,ge=0,le=.8)
    root_ec_ds_m: float|None=Field(None,ge=0,le=30)
    root_temp_c: float|None=Field(None,ge=0,le=50)
    root_ph: float|None=Field(None,ge=0,le=14)
    feed_ec_ds_m: float|None=Field(None,ge=0,le=30)
    leaf_temp_c: float|None=Field(None,ge=-10,le=75)
    leaf_wet: bool|None=None
    crown_wet: bool|None=None
    observed_stage: Literal['establishment','rosette','bud_development','first_harvest','continuous_harvest','renewal']|None=None
    leaves_per_plant: int|None=Field(None,ge=0,le=200)
    buds_per_plant: int|None=Field(None,ge=0,le=100)
    open_flowers_per_plant: int|None=Field(None,ge=0,le=100)
    canopy_height_cm: float|None=Field(None,ge=0,le=150)
    stem_length_cm: float|None=Field(None,ge=0,le=150)
    flower_diameter_cm: float|None=Field(None,ge=0,le=40)
    harvest_total: int|None=Field(None,ge=0)
    harvest_marketable: int|None=Field(None,ge=0)
    irrigation_l_since_last_event: float|None=Field(None,ge=0)
    daily: Daily|None=None
    scouting: Scout|None=None
    @model_validator(mode='after')
    def check(self):
        if self.timestamp.utcoffset() is None: raise ValueError('timestamp requires timezone')
        if self.scouting and self.scouting.observed_at>self.timestamp: raise ValueError('future scout')
        if self.harvest_marketable is not None and (self.harvest_total is None or self.harvest_marketable>self.harvest_total): raise ValueError('invalid harvest denominator')
        return self
