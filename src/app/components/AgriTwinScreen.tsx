import React, { useState, useEffect, useMemo } from "react";
import {
  ArrowLeft,
  Layers,
  Sparkles,
  RefreshCw,
  Sliders,
  CheckCircle2,
  Activity,
  Info,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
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
} from "../../services/agriTwinService";
import { AgriTwin3DCanvas, HeatmapMode } from "./AgriTwin3DCanvas";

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

export function AgriTwinScreen({
  onBack,
  language = "English",
  initialScenario,
  showToast,
}: AgriTwinScreenProps) {
  const isTa = language === "Tamil";
  const [farm, setFarm] = useState<FarmGridResponse | null>(null);
  const [selectedZoneId, setSelectedZoneId] = useState<string>("zone-0-0");
  const [heatmapMode, setHeatmapMode] = useState<HeatmapMode>("moisture");
  const [showCrossSection, setShowCrossSection] = useState<boolean>(true);

  // Scenario Controls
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
  const [, setSimResult] = useState<SimulateResponse | null>(null);
  const [fallbackRisk, setFallbackRisk] = useState<RiskResponse | null>(null);
  const [optResult, setOptResult] = useState<OptimizeResponse | null>(null);
  const [selectedStrategyName, setSelectedStrategyName] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [runningSim, setRunningSim] = useState<boolean>(false);
  const [weatherProvenance, setWeatherProvenance] = useState<string>("DEFAULT/SAMPLE (Cached)");
  const [sensorMoistureInput, setSensorMoistureInput] = useState<string>("");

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

  const runAnalysis = async (zones: ZoneState[]) => {
    setRunningSim(true);
    try {
      const scenario: ScenarioInput = {
        name: delayDays > 0 ? `Delay Irrigation ${delayDays}d` : "Baseline Schedule",
        horizon_days: horizonDays,
        irrigation_delay_days: delayDays,
        irrigation_mm_per_event: irrigMm,
        irrigation_interval_days: 3,
        rainfall_multiplier: rainMult,
        fertilizer_n_kg_ha: fertN,
        crop_override: cropOverride,
      };

      const [pred, sim, opt] = await Promise.all([
        agriTwinClient.predict(zones, 3),
        agriTwinClient.simulate(zones, scenario),
        agriTwinClient.optimize(zones, {
          horizon_days: scenario.horizon_days,
          water_budget_mm: waterBudget,
          lambda_cvar: lambdaCvar,
          mu_water: muWater,
          alpha,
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

      // Ensure risk distribution is available for the selected strategy (backend may omit distribution)
      if (!opt.best_intervention.loss_distribution) {
        const r = await agriTwinClient.evaluateRisk(zones, scenario, alpha, nMonteCarlo, mcSeed);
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
    })();
  }, []);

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
    if (!farm || isNaN(val) || val < 5 || val > 60) {
      showToast?.("Enter volumetric moisture between 5% and 60%", "warning");
      return;
    }
    const vol = Number((val / 100).toFixed(4));
    await agriTwinClient.submitSensorReading(selectedZoneId, vol);
    const updatedZones = farm.zones.map((z) =>
      z.zone_id === selectedZoneId
        ? { ...z, moisture: vol, provenance: "MEASURED BY YOU" as const }
        : z
    );
    setFarm({ ...farm, zones: updatedZones });
    setSensorMoistureInput("");
    await runAnalysis(updatedZones);
    showToast?.(`Updated ${selectedZoneId} moisture to ${val}% (MEASURED BY YOU)`, "success");
  };

  const selectedZone = useMemo(
    () => farm?.zones.find((z) => z.zone_id === selectedZoneId) || farm?.zones[0],
    [farm, selectedZoneId]
  );

  const selectedPrediction = useMemo(
    () => predictions?.predictions.find((p) => p.zone_id === selectedZoneId),
    [predictions, selectedZoneId]
  );

  // Active strategy bound to Monte Carlo chart (always matches selected row!)
  const activeStrategy = useMemo(
    () => resolveSelectedStrategy(optResult, selectedStrategyName),
    [optResult, selectedStrategyName]
  );

  const activeDistribution = activeStrategy?.loss_distribution || fallbackRisk?.loss_distribution || [];

  const histogramData = useMemo(() => {
    if (activeDistribution.length === 0) return [];
    const minL = Math.min(...activeDistribution);
    const maxL = Math.max(...activeDistribution);
    const bins = 10;
    const step = Math.max(100, (maxL - minL) / bins);
    const counts = Array.from({ length: bins }, (_, i) => ({
      rangeLabel: `₹${Math.round((minL + i * step) / 1000)}k`,
      midpoint: Math.round(minL + (i + 0.5) * step),
      count: 0,
    }));
    for (const l of activeDistribution) {
      const idx = Math.min(bins - 1, Math.floor((l - minL) / step));
      counts[idx].count += 1;
    }
    return counts;
  }, [activeDistribution]);

  return (
    <div className="flex flex-col h-full bg-[#F7FAF5] select-none text-gray-800">
      {/* Unified THINAI Forest Green Header */}
      <div className="px-4 py-4 bg-gradient-to-br from-[#1B5E20] to-[#2E7D32] text-white rounded-b-3xl flex items-center justify-between shadow-md shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={onBack}
            aria-label="Back"
            className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 active:scale-90 flex items-center justify-center transition-all cursor-pointer shrink-0"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h1 className="font-bold text-base tracking-tight">
                {isTa ? "அக்ரி டிஜிட்டல் ட்வின்" : "Agri Twin: 3D Precision Farm"}
              </h1>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-300 text-emerald-950">
                Sample farm (not your field)
              </span>
            </div>
            <p className="text-[11px] text-emerald-100/90 truncate">
              {farm ? `${farm.farm_name} • ${farm.grid_rows}×${farm.grid_cols} Zones` : "Loading spatial grid..."}
            </p>
          </div>
        </div>

        <button
          onClick={handleIngestWeather}
          className="px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors shrink-0 ml-2"
          title="Sync Open-Meteo Weather"
        >
          <RefreshCw size={13} className={runningSim ? "animate-spin" : ""} />
          <span>Open-Meteo</span>
        </button>
      </div>

      {/* Weather Provenance Strip */}
      <div className="px-4 pt-2 flex items-center justify-between text-[10px] text-gray-600">
        <span className="font-semibold">Weather source: {weatherProvenance}</span>
        <span>Seed: {mcSeed} • N={nMonteCarlo}</span>
      </div>

      {/* Main Scrollable Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 pb-20" style={{ scrollbarWidth: "none" }}>
        {loading || !farm ? (
          <div className="bg-white rounded-2xl border border-emerald-900/10 p-8 text-center text-sm text-gray-500">
            Initializing 3D spatial twin & conformal calibration...
          </div>
        ) : (
          <>
            {/* 1. 3D SPATIAL FARM ENVIRONMENT */}
            <div className="bg-white rounded-2xl border border-emerald-900/10 p-4 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[#1B5E20]">
                    <Layers size={16} />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-gray-900">3D Spatial Farm & Soil Cross-Section</h2>
                    <p className="text-[11px] text-gray-500">Click any zone to inspect moisture, conformal interval & NPK</p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-[11px]">
                  {(["moisture", "stress", "nitrogen"] as HeatmapMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setHeatmapMode(m)}
                      className={`px-2.5 py-1 rounded-lg font-semibold capitalize transition-colors cursor-pointer ${
                        heatmapMode === m
                          ? "bg-[#1B5E20] text-white"
                          : "bg-[#F7FAF5] text-gray-700 border border-emerald-900/10 hover:bg-emerald-50"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setShowCrossSection(!showCrossSection)}
                    className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                      showCrossSection
                        ? "bg-amber-100 text-amber-900 border border-amber-300"
                        : "bg-[#F7FAF5] text-gray-700 border border-emerald-900/10"
                    }`}
                  >
                    Soil Layer
                  </button>
                </div>
              </div>

              <AgriTwin3DCanvas
                zones={farm.zones}
                selectedZoneId={selectedZoneId}
                onSelectZone={setSelectedZoneId}
                heatmapMode={heatmapMode}
                showSoilCrossSection={showCrossSection}
                cropOverride={cropOverride}
              />

              {/* Selected Zone Inspector with Provenance Badges */}
              {selectedZone && (
                <div className="bg-[#F7FAF5] rounded-xl p-3 border border-emerald-900/10 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-gray-900">
                        {selectedZone.name} • {selectedZone.soil_type}
                      </span>
                      <span className="ml-2 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-[#1B5E20]">
                        {cropOverride} ({selectedZone.stage})
                      </span>
                    </div>
                    <span className="text-[11px] font-bold text-gray-700">
                      N {selectedZone.nitrogen} • P {selectedZone.phosphorus} • K {selectedZone.potassium} kg/ha{" "}
                      <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-gray-200 text-gray-700">
                        DEFAULT/SAMPLE
                      </span>
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                    <div className="bg-white rounded-lg p-2 border border-emerald-900/10">
                      <div className="text-[10px] text-gray-500">Current Moisture</div>
                      <div className="font-bold text-[#1B5E20]">{(selectedZone.moisture * 100).toFixed(1)}%</div>
                      <div className="text-[9px] font-semibold text-gray-500 mt-0.5">
                        {selectedZone.provenance || "DEFAULT/SAMPLE"}
                      </div>
                    </div>
                    <div className="bg-white rounded-lg p-2 border border-emerald-900/10">
                      <div className="text-[10px] text-gray-500">Stress Index</div>
                      <div className={`font-bold ${selectedZone.stress_index > 0.5 ? "text-red-600" : "text-gray-900"}`}>
                        {(selectedZone.stress_index * 100).toFixed(0)}%
                      </div>
                      <div className="text-[9px] font-semibold text-gray-500 mt-0.5">MODEL ESTIMATE</div>
                    </div>
                    <div className="bg-white rounded-lg p-2 border border-emerald-900/10">
                      <div className="text-[10px] text-gray-500">3d Hybrid Forecast</div>
                      <div className="font-bold text-gray-900">
                        {selectedPrediction ? `${(selectedPrediction.hybrid_moisture * 100).toFixed(1)}%` : "—"}
                      </div>
                      <div className="text-[9px] font-semibold text-amber-700 mt-0.5">SIMULATED ESTIMATE</div>
                    </div>
                    <div className="bg-white rounded-lg p-2 border border-emerald-900/10">
                      <div className="text-[10px] text-gray-500">90% Conformal PI</div>
                      <div className="font-bold text-gray-900">
                        {selectedPrediction
                          ? `${(selectedPrediction.interval_lower * 100).toFixed(1)}–${(selectedPrediction.interval_upper * 100).toFixed(1)}%`
                          : "—"}
                      </div>
                      <div className="text-[9px] font-semibold text-amber-700 mt-0.5">SIMULATED</div>
                    </div>
                  </div>

                  {/* Manual / Sensor Moisture Override */}
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="number"
                      min={5}
                      max={60}
                      step={0.5}
                      value={sensorMoistureInput}
                      onChange={(e) => setSensorMoistureInput(e.target.value)}
                      placeholder="Enter sensor moisture % (e.g. 22)"
                      className="flex-1 text-xs bg-white border border-emerald-900/15 rounded-lg px-2.5 py-1.5"
                    />
                    <button
                      type="button"
                      onClick={handleUpdateZoneMoisture}
                      className="px-3 py-1.5 rounded-lg bg-[#1B5E20] hover:bg-[#144718] text-white text-xs font-semibold cursor-pointer"
                    >
                      Update Reading
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 2. COUNTERFACTUAL SCENARIO & RISK OPTIMIZER CONTROLS */}
            <div className="bg-white rounded-2xl border border-emerald-900/10 p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sliders size={16} className="text-[#1B5E20]" />
                  <h2 className="text-sm font-bold text-gray-900">Counterfactual & Risk Controls</h2>
                </div>
                <button
                  type="button"
                  disabled={runningSim}
                  onClick={() => runAnalysis(farm.zones)}
                  className="px-3.5 py-1.5 rounded-xl bg-[#1B5E20] hover:bg-[#144718] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Sparkles size={13} />
                  <span>{runningSim ? "Simulating..." : "Run Simulation & Optimize"}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="bg-[#F7FAF5] p-3 rounded-xl border border-emerald-900/10 space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span>Irrigation Delay (days)</span>
                    <span className="text-[#1B5E20]">{delayDays} d</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={7}
                    step={1}
                    value={delayDays}
                    onChange={(e) => setDelayDays(Number(e.target.value))}
                    className="w-full accent-[#1B5E20]"
                  />
                </div>

                <div className="bg-[#F7FAF5] p-3 rounded-xl border border-emerald-900/10 space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span>Rainfall Multiplier</span>
                    <span className="text-[#1B5E20]">{rainMult.toFixed(2)}×</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={1.5}
                    step={0.1}
                    value={rainMult}
                    onChange={(e) => setRainMult(Number(e.target.value))}
                    className="w-full accent-[#1B5E20]"
                  />
                </div>

                <div className="bg-[#F7FAF5] p-3 rounded-xl border border-emerald-900/10 space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span>Irrigation Volume / Event</span>
                    <span className="text-[#1B5E20]">{irrigMm} mm</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={80}
                    step={4}
                    value={irrigMm}
                    onChange={(e) => setIrrigMm(Number(e.target.value))}
                    className="w-full accent-[#1B5E20]"
                  />
                </div>

                <div className="bg-[#F7FAF5] p-3 rounded-xl border border-emerald-900/10 space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span>Water Budget Limit</span>
                    <span className="text-[#1B5E20]">{waterBudget} mm</span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={120}
                    step={5}
                    value={waterBudget}
                    onChange={(e) => setWaterBudget(Number(e.target.value))}
                    className="w-full accent-[#1B5E20]"
                  />
                </div>

                <div className="bg-[#F7FAF5] p-3 rounded-xl border border-emerald-900/10 space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span>Risk Aversion λ (CVaR weight)</span>
                    <span className="text-[#1B5E20]">{lambdaCvar.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={2}
                    step={0.1}
                    value={lambdaCvar}
                    onChange={(e) => setLambdaCvar(Number(e.target.value))}
                    className="w-full accent-[#1B5E20]"
                  />
                </div>

                <div className="bg-[#F7FAF5] p-3 rounded-xl border border-emerald-900/10 space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span>Water Penalty μ & Tail α</span>
                    <span className="text-[#1B5E20]">μ={muWater}, α={alpha.toFixed(2)}</span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="range"
                      min={0}
                      max={60}
                      step={5}
                      value={muWater}
                      onChange={(e) => setMuWater(Number(e.target.value))}
                      className="w-1/2 accent-[#1B5E20]"
                    />
                    <input
                      type="range"
                      min={0.8}
                      max={0.95}
                      step={0.05}
                      value={alpha}
                      onChange={(e) => setAlpha(Number(e.target.value))}
                      className="w-1/2 accent-[#1B5E20]"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
                <label className="flex items-center gap-1.5 font-semibold text-gray-700">
                  <span>Crop:</span>
                  <select
                    value={cropOverride}
                    onChange={(e) => setCropOverride(e.target.value)}
                    className="bg-[#F7FAF5] border border-emerald-900/15 rounded-lg px-2 py-1 font-semibold"
                  >
                    <option value="Paddy (Rice)">Paddy (Rice)</option>
                    <option value="Tomato">Tomato</option>
                    <option value="Maize (Corn)">Maize (Corn)</option>
                    <option value="Cotton">Cotton</option>
                  </select>
                </label>

                <label className="flex items-center gap-1.5 font-semibold text-gray-700">
                  <span>Horizon:</span>
                  <select
                    value={horizonDays}
                    onChange={(e) => setHorizonDays(Number(e.target.value))}
                    className="bg-[#F7FAF5] border border-emerald-900/15 rounded-lg px-2 py-1 font-semibold"
                  >
                    <option value={5}>5 Days</option>
                    <option value={7}>7 Days</option>
                    <option value={14}>14 Days</option>
                  </select>
                </label>

                <label className="flex items-center gap-1.5 font-semibold text-gray-700">
                  <span>Fertilizer N (kg/ha):</span>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={fertN}
                    onChange={(e) => setFertN(Number(e.target.value))}
                    className="w-16 bg-[#F7FAF5] border border-emerald-900/15 rounded-lg px-2 py-1 font-semibold"
                  />
                </label>
              </div>
            </div>

            {/* 3. RECOMMENDATION & EXPLAINABILITY CARD */}
            {optResult && (
              <div className="bg-white rounded-2xl border border-emerald-900/10 p-4 shadow-xs space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[#1B5E20]">
                      <CheckCircle2 size={18} />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-gray-900">
                        Recommended Plan: {optResult.best_intervention.name}
                      </h2>
                      <p className="text-[11px] text-gray-500">
                        Water saved vs. fixed baseline: <strong>{optResult.water_saved_vs_baseline_mm} mm</strong> • MODEL ESTIMATE (SIMULATED)
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-[#1B5E20] shrink-0">
                    CVaR@{Math.round(alpha * 100)}%: ₹{optResult.best_intervention.cvar_loss_inr_ha.toLocaleString()}/ha
                  </span>
                </div>

                <p className="text-xs text-gray-700 bg-[#F7FAF5] p-3 rounded-xl border border-emerald-900/10 leading-relaxed">
                  {optResult.explanation}
                </p>

                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1">
                    <Info size={12} /> Top Risk & Decision Drivers (SIMULATED Sensitivity)
                  </div>
                  {optResult.drivers.map((d) => (
                    <div key={d.feature} className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold">
                        <span>{d.feature}</span>
                        <span className="text-[#1B5E20]">{Math.round(d.importance * 100)}%</span>
                      </div>
                      <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#1B5E20] rounded-full"
                          style={{ width: `${Math.min(100, Math.round(d.importance * 100))}%` }}
                        />
                      </div>
                      <p className="text-[10px] text-gray-500">{d.detail}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 4. BASELINE VS. COUNTERFACTUALS COMPARISON TABLE */}
            {optResult && (
              <div className="bg-white rounded-2xl border border-emerald-900/10 p-4 shadow-xs space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <h2 className="text-sm font-bold text-gray-900">Strategy Comparison Table (Click row to inspect chart)</h2>
                  <span className="text-[10px] text-gray-500 font-medium">
                    Ranked by E[L] + λ·CVaR + μ·Water (Budget ≤ {waterBudget} mm)
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[11px] border-collapse">
                    <thead>
                      <tr className="border-b border-emerald-900/10 text-gray-500 uppercase">
                        <th className="py-2 pr-2">Strategy</th>
                        <th className="py-2 px-2">E[Loss]</th>
                        <th className="py-2 px-2">90% Interval</th>
                        <th className="py-2 px-2">CVaR</th>
                        <th className="py-2 px-2">Water</th>
                        <th className="py-2 px-2">Obj</th>
                        <th className="py-2 pl-2">Fail %</th>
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
                                ? "bg-emerald-50/90 font-semibold"
                                : isOver
                                ? "bg-rose-50/40 text-gray-500"
                                : "hover:bg-gray-50"
                            }`}
                          >
                            <td className="py-2 pr-2 text-gray-900">
                              <div className="flex flex-wrap items-center gap-1">
                                {idx === 0 && !isOver && <span className="text-[#1B5E20]">★</span>}
                                <span>{c.name}</span>
                                {isOver && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-200">
                                    Over budget
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2 px-2">₹{c.expected_loss_inr_ha.toLocaleString()}</td>
                            <td className="py-2 px-2 text-gray-600">
                              ₹{Math.round(c.interval_90_lower / 1000)}k–{Math.round(c.interval_90_upper / 1000)}k
                            </td>
                            <td className="py-2 px-2 text-rose-700 font-semibold">
                              ₹{c.cvar_loss_inr_ha.toLocaleString()}
                            </td>
                            <td className="py-2 px-2">{c.water_used_mm} mm</td>
                            <td className="py-2 px-2">{Math.round(c.objective_score).toLocaleString()}</td>
                            <td className="py-2 pl-2">{(c.crop_failure_prob * 100).toFixed(1)}%</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 5. MONTE CARLO LOSS DISTRIBUTION + CVaR CHART (BOUND TO SELECTED STRATEGY) */}
            {activeStrategy && histogramData.length > 0 && (
              <div className="bg-white rounded-2xl border border-emerald-900/10 p-4 shadow-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Activity size={16} className="text-[#1B5E20]" />
                    <div>
                      <h2 className="text-sm font-bold text-gray-900">
                        Loss Distribution: {activeStrategy.name}
                      </h2>
                      <p className="text-[10px] text-gray-500">
                        SIMULATED • N={activeStrategy.n_monte_carlo ?? nMonteCarlo} scenarios • seed={activeStrategy.seed ?? mcSeed}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[10px] font-bold">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-[#1B5E20]">
                      E[L]: ₹{activeStrategy.expected_loss_inr_ha.toLocaleString()} ± ₹{(activeStrategy.expected_loss_se ?? 0).toLocaleString()}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                      CVaR@{Math.round(alpha * 100)}%: ₹{activeStrategy.cvar_loss_inr_ha.toLocaleString()} ± ₹{(activeStrategy.cvar_se ?? 0).toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="w-full h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={histogramData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                      <XAxis dataKey="rangeLabel" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#2E7D32" radius={[4, 4, 0, 0]} name="Scenarios" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {predictions && (
                  <div className="text-[10px] text-gray-500 flex flex-wrap justify-between border-t border-gray-100 pt-2">
                    <span>
                      SIMULATED Physics RMSE: <strong>{predictions.model_metrics.physics_rmse}</strong> vs. SIMULATED Hybrid ML RMSE:{" "}
                      <strong className="text-[#1B5E20]">{predictions.model_metrics.hybrid_rmse}</strong>
                    </span>
                    <span>
                      SIMULATED MAPIE Coverage: <strong>{(predictions.model_metrics.empirical_coverage * 100).toFixed(1)}%</strong>
                    </span>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
