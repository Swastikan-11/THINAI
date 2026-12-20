import React, { useMemo, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  ReferenceLine,
} from "recharts";
import { CheckCircle2, AlertTriangle, Eye, Sliders } from "lucide-react";
import type { AgriTwinFarmV2 } from "../../services/agriTwinGeometry";
import {
  buildPresetScenarioV2,
  optimizeStrategiesV2,
  runMonteCarloV2,
  McSummaryV2,
  StrategyCandidateV2,
} from "../../services/agriTwinSimV2";
import { AppLanguage, getLanguageOption } from "../../services/i18n";

export function roundInr100(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount / 100) * 100;
}

export function formatInr100(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(roundInr100(amount));
}

export function classifyRiskLevel(
  failureProb: number,
  cvarInrHa: number
): { level: "Low" | "Medium" | "High"; rule: string; cls: string } {
  if (failureProb >= 0.2 || cvarInrHa >= 15000) {
    return {
      level: "High",
      rule: "failure prob >= 20% OR bad-year loss >= ₹15,000/ha",
      cls: "bg-rose-100 text-rose-900 border-rose-300",
    };
  }
  if (failureProb >= 0.05 || cvarInrHa >= 7000) {
    return {
      level: "Medium",
      rule: "failure prob 5–20% OR bad-year loss ₹7,000–₹15,000/ha",
      cls: "bg-amber-100 text-amber-950 border-amber-300",
    };
  }
  return {
    level: "Low",
    rule: "failure prob < 5% AND bad-year loss < ₹7,000/ha",
    cls: "bg-emerald-100 text-emerald-950 border-emerald-300",
  };
}

export interface HistogramBinV2 {
  label: string;
  count: number;
  low: number;
  high: number;
}

export function buildHistogramBinsV2(losses: number[], binCount = 6): HistogramBinV2[] {
  if (!losses.length) return [];
  const minRaw = Math.min(...losses);
  const maxRaw = Math.max(...losses);
  const min = Math.floor(minRaw / 100) * 100;
  const rawMax = Math.ceil(maxRaw / 100) * 100;
  const minSpan = Math.max(binCount * 100, rawMax - min);
  const step = Math.max(100, Math.ceil(minSpan / binCount / 100) * 100);
  const bins: HistogramBinV2[] = [];

  for (let i = 0; i < binCount; i++) {
    const low = min + i * step;
    const high = low + step;
    const count = losses.filter((v) => (i === binCount - 1 ? v >= low && v <= Math.max(high, maxRaw) : v >= low && v < high)).length;
    bins.push({
      label: `${Math.round(low / 100) / 10}k–${Math.round(high / 100) / 10}k`,
      count,
      low,
      high,
    });
  }
  return bins;
}

interface AgriTwinRiskCompareV2Props {
  farm: AgriTwinFarmV2;
  language: AppLanguage;
  forecastFetchedAt?: string;
  onSelectStrategy?: (strategy: StrategyCandidateV2) => void;
}

export function AgriTwinRiskCompareV2({
  farm,
  language,
  forecastFetchedAt,
  onSelectStrategy,
}: AgriTwinRiskCompareV2Props) {
  const isTa = language === "Tamil";
  const isRtl = getLanguageOption(language).rtl;
  const [expertMode, setExpertMode] = useState(false);
  const [selectedStrategyId, setSelectedStrategyId] = useState<string | null>(null);
  const [activeScenarioId, setActiveScenarioId] = useState<string>("normal");

  const seed = 42;
  const nScenarios = 1000;
  const lambdaCvar = 0.5;
  const muWater = 15;
  const alpha = 0.9;
  const forecastLabel = forecastFetchedAt || "Default sample weather (offline)";

  const comparedScenarios: McSummaryV2[] = useMemo(() => {
    return [
      runMonteCarloV2(farm, buildPresetScenarioV2("normal", 7), nScenarios, alpha, seed),
      runMonteCarloV2(farm, buildPresetScenarioV2("drought", 7), nScenarios, alpha, seed),
      runMonteCarloV2(farm, buildPresetScenarioV2("excess_rain", 7), nScenarios, alpha, seed),
    ];
  }, [farm]);

  const optResult = useMemo(() => {
    return optimizeStrategiesV2(farm, {
      horizonDays: 7,
      waterBudgetMm: farm.waterBudgetMm || 60,
      lambdaCvar,
      muWater,
      alpha,
      rainMultiplier: activeScenarioId === "drought" ? 0.2 : activeScenarioId === "excess_rain" ? 2.2 : 1.0,
      tempDeltaC: activeScenarioId === "drought" ? 3.0 : activeScenarioId === "excess_rain" ? -1.0 : 0,
      nScenarios,
      seed,
    });
  }, [farm, activeScenarioId]);

  const activeStrategy: StrategyCandidateV2 =
    optResult.candidates.find((c) => c.scenarioId === selectedStrategyId) || optResult.best;

  const bins = useMemo(
    () => buildHistogramBinsV2(activeStrategy.lossDistribution, 6),
    [activeStrategy]
  );

  const handlePickStrategy = (s: StrategyCandidateV2) => {
    setSelectedStrategyId(s.scenarioId);
    onSelectStrategy?.(s);
  };

  return (
    <section
      dir={isRtl ? "rtl" : "ltr"}
      data-testid="agri-twin-risk-compare-v2"
      className="bg-white rounded-2xl border border-emerald-900/15 p-4 shadow-xs space-y-4"
    >
      {/* Header + Single Farmer / Expert Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-extrabold text-gray-900">
            {isTa ? "இடர் பகுப்பாய்வு & ஒப்பீடு" : "Risk Analysis & Scenario Comparison"}
          </h2>
          <p className="text-sm text-gray-600">
            MODEL ESTIMATE • {forecastLabel}
          </p>
        </div>
        <button
          type="button"
          data-testid="view-mode-toggle"
          onClick={() => setExpertMode((v) => !v)}
          className="min-h-[44px] px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold flex items-center gap-1.5 cursor-pointer"
        >
          {expertMode ? <Eye size={15} /> : <Sliders size={15} />}
          <span>{expertMode ? (isTa ? "விவசாயி பார்வை" : "Farmer view") : (isTa ? "நிபுணர் பார்வை" : "Expert view")}</span>
        </button>
      </div>

      {/* 1. Side-by-side 3-Scenario Comparison */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {comparedScenarios.map((sc) => {
          const risk = classifyRiskLevel(sc.failureProb, sc.cvarLossInrHa);
          const selected = activeScenarioId === sc.scenarioId;
          return (
            <button
              key={sc.scenarioId}
              type="button"
              onClick={() => setActiveScenarioId(sc.scenarioId)}
              aria-pressed={selected}
              className={`text-left p-3 rounded-2xl border-2 space-y-1.5 transition-all cursor-pointer ${
                selected ? "border-emerald-700 bg-emerald-50/70" : "border-gray-200 bg-slate-50 hover:bg-slate-100"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-sm font-extrabold text-gray-900">{sc.scenarioName}</span>
                <span className={`text-sm font-bold px-2 py-0.5 rounded-full border ${risk.cls}`}>
                  {risk.level}
                </span>
              </div>
              <div className="text-sm text-gray-800">
                {isTa ? "விளைச்சல் குறியீடு" : "Yield index"}: <strong>{sc.yieldIndexPct}%</strong>
              </div>
              <div className="text-sm text-gray-800">
                {isTa ? "பயன்படுத்திய நீர்" : "Water used"}: <strong>{sc.waterUsedMm.toFixed(1)} mm</strong>
              </div>
              <div className="text-sm text-gray-800">
                {isTa ? "அழுத்த நாட்கள்" : "Stress days"}: <strong>{sc.stressDaysMean.toFixed(1)}</strong>
              </div>
              <div className="text-sm text-gray-800">
                {expertMode ? "CVaR@90%" : (isTa ? "மோசமான ஆண்டு இழப்பு (10-ல் 1)" : "Bad-year loss (1 in 10)")}:{" "}
                <strong>{formatInr100(sc.cvarLossInrHa)}/ha</strong>
              </div>
              <div className="text-sm text-gray-600">{risk.rule}</div>
            </button>
          );
        })}
      </div>

      {/* 2. Strategy Cards (No clipped table on phones) */}
      <div className="space-y-2">
        <h3 className="text-sm font-extrabold text-gray-900 uppercase tracking-wide">
          {isTa ? "திட்ட விருப்பங்கள்" : "Strategy Options"} (Budget: {optResult.waterBudgetMm} mm)
        </h3>
        <div className="grid grid-cols-1 gap-2">
          {optResult.candidates.map((c) => {
            const isBest = c.scenarioId === optResult.best.scenarioId;
            const isSelected = c.scenarioId === activeStrategy.scenarioId;
            return (
              <button
                key={c.scenarioId}
                type="button"
                onClick={() => handlePickStrategy(c)}
                className={`w-full text-left p-3 rounded-2xl border-2 space-y-1 transition-all cursor-pointer ${
                  isSelected ? "border-emerald-700 bg-emerald-50/60" : "border-gray-200 bg-white hover:bg-slate-50"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-gray-900 flex items-center gap-1.5">
                    {isBest && <CheckCircle2 size={16} className="text-emerald-700 shrink-0" />}
                    {c.overBudget && <AlertTriangle size={16} className="text-amber-700 shrink-0" />}
                    {c.scenarioName}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {isBest && (
                      <span className="text-sm font-bold px-2 py-0.5 rounded-full bg-emerald-700 text-white">
                        {isTa ? "பரிந்துரை" : "Recommended"}
                      </span>
                    )}
                    {c.overBudget && (
                      <span className="text-sm font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-950 border border-amber-300">
                        {isTa ? "வரம்புக்கு மேல்" : "Over budget"}
                      </span>
                    )}
                  </div>
                </div>
                <p className="text-sm text-gray-600">{c.description}</p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-800 pt-1">
                  <span>Water: <strong>{c.waterUsedMm.toFixed(1)} mm</strong></span>
                  {!expertMode ? (
                    <>
                      <span>{isTa ? "மோசமான ஆண்டு இழப்பு (10-ல் 1)" : "Bad-year loss (1 year in 10)"}: <strong>{formatInr100(c.cvarLossInrHa)}</strong></span>
                      <span>{isTa ? "சாத்தியமான வரம்பு" : "Likely range"}: <strong>{formatInr100(c.p5LossInrHa)}–{formatInr100(c.p95LossInrHa)}</strong></span>
                      <span>{isTa ? "பயிர் அழுத்த வாய்ப்பு" : "Chance of crop stress"}: <strong>{Math.round(c.failureProb * 100)}%</strong></span>
                    </>
                  ) : (
                    <>
                      <span>E[L]: <strong>{formatInr100(c.expectedLossInrHa)} ± {formatInr100(c.expectedLossSe)}</strong></span>
                      <span>CVaR@90%: <strong>{formatInr100(c.cvarLossInrHa)} ± {formatInr100(c.cvarSe)}</strong></span>
                      <span>Obj: <strong>{Math.round(c.objectiveScore)}</strong></span>
                      <span>seed={c.seed} • N={c.nScenarios}</span>
                    </>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Accessible Histogram Bound to Selected Strategy */}
      <div className="rounded-2xl border border-gray-200 p-3 space-y-2 bg-slate-50">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-gray-900">
            {activeStrategy.scenarioName} — {expertMode ? "Loss Distribution (CVaR@90%)" : (isTa ? "இழப்பு பரவல் (10-ல் 1 மோசமான ஆண்டு)" : "Loss Range (1-in-10 Bad Year)")}
          </h3>
          <span className="text-sm font-semibold text-amber-900 bg-amber-100 px-2 py-0.5 rounded-full">
            MODEL ESTIMATE • N={activeStrategy.nScenarios} • seed={activeStrategy.seed}
          </span>
        </div>

        <p className="text-sm text-gray-700" data-testid="histogram-sr-summary">
          Median loss: <strong>{formatInr100(activeStrategy.medianLossInrHa)}/ha</strong> • 1-in-10 bad-year loss:{" "}
          <strong>{formatInr100(activeStrategy.cvarLossInrHa)}/ha</strong> • Likely range:{" "}
          <strong>{formatInr100(activeStrategy.p5LossInrHa)}–{formatInr100(activeStrategy.p95LossInrHa)}/ha</strong>.
        </p>

        <div className="h-52 w-full" aria-hidden="true">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={bins} margin={{ top: 10, right: 12, left: 4, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 12 }} interval={0} angle={-15} textAnchor="end" />
              <YAxis tick={{ fontSize: 12 }} width={36} />
              <Tooltip />
              <Bar dataKey="count" fill="#15803d" radius={[6, 6, 0, 0]} />
              <ReferenceLine x={bins[Math.floor(bins.length / 2)]?.label} stroke="#0f172a" strokeDasharray="4 4" label={{ value: "Median", position: "top", fontSize: 11 }} />
              <ReferenceLine x={bins[bins.length - 1]?.label} stroke="#b91c1c" strokeDasharray="4 4" label={{ value: "1-in-10", position: "top", fontSize: 11 }} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
}
