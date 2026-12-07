import React, { useState, Component } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Html } from "@react-three/drei";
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

function interpolateZoneColor(zone: ZoneState, mode: HeatmapMode): string {
  if (mode === "moisture") {
    const ratio = (zone.moisture - zone.theta_wp) / Math.max(0.01, zone.theta_fc - zone.theta_wp);
    if (ratio < 0.28) return "#dc2626"; // dry / critical
    if (ratio < 0.55) return "#f59e0b"; // moderate deficit
    if (ratio < 0.85) return "#16a34a"; // optimal
    return "#0284c7"; // saturated / wet
  }
  if (mode === "stress") {
    if (zone.stress_index >= 0.6) return "#dc2626";
    if (zone.stress_index >= 0.3) return "#f59e0b";
    return "#16a34a";
  }
  // nitrogen
  if (zone.nitrogen < 35) return "#ea580c";
  if (zone.nitrogen < 48) return "#eab308";
  return "#15803d";
}

function cropHeightForStage(stage: string): number {
  const s = stage.toLowerCase();
  if (s.includes("seed") || s.includes("init")) return 0.16;
  if (s.includes("tiller") || s.includes("veg")) return 0.32;
  if (s.includes("panicle") || s.includes("flower")) return 0.48;
  return 0.56;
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
  const yOffset = zone.elevation_m * 0.08;
  const topColor = interpolateZoneColor(zone, heatmapMode);
  const plantH = cropHeightForStage(zone.stage);
  const plantColor =
    zone.stress_index > 0.55 ? "#ca8a04" : zone.stress_index > 0.3 ? "#65a30d" : "#15803d";
  const activeCrop = cropOverride || zone.crop;

  return (
    <group position={[x, yOffset, z]}>
      {/* Subsoil Cross-Section Base */}
      <mesh position={[0, showCrossSection ? -0.22 : -0.1, 0]}>
        <boxGeometry args={[1.02, showCrossSection ? 0.32 : 0.12, 1.02]} />
        <meshStandardMaterial color="#5c4033" roughness={0.95} />
      </mesh>

      {/* Topsoil Root-Zone Layer (Heatmap-colored) */}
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
        <boxGeometry args={[1.02, 0.14, 1.02]} />
        <meshStandardMaterial
          color={topColor}
          emissive={isSelected ? "#fbbf24" : hovered ? "#ffffff" : "#000000"}
          emissiveIntensity={isSelected ? 0.25 : hovered ? 0.12 : 0}
          roughness={0.75}
        />
      </mesh>

      {/* Selection Border Ring */}
      {isSelected && (
        <mesh position={[0, 0.095, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.45, 0.53, 4]} />
          <meshBasicMaterial color="#facc15" />
        </mesh>
      )}

      {/* Stylized 3D Crop Stems / Canopy (3x3 cluster per zone) */}
      {[-0.26, 0, 0.26].map((dx, i) =>
        [-0.26, 0, 0.26].map((dz, j) => (
          <mesh
            key={`${i}-${j}`}
            position={[dx, 0.09 + plantH / 2, dz]}
            castShadow
          >
            {activeCrop.toLowerCase().includes("tomato") || activeCrop.toLowerCase().includes("cotton") ? (
              <dodecahedronGeometry args={[plantH * 0.32, 0]} />
            ) : (
              <coneGeometry args={[0.075, plantH, 5]} />
            )}
            <meshStandardMaterial color={plantColor} roughness={0.65} />
          </mesh>
        ))
      )}

      {/* Hover Tooltip */}
      {hovered && (
        <Html position={[0, 0.72, 0]} center distanceFactor={6}>
          <div className="pointer-events-none bg-gray-900/95 text-white text-[10px] rounded-xl px-2.5 py-1.5 shadow-lg border border-white/15 whitespace-nowrap">
            <div className="font-bold text-emerald-300">{zone.name} ({zone.soil_type})</div>
            <div>Moisture: {(zone.moisture * 100).toFixed(1)}% • Stress: {(zone.stress_index * 100).toFixed(0)}%</div>
            <div className="text-gray-300">N: {zone.nitrogen} • P: {zone.phosphorus} • K: {zone.potassium}</div>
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

export function AgriTwin3DCanvas({
  zones,
  selectedZoneId,
  onSelectZone,
  heatmapMode,
  showSoilCrossSection,
  cropOverride,
}: AgriTwin3DCanvasProps) {
  const fallbackGrid = (
    <div className="grid grid-cols-4 gap-2 p-3 bg-[#F7FAF5] rounded-xl border border-emerald-900/10">
      {zones.map((z) => {
        const isSel = z.zone_id === selectedZoneId;
        return (
          <button
            key={z.zone_id}
            type="button"
            onClick={() => onSelectZone(z.zone_id)}
            className={`p-2 rounded-xl text-left border text-[10px] transition-all ${
              isSel ? "ring-2 ring-amber-400 border-[#1B5E20]" : "border-emerald-900/10"
            }`}
            style={{ backgroundColor: interpolateZoneColor(z, heatmapMode), color: "#fff" }}
          >
            <div className="font-bold">{z.name}</div>
            <div>{(z.moisture * 100).toFixed(1)}%</div>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="relative w-full h-[300px] sm:h-[340px] rounded-2xl overflow-hidden bg-gradient-to-b from-sky-100 via-emerald-50 to-[#e8f0e6] border border-emerald-900/15">
      <WebGLErrorBoundary fallback={fallbackGrid}>
        <Canvas camera={{ position: [4.2, 3.8, 4.4], fov: 42 }} shadows>
          <ambientLight intensity={0.75} />
          <directionalLight position={[6, 10, 5]} intensity={1.1} castShadow />
          <group position={[0, -0.1, 0]}>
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
          <OrbitControls enablePan enableZoom maxPolarAngle={Math.PI / 2.05} minDistance={3.2} maxDistance={10} />
        </Canvas>
      </WebGLErrorBoundary>

      {/* Legend Overlay */}
      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between pointer-events-none text-[10px]">
        <div className="bg-white/90 backdrop-blur-sm px-2.5 py-1 rounded-lg border border-emerald-900/10 font-semibold text-gray-700 shadow-xs">
          Drag to rotate • Scroll to zoom • Click zone
        </div>
        <div className="bg-white/90 backdrop-blur-sm px-2.5 py-1 rounded-lg border border-emerald-900/10 flex items-center gap-2 font-semibold text-gray-700 shadow-xs">
          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-600" /> Critical</span>
          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-500" /> Watch</span>
          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-green-600" /> Optimal</span>
        </div>
      </div>
    </div>
  );
}
