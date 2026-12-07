import React, { useState, useEffect, Component } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Html } from "@react-three/drei";
import { AlertTriangle, CheckCircle2, Droplets, Eye, Box, X } from "lucide-react";
import { ZoneState } from "../../services/agriTwinService";

export type HeatmapMode = "moisture" | "stress" | "nitrogen";

interface AgriTwin3DCanvasProps {
  zones: ZoneState[];
  selectedZoneId: string;
  onSelectZone: (zoneId: string) => void;
  heatmapMode: HeatmapMode;
  showSoilCrossSection: boolean;
  cropOverride?: string;
}

export function getZoneStatusInfo(zone: ZoneState, mode: HeatmapMode): {
  color: string;
  label: string;
  symbol: "critical" | "watch" | "optimal" | "wet";
} {
  if (mode === "moisture") {
    const ratio = (zone.moisture - zone.theta_wp) / Math.max(0.01, zone.theta_fc - zone.theta_wp);
    if (ratio < 0.28) return { color: "#dc2626", label: "Critical", symbol: "critical" };
    if (ratio < 0.55) return { color: "#f59e0b", label: "Watch", symbol: "watch" };
    if (ratio < 0.85) return { color: "#16a34a", label: "Optimal", symbol: "optimal" };
    return { color: "#0284c7", label: "Wet", symbol: "wet" };
  }
  if (mode === "stress") {
    if (zone.stress_index >= 0.6) return { color: "#dc2626", label: "Critical", symbol: "critical" };
    if (zone.stress_index >= 0.3) return { color: "#f59e0b", label: "Watch", symbol: "watch" };
    return { color: "#16a34a", label: "Optimal", symbol: "optimal" };
  }
  if (zone.nitrogen < 35) return { color: "#dc2626", label: "Low N", symbol: "critical" };
  if (zone.nitrogen < 48) return { color: "#f59e0b", label: "Watch", symbol: "watch" };
  return { color: "#16a34a", label: "Optimal", symbol: "optimal" };
}

function ZoneTileMesh({
  zone,
  isSelected,
  onSelect,
  heatmapMode,
  showCrossSection,
  cropOverride,
}: {
  zone: ZoneState;
  isSelected: boolean;
  onSelect: () => void;
  heatmapMode: HeatmapMode;
  showCrossSection: boolean;
  cropOverride?: string;
}) {
  const [hovered, setHovered] = useState(false);
  const x = (zone.col_idx - 1.5) * 1.12;
  const z = (zone.row_idx - 1.5) * 1.12;
  const yOffset = zone.elevation_m * 0.06;
  const { color: topColor } = getZoneStatusInfo(zone, heatmapMode);
  const activeCrop = (cropOverride || zone.crop).toLowerCase();
  const isPaddy = activeCrop.includes("paddy") || activeCrop.includes("rice");

  // Standing water / saturation ratio for flat paddy water layer
  const moistureRatio = Math.max(
    0,
    Math.min(1, (zone.moisture - zone.theta_wp) / Math.max(0.01, zone.theta_fc - zone.theta_wp))
  );
  const waterHeight = isPaddy ? Math.max(0.015, moistureRatio * 0.08) : 0;

  return (
    <group position={[x, yOffset, z]}>
      {/* Subsoil Cross-Section Base */}
      <mesh position={[0, showCrossSection ? -0.18 : -0.08, 0]}>
        <boxGeometry args={[1.0, showCrossSection ? 0.24 : 0.08, 1.0]} />
        <meshStandardMaterial color="#5c4033" roughness={0.95} />
      </mesh>

      {/* Topsoil Plot Layer (Heatmap-colored) */}
      <mesh
        position={[0, 0.02, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = "auto";
        }}
      >
        <boxGeometry args={[1.0, 0.12, 1.0]} />
        <meshStandardMaterial
          color={topColor}
          emissive={isSelected ? "#fbbf24" : hovered ? "#ffffff" : "#000000"}
          emissiveIntensity={isSelected ? 0.25 : hovered ? 0.12 : 0}
          roughness={0.75}
        />
      </mesh>

      {/* Flat Paddy Plot with Translucent Water Layer & Low Bunds (No Cone Trees) */}
      {isPaddy ? (
        <>
          <mesh position={[0, 0.08 + waterHeight / 2, 0]}>
            <boxGeometry args={[0.92, waterHeight, 0.92]} />
            <meshStandardMaterial
              color="#38bdf8"
              transparent
              opacity={0.42 + 0.25 * moistureRatio}
              roughness={0.15}
            />
          </mesh>
          {/* Subtle paddy tillers (low flat grass tufts) */}
          {[-0.25, 0, 0.25].map((dx, i) =>
            [-0.25, 0, 0.25].map((dz, j) => (
              <mesh key={`${i}-${j}`} position={[dx, 0.13, dz]}>
                <cylinderGeometry args={[0.025, 0.04, 0.12, 5]} />
                <meshStandardMaterial color={zone.stress_index > 0.5 ? "#ca8a04" : "#15803d"} roughness={0.7} />
              </mesh>
            ))
          )}
        </>
      ) : (
        /* Low crop rows for Tomato / Maize / Cotton */
        [-0.24, 0.24].map((dz, j) => (
          <mesh key={j} position={[0, 0.14, dz]}>
            <boxGeometry args={[0.8, 0.12, 0.18]} />
            <meshStandardMaterial color={zone.stress_index > 0.5 ? "#ca8a04" : "#15803d"} roughness={0.7} />
          </mesh>
        ))
      )}

      {/* Selection Border */}
      {isSelected && (
        <mesh position={[0, 0.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.46, 0.54, 4]} />
          <meshBasicMaterial color="#facc15" />
        </mesh>
      )}

      {/* Hover Tooltip */}
      {hovered && (
        <Html position={[0, 0.45, 0]} center distanceFactor={6}>
          <div className="pointer-events-none bg-gray-900/95 text-white text-xs rounded-xl px-2.5 py-1.5 shadow-lg border border-white/15 whitespace-nowrap">
            <div className="font-bold text-emerald-300">
              {zone.name} ({zone.soil_type})
            </div>
            <div>
              Moisture: {(zone.moisture * 100).toFixed(1)}% • Stress: {(zone.stress_index * 100).toFixed(0)}%
            </div>
          </div>
        </Html>
      )}
    </group>
  );
}

class WebGLErrorBoundary extends Component<
  { children: React.ReactNode; fallback: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode; fallback: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function StatusSymbolIcon({ symbol }: { symbol: "critical" | "watch" | "optimal" | "wet" }) {
  if (symbol === "critical") return <AlertTriangle size={14} aria-hidden="true" />;
  if (symbol === "watch") return <Eye size={14} aria-hidden="true" />;
  if (symbol === "wet") return <Droplets size={14} aria-hidden="true" />;
  return <CheckCircle2 size={14} aria-hidden="true" />;
}

export function AgriTwin3DCanvas({
  zones,
  selectedZoneId,
  onSelectZone,
  heatmapMode,
  showSoilCrossSection,
  cropOverride,
}: AgriTwin3DCanvasProps) {
  const [viewMode, setViewMode] = useState<"2d" | "3d">("2d");
  const [is3DInteractive, setIs3DInteractive] = useState<boolean>(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia) {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      setReducedMotion(mq.matches);
    }
  }, []);

  const grid2D = (
    <div
      className="grid grid-cols-4 gap-2 p-3 bg-[#F7FAF5] rounded-2xl border border-emerald-900/10"
      role="group"
      aria-label="4 by 4 farm zone grid"
    >
      {zones.map((z) => {
        const isSel = z.zone_id === selectedZoneId;
        const { color, label, symbol } = getZoneStatusInfo(z, heatmapMode);
        const valText =
          heatmapMode === "moisture"
            ? `${(z.moisture * 100).toFixed(0)}%`
            : heatmapMode === "stress"
            ? `${(z.stress_index * 100).toFixed(0)}%`
            : `${z.nitrogen}N`;

        return (
          <button
            key={z.zone_id}
            type="button"
            onClick={() => onSelectZone(z.zone_id)}
            aria-label={`${z.name}, ${label}, ${heatmapMode} ${valText}`}
            aria-pressed={isSel}
            className={`min-h-[60px] p-2 rounded-xl text-left border transition-all cursor-pointer flex flex-col justify-between ${
              isSel ? "ring-2 ring-amber-400 border-gray-900 shadow-sm scale-[1.02]" : "border-black/10"
            }`}
            style={{ backgroundColor: color, color: "#ffffff" }}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-bold truncate">{z.name.replace("Zone ", "")}</span>
              <StatusSymbolIcon symbol={symbol} />
            </div>
            <div className="text-sm font-extrabold leading-tight">{valText}</div>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-2.5">
      {/* 2D Default / Optional 3D Toggle Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl bg-[#F7FAF5] p-1 border border-emerald-900/10">
          <button
            type="button"
            onClick={() => {
              setViewMode("2d");
              setIs3DInteractive(false);
            }}
            className={`min-h-[44px] px-3 py-1.5 rounded-lg text-sm font-semibold cursor-pointer transition-colors ${
              viewMode === "2d" ? "bg-[#1B5E20] text-white" : "text-gray-700 hover:bg-emerald-50"
            }`}
          >
            2D Grid (Default)
          </button>
          <button
            type="button"
            onClick={() => {
              setViewMode("3d");
              setIs3DInteractive(true);
            }}
            className={`min-h-[44px] px-3 py-1.5 rounded-lg text-sm font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
              viewMode === "3d" ? "bg-[#1B5E20] text-white" : "text-gray-700 hover:bg-emerald-50"
            }`}
          >
            <Box size={15} />
            <span>3D Paddy View</span>
          </button>
        </div>

        {reducedMotion && (
          <span className="text-xs text-amber-800 font-medium">
            3D disabled (reduced-motion preference active)
          </span>
        )}
      </div>

      {/* 2D Grid or 3D Canvas */}
      {viewMode === "2d" ? (
        grid2D
      ) : (
        <div className="relative w-full h-[320px] sm:h-[360px] rounded-2xl overflow-hidden bg-gradient-to-b from-sky-100 via-emerald-50 to-[#e8f0e6] border border-emerald-900/15">
          <WebGLErrorBoundary fallback={grid2D}>
            <Canvas camera={{ position: [4.6, 4.4, 4.8], fov: 40 }} shadows>
              <ambientLight intensity={0.8} />
              <directionalLight position={[6, 10, 5]} intensity={1.1} castShadow />
              <group position={[0, 0.15, 0]}>
                {zones.map((zone) => (
                  <ZoneTileMesh
                    key={zone.zone_id}
                    zone={zone}
                    isSelected={zone.zone_id === selectedZoneId}
                    onSelect={() => onSelectZone(zone.zone_id)}
                    heatmapMode={heatmapMode}
                    showCrossSection={showSoilCrossSection}
                    cropOverride={cropOverride}
                  />
                ))}
              </group>
              <OrbitControls
                enabled={is3DInteractive}
                enablePan={is3DInteractive}
                enableZoom={is3DInteractive}
                enableRotate={is3DInteractive}
                maxPolarAngle={Math.PI / 2.1}
                minDistance={3.4}
                maxDistance={10}
              />
            </Canvas>
          </WebGLErrorBoundary>

          {/* Non-scroll-hijacking Enter / Exit 3D Controls */}
          {!is3DInteractive ? (
            <div className="absolute inset-0 flex items-end justify-center p-3 pointer-events-none">
              <button
                type="button"
                onClick={() => setIs3DInteractive(true)}
                className="pointer-events-auto min-h-[44px] px-4 py-2 rounded-xl bg-[#1B5E20] hover:bg-[#144718] text-white text-sm font-bold shadow-lg flex items-center gap-2 cursor-pointer"
              >
                <Box size={16} />
                <span>Enter 3D (Pinch / Drag)</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIs3DInteractive(false)}
              className="absolute top-3 right-3 min-h-[44px] px-3.5 py-2 rounded-xl bg-gray-900/90 text-white text-sm font-bold shadow-lg flex items-center gap-1.5 cursor-pointer"
            >
              <X size={16} />
              <span>Exit 3D</span>
            </button>
          )}
        </div>
      )}

      {/* Dedicated Legend & Hint Footer (Never Overlaps Canvas) */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F7FAF5] px-3 py-2 rounded-xl border border-emerald-900/10 text-xs font-semibold text-gray-700">
        <span>Tap any zone to inspect</span>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-red-600" />
            <AlertTriangle size={12} className="text-red-600" /> Critical
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            <Eye size={12} className="text-amber-600" /> Watch
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-green-600" />
            <CheckCircle2 size={12} className="text-green-600" /> Optimal
          </span>
          {heatmapMode === "moisture" && (
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-600" />
              <Droplets size={12} className="text-sky-600" /> Wet
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
