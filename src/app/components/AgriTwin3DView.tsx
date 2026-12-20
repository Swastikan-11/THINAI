import React, { useMemo, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { X, Compass, Layers, Droplets, Sprout, CloudRain, Mountain } from "lucide-react";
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
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(farm.zones[0]?.zoneId || null);
  const [webglFailed, setWebglFailed] = useState(false);
  const controlsRef = useRef<any>(null);

  const support = useMemo(() => detectWebGLSupport(), []);
  const scale = 1 / Math.max(farm.widthM, farm.lengthM) * 14;
  const worldW = farm.widthM * scale;
  const worldL = farm.lengthM * scale;
  const span = Math.max(worldW, worldL);
  const meta = getLayerMeta3D(farm, layer, forecastRainMm, forecastTempC);
  const selectedZone = farm.zones.find((z) => z.zoneId === selectedZoneId) || null;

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
      {/* Top Bar */}
      <div className="p-3 bg-slate-900/95 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h2 className="text-base font-extrabold truncate">{farm.name} (3D)</h2>
          <span className="text-sm text-amber-300 font-semibold">
            {meta.label} • {meta.provenance}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPreset("top")}
            className={`min-h-[44px] px-3 py-1.5 rounded-xl text-sm font-bold cursor-pointer ${
              preset === "top" ? "bg-emerald-600 text-white" : "bg-white/10 text-white"
            }`}
          >
            {isTa ? "மேல்" : "Top"}
          </button>
          <button
            type="button"
            onClick={() => setPreset("side")}
            className={`min-h-[44px] px-3 py-1.5 rounded-xl text-sm font-bold cursor-pointer ${
              preset === "side" ? "bg-emerald-600 text-white" : "bg-white/10 text-white"
            }`}
          >
            {isTa ? "பக்கம்" : "Side"}
          </button>
          <button
            type="button"
            onClick={onExit}
            aria-label="Exit 3D"
            className="min-h-[44px] px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold flex items-center gap-1 cursor-pointer"
          >
            <X size={16} />
            <span>{isTa ? "வெளியேறு" : "Exit 3D"}</span>
          </button>
        </div>
      </div>

      {/* Layer Toggles */}
      <div className="px-3 py-2 bg-slate-900/85 border-b border-white/10 flex flex-wrap gap-1.5 shrink-0">
        {([
          { id: "terrain", label: isTa ? "நிலம்" : "Terrain", icon: Mountain },
          { id: "soil", label: isTa ? "மண்" : "Soil", icon: Layers },
          { id: "crop", label: isTa ? "பயிர்" : "Crop", icon: Sprout },
          { id: "irrigation", label: isTa ? "பாசனம்" : "Irrigation", icon: Droplets },
          { id: "weather", label: isTa ? "வானிலை" : "Weather", icon: CloudRain },
        ] as const).map((item) => {
          const IconC = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setLayer(item.id)}
              className={`min-h-[44px] px-3 py-1.5 rounded-xl text-sm font-bold flex items-center gap-1 cursor-pointer ${
                layer === item.id ? "bg-emerald-600 text-white" : "bg-white/10 text-slate-200"
              }`}
            >
              <IconC size={15} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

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
            <ambientLight intensity={0.75} />
            <directionalLight position={[12, 18, 10]} intensity={1.0} />
            <CameraPresetController preset={preset} controlsRef={controlsRef} span={span} />
            <OrbitControls ref={controlsRef} enableDamping dampingFactor={0.08} maxPolarAngle={Math.PI / 2.05} />

            {/* Base Terrain */}
            <mesh position={[0, -0.18, 0]} receiveShadow>
              <boxGeometry args={[worldW + 0.8, 0.3, worldL + 0.8]} />
              <meshStandardMaterial color="#5c4033" />
            </mesh>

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
              const zoneColor = getZone3DColor(z, farm, layer, forecastRainMm);
              const paddy = isPaddyCrop(z.crop);
              const flooded = paddy && (z.waterDepthMm ?? 0) > 0;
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

                  {/* Crop Rows (thin strips for paddy, raised rows for dry crops) */}
                  {[-0.28, 0, 0.28].map((frac, idx) => (
                    <mesh key={idx} position={[0, paddy ? 0.2 : 0.28, frac * zl * 0.78]}>
                      <boxGeometry args={[zw * 0.78, paddy ? 0.16 : 0.28, paddy ? 0.08 : 0.2]} />
                      <meshStandardMaterial color={paddy ? "#15803d" : "#22c55e"} />
                    </mesh>
                  ))}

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

        {/* Matching Colour Legend */}
        <div className="absolute bottom-3 left-3 right-3 bg-slate-900/90 border border-white/15 rounded-2xl p-3 space-y-2 pointer-events-auto">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-bold flex items-center gap-1.5">
              <Compass size={15} className="text-emerald-400" />
              {selectedZone
                ? `${selectedZone.label} • ${selectedZone.crop} • ${selectedZone.soilType} (${selectedZone.provenance})`
                : `${meta.label} (${meta.provenance})`}
            </span>
            <span className="text-sm text-amber-300 font-semibold">{meta.provenance}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {meta.legend.map((item) => (
              <span key={item.label} className="inline-flex items-center gap-1.5 text-sm text-slate-100">
                <span className="w-3.5 h-3.5 rounded-sm border border-white/30 shrink-0" style={{ backgroundColor: item.color }} />
                <span>{item.label}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default AgriTwin3DView;
