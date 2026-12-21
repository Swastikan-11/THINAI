import React, { Suspense, lazy, useEffect, useState } from "react";
import { Droplets, Sprout, Layers, MapPin, X, Check, Edit3, Grid, Box } from "lucide-react";

const AgriTwin3DView = lazy(() => import("./AgriTwin3DView"));
import { db } from "../../services/db";
import { AppLanguage, t, getLanguageOption } from "../../services/i18n";
import { formatAreaFromAcres } from "../../services/farmerUXService";
import {
  AgriTwinFarmV2,
  AgriTwinZoneV2,
  Farm2DLayer,
  GrowthStageV2,
  IrrigationMethod,
  IrrigationSource,
  SoilTypeV2,
  createSamplePaddyFarmV2,
  computePolygonAreaSqM,
  computePolygonBounds,
  deleteFarmDataForProfile,
  fetchOptionalElevationM,
  isPaddyCrop,
  rectAreaSqM,
  splitRectIntoGrid,
  sqMToAcres,
  sqMToHa,
} from "../../services/agriTwinGeometry";

const SOIL_TYPES: SoilTypeV2[] = ["Clay Loam", "Alluvial", "Sandy Loam", "Black Cotton"];
const GROWTH_STAGES: GrowthStageV2[] = [
  "Nursery / Sowing",
  "Transplanting",
  "Tillering",
  "Flowering",
  "Grain Filling",
  "Harvest",
];
const CROP_OPTIONS = ["Paddy (Rice)", "Tomato", "Maize", "Cotton", "Groundnut", "Sugarcane"];

interface AgriTwinFarm2DProps {
  profileId?: string;
  userId?: string;
  language: AppLanguage;
  onFarmChange?: (farm: AgriTwinFarmV2) => void;
}

export function AgriTwinFarm2D({
  profileId = "farmer-1",
  userId = "local_farmer",
  language,
  onFarmChange,
}: AgriTwinFarm2DProps) {
  const isRtl = getLanguageOption(language).rtl;
  const isTa = language === "Tamil";
  const [farm, setFarm] = useState<AgriTwinFarmV2 | null>(null);
  const [mode, setMode] = useState<"map" | "edit">("map");
  const [show3D, setShow3D] = useState(false);
  const [layer, setLayer] = useState<Farm2DLayer>("water");
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  // Editor state
  const [editName, setEditName] = useState("My Farm");
  const [editWidth, setEditWidth] = useState("100");
  const [editLength, setEditLength] = useState("80");
  const [editRows, setEditRows] = useState("3");
  const [editCols, setEditCols] = useState("3");
  const [editCrop, setEditCrop] = useState("Paddy (Rice)");
  const [editVariety, setEditVariety] = useState("CO 51");
  const [editStage, setEditStage] = useState<GrowthStageV2>("Tillering");
  const [editSowingDate, setEditSowingDate] = useState("2026-11-10");
  const [editSoil, setEditSoil] = useState<SoilTypeV2>("Clay Loam");
  const [editSlope, setEditSlope] = useState("0.5");
  const [editIrrigSource, setEditIrrigSource] = useState<IrrigationSource>("canal");
  const [editIrrigMethod, setEditIrrigMethod] = useState<IrrigationMethod>("flood");
  const [editWaterBudget, setEditWaterBudget] = useState("60");
  const [editGpsConsent, setEditGpsConsent] = useState(false);
  const [drawMode, setDrawMode] = useState<"rect" | "polygon">("rect");
  const [dragStart, setDragStart] = useState<[number, number] | null>(null);
  const [rectPreview, setRectPreview] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [polyPoints, setPolyPoints] = useState<Array<[number, number]>>([]);

  const CANVAS_SIZE_M = 200;
  const toMetres = (e: React.PointerEvent<SVGSVGElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(CANVAS_SIZE_M, Math.round((((e.clientX - r.left) / Math.max(1, r.width)) * CANVAS_SIZE_M) / 5) * 5));
    const y = Math.max(0, Math.min(CANVAS_SIZE_M, Math.round((((e.clientY - r.top) / Math.max(1, r.height)) * CANVAS_SIZE_M) / 5) * 5));
    return [x, y];
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const [x, y] = toMetres(e);
    if (drawMode === "rect") {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragStart([x, y]);
      setRectPreview({ x0: x, y0: y, x1: x, y1: y });
      setPolyPoints([]);
    } else {
      const next = [...polyPoints, [x, y] as [number, number]];
      setPolyPoints(next);
      setRectPreview(null);
      if (next.length >= 3) {
        const b = computePolygonBounds(next);
        setEditWidth(String(Math.round(b.widthM)));
        setEditLength(String(Math.round(b.lengthM)));
      }
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (drawMode !== "rect" || !dragStart) return;
    const [x, y] = toMetres(e);
    setRectPreview({ x0: dragStart[0], y0: dragStart[1], x1: x, y1: y });
  };

  const handleCanvasPointerUp = () => {
    if (drawMode !== "rect" || !dragStart || !rectPreview) return;
    const w = Math.max(10, Math.abs(rectPreview.x1 - rectPreview.x0));
    const l = Math.max(10, Math.abs(rectPreview.y1 - rectPreview.y0));
    setEditWidth(String(Math.round(w)));
    setEditLength(String(Math.round(l)));
    setDragStart(null);
  };

  const hydrateEditor = (f: AgriTwinFarmV2) => {
    setEditName(f.name);
    setEditWidth(String(f.widthM));
    setEditLength(String(f.lengthM));
    setEditRows(String(f.rows));
    setEditCols(String(f.cols));
    setEditCrop(f.zones[0]?.crop || "Paddy (Rice)");
    setEditVariety(f.zones[0]?.variety || "CO 51");
    setEditStage(f.zones[0]?.growthStage || "Tillering");
    setEditSowingDate(f.zones[0]?.sowingDate || "2026-11-10");
    setEditSoil(f.zones[0]?.soilType || "Clay Loam");
    setEditSlope(String(f.slopePct));
    setEditIrrigSource(f.irrigationSource);
    setEditIrrigMethod(f.irrigationMethod);
    setEditWaterBudget(String(f.waterBudgetMm));
    setEditGpsConsent(f.gpsConsent);
  };

  const persistFarm = async (next: AgriTwinFarmV2) => {
    setFarm(next);
    onFarmChange?.(next);
    try {
      await db.agriTwinFarmsV2.put(next);
    } catch {
      // Graceful fallback when IndexedDB is unavailable in test environments
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await db.agriTwinFarmsV2.where("profileId").equals(profileId).toArray();
        if (!cancelled && list.length > 0) {
          const latest = list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
          setFarm(latest);
          hydrateEditor(latest);
          onFarmChange?.(latest);
          return;
        }
      } catch {
        // Fallback to sample farm
      }
      if (!cancelled) {
        const sample = createSamplePaddyFarmV2(profileId, userId);
        await persistFarm(sample);
        hydrateEditor(sample);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId]);

  const handleDeleteFarmData = async () => {
    const confirmed =
      typeof window === "undefined" ||
      window.confirm(
        isTa
          ? "இந்த விவசாயியின் அனைத்து பண்ணை தரவுகளையும் நீக்கவா?"
          : "Delete all farm data, runs, and offline reminders for this profile?"
      );
    if (!confirmed) return;
    await deleteFarmDataForProfile(profileId, db);
    const sample = createSamplePaddyFarmV2(profileId, userId);
    await persistFarm(sample);
    hydrateEditor(sample);
    setSelectedZoneId(null);
    setSavedToast(isTa ? "பண்ணை தரவு நீக்கப்பட்டது" : "Farm data deleted for this profile.");
    setTimeout(() => setSavedToast(null), 3000);
  };

  const handleLoadSampleFarm = async () => {
    const sample = createSamplePaddyFarmV2(profileId, userId);
    await persistFarm(sample);
    hydrateEditor(sample);
    setSelectedZoneId(sample.zones[0]?.zoneId || null);
    setMode("map");
    setSavedToast(t("twinSampleNotice", language));
    setTimeout(() => setSavedToast(null), 3000);
  };

  const handleSaveEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    const customPoly = drawMode === "polygon" && polyPoints.length >= 3 ? polyPoints : undefined;
    const polyBounds = customPoly ? computePolygonBounds(customPoly) : null;
    const w = polyBounds ? Math.max(10, polyBounds.widthM) : Math.max(10, Number(editWidth) || 100);
    const l = polyBounds ? Math.max(10, polyBounds.lengthM) : Math.max(10, Number(editLength) || 80);
    const r = Math.max(1, Math.min(6, Number(editRows) || 3));
    const c = Math.max(1, Math.min(6, Number(editCols) || 3));
    const areaSqM = customPoly ? computePolygonAreaSqM(customPoly) : rectAreaSqM(w, l);
    const now = new Date().toISOString();

    let latitude: number | undefined;
    let longitude: number | undefined;
    let elevationM: number | undefined;
    let elevationProvenance: AgriTwinFarmV2["elevationProvenance"];

    if (editGpsConsent && typeof navigator !== "undefined" && navigator.geolocation) {
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 5000 })
        );
        latitude = Number(pos.coords.latitude.toFixed(5));
        longitude = Number(pos.coords.longitude.toFixed(5));
        const elev = await fetchOptionalElevationM(latitude, longitude);
        if (elev !== null) {
          elevationM = elev;
          elevationProvenance = "FORECAST";
        }
      } catch {
        // Optional GPS denied or unavailable — proceed with manual slope
      }
    }

    const zones = splitRectIntoGrid({
      widthM: w,
      lengthM: l,
      rows: r,
      cols: c,
      crop: editCrop,
      variety: editVariety.trim() || "Local",
      growthStage: editStage,
      sowingDate: editSowingDate,
      soilType: editSoil,
      inletRow: 0,
      inletCol: 0,
      canalEdge: editIrrigSource === "canal" ? "north" : undefined,
      provenance: "MEASURED",
    });

    const nextFarm: AgriTwinFarmV2 = {
      id: `farm-v2-${profileId}`,
      schemaVersion: 2,
      profileId,
      userId,
      name: editName.trim() || "My Farm",
      isSample: false,
      provenance: "MEASURED",
      widthM: w,
      lengthM: l,
      areaSqM,
      areaHa: sqMToHa(areaSqM),
      areaAcres: sqMToAcres(areaSqM),
      customPolygon: customPoly,
      rows: r,
      cols: c,
      slopePct: Math.max(0, Math.min(30, Number(editSlope) || 0)),
      slopeProvenance: "MEASURED",
      gpsConsent: editGpsConsent,
      latitude,
      longitude,
      elevationM,
      elevationProvenance,
      irrigationSource: editIrrigSource,
      irrigationMethod: editIrrigMethod,
      waterBudgetMm: Math.max(10, Math.min(250, Number(editWaterBudget) || 60)),
      canal:
        editIrrigSource === "canal"
          ? { edge: "north", label: t("twinCanalLabel", language), provenance: "MEASURED" }
          : undefined,
      zones,
      createdAt: farm?.createdAt || now,
      updatedAt: now,
      synced: false,
    };

    await persistFarm(nextFarm);
    setSelectedZoneId(zones[0]?.zoneId || null);
    setMode("map");
    setSavedToast(t("twinSavedNotice", language));
    setTimeout(() => setSavedToast(null), 3000);
  };

  const handleMarkInlet = async (zoneId: string) => {
    if (!farm) return;
    const zones = farm.zones.map((z) => ({ ...z, isInlet: z.zoneId === zoneId }));
    await persistFarm({ ...farm, zones, updatedAt: new Date().toISOString() });
  };

  const handleUpdateZone = async (zoneId: string, patch: Partial<AgriTwinZoneV2>) => {
    if (!farm) return;
    const zones = farm.zones.map((z) => (z.zoneId === zoneId ? { ...z, ...patch } : z));
    await persistFarm({ ...farm, zones, updatedAt: new Date().toISOString() });
  };

  if (!farm) return null;

  const selectedZone = farm.zones.find((z) => z.zoneId === selectedZoneId) || null;

  const getZoneVisual = (z: AgriTwinZoneV2) => {
    if (layer === "soil") {
      if (z.soilType === "Clay Loam") return { cls: "bg-amber-100 border-amber-500 text-amber-950", icon: "🧱", text: z.soilType };
      if (z.soilType === "Alluvial") return { cls: "bg-stone-200 border-stone-500 text-stone-900", icon: "🪨", text: z.soilType };
      if (z.soilType === "Sandy Loam") return { cls: "bg-yellow-100 border-yellow-500 text-yellow-950", icon: "🏖️", text: z.soilType };
      return { cls: "bg-slate-200 border-slate-600 text-slate-900", icon: "⬛", text: z.soilType };
    }
    if (layer === "crop") {
      return {
        cls: "bg-emerald-100 border-emerald-600 text-emerald-950",
        icon: "🌾",
        text: `${z.crop.split(" ")[0]} • ${z.growthStage}`,
      };
    }
    if (layer === "irrigation") {
      if (z.isInlet) return { cls: "bg-blue-200 border-blue-700 text-blue-950", icon: "🚰", text: t("twinInletLabel", language) };
      if (z.adjacentToCanal) return { cls: "bg-sky-100 border-sky-500 text-sky-950", icon: "〰️", text: t("twinCanalLabel", language) };
      return { cls: "bg-slate-50 border-slate-300 text-slate-800", icon: "💧", text: farm.irrigationMethod.toUpperCase() };
    }
    // Water layer
    const paddy = isPaddyCrop(z.crop);
    if (paddy && z.waterDepthMm !== null) {
      if (z.waterDepthMm >= 15) return { cls: "bg-sky-200 border-sky-600 text-sky-950", icon: "🌊", text: `${z.waterDepthMm} mm` };
      if (z.waterDepthMm >= 0) return { cls: "bg-cyan-100 border-cyan-600 text-cyan-950", icon: "💧", text: `${z.waterDepthMm} mm` };
      return { cls: "bg-amber-100 border-amber-600 text-amber-950", icon: "⚠️", text: `${z.waterDepthMm} mm` };
    }
    const pct = Math.round(z.moistureFrac * 100);
    return {
      cls: pct < 22 ? "bg-amber-100 border-amber-600 text-amber-950" : "bg-emerald-100 border-emerald-600 text-emerald-950",
      icon: pct < 22 ? "⚠️" : "💧",
      text: `${pct}%`,
    };
  };

  return (
    <section
      dir={isRtl ? "rtl" : "ltr"}
      data-testid="agri-twin-2d-section"
      aria-label={t("twinV2Title", language)}
      className="bg-white rounded-2xl border border-emerald-900/15 p-3.5 shadow-xs space-y-3"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <h2 className="text-base font-extrabold text-gray-900 truncate">{farm.name}</h2>
            <span
              data-testid="twin-v2-provenance-badge"
              className={`text-sm font-bold px-2 py-0.5 rounded-full ${
                farm.isSample
                  ? "bg-amber-100 text-amber-900 border border-amber-300"
                  : "bg-emerald-100 text-emerald-900 border border-emerald-300"
              }`}
            >
              {farm.provenance}
            </span>
          </div>
          <p className="text-sm text-gray-600">
            {formatAreaFromAcres(farm.areaAcres, undefined, isTa)} • {farm.widthM}m × {farm.lengthM}m • {farm.rows}×{farm.cols}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleLoadSampleFarm}
            className="min-h-[44px] px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-950 text-sm font-bold cursor-pointer"
          >
            {t("twinSampleFarmBtn", language)}
          </button>
          <button
            type="button"
            onClick={() => setShow3D(true)}
            data-testid="view-in-3d-btn"
            className="min-h-[44px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold flex items-center gap-1 cursor-pointer"
          >
            <Box size={15} />
            <span>{isTa ? "3D காட்சி" : "View in 3D"}</span>
          </button>
          <button
            type="button"
            onClick={() => setMode(mode === "map" ? "edit" : "map")}
            className="min-h-[44px] px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold flex items-center gap-1 cursor-pointer"
          >
            {mode === "map" ? <Edit3 size={15} /> : <Grid size={15} />}
            <span>{mode === "map" ? t("twinEditFarmBtn", language) : t("twinMap2DBtn", language)}</span>
          </button>
        </div>
      </div>

      {savedToast && (
        <div role="status" className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm font-semibold">
          {savedToast}
        </div>
      )}

      {farm.isSample && (
        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-sm font-semibold">
          {t("twinSampleNotice", language)}
        </div>
      )}

      {/* DEFAULT: 2D ZONE MAP */}
      {mode === "map" ? (
        <div className="space-y-2.5">
          {/* Layer Toggle Bar */}
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Map layers">
            {([
              { id: "water", label: t("twinLayerWater", language), icon: Droplets },
              { id: "crop", label: t("twinLayerCrop", language), icon: Sprout },
              { id: "soil", label: t("twinLayerSoil", language), icon: Layers },
              { id: "irrigation", label: t("twinLayerIrrig", language), icon: MapPin },
            ] as const).map((item) => {
              const IconC = item.icon;
              const active = layer === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setLayer(item.id)}
                  className={`min-h-[44px] px-3 py-1.5 rounded-xl text-sm font-bold border flex items-center gap-1.5 cursor-pointer ${
                    active
                      ? "bg-emerald-700 text-white border-emerald-800"
                      : "bg-slate-50 text-gray-800 border-gray-200 hover:bg-slate-100"
                  }`}
                >
                  <IconC size={15} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Canal Channel Indicator */}
          {farm.canal && (
            <div className="rounded-xl bg-sky-100 border border-sky-400 px-3 py-1.5 text-sm font-bold text-sky-950 flex items-center justify-between">
              <span>〰️ {farm.canal.label}</span>
              <span className="text-sm font-semibold">{farm.canal.provenance}</span>
            </div>
          )}

          {/* Zone Grid */}
          <div
            className="grid gap-1.5"
            style={{ gridTemplateColumns: `repeat(${farm.cols}, minmax(0, 1fr))` }}
          >
            {farm.zones.map((z) => {
              const vis = getZoneVisual(z);
              const isSelected = selectedZoneId === z.zoneId;
              return (
                <button
                  key={z.zoneId}
                  type="button"
                  onClick={() => setSelectedZoneId(z.zoneId)}
                  aria-pressed={isSelected}
                  className={`min-h-[76px] p-1.5 rounded-xl border-2 text-center flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${vis.cls} ${
                    isSelected ? "ring-2 ring-emerald-900 scale-[1.01]" : ""
                  }`}
                >
                  <span className="text-sm font-extrabold leading-tight flex items-center gap-1">
                    {z.isInlet && <span aria-label={t("twinInletLabel", language)}>🚰</span>}
                    {z.label}
                  </span>
                  <span className="text-sm leading-tight" aria-hidden="true">{vis.icon}</span>
                  <span className="text-sm font-bold leading-tight truncate max-w-full">{vis.text}</span>
                </button>
              );
            })}
          </div>

          {/* Zone Detail Card */}
          {selectedZone && (
            <div
              data-testid="twin-v2-zone-card"
              className="rounded-2xl border border-emerald-900/20 bg-slate-50 p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2 border-b border-gray-200 pb-2">
                <div>
                  <h3 className="text-base font-extrabold text-gray-900">
                    {selectedZone.label} • {formatAreaFromAcres(selectedZone.areaAcres, undefined, isTa)}
                  </h3>
                  <span className="text-sm font-semibold text-amber-900 bg-amber-100 px-2 py-0.5 rounded-full">
                    {selectedZone.provenance}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label={t("twinCloseZone", language)}
                  onClick={() => setSelectedZoneId(null)}
                  className="min-w-[44px] min-h-[44px] rounded-full bg-white border border-gray-200 flex items-center justify-center text-gray-700 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 text-sm">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">{t("twinLayerCrop", language)}</label>
                  <select
                    value={selectedZone.crop}
                    onChange={(e) =>
                      handleUpdateZone(selectedZone.zoneId, {
                        crop: e.target.value,
                        waterDepthMm: isPaddyCrop(e.target.value) ? (selectedZone.waterDepthMm ?? 20) : null,
                        cropProvenance: "MEASURED",
                      })
                    }
                    className="w-full p-2 rounded-xl border border-gray-300 bg-white text-base"
                  >
                    {CROP_OPTIONS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">{t("twinLayerSoil", language)}</label>
                  <select
                    value={selectedZone.soilType}
                    onChange={(e) =>
                      handleUpdateZone(selectedZone.zoneId, {
                        soilType: e.target.value as SoilTypeV2,
                        soilProvenance: "MEASURED",
                      })
                    }
                    className="w-full p-2 rounded-xl border border-gray-300 bg-white text-base"
                  >
                    {SOIL_TYPES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-gray-800">
                <span>
                  {isPaddyCrop(selectedZone.crop) && selectedZone.waterDepthMm !== null
                    ? `${t("twinLayerWater", language)}: ${selectedZone.waterDepthMm} mm (${selectedZone.waterProvenance})`
                    : `${t("twinLayerWater", language)}: ${Math.round(selectedZone.moistureFrac * 100)}% (${selectedZone.waterProvenance})`}
                </span>
                <button
                  type="button"
                  onClick={() => handleMarkInlet(selectedZone.zoneId)}
                  className="min-h-[44px] px-3 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-sm font-bold flex items-center gap-1 cursor-pointer"
                >
                  {selectedZone.isInlet && <Check size={15} />}
                  <span>{t("twinMarkInlet", language)}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* ONE-HANDED 2D FARM EDITOR (NO IMAGE UPLOAD) */
        <form onSubmit={handleSaveEditor} className="space-y-3 text-sm">
          <p className="text-sm text-gray-600">{t("twinNoImageUpload", language)}</p>

          {/* Interactive 2D Draw Canvas (Drag Rectangle or Custom Polygon) */}
          <div className="rounded-2xl border border-emerald-900/20 bg-slate-50 p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => { setDrawMode("rect"); setPolyPoints([]); }}
                  className={`min-h-[44px] px-3 py-1.5 rounded-xl text-sm font-bold border cursor-pointer ${
                    drawMode === "rect" ? "bg-emerald-700 text-white border-emerald-800" : "bg-white text-gray-800 border-gray-300"
                  }`}
                >
                  {isTa ? "செவ்வகம் இழுக்கவும்" : "Drag Rectangle"}
                </button>
                <button
                  type="button"
                  onClick={() => { setDrawMode("polygon"); setRectPreview(null); }}
                  className={`min-h-[44px] px-3 py-1.5 rounded-xl text-sm font-bold border cursor-pointer ${
                    drawMode === "polygon" ? "bg-emerald-700 text-white border-emerald-800" : "bg-white text-gray-800 border-gray-300"
                  }`}
                >
                  {isTa ? "பலகோணம் வரை" : "Draw Polygon"}
                </button>
              </div>
              <div className="flex gap-1.5">
                {drawMode === "polygon" && polyPoints.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setPolyPoints((p) => p.slice(0, -1))}
                    className="min-h-[44px] px-2.5 py-1 rounded-xl bg-white border border-gray-300 text-sm font-bold text-gray-800 cursor-pointer"
                  >
                    Undo
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => { setRectPreview(null); setPolyPoints([]); }}
                  className="min-h-[44px] px-2.5 py-1 rounded-xl bg-white border border-gray-300 text-sm font-bold text-gray-800 cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>

            <svg
              data-testid="farm-2d-draw-canvas"
              viewBox={`0 0 ${CANVAS_SIZE_M} ${CANVAS_SIZE_M}`}
              className="w-full h-48 rounded-xl bg-emerald-50/70 border-2 border-dashed border-emerald-700/40 select-none"
              style={{ touchAction: "none" }}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
            >
              {/* Subtle 25m grid lines */}
              {[25, 50, 75, 100, 125, 150, 175].map((g) => (
                <g key={g} stroke="#cbd5e1" strokeWidth="0.6">
                  <line x1={g} y1={0} x2={g} y2={CANVAS_SIZE_M} />
                  <line x1={0} y1={g} x2={CANVAS_SIZE_M} y2={g} />
                </g>
              ))}
              {rectPreview && (
                <rect
                  x={Math.min(rectPreview.x0, rectPreview.x1)}
                  y={Math.min(rectPreview.y0, rectPreview.y1)}
                  width={Math.max(4, Math.abs(rectPreview.x1 - rectPreview.x0))}
                  height={Math.max(4, Math.abs(rectPreview.y1 - rectPreview.y0))}
                  fill="rgba(21,128,61,0.22)"
                  stroke="#15803d"
                  strokeWidth="2"
                />
              )}
              {polyPoints.length >= 2 && (
                <polygon
                  points={polyPoints.map(([px, py]) => `${px},${py}`).join(" ")}
                  fill="rgba(21,128,61,0.22)"
                  stroke="#15803d"
                  strokeWidth="2"
                />
              )}
              {polyPoints.map(([px, py], i) => (
                <circle key={i} cx={px} cy={py} r="4.5" fill="#14532d" stroke="#ffffff" strokeWidth="1.5" />
              ))}
            </svg>
            <p className="text-sm text-gray-700 font-semibold">
              {drawMode === "polygon"
                ? polyPoints.length >= 3
                  ? `Polygon: ${polyPoints.length} corners • ${formatAreaFromAcres(sqMToAcres(computePolygonAreaSqM(polyPoints)), undefined, isTa)}`
                  : `Tap ${3 - polyPoints.length} more corner(s) on the 200m × 200m grid`
                : `Size: ${editWidth}m × ${editLength}m • ${formatAreaFromAcres(sqMToAcres(rectAreaSqM(Number(editWidth) || 0, Number(editLength) || 0)), undefined, isTa)}`}
            </p>
          </div>

          <div>
            <label className="block font-bold text-gray-800 mb-1">{t("twinFarmName", language)}</label>
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full p-2.5 rounded-xl border border-gray-300 bg-white text-base"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-bold text-gray-800 mb-1">{t("twinWidthM", language)}</label>
              <input
                type="number"
                min={10}
                max={2000}
                value={editWidth}
                onChange={(e) => setEditWidth(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-gray-300 bg-white text-base"
              />
            </div>
            <div>
              <label className="block font-bold text-gray-800 mb-1">{t("twinLengthM", language)}</label>
              <input
                type="number"
                min={10}
                max={2000}
                value={editLength}
                onChange={(e) => setEditLength(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-gray-300 bg-white text-base"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-bold text-gray-800 mb-1">{t("twinRows", language)}</label>
              <input
                type="number"
                min={1}
                max={6}
                value={editRows}
                onChange={(e) => setEditRows(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-gray-300 bg-white text-base"
              />
            </div>
            <div>
              <label className="block font-bold text-gray-800 mb-1">{t("twinCols", language)}</label>
              <input
                type="number"
                min={1}
                max={6}
                value={editCols}
                onChange={(e) => setEditCols(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-gray-300 bg-white text-base"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-bold text-gray-800 mb-1">{t("twinLayerCrop", language)}</label>
              <select
                value={editCrop}
                onChange={(e) => setEditCrop(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-gray-300 bg-white text-base"
              >
                {CROP_OPTIONS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-gray-800 mb-1">{t("twinLayerSoil", language)}</label>
              <select
                value={editSoil}
                onChange={(e) => setEditSoil(e.target.value as SoilTypeV2)}
                className="w-full p-2.5 rounded-xl border border-gray-300 bg-white text-base"
              >
                {SOIL_TYPES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-bold text-gray-800 mb-1">{t("cropStage", language)}</label>
              <select
                value={editStage}
                onChange={(e) => setEditStage(e.target.value as GrowthStageV2)}
                className="w-full p-2.5 rounded-xl border border-gray-300 bg-white text-base"
              >
                {GROWTH_STAGES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-gray-800 mb-1">{t("sowingDate", language)}</label>
              <input
                type="date"
                value={editSowingDate}
                onChange={(e) => setEditSowingDate(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-gray-300 bg-white text-base"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-bold text-gray-800 mb-1">{t("twinIrrigSource", language)}</label>
              <select
                value={editIrrigSource}
                onChange={(e) => setEditIrrigSource(e.target.value as IrrigationSource)}
                className="w-full p-2.5 rounded-xl border border-gray-300 bg-white text-base"
              >
                <option value="canal">Canal</option>
                <option value="borewell">Borewell</option>
                <option value="tank">Tank</option>
                <option value="rainfed">Rainfed</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-gray-800 mb-1">{t("twinIrrigMethod", language)}</label>
              <select
                value={editIrrigMethod}
                onChange={(e) => setEditIrrigMethod(e.target.value as IrrigationMethod)}
                className="w-full p-2.5 rounded-xl border border-gray-300 bg-white text-base"
              >
                <option value="flood">Flood / Bunded</option>
                <option value="awd">AWD</option>
                <option value="drip">Drip</option>
                <option value="sprinkler">Sprinkler</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-bold text-gray-800 mb-1">{t("twinSlopePct", language)}</label>
              <input
                type="number"
                step="0.1"
                min={0}
                max={30}
                value={editSlope}
                onChange={(e) => setEditSlope(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-gray-300 bg-white text-base"
              />
            </div>
            <div>
              <label className="block font-bold text-gray-800 mb-1">{t("twinWaterBudgetMm", language)}</label>
              <input
                type="number"
                min={10}
                max={250}
                value={editWaterBudget}
                onChange={(e) => setEditWaterBudget(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-gray-300 bg-white text-base"
              />
            </div>
          </div>

          <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-gray-200 cursor-pointer min-h-[44px]">
            <input
              type="checkbox"
              checked={editGpsConsent}
              onChange={(e) => setEditGpsConsent(e.target.checked)}
              className="mt-1 w-5 h-5"
            />
            <span className="text-sm text-gray-800">
              {t("twinGpsConsent", language)}
              <span className="block text-sm text-gray-600 mt-0.5">{t("twinElevationNote", language)}</span>
            </span>
          </label>

          <button
            type="submit"
            className="w-full min-h-[44px] py-3 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-base cursor-pointer"
          >
            {t("twinSaveFarmBtn", language)}
          </button>

          <button
            type="button"
            onClick={handleDeleteFarmData}
            data-testid="delete-farm-data-btn"
            className="w-full min-h-[44px] py-2.5 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-900 font-bold text-sm cursor-pointer"
          >
            {isTa ? "எனது பண்ணை தரவை நீக்கு" : "Delete my farm data"}
          </button>
        </form>
      )}

      {show3D && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 bg-slate-950/90 text-white flex items-center justify-center text-sm font-bold">
              {isTa ? "3D காட்சி ஏற்றப்படுகிறது..." : "Loading optional 3D view..."}
            </div>
          }
        >
          <AgriTwin3DView
            farm={farm}
            language={language}
            onExit={() => setShow3D(false)}
          />
        </Suspense>
      )}
    </section>
  );
}
