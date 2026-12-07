import React, { useState, useEffect, useMemo, useRef, Component } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Html } from "@react-three/drei";
import * as THREE from "three";
import {
  AlertTriangle,
  CheckCircle2,
  Droplets,
  Eye,
  Box,
  X,
  Play,
  Pause,
  RotateCcw,
  Sprout,
  CloudRain,
} from "lucide-react";
import { ZoneState, ZoneSimulationSummary } from "../../services/agriTwinService";
import { AGRI_TWIN_CROPS } from "../../services/agriTwinMcEngine";

export type HeatmapMode = "moisture" | "stress" | "nitrogen";

interface AgriTwin3DCanvasProps {
  zones: ZoneState[];
  selectedZoneId: string;
  onSelectZone: (zoneId: string) => void;
  heatmapMode: HeatmapMode;
  showSoilCrossSection: boolean;
  cropOverride?: string;
  onChangeCrop?: (crop: string) => void;
  onRunSimulation?: () => void;
  runningSim?: boolean;
  simZones?: ZoneSimulationSummary[];
  horizonDays?: number;
  rainMult?: number;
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

/**
 * Animated Weather & Irrigation Particle System (Rain + Irrigation Droplets)
 */
function WeatherParticles({ isRaining, isIrrigating }: { isRaining: boolean; isIrrigating: boolean }) {
  const rainRef = useRef<THREE.InstancedMesh>(null);
  const irrigRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const rainSeeds = useMemo(
    () =>
      Array.from({ length: 90 }, (_, i) => ({
        x: ((i * 37) % 100) / 100 * 5.2 - 2.6,
        y: ((i * 53) % 100) / 100 * 3.2 + 0.3,
        z: ((i * 71) % 100) / 100 * 5.2 - 2.6,
        speed: 2.8 + ((i * 19) % 10) * 0.18,
      })),
    []
  );

  const irrigSeeds = useMemo(
    () =>
      Array.from({ length: 48 }, (_, i) => ({
        x: ((i * 29) % 100) / 100 * 4.4 - 2.2,
        y: ((i * 41) % 100) / 100 * 0.9 + 0.2,
        z: ((i * 61) % 100) / 100 * 4.4 - 2.2,
        speed: 1.4 + ((i * 13) % 10) * 0.12,
      })),
    []
  );

  useFrame((_, delta) => {
    if (isRaining && rainRef.current) {
      rainSeeds.forEach((p, idx) => {
        p.y -= p.speed * delta;
        if (p.y < 0.05) p.y = 3.4;
        dummy.position.set(p.x, p.y, p.z);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        rainRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      rainRef.current.instanceMatrix.needsUpdate = true;
    }

    if (isIrrigating && irrigRef.current) {
      irrigSeeds.forEach((p, idx) => {
        p.y -= p.speed * delta;
        if (p.y < 0.08) p.y = 0.95;
        dummy.position.set(p.x, p.y, p.z);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        irrigRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      irrigRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      {isRaining && (
        <instancedMesh ref={rainRef} args={[undefined, undefined, rainSeeds.length]}>
          <cylinderGeometry args={[0.008, 0.008, 0.18, 4]} />
          <meshBasicMaterial color="#93c5fd" transparent opacity={0.65} />
        </instancedMesh>
      )}
      {isIrrigating && (
        <instancedMesh ref={irrigRef} args={[undefined, undefined, irrigSeeds.length]}>
          <sphereGeometry args={[0.022, 6, 6]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.8} />
        </instancedMesh>
      )}
    </>
  );
}

/**
 * Realistic Crop Foliage per Crop Type with Gentle Real-Time Wind Sway
 */
function CropCanopy({
  cropName,
  stressIndex,
  moistureRatio,
  seedOffset,
}: {
  cropName: string;
  stressIndex: number;
  moistureRatio: number;
  seedOffset: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const lower = cropName.toLowerCase();
  const isPaddy = lower.includes("paddy") || lower.includes("rice");
  const isTomato = lower.includes("tomato");
  const isMaize = lower.includes("maize") || lower.includes("corn");
  const isSugarcane = lower.includes("sugarcane");
  const isBanana = lower.includes("banana");
  const isChilli = lower.includes("chilli");
  const isMillet = lower.includes("millet") || lower.includes("ragi");
  const isGroundnut = lower.includes("groundnut") || lower.includes("peanut");
  const isTurmeric = lower.includes("turmeric");

  const healthyGreen = stressIndex > 0.6 ? "#ca8a04" : stressIndex > 0.3 ? "#65a30d" : "#15803d";
  const tipColor = stressIndex > 0.5 ? "#eab308" : "#4ade80";

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    const t = clock.getElapsedTime();
    groupRef.current.rotation.z = Math.sin(t * 1.6 + seedOffset) * 0.035;
    groupRef.current.rotation.x = Math.cos(t * 1.2 + seedOffset) * 0.02;
  });

  if (isPaddy) {
    // 3x3 paddy tiller hills with angled leaf blades & panicle tips
    return (
      <group ref={groupRef}>
        {[-0.27, 0, 0.27].map((dx, i) =>
          [-0.27, 0, 0.27].map((dz, j) => (
            <group key={`${i}-${j}`} position={[dx, 0.09, dz]}>
              <mesh position={[-0.03, 0.1, 0]} rotation={[0, 0, 0.18]}>
                <coneGeometry args={[0.022, 0.22, 5]} />
                <meshStandardMaterial color={healthyGreen} roughness={0.65} />
              </mesh>
              <mesh position={[0.03, 0.11, 0.02]} rotation={[0.15, 0, -0.18]}>
                <coneGeometry args={[0.02, 0.24, 5]} />
                <meshStandardMaterial color={tipColor} roughness={0.6} />
              </mesh>
              <mesh position={[0, 0.09, -0.03]} rotation={[-0.18, 0, 0]}>
                <coneGeometry args={[0.018, 0.19, 5]} />
                <meshStandardMaterial color={healthyGreen} roughness={0.68} />
              </mesh>
            </group>
          ))
        )}
      </group>
    );
  }

  if (isTomato) {
    // Raised rows with bushy tomato plants, wooden stakes & fruit accents
    return (
      <group ref={groupRef}>
        {[-0.22, 0.22].map((dz, j) => (
          <group key={j} position={[0, 0.09, dz]}>
            <mesh position={[0, 0.02, 0]}>
              <boxGeometry args={[0.84, 0.05, 0.22]} />
              <meshStandardMaterial color="#5c4033" roughness={0.95} />
            </mesh>
            {[-0.26, 0, 0.26].map((dx, i) => (
              <group key={i} position={[dx, 0.11, 0]}>
                <mesh position={[0, 0.06, 0]}>
                  <dodecahedronGeometry args={[0.09, 0]} />
                  <meshStandardMaterial color={healthyGreen} roughness={0.75} />
                </mesh>
                <mesh position={[0.04, 0.04, 0.06]}>
                  <sphereGeometry args={[0.025, 8, 8]} />
                  <meshStandardMaterial color={stressIndex > 0.5 ? "#f97316" : "#ef4444"} roughness={0.35} />
                </mesh>
              </group>
            ))}
          </group>
        ))}
      </group>
    );
  }

  if (isMaize) {
    // Tall maize stalks with arching broad leaves & golden tassels
    const stalkH = 0.3 + moistureRatio * 0.12;
    return (
      <group ref={groupRef}>
        {[-0.24, 0.24].map((dz, j) =>
          [-0.26, 0, 0.26].map((dx, i) => (
            <group key={`${i}-${j}`} position={[dx, 0.08, dz]}>
              <mesh position={[0, stalkH / 2, 0]}>
                <cylinderGeometry args={[0.018, 0.026, stalkH, 6]} />
                <meshStandardMaterial color={healthyGreen} roughness={0.7} />
              </mesh>
              <mesh position={[0.05, stalkH * 0.65, 0]} rotation={[0, 0, -0.7]}>
                <boxGeometry args={[0.02, 0.16, 0.05]} />
                <meshStandardMaterial color={tipColor} roughness={0.65} />
              </mesh>
              <mesh position={[-0.05, stalkH * 0.5, 0]} rotation={[0, 0, 0.7]}>
                <boxGeometry args={[0.02, 0.15, 0.05]} />
                <meshStandardMaterial color={healthyGreen} roughness={0.65} />
              </mesh>
              <mesh position={[0, stalkH + 0.03, 0]}>
                <coneGeometry args={[0.022, 0.06, 5]} />
                <meshStandardMaterial color="#facc15" roughness={0.55} />
              </mesh>
            </group>
          ))
        )}
      </group>
    );
  }

  if (isSugarcane) {
    const caneH = 0.42 + moistureRatio * 0.14;
    return (
      <group ref={groupRef}>
        {[-0.25, 0.25].map((dz, j) =>
          [-0.25, 0, 0.25].map((dx, i) => (
            <group key={`${i}-${j}`} position={[dx, 0.08, dz]}>
              <mesh position={[0, caneH / 2, 0]}>
                <cylinderGeometry args={[0.022, 0.028, caneH, 6]} />
                <meshStandardMaterial color={stressIndex > 0.5 ? "#a16207" : "#4d7c0f"} roughness={0.65} />
              </mesh>
              <mesh position={[0.06, caneH * 0.8, 0]} rotation={[0, 0, -0.65]}>
                <boxGeometry args={[0.018, 0.18, 0.04]} />
                <meshStandardMaterial color={tipColor} roughness={0.6} />
              </mesh>
              <mesh position={[-0.06, caneH * 0.72, 0]} rotation={[0, 0, 0.65]}>
                <boxGeometry args={[0.018, 0.18, 0.04]} />
                <meshStandardMaterial color={healthyGreen} roughness={0.6} />
              </mesh>
            </group>
          ))
        )}
      </group>
    );
  }

  if (isBanana) {
    return (
      <group ref={groupRef}>
        {[-0.22, 0.22].map((dx, i) =>
          [-0.22, 0.22].map((dz, j) => (
            <group key={`${i}-${j}`} position={[dx, 0.09, dz]}>
              <mesh position={[0, 0.16, 0]}>
                <cylinderGeometry args={[0.035, 0.048, 0.32, 7]} />
                <meshStandardMaterial color="#3f6212" roughness={0.75} />
              </mesh>
              {[0, 1.57, 3.14, 4.71].map((ang, k) => (
                <mesh
                  key={k}
                  position={[Math.cos(ang) * 0.11, 0.31, Math.sin(ang) * 0.11]}
                  rotation={[Math.sin(ang) * 0.55, 0, -Math.cos(ang) * 0.55]}
                >
                  <boxGeometry args={[0.22, 0.015, 0.08]} />
                  <meshStandardMaterial color={healthyGreen} roughness={0.65} />
                </mesh>
              ))}
            </group>
          ))
        )}
      </group>
    );
  }

  if (isMillet) {
    return (
      <group ref={groupRef}>
        {[-0.26, 0, 0.26].map((dx, i) =>
          [-0.26, 0, 0.26].map((dz, j) => (
            <group key={`${i}-${j}`} position={[dx, 0.08, dz]}>
              <mesh position={[0, 0.14, 0]}>
                <cylinderGeometry args={[0.012, 0.018, 0.28, 5]} />
                <meshStandardMaterial color={healthyGreen} roughness={0.7} />
              </mesh>
              <mesh position={[0.015, 0.28, 0]} rotation={[0.1, 0, -0.2]}>
                <sphereGeometry args={[0.025, 6, 6]} />
                <meshStandardMaterial color="#a16207" roughness={0.8} />
              </mesh>
            </group>
          ))
        )}
      </group>
    );
  }

  if (isChilli || isGroundnut || isTurmeric) {
    const accentColor = isChilli ? "#dc2626" : isTurmeric ? "#eab308" : "#d97706";
    return (
      <group ref={groupRef}>
        {[-0.22, 0.22].map((dz, j) =>
          [-0.25, 0, 0.25].map((dx, i) => (
            <group key={`${i}-${j}`} position={[dx, 0.09, dz]}>
              <mesh position={[0, 0.06, 0]}>
                <dodecahedronGeometry args={[0.075, 0]} />
                <meshStandardMaterial color={healthyGreen} roughness={0.75} />
              </mesh>
              <mesh position={[0.03, 0.06, 0.04]}>
                <coneGeometry args={[0.014, 0.04, 5]} />
                <meshStandardMaterial color={accentColor} roughness={0.45} />
              </mesh>
            </group>
          ))
        )}
      </group>
    );
  }

  // Cotton: woody shrubs with white boll clusters
  return (
    <group ref={groupRef}>
      {[-0.22, 0.22].map((dz, j) =>
        [-0.24, 0, 0.24].map((dx, i) => (
          <group key={`${i}-${j}`} position={[dx, 0.1, dz]}>
            <mesh position={[0, 0.08, 0]}>
              <icosahedronGeometry args={[0.085, 0]} />
              <meshStandardMaterial color={healthyGreen} roughness={0.78} />
            </mesh>
            <mesh position={[0.04, 0.11, 0.04]}>
              <sphereGeometry args={[0.026, 7, 7]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.9} />
            </mesh>
            <mesh position={[-0.04, 0.09, -0.03]}>
              <sphereGeometry args={[0.022, 7, 7]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.9} />
            </mesh>
          </group>
        ))
      )}
    </group>
  );
}

function ZoneTileMesh({
  zone,
  isSelected,
  onSelect,
  heatmapMode,
  showCrossSection,
  cropOverride,
  isIrrigating,
}: {
  zone: ZoneState;
  isSelected: boolean;
  onSelect: () => void;
  heatmapMode: HeatmapMode;
  showCrossSection: boolean;
  cropOverride?: string;
  isIrrigating: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const waterRef = useRef<THREE.Mesh>(null);
  const x = (zone.col_idx - 1.5) * 1.12;
  const z = (zone.row_idx - 1.5) * 1.12;
  const yOffset = zone.elevation_m * 0.06;
  const { color: topColor } = getZoneStatusInfo(zone, heatmapMode);
  const activeCrop = cropOverride || zone.crop;
  const isPaddy = activeCrop.toLowerCase().includes("paddy") || activeCrop.toLowerCase().includes("rice");

  const moistureRatio = Math.max(
    0,
    Math.min(1, (zone.moisture - zone.theta_wp) / Math.max(0.01, zone.theta_fc - zone.theta_wp))
  );
  const waterHeight = isPaddy ? Math.max(0.012, moistureRatio * 0.085) : 0;

  useFrame(({ clock }) => {
    if (waterRef.current && isPaddy) {
      const t = clock.getElapsedTime();
      waterRef.current.position.y = 0.08 + waterHeight / 2 + Math.sin(t * 2.2 + x + z) * 0.003;
    }
  });

  return (
    <group position={[x, yOffset, z]}>
      {/* Deep Subsoil Clay Layer */}
      {showCrossSection && (
        <mesh position={[0, -0.22, 0]} receiveShadow>
          <boxGeometry args={[1.02, 0.16, 1.02]} />
          <meshStandardMaterial color="#3e2723" roughness={0.98} />
        </mesh>
      )}

      {/* Organic Topsoil Root-Zone Layer */}
      <mesh position={[0, showCrossSection ? -0.09 : -0.05, 0]} receiveShadow>
        <boxGeometry args={[1.02, showCrossSection ? 0.1 : 0.06, 1.02]} />
        <meshStandardMaterial color="#5d4037" roughness={0.92} />
      </mesh>

      {/* Heatmap Surface Cap */}
      <mesh
        position={[0, 0.02, 0]}
        receiveShadow
        castShadow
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
        <boxGeometry args={[1.02, 0.1, 1.02]} />
        <meshStandardMaterial
          color={topColor}
          emissive={isSelected ? "#fbbf24" : isIrrigating ? "#0ea5e9" : hovered ? "#ffffff" : "#000000"}
          emissiveIntensity={isSelected ? 0.28 : isIrrigating ? 0.2 : hovered ? 0.12 : 0}
          roughness={0.78}
        />
      </mesh>

      {/* Earthen Bund Ridges for Paddy Fields */}
      {isPaddy && (
        <>
          <mesh position={[0, 0.085, -0.49]} castShadow>
            <boxGeometry args={[1.02, 0.05, 0.04]} />
            <meshStandardMaterial color="#6d4c41" roughness={0.95} />
          </mesh>
          <mesh position={[0, 0.085, 0.49]} castShadow>
            <boxGeometry args={[1.02, 0.05, 0.04]} />
            <meshStandardMaterial color="#6d4c41" roughness={0.95} />
          </mesh>
          <mesh position={[-0.49, 0.085, 0]} castShadow>
            <boxGeometry args={[0.04, 0.05, 0.94]} />
            <meshStandardMaterial color="#6d4c41" roughness={0.95} />
          </mesh>
          <mesh position={[0.49, 0.085, 0]} castShadow>
            <boxGeometry args={[0.04, 0.05, 0.94]} />
            <meshStandardMaterial color="#6d4c41" roughness={0.95} />
          </mesh>
        </>
      )}

      {/* Ponded Paddy Water Layer */}
      {isPaddy && moistureRatio > 0.22 && (
        <mesh ref={waterRef} position={[0, 0.08 + waterHeight / 2, 0]}>
          <boxGeometry args={[0.93, waterHeight, 0.93]} />
          <meshStandardMaterial
            color={moistureRatio > 0.65 ? "#0284c7" : "#38bdf8"}
            transparent
            opacity={0.38 + 0.3 * moistureRatio}
            roughness={0.12}
            metalness={0.15}
          />
        </mesh>
      )}

      {/* Realistic Animated Crop Canopy */}
      <CropCanopy
        cropName={activeCrop}
        stressIndex={zone.stress_index}
        moistureRatio={moistureRatio}
        seedOffset={zone.row_idx * 1.7 + zone.col_idx * 2.3}
      />

      {/* Selection Highlight Ring */}
      {isSelected && (
        <mesh position={[0, 0.115, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.47, 0.54, 4]} />
          <meshBasicMaterial color="#facc15" />
        </mesh>
      )}

      {/* Hover Tooltip */}
      {hovered && (
        <Html position={[0, 0.55, 0]} center distanceFactor={6}>
          <div className="pointer-events-none bg-gray-900/95 text-white text-xs rounded-xl px-2.5 py-1.5 shadow-lg border border-white/15 whitespace-nowrap">
            <div className="font-bold text-emerald-300">
              {zone.name} • {activeCrop} ({zone.soil_type})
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
  onChangeCrop,
  onRunSimulation,
  runningSim = false,
  simZones,
  horizonDays = 7,
  rainMult = 1.0,
}: AgriTwin3DCanvasProps) {
  const [viewMode, setViewMode] = useState<"2d" | "3d">("2d");
  const [is3DInteractive, setIs3DInteractive] = useState<boolean>(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);
  const [simDay, setSimDay] = useState<number>(0);
  const [isPlayingSim, setIsPlayingSim] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia) {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      setReducedMotion(mq.matches);
    }
  }, []);

  // Real-time day-by-day simulation playback loop
  useEffect(() => {
    if (!isPlayingSim) return;
    const maxDays = simZones?.[0]?.trajectory?.length ? simZones[0].trajectory.length - 1 : horizonDays;
    const timer = setInterval(() => {
      setSimDay((prev) => {
        if (prev >= maxDays) {
          setIsPlayingSim(false);
          return prev;
        }
        return prev + 1;
      });
    }, 750);
    return () => clearInterval(timer);
  }, [isPlayingSim, simZones, horizonDays]);

  // Reset playback day when new simulation arrives
  useEffect(() => {
    setSimDay(0);
  }, [simZones]);

  // Compute live zone state at current simDay
  const displayZones = useMemo(() => {
    if (!simZones || simZones.length === 0 || simDay === 0) return zones;
    return zones.map((z) => {
      const simZ = simZones.find((sz) => sz.zone_id === z.zone_id);
      const pt = simZ?.trajectory?.[simDay] || simZ?.trajectory?.[simZ.trajectory.length - 1];
      if (!pt) return z;
      return {
        ...z,
        moisture: pt.moisture,
        stress_index: pt.stress_index,
      };
    });
  }, [zones, simZones, simDay]);

  const dayTelemetry = useMemo(() => {
    const avgM =
      displayZones.reduce((acc, z) => acc + z.moisture, 0) / Math.max(1, displayZones.length);
    const avgS =
      displayZones.reduce((acc, z) => acc + z.stress_index, 0) / Math.max(1, displayZones.length);
    const samplePt = simZones?.[0]?.trajectory?.[simDay];
    const rainMm = samplePt?.precipitation_mm ?? (rainMult > 1.05 ? rainMult * 4.5 : 0);
    const irrigMm = samplePt?.irrigation_mm ?? 0;
    const etcMm = samplePt?.et_c_mm ?? 4.8;
    return {
      avgMoisturePct: (avgM * 100).toFixed(1),
      avgStressPct: (avgS * 100).toFixed(0),
      rainMm: Number(rainMm.toFixed(1)),
      irrigMm: Number(irrigMm.toFixed(1)),
      etcMm: Number(etcMm.toFixed(1)),
      isRaining: rainMm > 0.5 || (!isPlayingSim && rainMult > 1.1),
      isIrrigating: irrigMm > 0,
    };
  }, [displayZones, simZones, simDay, rainMult, isPlayingSim]);

  const maxSimDay = simZones?.[0]?.trajectory?.length ? simZones[0].trajectory.length - 1 : horizonDays;

  const grid2D = (
    <div
      className="grid grid-cols-4 gap-2 p-3 bg-[#F7FAF5] rounded-2xl border border-emerald-900/10"
      role="group"
      aria-label="4 by 4 farm zone grid"
    >
      {displayZones.map((z) => {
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
      {/* Top Toolbar: 2D/3D Toggle + Quick Crop Switcher + Run Simulation */}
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
            <span>3D Farm View</span>
          </button>
        </div>

        {/* Direct Crop Switcher & Run Simulation */}
        <div className="flex flex-wrap items-center gap-2">
          {onChangeCrop && (
            <label className="inline-flex items-center gap-1.5 bg-[#F7FAF5] border border-emerald-900/15 rounded-xl px-2.5 py-1 text-xs font-semibold text-gray-800">
              <Sprout size={14} className="text-[#1B5E20]" />
              <select
                aria-label="Switch 3D crop"
                value={cropOverride || "Paddy (Rice)"}
                onChange={(e) => onChangeCrop(e.target.value)}
                className="min-h-[36px] bg-transparent font-bold text-[#1B5E20] focus:outline-none cursor-pointer"
              >
                {AGRI_TWIN_CROPS.map((cropName) => (
                  <option key={cropName} value={cropName}>
                    {cropName}
                  </option>
                ))}
              </select>
            </label>
          )}
          {onRunSimulation && (
            <button
              type="button"
              disabled={runningSim}
              onClick={onRunSimulation}
              className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[#1B5E20] hover:bg-[#144718] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Play size={14} />
              <span>{runningSim ? "Simulating..." : "Run Sim"}</span>
            </button>
          )}
        </div>
      </div>

      {reducedMotion && (
        <div className="text-[11px] text-amber-800 font-medium">
          Reduced-motion OS preference detected (3D remains available on click).
        </div>
      )}

      {/* 2D Grid or 3D Canvas */}
      {viewMode === "2d" ? (
        grid2D
      ) : (
        <div className="relative w-full h-[360px] sm:h-[410px] rounded-2xl overflow-hidden bg-gradient-to-b from-sky-200 via-sky-100 to-emerald-50 border border-emerald-900/15">
          <WebGLErrorBoundary fallback={grid2D}>
            <Canvas camera={{ position: [4.9, 4.3, 5.1], fov: 39 }} shadows>
              <fog attach="fog" args={["#e0f2fe", 11, 26]} />
              <ambientLight intensity={0.65} />
              <hemisphereLight args={["#bae6fd", "#57534e", 0.55]} />
              <directionalLight position={[6, 11, 5]} intensity={1.25} castShadow shadow-mapSize={[1024, 1024]} />

              {/* Surrounding Farm Apron & Irrigation Channel */}
              <mesh position={[0, -0.32, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
                <planeGeometry args={[28, 28]} />
                <meshStandardMaterial color="#8d7b68" roughness={0.96} />
              </mesh>
              <mesh position={[0, -0.31, -2.65]} receiveShadow>
                <boxGeometry args={[5.4, 0.04, 0.35]} />
                <meshStandardMaterial color="#0284c7" roughness={0.2} transparent opacity={0.75} />
              </mesh>

              {/* 4x4 Spatial Farm Grid */}
              <group position={[0, 0.12, 0]}>
                {displayZones.map((zone) => (
                  <ZoneTileMesh
                    key={zone.zone_id}
                    zone={zone}
                    isSelected={zone.zone_id === selectedZoneId}
                    onSelect={() => onSelectZone(zone.zone_id)}
                    heatmapMode={heatmapMode}
                    showCrossSection={showSoilCrossSection}
                    cropOverride={cropOverride}
                    isIrrigating={dayTelemetry.isIrrigating}
                  />
                ))}
                <WeatherParticles
                  isRaining={dayTelemetry.isRaining}
                  isIrrigating={dayTelemetry.isIrrigating}
                />
              </group>

              <OrbitControls
                enabled={is3DInteractive}
                enablePan={is3DInteractive}
                enableZoom={is3DInteractive}
                enableRotate={is3DInteractive}
                maxPolarAngle={Math.PI / 2.08}
                minDistance={3.2}
                maxDistance={11}
              />
            </Canvas>
          </WebGLErrorBoundary>

          {/* Real-Time Environmental Telemetry HUD */}
          <div className="absolute top-3 left-3 bg-gray-900/80 backdrop-blur-xs text-white text-[11px] rounded-xl px-3 py-2 border border-white/15 space-y-0.5 pointer-events-none">
            <div className="flex items-center gap-2 font-bold text-emerald-300">
              <span>DAY {simDay} / {maxSimDay}</span>
              <span>•</span>
              <span>{cropOverride || "Paddy (Rice)"}</span>
              {dayTelemetry.isRaining && <CloudRain size={12} className="text-sky-300" />}
            </div>
            <div className="text-gray-200">
              Moisture {dayTelemetry.avgMoisturePct}% • Stress {dayTelemetry.avgStressPct}% • Rain {dayTelemetry.rainMm} mm • Irrig {dayTelemetry.irrigMm} mm
            </div>
          </div>

          {/* Enter / Exit 3D Controls */}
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

      {/* Real-Time Day-by-Day Simulation Playback Bar */}
      {simZones && simZones.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 bg-[#F7FAF5] px-3 py-2 rounded-xl border border-emerald-900/10 text-xs">
          <button
            type="button"
            onClick={() => {
              if (simDay >= maxSimDay) setSimDay(0);
              setIsPlayingSim(!isPlayingSim);
            }}
            className="min-h-[36px] px-3 py-1 rounded-lg bg-[#1B5E20] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {isPlayingSim ? <Pause size={13} /> : <Play size={13} />}
            <span>{isPlayingSim ? "Pause" : "Play Live"}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlayingSim(false);
              setSimDay(0);
            }}
            aria-label="Reset simulation day"
            className="min-h-[36px] px-2.5 py-1 rounded-lg bg-white border border-emerald-900/15 text-gray-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw size={13} />
          </button>
          <input
            type="range"
            aria-label="Simulation day scrubber"
            min={0}
            max={maxSimDay}
            step={1}
            value={simDay}
            onChange={(e) => {
              setIsPlayingSim(false);
              setSimDay(Number(e.target.value));
            }}
            className="flex-1 min-w-[120px] accent-[#1B5E20] cursor-pointer"
          />
          <span className="font-bold text-[#1B5E20] shrink-0">
            Day {simDay}/{maxSimDay}
          </span>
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
