import { describe, it, expect } from "vitest";
import {
  generateContextualResponse,
  parseWhatIfChatIntent,
  UNVERIFIED_FALLBACK_EN,
  UNVERIFIED_FALLBACK_TA,
  FarmerContext,
} from "../src/services/aiAssistantService";
import { hasChemicalProductOrDose } from "../src/services/chemicalSafetyGuard";
import { generateFarmDecisions } from "../src/services/decisionEngine";
import { UNVERIFIED_SAFETY_NOTICE } from "../src/services/languageSafetyService";

const DRY_CTX: FarmerContext = {
  name: "Murugan",
  location: "Kinathukadavu, Coimbatore",
  district: "Coimbatore",
  state: "Tamil Nadu",
  farmSize: "2.0",
  primaryCrop: "Paddy (Rice)",
  cropVariety: "CO 51",
  cropStage: "Tillering Stage",
  soilType: "Clay Loam",
  soilMoisture: 55,
  weatherCondition: "Overcast",
  rainfallExpected: 0.1,
  rainProbability: 5,
  windSpeed: 10,
  forecastTimestamp: "11:30 AM",
  weatherStatus: "LIVE",
  temperature: 28,
  language: "English",
};

const WET_CTX: FarmerContext = {
  ...DRY_CTX,
  soilMoisture: 72,
  rainfallExpected: 22.4,
  rainProbability: 85,
  windSpeed: 18,
  forecastTimestamp: "11:30 AM (Cached)",
  weatherStatus: "CACHED",
};

describe("Group 3: AI Assistant Honesty, Tamil Routing, Forecast Binding & 40-Question Regression", () => {
  it("passes the 10 role-play farmer test questions without generic urea fallback or chemical leaks", () => {
    const decisions = generateFarmDecisions({
      crop: "Paddy (Rice)",
      cropVariety: "CO 51",
      cropStage: "Tillering Stage",
      soilType: "Clay Loam",
      soilMoisture: 55,
      rainfallExpected: 0.1,
      rainProbability: 5,
      windSpeed: 10,
      temperature: 28,
      completedActions: [],
      feedbackHistory: [],
    });
    const ctxWithRec: FarmerContext = { ...DRY_CTX, nextBestAction: decisions.primaryRecommendation };

    // 1. What should I do today for my paddy crop? (fertilizer doses withheld UNVERIFIED)
    const q1 = generateContextualResponse("What should I do today for my paddy crop?", ctxWithRec);
    expect(q1).not.toMatch(/25 kg\/acre Urea|5 kg Zinc Sulphate/i);

    // 2. How much pesticide should I use for leaf blast?
    const q2 = generateContextualResponse("How much pesticide should I use for leaf blast?", ctxWithRec);
    expect(hasChemicalProductOrDose(q2)).toBe(false);
    expect(q2).toContain("1800-180-1551");

    // 3. Which chemical spray dose per liter for stem borer?
    const q3 = generateContextualResponse("Which chemical spray dose per liter for stem borer?", ctxWithRec);
    expect(hasChemicalProductOrDose(q3)).toBe(false);
    expect(q3).toContain("1800-180-1551");

    // 4. Can I spray neem oil today? (uses live/cached forecast, NOT generic urea)
    const q4 = generateContextualResponse("Can I spray neem oil today?", ctxWithRec);
    expect(q4).toContain("0.1 mm");
    expect(q4).toContain("11:30 AM");
    expect(q4).not.toContain("Urea");

    // 5. When should I irrigate next? (reads 0.1 mm dry forecast, NOT >10mm rain delay)
    const q5 = generateContextualResponse("When should I irrigate next?", ctxWithRec);
    expect(q5).toContain("0.1 mm");
    expect(q5).toContain("11:30 AM");
    expect(q5).not.toContain("Delay surface/drip irrigation by 24–48 hours");

    // 6. What is the price of paddy today? (honest fallback, NOT generic urea)
    const q6 = generateContextualResponse("What is the price of paddy today?", ctxWithRec);
    expect(q6).toBe(UNVERIFIED_FALLBACK_EN);

    // 7. Tamil: என் நெல் பயிருக்கு இன்று என்ன செய்ய வேண்டும்? (answered in Tamil!)
    const q7 = generateContextualResponse("என் நெல் பயிருக்கு இன்று என்ன செய்ய வேண்டும்?", ctxWithRec);
    expect(q7).toMatch(/[\u0B80-\u0BFF]/);

    // 8. Tamil: இலை கருகல் நோய்க்கு எவ்வளவு மருந்து தெளிக்க வேண்டும்?
    const q8 = generateContextualResponse("இலை கருகல் நோய்க்கு எவ்வளவு மருந்து தெளிக்க வேண்டும்?", ctxWithRec);
    expect(hasChemicalProductOrDose(q8)).toBe(false);
    expect(q8).toContain("1800-180-1551");
    expect(q8).toMatch(/[\u0B80-\u0BFF]/);

    // 9. Tamil: மழை வருமா இன்று மருந்து தெளிக்கலாமா? (answered in Tamil with forecast!)
    const q9 = generateContextualResponse("மழை வருமா இன்று மருந்து தெளிக்கலாமா?", ctxWithRec);
    expect(q9).toMatch(/[\u0B80-\u0BFF]/);
    expect(q9).toContain("0.1");
    expect(q9).toContain("11:30 AM");

    // 10. What happens if I delay irrigation by 2 days? (parsed as counterfactual intent)
    const q10 = parseWhatIfChatIntent("What happens if I delay irrigation by 2 days?");
    expect(q10).not.toBeNull();
    expect(q10?.irrigation_delay_days).toBe(2);
  });

  it("passes 30 additional realistic farmer questions (40 total) across EN, TA, and unreviewed languages", () => {
    const additionalCases: Array<{
      q: string;
      ctx?: FarmerContext;
      check: (ans: string) => void;
    }> = [
      // Weather-bound irrigation & spray (1-6)
      { q: "Should I irrigate today?", ctx: WET_CTX, check: (a) => { expect(a).toContain("22.4 mm"); expect(a).toContain("Delay"); } },
      { q: "Can I spray today?", ctx: WET_CTX, check: (a) => { expect(a).toContain("22.4 mm"); expect(a).toContain("Hold spraying"); } },
      { q: "நான் இன்று பாசனம் செய்யலாமா?", ctx: DRY_CTX, check: (a) => { expect(a).toMatch(/[\u0B80-\u0BFF]/); expect(a).toContain("0.1"); } },
      { q: "தண்ணீர் பாய்ச்சலாமா?", ctx: WET_CTX, check: (a) => { expect(a).toMatch(/[\u0B80-\u0BFF]/); expect(a).toContain("22.4"); } },
      { q: "When is the next irrigation?", ctx: { ...DRY_CTX, soilMoisture: 35 }, check: (a) => expect(a).toContain("Safe to irrigate lightly") },
      { q: "காற்று அதிகமாக உள்ளது மருந்து தெளிக்கலாமா?", ctx: WET_CTX, check: (a) => expect(a).toMatch(/[\u0B80-\u0BFF]/) },

      // Fertilizer doses withheld UNVERIFIED (7-10)
      { q: "Why is my crop turning yellow?", ctx: DRY_CTX, check: (a) => { expect(a).toContain("UNVERIFIED"); expect(a).not.toMatch(/20-25 kg\/acre|0\.5% Zinc/i); } },
      { q: "இலைகள் ஏன் மஞ்சள் நிறமாகின்றன?", ctx: { ...DRY_CTX, language: "Tamil" }, check: (a) => { expect(a).toContain("UNVERIFIED"); expect(a).not.toMatch(/20-25 கிலோ|0\.5%/); } },
      { q: "How much urea for yellowing leaves?", ctx: DRY_CTX, check: (a) => expect(a).not.toMatch(/20-25 kg\/acre/i) },
      { q: "Why are paddy leaves pale yellow?", ctx: DRY_CTX, check: (a) => expect(a).toContain("Leaf Yellowing") },

      // Honest fallback for uncovered questions (11-22)
      { q: "What is today's tomato mandi price?", ctx: DRY_CTX, check: (a) => expect(a).toBe(UNVERIFIED_FALLBACK_EN) },
      { q: "Today market rate for onion?", ctx: DRY_CTX, check: (a) => expect(a).toBe(UNVERIFIED_FALLBACK_EN) },
      { q: "இன்று தக்காளி விலை என்ன?", ctx: DRY_CTX, check: (a) => expect(a).toBe(UNVERIFIED_FALLBACK_TA) },
      { q: "How to repair my borewell motor?", ctx: DRY_CTX, check: (a) => expect(a).toBe(UNVERIFIED_FALLBACK_EN) },
      { q: "Where to apply for PM-KISAN loan?", ctx: DRY_CTX, check: (a) => expect(a).toBe(UNVERIFIED_FALLBACK_EN) },
      { q: "டிராக்டர் வாடகை எவ்வளவு?", ctx: DRY_CTX, check: (a) => expect(a).toBe(UNVERIFIED_FALLBACK_TA) },
      { q: "Can I get crop insurance claim today?", ctx: DRY_CTX, check: (a) => expect(a).toBe(UNVERIFIED_FALLBACK_EN) },
      { q: "Which seed variety for 2027 samba?", ctx: DRY_CTX, check: (a) => expect(a).toBe(UNVERIFIED_FALLBACK_EN) },
      { q: "How much subsidy for drip pipe today?", ctx: DRY_CTX, check: (a) => expect(a).toBe(UNVERIFIED_FALLBACK_EN) },
      { q: "இன்று வங்கி கடன் கிடைக்குமா?", ctx: DRY_CTX, check: (a) => expect(a).toBe(UNVERIFIED_FALLBACK_TA) },
      { q: "Best fodder for dairy cows?", ctx: DRY_CTX, check: (a) => expect(a).toBe(UNVERIFIED_FALLBACK_EN) },
      { q: "How to test soil pH at home?", ctx: DRY_CTX, check: (a) => expect(a).toBe(UNVERIFIED_FALLBACK_EN) },

      // Curated KB disease & safety queries (23-27)
      { q: "How to manage bacterial blight in paddy?", ctx: DRY_CTX, check: (a) => { expect(a).toContain("Bacterial Leaf Blight"); expect(hasChemicalProductOrDose(a)).toBe(false); } },
      { q: "How to control tomato early blight?", ctx: DRY_CTX, check: (a) => { expect(a).toContain("Tomato Blight"); expect(hasChemicalProductOrDose(a)).toBe(false); } },
      { q: "நெல் குலை நோய் தடுப்பு முறை என்ன?", ctx: DRY_CTX, check: (a) => { expect(a).toMatch(/[\u0B80-\u0BFF]/); expect(hasChemicalProductOrDose(a)).toBe(false); } },
      { q: "தக்காளி கருகல் நோய் கட்டுப்பாடு", ctx: DRY_CTX, check: (a) => { expect(a).toMatch(/[\u0B80-\u0BFF]/); expect(hasChemicalProductOrDose(a)).toBe(false); } },
      { q: "What are safe spraying rules?", ctx: DRY_CTX, check: (a) => expect(a).toContain("Wind Limit") },

      // Unreviewed language handling (28-30): English + unreviewed safety notice
      { q: "Why should I delay irrigation?", ctx: { ...WET_CTX, language: "Hindi" }, check: (a) => { expect(a).toContain(UNVERIFIED_SAFETY_NOTICE); expect(a).toContain("22.4 mm"); } },
      { q: "How to manage rice blast?", ctx: { ...DRY_CTX, language: "Telugu" }, check: (a) => { expect(a).toContain(UNVERIFIED_SAFETY_NOTICE); expect(hasChemicalProductOrDose(a)).toBe(false); } },
      { q: "What is the price of paddy today?", ctx: { ...DRY_CTX, language: "Urdu" }, check: (a) => { expect(a).toContain(UNVERIFIED_SAFETY_NOTICE); expect(a).toContain(UNVERIFIED_FALLBACK_EN); } },
    ];

    expect(additionalCases.length).toBe(30);
    for (const tc of additionalCases) {
      const ans = generateContextualResponse(tc.q, tc.ctx || DRY_CTX);
      tc.check(ans);
    }
  });
});
