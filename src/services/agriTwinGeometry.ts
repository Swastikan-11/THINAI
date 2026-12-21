export type DataProvenanceLabel =
  | "MEASURED"
  | "FORECAST"
  | "MODEL ESTIMATE"
  | "ASSUMED"
  | "ILLUSTRATIVE"
  | "SAMPLE";

export type IrrigationSource = "canal" | "borewell" | "tank" | "rainfed";
export type IrrigationMethod = "flood" | "awd" | "drip" | "sprinkler";
export type SoilTypeV2 = "Clay Loam" | "Alluvial" | "Sandy Loam" | "Black Cotton";
export type GrowthStageV2 =
  | "Nursery / Sowing"
  | "Transplanting"
  | "Tillering"
  | "Flowering"
  | "Grain Filling"
  | "Harvest";

export type Farm2DLayer = "crop" | "soil" | "water" | "irrigation";

export interface AgriTwinZoneV2 {
  zoneId: string;
  row: number;
  col: number;
  label: string;
  /** Local metric rectangle polygon [[x,y], ...] in metres */
  polygon: Array<[number, number]>;
  areaSqM: number;
  areaHa: number;
  areaAcres: number;
  crop: string;
  variety: string;
  growthStage: GrowthStageV2;
  sowingDate: string;
  soilType: SoilTypeV2;
  /** Standing water depth in mm for paddy (>0 flooded, <0 below surface), or null for dry crops */
  waterDepthMm: number | null;
  /** Root-zone soil moisture fraction [0..1] for dry crops or unsaturated paddy */
  moistureFrac: number;
  isInlet: boolean;
  adjacentToCanal: boolean;
  provenance: DataProvenanceLabel;
  cropProvenance: DataProvenanceLabel;
  soilProvenance: DataProvenanceLabel;
  waterProvenance: DataProvenanceLabel;
  measuredAt?: string;
}

export interface AgriTwinCanalV2 {
  edge: "north" | "west" | "south" | "east";
  label: string;
  provenance: DataProvenanceLabel;
}

export interface AgriTwinFarmV2 {
  id: string;
  schemaVersion: 2;
  profileId: string;
  userId: string;
  name: string;
  isSample: boolean;
  provenance: DataProvenanceLabel;
  widthM: number;
  lengthM: number;
  areaSqM: number;
  areaHa: number;
  areaAcres: number;
  /** Optional custom outer boundary polygon [[x,y], ...] in metres */
  customPolygon?: Array<[number, number]>;
  rows: number;
  cols: number;
  slopePct: number;
  slopeProvenance: DataProvenanceLabel;
  gpsConsent: boolean;
  latitude?: number;
  longitude?: number;
  elevationM?: number;
  elevationProvenance?: DataProvenanceLabel;
  irrigationSource: IrrigationSource;
  irrigationMethod: IrrigationMethod;
  waterBudgetMm: number;
  canal?: AgriTwinCanalV2;
  zones: AgriTwinZoneV2[];
  createdAt: string;
  updatedAt: string;
  synced: boolean;
}

const SQ_M_PER_ACRE = 4046.8564224;
const SQ_M_PER_HA = 10000;
const CENTS_PER_ACRE = 100;

export function rectAreaSqM(widthM: number, lengthM: number): number {
  const w = Math.max(1, Number.isFinite(widthM) ? widthM : 0);
  const l = Math.max(1, Number.isFinite(lengthM) ? lengthM : 0);
  return Number((w * l).toFixed(2));
}

export function sqMToAcres(areaSqM: number): number {
  return Number((Math.max(0, areaSqM) / SQ_M_PER_ACRE).toFixed(4));
}

export function sqMToHa(areaSqM: number): number {
  return Number((Math.max(0, areaSqM) / SQ_M_PER_HA).toFixed(4));
}

export function sqMToCents(areaSqM: number): number {
  return Number((sqMToAcres(areaSqM) * CENTS_PER_ACRE).toFixed(2));
}

export function computePolygonAreaSqM(polygon: Array<[number, number]>): number {
  if (!Array.isArray(polygon) || polygon.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < polygon.length; i++) {
    const [x1, y1] = polygon[i];
    const [x2, y2] = polygon[(i + 1) % polygon.length];
    sum += x1 * y2 - x2 * y1;
  }
  return Number((Math.abs(sum) / 2).toFixed(2));
}

export function computePolygonBounds(polygon: Array<[number, number]>): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  widthM: number;
  lengthM: number;
} {
  if (!polygon.length) {
    return { minX: 0, minY: 0, maxX: 100, maxY: 80, widthM: 100, lengthM: 80 };
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of polygon) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return {
    minX: Number(minX.toFixed(2)),
    minY: Number(minY.toFixed(2)),
    maxX: Number(maxX.toFixed(2)),
    maxY: Number(maxY.toFixed(2)),
    widthM: Number(Math.max(10, maxX - minX).toFixed(2)),
    lengthM: Number(Math.max(10, maxY - minY).toFixed(2)),
  };
}

export function isPaddyCrop(cropName: string): boolean {
  const c = (cropName || "").toLowerCase();
  return c.includes("paddy") || c.includes("rice");
}

export function splitRectIntoGrid(params: {
  widthM: number;
  lengthM: number;
  rows: number;
  cols: number;
  crop: string;
  variety: string;
  growthStage: GrowthStageV2;
  sowingDate: string;
  soilType: SoilTypeV2;
  inletRow?: number;
  inletCol?: number;
  canalEdge?: "north" | "west" | "south" | "east";
  provenance?: DataProvenanceLabel;
}): AgriTwinZoneV2[] {
  const w = Math.max(10, Math.min(2000, params.widthM));
  const l = Math.max(10, Math.min(2000, params.lengthM));
  const rows = Math.max(1, Math.min(6, Math.round(params.rows)));
  const cols = Math.max(1, Math.min(6, Math.round(params.cols)));
  const cellW = w / cols;
  const cellL = l / rows;
  const inletR = Math.max(0, Math.min(rows - 1, params.inletRow ?? 0));
  const inletC = Math.max(0, Math.min(cols - 1, params.inletCol ?? 0));
  const prov: DataProvenanceLabel = params.provenance ?? "ASSUMED";
  const paddy = isPaddyCrop(params.crop);

  const zones: AgriTwinZoneV2[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x0 = Number((c * cellW).toFixed(2));
      const y0 = Number((r * cellL).toFixed(2));
      const x1 = Number(((c + 1) * cellW).toFixed(2));
      const y1 = Number(((r + 1) * cellL).toFixed(2));
      const polygon: Array<[number, number]> = [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
      ];
      const areaSqM = computePolygonAreaSqM(polygon);
      const adjacentToCanal =
        (params.canalEdge === "north" && r === 0) ||
        (params.canalEdge === "south" && r === rows - 1) ||
        (params.canalEdge === "west" && c === 0) ||
        (params.canalEdge === "east" && c === cols - 1);

      zones.push({
        zoneId: `z-${r}-${c}`,
        row: r,
        col: c,
        label: `R${r + 1}-C${c + 1}`,
        polygon,
        areaSqM,
        areaHa: sqMToHa(areaSqM),
        areaAcres: sqMToAcres(areaSqM),
        crop: params.crop,
        variety: params.variety,
        growthStage: params.growthStage,
        sowingDate: params.sowingDate,
        soilType: params.soilType,
        waterDepthMm: paddy ? 25 : null,
        moistureFrac: paddy ? 0.36 : 0.28,
        isInlet: r === inletR && c === inletC,
        adjacentToCanal,
        provenance: prov,
        cropProvenance: params.provenance === "SAMPLE" ? "SAMPLE" : "MEASURED",
        soilProvenance: prov,
        waterProvenance: "ASSUMED",
      });
    }
  }
  return zones;
}

export function createSamplePaddyFarmV2(profileId = "farmer-1", userId = "local_farmer"): AgriTwinFarmV2 {
  const widthM = 120;
  const lengthM = 90;
  const rows = 3;
  const cols = 4;
  const areaSqM = rectAreaSqM(widthM, lengthM);
  const now = new Date().toISOString();

  const soilPattern: SoilTypeV2[] = ["Clay Loam", "Clay Loam", "Alluvial", "Sandy Loam"];
  const stagePattern: GrowthStageV2[] = ["Tillering", "Tillering", "Transplanting", "Flowering"];
  const depthPattern: number[] = [35, 22, 10, -25];

  const baseZones = splitRectIntoGrid({
    widthM,
    lengthM,
    rows,
    cols,
    crop: "Paddy (Rice)",
    variety: "CO 51",
    growthStage: "Tillering",
    sowingDate: "2026-11-10",
    soilType: "Clay Loam",
    inletRow: 0,
    inletCol: 0,
    canalEdge: "north",
    provenance: "SAMPLE",
  });

  const zones: AgriTwinZoneV2[] = baseZones.map((z, idx) => {
    const soilType = soilPattern[(z.row + z.col) % soilPattern.length];
    const growthStage = stagePattern[z.row % stagePattern.length];
    const waterDepthMm = depthPattern[(idx + z.row) % depthPattern.length];
    const moistureFrac = waterDepthMm >= 0 ? 0.36 : Number(Math.max(0.18, 0.36 + waterDepthMm / 400).toFixed(3));
    return {
      ...z,
      soilType,
      growthStage,
      waterDepthMm,
      moistureFrac,
      provenance: "SAMPLE",
      cropProvenance: "SAMPLE",
      soilProvenance: "SAMPLE",
      waterProvenance: "SAMPLE",
    };
  });

  return {
    id: `sample-paddy-v2-${profileId}`,
    schemaVersion: 2,
    profileId,
    userId,
    name: "Sample Paddy Farm (Demo)",
    isSample: true,
    provenance: "SAMPLE",
    widthM,
    lengthM,
    areaSqM,
    areaHa: sqMToHa(areaSqM),
    areaAcres: sqMToAcres(areaSqM),
    rows,
    cols,
    slopePct: 0.8,
    slopeProvenance: "SAMPLE",
    gpsConsent: false,
    irrigationSource: "canal",
    irrigationMethod: "flood",
    waterBudgetMm: 60,
    canal: {
      edge: "north",
      label: "Canal Channel (SAMPLE)",
      provenance: "SAMPLE",
    },
    zones,
    createdAt: now,
    updatedAt: now,
    synced: false,
  };
}

export async function fetchOptionalElevationM(lat: number, lon: number): Promise<number | null> {
  try {
    const url = `https://api.open-meteo.com/v1/elevation?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const json = await res.json();
    const val = Array.isArray(json?.elevation) ? Number(json.elevation[0]) : Number(json?.elevation);
    return Number.isFinite(val) ? Math.round(val) : null;
  } catch {
    return null;
  }
}

export async function deleteFarmDataForProfile(
  profileId: string,
  database: {
    agriTwinFarmsV2: { where: (idx: string) => { equals: (v: string) => { delete: () => Promise<any>; toArray: () => Promise<Array<{ id: string }>> } } };
    agriTwinRuns: { where: (idx: string) => { equals: (v: string) => { delete: () => Promise<any> } } };
    syncQueue: { where: (idx: string) => { equals: (v: string) => { delete: () => Promise<any> } } };
  }
): Promise<{ farmsDeleted: number; runsDeleted: number; remindersDeleted: number }> {
  const existingFarms = await database.agriTwinFarmsV2.where("profileId").equals(profileId).toArray();
  const farmIds = new Set(existingFarms.map((f) => f.id));
  const farmsDeleted = Number(await database.agriTwinFarmsV2.where("profileId").equals(profileId).delete()) || 0;
  const runsDeleted = Number(await database.agriTwinRuns.where("userId").equals(profileId).delete()) || 0;
  await database.syncQueue.where("userId").equals(profileId).delete();

  let remindersDeleted = 0;
  try {
    const raw = localStorage.getItem("thinai_twin_reminders_v2");
    if (raw) {
      const list = JSON.parse(raw);
      if (Array.isArray(list)) {
        const kept = list.filter((r: any) => !farmIds.has(r.farmId));
        remindersDeleted = list.length - kept.length;
        localStorage.setItem("thinai_twin_reminders_v2", JSON.stringify(kept));
      }
    }
  } catch {}

  return { farmsDeleted, runsDeleted, remindersDeleted };
}
