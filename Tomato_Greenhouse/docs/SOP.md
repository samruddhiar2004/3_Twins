# TOM-GH-01 | Greenhouse tomato SOP
**Scope:** Indian soil-based naturally ventilated polyhouse; short-cycle reference 138 DAT. Extended indeterminate, hydroponic and cocopeat systems require separately approved recipes and water model.

## Production setup and varieties
Select indeterminate round, cluster, cherry or beefsteak types for protected markets; grafted resistant rootstock for wilt/nematode pressure. Verify commercial hybrid's declared resistance (ToLCV/TYLCV, ToMV, Fusarium races, Verticillium and root-knot where available), fruit class and heat tolerance. Avoid assuming immunity. In western Maharashtra prioritise post-monsoon/winter cycles; hot summer requires ventilation, shading and water-quality safeguards. Plan 20,000–28,000 plants/ha; raised beds, drip, vertical strings and insect-proof entry. Prune side shoots weekly, manage leaf removal and pollination during favourable climate; concurrent trusses require observed stage and fruit load. Internal temperature/RH/radiation/leaf-wetness sensors at canopy height, not outside AWS. Keep EC measurement method documented; shade/ventilate according to structure. Irrigation use calibrated internal radiation/VPD regression or measured water balance; no outdoor ET0×Kc. Config greenhouse water model intentionally disabled; approved coefficients and bounds required. Manual planning ranges 0.2–0.5 L/plant/day establishment, 0.5–1.2 vegetative, 1–1.8 flowering, 1.5–2.5 fruit set, 2–4 peak harvest, variable by crop/structure, not prescriptions.

## Weekly NPK reference
300:150:150 kg/ha across 138 DAT. Rawat et al. (2023), two-year naturally ventilated polyhouse experiment at Pantnagar, DOI https://doi.org/10.3390/agronomy13030665. Stage budgets 15–45 DAT 45:15:15; 47–76 120:60:60; 77–107 90:60:60; 108–138 45:15:15. Original abstract skips DAT 46; preserved as no scheduled allocation (not a starvation recommendation). Starter nutrition before 15 DAT and after 138 DAT is outside study budget and must be separately established. No unconditional schedule for long-cycle greenhouse. Weekly values computed by overlap of calendar days and stage allocations, not original weekly trial treatments.

| Week | DAT | N kg/ha | P2O5 kg/ha | K2O kg/ha |
|---|---|---:|---:|---:|
| Basal | 0 | 0.00 | 0.00 | 0.00 |
| 1 | 1–7 | 0.00 | 0.00 | 0.00 |
| 2 | 8–14 | 0.00 | 0.00 | 0.00 |
| 3 | 15–21 | 10.16 | 3.39 | 3.39 |
| 4 | 22–28 | 10.16 | 3.39 | 3.39 |
| 5 | 29–35 | 10.16 | 3.39 | 3.39 |
| 6 | 36–42 | 10.16 | 3.39 | 3.39 |
| 7 | 43–49 | 16.35 | 7.45 | 7.45 |
| 8 | 50–56 | 28.00 | 14.00 | 14.00 |
| 9 | 57–63 | 28.00 | 14.00 | 14.00 |
| 10 | 64–70 | 28.00 | 14.00 | 14.00 |
| 11 | 71–77 | 26.90 | 13.94 | 13.94 |
| 12 | 78–84 | 20.32 | 13.55 | 13.55 |
| 13 | 85–91 | 20.32 | 13.55 | 13.55 |
| 14 | 92–98 | 20.32 | 13.55 | 13.55 |
| 15 | 99–105 | 20.32 | 13.55 | 13.55 |
| 16 | 106–112 | 13.06 | 6.29 | 6.29 |
| 17 | 113–119 | 10.16 | 3.39 | 3.39 |
| 18 | 120–126 | 10.16 | 3.39 | 3.39 |
| 19 | 127–133 | 10.16 | 3.39 | 3.39 |
| 20 | 134–138 | 7.26 | 2.42 | 2.42 |
| Total | | 300 | 150 | 150 |

See config/weekly_nutrients.csv for kg/acre and higher precision.

## Daily / weekly operating procedure
- Preplant: verify clean certified seedlings, 4–5 true leaves, field history, lab soil pH/EC/OC/N/P/K/Ca/Mg/S and water pH/EC/alkalinity/Na/Cl/SAR; evaluate nematodes and bacterial wilt; verify drip distribution and calibrated sensors. Soil pH around 6.0–7.0 is a planning target, not a soil amendment prescription. Test FYM and credit nutrient input; avoid fresh manure. Record cultivar resistance from supplier and transplant date. Nursery: 25–35 days indicative, sterile medium, insect exclusion, hardening, discard infected plants.
- Daily: inspect crop, root-zone water, emitter discharge, EC trend, temperature, humidity, VPD and disease conditions; check telemetry coverage and freshness. Read dashboard at start of day; weather alerts request inspection, not spraying. Record actual irrigation, fertilizer, pest counts and harvest independently of the reference model.
- Weekly: fixed tagged plants and random transects (minimum 15 plants/stratum; 20 fruits for preliminary fruit damage estimate); inspect upper/middle/lower leaves, flowers, fruit and roots as needed. Record counts, denominators, natural enemies, trap count per interval, symptoms, severity and photos. Increase scouting to daily during outbreak; validate diagnosis with agronomist/lab. Reconcile remaining nutrient budget with actual applications, fruit load and tissue/soil test. Record marketable and rejected yield.
- Fertigation: reference values are kg nutrient/ha, N:P2O5:K2O. Multiply by area in ha (1 acre = 0.404686 ha). Convert nutrient targets to product mass based on verified fertilizer grade, soil/water credits and multiple nutrient contributions. For example 12:61:0 MAP contains 0.12 kg N and 0.61 kg P2O5 per kg; 13:0:45 KNO3 contains 0.13 kg N and 0.45 kg K2O per kg; 46% urea N, 0:0:50 SOP K2O. Solve nonnegative mass balance including Ca/Mg and sulfate. Separate concentrated calcium nitrate from phosphates/sulfates in A/B tanks; check water compatibility, prewet, inject and flush. Never assume nutrient budget equals chemical product weight. Micronutrients and Ca/Mg based on lab analysis, not blanket doses. Stabilise water and EC to reduce blossom-end rot.

## Phenology and climate
DAT = local calendar date − transplant date (day 0). First reference fertigation week begins at DAT 1. Daily GDD = max(0,(Tmax+Tmin)/2 − 10°C), preliminary baseline; completed days only, missing days flagged, corrections replace same-day value. Stage defaults: 0–14 establishment; 15–30 vegetative; 31–50 flowering; 51–65 fruit set; 66–85 enlargement; 86+ harvest. Real observed stage overrides DAT. These ranges overlap biologically and require hybrid-specific calibration. Air VPD = 0.6108 exp(17.27 T/(T+237.3)) × (1 − RH/100); leaf VPD uses measured leaf temperature minus actual air vapour pressure. Suggested climate targets: day 22–28°C, night 16–20°C, RH 60–75%, daytime VPD 0.5–1.2 kPa. VPD >1.5 or <0.4 triggers inspection; reproductive stage ≥32°C triggers heat warning; RH ≥90% triggers condensation review. These are operational screening settings, not universally validated physiological thresholds. Monitor solar radiation, wetness, soil temperature, crop load, wind/rain and forecast. Do not infer infection from weather alone.

## Stage-wise pest and disease surveillance
| Stage | Priority pests | Priority diseases and disorders | Management |
|---|---|---|---|
| Nursery / establishment | Whitefly, thrips, aphids, cutworms | Damping-off, virus, wilt | Clean trays, insect exclusion, drainage, inspect daily |
| Vegetative | Tuta, whitefly, leaf miner, aphids, Spodoptera | Leaf curl, early blight, wilt | Inspect leaves and growing tips, weed/host sanitation |
| Flowering | Helicoverpa, Tuta, thrips | Blights, grey mould, flower drop | Inspect eggs and flowers; manage heat/condensation and pollination |
| Fruit set / enlargement | Helicoverpa, Tuta, mites | Blights, wilt, blossom-end rot, cracking | Inspect fruit damage; maintain moisture stability and aeration |
| Harvest | Tuta, mites, whitefly, fruit borer | Fruit rots, leaf mould, powdery mildew, grey mould | Sanitation, remove diseased residues, verify PHI before harvest |

## Pest master: published threshold versus provisional alerts
| Pest | Risk conditions | Threshold / action |
|---|---|---|
| Helicoverpa armigera | Warm 25–30°C, flowers and fruit | Published tomato ETL 8 eggs/15 plants OR 1 larva/plant OR 2% fruit damage; confirm scouting and natural enemies; greenhouse transfer needs validation |
| Tuta absoluta | Warm 20–30°C, continuous host, protected structure | First active mine = provisional alert; pheromone surveillance, exclusion, remove infested tissue |
| Bemisia tabaci | Warm/dry, young susceptible plants, infected neighbours | ≥1 adult/leaf = provisional alert, urgently assess virus; no universal spray threshold |
| Thrips | Warm/dry; flowers | ≥2/flower provisional alert; blue traps, assess species and viral risk |
| Spider mites | 28–35°C, high VPD, dust | ≥2 motile mites/leaflet provisional alert; inspect hotspots and conserve predators |
| Liriomyza | Warm, tender canopy | Active mines: scout and conserve parasitoids; manual rule pending |
| Spodoptera | Warm, host availability | First egg mass/larval group: manual alert and removal |
| Aphids | Mild/warm, tender growth | Active colonies on 10% sampled plants: provisional manual trigger, virus review |
| Cutworms | Seedling stage, previous hosts | Inspect severed plants and confirm; manual review |

## Disease master: weather × host × inoculum
| Disease | Conditions for risk review | Operational action |
|---|---|---|
| Damping-off | Saturated media, pathogen-dependent 20–30°C | First symptomatic seedling: isolate, improve drainage |
| Early blight | Wet foliage, 18–29°C, older stressed leaves | FAST DSV weather screen; first lesion / high rolling index triggers scouting |
| Late blight | Cool-mild 16–26°C, RH≥90%, prolonged measured wetness | ≥10 consecutive conducive hours provisional urgent scouting; lab confirmation |
| Leaf curl virus | Whitefly and susceptible plants, nearby inoculum | First suspicion: inspect vectors and diagnose; virus cannot be cured by insecticide |
| Bacterial wilt | Warm wet infested soil, contaminated water | First wilt: isolate and confirm; rotation, resistant stock, sanitation |
| Fusarium wilt | Warm infested soil, susceptible genotype | First vascular wilt: differential diagnosis and resistant rootstock |
| Powdery mildew | Mild-warm 18–28°C, dense canopy; no free water required | First lesion: confirm and inspect |
| Leaf mould | RH >85%, mild warm 20–27°C, dense canopy | Greenhouse 8+ hours RH≥85% provisional alert; ventilation and scouting |
| Grey mould | 15–21°C, RH≥90%, condensation/wounds | Inspect pruning wounds; sanitation, avoid wet operations |
| Septoria, bacterial spot | Rain splash/leaf wetness | First lesions: confirm pathogen, manage splash and residues |
| Fruit rot / anthracnose | Ripening, wetness, soil contact | Inspect fruit and hygiene, remove affected fruit |
| Mosaic/ToBRFV | Contact, contaminated tools or seed | Suspect case: isolate and test; sanitize, no cultivar immunity assumption |
| Root-knot nematodes | Warm infested soil, repeated hosts | Root gall/soil test; rotation, validated resistant stock |

The executable rule subset is in app/engine.py; all other entries remain manual agronomy procedures. Disease alerts are not ETLs. FAST DSV uses temperature during wet hours and wet duration (UC IPM). Sum of seven available daily scores ≥15 is a provisional review trigger, not validated spray scheduling; missing days flagged by count. Use approved current pesticide label for crop/pest/formulation, IRAC/FRAC, PHI, REI, PPE and market MRL; no product/dose automatically generated. No plant treatment until agronomist review. Use crop rotation, resistant hybrids, sanitation, traps, appropriate registered biocontrol and natural enemies before escalation.

## Digital twin and release
The API exposes DAT, GDD, observed/estimated stage, canopy height and fruit load when available, current climate, water reference, nutrient reference and alerts. The visual plant is schematic 3D projection; geometry is not measured. See TELEMETRY.md, VALIDATION.md and azure/README.md. ML trained from confirmed labels only; no trained weights bundled. All recommendations remain review-only; no automatic valves or chemical dosing. On sensor failure/stale input, check field manually. Release only after validation and security sign-off.

## References
- FAO Irrigation & Drainage Paper 56: https://www.fao.org/4/X0490E/x0490e0b.htm
- National IPM Schedule for Vegetables, Annexure VI: https://agritech.tnau.ac.in/horticulture/pdf/tech_bulletin/national/IPM-Schedule-for-vegetables.pdf
- UC IPM FAST DSV: https://ipm.ucanr.edu/DISEASE/DATABASE/dsvtable.html ; late blight https://ipm.ucanr.edu/agriculture/tomato/late-blight/
- ICAR-IIHR varieties: https://iihr.res.in/ ; NIPHM: https://niphm.gov.in/
