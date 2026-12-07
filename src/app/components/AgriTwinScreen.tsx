import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  ArrowLeft,
  Layers,
  Sparkles,
  RefreshCw,
  Sliders,
  CheckCircle2,
  Activity,
  Info,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Play,
  Bell,
  Share2,
  Compass,
} from "lucide-react";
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
import {
  agriTwinClient,
  FarmGridResponse,
  ZoneState,
  PredictResponse,
  SimulateResponse,
  RiskResponse,
  OptimizeResponse,
  ScenarioInput,
  InterventionCandidate,
  applyKalmanSpatialReading,
  saveAgriTwinRunToDexie,
  computeValueOfInformationZone,
} from "../../services/agriTwinService";
import {
  buildAnswerCard,
  buildWhyThisPlanExplainer,
  formatInrEnIn,
  formatNumEnIn,
} from "../../services/agriTwinTemplates";
import {
  scheduleIrrigationReminder,
  shareScenarioWithOfficer,
} from "../../services/agriTwinReminders";
import { getLanguageOption, AppLanguage } from "../../services/i18n";
import { AgriTwin3DCanvas, HeatmapMode } from "./AgriTwin3DCanvas";
import { AGRI_TWIN_CROPS } from "../../services/agriTwinMcEngine";

export interface AgriTwinScreenProps {
  onBack: () => void;
  language?: string;
  initialScenario?: Partial<ScenarioInput> | null;
  showToast?: (msg: string, type?: "success" | "error" | "info" | "warning") => void;
}

export function resolveSelectedStrategy(
  optResult: OptimizeResponse | null,
  selectedStrategyName: string | null
): InterventionCandidate | null {
  if (!optResult) return null;
  if (selectedStrategyName) {
    const found = optResult.candidates.find((c) => c.name === selectedStrategyName);
    if (found) return found;
  }
  return optResult.best_intervention;
}

interface ScenarioPreset {
  id: string;
  label: string;
  labelTa: string;
  delayDays: number;
  rainMult: number;
  waterBudget: number;
  irrigMm: number;
}

const SCENARIO_PRESETS: ScenarioPreset[] = [
  { id: "normal", label: "Normal week", labelTa: "இயல்பான வாரம்", delayDays: 0, rainMult: 1.0, waterBudget: 60, irrigMm: 28 },
  { id: "no-rain", label: "No rain this week", labelTa: "இந்த வாரம் மழை இல்லை", delayDays: 0, rainMult: 0.0, waterBudget: 60, irrigMm: 28 },
  { id: "heavy-rain", label: "Heavy rain", labelTa: "கனமழை", delayDays: 0, rainMult: 1.5, waterBudget: 60, irrigMm: 28 },
  { id: "release-delayed", label: "Water release delayed", labelTa: "நீர் திறப்பு தாமதம்", delayDays: 3, rainMult: 1.0, waterBudget: 50, irrigMm: 28 },
  { id: "late-2d", label: "Irrigate 2 days late", labelTa: "2 நாள் தாமதப் பாசனம்", delayDays: 2, rainMult: 1.0, waterBudget: 60, irrigMm: 28 },
  { id: "water-limited", label: "Water limited", labelTa: "குறைந்த நீர் இருப்பு", delayDays: 0, rainMult: 1.0, waterBudget: 35, irrigMm: 20 },
  { id: "canal-release", label: "Canal / Tank Release", labelTa: "கால்வாய் / ஏரி நீர் திறப்பு", delayDays: 1, rainMult: 1.0, waterBudget: 75, irrigMm: 38 },
];

export function AgriTwinScreen({
  onBack,
  language = "English",
  initialScenario,
  showToast,
}: AgriTwinScreenProps) {
  const isTa = language === "Tamil";
  const langOpt = getLanguageOption((language as AppLanguage) || "English");
  const isRtl = langOpt.rtl;

  const [viewMode, setViewMode] = useState<"farmer" | "expert">("farmer");
  const [farm, setFarm] = useState<FarmGridResponse | null>(null);
  const [selectedZoneId, setSelectedZoneId] = useState<string>("zone-0-0");
  const [heatmapMode, setHeatmapMode] = useState<HeatmapMode>("moisture");
  const [showCrossSection, setShowCrossSection] = useState<boolean>(true);
  const [whyOpen, setWhyOpen] = useState<boolean>(false);
  const [advancedOpen, setAdvancedOpen] = useState<boolean>(false);
  const [compareOpen, setCompareOpen] = useState<boolean>(false);
  const [formulaTooltipOpen, setFormulaTooltipOpen] = useState<boolean>(false);
  const [reminderStatus, setReminderStatus] = useState<string | null>(null);
  const [officerConsent, setOfficerConsent] = useState<boolean>(false);
  const [shareStatus, setShareStatus] = useState<string | null>(null);

  // Scenario Controls
  const [activePresetId, setActivePresetId] = useState<string>("normal");
  const [horizonDays, setHorizonDays] = useState<number>(initialScenario?.horizon_days ?? 7);
  const [delayDays, setDelayDays] = useState<number>(initialScenario?.irrigation_delay_days ?? 0);
  const [irrigMm, setIrrigMm] = useState<number>(initialScenario?.irrigation_mm_per_event ?? 28);
  const [rainMult, setRainMult] = useState<number>(initialScenario?.rainfall_multiplier ?? 1.0);
  const [fertN, setFertN] = useState<number>(initialScenario?.fertilizer_n_kg_ha ?? 0);
  const [cropOverride, setCropOverride] = useState<string>(initialScenario?.crop_override ?? "Paddy (Rice)");

  // Risk-Aware Optimizer Sliders
  const [lambdaCvar, setLambdaCvar] = useState<number>(0.5);
  const [muWater, setMuWater] = useState<number>(15);
  const [alpha, setAlpha] = useState<number>(0.9);
  const [waterBudget, setWaterBudget] = useState<number>(60);
  const [mcSeed] = useState<number>(42);
  const [nMonteCarlo] = useState<number>(1000);

  // Results
  const [predictions, setPredictions] = useState<PredictResponse | null>(null);
  const [simResult, setSimResult] = useState<SimulateResponse | null>(null);
  const [fallbackRisk, setFallbackRisk] = useState<RiskResponse | null>(null);
  const [optResult, setOptResult] = useState<OptimizeResponse | null>(null);
  const [selectedStrategyName, setSelectedStrategyName] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [runningSim, setRunningSim] = useState<boolean>(false);
  const [weatherProvenance, setWeatherProvenance] = useState<string>("DEFAULT/SAMPLE (Cached)");
  const [sensorMoistureInput, setSensorMoistureInput] = useState<string>("");
  const [readingUnit, setReadingUnit] = useState<"% vol" | "cm below surface">("% vol");
  const [readingLog, setReadingLog] = useState<
    Array<{ zoneId: string; value: number; unit: "% vol" | "cm below surface"; timestamp: string }>
  >([]);
  const [forecastDeltaBanner, setForecastDeltaBanner] = useState<string | null>(null);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasInitialized = useRef(false);

  useEffect(() => {
    if (initialScenario) {
      if (initialScenario.irrigation_delay_days !== undefined) setDelayDays(initialScenario.irrigation_delay_days);
      if (initialScenario.irrigation_mm_per_event !== undefined) setIrrigMm(initialScenario.irrigation_mm_per_event);
      if (initialScenario.rainfall_multiplier !== undefined) setRainMult(initialScenario.rainfall_multiplier);
      if (initialScenario.horizon_days !== undefined) setHorizonDays(initialScenario.horizon_days);
      if (initialScenario.fertilizer_n_kg_ha !== undefined) setFertN(initialScenario.fertilizer_n_kg_ha);
      if (initialScenario.crop_override) setCropOverride(initialScenario.crop_override);
    }
  }, [initialScenario]);

  const runAnalysis = async (
    zones: ZoneState[],
    overrideParams?: Partial<{
      delayDays: number;
      irrigMm: number;
      rainMult: number;
      waterBudget: number;
      horizonDays: number;
      fertN: number;
      cropOverride: string;
      lambdaCvar: number;
      muWater: number;
      alpha: number;
    }>,
    overrideReadings?: Array<{ zoneId: string; value: number; unit: "% vol" | "cm below surface"; timestamp: string }>
  ) => {
    const dDays = overrideParams?.delayDays ?? delayDays;
    const iMm = overrideParams?.irrigMm ?? irrigMm;
    const rMult = overrideParams?.rainMult ?? rainMult;
    const wBudget = overrideParams?.waterBudget ?? waterBudget;
    const hDays = overrideParams?.horizonDays ?? horizonDays;
    const fN = overrideParams?.fertN ?? fertN;
    const cOver = overrideParams?.cropOverride ?? cropOverride;
    const lam = overrideParams?.lambdaCvar ?? lambdaCvar;
    const mu = overrideParams?.muWater ?? muWater;
    const alp = overrideParams?.alpha ?? alpha;

    setRunningSim(true);
    try {
      const scenario: ScenarioInput = {
        name: dDays > 0 ? `Delay Irrigation ${dDays}d` : "Baseline Schedule",
        horizon_days: hDays,
        irrigation_delay_days: dDays,
        irrigation_mm_per_event: iMm,
        irrigation_interval_days: 3,
        rainfall_multiplier: rMult,
        fertilizer_n_kg_ha: fN,
        crop_override: cOver,
      };

      const [pred, sim, opt] = await Promise.all([
        agriTwinClient.predict(zones, 3),
        agriTwinClient.simulate(zones, scenario),
        agriTwinClient.optimize(zones, {
          horizon_days: scenario.horizon_days,
          water_budget_mm: wBudget,
          lambda_cvar: lam,
          mu_water: mu,
          alpha: alp,
          rainfall_multiplier: scenario.rainfall_multiplier,
          baseline_scenario: scenario,
          n_monte_carlo: nMonteCarlo,
          seed: mcSeed,
        }),
      ]);

      setPredictions(pred);
      setSimResult(sim);
      setOptResult(opt);
      setSelectedStrategyName(opt.best_intervention.name);

      try {
        await saveAgriTwinRunToDexie({
          farmId: farm?.farm_id || "farm-thinai-twin-01",
          scenarioInputs: {
            ...scenario,
            water_budget_mm: wBudget,
            lambda_cvar: lam,
            mu_water: mu,
            alpha: alp,
            n_monte_carlo: nMonteCarlo,
            seed: mcSeed,
          },
          userReadings: overrideReadings ?? readingLog,
          optResult: opt,
        });
      } catch {
        // Non-fatal if IndexedDB is unavailable in constrained environments
      }

      if (!opt.best_intervention.loss_distribution) {
        const r = await agriTwinClient.evaluateRisk(zones, scenario, alp, nMonteCarlo, mcSeed);
        setFallbackRisk(r);
      } else {
        setFallbackRisk(null);
      }
    } finally {
      setRunningSim(false);
    }
  };

  useEffect(() => {
    (async () => {
      setLoading(true);
      const f = await agriTwinClient.getFarm();
      setFarm(f);
      if (f.zones.length > 0) setSelectedZoneId(f.zones[0].zone_id);
      await runAnalysis(f.zones);
      setLoading(false);
      hasInitialized.current = true;
    })();
  }, []);

  // Debounced auto-re-run when scenario or risk controls change
  useEffect(() => {
    if (!hasInitialized.current || !farm) return;
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      runAnalysis(farm.zones);
    }, 450);
    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, [delayDays, irrigMm, rainMult, fertN, cropOverride, horizonDays, lambdaCvar, muWater, alpha, waterBudget]);

  const handleApplyPreset = (preset: ScenarioPreset) => {
    setActivePresetId(preset.id);
    setDelayDays(preset.delayDays);
    setRainMult(preset.rainMult);
    setWaterBudget(preset.waterBudget);
    setIrrigMm(preset.irrigMm);
  };

  const handleIngestWeather = async () => {
    const res = await agriTwinClient.ingestWeather();
    const timeStr = new Date(res.fetched_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    setWeatherProvenance(
      res.cached
        ? `DEFAULT/SAMPLE (Offline cached ${timeStr})`
        : `WEATHER FORECAST (Open-Meteo, ${timeStr})`
    );
    if (farm) await runAnalysis(farm.zones);
    showToast?.(
      res.cached ? "Using cached Open-Meteo weather data" : "Synced live Open-Meteo weather forecast",
      "info"
    );
  };

  const handleUpdateZoneMoisture = async () => {
    const val = parseFloat(sensorMoistureInput);
    if (!farm || isNaN(val)) {
      showToast?.("Enter a valid numeric reading", "warning");
      return;
    }
    if (readingUnit === "% vol" && (val < 5 || val > 60)) {
      showToast?.("Enter volumetric moisture between 5% and 60%", "warning");
      return;
    }
    if (readingUnit === "cm below surface" && (val < -5 || val > 25)) {
      showToast?.("Enter AWD pipe water level between -5 and 25 cm below surface", "warning");
      return;
    }
    const res = applyKalmanSpatialReading(farm.zones, selectedZoneId, val, readingUnit);
    const targetUpdated = res.updatedZones.find((z) => z.zone_id === selectedZoneId);
    await agriTwinClient.submitSensorReading(selectedZoneId, targetUpdated ? targetUpdated.moisture : 0.32);
    const nextLog = [...readingLog, res.readingRecord];
    setReadingLog(nextLog);
    setFarm({ ...farm, zones: res.updatedZones });
    setSensorMoistureInput("");
    setForecastDeltaBanner(
      `Your reading changed the forecast by ${res.forecastDeltaPct >= 0 ? "+" : ""}${res.forecastDeltaPct}% (${res.zonesAffected} zones updated)`
    );
    await runAnalysis(res.updatedZones, undefined, nextLog);
    showToast?.(
      `Updated ${selectedZoneId} (${val} ${readingUnit}) — forecast delta ${res.forecastDeltaPct >= 0 ? "+" : ""}${res.forecastDeltaPct}%`,
      "success"
    );
  };

  const selectedZone = useMemo(
    () => farm?.zones.find((z) => z.zone_id === selectedZoneId) || farm?.zones[0],
    [farm, selectedZoneId]
  );

  const selectedPrediction = useMemo(
    () => predictions?.predictions.find((p) => p.zone_id === selectedZoneId),
    [predictions, selectedZoneId]
  );

  const activeStrategy = useMemo(
    () => resolveSelectedStrategy(optResult, selectedStrategyName),
    [optResult, selectedStrategyName]
  );

  const answerCard = useMemo(() => {
    if (!optResult || !farm) return null;
    return buildAnswerCard(optResult, farm.zones, rainMult, delayDays, language);
  }, [optResult, farm, rainMult, delayDays, language]);

  const whyPlanExplainer = useMemo(() => {
    if (!optResult || !farm || !activeStrategy) return null;
    return buildWhyThisPlanExplainer(activeStrategy, optResult, farm.zones, waterBudget, language);
  }, [activeStrategy, optResult, farm, waterBudget, language]);

  const voiZone = useMemo(() => {
    if (!farm) return null;
    return computeValueOfInformationZone(farm.zones, predictions);
  }, [farm, predictions]);

  const activeDistribution = activeStrategy?.loss_distribution || fallbackRisk?.loss_distribution || [];

  // Readable ₹100-rounded bin edges, median & 1-in-10 bad-year markers
  const { histogramData, medianBinLabel, badYearBinLabel, medianVal, badYearVal } = useMemo(() => {
    if (activeDistribution.length === 0) {
      return { histogramData: [], medianBinLabel: "", badYearBinLabel: "", medianVal: 0, badYearVal: 0 };
    }
    const sorted = [...activeDistribution].sort((a, b) => a - b);
    const med = sorted[Math.floor(sorted.length * 0.5)];
    const bad = activeStrategy?.cvar_loss_inr_ha ?? sorted[Math.floor(sorted.length * 0.9)];

    const minL = Math.floor(Math.min(...sorted) / 100) * 100;
    const maxL = Math.ceil(Math.max(...sorted) / 100) * 100;
    const bins = 8;
    const rawStep = Math.max(100, (maxL - minL) / bins);
    const step = Math.max(100, Math.ceil(rawStep / 100) * 100);

    const rows = Array.from({ length: bins }, (_, i) => {
      const lo = minL + i * step;
      const hi = lo + step;
      return {
        lo,
        hi,
        rangeLabel: `${formatInrEnIn(lo)}–${formatInrEnIn(hi)}`,
        shortLabel: `${formatInrEnIn(lo)}`,
        count: 0,
      };
    });

    for (const l of sorted) {
      const idx = Math.min(bins - 1, Math.max(0, Math.floor((l - minL) / step)));
      rows[idx].count += 1;
    }

    const medIdx = Math.min(bins - 1, Math.max(0, Math.floor((med - minL) / step)));
    const badIdx = Math.min(bins - 1, Math.max(0, Math.floor((bad - minL) / step)));

    return {
      histogramData: rows,
      medianBinLabel: rows[medIdx]?.shortLabel || "",
      badYearBinLabel: rows[badIdx]?.shortLabel || "",
      medianVal: med,
      badYearVal: bad,
    };
  }, [activeDistribution, activeStrategy]);

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      className="flex flex-col h-full bg-[#F7FAF5] select-none text-gray-900 text-sm"
    >
      {/* Unified Header — clean single-row layout without awkward wrapping */}
      <div className="px-4 py-3.5 bg-gradient-to-br from-[#1B5E20] to-[#2E7D32] text-white rounded-b-3xl shadow-md shrink-0 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={onBack}
              aria-label="Back"
              className="min-w-[44px] min-h-[44px] rounded-full bg-white/15 hover:bg-white/25 active:scale-90 flex items-center justify-center transition-all cursor-pointer shrink-0"
            >
              <ArrowLeft size={20} />
            </button>
            <div className="min-w-0">
              <h1 className="font-bold text-base sm:text-lg tracking-tight leading-snug truncate">
                {isTa ? "அக்ரி டிஜிட்டல் ட்வின்" : "Agri Twin Farm"}
              </h1>
              <p className="text-xs text-emerald-100/90 truncate">
                {farm ? `${farm.farm_name} • Sample farm (not your field)` : "Loading farm..."}
              </p>
            </div>
          </div>

          <button
            onClick={handleIngestWeather}
            className="min-h-[44px] px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 whitespace-nowrap"
            title="Sync Open-Meteo Weather"
          >
            <RefreshCw size={14} className={runningSim ? "animate-spin" : ""} />
            <span>Open-Meteo</span>
          </button>
        </div>

        {/* Farmer View vs Expert View Mode Switcher */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="inline-flex rounded-xl bg-black/20 p-1">
            <button
              type="button"
              onClick={() => setViewMode("farmer")}
              className={`min-h-[44px] px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                viewMode === "farmer" ? "bg-white text-[#1B5E20] shadow-xs" : "text-white/85 hover:text-white"
              }`}
            >
              {isTa ? "விவசாயி பார்வை" : "Farmer view"}
            </button>
            <button
              type="button"
              onClick={() => setViewMode("expert")}
              className={`min-h-[44px] px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                viewMode === "expert" ? "bg-white text-[#1B5E20] shadow-xs" : "text-white/85 hover:text-white"
              }`}
            >
              {isTa ? "நிபுணர் பார்வை" : "Expert view"}
            </button>
          </div>
          <span className="text-[11px] text-emerald-100 truncate">{weatherProvenance}</span>
        </div>
      </div>

      {/* Main Scrollable Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 pb-24" style={{ scrollbarWidth: "none" }}>
        {loading || !farm ? (
          <div className="bg-white rounded-2xl border border-emerald-900/10 p-8 text-center text-sm text-gray-600">
            Initializing farm grid & running {formatNumEnIn(nMonteCarlo, 0)} scenarios...
          </div>
        ) : (
          <>
            {/* 1. PLAIN-LANGUAGE ANSWER CARD AT THE TOP */}
            {answerCard && (
              <section
                aria-label="Recommended farm action"
                className="bg-white rounded-2xl border-2 border-[#1B5E20]/25 p-4 shadow-xs space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[#1B5E20] shrink-0">
                      <CheckCircle2 size={20} />
                    </div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#1B5E20]">
                      {isTa ? "பரிந்துரைக்கப்பட்ட நடவடிக்கை" : "Next Best Action (SIMULATED)"}
                    </span>
                  </div>
                  <span
                    className={`text-xs font-bold px-3 py-1 rounded-full ${
                      answerCard.confidenceWord === "High"
                        ? "bg-emerald-100 text-[#1B5E20]"
                        : answerCard.confidenceWord === "Medium"
                        ? "bg-amber-100 text-amber-900"
                        : "bg-rose-100 text-rose-800"
                    }`}
                  >
                    {answerCard.confidenceLabel}
                  </span>
                </div>

                <p className="text-base sm:text-lg font-bold text-gray-900 leading-snug break-words">
                  {answerCard.actionText}
                </p>
                <p className="text-sm text-gray-700 leading-relaxed break-words">
                  {answerCard.reasonText}
                </p>

                {answerCard.languageNotice && (
                  <p className="text-xs bg-amber-50 border border-amber-200 text-amber-900 p-2.5 rounded-xl font-medium">
                    {answerCard.languageNotice}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setWhyOpen(!whyOpen)}
                    className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[#F7FAF5] hover:bg-emerald-50 border border-emerald-900/10 text-sm font-bold text-[#1B5E20] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <HelpCircle size={16} />
                    <span>{isTa ? "ஏன் இந்த திட்டம்?" : "Why this plan?"}</span>
                    {whyOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </button>
                  {optResult && (
                    <button
                      type="button"
                      onClick={async () => {
                        const best = optResult.best_intervention;
                        const rem = await scheduleIrrigationReminder({
                          strategyName: best.name,
                          waterMm: best.water_used_mm,
                          delayDays: best.irrigation_delay_days,
                          language,
                        });
                        setReminderStatus(`Reminder scheduled (${rem.channel}): ${rem.body}`);
                        showToast?.("Offline irrigation reminder scheduled", "success");
                      }}
                      className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[#F7FAF5] hover:bg-emerald-50 border border-emerald-900/10 text-sm font-semibold text-gray-800 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Bell size={15} className="text-[#1B5E20]" />
                      <span>{isTa ? "நினைவூட்டல் அமை" : "Remind me tomorrow"}</span>
                    </button>
                  )}
                </div>

                {reminderStatus && (
                  <div className="text-xs font-medium text-[#1B5E20] bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                    {reminderStatus}
                  </div>
                )}

                {whyOpen && (
                  <div className="bg-[#F7FAF5] rounded-xl p-3 border border-emerald-900/10 space-y-1.5 text-sm text-gray-800">
                    {whyPlanExplainer && (
                      <>
                        <div className="font-bold text-[#1B5E20]">{whyPlanExplainer.summary}</div>
                        {whyPlanExplainer.bullets.map((line, i) => (
                          <div key={`exp-${i}`} className="break-words">• {line}</div>
                        ))}
                      </>
                    )}
                    {!whyPlanExplainer &&
                      answerCard.whyDetails.map((line, i) => (
                        <div key={i} className="break-words">• {line}</div>
                      ))}
                  </div>
                )}
              </section>
            )}

            {/* 2. SCENARIO PRESETS + ADVANCED SLIDERS */}
            <section className="bg-white rounded-2xl border border-emerald-900/10 p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-gray-900">
                  {isTa ? "சூழ்நிலை தேர்வுகள் (What-If)" : "Test a Scenario"}
                </h2>
                {runningSim && (
                  <span className="text-xs font-semibold text-[#1B5E20]">Updating...</span>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {SCENARIO_PRESETS.map((p) => {
                  const isActive = activePresetId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleApplyPreset(p)}
                      className={`min-h-[44px] px-3.5 py-2 rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                        isActive
                          ? "bg-[#1B5E20] text-white border-[#1B5E20]"
                          : "bg-[#F7FAF5] text-gray-800 border-emerald-900/10 hover:bg-emerald-50"
                      }`}
                    >
                      {isTa ? p.labelTa : p.label}
                    </button>
                  );
                })}
              </div>

              {/* Collapsible Advanced Sliders */}
              <button
                type="button"
                onClick={() => setAdvancedOpen(!advancedOpen)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#F7FAF5] hover:bg-emerald-50 border border-emerald-900/10 text-sm font-bold text-gray-800 flex items-center justify-between cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Sliders size={16} className="text-[#1B5E20]" />
                  <span>{isTa ? "மேம்பட்ட அளவுருக்கள் (6 Sliders)" : "Advanced Controls"}</span>
                </span>
                {advancedOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </button>

              {advancedOpen && (
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                    <div className="bg-[#F7FAF5] p-3 rounded-xl border border-emerald-900/10 space-y-2">
                      <div className="flex items-center justify-between gap-2 font-semibold">
                        <span>Irrigation delay</span>
                        <span className="text-[#1B5E20] font-bold shrink-0">{formatNumEnIn(delayDays, 0)} d</span>
                      </div>
                      <input
                        type="range"
                        aria-label="Irrigation delay days"
                        min={0}
                        max={7}
                        step={1}
                        value={delayDays}
                        onChange={(e) => {
                          setActivePresetId("custom");
                          setDelayDays(Number(e.target.value));
                        }}
                        className="w-full h-7 accent-[#1B5E20] cursor-pointer"
                      />
                    </div>

                    <div className="bg-[#F7FAF5] p-3 rounded-xl border border-emerald-900/10 space-y-2">
                      <div className="flex items-center justify-between gap-2 font-semibold">
                        <span>Rainfall multiplier</span>
                        <span className="text-[#1B5E20] font-bold shrink-0">{formatNumEnIn(rainMult, 1)}×</span>
                      </div>
                      <input
                        type="range"
                        aria-label="Rainfall multiplier"
                        min={0.0}
                        max={1.5}
                        step={0.1}
                        value={rainMult}
                        onChange={(e) => {
                          setActivePresetId("custom");
                          setRainMult(Number(e.target.value));
                        }}
                        className="w-full h-7 accent-[#1B5E20] cursor-pointer"
                      />
                    </div>

                    <div className="bg-[#F7FAF5] p-3 rounded-xl border border-emerald-900/10 space-y-2">
                      <div className="flex items-center justify-between gap-2 font-semibold">
                        <span>Irrigation per event</span>
                        <span className="text-[#1B5E20] font-bold shrink-0">{formatNumEnIn(irrigMm, 0)} mm</span>
                      </div>
                      <input
                        type="range"
                        aria-label="Irrigation per event"
                        min={0}
                        max={80}
                        step={4}
                        value={irrigMm}
                        onChange={(e) => {
                          setActivePresetId("custom");
                          setIrrigMm(Number(e.target.value));
                        }}
                        className="w-full h-7 accent-[#1B5E20] cursor-pointer"
                      />
                    </div>

                    <div className="bg-[#F7FAF5] p-3 rounded-xl border border-emerald-900/10 space-y-2">
                      <div className="flex items-center justify-between gap-2 font-semibold">
                        <span>Water budget limit</span>
                        <span className="text-[#1B5E20] font-bold shrink-0">{formatNumEnIn(waterBudget, 0)} mm</span>
                      </div>
                      <input
                        type="range"
                        aria-label="Water budget limit"
                        min={20}
                        max={120}
                        step={5}
                        value={waterBudget}
                        onChange={(e) => {
                          setActivePresetId("custom");
                          setWaterBudget(Number(e.target.value));
                        }}
                        className="w-full h-7 accent-[#1B5E20] cursor-pointer"
                      />
                    </div>

                    <div className="bg-[#F7FAF5] p-3 rounded-xl border border-emerald-900/10 space-y-2">
                      <div className="flex items-center justify-between gap-2 font-semibold">
                        <span>Risk aversion (λ)</span>
                        <span className="text-[#1B5E20] font-bold shrink-0">{formatNumEnIn(lambdaCvar, 2)}</span>
                      </div>
                      <input
                        type="range"
                        aria-label="Risk aversion lambda"
                        min={0}
                        max={2}
                        step={0.1}
                        value={lambdaCvar}
                        onChange={(e) => setLambdaCvar(Number(e.target.value))}
                        className="w-full h-7 accent-[#1B5E20] cursor-pointer"
                      />
                    </div>

                    <div className="bg-[#F7FAF5] p-3 rounded-xl border border-emerald-900/10 space-y-2">
                      <div className="flex items-center justify-between gap-2 font-semibold">
                        <span>Water penalty (μ)</span>
                        <span className="text-[#1B5E20] font-bold shrink-0">{formatNumEnIn(muWater, 0)}</span>
                      </div>
                      <input
                        type="range"
                        aria-label="Water penalty mu"
                        min={0}
                        max={60}
                        step={5}
                        value={muWater}
                        onChange={(e) => setMuWater(Number(e.target.value))}
                        className="w-full h-7 accent-[#1B5E20] cursor-pointer"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <label className="flex items-center gap-2 font-semibold text-gray-800">
                      <span>Crop:</span>
                      <select
                        value={cropOverride}
                        onChange={(e) => setCropOverride(e.target.value)}
                        className="min-h-[44px] text-base bg-[#F7FAF5] border border-emerald-900/15 rounded-xl px-3 py-1.5 font-semibold"
                      >
                        {AGRI_TWIN_CROPS.map((cropName) => (
                          <option key={cropName} value={cropName}>
                            {cropName}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex items-center gap-2 font-semibold text-gray-800">
                      <span>Horizon:</span>
                      <select
                        value={horizonDays}
                        onChange={(e) => setHorizonDays(Number(e.target.value))}
                        className="min-h-[44px] text-base bg-[#F7FAF5] border border-emerald-900/15 rounded-xl px-3 py-1.5 font-semibold"
                      >
                        <option value={5}>5 Days</option>
                        <option value={7}>7 Days</option>
                        <option value={14}>14 Days</option>
                      </select>
                    </label>

                    <label className="flex items-center gap-2 font-semibold text-gray-800">
                      <span>Fertilizer N:</span>
                      <input
                        type="number"
                        min={0}
                        max={120}
                        value={fertN}
                        onChange={(e) => setFertN(Number(e.target.value))}
                        className="w-20 min-h-[44px] text-base bg-[#F7FAF5] border border-emerald-900/15 rounded-xl px-3 py-1.5 font-semibold"
                      />
                    </label>
                  </div>
                </div>
              )}
            </section>

            {/* 3. SPATIAL FARM MAP (2D DEFAULT + OPTIONAL 3D) */}
            <section className="bg-white rounded-2xl border border-emerald-900/10 p-4 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[#1B5E20]">
                    <Layers size={18} />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-gray-900">Field Map & Zone Inspector</h2>
                    <p className="text-xs text-gray-600">Select a zone to inspect or update moisture</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(["moisture", "stress", "nitrogen"] as HeatmapMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setHeatmapMode(m)}
                      className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold capitalize transition-colors cursor-pointer ${
                        heatmapMode === m
                          ? "bg-[#1B5E20] text-white"
                          : "bg-[#F7FAF5] text-gray-700 border border-emerald-900/10 hover:bg-emerald-50"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                  {viewMode === "expert" && (
                    <button
                      type="button"
                      onClick={() => setShowCrossSection(!showCrossSection)}
                      className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                        showCrossSection
                          ? "bg-amber-100 text-amber-900 border border-amber-300"
                          : "bg-[#F7FAF5] text-gray-700 border border-emerald-900/10"
                      }`}
                    >
                      Soil Layer
                    </button>
                  )}
                </div>
              </div>

              <AgriTwin3DCanvas
                zones={farm.zones}
                selectedZoneId={selectedZoneId}
                onSelectZone={setSelectedZoneId}
                heatmapMode={heatmapMode}
                showSoilCrossSection={showCrossSection}
                cropOverride={cropOverride}
                onChangeCrop={setCropOverride}
                onRunSimulation={() => runAnalysis(farm.zones)}
                runningSim={runningSim}
                simZones={simResult?.zones}
                horizonDays={horizonDays}
                rainMult={rainMult}
              />

              {/* Selected Zone Inspector (Farmer vs Expert labels) */}
              {selectedZone && (
                <div className="bg-[#F7FAF5] rounded-xl p-3.5 border border-emerald-900/10 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-sm font-bold text-gray-900">
                        {selectedZone.name} • {selectedZone.soil_type}
                      </span>
                      <span className="ml-2 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-[#1B5E20]">
                        {cropOverride}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-gray-700">
                      N {formatNumEnIn(selectedZone.nitrogen, 0)} • P {formatNumEnIn(selectedZone.phosphorus, 0)} • K{" "}
                      {formatNumEnIn(selectedZone.potassium, 0)} kg/ha{" "}
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-gray-200 text-gray-700">
                        DEFAULT/SAMPLE
                      </span>
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                    <div className="bg-white rounded-xl p-2.5 border border-emerald-900/10">
                      <div className="text-xs text-gray-600">Current Moisture</div>
                      <div className="text-lg font-extrabold text-[#1B5E20]">
                        {formatNumEnIn(selectedZone.moisture * 100, 1)}%
                      </div>
                      <div className="text-[10px] font-semibold text-gray-500">
                        {selectedZone.provenance || "DEFAULT/SAMPLE"}
                      </div>
                    </div>
                    <div className="bg-white rounded-xl p-2.5 border border-emerald-900/10">
                      <div className="text-xs text-gray-600">
                        {viewMode === "farmer" ? "Chance of crop stress" : "Stress Index"}
                      </div>
                      <div
                        className={`text-lg font-extrabold ${
                          selectedZone.stress_index > 0.5 ? "text-red-600" : "text-gray-900"
                        }`}
                      >
                        {formatNumEnIn(selectedZone.stress_index * 100, 0)}%
                      </div>
                      <div className="text-[10px] font-semibold text-gray-500">MODEL ESTIMATE</div>
                    </div>
                    <div className="bg-white rounded-xl p-2.5 border border-emerald-900/10">
                      <div className="text-xs text-gray-600">
                        {viewMode === "farmer" ? "Forecast (3 days)" : "3d Hybrid Forecast"}
                      </div>
                      <div className="text-lg font-extrabold text-gray-900">
                        {selectedPrediction ? `${formatNumEnIn(selectedPrediction.hybrid_moisture * 100, 1)}%` : "—"}
                      </div>
                      <div className="text-[10px] font-semibold text-amber-700">SIMULATED ESTIMATE</div>
                    </div>
                    <div className="bg-white rounded-xl p-2.5 border border-emerald-900/10">
                      <div className="text-xs text-gray-600">
                        {viewMode === "farmer" ? "Likely range" : "90% Conformal PI"}
                      </div>
                      <div className="text-base font-extrabold text-gray-900">
                        {selectedPrediction
                          ? `${formatNumEnIn(selectedPrediction.interval_lower * 100, 1)}–${formatNumEnIn(
                              selectedPrediction.interval_upper * 100,
                              1
                            )}%`
                          : "—"}
                      </div>
                      <div className="text-[10px] font-semibold text-amber-700">SIMULATED</div>
                    </div>
                  </div>

                  {/* Manual / Sensor Moisture or AWD Tube Override (16px input, 44px button) */}
                  <div className="space-y-2 pt-1">
                    {readingUnit === "cm below surface" && (
                      <div className="text-xs font-semibold text-[#1B5E20]">
                        Water level in your pipe: __ cm below the surface (IRRI/TNAU Safe AWD threshold: 15 cm)
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label="Reading unit"
                        value={readingUnit}
                        onChange={(e) => setReadingUnit(e.target.value as "% vol" | "cm below surface")}
                        className="min-h-[44px] text-sm bg-white border border-emerald-900/15 rounded-xl px-3 py-2 font-semibold text-gray-800"
                      >
                        <option value="% vol">Moisture (% vol)</option>
                        <option value="cm below surface">AWD Pipe (cm below surface)</option>
                      </select>
                      <input
                        type="number"
                        min={readingUnit === "% vol" ? 5 : -5}
                        max={readingUnit === "% vol" ? 60 : 25}
                        step={0.5}
                        value={sensorMoistureInput}
                        onChange={(e) => setSensorMoistureInput(e.target.value)}
                        placeholder={
                          readingUnit === "% vol"
                            ? "Moisture % (5–60)"
                            : "cm below surface (-5 to 25)"
                        }
                        className="flex-1 min-w-[160px] min-h-[44px] text-base bg-white border border-emerald-900/15 rounded-xl px-3 py-2"
                      />
                      <button
                        type="button"
                        onClick={handleUpdateZoneMoisture}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1B5E20] hover:bg-[#144718] text-white text-sm font-semibold cursor-pointer"
                      >
                        Update Reading
                      </button>
                    </div>
                    {forecastDeltaBanner && (
                      <div className="text-xs font-semibold text-[#1B5E20] bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                        {forecastDeltaBanner}
                      </div>
                    )}
                  </div>

                  {voiZone && (
                    <div className="bg-white rounded-xl p-3 border border-emerald-900/10 flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2">
                        <Compass size={16} className="text-[#1B5E20] mt-0.5 shrink-0" />
                        <div className="text-xs text-gray-700">
                          <span className="font-bold text-gray-900">Where should I measure next? </span>
                          {voiZone.reason}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedZoneId(voiZone.zoneId)}
                        className="min-h-[36px] px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#1B5E20] text-xs font-bold shrink-0 cursor-pointer"
                      >
                        Select
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* 4. STRATEGY LIST (FARMER CARDS VS EXPERT STICKY TABLE) */}
            {optResult && (
              <section className="bg-white rounded-2xl border border-emerald-900/10 p-4 shadow-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-gray-900">
                      {viewMode === "farmer" ? "Irrigation Options" : "Strategy Comparison Table"}
                    </h2>
                    <p className="text-xs text-gray-600">
                      Budget limit: {formatNumEnIn(waterBudget, 0)} mm • Tap any option to inspect its chart
                    </p>
                  </div>
                  {viewMode === "farmer" && (
                    <button
                      type="button"
                      onClick={() => setCompareOpen(!compareOpen)}
                      className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[#F7FAF5] border border-emerald-900/10 text-xs font-bold text-[#1B5E20] cursor-pointer"
                    >
                      {compareOpen ? "Card View" : "Compare All"}
                    </button>
                  )}
                </div>

                {viewMode === "farmer" && !compareOpen ? (
                  <div className="space-y-2.5" data-testid="farmer-strategy-cards">
                    {optResult.candidates.map((c, idx) => {
                      const isOver = Boolean(c.over_budget || c.water_used_mm > waterBudget + 0.5);
                      const isSelected = activeStrategy?.name === c.name;
                      return (
                        <button
                          key={c.name}
                          type="button"
                          onClick={() => setSelectedStrategyName(c.name)}
                          className={`w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer space-y-2 ${
                            isSelected
                              ? "bg-emerald-50/80 border-[#1B5E20] ring-1 ring-[#1B5E20]"
                              : isOver
                              ? "bg-rose-50/40 border-rose-200 text-gray-700"
                              : "bg-[#F7FAF5] border-emerald-900/10 hover:bg-emerald-50/40"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-sm text-gray-900 flex items-center gap-1.5">
                              {idx === 0 && !isOver && <span className="text-[#1B5E20]">★ Best:</span>}
                              <span>{c.name}</span>
                            </span>
                            <div className="flex items-center gap-1.5">
                              {isOver && (
                                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                                  Over budget
                                </span>
                              )}
                              {isSelected && (
                                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-[#1B5E20] text-white">
                                  Selected
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-2 text-xs">
                            <div>
                              <div className="text-gray-500">Water used</div>
                              <div className="font-bold text-gray-900 text-sm">
                                {formatNumEnIn(c.water_used_mm, 1)} mm
                              </div>
                            </div>
                            <div>
                              <div className="text-gray-500">Typical loss</div>
                              <div className="font-bold text-gray-900 text-sm">
                                {formatInrEnIn(c.expected_loss_inr_ha)}/ha
                              </div>
                            </div>
                            <div>
                              <div className="text-gray-500">Bad-year loss (1 in 10)</div>
                              <div className="font-bold text-rose-700 text-sm">
                                {formatInrEnIn(c.cvar_loss_inr_ha)}/ha
                              </div>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-gray-500">
                      <span>Swipe horizontally to see all columns →</span>
                      {viewMode === "expert" && (
                        <button
                          type="button"
                          onClick={() => setFormulaTooltipOpen(!formulaTooltipOpen)}
                          className="min-h-[44px] px-2.5 py-1 rounded-lg bg-[#F7FAF5] border border-emerald-900/10 text-[#1B5E20] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Info size={14} /> Formulas
                        </button>
                      )}
                    </div>

                    {formulaTooltipOpen && viewMode === "expert" && (
                      <div className="bg-[#F7FAF5] p-3 rounded-xl border border-emerald-900/10 text-xs text-gray-800 space-y-1 font-mono">
                        <div>• Water Balance: θ[t+1] = θ[t] + (P + I - Kc·ET0 - D - R) / Zr</div>
                        <div>• CVaR_α(L) = min_t &#123; t + (1/(1-α)) · E[(L - t)+] &#125;</div>
                        <div>• Objective = E[L] + λ·CVaR_α(L) + μ·WaterUsed (subject to Water ≤ Budget)</div>
                      </div>
                    )}

                    <div className="overflow-x-auto border border-emerald-900/10 rounded-xl">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-emerald-900/10 bg-[#F7FAF5] text-gray-600 uppercase">
                            <th className="py-2.5 px-3 sticky left-0 bg-[#F7FAF5] z-10 min-w-[160px]">Strategy</th>
                            <th className="py-2.5 px-2.5 whitespace-nowrap">E[Loss]</th>
                            <th className="py-2.5 px-2.5 whitespace-nowrap">90% Interval</th>
                            <th className="py-2.5 px-2.5 whitespace-nowrap">CVaR@{Math.round(alpha * 100)}%</th>
                            <th className="py-2.5 px-2.5 whitespace-nowrap">Water</th>
                            <th className="py-2.5 px-2.5 whitespace-nowrap">Objective</th>
                            <th className="py-2.5 px-2.5 whitespace-nowrap">Fail %</th>
                          </tr>
                        </thead>
                        <tbody>
                          {optResult.candidates.map((c, idx) => {
                            const isOver = Boolean(c.over_budget || c.water_used_mm > waterBudget + 0.5);
                            const isSelected = activeStrategy?.name === c.name;
                            return (
                              <tr
                                key={c.name}
                                onClick={() => setSelectedStrategyName(c.name)}
                                className={`border-b border-gray-100 cursor-pointer transition-colors ${
                                  isSelected
                                    ? "bg-emerald-50 font-semibold"
                                    : isOver
                                    ? "bg-rose-50/40 text-gray-500"
                                    : "hover:bg-gray-50"
                                }`}
                              >
                                <td
                                  className={`py-2.5 px-3 sticky left-0 z-10 ${
                                    isSelected ? "bg-emerald-50" : "bg-white"
                                  } text-gray-900`}
                                >
                                  <div className="flex flex-wrap items-center gap-1">
                                    {idx === 0 && !isOver && <span className="text-[#1B5E20]">★</span>}
                                    <span>{c.name}</span>
                                    {isOver && (
                                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-800">
                                        Over budget
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-2.5 px-2.5 whitespace-nowrap">{formatInrEnIn(c.expected_loss_inr_ha)}</td>
                                <td className="py-2.5 px-2.5 whitespace-nowrap text-gray-600">
                                  {formatInrEnIn(c.interval_90_lower)}–{formatInrEnIn(c.interval_90_upper)}
                                </td>
                                <td className="py-2.5 px-2.5 whitespace-nowrap text-rose-700 font-semibold">
                                  {formatInrEnIn(c.cvar_loss_inr_ha)}
                                </td>
                                <td className="py-2.5 px-2.5 whitespace-nowrap">{formatNumEnIn(c.water_used_mm, 1)} mm</td>
                                <td className="py-2.5 px-2.5 whitespace-nowrap">{formatNumEnIn(c.objective_score, 0)}</td>
                                <td className="py-2.5 px-2.5 whitespace-nowrap">
                                  {formatNumEnIn(c.crop_failure_prob * 100, 1)}%
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* 5. LOSS DISTRIBUTION CHART WITH MEDIAN & 1-IN-10 BAD-YEAR LINES */}
            {activeStrategy && histogramData.length > 0 && (
              <section
                aria-label={`Loss distribution chart for ${activeStrategy.name}`}
                className="bg-white rounded-2xl border border-emerald-900/10 p-4 shadow-xs space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Activity size={18} className="text-[#1B5E20] shrink-0" />
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-gray-900 break-words">
                        Loss Distribution: {activeStrategy.name}
                      </h2>
                      <p className="text-xs text-gray-600">
                        SIMULATED • {formatNumEnIn(activeStrategy.n_monte_carlo ?? nMonteCarlo, 0)} scenarios • seed={activeStrategy.seed ?? mcSeed}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs font-bold">
                    <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-[#1B5E20]">
                      Median: {formatInrEnIn(medianVal)}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800">
                      {viewMode === "farmer" ? "Bad year (1 in 10)" : `CVaR@${Math.round(alpha * 100)}%`}:{" "}
                      {formatInrEnIn(badYearVal)} ± {formatInrEnIn(activeStrategy.cvar_se ?? 0)}
                    </span>
                  </div>
                </div>

                {/* Screen-reader & plain-text chart summary */}
                <p className="text-xs text-gray-700 bg-[#F7FAF5] px-3 py-2 rounded-xl border border-emerald-900/10">
                  Across {formatNumEnIn(activeStrategy.n_monte_carlo ?? nMonteCarlo, 0)} simulated weather scenarios for{" "}
                  <strong>{activeStrategy.name}</strong>, median loss is <strong>{formatInrEnIn(medianVal)}/ha</strong>{" "}
                  and the 1-in-10 bad-year loss is <strong>{formatInrEnIn(badYearVal)}/ha</strong>.
                </p>

                <div className="w-full h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={histogramData} margin={{ top: 18, right: 14, left: -10, bottom: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                      <XAxis
                        dataKey="shortLabel"
                        reversed={isRtl}
                        tick={{ fontSize: 11 }}
                        interval={1}
                      />
                      <YAxis orientation={isRtl ? "right" : "left"} tick={{ fontSize: 11 }} />
                      <Tooltip
                        formatter={(val: any) => [`${val} scenarios`, "Count"]}
                        labelFormatter={(_, payload) => payload?.[0]?.payload?.rangeLabel || ""}
                      />
                      <Bar dataKey="count" fill="#2E7D32" radius={[4, 4, 0, 0]} name="Scenarios" />
                      {medianBinLabel && (
                        <ReferenceLine
                          x={medianBinLabel}
                          stroke="#1B5E20"
                          strokeWidth={2}
                          strokeDasharray="4 4"
                          label={{ value: "Median", position: "top", fill: "#1B5E20", fontSize: 10 }}
                        />
                      )}
                      {badYearBinLabel && (
                        <ReferenceLine
                          x={badYearBinLabel}
                          stroke="#be123c"
                          strokeWidth={2}
                          label={{ value: "1-in-10 Bad Year", position: "top", fill: "#be123c", fontSize: 10 }}
                        />
                      )}
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {viewMode === "expert" && predictions && (
                  <div className="text-xs text-gray-600 flex flex-wrap justify-between border-t border-gray-100 pt-2 gap-2">
                    <span>
                      SIMULATED Physics RMSE: <strong>{predictions.model_metrics.physics_rmse}</strong> vs. SIMULATED Hybrid ML RMSE:{" "}
                      <strong className="text-[#1B5E20]">{predictions.model_metrics.hybrid_rmse}</strong>
                    </span>
                    <span>
                      SIMULATED MAPIE Coverage: <strong>{formatNumEnIn(predictions.model_metrics.empirical_coverage * 100, 1)}%</strong>
                    </span>
                  </div>
                )}
              </section>
            )}

            {/* 6. SHARE SCENARIO WITH EXTENSION OFFICER (EXPLICIT CONSENT) */}
            {optResult && (
              <section className="bg-white rounded-2xl border border-emerald-900/10 p-4 shadow-xs space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-bold text-gray-900">
                  <Share2 size={16} className="text-[#1B5E20]" />
                  <span>Share Scenario with Extension Officer</span>
                </div>
                <label className="flex items-start gap-2.5 text-xs text-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={officerConsent}
                    onChange={(e) => setOfficerConsent(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#1B5E20]"
                  />
                  <span>
                    I give explicit consent to share my current field scenario, soil readings, and simulated plan with my local agricultural extension officer.
                  </span>
                </label>
                <button
                  type="button"
                  disabled={!officerConsent}
                  onClick={async () => {
                    const payload = await shareScenarioWithOfficer({
                      consentGranted: officerConsent,
                      farmId: farm.farm_id,
                      scenarioName: activePresetId,
                      optResult,
                    });
                    setShareStatus(`Queued for officer review (Consent ID: ${payload.shareId})`);
                    showToast?.("Scenario queued for extension officer with consent", "success");
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1B5E20] hover:bg-[#144718] disabled:bg-gray-300 disabled:text-gray-600 text-white text-sm font-semibold cursor-pointer transition-colors"
                >
                  Share with Extension Officer
                </button>
                {shareStatus && (
                  <div className="text-xs font-semibold text-[#1B5E20] bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                    {shareStatus}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>

      {/* Sticky Bottom Run Button (>= 44px touch target) */}
      {farm && (
        <div className="sticky bottom-0 left-0 right-0 p-3 bg-white/95 backdrop-blur-sm border-t border-emerald-900/10 shrink-0">
          <button
            type="button"
            disabled={runningSim}
            onClick={() => runAnalysis(farm.zones)}
            className="w-full min-h-[48px] rounded-xl bg-[#1B5E20] hover:bg-[#144718] text-white text-base font-bold flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60"
          >
            <Play size={18} />
            <span>{runningSim ? "Running..." : isTa ? "இயக்கு (Run)" : "Run Simulation"}</span>
          </button>
        </div>
      )}
    </div>
  );
}
