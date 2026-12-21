import React, { useMemo, useState } from "react";
import { CheckCircle2, HelpCircle, Share2, Bell, AlertTriangle, ChevronDown, ChevronUp } from "lucide-react";
import type { AgriTwinFarmV2 } from "../../services/agriTwinGeometry";
import { optimizeStrategiesV2 } from "../../services/agriTwinSimV2";
import {
  buildStructuredRecommendationV2,
  saveOfflineReminderV2,
  shareRecommendationV2,
} from "../../services/agriTwinRecommendationV2";
import { getAreaUnit } from "../../services/farmerUXService";
import type { AppLanguage } from "../../services/i18n";

interface Props {
  farm: AgriTwinFarmV2;
  language: AppLanguage;
  forecastSourceLabel?: string;
}

export function AgriTwinRecommendationCardV2({ farm, language, forecastSourceLabel }: Props) {
  const isTa = language === "Tamil";
  const [showWhy, setShowWhy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const rec = useMemo(() => {
    const opt = optimizeStrategiesV2(farm, {
      horizonDays: 7,
      waterBudgetMm: farm.waterBudgetMm || 60,
      lambdaCvar: 0.5,
      muWater: 15,
      alpha: 0.9,
      nScenarios: 1000,
      seed: 42,
    });
    return buildStructuredRecommendationV2({
      farm,
      opt,
      areaUnit: getAreaUnit(),
      forecastSourceLabel,
      isTa,
    });
  }, [farm, forecastSourceLabel, isTa]);

  const handleShare = async () => {
    const res = await shareRecommendationV2(rec);
    setStatusMsg(
      res === "shared"
        ? "Plan shared."
        : res === "copied"
        ? "Plan copied to clipboard."
        : "Share unavailable on this device."
    );
    setTimeout(() => setStatusMsg(null), 3000);
  };

  const handleReminder = () => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split("T")[0];
    saveOfflineReminderV2(farm.id, rec.what, `${tomorrow} 07:00`);
    setStatusMsg(`Offline reminder saved for ${tomorrow} 07:00 (native OS alarm requires @capacitor/local-notifications).`);
    setTimeout(() => setStatusMsg(null), 4000);
  };

  return (
    <section
      data-testid="agri-twin-rec-v2"
      aria-label="Structured Recommendation"
      className="bg-white rounded-2xl border-2 border-emerald-800/20 p-4 shadow-xs space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CheckCircle2 size={20} className="text-emerald-700 shrink-0" />
          <h2 className="text-base font-extrabold text-gray-900">
            {isTa ? "பரிந்துரைக்கப்பட்ட திட்டம்" : "Recommended Action Plan"}
          </h2>
        </div>
        <span
          className={`text-sm font-bold px-2.5 py-0.5 rounded-full border ${
            rec.confidence === "Low"
              ? "bg-amber-100 text-amber-950 border-amber-300"
              : "bg-emerald-100 text-emerald-900 border-emerald-300"
          }`}
        >
          Confidence: {rec.confidence}
        </span>
      </div>

      <div className="space-y-2 text-sm text-gray-800">
        <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
          <div className="font-extrabold text-emerald-950">WHAT</div>
          <div className="mt-0.5">{rec.what}</div>
        </div>
        <div className="p-2.5 rounded-xl bg-slate-50 border border-gray-200">
          <div className="font-extrabold text-gray-900">WHY</div>
          <div className="mt-0.5">{rec.why}</div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="p-2.5 rounded-xl bg-slate-50 border border-gray-200">
            <div className="font-extrabold text-gray-900">WHEN</div>
            <div className="mt-0.5">{rec.when}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 border border-gray-200">
            <div className="font-extrabold text-gray-900">CONFIDENCE</div>
            <div className="mt-0.5">
              <strong>{rec.confidence}</strong> — {rec.confidenceReason}
            </div>
          </div>
        </div>
        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200">
          <div className="font-extrabold text-rose-950">RISK IF NOT DONE</div>
          <div className="mt-0.5">{rec.riskIfNotDone}</div>
        </div>
        <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200">
          <div className="font-extrabold text-sky-950">EXPECTED BENEFIT</div>
          <div className="mt-0.5">{rec.expectedBenefit}</div>
        </div>
      </div>

      {rec.officerReferralNote && (
        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-sm flex items-start gap-2">
          <AlertTriangle size={18} className="shrink-0 mt-0.5" />
          <span>{rec.officerReferralNote}</span>
        </div>
      )}

      <p className="text-sm text-gray-600 font-semibold">{rec.assumedParametersNotice}</p>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setShowWhy((v) => !v)}
          className="min-h-[44px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-gray-900 text-sm font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <HelpCircle size={16} />
          <span>Why this plan?</span>
          {showWhy ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
        <button
          type="button"
          onClick={handleShare}
          className="min-h-[44px] px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <Share2 size={16} />
          <span>Share</span>
        </button>
        <button
          type="button"
          onClick={handleReminder}
          className="min-h-[44px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <Bell size={16} />
          <span>Remind me</span>
        </button>
      </div>

      {showWhy && (
        <ul className="list-disc pl-5 space-y-1 text-sm text-gray-800 bg-slate-50 p-3 rounded-xl border border-gray-200">
          {rec.whyThisPlan.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      )}

      {statusMsg && (
        <div role="status" className="p-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm font-semibold">
          {statusMsg}
        </div>
      )}
    </section>
  );
}
