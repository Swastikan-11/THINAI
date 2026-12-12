import React, { useState, useMemo } from "react";
import {
  ArrowLeft,
  BookOpen,
  Bug,
  Sprout,
  AlertTriangle,
  Search,
  Volume2,
  Share2,
  Thermometer,
  Sun,
  CloudRain,
  Droplets,
  Clock,
  Layers,
  Calculator,
  Sliders,
  TrendingUp,
  Handshake,
  ShieldAlert,
  ChevronRight,
  Calendar,
  ExternalLink,
  CheckCircle2,
  Shield,
  Info,
} from "lucide-react";
import { UNIFIED_CROP_CATALOG, resolveCropEntry } from "../../services/cropCatalog";
import {
  getCropAgronomicProfile,
  getCultivationTasksForCrop,
  generateStageTimeline,
  PEST_SCOUTING_GUIDES,
} from "../../services/cropLibraryData";
import { CropSelectorDropdown } from "./CropSelectorDropdown";
import type { CropHealthEntry } from "./CropHealthLibrary";

type LibrarySection = "hub" | "crops" | "crop-detail" | "diseases" | "tips" | "alerts";

interface PlantixLibraryHubProps {
  healthEntries: CropHealthEntry[];
  language?: string;
  initialCrop?: string;
  onNavigate?: (dest: string) => void;
}

export function PlantixLibraryHub({
  healthEntries,
  language = "English",
  initialCrop = "Paddy (Rice)",
  onNavigate,
}: PlantixLibraryHubProps) {
  const isTa = language === "Tamil";
  const [section, setSection] = useState<LibrarySection>("hub");
  const [activeCrop, setActiveCrop] = useState<string>(resolveCropEntry(initialCrop).name);
  const [cropSearch, setCropSearch] = useState<string>("");
  const [diseaseSearch, setDiseaseSearch] = useState<string>("");
  const [selectedDisease, setSelectedDisease] = useState<CropHealthEntry | null>(null);
  const [tipsMode, setTipsMode] = useState<"task" | "stage">("task");
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [sowingDate, setSowingDate] = useState<string>("");
  const [expandedScoutId, setExpandedScoutId] = useState<string | null>(null);

  const cropEntry = useMemo(() => resolveCropEntry(activeCrop), [activeCrop]);
  const agroProfile = useMemo(() => getCropAgronomicProfile(activeCrop), [activeCrop]);
  const taskGuides = useMemo(() => getCultivationTasksForCrop(activeCrop), [activeCrop]);
  const stageTimeline = useMemo(
    () => (sowingDate ? generateStageTimeline(sowingDate, activeCrop) : []),
    [sowingDate, activeCrop]
  );

  const filteredCrops = useMemo(() => {
    const q = cropSearch.trim().toLowerCase();
    if (!q) return UNIFIED_CROP_CATALOG;
    return UNIFIED_CROP_CATALOG.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.label_ta.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q)
    );
  }, [cropSearch]);

  const cropDiseases = useMemo(() => {
    const q = diseaseSearch.trim().toLowerCase();
    const cropToken = cropEntry.name.toLowerCase().split(" ")[0].replace("(", "");
    const matching = healthEntries.filter((e) => {
      const matchesCrop =
        e.crops.some((c) => c.toLowerCase().includes(cropToken) || cropToken.includes(c.toLowerCase())) ||
        e.crops.includes("All Crops");
      const matchesQuery =
        !q ||
        e.name.toLowerCase().includes(q) ||
        e.scientificName.toLowerCase().includes(q) ||
        e.crops.some((c) => c.toLowerCase().includes(q));
      return q ? matchesQuery : matchesCrop;
    });
    return matching.length > 0 ? matching : healthEntries.slice(0, 6);
  }, [healthEntries, cropEntry, diseaseSearch]);

  const speakText = (text: string) => {
    try {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = isTa ? "ta-IN" : "en-IN";
        window.speechSynthesis.speak(utter);
      }
    } catch {
      // Non-fatal if TTS unavailable
    }
  };

  // ─── 1. LIBRARY HUB (PLANTIX BENTO + THINAI TOOLS) ──────────────────────────
  if (section === "hub") {
    return (
      <div className="space-y-4 pb-6">
        {/* Tools Grid */}
        {onNavigate && (
          <section className="space-y-2.5">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-gray-800 px-0.5">
              {isTa ? "கருவிகள்" : "Tools"}
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate("calculator")}
                className="min-h-[60px] p-3 rounded-2xl bg-white hover:bg-[#F7FAF5] border border-emerald-900/10 shadow-xs flex items-center gap-2.5 text-left cursor-pointer"
              >
                <div className="w-9 h-9 rounded-xl bg-[#E8F5E9] text-[#1B5E20] flex items-center justify-center shrink-0">
                  <Calculator size={18} />
                </div>
                <span className="text-xs font-bold text-gray-900">Fertilizer calculator</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate("doctor")}
                className="min-h-[60px] p-3 rounded-2xl bg-white hover:bg-[#F7FAF5] border border-emerald-900/10 shadow-xs flex items-center gap-2.5 text-left cursor-pointer"
              >
                <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
                  <Shield size={18} />
                </div>
                <span className="text-xs font-bold text-gray-900">Crop Doctor scan</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate("whatif")}
                className="min-h-[60px] p-3 rounded-2xl bg-white hover:bg-[#F7FAF5] border border-emerald-900/10 shadow-xs flex items-center gap-2.5 text-left cursor-pointer"
              >
                <div className="w-9 h-9 rounded-xl bg-violet-50 text-violet-700 flex items-center justify-center shrink-0">
                  <Sliders size={18} />
                </div>
                <span className="text-xs font-bold text-gray-900">Digital Twin 3D</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate("market")}
                className="min-h-[60px] p-3 rounded-2xl bg-white hover:bg-[#F7FAF5] border border-emerald-900/10 shadow-xs flex items-center gap-2.5 text-left cursor-pointer relative"
              >
                <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-800 flex items-center justify-center shrink-0">
                  <TrendingUp size={18} />
                </div>
                <span className="text-xs font-bold text-gray-900">Mandi prices</span>
              </button>
            </div>
          </section>
        )}

        {/* Plantix-Style Asymmetric Library Bento */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-gray-800">
              {isTa ? "நூலகம்" : "Library"}
            </h2>
            <span className="text-[11px] font-semibold text-[#1B5E20] bg-[#E8F5E9] px-2.5 py-0.5 rounded-full">
              {UNIFIED_CROP_CATALOG.length} Crops
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Left Column */}
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setSection("crops")}
                className="w-full min-h-[86px] p-3.5 rounded-2xl bg-[#E8F5E9] hover:bg-emerald-100 border border-[#1B5E20]/15 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
              >
                <div>
                  <div className="font-extrabold text-sm text-[#1B5E20]">Crops</div>
                  <div className="text-[11px] text-emerald-900/75">{UNIFIED_CROP_CATALOG.length} profiles</div>
                </div>
                <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-[#1B5E20] shadow-xs shrink-0">
                  <Sprout size={20} />
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSection("tips")}
                className="w-full min-h-[126px] p-3.5 rounded-2xl bg-[#F0FDF4] hover:bg-emerald-100 border border-[#1B5E20]/15 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
              >
                <div>
                  <div className="font-extrabold text-sm text-[#1B5E20]">Cultivation Tips</div>
                  <div className="text-[11px] text-emerald-900/75 mt-1">By task & stage</div>
                </div>
                <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-[#1B5E20] shadow-xs shrink-0">
                  <BookOpen size={20} />
                </div>
              </button>
            </div>

            {/* Right Column */}
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setSection("diseases")}
                className="w-full min-h-[126px] p-3.5 rounded-2xl bg-[#E8F5E9] hover:bg-emerald-100 border border-[#1B5E20]/15 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
              >
                <div>
                  <div className="font-extrabold text-sm text-[#1B5E20]">Pests & diseases</div>
                  <div className="text-[11px] text-emerald-900/75 mt-1">By crop stage</div>
                </div>
                <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-[#1B5E20] shadow-xs shrink-0">
                  <Bug size={20} />
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSection("alerts")}
                className="w-full min-h-[86px] p-3.5 rounded-2xl bg-[#FFFBEB] hover:bg-amber-100 border border-amber-300/60 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
              >
                <div>
                  <div className="font-extrabold text-sm text-amber-950">Pests & Disease Alert</div>
                  <div className="text-[11px] text-amber-900/75">Scouting guides</div>
                </div>
                <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-amber-700 shadow-xs shrink-0">
                  <AlertTriangle size={20} />
                </div>
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  // ─── 2. CROPS ENCYCLOPEDIA GRID ─────────────────────────────────────────────
  if (section === "crops") {
    return (
      <div className="space-y-3 pb-6">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSection("hub")}
            className="min-w-[40px] min-h-[40px] rounded-full bg-white border border-emerald-900/15 flex items-center justify-center text-[#1B5E20] cursor-pointer"
            aria-label="Back to Library"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <h2 className="text-base font-extrabold text-gray-900">Crops ({UNIFIED_CROP_CATALOG.length})</h2>
            <p className="text-xs text-gray-600">
              Optimal growing conditions, soil parameters, companions & NPK
            </p>
          </div>
        </div>

        <div className="relative">
          <Search size={15} className="absolute left-3 top-3 text-gray-400" />
          <input
            type="text"
            value={cropSearch}
            onChange={(e) => setCropSearch(e.target.value)}
            placeholder={`Search ${UNIFIED_CROP_CATALOG.length} crops...`}
            className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-emerald-900/15 text-sm focus:outline-none focus:border-[#1B5E20]"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {filteredCrops.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setActiveCrop(c.name);
                setSection("crop-detail");
              }}
              className="rounded-2xl bg-white border border-emerald-900/10 hover:border-[#1B5E20]/40 overflow-hidden text-left shadow-xs transition-all cursor-pointer active:scale-[0.98]"
            >
              <div className="h-20 bg-[#F7FAF5] flex items-center justify-center text-4xl">
                {c.emoji}
              </div>
              <div className="p-2.5">
                <div className="font-bold text-xs text-gray-900 truncate">
                  {isTa ? c.label_ta : c.name}
                </div>
                <div className="text-[10px] text-gray-500 truncate">{c.category}</div>
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  // ─── 3. CROP DETAIL VIEW (PLANTIX REFERENCE) ─────────────────────────────────
  if (section === "crop-detail") {
    return (
      <div className="space-y-4 pb-6">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setSection("crops")}
              className="min-w-[40px] min-h-[40px] rounded-full bg-white border border-emerald-900/15 flex items-center justify-center text-[#1B5E20] cursor-pointer shrink-0"
              aria-label="Back to Crops"
            >
              <ArrowLeft size={18} />
            </button>
            <h2 className="text-lg font-extrabold text-gray-900 truncate">
              {cropEntry.emoji} {isTa ? cropEntry.label_ta : cropEntry.name}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                speakText(
                  `${cropEntry.name}. Temperature ${agroProfile.temperatureC}. Soil ${agroProfile.soilType}, pH ${agroProfile.phRange}.`
                )
              }
              className="min-h-[36px] px-2.5 py-1 rounded-full bg-[#E8F5E9] text-[#1B5E20] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Volume2 size={14} /> Listen
            </button>
            <button
              type="button"
              onClick={() => {
                if (navigator.share) {
                  navigator.share({ title: cropEntry.name, text: `${cropEntry.name} guide in THINAI` }).catch(() => {});
                }
              }}
              className="min-h-[36px] px-2.5 py-1 rounded-full bg-[#F7FAF5] border border-emerald-900/10 text-gray-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Share2 size={14} /> Share
            </button>
          </div>
        </div>

        {/* Growing Conditions */}
        <section className="bg-white rounded-2xl border border-emerald-900/10 p-4 space-y-3 shadow-xs">
          <h3 className="text-sm font-extrabold text-gray-900">Growing conditions</h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[#E8F5E9] text-[#1B5E20] flex items-center justify-center shrink-0">
                <Thermometer size={16} />
              </div>
              <div>
                <div className="text-gray-500 text-[11px]">Temperature</div>
                <div className="font-bold text-gray-900">{agroProfile.temperatureC}</div>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[#E8F5E9] text-[#1B5E20] flex items-center justify-center shrink-0">
                <Sun size={16} />
              </div>
              <div>
                <div className="text-gray-500 text-[11px]">Exposition</div>
                <div className="font-bold text-gray-900">{agroProfile.exposition}</div>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[#E8F5E9] text-[#1B5E20] flex items-center justify-center shrink-0">
                <CloudRain size={16} />
              </div>
              <div>
                <div className="text-gray-500 text-[11px]">Rainfall</div>
                <div className="font-bold text-gray-900">{agroProfile.rainfallMmYear}</div>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[#E8F5E9] text-[#1B5E20] flex items-center justify-center shrink-0">
                <Droplets size={16} />
              </div>
              <div>
                <div className="text-gray-500 text-[11px]">Relative humidity</div>
                <div className="font-bold text-gray-900">{agroProfile.relativeHumidityPct}</div>
              </div>
            </div>
            <div className="flex items-center gap-2.5 col-span-2">
              <div className="w-8 h-8 rounded-full bg-[#E8F5E9] text-[#1B5E20] flex items-center justify-center shrink-0">
                <Droplets size={16} />
              </div>
              <div>
                <div className="text-gray-500 text-[11px]">Watering</div>
                <div className="font-bold text-gray-900">{agroProfile.watering}</div>
              </div>
            </div>
          </div>
        </section>

        {/* Cultivation */}
        <section className="bg-white rounded-2xl border border-emerald-900/10 p-4 space-y-3 shadow-xs">
          <h3 className="text-sm font-extrabold text-gray-900">Cultivation</h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[#E8F5E9] text-[#1B5E20] flex items-center justify-center shrink-0">
                <Clock size={16} />
              </div>
              <div>
                <div className="text-gray-500 text-[11px]">Life cycle</div>
                <div className="font-bold text-gray-900">{agroProfile.lifeCycle}</div>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[#E8F5E9] text-[#1B5E20] flex items-center justify-center shrink-0">
                <Layers size={16} />
              </div>
              <div>
                <div className="text-gray-500 text-[11px]">Labour</div>
                <div className="font-bold text-gray-900">{agroProfile.labour}</div>
              </div>
            </div>
            <div className="flex items-center gap-2.5 col-span-2">
              <div className="w-8 h-8 rounded-full bg-[#E8F5E9] text-[#1B5E20] flex items-center justify-center shrink-0">
                <Sprout size={16} />
              </div>
              <div>
                <div className="text-gray-500 text-[11px]">Planting method</div>
                <div className="font-bold text-gray-900">{agroProfile.plantingMethod}</div>
              </div>
            </div>
          </div>
        </section>

        {/* Soil Parameters & Spacing */}
        <section className="bg-white rounded-2xl border border-emerald-900/10 p-4 space-y-3 shadow-xs">
          <h3 className="text-sm font-extrabold text-gray-900">Soil parameters & Spacing</h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <div className="text-gray-500 text-[11px]">Soil</div>
              <div className="font-bold text-gray-900">{agroProfile.soilType}</div>
            </div>
            <div>
              <div className="text-gray-500 text-[11px]">pH</div>
              <div className="font-bold text-gray-900">{agroProfile.phRange}</div>
            </div>
            <div>
              <div className="text-gray-500 text-[11px]">Row to row</div>
              <div className="font-bold text-[#1B5E20]">{agroProfile.rowSpacing}</div>
            </div>
            <div>
              <div className="text-gray-500 text-[11px]">Plant to plant</div>
              <div className="font-bold text-[#1B5E20]">{agroProfile.plantSpacing}</div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-100 text-xs">
            <div>
              <div className="text-gray-500">N</div>
              <div className="font-bold text-gray-900">{agroProfile.npkDose.n}</div>
            </div>
            <div>
              <div className="text-gray-500">P</div>
              <div className="font-bold text-gray-900">{agroProfile.npkDose.p}</div>
            </div>
            <div>
              <div className="text-gray-500">K</div>
              <div className="font-bold text-gray-900">{agroProfile.npkDose.k}</div>
            </div>
          </div>

          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate("calculator")}
              className="w-full min-h-[44px] rounded-xl bg-[#1B5E20] hover:bg-[#144718] text-white text-xs font-bold cursor-pointer transition-colors"
            >
              See in fertilizer calculator
            </button>
          )}
        </section>

        {/* Crop Companions */}
        <section className="bg-white rounded-2xl border border-emerald-900/10 p-4 space-y-3 shadow-xs">
          <h3 className="text-sm font-extrabold text-gray-900">Crop companions</h3>
          <div className="flex items-start gap-2.5 text-xs">
            <div className="w-8 h-8 rounded-full bg-emerald-50 text-[#1B5E20] flex items-center justify-center shrink-0">
              <Handshake size={16} />
            </div>
            <div>
              <div className="text-gray-500 text-[11px]">Good companions</div>
              <div className="font-bold text-gray-900">{agroProfile.goodCompanions.join(", ")}</div>
            </div>
          </div>
          <div className="flex items-start gap-2.5 text-xs">
            <div className="w-8 h-8 rounded-full bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
              <ShieldAlert size={16} />
            </div>
            <div>
              <div className="text-gray-500 text-[11px]">Bad companions</div>
              <div className="font-bold text-gray-900">{agroProfile.badCompanions.join(", ")}</div>
            </div>
          </div>
          <div className="bg-[#F7FAF5] rounded-xl p-3 text-[11px] text-gray-600 flex items-start gap-2">
            <Info size={14} className="text-[#1B5E20] shrink-0 mt-0.5" />
            <span>
              Plant good companion crops alongside your main crop to help it grow better or keep pests away.
            </span>
          </div>
        </section>
      </div>
    );
  }

  // ─── 4. PESTS & DISEASES BY STAGE ───────────────────────────────────────────
  if (section === "diseases") {
    const stages = ["Seedling", "Vegetative", "Flowering", "Fruiting", "Harvesting"];
    return (
      <div className="space-y-4 pb-6">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSection("hub")}
              className="min-w-[40px] min-h-[40px] rounded-full bg-white border border-emerald-900/15 flex items-center justify-center text-[#1B5E20] cursor-pointer"
              aria-label="Back to Library"
            >
              <ArrowLeft size={18} />
            </button>
            <h2 className="text-base font-extrabold text-gray-900">Pests & diseases</h2>
          </div>
          <div className="w-44">
            <CropSelectorDropdown
              value={activeCrop}
              onChange={setActiveCrop}
              language={language}
              ariaLabel="Filter diseases by crop"
            />
          </div>
        </div>

        <div className="relative">
          <Search size={15} className="absolute left-3 top-3 text-gray-400" />
          <input
            type="text"
            value={diseaseSearch}
            onChange={(e) => setDiseaseSearch(e.target.value)}
            placeholder="Search diseases, pests, pathogens..."
            className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-emerald-900/15 text-sm"
          />
        </div>

        <div className="space-y-3">
          {stages.map((st) => {
            const stageMatches = cropDiseases.filter((d) =>
              d.affectedStages.some((as) => as.toLowerCase().includes(st.toLowerCase().slice(0, 5)))
            );
            const list = stageMatches.length > 0 ? stageMatches : cropDiseases.slice(0, 2);
            return (
              <div key={st} className="space-y-2">
                <div className="flex items-center justify-between px-0.5">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-gray-800">
                    {st} Stage
                  </h3>
                  <span className="text-[11px] font-bold text-[#1B5E20]">{list.length} entries</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {list.map((item) => (
                    <button
                      key={`${st}-${item.id}`}
                      type="button"
                      onClick={() => setSelectedDisease(item)}
                      className="p-3 rounded-2xl bg-white border border-emerald-900/10 hover:border-[#1B5E20]/40 text-left shadow-xs space-y-1 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E8F5E9] text-[#1B5E20]">
                          {item.pathogenType || item.type}
                        </span>
                        <span className="text-[10px] font-bold text-amber-800">{item.remedyStatus}</span>
                      </div>
                      <div className="font-bold text-xs text-gray-900">
                        {isTa ? item.nameTa : item.name}
                      </div>
                      <div className="text-[10px] italic text-gray-500">{item.scientificName}</div>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Disease Detail Modal */}
        {selectedDisease && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3">
            <div className="bg-white rounded-2xl max-w-md w-full max-h-[85vh] overflow-y-auto p-4 shadow-2xl space-y-3 text-xs">
              <div className="flex items-start justify-between gap-2 border-b border-gray-100 pb-2">
                <div>
                  <h3 className="font-extrabold text-sm text-gray-900">
                    {isTa ? selectedDisease.nameTa : selectedDisease.name}
                  </h3>
                  <div className="text-[11px] italic text-gray-500">{selectedDisease.scientificName}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDisease(null)}
                  className="px-2.5 py-1 rounded-lg bg-gray-100 text-gray-700 font-bold cursor-pointer"
                >
                  Close
                </button>
              </div>
              <div>
                <div className="font-bold text-gray-900 mb-1">Symptoms:</div>
                <ul className="space-y-1 text-gray-700">
                  {(isTa ? selectedDisease.symptomsTa : selectedDisease.symptoms).map((s, i) => (
                    <li key={i}>• {s}</li>
                  ))}
                </ul>
              </div>
              <div className="bg-[#F7FAF5] border border-emerald-900/10 rounded-xl p-3 space-y-1">
                <div className="font-bold text-[#1B5E20]">
                  Treatment ({selectedDisease.remedyStatus}):
                </div>
                <p className="text-gray-800">{isTa ? selectedDisease.treatmentTa : selectedDisease.treatment}</p>
                {selectedDisease.remedySourceUrl && (
                  <a
                    href={selectedDisease.remedySourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#1B5E20] underline font-semibold"
                  >
                    {selectedDisease.remedySource} <ExternalLink size={12} />
                  </a>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ─── 5. CULTIVATION TIPS (BY TASK & BY STAGE) ───────────────────────────────
  if (section === "tips") {
    return (
      <div className="space-y-4 pb-6">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSection("hub")}
              className="min-w-[40px] min-h-[40px] rounded-full bg-white border border-emerald-900/15 flex items-center justify-center text-[#1B5E20] cursor-pointer"
              aria-label="Back to Library"
            >
              <ArrowLeft size={18} />
            </button>
            <h2 className="text-base font-extrabold text-gray-900">Cultivation Tips</h2>
          </div>
          <div className="w-44">
            <CropSelectorDropdown
              value={activeCrop}
              onChange={setActiveCrop}
              language={language}
              ariaLabel="Select crop for cultivation tips"
            />
          </div>
        </div>

        {/* By Task / By Stage Segmented Toggle */}
        <div className="grid grid-cols-2 rounded-full bg-white p-1 border border-emerald-900/10">
          <button
            type="button"
            onClick={() => setTipsMode("task")}
            className={`min-h-[40px] rounded-full text-xs font-bold cursor-pointer transition-colors ${
              tipsMode === "task" ? "bg-[#1B5E20] text-white" : "text-gray-700"
            }`}
          >
            By Task
          </button>
          <button
            type="button"
            onClick={() => setTipsMode("stage")}
            className={`min-h-[40px] rounded-full text-xs font-bold cursor-pointer transition-colors ${
              tipsMode === "stage" ? "bg-[#1B5E20] text-white" : "text-gray-700"
            }`}
          >
            By Stage
          </button>
        </div>

        {tipsMode === "task" ? (
          <div className="bg-white rounded-2xl border border-emerald-900/10 divide-y divide-gray-100">
            {taskGuides.map((t) => {
              const isOpen = expandedTaskId === t.id;
              return (
                <div key={t.id}>
                  <button
                    type="button"
                    onClick={() => setExpandedTaskId(isOpen ? null : t.id)}
                    className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between text-left cursor-pointer hover:bg-[#F7FAF5]"
                  >
                    <span className="text-xs font-bold text-gray-900">
                      {isTa ? t.titleTa : t.title}
                    </span>
                    <ChevronRight
                      size={16}
                      className={`text-gray-400 transition-transform ${isOpen ? "rotate-90 text-[#1B5E20]" : ""}`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-3 text-xs text-gray-700 bg-[#F7FAF5]">{t.summary}</div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-emerald-900/10 p-5 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#E8F5E9] text-[#1B5E20] flex items-center justify-center mx-auto">
              <Calendar size={24} />
            </div>
            <p className="text-xs text-gray-700">
              Choose the date your sowing was done or planned for <strong>{cropEntry.name}</strong>.
            </p>
            <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#1B5E20] text-white text-xs font-bold cursor-pointer">
              <span>+ Add sowing date to start</span>
              <input
                type="date"
                value={sowingDate}
                onChange={(e) => setSowingDate(e.target.value)}
                className="bg-transparent text-white text-xs focus:outline-none"
              />
            </label>

            {stageTimeline.length > 0 && (
              <div className="space-y-2 text-left pt-2 border-t border-gray-100">
                {stageTimeline.map((st, i) => (
                  <div key={i} className="p-3 rounded-xl bg-[#F7FAF5] border border-emerald-900/10">
                    <div className="flex items-center justify-between text-xs font-bold text-[#1B5E20]">
                      <span>{st.stage}</span>
                      <span>{st.date} ({st.window})</span>
                    </div>
                    <p className="text-xs text-gray-700 mt-1">{st.action}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // ─── 6. PESTS & DISEASE ALERT + SCOUTING GUIDES ─────────────────────────────
  return (
    <div className="space-y-4 pb-6">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setSection("hub")}
          className="min-w-[40px] min-h-[40px] rounded-full bg-white border border-emerald-900/15 flex items-center justify-center text-[#1B5E20] cursor-pointer"
          aria-label="Back to Library"
        >
          <ArrowLeft size={18} />
        </button>
        <h2 className="text-base font-extrabold text-gray-900">Pests & Disease Alert</h2>
      </div>

      <div className="bg-white rounded-2xl border border-emerald-900/10 p-4 space-y-2.5 shadow-xs">
        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#E8F5E9] text-[#1B5E20]">
          <CheckCircle2 size={12} /> Prevention Tip
        </span>
        <h3 className="text-base font-extrabold text-gray-900">Field scouting</h3>
        <p className="text-xs text-gray-700 leading-relaxed">
          Inspect your crops regularly to detect pests and take control measures on time. Consistent field monitoring helps protect yield.
        </p>
        <div className="bg-[#F7FAF5] rounded-xl p-3 text-xs text-gray-700 flex items-start gap-2">
          <Info size={14} className="text-[#1B5E20] shrink-0 mt-0.5" />
          <span>
            Studies across India show controlling pests alone increases yields by ~1 ton/ha. Pests and diseases of rice cause an estimated 10% annual loss, about 2.5 million tons.
          </span>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="text-sm font-extrabold text-gray-900">Explore guides for pest scouting</h3>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E8F5E9] text-[#1B5E20]">New</span>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-900/10 divide-y divide-gray-100">
          {PEST_SCOUTING_GUIDES.map((g) => {
            const isOpen = expandedScoutId === g.id;
            return (
              <div key={g.id}>
                <button
                  type="button"
                  onClick={() => setExpandedScoutId(isOpen ? null : g.id)}
                  className="w-full p-3.5 flex items-center justify-between text-left cursor-pointer hover:bg-[#F7FAF5]"
                >
                  <div>
                    <div className="text-xs font-bold text-gray-900">{g.pestName}</div>
                    <div className="text-[11px] text-gray-500">{g.cropName}</div>
                  </div>
                  <ChevronRight
                    size={16}
                    className={`text-gray-400 transition-transform ${isOpen ? "rotate-90 text-[#1B5E20]" : ""}`}
                  />
                </button>
                {isOpen && (
                  <div className="px-3.5 pb-3.5 text-xs text-gray-700 space-y-1 bg-[#F7FAF5]">
                    <div><strong>ETL Threshold:</strong> {g.threshold}</div>
                    <div><strong>How to scout:</strong> {g.howToScout}</div>
                    <div><strong>Prevention:</strong> {g.preventionTip}</div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
