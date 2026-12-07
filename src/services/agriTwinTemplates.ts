/**
 * Deterministic Template Builder & en-IN Formatting Helpers for Agri Twin.
 * Builds plain-language Answer Card text strictly from computed numbers (never an LLM).
 */

import { InterventionCandidate, OptimizeResponse, ZoneState } from "./agriTwinService";
import { getLanguageReviewStatus, UNVERIFIED_SAFETY_NOTICE } from "./languageSafetyService";

export function formatInrEnIn(amount: number): string {
  const rounded = Math.round(amount / 100) * 100;
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(rounded);
  } catch {
    return `₹${rounded.toLocaleString("en-IN")}`;
  }
}

export function formatNumEnIn(val: number, maxFractionDigits = 1): string {
  try {
    return new Intl.NumberFormat("en-IN", {
      maximumFractionDigits: maxFractionDigits,
    }).format(val);
  } catch {
    return val.toFixed(maxFractionDigits);
  }
}

export interface AnswerCardData {
  actionText: string;
  reasonText: string;
  confidenceWord: "High" | "Medium" | "Low";
  confidenceLabel: string;
  whyDetails: string[];
  languageNotice: string | null;
}

export function buildAnswerCard(
  opt: OptimizeResponse,
  zones: ZoneState[],
  rainfallMultiplier: number,
  delayDays: number,
  language: string
): AnswerCardData {
  const best: InterventionCandidate = opt.best_intervention;
  const driestZone = [...zones].sort((a, b) => a.moisture - b.moisture)[0];
  const whereText = driestZone ? `${driestZone.name} (${driestZone.soil_type})` : "driest zones";
  const waterStr = formatNumEnIn(best.water_used_mm, 0);
  const whenText =
    best.irrigation_delay_days > 0
      ? `in ${best.irrigation_delay_days} days`
      : "starting today (split over Day 1 & Day 4)";

  const failProb = best.crop_failure_prob;
  const seRatio = best.expected_loss_se ? best.expected_loss_se / Math.max(1, best.expected_loss_inr_ha) : 0.05;
  const confidenceWord: "High" | "Medium" | "Low" =
    failProb <= 0.05 && seRatio < 0.06 ? "High" : failProb <= 0.25 ? "Medium" : "Low";

  const langStatus = getLanguageReviewStatus(language);
  const isTa = langStatus.languageCode === "ta";
  const languageNotice = langStatus.safetyContentVerified ? null : UNVERIFIED_SAFETY_NOTICE;

  if (isTa) {
    const confTa = confidenceWord === "High" ? "அதிகம்" : confidenceWord === "Medium" ? "நடுத்தரம்" : "குறைவு";
    const actionText = `வறண்ட பகுதிகளில் (${whereText}) ${waterStr} மி.மீ அளவு நீர் பாய்ச்சவும் (${best.irrigation_delay_days > 0 ? `${best.irrigation_delay_days} நாட்கள் கழித்து` : "இன்று முதல்"}).`;
    const reasonText =
      rainfallMultiplier < 0.8
        ? `மழை குறைவாக (${formatNumEnIn(rainfallMultiplier, 1)}×) கணிக்கப்பட்டுள்ளதால் வறண்ட மண் பகுதிகளில் பயிர் அழுத்தம் அதிகரிக்கும்.`
        : delayDays > 0
        ? `${delayDays} நாட்கள் பாசன தாமதம் காரணமாக ${whereText} பகுதியில் ஈரப்பதம் குறையும்.`
        : `${whereText} பகுதியில் ஈரப்பதம் குறைவாக உள்ளதால் இலக்கு பாசனம் தேவை.`;
    return {
      actionText,
      reasonText,
      confidenceWord,
      confidenceLabel: `நம்பகத்தன்மை: ${confTa}`,
      whyDetails: [
        `எதிர்பார்க்கப்படும் இழப்பு (மாதிரி): ${formatInrEnIn(best.expected_loss_inr_ha)}/ஹெக்டேர்`,
        `10 ஆண்டுகளில் 1 மோசமான ஆண்டு இழப்பு: ${formatInrEnIn(best.cvar_loss_inr_ha)}/ஹெக்டேர்`,
        `சேமிக்கப்பட்ட நீர்: ${formatNumEnIn(opt.water_saved_vs_baseline_mm, 1)} மி.மீ`,
      ],
      languageNotice: null,
    };
  }

  const actionText = `Irrigate ${whereText} and drier cells with ${waterStr} mm total water, ${whenText}.`;
  const reasonText =
    rainfallMultiplier < 0.8
      ? `Low rainfall (${formatNumEnIn(rainfallMultiplier, 1)}×) increases stress risk in ${whereText}.`
      : rainfallMultiplier > 1.2
      ? `Higher rainfall (${formatNumEnIn(rainfallMultiplier, 1)}×) reduces irrigation need and saves ${formatNumEnIn(opt.water_saved_vs_baseline_mm, 0)} mm.`
      : delayDays > 0
      ? `A ${delayDays}-day irrigation delay leaves ${whereText} below critical moisture.`
      : `${whereText} has the lowest starting moisture in the 4×4 field grid.`;

  return {
    actionText,
    reasonText,
    confidenceWord,
    confidenceLabel: `Confidence: ${confidenceWord}`,
    whyDetails: [
      `Plan: ${best.name}`,
      `Typical simulated loss: ${formatInrEnIn(best.expected_loss_inr_ha)}/ha`,
      `Bad-year loss (1 year in 10): ${formatInrEnIn(best.cvar_loss_inr_ha)}/ha`,
      `Water saved vs. fixed schedule: ${formatNumEnIn(opt.water_saved_vs_baseline_mm, 1)} mm`,
    ],
    languageNotice,
  };
}
