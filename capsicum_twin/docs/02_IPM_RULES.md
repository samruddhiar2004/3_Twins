# Capsicum IPM / scouting protocol
Based on NIPHM AESA chillies/capsicum package and local expert review. All numerical weather gates in code are heuristic scouting prompts, not validated disease forecasts. No automatic pesticide selection, dose, or spray commands. ETL values must be locally approved by crop protection specialist with unit, sampling plan, cultivar, stage, natural enemy ratio and source. Where no validated ETL exists, use AESA and expert decision; do not invent it. Any suspected virus requires confirmation and isolation protocol. Check current CIB&RC registration, label, PHI, REI, MRL (destination market), resistance groups and biological compatibility before treatment.

|Threat|Priority stages|Weather / risk covariates|Scouting and management response|
|---|---|---|---|
|Thrips|nursery to fruit set|warm dry conditions, flowers, incoming seedlings|Tap flowers; insects/flower or trap/day separately; inspect silvering; screens, hygiene, biocontrol expert|
|Broad mite / spider mite|vegetative to harvest|warm dry canopy, dust, cultivar|Inspect undersides/young tips with lens; count per leaf, distinguish species and predatory mites|
|Whitefly|all|warm conditions, weeds and vector migration|Count adults/leaf and nymphs/leaf separately; yellow traps, screens, weed hygiene; assess virus symptoms|
|Aphids|all|young growth, vector pressure|Count per terminal, note natural enemies; inspect colonies and virus symptoms|
|Fruit borer|fruit set to harvest|host pressure, phenology, local trap trends|Inspect holes and frass; count damaged fruit proportion and larvae; remove damaged fruits, expert IPM|
|Damping-off|nursery/establishment|saturated media, poor hygiene|Inspect seedlings and roots; sanitation, clean media, drainage|
|Phytophthora blight/root rot|all|waterlogging, warm wet conditions, contaminated water|Check crown/root lesions, isolate affected zone; drainage and diagnostic sampling|
|Bacterial wilt|all|warm wet soil, infected transplants|Inspect wilt and vascular symptoms; confirm laboratory diagnosis, hygiene and rotation|
|Anthracnose/fruit rot|fruiting/harvest|rain splash, wetness, humidity|Inspect sunken lesions; sanitation and minimise wetness; diagnose species|
|Powdery mildew|vegetative onwards|canopy microclimate; can occur without free water|Inspect lower leaf surfaces, chlorosis; ventilation and confirmation; do not use wetness-only rule|
|Botrytis|GH flowering/harvest|condensation, high RH and wounds|Inspect flowers, wounds and fruit; remove debris and ventilate|
|Leaf curl / mosaic / TSWV|all|vector pressure, infected transplants|Confirm pathogen; isolate under approved protocol; do not treat weather as diagnosis|
|Blossom-end rot|fruit growth|irregular water, salinity, impaired Ca transport|Noninfectious disorder; review root function, irrigation and tissue analysis|
|Sunscald / cracking|fruiting|high radiation, canopy exposure, fluctuations|Inspect exposed fruit; improve canopy/shade and water consistency|

Scouting: fixed georeferenced zones, edge and interior samples, repeat same protocol weekly (more frequent on outbreak); record denominator, timestamp, symptoms, count, photos, assessor and diagnostic confidence. Compare equivalent units only. Store actual observations independently of model alerts. In code, weather heuristic is a generic wet-canopy prompt (T18–30, RH≥85%, wetness≥6h) and mite/thrips prompt (T≥28, RH≤60%); both are provisional and not species models. Threshold exceedance requires supplied approved ETL, and caller must ensure matching units; add typed validation and approval registry before production.
