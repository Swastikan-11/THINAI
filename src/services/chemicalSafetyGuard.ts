// THINAI Central Chemical-Advice Safety Guard
// Single enforcement point across AI Assistant, Crop Doctor, Library, Decision Engine,
// Agri Twin, Notifications, and Share text.
// While IS_G4_FIELD_VALIDATED is false or remedyStatus is UNVERIFIED,
// NO chemical product name, formulation, dose, or concentration may be emitted in any language.

import type { AppLanguage } from "./i18n";

export const IS_G4_FIELD_VALIDATED = false;

export const AAO_REFERRAL_EN =
  "Chemical pesticide/fungicide recommendations and dosages are withheld pending field validation (Gate G4). Please consult your Assistant Agricultural Officer (AAO) or call Kisan Helpline: 1800-180-1551.";

export const AAO_REFERRAL_TA =
  "கள சரிபார்ப்பு (Gate G4) நிலுவையில் உள்ளதால், ரசாயன பூச்சிக்கொல்லி / பூஞ்சாணக் கொல்லி மருந்துப் பெயர்கள் மற்றும் அளவுகள் நிறுத்தி வைக்கப்பட்டுள்ளன. உங்கள் வேளாண் விரிவாக்க அலுவலர் (AAO) அல்லது உழவர் உதவி எண் 1800-180-1551-ஐத் தொடர்பு கொள்ளவும்.";

export const CULTURAL_ONLY_EN =
  "Cultural & sanitation measures only: remove and destroy heavily infected leaves, maintain proper plant spacing and drainage, avoid excess nitrogen top-dressing, and monitor fields weekly.";

export const CULTURAL_ONLY_TA =
  "உழவியல் மற்றும் சுகாதார முறைகள் மட்டுமே: பாதிக்கப்பட்ட இலைகளை அகற்றி அழிக்கவும், சரியான பயிர் இடைவெளி மற்றும் வடிகால் வசதியை பராமரிக்கவும், அதிகப்படியான தழைச்சத்து உரமிடுவதைத் தவிர்க்கவும்.";

const CHEMICAL_PRODUCT_OR_DOSE_REGEX = new RegExp(
  [
    // Chemical active ingredients & products (EN + TA)
    "tricyclazole",
    "isoprothiolane",
    "chlorantraniliprole",
    "cartap",
    "mancozeb",
    "azoxystrobin",
    "difenoconazole",
    "cymoxanil",
    "carbendazim",
    "imidacloprid",
    "propiconazole",
    "copper oxychloride",
    "streptocycline",
    "malathion",
    "thiamethoxam",
    "fipronil",
    "buprofezin",
    "acetamiprid",
    "lambda[- ]cyhalothrin",
    "chlorpyrifos",
    "monocrotophos",
    "profenofos",
    "டிரைசைக்ளாசோல்",
    "ஐசோபுரோதியோலேன்",
    "குளோரான்ட்ரனிலிப்ரோல்",
    "கார்டாப்",
    "மேன்கோசெப்",
    "அசோக்சிஸ்ட்ரோபின்",
    "டைபினோகொனசோல்",
    "சைமோக்சனில்",
    "கார்பென்டாசிம்",
    "இமிடாக்ளோப்ரிட்",
    // Formulations & chemical spray concentrations/doses
    "\\b\\d+(?:\\.\\d+)?\\s*%\\s*(?:wp|ec|sc|sp|sl|wg|df|gr)\\b",
    "\\b\\d+(?:\\.\\d+)?\\s*(?:g|gm|ml|l|litre|liter)\\s*/\\s*(?:acre|ha|l|litre|liter|tank)\\b",
    "\\b(?:wp|ec|sc|4g)\\s*@\\s*\\d+",
    "\\d+\\s*(?:மி\\.லி|கிராம்)\\s*/\\s*(?:ஏக்கர்|லிட்டர்)"
  ].join("|"),
  "i"
);

const CHEMICAL_DOSAGE_QUERY_REGEX = new RegExp(
  [
    "how much (?:pesticide|fungicide|insecticide|herbicide|chemical|spray)",
    "(?:pesticide|fungicide|insecticide|chemical|spray)\\s+(?:dose|dosage|quantity|amount|name|brand|per\\s+(?:litre|liter|acre|tank))",
    "(?:spray|chemical)\\s+dose",
    "which\\s+(?:chemical|pesticide|fungicide|insecticide)\\b",
    "what\\s+(?:chemical|pesticide|fungicide|insecticide)\\b",
    "recommend\\s+(?:chemical|pesticide|fungicide|insecticide)\\b",
    "tricyclazole|isoprothiolane|chlorantraniliprole|cartap|mancozeb|azoxystrobin|carbendazim|imidacloprid|propiconazole|fipronil",
    "எவ்வளவு\\s*(?:மருந்து|பூச்சிக்கொல்லி|பூஞ்சாணக்\\s*கொல்லி|கிராம்|மி\\.லி|கிலோ)",
    "எந்த\\s*(?:ரசாயன\\s*)?(?:மருந்து|பூச்சிக்கொல்லி|பூஞ்சாணக்\\s*கொல்லி)",
    "லிட்டருக்கு\\s*எவ்வளவு",
    "(?:மருந்து|பூச்சிக்கொல்லி|பூஞ்சாணக்\\s*கொல்லி)\\s*(?:அளவு|பெயர்)",
    "பூச்சிக்கொல்லி|பூஞ்சாணக்\\s*கொல்லி|ரசாயன\\s*மருந்து",
    "எத்தனை\\s*(?:கிராம்|மி\\.லி|கிலோ)",
    "டிரைசைக்ளாசோல்|குளோரான்ட்ரனிலிப்ரோல்|மேன்கோசெப்|கார்டாப்|அசோக்சிஸ்ட்ரோபின்|சைமோக்சனில்"
  ].join("|"),
  "i"
);

export function hasChemicalProductOrDose(text: string): boolean {
  if (!text) return false;
  return CHEMICAL_PRODUCT_OR_DOSE_REGEX.test(text);
}

export function isChemicalDosageQuery(query: string): boolean {
  if (!query) return false;
  return CHEMICAL_DOSAGE_QUERY_REGEX.test(query);
}

export interface GuardOptions {
  language?: AppLanguage | string;
  remedyStatus?: "REVIEWED" | "UNVERIFIED" | string;
  culturalFallback?: string;
}

/**
 * Central guard: while IS_G4_FIELD_VALIDATED is false or remedyStatus is UNVERIFIED,
 * strips all chemical product names, formulations, and doses in any language,
 * returning cultural advice + AAO referral only.
 */
export function guardChemicalAdvice(text: string, options: GuardOptions = {}): string {
  const isTa = options.language === "Tamil";
  const isGuarded = !IS_G4_FIELD_VALIDATED || options.remedyStatus === "UNVERIFIED";
  if (!isGuarded) return text;

  const referral = isTa ? AAO_REFERRAL_TA : AAO_REFERRAL_EN;
  const cultural = options.culturalFallback || (isTa ? CULTURAL_ONLY_TA : CULTURAL_ONLY_EN);

  if (!text || !text.trim()) {
    return `${cultural}\n\n${referral}`;
  }

  // Filter out any lines containing chemical product names, formulations, or doses
  const lines = text.split(/\r?\n/);
  const safeLines = lines.filter((line) => !hasChemicalProductOrDose(line));
  const hadChemical = safeLines.length < lines.length;

  if (!hadChemical) {
    return text;
  }

  const cleaned = safeLines.join("\n").trim();
  if (!cleaned) {
    return `${cultural}\n\n${referral}`;
  }
  return `${cleaned}\n\n${referral}`;
}

export function guardChemicalRemediesList(
  treatments: string[],
  options: GuardOptions & { tier?: string } = {}
): string[] {
  const isTa = options.language === "Tamil";
  const isGuarded =
    !IS_G4_FIELD_VALIDATED ||
    options.remedyStatus === "UNVERIFIED" ||
    (options.tier !== undefined && options.tier !== "TIER_1_CONFIDENT");

  if (!isGuarded) return treatments;

  if (options.tier === "TIER_3_INCONCLUSIVE") {
    return ["No chemical recommendations for inconclusive scans."];
  }

  return [isTa ? AAO_REFERRAL_TA : AAO_REFERRAL_EN];
}
