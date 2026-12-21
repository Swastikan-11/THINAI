import React, { useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import {
  X,
  Compass,
  Layers,
  Droplets,
  Sprout,
  CloudRain,
  Mountain,
  Sun,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import type { AgriTwinFarmV2, AgriTwinZoneV2, DataProvenanceLabel } from "../../services/agriTwinGeometry";
import { isPaddyCrop } from "../../services/agriTwinGeometry";
import type { AppLanguage } from "../../services/i18n";

export type Layer3DId = "terrain" | "soil" | "crop" | "irrigation" | "weather";

export interface LayerLegendItem {
  color: string;
  label: string;
}

export interface LayerMeta3D {
  id: Layer3DId;
  label: string;
  provenance: DataProvenanceLabel;
  legend: LayerLegendItem[];
}

export function detectWebGLSupport(): { ok: boolean; reason?: string } {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return { ok: false, reason: "No browser environment" };
  }
  const mem = (navigator as any).deviceMemory;
  if (typeof mem === "number" && mem <= 2) {
    return { ok: false, reason: `Low-memory device (${mem} GB RAM) — using 2D map for stability.` };
  }
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
    return { ok: false, reason: "Reduced motion is enabled — showing 2D map." };
  }
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    if (!gl) return { ok: false, reason: "WebGL is unavailable on this device — showing 2D map." };
    return { ok: true };
  } catch {
    return { ok: false, reason: "WebGL initialization failed — showing 2D map." };
  }
}

export function getLayerMeta3D(
  farm: AgriTwinFarmV2,
  layer: Layer3DId,
  forecastRainMm = 2.4,
  forecastTempC = 30
): LayerMeta3D {
  switch (layer) {
    case "terrain":
      return {
        id: "terrain",
        label: `Terrain (${farm.slopePct}% slope)`,
        provenance: farm.slopeProvenance,
        legend: [
          { color: "#6b8e4e", label: "Higher ground" },
          { color: "#8c7a5b", label: "Lower slope" },
        ],
      };
    case "soil":
      return {
        id: "soil",
        label: "Soil & Water",
        provenance: farm.zones[0]?.soilProvenance || farm.provenance,
        legend: [
          { color: "#38bdf8", label: "Flooded paddy (>15 mm)" },
          { color: "#22d3ee", label: "Moist / shallow (0–15 mm)" },
          { color: "#d97706", label: "Dry (<0 mm / <22%)" },
          { color: "#9a7b4f", label: "Clay / Alluvial base" },
        ],
      };
    case "crop":
      return {
        id: "crop",
        label: "Crop Stage",
        provenance: farm.zones[0]?.cropProvenance || farm.provenance,
        legend: [
          { color: "#84cc16", label: "Nursery / Transplanting" },
          { color: "#16a34a", label: "Tillering" },
          { color: "#eab308", label: "Flowering / Grain Filling" },
          { color: "#ca8a04", label: "Harvest" },
        ],
      };
    case "irrigation":
      return {
        id: "irrigation",
        label: "Irrigation",
        provenance: farm.provenance,
        legend: [
          { color: "#1d4ed8", label: "Canal / Inlet" },
          { color: "#60a5fa", label: "Adjacent to canal" },
          { color: "#94a3b8", label: "Downstream zone" },
        ],
      };
    case "weather":
      return {
        id: "weather",
        label: `Weather (${forecastRainMm} mm • ${forecastTempC}°C)`,
        provenance: "FORECAST",
        legend: [
          { color: "#0284c7", label: "Forecast rain >= 10 mm" },
          { color: "#38bdf8", label: "Light rain (1–9 mm)" },
          { color: "#fbbf24", label: "Dry / hot" },
        ],
      };
  }
}

export function getZone3DColor(
  zone: AgriTwinZoneV2,
  farm: AgriTwinFarmV2,
  layer: Layer3DId,
  forecastRainMm = 2.4
): string {
  if (layer === "terrain") {
    return zone.row === 0 ? "#6b8e4e" : "#8c7a5b";
  }
  if (layer === "soil") {
    if (isPaddyCrop(zone.crop) && zone.waterDepthMm !== null) {
      if (zone.waterDepthMm >= 15) return "#38bdf8";
      if (zone.waterDepthMm >= 0) return "#22d3ee";
      return "#d97706";
    }
    return zone.moistureFrac < 0.22 ? "#d97706" : "#9a7b4f";
  }
  if (layer === "crop") {
    if (zone.growthStage === "Nursery / Sowing" || zone.growthStage === "Transplanting") return "#84cc16";
    if (zone.growthStage === "Tillering") return "#16a34a";
    if (zone.growthStage === "Flowering" || zone.growthStage === "Grain Filling") return "#eab308";
    return "#ca8a04";
  }
  if (layer === "irrigation") {
    if (zone.isInlet) return "#1d4ed8";
    if (zone.adjacentToCanal) return "#60a5fa";
    return "#94a3b8";
  }
  // weather
  if (forecastRainMm >= 10) return "#0284c7";
  if (forecastRainMm >= 1) return "#38bdf8";
  return "#fbbf24";
}

function CameraPresetController({
  preset,
  controlsRef,
  span,
}: {
  preset: "iso" | "top" | "side";
  controlsRef: React.MutableRefObject<any>;
  span: number;
}) {
  const { camera } = useThree();
  React.useEffect(() => {
    if (preset === "top") {
      camera.position.set(0, span * 1.45, 0.01);
    } else if (preset === "side") {
      camera.position.set(span * 1.25, span * 0.32, 0.01);
    } else {
      camera.position.set(span * 0.85, span * 0.72, span * 0.95);
    }
    camera.lookAt(0, 0, 0);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  }, [preset, camera, controlsRef, span]);
  return null;
}

class SceneErrorBoundary extends React.Component<
  { children: React.ReactNode; onFail: () => void },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode; onFail: () => void }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

interface AgriTwin3DViewProps {
  farm: AgriTwinFarmV2;
  language: AppLanguage;
  forecastRainMm?: number;
  forecastTempC?: number;
  onExit: () => void;
}

function AnimatedRain3D({ active, span }: { active: boolean; span: number }) {
  const groupRef = useRef<any>(null);
  const drops = useMemo(() => {
    const arr: Array<[number, number, number]> = [];
    for (let i = 0; i < 90; i++) {
      const rx = ((i * 73) % 100) / 100 - 0.5;
      const rz = ((i * 41) % 100) / 100 - 0.5;
      const ry = ((i * 29) % 100) / 100;
      arr.push([rx * span * 1.1, ry * 6 + 0.5, rz * span * 1.1]);
    }
    return arr;
  }, [span]);

  useFrame((_, delta) => {
    if (!active || !groupRef.current) return;
    groupRef.current.children.forEach((child: any) => {
      child.position.y -= delta * 7.5;
      if (child.position.y < 0.1) child.position.y = 6.5;
    });
  });

  if (!active) return null;
  return (
    <group ref={groupRef}>
      {drops.map((pos, idx) => (
        <mesh key={idx} position={pos}>
          <boxGeometry args={[0.035, 0.42, 0.035]} />
          <meshStandardMaterial color="#7dd3fc" transparent opacity={0.65} />
        </mesh>
      ))}
    </group>
  );
}

function CropModels3D({
  crop,
  stage,
  zw,
  zl,
}: {
  crop: string;
  stage: string;
  zw: number;
  zl: number;
}) {
  const lower = crop.toLowerCase();
  const stageScale =
    stage === "Nursery / Sowing"
      ? 0.45
      : stage === "Transplanting"
      ? 0.65
      : stage === "Tillering"
      ? 0.9
      : 1.15;
  const mature = stage === "Flowering" || stage === "Grain Filling" || stage === "Harvest";

  if (lower.includes("paddy") || lower.includes("rice")) {
    return (
      <group>
        {[-0.3, -0.1, 0.1, 0.3].map((f, i) => (
          <mesh key={i} position={[0, 0.16 + 0.08 * stageScale, f * zl * 0.8]}>
            <boxGeometry args={[zw * 0.82, 0.18 * stageScale, 0.06]} />
            <meshStandardMaterial color={stage === "Harvest" ? "#ca8a04" : "#15803d"} />
          </mesh>
        ))}
      </group>
    );
  }
  if (lower.includes("tomato")) {
    return (
      <group>
        {[-0.25, 0.25].map((zf, ri) =>
          [-0.28, 0, 0.28].map((xf, ci) => (
            <group key={`${ri}-${ci}`} position={[xf * zw * 0.8, 0.12, zf * zl * 0.7]}>
              <mesh position={[0, 0.22 * stageScale, 0]}>
                <boxGeometry args={[0.04, 0.44 * stageScale, 0.04]} />
                <meshStandardMaterial color="#78350f" />
              </mesh>
              <mesh position={[0, 0.24 * stageScale, 0]}>
                <sphereGeometry args={[0.16 * stageScale, 8, 8]} />
                <meshStandardMaterial color="#166534" />
              </mesh>
              {mature && (
                <mesh position={[0.08, 0.26 * stageScale, 0.1]}>
                  <sphereGeometry args={[0.055, 6, 6]} />
                  <meshStandardMaterial color="#dc2626" />
                </mesh>
              )}
            </group>
          ))
        )}
      </group>
    );
  }
  if (lower.includes("maize") || lower.includes("corn")) {
    return (
      <group>
        {[-0.26, 0.26].map((zf, ri) =>
          [-0.3, 0, 0.3].map((xf, ci) => (
            <group key={`${ri}-${ci}`} position={[xf * zw * 0.8, 0.12, zf * zl * 0.75]}>
              <mesh position={[0, 0.32 * stageScale, 0]}>
                <cylinderGeometry args={[0.035, 0.045, 0.64 * stageScale, 6]} />
                <meshStandardMaterial color="#16a34a" />
              </mesh>
              {mature && (
                <mesh position={[0.06, 0.36 * stageScale, 0]} rotation={[0, 0, -0.4]}>
                  <cylinderGeometry args={[0.03, 0.03, 0.18, 6]} />
                  <meshStandardMaterial color="#facc15" />
                </mesh>
              )}
            </group>
          ))
        )}
      </group>
    );
  }
  if (lower.includes("cotton")) {
    return (
      <group>
        {[-0.25, 0.25].map((zf, ri) =>
          [-0.26, 0.26].map((xf, ci) => (
            <group key={`${ri}-${ci}`} position={[xf * zw * 0.75, 0.12, zf * zl * 0.7]}>
              <mesh position={[0, 0.2 * stageScale, 0]}>
                <sphereGeometry args={[0.2 * stageScale, 8, 8]} />
                <meshStandardMaterial color="#14532d" />
              </mesh>
              {mature && (
                <mesh position={[0.08, 0.28 * stageScale, 0.09]}>
                  <sphereGeometry args={[0.065, 6, 6]} />
                  <meshStandardMaterial color="#f8fafc" />
                </mesh>
              )}
            </group>
          ))
        )}
      </group>
    );
  }
  if (lower.includes("sugarcane")) {
    return (
      <group>
        {[-0.26, 0, 0.26].map((zf, ri) => (
          <mesh key={ri} position={[0, 0.38 * stageScale, zf * zl * 0.75]}>
            <boxGeometry args={[zw * 0.78, 0.68 * stageScale, 0.09]} />
            <meshStandardMaterial color="#4d7c0f" />
          </mesh>
        ))}
      </group>
    );
  }
  // Groundnut / default low bushy crop rows
  return (
    <group>
      {[-0.28, 0, 0.28].map((frac, idx) => (
        <mesh key={idx} position={[0, 0.18 * stageScale, frac * zl * 0.78]}>
          <boxGeometry args={[zw * 0.78, 0.2 * stageScale, 0.22]} />
          <meshStandardMaterial color="#22c55e" />
        </mesh>
      ))}
    </group>
  );
}

function SoilCutaway3D({
  worldW,
  worldL,
  waterFrac,
}: {
  worldW: number;
  worldL: number;
  waterFrac: number;
}) {
  const bandH = Math.max(0.08, Math.min(0.42, waterFrac * 0.42));
  return (
    <group position={[0, -0.35, 0]}>
      {/* Topsoil */}
      <mesh position={[0, -0.1, 0]}>
        <boxGeometry args={[worldW + 0.8, 0.28, worldL + 0.8]} />
        <meshStandardMaterial color="#6b4423" />
      </mesh>
      {/* Subsurface Water Table Band */}
      <mesh position={[0, -0.36, 0]}>
        <boxGeometry args={[worldW + 0.84, bandH, worldL + 0.84]} />
        <meshStandardMaterial color="#0284c7" transparent opacity={0.62} />
      </mesh>
      {/* Subsoil / Clay horizon */}
      <mesh position={[0, -0.68, 0]}>
        <boxGeometry args={[worldW + 0.8, 0.42, worldL + 0.8]} />
        <meshStandardMaterial color="#8b5a2b" />
      </mesh>
      {/* Bedrock */}
      <mesh position={[0, -1.04, 0]}>
        <boxGeometry args={[worldW + 0.8, 0.3, worldL + 0.8]} />
        <meshStandardMaterial color="#475569" />
      </mesh>
    </group>
  );
}

export function AgriTwin3DView({
  farm,
  language,
  forecastRainMm = 2.4,
  forecastTempC = 30,
  onExit,
}: AgriTwin3DViewProps) {
  const isTa = language === "Tamil";
  const [layer, setLayer] = useState<Layer3DId>("soil");
  const [preset, setPreset] = useState<"iso" | "top" | "side">("iso");
  const [showCutaway, setShowCutaway] = useState(true);
  const [showOptions, setShowOptions] = useState(false);
  const [weatherMode, setWeatherMode] = useState<"normal" | "drought" | "excess_rain">("normal");
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(farm.zones[0]?.zoneId || null);
  const [webglFailed, setWebglFailed] = useState(false);
  const controlsRef = useRef<any>(null);

  const support = useMemo(() => detectWebGLSupport(), []);
  const scale = 1 / Math.max(farm.widthM, farm.lengthM) * 14;
  const worldW = farm.widthM * scale;
  const worldL = farm.lengthM * scale;
  const span = Math.max(worldW, worldL);
  const effectiveRainMm =
    weatherMode === "drought" ? 0 : weatherMode === "excess_rain" ? 28 : forecastRainMm;
  const meta = getLayerMeta3D(
    farm,
    layer,
    effectiveRainMm,
    weatherMode === "drought" ? forecastTempC + 3 : forecastTempC
  );
  const selectedIndex = Math.max(0, farm.zones.findIndex((z) => z.zoneId === selectedZoneId));
  const selectedZone = farm.zones[selectedIndex] || null;
  const avgWaterFrac = useMemo(() => {
    if (!farm.zones.length) return 0.5;
    const sum = farm.zones.reduce(
      (s, z) =>
        s +
        (isPaddyCrop(z.crop)
          ? Math.max(0.1, ((z.waterDepthMm ?? 20) + 150) / 250)
          : z.moistureFrac / 0.4),
      0
    );
    return Math.min(1, Math.max(0.1, sum / farm.zones.length));
  }, [farm.zones]);
  const skyColor =
    weatherMode === "drought" ? "#3b2410" : weatherMode === "excess_rain" ? "#0f172a" : "#111827";
  const rainActive = weatherMode === "excess_rain" || (weatherMode === "normal" && effectiveRainMm >= 2);

  const getPlainZoneStatus = (z: AgriTwinZoneV2): { text: string; tone: string } => {
    if (weatherMode === "drought") {
      return {
        text: isTa ? "மழை இல்லை — நீர் பாய்ச்ச வேண்டும்" : "No rain — check if watering is needed",
        tone: "text-amber-300",
      };
    }
    if (weatherMode === "excess_rain") {
      return {
        text: isTa ? "கனமழை — வடிகால் சரிபார்க்கவும்" : "Heavy rain — check drainage",
        tone: "text-sky-300",
      };
    }
    if (isPaddyCrop(z.crop) && z.waterDepthMm !== null) {
      if (z.waterDepthMm >= 15) {
        return {
          text: isTa ? "நீர் போதுமானதாக உள்ளது" : "Enough standing water",
          tone: "text-sky-300",
        };
      }
      if (z.waterDepthMm >= 0) {
        return {
          text: isTa ? "நீர் குறைகிறது — கண்காணிக்கவும்" : "Low water — watch closely",
          tone: "text-cyan-200",
        };
      }
      return {
        text: isTa ? "வறண்டு உள்ளது — நீர் தேவை" : "Dry — consider watering",
        tone: "text-amber-300",
      };
    }
    if (z.moistureFrac < 0.22) {
      return {
        text: isTa ? "மண் வறண்டு உள்ளது — நீர் தேவை" : "Dry soil — consider watering",
        tone: "text-amber-300",
      };
    }
    return {
      text: isTa ? "ஈரப்பதம் நன்றாக உள்ளது" : "Soil moisture looks good",
      tone: "text-emerald-300",
    };
  };

  const stepZone = (delta: number) => {
    if (!farm.zones.length) return;
    const nextIdx = (selectedIndex + delta + farm.zones.length) % farm.zones.length;
    setSelectedZoneId(farm.zones[nextIdx].zoneId);
  };

  const toggleWeather = (mode: "drought" | "excess_rain") => {
    setWeatherMode((prev) => (prev === mode ? "normal" : mode));
  };

  if (!support.ok || webglFailed) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        data-testid="agri-twin-3d-fallback"
        className="fixed inset-0 z-50 bg-slate-950/95 text-white flex flex-col items-center justify-center p-6 text-center gap-4"
      >
        <h2 className="text-lg font-extrabold">{isTa ? "2D வரைபடத்திற்கு மாறுகிறது" : "Showing 2D Map Fallback"}</h2>
        <p className="text-sm text-slate-200 max-w-sm">
          {webglFailed ? "WebGL rendering failed — returning to the 2D map." : support.reason}
        </p>
        <button
          type="button"
          onClick={onExit}
          className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm cursor-pointer"
        >
          {isTa ? "2D வரைபடத்திற்கு திரும்பு" : "Back to 2D Map"}
        </button>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="agri-twin-3d-view"
      className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col"
    >
      {/* Simple Top Bar: Farm Name + Options + Exit */}
      <div className="px-3 py-2.5 bg-slate-900/95 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h2 className="text-base font-extrabold truncate">{farm.name}</h2>
          <span className="text-sm text-emerald-300 font-medium truncate block">
            {isTa ? "விரல் மூலம் திருப்பி பார்க்கவும்" : "Drag to look around • Tap a plot"}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowOptions((v) => !v)}
            aria-expanded={showOptions}
            className={`min-h-[44px] px-3 rounded-xl text-sm font-bold flex items-center gap-1.5 cursor-pointer ${
              showOptions ? "bg-emerald-600 text-white" : "bg-white/10 text-white"
            }`}
          >
            <SlidersHorizontal size={16} />
            <span>{isTa ? "மேலும்" : "More"}</span>
          </button>
          <button
            type="button"
            onClick={onExit}
            aria-label="Exit 3D"
            className="min-h-[44px] px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold flex items-center gap-1 cursor-pointer"
          >
            <X size={16} />
            <span>{isTa ? "திரும்பு" : "Back"}</span>
          </button>
        </div>
      </div>

      {/* Farmer Quick Bar: 4 Big Simple Buttons */}
      <div className="px-3 py-2 bg-slate-900/85 border-b border-white/10 grid grid-cols-4 gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => setLayer("soil")}
          className={`min-h-[44px] px-2 rounded-xl text-sm font-bold flex items-center justify-center gap-1 cursor-pointer ${
            layer === "soil" ? "bg-emerald-600 text-white" : "bg-white/10 text-slate-100"
          }`}
        >
          <Droplets size={15} />
          <span>{isTa ? "நீர்" : "Water"}</span>
        </button>
        <button
          type="button"
          onClick={() => setLayer("crop")}
          className={`min-h-[44px] px-2 rounded-xl text-sm font-bold flex items-center justify-center gap-1 cursor-pointer ${
            layer === "crop" ? "bg-emerald-600 text-white" : "bg-white/10 text-slate-100"
          }`}
        >
          <Sprout size={15} />
          <span>{isTa ? "பயிர்" : "Crop"}</span>
        </button>
        <button
          type="button"
          onClick={() => toggleWeather("drought")}
          className={`min-h-[44px] px-2 rounded-xl text-sm font-bold flex items-center justify-center gap-1 cursor-pointer ${
            weatherMode === "drought" ? "bg-amber-600 text-white" : "bg-white/10 text-slate-100"
          }`}
        >
          <Sun size={15} />
          <span>{isTa ? "வெயில்" : "No Rain"}</span>
        </button>
        <button
          type="button"
          onClick={() => toggleWeather("excess_rain")}
          className={`min-h-[44px] px-2 rounded-xl text-sm font-bold flex items-center justify-center gap-1 cursor-pointer ${
            weatherMode === "excess_rain" ? "bg-sky-600 text-white" : "bg-white/10 text-slate-100"
          }`}
        >
          <CloudRain size={15} />
          <span>{isTa ? "மழை" : "Rain"}</span>
        </button>
      </div>

      {/* Collapsible Advanced Options Drawer (keeps default screen simple) */}
      {showOptions && (
        <div className="px-3 py-3 bg-slate-900/95 border-b border-white/15 space-y-3 shrink-0">
          <div className="space-y-1.5">
            <span className="text-sm font-bold text-slate-300 block">
              {isTa ? "வரைபட வகை" : "Map Layers"}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {([
                { id: "soil", label: isTa ? "மண் & நீர்" : "Soil & Water", icon: Layers },
                { id: "crop", label: isTa ? "பயிர் நிலை" : "Crop Stage", icon: Sprout },
                { id: "terrain", label: isTa ? "நிலச் சரிவு" : "Terrain", icon: Mountain },
                { id: "irrigation", label: isTa ? "பாசனம்" : "Irrigation", icon: Droplets },
                { id: "weather", label: isTa ? "வானிலை" : "Weather", icon: CloudRain },
              ] as const).map((item) => {
                const IconC = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setLayer(item.id)}
                    className={`min-h-[44px] px-3 rounded-xl text-sm font-bold flex items-center gap-1.5 cursor-pointer ${
                      layer === item.id ? "bg-emerald-600 text-white" : "bg-white/10 text-slate-200"
                    }`}
                  >
                    <IconC size={15} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-sm font-bold text-slate-300 block">
              {isTa ? "பார்வை" : "Camera & Soil Layers"}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {([
                { id: "iso", label: isTa ? "3D பார்வை" : "3D View" },
                { id: "top", label: isTa ? "மேல்" : "Top View" },
                { id: "side", label: isTa ? "பக்கம்" : "Side View" },
              ] as const).map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => setPreset(cam.id)}
                  className={`min-h-[44px] px-3 rounded-xl text-sm font-bold cursor-pointer ${
                    preset === cam.id ? "bg-emerald-600 text-white" : "bg-white/10 text-slate-200"
                  }`}
                >
                  {cam.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowCutaway((v) => !v)}
                className={`min-h-[44px] px-3 rounded-xl text-sm font-bold cursor-pointer ${
                  showCutaway ? "bg-amber-600 text-white" : "bg-white/10 text-slate-200"
                }`}
              >
                {showCutaway
                  ? isTa ? "மண் அடுக்கு: ஆம்" : "Soil Cross-Section: On"
                  : isTa ? "மண் அடுக்கு: இல்லை" : "Soil Cross-Section: Off"}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-x-3 gap-y-1.5 pt-1 border-t border-white/10">
            {meta.legend.map((item) => (
              <span key={item.label} className="inline-flex items-center gap-1.5 text-sm text-slate-100">
                <span
                  className="w-3.5 h-3.5 rounded-sm border border-white/30 shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span>{item.label}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* 3D Canvas Area — touch-action strictly inside 3D overlay */}
      <div className="flex-1 relative min-h-0" style={{ touchAction: "none" }}>
        <SceneErrorBoundary onFail={() => setWebglFailed(true)}>
          <Canvas
            camera={{ position: [span * 0.85, span * 0.72, span * 0.95], fov: 45 }}
            onCreated={({ gl }) => {
              gl.domElement.addEventListener("webglcontextlost", (e) => {
                e.preventDefault();
                setWebglFailed(true);
              });
            }}
          >
            <color attach="background" args={[skyColor]} />
            <ambientLight intensity={weatherMode === "excess_rain" ? 0.55 : 0.8} />
            <directionalLight
              position={[12, 18, 10]}
              intensity={weatherMode === "drought" ? 1.35 : weatherMode === "excess_rain" ? 0.65 : 1.0}
              color={weatherMode === "drought" ? "#fde68a" : "#ffffff"}
            />
            <AnimatedRain3D active={rainActive} span={span} />
            <CameraPresetController preset={preset} controlsRef={controlsRef} span={span} />
            <OrbitControls ref={controlsRef} enableDamping dampingFactor={0.08} maxPolarAngle={Math.PI / 2.05} />

            {/* Base Terrain */}
            <mesh position={[0, -0.18, 0]} receiveShadow>
              <boxGeometry args={[worldW + 0.8, 0.3, worldL + 0.8]} />
              <meshStandardMaterial color={weatherMode === "drought" ? "#8c6d46" : "#5c4033"} />
            </mesh>

            {/* Soil Cross-Section Cutaway */}
            {showCutaway && (
              <SoilCutaway3D worldW={worldW} worldL={worldL} waterFrac={avgWaterFrac} />
            )}

            {/* Canal Channel along North Edge if present */}
            {farm.canal && (
              <mesh position={[0, 0.08, -worldL / 2 - 0.35]}>
                <boxGeometry args={[worldW + 0.6, 0.2, 0.55]} />
                <meshStandardMaterial color="#1d4ed8" transparent opacity={0.85} />
              </mesh>
            )}

            {/* Zones converted directly from AgriTwinFarmV2 */}
            {farm.zones.map((z) => {
              const [[x0, y0], [x1, ,], [, y1]] = z.polygon;
              const zw = (x1 - x0) * scale;
              const zl = (y1 - y0) * scale;
              const cx = ((x0 + x1) / 2 - farm.widthM / 2) * scale;
              const cz = ((y0 + y1) / 2 - farm.lengthM / 2) * scale;
              const slopeY = -((z.row / Math.max(1, farm.rows)) * (farm.slopePct * 0.12));
              const zoneColor = getZone3DColor(z, farm, layer, effectiveRainMm);
              const paddy = isPaddyCrop(z.crop);
              const flooded = paddy && weatherMode !== "drought" && ((z.waterDepthMm ?? 0) > 0 || weatherMode === "excess_rain");
              const isSelected = selectedZoneId === z.zoneId;

              return (
                <group
                  key={z.zoneId}
                  position={[cx, slopeY, cz]}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedZoneId(z.zoneId);
                  }}
                >
                  {/* Soil / Plot Slab */}
                  <mesh position={[0, 0.05, 0]}>
                    <boxGeometry args={[zw * 0.94, 0.12, zl * 0.94]} />
                    <meshStandardMaterial
                      color={zoneColor}
                      emissive={isSelected ? "#ffffff" : "#000000"}
                      emissiveIntensity={isSelected ? 0.18 : 0}
                    />
                  </mesh>

                  {/* Paddy flat flooded water layer (NOT cones) */}
                  {flooded && (
                    <mesh position={[0, 0.13, 0]}>
                      <boxGeometry args={[zw * 0.9, 0.04, zl * 0.9]} />
                      <meshStandardMaterial color="#38bdf8" transparent opacity={0.55} />
                    </mesh>
                  )}

                  {/* Crop-specific procedural 3D models */}
                  <CropModels3D crop={z.crop} stage={z.growthStage} zw={zw} zl={zl} />

                  {/* Irrigation Inlet Marker */}
                  {z.isInlet && (
                    <mesh position={[0, 0.36, -zl * 0.35]}>
                      <boxGeometry args={[0.35, 0.25, 0.35]} />
                      <meshStandardMaterial color="#1d4ed8" />
                    </mesh>
                  )}
                </group>
              );
            })}
          </Canvas>
        </SceneErrorBoundary>

        {/* Simple Farmer Zone Card (with Prev/Next buttons for easy touch browsing) */}
        <div className="absolute bottom-3 left-3 right-3 bg-slate-900/92 border border-white/15 rounded-2xl p-3 pointer-events-auto">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => stepZone(-1)}
              aria-label={isTa ? "முந்தைய பகுதி" : "Previous plot"}
              className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ChevronLeft size={20} />
            </button>
            <div className="min-w-0 flex-1 text-center">
              {selectedZone ? (
                <>
                  <div className="text-base font-extrabold truncate">
                    {selectedZone.label} • {selectedZone.crop}
                  </div>
                  <div className={`text-sm font-bold ${getPlainZoneStatus(selectedZone).tone}`}>
                    {getPlainZoneStatus(selectedZone).text}
                  </div>
                  <div className="text-sm text-slate-300 mt-0.5 flex items-center justify-center gap-1.5 flex-wrap">
                    <span>{selectedZone.growthStage}</span>
                    <span>•</span>
                    <span className="text-amber-300 font-semibold">{selectedZone.provenance}</span>
                  </div>
                </>
              ) : (
                <div className="text-sm font-bold flex items-center justify-center gap-1.5">
                  <Compass size={15} className="text-emerald-400" />
                  <span>{`${meta.label} (${meta.provenance})`}</span>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => stepZone(1)}
              aria-label={isTa ? "அடுத்த பகுதி" : "Next plot"}
              className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ChevronRight size={20} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default AgriTwin3DView;
