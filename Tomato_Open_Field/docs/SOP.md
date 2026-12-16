# TOM-OF-01 | Open-field tomato SOP
**Scope:** Indian drip-irrigated field hybrids, 150-day reference crop. Maharashtra/Deccan priority; adjust for actual season, soils, cultivar and maturity.

## Production setup and varieties
Indicative hybrids Arka Rakshak, Arka Samrat, Arka Abhed; OP Arka Vikas, Pusa Ruby; Kashi Vishesh or local recommended material. Verify current supplier disease resistance claims and growth habit, fruit market, climate and trial data. Do not treat cultivar name as immunity or hardcode resistance. Kharif: rainfall/wilt/blight, post-monsoon/rabi: fog/dew, late blight, summer: heat/whitefly/mites. Select planting window with local KVK; avoid frost and waterlogging. Plan 18,000–30,000 plants/ha depending on spacing and cultivar, raised beds 15–25 cm, drip, mulch and staking where suitable. Scout edges and internal transects.

## Irrigation
Upstream daily FAO-56 Penman–Monteith ETo (mm); crop coefficient Kc initial 0.60, linearly increases DAT 21–50 to 1.15, mid-season 51–100, then declines to 0.80 at 150. Stage duration and Kc are pilot defaults; FAO climate and mulch corrections needed. ETc=ETo×Kc, net daily reference=max(0,ETc−effective rainfall); gross L=net×area_ha×10,000/efficiency. Output is previous completed-day replacement reference only, not irrigation command. Verify root-zone storage, runoff, applied water and effective rain; TAW=1000(FC−PWP)×root depth (m); RAW=p×TAW with p≈0.4 as initial calibration. Paired 15/30 cm VWC mean is crude proxy, not full soil water balance; configure calibrated FC/PWP/saturation. Rainfall forecasts only inform review.

## Weekly NPK reference
TNAU drip hybrid reference 200:250:250 kg N:P2O5:K2O/ha, 150 DAT. Basal 187.5 kg P2O5/ha (75%); only if soil test justifies. Original schedule: 1–10 DAT 20:12.5:25; 11–40 80:25:100; 41–70 60:12.5:75; 71–150 40:12.5:50. Source https://agritech.tnau.ac.in/horticulture/horti_vegetables_tomato_fertigation.html . High P budget is reference only and may be inappropriate in high-P Maharashtra soils. Weekly values prorated by overlap; not actual fixed weekly recommendation.

| Week | DAT | N kg/ha | P2O5 kg/ha | K2O kg/ha |
|---|---|---:|---:|---:|
| Basal | 0 | 0.00 | 187.50 | 0.00 |
| 1 | 1–7 | 14.00 | 8.75 | 17.50 |
| 2 | 8–14 | 16.67 | 7.08 | 20.83 |
| 3 | 15–21 | 18.67 | 5.83 | 23.33 |
| 4 | 22–28 | 18.67 | 5.83 | 23.33 |
| 5 | 29–35 | 18.67 | 5.83 | 23.33 |
| 6 | 36–42 | 17.33 | 5.00 | 21.67 |
| 7 | 43–49 | 14.00 | 2.92 | 17.50 |
| 8 | 50–56 | 14.00 | 2.92 | 17.50 |
| 9 | 57–63 | 14.00 | 2.92 | 17.50 |
| 10 | 64–70 | 14.00 | 2.92 | 17.50 |
| 11 | 71–77 | 3.50 | 1.09 | 4.38 |
| 12 | 78–84 | 3.50 | 1.09 | 4.38 |
| 13 | 85–91 | 3.50 | 1.09 | 4.38 |
| 14 | 92–98 | 3.50 | 1.09 | 4.38 |
| 15 | 99–105 | 3.50 | 1.09 | 4.38 |
| 16 | 106–112 | 3.50 | 1.09 | 4.38 |
| 17 | 113–119 | 3.50 | 1.09 | 4.38 |
| 18 | 120–126 | 3.50 | 1.09 | 4.38 |
| 19 | 127–133 | 3.50 | 1.09 | 4.38 |
| 20 | 134–140 | 3.50 | 1.09 | 4.38 |
| 21 | 141–147 | 3.50 | 1.09 | 4.38 |
| 22 | 148–150 | 1.50 | 0.47 | 1.88 |
| Total | | 200 | 250 | 250 |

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
