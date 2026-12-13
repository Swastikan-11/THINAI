import { UnifiedCropEntry, resolveCropEntry } from "./cropCatalog";

export interface CropAgronomicProfile {
  cropName: string;
  temperatureC: string;
  exposition: string;
  rainfallMmYear: string;
  relativeHumidityPct: string;
  watering: "High" | "Intermediate" | "Low";
  lifeCycle: "Annual" | "Perennial";
  labour: "Low" | "Medium" | "High";
  plantingMethod: "Direct seeded" | "Transplanted" | "Vegetative";
  soilType: string;
  phRange: string;
  rowSpacing: string;
  plantSpacing: string;
  npkDose: { n: string; p: string; k: string };
  goodCompanions: string[];
  badCompanions: string[];
}

export interface CultivationTaskGuide {
  id: string;
  title: string;
  titleTa: string;
  summary: string;
}

export interface PestScoutingGuide {
  id: string;
  pestName: string;
  cropName: string;
  severity: "High" | "Critical" | "Moderate";
  threshold: string;
  howToScout: string;
  preventionTip: string;
}

const SPECIFIC_PROFILES: Record<string, Partial<CropAgronomicProfile>> = {
  "Paddy (Rice)": {
    temperatureC: "22–35 °C",
    exposition: "Full sun",
    rainfallMmYear: "1,000–2,000 mm/year",
    relativeHumidityPct: "60–85 %",
    watering: "High",
    lifeCycle: "Annual",
    labour: "High",
    plantingMethod: "Transplanted",
    soilType: "Clay, clay loam, alluvial",
    phRange: "5.5–7.0",
    rowSpacing: "20 cm",
    plantSpacing: "15 cm",
    npkDose: { n: "120 kg/ha", p: "60 kg/ha", k: "60 kg/ha" },
    goodCompanions: ["Azolla", "Black & Green Gram (bunds)"],
    badCompanions: ["Wheat (rotational water conflict)"],
  },
  Almond: {
    temperatureC: "25–35 °C",
    exposition: "Full sun",
    rainfallMmYear: "600–900 mm/year",
    relativeHumidityPct: "20–60 %",
    watering: "Intermediate",
    lifeCycle: "Perennial",
    labour: "Low",
    plantingMethod: "Transplanted",
    soilType: "Sandy, loamy",
    phRange: "5.5–8.0",
    rowSpacing: "6–7 m",
    plantSpacing: "3–5 m",
    npkDose: { n: "240 g/tree", p: "70 g/tree", k: "360 g/tree" },
    goodCompanions: ["Garlic", "Marigold"],
    badCompanions: ["Cabbage", "Cherry", "Cotton", "Potato", "Tomato"],
  },
  Potato: {
    temperatureC: "15–24 °C",
    exposition: "Full sun",
    rainfallMmYear: "500–750 mm/year",
    relativeHumidityPct: "50–75 %",
    watering: "Intermediate",
    lifeCycle: "Annual",
    labour: "Medium",
    plantingMethod: "Vegetative",
    soilType: "Sandy loam, well-drained",
    phRange: "5.2–6.5",
    rowSpacing: "60 cm",
    plantSpacing: "20 cm",
    npkDose: { n: "120 kg/ha", p: "80 kg/ha", k: "100 kg/ha" },
    goodCompanions: ["Bean", "Maize (Corn)", "Marigold", "Cabbage"],
    badCompanions: ["Tomato", "Cucumber", "Pumpkin", "Sunflower"],
  },
  Tomato: {
    temperatureC: "20–30 °C",
    exposition: "Full sun",
    rainfallMmYear: "600–1,000 mm/year",
    relativeHumidityPct: "50–70 %",
    watering: "Intermediate",
    lifeCycle: "Annual",
    labour: "High",
    plantingMethod: "Transplanted",
    soilType: "Loamy, rich organic",
    phRange: "6.0–7.0",
    rowSpacing: "60 cm",
    plantSpacing: "45 cm",
    npkDose: { n: "100 kg/ha", p: "60 kg/ha", k: "60 kg/ha" },
    goodCompanions: ["Marigold", "Onion", "Garlic", "Carrot"],
    badCompanions: ["Potato", "Brinjal", "Maize (Corn)"],
  },
  Cotton: {
    temperatureC: "21–37 °C",
    exposition: "Full sun",
    rainfallMmYear: "500–1,000 mm/year",
    relativeHumidityPct: "40–65 %",
    watering: "Intermediate",
    lifeCycle: "Annual",
    labour: "Medium",
    plantingMethod: "Direct seeded",
    soilType: "Black cotton, deep loam",
    phRange: "6.0–8.0",
    rowSpacing: "75–90 cm",
    plantSpacing: "30–45 cm",
    npkDose: { n: "80 kg/ha", p: "40 kg/ha", k: "40 kg/ha" },
    goodCompanions: ["Black & Green Gram", "Groundnut (Peanut)", "Marigold"],
    badCompanions: ["Okra", "Almond"],
  },
};

export function getCropAgronomicProfile(cropName: string): CropAgronomicProfile {
  const entry: UnifiedCropEntry = resolveCropEntry(cropName);
  const specific = SPECIFIC_PROFILES[entry.name] || {};

  const isTree = entry.growth_form === "tree_orchard";
  const isPaddy = entry.growth_form === "paddy";
  const isRoot = entry.growth_form === "root_tuber";

  const defaults: CropAgronomicProfile = {
    cropName: entry.name,
    temperatureC: isTree ? "22–34 °C" : "20–32 °C",
    exposition: "Full sun",
    rainfallMmYear: entry.kc >= 1.1 ? "800–1,400 mm/year" : "500–900 mm/year",
    relativeHumidityPct: isPaddy ? "65–85 %" : "40–70 %",
    watering: entry.kc >= 1.15 ? "High" : entry.kc >= 0.9 ? "Intermediate" : "Low",
    lifeCycle: isTree || entry.category === "Tree & Plantation" ? "Perennial" : "Annual",
    labour: isTree ? "Low" : entry.category === "Vegetable" ? "High" : "Medium",
    plantingMethod: isTree ? "Transplanted" : isRoot ? "Vegetative" : "Direct seeded",
    soilType: isPaddy ? "Clay loam, alluvial" : isRoot ? "Sandy loam, friable" : "Loamy, well-drained",
    phRange: isTree ? "5.5–7.8" : "5.8–7.2",
    rowSpacing: isTree ? "5–7 m" : isRoot ? "45–60 cm" : "45–75 cm",
    plantSpacing: isTree ? "3–5 m" : isRoot ? "15–20 cm" : "20–30 cm",
    npkDose: isTree
      ? { n: "200 g/tree", p: "80 g/tree", k: "250 g/tree" }
      : { n: "80 kg/ha", p: "40 kg/ha", k: "40 kg/ha" },
    goodCompanions: ["Marigold", "Garlic", "Black & Green Gram"],
    badCompanions: isTree ? ["Cotton", "Potato"] : ["Same-family monocrop"],
  };

  const merged = { ...defaults, ...specific };
  const selfLower = entry.name.toLowerCase();
  merged.goodCompanions = merged.goodCompanions.filter((c) => c.toLowerCase() !== selfLower);
  merged.badCompanions = merged.badCompanions.filter((c) => c.toLowerCase() !== selfLower);
  return merged;
}

export function getCultivationTasksForCrop(cropName: string): CultivationTaskGuide[] {
  const entry = resolveCropEntry(cropName);
  const prof = getCropAgronomicProfile(entry.name);
  return [
    {
      id: "site-selection",
      title: "Site Selection",
      titleTa: "நிலத் தேர்வு",
      summary: `Choose ${prof.soilType} soil with pH ${prof.phRange} and ${prof.exposition.toLowerCase()} exposure.`,
    },
    {
      id: "field-prep",
      title: "Field Preparation",
      titleTa: "நிலம் தயாரித்தல்",
      summary: `Deep plough 2–3 times, incorporate well-decomposed FYM (10–12 t/ha), and level for uniform drainage.`,
    },
    {
      id: "plant-selection",
      title: "Plant Selection",
      titleTa: "விதை / நாற்று தேர்வு",
      summary: `Select certified disease-free ${entry.name} seed/grafts suited to local Tamil Nadu agro-climatic zones.`,
    },
    {
      id: "planting",
      title: "Planting",
      titleTa: "நடவு முறை",
      summary: `Use ${prof.plantingMethod.toLowerCase()} establishment at ${prof.rowSpacing} row-to-row and ${prof.plantSpacing} plant-to-plant spacing.`,
    },
    {
      id: "monitoring",
      title: "Monitoring",
      titleTa: "வயல் கண்காணிப்பு",
      summary: `Scout 10–15 plants weekly for early leaf spots, sucking pests, or moisture stress.`,
    },
    {
      id: "weeding",
      title: "Weeding",
      titleTa: "களை மேலாண்மை",
      summary: `Keep the root zone weed-free during the first 35–45 days via inter-cultivation or mulching.`,
    },
    {
      id: "irrigation",
      title: "Irrigation",
      titleTa: "நீர் மேலாண்மை",
      summary: `${prof.watering} water demand (Kc ≈ ${entry.kc}, root depth ${entry.zr_mm} mm). Avoid waterlogging unless paddy.`,
    },
    {
      id: "fert-organic",
      title: "Fertilization Organic",
      titleTa: "இயற்கை உரம்",
      summary: `Apply compost/vermicompost (5 t/ha) + bio-fertilizers (Azospirillum / Phosphobacteria) before sowing.`,
    },
    {
      id: "fert-chemical",
      title: "Fertilization Chemical",
      titleTa: "ரசாயன உரம்",
      summary: `Split recommended NPK (${prof.npkDose.n} N, ${prof.npkDose.p} P, ${prof.npkDose.k} K) across basal and active vegetative stages.`,
    },
    {
      id: "preventive",
      title: "Preventive Measure",
      titleTa: "முன்னெச்சரிக்கை",
      summary: `Treat seeds with Trichoderma viride or Pseudomonas fluorescens; plant ${prof.goodCompanions.join(", ")} as border companions.`,
    },
    {
      id: "protection",
      title: "Plant Protection Chemical",
      titleTa: "பயிர் பாதுகாப்பு",
      summary: `Follow CIBRC/TNAU ETL thresholds before spraying; avoid broad-spectrum sprays during peak pollinator activity.`,
    },
    {
      id: "harvesting",
      title: "Harvesting",
      titleTa: "அறுவடை",
      summary: `Harvest ${entry.name} at physiological maturity during dry morning hours to maximize shelf life.`,
    },
    {
      id: "post-harvest",
      title: "Post Harvest",
      titleTa: "அறுவடை பின் நேர்த்தி",
      summary: `Grade, shade-cure/dry to safe storage moisture, and store in clean, ventilated crates or gunny bags.`,
    },
  ];
}

export function generateStageTimeline(sowingDateIso: string, cropName: string) {
  const start = new Date(sowingDateIso);
  if (isNaN(start.getTime())) return [];
  const addDays = (d: number) => {
    const dt = new Date(start);
    dt.setDate(dt.getDate() + d);
    return dt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  };
  const entry = resolveCropEntry(cropName);
  return [
    { stage: "Seedling / Establishment", date: addDays(0), window: "Day 0–15", action: `Establish ${entry.name} stand & check germination.` },
    { stage: "Vegetative Stage", date: addDays(16), window: "Day 16–45", action: "First weeding, top-dress nitrogen & monitor sucking pests." },
    { stage: "Flowering Stage", date: addDays(46), window: "Day 46–75", action: "Critical irrigation window (avoid moisture stress)." },
    { stage: "Fruiting / Grain Fill", date: addDays(76), window: "Day 76–105", action: "Potassium support & disease scouting." },
    { stage: "Harvesting Stage", date: addDays(106), window: "Day 106+", action: "Stop irrigation 7–10 days prior & harvest at maturity." },
  ];
}

export const PEST_SCOUTING_GUIDES: PestScoutingGuide[] = [
  {
    id: "pink-bollworm",
    pestName: "Pink bollworm and Helicoverpa bollworm",
    cropName: "Cotton",
    severity: "Critical",
    threshold: "10% damaged bolls or 8 moths/pheromone trap/night",
    howToScout: "Inspect 20 random plants per acre; examine rosette flowers and green bolls for entry holes.",
    preventionTip: "Install pheromone traps @ 5/acre and remove infested rosette flowers early.",
  },
  {
    id: "yellow-stem-borer",
    pestName: "Yellow stem borer",
    cropName: "Paddy (Rice)",
    severity: "Critical",
    threshold: "2 egg masses/m² or 10% dead hearts / 2% white ears",
    howToScout: "Check central shoots for 'dead heart' wilting in vegetative stage and 'white ear' panicles after flowering.",
    preventionTip: "Clip seedling leaf tips before transplanting and release Trichogramma japonicum.",
  },
  {
    id: "fall-armyworm",
    pestName: "Fall armyworm (Spodoptera frugiperda)",
    cropName: "Maize (Corn)",
    severity: "High",
    threshold: "10–20% whorl damage in early vegetative stage",
    howToScout: "Check central leaf whorls for pin-holes, ragged feeding, and fresh moist frass.",
    preventionTip: "Apply sand + lime or neem oil (1500 ppm) into whorls at early instar detection.",
  },
  {
    id: "fruit-borer",
    pestName: "Tomato fruit borer & Leaf miner",
    cropName: "Tomato",
    severity: "High",
    threshold: "1 larva per plant or 2% bored fruits",
    howToScout: "Inspect upper canopy leaves for serpentine mines and young fruits near calyx for bore holes.",
    preventionTip: "Intercrop 1 row of Marigold every 15 rows of Tomato as a trap crop.",
  },
];
