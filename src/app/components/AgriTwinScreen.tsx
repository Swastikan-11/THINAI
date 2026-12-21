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
  Menu,
  Droplets,
  Sun,
  CloudRain,
  Map as MapIcon,
  Box,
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
import { AgriTwinFarm2D } from "./AgriTwinFarm2D";
import { AgriTwinRiskCompareV2 } from "./AgriTwinRiskCompareV2";
import { AgriTwinRecommendationCardV2 } from "./AgriTwinRecommendationCardV2";
import { AgriTwinStudioNav, StudioTabId } from "./AgriTwinStudioNav";
import { AgriTwinHealthGauge } from "./AgriTwinHealthGauge";
import type { AgriTwinFarmV2 } from "../../services/agriTwinGeometry";
import { getActiveSharedProfileId } from "../../services/farmerUXService";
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
import { isNewDesignEnabled } from "../../config/designConfig";
import type { HeatmapMode } from "./AgriTwin3DCanvas";
const AgriTwin3DCanvas = React.lazy(() =>
  import("./AgriTwin3DCanvas").then((m) => ({ default: m.AgriTwin3DCanvas }))
);
import { CropSelectorDropdown } from "./CropSelectorDropdown";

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

  const [farm, setFarm] = useState<FarmGridResponse | null>(null);
  const [farmV2, setFarmV2] = useState<AgriTwinFarmV2 | null>(null);
  const [studioTab, setStudioTab] = useState<StudioTabId>("overview");
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [stageMode, setStageMode] = useState<"3d" | "2d">(() =>
    isNewDesignEnabled() ? "2d" : "3d"
  );
  const [selectedZoneId, setSelectedZoneId] = useState<string>("zone-0-0");
  const [heatmapMode, setHeatmapMode] = useState<HeatmapMode>("moisture");
  const [whyOpen, setWhyOpen] = useState<boolean>(false);
  const [advancedOpen, setAdvancedOpen] = useState<boolean>(false);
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
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    if (farm) {
      void runAnalysis(farm.zones, {
        delayDays: preset.delayDays,
        rainMult: preset.rainMult,
        waterBudget: preset.waterBudget,
        irrigMm: preset.irrigMm,
      });
    }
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

  const studioMetrics = useMemo(() => {
    const zones = farm?.zones || [];
    if (!zones.length) {
      return { avgMoisturePct: 0, avgStressPct: 0, healthScore: 75 };
    }
    const avgM = zones.reduce((s, z) => s + z.moisture, 0) / zones.length;
    const avgS = zones.reduce((s, z) => s + z.stress_index, 0) / zones.length;
    const health = Math.max(0, Math.min(100, Math.round((1 - avgS) * 100)));
    return {
      avgMoisturePct: Number((avgM * 100).toFixed(1)),
      avgStressPct: Math.round(avgS * 100),
      healthScore: health,
    };
  }, [farm]);

  const tabTitle =
    studioTab === "overview"
      ? isTa ? "பண்ணை டிஜிட்டல் ட்வின்" : "Agri Twin Overview"
      : studioTab === "editor"
      ? isTa ? "2D நில வரைபடத் திருத்தி" : "2D Field Editor"
      : studioTab === "lab"
      ? isTa ? "ஒத்திகை கூடம்" : "Simulation Lab"
      : isTa ? "இடர் பகுப்பாய்வு" : "Risk Analysis";

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      className="flex h-full bg-[#F3F5F0] text-[#14291E] text-sm overflow-hidden"
    >
      {/* Collapsible Left Navigation Sidebar + Mobile Drawer + Mobile Bottom Bar */}
      <AgriTwinStudioNav
        activeTab={studioTab}
        onSelectTab={setStudioTab}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        onBack={onBack}
        isTa={isTa}
        provenanceNote={
          isTa
            ? "இந்தத் தொலைபேசியில் கணக்கிடப்பட்டது • மாதிரி தரவு"
            : "Computed on this phone • Sample data"
        }
      />

      {/* Right Main Column */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Clean Top Precision-Ag Studio Header */}
        <header className="px-3.5 sm:px-5 py-3 bg-white border-b border-[#1B4332]/12 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden min-w-[44px] min-h-[44px] rounded-xl bg-[#F3F5F0] hover:bg-[#E8F0E5] text-[#1B4332] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Menu size={20} />
            </button>
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="hidden sm:flex lg:hidden min-w-[44px] min-h-[44px] rounded-xl bg-[#F3F5F0] hover:bg-[#E8F0E5] text-[#1B4332] items-center justify-center shrink-0 cursor-pointer"
            >
              <ArrowLeft size={20} />
            </button>
            <div className="min-w-0">
              <h1 className="font-extrabold text-base sm:text-lg text-[#14291E] tracking-tight leading-snug truncate">
                {tabTitle}
              </h1>
              <div className="flex flex-wrap items-center gap-1.5 text-sm text-[#4A6355]">
                <span className="truncate">
                  {farm ? `${farm.farm_name}` : "Loading farm..."}
                </span>
                <span
                  data-testid="agri-compute-provenance"
                  className="text-sm font-semibold px-2 py-0.5 rounded-full bg-[#E8F0E5] text-[#1B4332]"
                >
                  {isTa ? "சாதனக் கணக்கீடு" : "On-device"}
                </span>
                <span
                  data-testid="agri-data-provenance"
                  className="text-sm font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900"
                >
                  {isTa ? "மாதிரி தரவு" : "Sample data"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Interactive 2D / 3D Switcher Pill */}
            <div className="inline-flex bg-[#F3F5F0] p-1 rounded-2xl border border-[#1B4332]/12">
              <button
                type="button"
                onClick={() => {
                  setStageMode("2d");
                  setStudioTab("overview");
                }}
                className={`min-h-[40px] px-3 rounded-xl text-sm font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  stageMode === "2d" && studioTab === "overview"
                    ? "bg-[#1B4332] text-white shadow-xs"
                    : "text-[#4A6355] hover:text-[#1B4332]"
                }`}
              >
                <MapIcon size={15} />
                <span>2D</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setStageMode("3d");
                  setStudioTab("overview");
                }}
                className={`min-h-[40px] px-3 rounded-xl text-sm font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  stageMode === "3d" && studioTab === "overview"
                    ? "bg-[#1B4332] text-white shadow-xs"
                    : "text-[#4A6355] hover:text-[#1B4332]"
                }`}
              >
                <Box size={15} />
                <span>3D</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleIngestWeather}
              className="min-h-[44px] px-3.5 rounded-2xl bg-[#E8F0E5] hover:bg-[#D8F3DC] text-[#1B4332] text-sm font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              title="Sync Open-Meteo Weather"
            >
              <RefreshCw size={15} className={runningSim ? "animate-spin" : ""} />
              <span className="hidden sm:inline">Open-Meteo</span>
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Content */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 pb-28 lg:pb-8 space-y-4">
          {/* ─── TAB 1: TWIN OVERVIEW (CENTRAL 3D/2D + COMPACT RIGHT ANALYTICS RAIL) ─── */}
          {studioTab === "overview" && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
              {/* Central 3D / 2D Stage */}
              <div className="xl:col-span-8 space-y-3 min-w-0">
                <div className="bg-white rounded-3xl border border-[#1B4332]/12 p-3 sm:p-4 shadow-xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-9 h-9 rounded-2xl bg-[#E8F0E5] flex items-center justify-center text-[#1B4332] shrink-0">
                        <Layers size={18} />
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-base font-extrabold text-[#14291E] truncate">
                          {stageMode === "3d"
                            ? isTa ? "3D பண்ணை டிஜிட்டல் ட்வின்" : "3D Spatial Farm Twin"
                            : isTa ? "2D நில வரைபடம்" : "2D Field Zone Map"}
                        </h2>
                        <p className="text-sm text-[#4A6355] truncate">{weatherProvenance}</p>
                      </div>
                    </div>

                    {stageMode === "3d" && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(["moisture", "stress", "nitrogen"] as HeatmapMode[]).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setHeatmapMode(m)}
                            className={`min-h-[44px] px-3 rounded-xl text-sm font-bold capitalize transition-colors cursor-pointer ${
                              heatmapMode === m
                                ? "bg-[#1B4332] text-white"
                                : "bg-[#F3F5F0] text-[#4A6355] hover:bg-[#E8F0E5]"
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {stageMode === "3d" ? (
                    farm ? (
                      <React.Suspense
                        fallback={
                          <div className="p-10 text-center text-sm text-[#4A6355] bg-[#F3F5F0] rounded-2xl">
                            Loading 3D Digital Twin...
                          </div>
                        }
                      >
                        <AgriTwin3DCanvas
                          zones={farm.zones}
                          selectedZoneId={selectedZoneId}
                          onSelectZone={setSelectedZoneId}
                          heatmapMode={heatmapMode}
                          showSoilCrossSection={true}
                          cropOverride={cropOverride}
                          onChangeCrop={setCropOverride}
                          onRunSimulation={() => runAnalysis(farm.zones)}
                          runningSim={runningSim}
                          simZones={simResult?.zones}
                          horizonDays={horizonDays}
                          rainMult={rainMult}
                        />
                      </React.Suspense>
                    ) : (
                      <div className="p-10 text-center text-sm text-[#4A6355] bg-[#F3F5F0] rounded-2xl">
                        Initializing farm grid & running {formatNumEnIn(nMonteCarlo, 0)} scenarios...
                      </div>
                    )
                  ) : (
                    <AgriTwinFarm2D
                      profileId={getActiveSharedProfileId()}
                      language={(language || "English") as AppLanguage}
                      onFarmChange={setFarmV2}
                    />
                  )}

                  {/* Quick Weather Scenario Strip right below the 3D/2D canvas */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {SCENARIO_PRESETS.slice(0, 4).map((p) => {
                      const active = activePresetId === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleApplyPreset(p)}
                          className={`min-h-[44px] px-3.5 rounded-2xl text-sm font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                            active
                              ? "bg-[#2D6A4F] text-white shadow-xs"
                              : "bg-[#F3F5F0] text-[#1B4332] hover:bg-[#E8F0E5]"
                          }`}
                        >
                          {p.id === "no-rain" ? (
                            <Sun size={15} />
                          ) : p.id === "heavy-rain" ? (
                            <CloudRain size={15} />
                          ) : (
                            <Droplets size={15} />
                          )}
                          <span>{isTa ? p.labelTa : p.label}</span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setStudioTab("lab")}
                      className="min-h-[44px] px-3.5 rounded-2xl text-sm font-bold bg-white border border-[#1B4332]/20 text-[#1B4332] hover:bg-[#F3F5F0] ml-auto cursor-pointer"
                    >
                      {isTa ? "அனைத்து ஒத்திகைகள் →" : "Open Simulation Lab →"}
                    </button>
                  </div>
                </div>
              </div>

              {/* Compact Right-Side Contextual Analytics Panel */}
              <div className="xl:col-span-4 space-y-3 min-w-0">
                <AgriTwinHealthGauge
                  score={studioMetrics.healthScore}
                  label={isTa ? "பயிர் நலன் (மாதிரி)" : "Field Health Index"}
                  subtitle={isTa ? "மதிப்பீடு" : "Estimated"}
                  provenance="MODEL ESTIMATE"
                />

                {/* 2x2 Environmental Metrics */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="bg-white rounded-2xl border border-[#1B4332]/12 p-3 shadow-xs">
                    <div className="text-sm text-[#4A6355] font-medium">
                      {isTa ? "சராசரி ஈரம்" : "Avg Moisture"}
                    </div>
                    <div className="text-xl font-extrabold text-[#1B4332] mt-0.5">
                      {studioMetrics.avgMoisturePct}%
                    </div>
                  </div>
                  <div className="bg-white rounded-2xl border border-[#1B4332]/12 p-3 shadow-xs">
                    <div className="text-sm text-[#4A6355] font-medium">
                      {isTa ? "பயிர் அழுத்தம்" : "Crop Stress"}
                    </div>
                    <div className="text-xl font-extrabold text-[#B45309] mt-0.5">
                      {studioMetrics.avgStressPct}%
                    </div>
                  </div>
                  <div className="bg-white rounded-2xl border border-[#1B4332]/12 p-3 shadow-xs">
                    <div className="text-sm text-[#4A6355] font-medium">
                      {isTa ? "நீர் வரம்பு" : "Water Budget"}
                    </div>
                    <div className="text-xl font-extrabold text-[#14291E] mt-0.5">
                      {waterBudget} mm
                    </div>
                  </div>
                  <div className="bg-white rounded-2xl border border-[#1B4332]/12 p-3 shadow-xs">
                    <div className="text-sm text-[#4A6355] font-medium">
                      {isTa ? "திட்ட காலம்" : "Horizon"}
                    </div>
                    <div className="text-xl font-extrabold text-[#14291E] mt-0.5">
                      {horizonDays} d
                    </div>
                  </div>
                </div>

                {/* Selected Zone Compact Card */}
                {selectedZone && (
                  <div className="bg-white rounded-3xl border border-[#1B4332]/12 p-4 shadow-xs space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-[#14291E] truncate">
                        {selectedZone.name} • {selectedZone.soil_type}
                      </span>
                      <span className="text-sm font-semibold px-2 py-0.5 rounded-full bg-[#E8F0E5] text-[#1B4332] shrink-0">
                        {cropOverride}
                      </span>
                    </div>
                    <div className="text-sm text-[#4A6355]">
                      N {formatNumEnIn(selectedZone.nitrogen, 0)} • P {formatNumEnIn(selectedZone.phosphorus, 0)} • K{" "}
                      {formatNumEnIn(selectedZone.potassium, 0)} kg/ha{" "}
                      <span className="text-sm font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">
                        SAMPLE
                      </span>
                    </div>
                  </div>
                )}

                {/* Compact Next Best Action Card */}
                {answerCard && (
                  <div className="bg-[#1B4332] text-white rounded-3xl p-4 shadow-sm space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#D8F3DC]">
                        {isTa ? "அடுத்த நடவடிக்கை" : "Next Best Action"}
                      </span>
                      <span className="text-sm font-bold px-2.5 py-0.5 rounded-full bg-white/15 text-white">
                        {answerCard.confidenceLabel}
                      </span>
                    </div>
                    <p className="text-sm font-bold leading-snug">{answerCard.actionText}</p>
                    <p className="text-sm text-emerald-100/90 leading-snug">{answerCard.reasonText}</p>
                    <button
                      type="button"
                      onClick={() => setStudioTab("risk")}
                      className="w-full min-h-[44px] rounded-2xl bg-[#D8F3DC] hover:bg-white text-[#14291E] text-sm font-extrabold cursor-pointer transition-colors"
                    >
                      {isTa ? "இடர் பகுப்பாய்வு காண்க" : "View Risk & Recommendation"}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ─── TAB 2: DEDICATED 2D FIELD EDITOR ─── */}
          {studioTab === "editor" && (
            <div className="space-y-4">
              <AgriTwinFarm2D
                profileId={getActiveSharedProfileId()}
                language={(language || "English") as AppLanguage}
                onFarmChange={setFarmV2}
              />
            </div>
          )}

          {/* ─── TAB 3 & 4: SIMULATION LAB & RISK ANALYSIS ─── */}
          {studioTab === "risk" && farmV2 && (
            <div className="space-y-4">
              <AgriTwinRiskCompareV2
                farm={farmV2}
                language={(language || "English") as AppLanguage}
                forecastFetchedAt={weatherProvenance}
              />
              <AgriTwinRecommendationCardV2
                farm={farmV2}
                language={(language || "English") as AppLanguage}
                forecastSourceLabel={weatherProvenance}
              />
            </div>
          )}

          {(studioTab === "lab" || studioTab === "risk") && (loading || !farm) && (
            <div className="bg-white rounded-3xl border border-[#1B4332]/12 p-8 text-center text-sm text-[#4A6355]">
              Initializing farm grid & running {formatNumEnIn(nMonteCarlo, 0)} scenarios...
            </div>
          )}

          {(studioTab === "lab" || studioTab === "risk") && !loading && farm && (
            <div className="space-y-4">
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

              {/* Collapsible Farmer-Friendly Field Settings */}
              <button
                type="button"
                onClick={() => setAdvancedOpen(!advancedOpen)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#F7FAF5] hover:bg-emerald-50 border border-emerald-900/10 text-sm font-bold text-gray-800 flex items-center justify-between cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Sliders size={16} className="text-[#1B5E20]" />
                  <span>{isTa ? "என் வயல் அமைப்புகள்" : "My Field Settings"}</span>
                </span>
                {advancedOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </button>

              {advancedOpen && (
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                    <div className="bg-[#F7FAF5] p-3 rounded-xl border border-emerald-900/10 space-y-2">
                      <div className="flex items-center justify-between gap-2 font-semibold">
                        <span>Water available (Budget)</span>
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
                        <span>Delay irrigation</span>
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
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <div className="flex items-center gap-2 font-semibold text-gray-800">
                      <span>Crop:</span>
                      <div className="min-w-[200px]">
                        <CropSelectorDropdown
                          value={cropOverride}
                          onChange={setCropOverride}
                          language={language}
                          ariaLabel="Select crop in My Field Settings"
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2 font-semibold text-gray-800">
                      <span>Plan ahead:</span>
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
                </div>
              </div>

              <React.Suspense fallback={<div className="p-6 text-center text-sm text-gray-600">Loading 3D view...</div>}>
                <AgriTwin3DCanvas
                  zones={farm.zones}
                  selectedZoneId={selectedZoneId}
                  onSelectZone={setSelectedZoneId}
                  heatmapMode={heatmapMode}
                  showSoilCrossSection={true}
                  cropOverride={cropOverride}
                  onChangeCrop={setCropOverride}
                  onRunSimulation={() => runAnalysis(farm.zones)}
                  runningSim={runningSim}
                  simZones={simResult?.zones}
                  horizonDays={horizonDays}
                  rainMult={rainMult}
                />
              </React.Suspense>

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
                      <span className="text-sm font-semibold px-1.5 py-0.5 rounded bg-gray-200 text-gray-700">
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
                      <div className="text-sm font-semibold text-gray-500 leading-tight break-words">
                        {selectedZone.provenance || "DEFAULT/SAMPLE"}
                      </div>
                    </div>
                    <div className="bg-white rounded-xl p-2.5 border border-emerald-900/10">
                      <div className="text-xs text-gray-600">Chance of crop stress</div>
                      <div
                        className={`text-lg font-extrabold ${
                          selectedZone.stress_index > 0.5 ? "text-red-600" : "text-gray-900"
                        }`}
                      >
                        {formatNumEnIn(selectedZone.stress_index * 100, 0)}%
                      </div>
                      <div className="text-sm font-semibold text-gray-500">MODEL ESTIMATE</div>
                    </div>
                    <div className="bg-white rounded-xl p-2.5 border border-emerald-900/10">
                      <div className="text-xs text-gray-600">Forecast (3 days)</div>
                      <div className="text-lg font-extrabold text-gray-900">
                        {selectedPrediction ? `${formatNumEnIn(selectedPrediction.hybrid_moisture * 100, 1)}%` : "—"}
                      </div>
                      <div className="text-sm font-semibold text-amber-700">SIMULATED ESTIMATE</div>
                    </div>
                    <div className="bg-white rounded-xl p-2.5 border border-emerald-900/10">
                      <div className="text-xs text-gray-600">Likely range</div>
                      <div className="text-base font-extrabold text-gray-900">
                        {selectedPrediction
                          ? `${formatNumEnIn(selectedPrediction.interval_lower * 100, 1)}–${formatNumEnIn(
                              selectedPrediction.interval_upper * 100,
                              1
                            )}%`
                          : "—"}
                      </div>
                      <div className="text-sm font-semibold text-amber-700">SIMULATED</div>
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

            {/* 4. FARMER IRRIGATION OPTIONS (CARDS ONLY) */}
            {optResult && (
              <section className="bg-white rounded-2xl border border-emerald-900/10 p-4 shadow-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-gray-900">Irrigation Options</h2>
                    <p className="text-xs text-gray-600">
                      Budget limit: {formatNumEnIn(waterBudget, 0)} mm • Tap any option to inspect its chart
                    </p>
                  </div>
                </div>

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
                      Bad year (1 in 10): {formatInrEnIn(badYearVal)} ± {formatInrEnIn(activeStrategy.cvar_se ?? 0)}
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
            </div>
          )}
        </div>

        {/* Sticky Bottom Run Button (shown in Simulation Lab / Overview on desktop) */}
        {farm && studioTab === "lab" && (
          <div className="sticky bottom-16 lg:bottom-0 left-0 right-0 p-3 bg-white/95 backdrop-blur-sm border-t border-[#1B4332]/12 shrink-0">
            <button
              type="button"
              disabled={runningSim}
              onClick={() => runAnalysis(farm.zones)}
              className="w-full min-h-[48px] rounded-2xl bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-base font-bold flex items-center justify-center gap-2 shadow-xs active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60"
            >
              <Play size={18} />
              <span>{runningSim ? "Running..." : isTa ? "இயக்கு (Run)" : "Run Simulation"}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
