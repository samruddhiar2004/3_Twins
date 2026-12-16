# GER-GH-01 | Gerbera greenhouse scientific SOP
Version 1.0 pilot | Indian soil-based cut-flower polyhouse, including Maharashtra. Gerbera jamesonii hybrids; not hydroponics, pot plants or open field. All numerical alerts are screening values unless otherwise stated; agronomist approval mandatory.

## 1. Establishment and variety selection
Use healthy, hardened tissue-culture plugs with 4–6 leaves, traceable nursery and cultivar. Reject symptomatic plugs. Select colour mix based on buyer demand and local performance; do not assume disease resistance. TNAU examples: YCD-1 and YCD-2; red Ruby Red/Sangria; yellow Doni/Supernova; pink Pink Elegance/Marmara; orange Carrera/Goliath; cream Farida/Snow Flake. Verify current availability and cultivar-specific grade, flower diameter and stem length. Maintain cultivar block IDs, source lot, transplant date, colour and plant counts. Standard and mini flower classes require separate grading. Use porous raised beds (~30 cm high) and 30 × 30 or 40 × 30 cm spacing; record net planted bed area separately from gross structure area. Crown stays above medium (about 1–2 cm). Test soil texture, pH, EC method, OC, available nutrients, nematodes, water pH/EC/alkalinity/Na/Cl. Target pH 5.5–6.5 initially. Use clean media, mature compost with nutrient credits, drainage, solarization or approved sanitation. Do not use obsolete fumigants from historical guides. Install one verified dripper per plant, insect exclusion, ventilated structure, shade and calibrated internal sensors.

## 2. Phenology and weekly operations
| Weeks | Dominant stage | Actions | Major surveillance |
|---|---|---|---|
| 1–2 | Establishment | Check root contact, moist but aerated media, crown height, replace losses; starter nutrition by soil test | Crown/root rot, aphids, thrips |
| 3–8 | Rosette | A/B reference starts week 3; remove premature buds until about two months where appropriate; remove senescent leaves gradually | Mites, leaf miner, whitefly, wilt, powdery mildew |
| 9–12 | Bud development | Retain healthy buds after establishment; check radiation, climate and water uniformity | Thrips, bud rot, Botrytis |
| 13–16 | First commercial harvest | Grade each lot; record stems and rejection; monitor flower quality | Thrips, mites, grey mould, stem bend |
| 17–104 | Repeated flowering and harvest | Weekly crop load, nutrition, EC and quality assessment; continuous harvesting, sanitation and pest monitoring | All above, cumulative soilborne disease risk |
| 105+ | Renewal review | Assess productivity, disease, replacement; approve new nutrition plan | Root health and economics |
Calendar stages are prototype bins; actual observation overrides age. Buds, flowers and harvested stems coexist throughout the productive cycle. DAT = local date minus transplant date, day 0. Fertigation week 1 covers DAT 0–6. GDD disabled by default; establish cultivar-specific base temperature against observed bud and flowering dates before activation. The 104-week review boundary is a configurable pilot choice, not fixed crop longevity.

## 3. Climate and irrigation
Preferred day 22–25°C, night 12–16°C; flower initiation around 23°C (TNAU/ICAR). RH around 70–75% for established crop; newly planted plugs may require higher humidity, but avoid persistent wet crowns. Heat ≥30°C review, ≥35°C or <12°C high priority. VPD >1.5 kPa or <0.4 kPa are provisional alerts; RH≥85% or leaf temperature at/below dew point prompts condensation inspection. These are NOT validated gerbera-specific ETLs. Air VPD = 0.6108 exp(17.27T/(T+237.3)) × (1−RH/100). Leaf VPD = saturation pressure at leaf T minus actual air vapour pressure. Measure internal temperature/RH, radiation, leaf/crown wetness, VWC at 15/30 cm, root temperature, EC and pH. Log PAR/DLI if available; no fixed universal DLI threshold in engine. Assess ventilation, shade, air movement and condensation by season. Maharashtra: hot dry summer emphasizes shade/ventilation and water quality; monsoon emphasizes drainage and condensation; winter cold nights and dew require monitoring.

TNAU planning water range for established plants 0.5–0.7 L/plant/day; not fixed prescription. Do not apply outdoor ET0×Kc. Check dripper flow (L/h) and measured water balance. Model when calibrated: L/plant/day = intercept + radiation coefficient × previous internal MJ/m²/day + VPD coefficient × mean daytime VPD. This is a candidate regression, disabled unless approved; previous-day estimate is not a real-time demand prediction. Measure soil FC/PWP/saturation; candidate depletion trigger FC−0.35(FC−PWP); verify root distribution and sensor placement. Saturation or wet crown blocks model water reference. Maintain root aeration, avoid crown wetting, verify drainage and feed/root EC. Never automate valve or chemical dosing from these alerts.

## 4. Weekly fertigation reference
TNAU two-tank schedule, starting week 3, interpreted as per scheduled application per 500 m². The package explicitly assumes 500 m² net bed area; confirm the source's area basis locally before use. Week 1–2 outside reference (not zero biological need). Weeks 3–104 repeat reference subject to agronomist reassessment; this repetition is a software planning assumption, not a two-year fertilizer trial. Scale by planted area/500. Do not stack other published basal or monthly top-dressing recipes without a complete soil-water nutrient balance. Check grade, hydration and solubility of all salts, especially trace nutrients; Fe EDTA and iron sulphate are not nutritionally interchangeable.

| Tank | Product | g/event/500 m² | kg/week/500 m² |
|---|---|---:|---:|
| A | Calcium nitrate | 700 | 2.100 |
| A | Potassium nitrate 13:0:46 | 400 | 1.200 |
| A | Iron product (verify grade) | 20 | 0.060 |
| B | MAP 12:61:0 | 300 | 0.900 |
| B | SOP 0:0:50 | 700 | 2.100 |
| B | Magnesium sulphate | 700 | 2.100 |
| B | Manganese sulphate | 5 | 0.015 |
| B | Zinc sulphate | 3 | 0.009 |
| B | Copper sulphate | 3 | 0.009 |
| B | Sodium molybdate | 1 | 0.003 |
| B | Borax | 3 | 0.009 |
A on Mon/Wed/Fri; B on Tue/Thu/Sat; 3 events each per full week. Reference weekly N:P2O5:K2O = 0.5895:0.549:1.602 kg/500 m² (calcium nitrate assumed 15.5% N). Products total 8.505 kg/week. Calcium, Mg, S and micronutrient elemental amounts depend on actual product grades and are not calculated. CSV provides all 104 weeks. No prescription for partial calendar week; never compensate skipped events by doubling. Separate concentrates, jar test compatibility, prewet, inject at approved dilution, flush and record actual volumes and masses. Feed EC, root EC and lab water/soil/tissue analysis guide adjustments. No acid injection or stock concentration supplied. Use agronomist-approved basal/starter plan and review trace element accumulation. Do not automatically repeat micronutrients for two years.

## 5. Pest and disease thresholds
No defensible universal gerbera-specific economic threshold was established from the references used. OAT = proposed operational scouting trigger, not economic or spray threshold. Sample at least 20 stratified plants/zone weekly (twice weekly or daily if high risk); inspect whole leaves, flowers, buds, crowns and roots as appropriate; log denominators and trap catches per trap/day. Use blue/yellow sticky traps for trends, species confirmation, beneficials and IPM.
| Pest | Risk / stage | Initial alert | Response |
|---|---|---|---|
| Thrips | Warm dry, buds/flowers | ≥1 mean/flower | Inspect flower scarring, vectors, weeds, biological control compatibility |
| Spider mites | Hot dry/high VPD, established leaves | ≥2 motile/whole leaf | Inspect undersides, hotspots, predatory mites |
| Whitefly | Warm protected canopy | ≥2 adults/whole leaf | Inspect immature stages, exclusion, parasitoids |
| Aphids | Tender leaves/buds | ≥5% sampled plants with colonies | Inspect natural enemies and virus symptoms |
| Leaf miner | Active larvae, foliage | ≥1 active mine across sample | Confirm larvae, conserve parasitoids |
| Nematodes | Repeated cropping, infested medium | First gall/positive lab | Isolate bed, clean plants, sanitation |
| Caterpillars/slugs/mealybugs | Local host/soil conditions | First confirmed damage (manual) | Inspect and identify |

| Disease/disorder | Stage and risk factors | Alert / control |
|---|---|---|
| Phytophthora crown rot | Wet buried crown, infested soil, poor drainage; all stages | Crown wetness warning; black crown/wilt requires diagnosis, isolate, improve drainage |
| Pythium/Rhizoctonia root rot | Saturation, contaminated media, establishment | First symptoms, confirm root disease and emitter pattern |
| Fusarium wilt | Infested soils, susceptible cultivar, root stress | First wilt, differential diagnosis and clean stock |
| Botrytis grey mould | Cool humid wet flowers and senescent tissues | Prototype ≥8 consecutive measured wet hours at 15–25°C and RH≥85%; inspect, ventilate and remove infected material safely |
| Powdery mildew | Dense canopy, favourable mild conditions, no free water needed | First confirmed signs, review air movement |
| Leaf spot/bud rot | Wet foliage, splash, infected residues | First lesions, laboratory confirmation |
| Viral disease | Thrips/aphids or contact depending on virus | First suspect plant, isolate and confirm, vector surveillance |
| Root knot | Galls and reduced vigour | Lab diagnosis, isolate, substrate sanitation |
| Stem bend/break | Water imbalance, handling, genotype | Record rejection and inspect hydration |
| Bushiness/chlorosis/flower deformity | Cultivar, nutrition, climate, other causes | Record symptom, inspect and test rather than assume deficiency |
RH≥85% for ≥8 hours is a separate provisional humidity alert; neither alert proves infection. Botrytis screening is an engineering heuristic, not a validated disease model. Diagnose by agronomist/lab and check actual infection prevalence. No chemical dose supplied; only currently authorized Indian product labels for crop/pest, PPE, re-entry and occupational exposure, IRAC/FRAC rotation and market requirements. Older extension chemical recommendations not adopted.

## 6. Harvest and quality
Harvest when outer disc florets reach buyer-specified maturity (often 2–3 outer rows developed); avoid leaving rotting stubs. Handle gently, use sanitized tools and clean hydration solution; grade by cultivar-specific stem length, diameter, straightness, colour, pest damage, vase life and maturity. Record counts by harvest lot, marketable and rejected, rejection cause, buyer grade. Store and transport according to buyer-validated cold chain. TNAU reports 175–200 stems/m²/year under greenhouse as a planning benchmark, not a guaranteed target; document area basis. No grade minimum enabled by default. Marketability = 100 × marketable/total when total >0. Model shows schematic rosette, buds and blooms from observations; no photorealistic reconstruction.

## 7. Deployment and monitoring
Daily review telemetry quality, irrigation, EC, climate, crown condition, pest and disease alerts. Weekly reconcile reference against actual applications, inspect fixed plants, audit grade and harvest, review nutrient balance and model errors. Train Botrytis model on real labelled observations only. Separate greenhouse cultivar/zone/crop-cycle identity. Read TELEMETRY.md, VALIDATION.md and Azure runbook. No live Azure deployment or autonomous control included.

## References
- TNAU Agritech, Gerbera: https://agritech.tnau.ac.in/horticulture/horti_flower%20crops_gerbera.html (cultivars, climate, A/B quantities, harvest).
- ICAR-CCARI Gerbera DSS: https://ccari.res.in/dss/Gerbera.html (crown planting, climate, pests and diseases, harvest; historical chemical recommendations excluded).
- Vikaspedia Gerbera: https://aspirational.vikaspedia.in/viewcontent/agriculture/crop-production/package-of-practices/flowers/gerbera?lgn=en (establishment and production).
