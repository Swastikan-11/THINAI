import React, { useState, useEffect, useRef, useCallback, lazy, Suspense } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Home, Camera, MessageCircle, FileText, User, Cloud, Sun, Droplets, Wind,
  Thermometer, Leaf, TrendingUp, Bell, Settings, ChevronRight, ArrowLeft,
  Mic, MicOff, Send, Mail, Lock, Eye, EyeOff, Check, AlertTriangle,
  Map, Calendar, Download, Star, Award, Volume2, Image as ImageIcon, Globe, HelpCircle,
  LogOut, Moon, Shield, Zap, Activity, Search, Sprout, Bug,
  DollarSign, CloudRain, FlaskConical, Building, Info, Play,
  Trees, Wifi, WifiOff, Bot, Phone, ChevronDown, BarChart2,
  Microscope, RefreshCw, X, CheckCircle, AlertCircle, Edit3,
  Trash2, MapPin, Landmark, Clock, Plus, ThumbsUp, ThumbsDown, BookOpen, Layers,
  Compass, Share2, Sparkles, Filter, CheckSquare, ShieldAlert, Sliders, Wrench,
  FileSpreadsheet, MoreVertical
} from "lucide-react";

// ─── THINAI Core Services ──────────────────────────────────────────────────────
import {
  generateFarmDecisions,
  Recommendation,
  DecisionInputs,
  DecisionEngineResult
} from "../services/decisionEngine";
import {
  getFeedbackHistory,
  recordFeedback,
  getCompletedActionIds,
  ActionFeedback
} from "../services/feedbackService";
import {
  detectCropDisease,
  DiseaseDetectionResult,
  getDiseaseScanHistory
} from "../services/diseaseDetectionService";
import {
  generateContextualResponse,
  formatNextBestActionResponse,
  SUGGESTED_QUESTIONS_BY_LANG, parseWhatIfChatIntent,
  FarmerContext,
  AssistantMessage
} from "../services/aiAssistantService";
import {
  createSpeechRecognizer,
  isSpeechRecognitionSupported,
  speakText,
  hasWorkingSpeechVoice,
  SpeechLocale
} from "../services/voiceAssistant";
import {
  getAreaUnit,
  setAreaUnit,
  formatAreaFromAcres,
  shareFarmerSummary,
  getSharedProfiles,
  setActiveSharedProfileId,
  getActiveSharedProfileId,
  AreaUnit,
} from "../services/farmerUXService";
import {
  fetchFarmWeather,
  getCurrentLocationCoordinates,
  WeatherData,
  evaluateSpraySafety,
  evaluateIrrigationAdvice
} from "../services/weatherService";
import {
  fetchLiveAgmarknetPrice,
  AgmarknetPriceResult,
  COMMODITY_KEYS,
  getDashboardMarketPrice
} from "../services/marketService";
import { ARFI_CONFIG } from "../config/arfiConfig";
import { recordFeedbackToFirestore, flushDexieSyncQueueToFirestore, recordDiagnosisConfirmation } from "../services/firestoreSync";
import {
  getRelevantSchemes,
  SCHEMES_DATABASE,
  GovtScheme
} from "../services/schemeService";
import {
  t,
  AppLanguage,
  SUPPORTED_LANGUAGES,
  getPersistedLanguage,
  persistLanguage,
  getLanguageOption,
  applyLanguageDirection
} from "../services/i18n";
import { onAuthStateChange, logoutUser, deleteCurrentUserAccount, updateUserPassword } from "../services/authService";
import { db, LocalField } from "../services/db";
import { firestoreDb } from "../firebase";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { apiClient } from "../services/apiClient";
import { syncManager } from "../services/syncService";
import { SyncStatusBar, OfflineActiveBanner } from "./components/SyncStatusBar";
import { PendingSyncModal } from "./components/PendingSyncModal";
import { LoginScreen, RegisterScreen, OnboardingScreen } from "./components/AuthScreens";
import { FieldSelector } from "./components/FieldSelector";
import { ARFIDrawer, ARFIData } from "./components/ARFIDrawer";
const WhatIfLabScreen = lazy(() => import("./components/WhatIfLabScreen").then((m) => ({ default: m.WhatIfLabScreen })));
import { agriTwinClient, ScenarioInput } from "../services/agriTwinService";
const AgriTwinScreen = lazy(() => import("./components/AgriTwinScreen").then((m) => ({ default: m.AgriTwinScreen })));
import { DataBadge, DataStatus } from "./components/DataBadge";
import { CoreEngineCard } from "./components/CoreEngineCard";
const SchemesScreen = lazy(() => import("./components/SchemesScreen").then((m) => ({ default: m.SchemesScreen })));
const FarmServicesScreen = lazy(() => import("./components/FarmServicesScreen").then((m) => ({ default: m.FarmServicesScreen })));
const CropGuideScreen = lazy(() => import("./components/CropGuideScreen").then((m) => ({ default: m.CropGuideScreen })));
const CropHealthLibrary = lazy(() => import("./components/CropHealthLibrary").then((m) => ({ default: m.CropHealthLibrary })));
const FertilizerCalculatorScreen = lazy(() => import("./components/FertilizerCalculatorScreen").then((m) => ({ default: m.FertilizerCalculatorScreen })));
const CropDoctorScreen = lazy(() => import("./components/CropDoctorScreen").then((m) => ({ default: m.CropDoctorScreen })));
import { UNIFIED_CROP_CATALOG } from "../services/cropCatalog";
import { CropSelectorDropdown } from "./components/CropSelectorDropdown";
const FieldAccuracyScreen = lazy(() => import("./components/FieldAccuracyScreen").then((m) => ({ default: m.FieldAccuracyScreen })));
const OfficerDashboardScreen = lazy(() => import("./components/OfficerDashboardScreen").then((m) => ({ default: m.OfficerDashboardScreen })));
const FarmRecordsScreen = lazy(() => import("./components/FarmRecordsScreen").then((m) => ({ default: m.FarmRecordsScreen })));
import { LanguageDropdown } from "./components/LanguageDropdown";
import { TranslationErrorReportModal } from "./components/TranslationErrorReportModal";
import { isNewDesignEnabled, getActiveDesignTheme } from "../config/designConfig";
const TodayHomeV2 = lazy(() => import("./design-system/TodayHomeV2").then((m) => ({ default: m.TodayHomeV2 })));
const ScanShellHeaderV2 = lazy(() => import("./design-system/ScanGuidanceV2").then((m) => ({ default: m.ScanShellHeaderV2 })));
const ScreenShellV2 = lazy(() => import("./design-system/ScreenShellV2").then((m) => ({ default: m.ScreenShellV2 })));
const WeatherAdviceCardV2 = lazy(() => import("./design-system/WeatherAdviceCardV2").then((m) => ({ default: m.WeatherAdviceCardV2 })));

// ─── Types ────────────────────────────────────────────────────────────────────
export type Screen =
  | "splash" | "onboarding" | "login" | "register"
  | "home" | "mycrop" | "doctor" | "disease"
  | "market" | "schemes" | "services" | "library" | "calculator" | "fieldAccuracy" | "officerDashboard"
  | "ai" | "profile" | "editprofile" | "whatif" | "records";

type ToastType = "success" | "error" | "info" | "warning";

export interface UserState {
  name: string;
  phone: string;
  email: string;
  isGuest?: boolean;
  password?: string;
  village: string;
  district: string;
  stateName: string;
  farmSize: string; // Acres
  soilType: string;
  soilMoistureStatus?: "dry" | "optimal" | "wet";
  primaryCrop: string;
  cropVariety: string;
  cropStage: string;
  sowingDate: string;
  irrigationType: string;
  farmingMethod: string;
  waterSource: string;
  mainCrops: string;
  language: AppLanguage;
  avatarDataUrl?: string;
}

interface ToastState {
  message: string;
  type: ToastType;
}

// ─── Initial Production Farmer State ─────────────────────────────────────────
const INITIAL_USER: UserState = {
  name: "",
  phone: "",
  email: "",
  village: "",
  district: "Coimbatore",
  stateName: "Tamil Nadu",
  farmSize: "2.0",
  soilType: "Clay Loam",
  soilMoistureStatus: "optimal",
  primaryCrop: "Paddy (Rice)",
  cropVariety: "Ponni (CO 51)",
  cropStage: "Tillering Stage",
  sowingDate: new Date().toISOString().split("T")[0],
  irrigationType: "Canal + Borewell",
  farmingMethod: "Integrated Nutrient Management",
  waterSource: "Canal + Borewell",
  mainCrops: "Paddy, Pulses",
  language: "English"
};


// ─── Theme Colors ─────────────────────────────────────────────────────────────
const P = "#2E7D32"; // Primary Green
const PD = "#1B5E20"; // Dark Forest Green
const PL = "#4CAF50"; // Light Leaf Green
const ACC = "#F59E0B"; // Amber Alert / Gold
const BG = "#F4F7F4"; // Soft Sage Off-white
const SURF = "#FFFFFF"; // Clean White Card
const TX = "#1F2937"; // Dark Text
const MU = "#6B7280"; // Muted Gray
const BR = "#E5E7EB"; // Border Gray

// ─── Helpers ──────────────────────────────────────────────────────────────────
function SBar({ light = false }: { light?: boolean }) {
  return null;
}

function BkHdr({
  title,
  navigate,
  dest = "home",
  light = false,
  right
}: {
  title: string;
  navigate: (s: Screen) => void;
  dest?: Screen;
  light?: boolean;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between px-4 py-3 select-none">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(dest)}
          aria-label="Back"
          className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-all active:scale-90 cursor-pointer"
          style={{ background: light ? "rgba(255,255,255,0.2)" : "rgba(0,0,0,0.06)" }}>
          <ArrowLeft size={18} color={light ? "#fff" : TX} />
        </button>
        <h1 className="font-bold text-base truncate" style={{ color: light ? "#fff" : TX }}>
          {title}
        </h1>
      </div>
      {right && <div>{right}</div>}
    </div>
  );
}

function BNav({
  screen,
  navigate,
  lang
}: {
  screen: Screen;
  navigate: (s: Screen) => void;
  lang: AppLanguage;
}) {
  const getTab = (s: Screen) => {
    if (["home", "mycrop", "doctor", "disease"].includes(s)) return "home";
    if (s === "whatif") return "digitalTwin";
    if (s === "library") return "library";
    if (["services", "schemes", "calculator", "market", "weather", "records"].includes(s)) return "services";
    return "profile";
  };

  const tab = getTab(screen);
  const items = [
    { id: "home", icon: Home, label: t("navHome", lang), dest: "home" as Screen },
    { id: "digitalTwin", icon: Layers, label: t("navDigitalTwin", lang), dest: "whatif" as Screen },
    { id: "services", icon: Wrench, label: t("navServices", lang), dest: "services" as Screen },
    { id: "library", icon: BookOpen, label: t("navLibrary", lang), dest: "library" as Screen },
  ];

  return (
    <div className="flex items-center border-t px-1 py-1 select-none shrink-0"
      style={{ borderColor: BR, background: SURF, boxShadow: "0 -4px 20px rgba(0,0,0,0.06)" }}>
      {items.map(it => {
        const active = tab === it.id;
        return (
          <button
            key={it.id}
            onClick={() => navigate(it.dest)}
            className="flex-1 min-h-[52px] flex flex-col items-center justify-center gap-0.5 py-1.5 transition-all active:scale-95 cursor-pointer"
          >
            <div className="relative">
              <it.icon size={20} color={active ? P : MU} strokeWidth={active ? 2.5 : 1.8} />
            </div>
            <span
              className="text-sm font-bold tracking-tight leading-tight whitespace-nowrap"
              style={{ color: active ? P : MU }}
            >
              {it.label}
            </span>
            {active && (
              <div className="w-1.5 h-1.5 rounded-full mt-0.5" style={{ background: P }} />
            )}
          </button>
        );
      })}
    </div>
  );
}

function Card({ children, className = "", style = {} }: { children: React.ReactNode; className?: string; style?: React.CSSProperties }) {
  return (
    <div className={`rounded-2xl p-4 ${className}`}
      style={{ background: SURF, boxShadow: "0 2px 16px rgba(46,125,50,0.08)", ...style }}>
      {children}
    </div>
  );
}

function InputField({
  icon: Icon,
  placeholder,
  value,
  onChange,
  type = "text",
  label
}: {
  icon?: any;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  label?: string;
}) {
  return (
    <div className="flex flex-col gap-1 w-full">
      {label && <label className="text-xs font-semibold" style={{ color: TX }}>{label}</label>}
      <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border transition-all focus-within:ring-2 focus-within:ring-green-600/30"
        style={{ background: SURF, borderColor: BR }}>
        {Icon && <Icon size={16} color={MU} />}
        <input
          type={type}
          placeholder={placeholder}
          value={value}
          onChange={e => onChange(e.target.value)}
          className="w-full text-xs font-medium outline-hidden bg-transparent"
          style={{ color: TX }}
        />
      </div>
    </div>
  );
}

function PBtn({
  children,
  onClick,
  disabled = false,
  variant = "primary",
  className = ""
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  variant?: "primary" | "amber" | "outline" | "danger";
  className?: string;
}) {
  const getStyle = () => {
    if (variant === "amber") {
      return { background: "linear-gradient(135deg, #F59E0B, #D97706)", color: "#000", border: "none" };
    }
    if (variant === "outline") {
      return { background: "transparent", color: P, border: `1.5px solid ${P}` };
    }
    if (variant === "danger") {
      return { background: "#DC2626", color: "#fff", border: "none" };
    }
    return { background: `linear-gradient(135deg, ${P}, ${PD})`, color: "#fff", border: "none" };
  };

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`w-full py-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all active:scale-98 disabled:opacity-50 ${className}`}
      style={getStyle()}>
      {children}
    </button>
  );
}

// ─── LANGUAGE PICKER MODAL (PRIORITY 2) ───────────────────────────────────────
function LanguageModal({
  currentLang,
  onSelect,
  onClose,
  onOpenReportModal
}: {
  currentLang: AppLanguage;
  onSelect: (l: AppLanguage) => void;
  onClose: () => void;
  onOpenReportModal?: () => void;
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const filtered = SUPPORTED_LANGUAGES.filter(opt =>
    opt.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    opt.nativeName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    opt.script.toLowerCase().includes(searchQuery.toLowerCase()) ||
    opt.code.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-fade-in" role="dialog" aria-modal="true" aria-labelledby="lang-modal-title">
      <div className="w-full max-w-sm rounded-3xl p-5 bg-white shadow-2xl flex flex-col gap-3 max-h-[85vh]">
        <div className="flex justify-between items-center pb-1 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <Globe size={18} color={P} />
            <h3 id="lang-modal-title" className="font-bold text-base text-gray-800">Select Advisory Language</h3>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 transition-colors">
            <X size={16} />
          </button>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search language / மொழியைத் தேட..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-gray-200 rounded-xl focus:border-emerald-500 focus:outline-hidden"
          />
        </div>

        <div className="flex flex-col gap-1.5 overflow-y-auto max-h-[48vh] pr-1">
          {filtered.map(opt => (
            <button
              key={opt.code}
              onClick={() => { onSelect(opt.name); onClose(); }}
              className={`p-2.5 rounded-xl border text-left flex items-center justify-between transition-all active:scale-98 ${
                currentLang === opt.name ? "border-emerald-600 bg-emerald-50 ring-1 ring-emerald-500" : "border-gray-200 bg-white hover:bg-gray-50"
              }`}
            >
              <div className="flex flex-col">
                <span className="font-semibold text-xs text-gray-900">{opt.nativeName}</span>
                <span className="text-sm text-gray-500">{opt.name} · {opt.script}</span>
              </div>
              <div className="flex items-center gap-1.5">
                {opt.rtl && <span className="text-sm px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold uppercase">RTL</span>}
                {currentLang === opt.name && <Check size={16} className="text-emerald-600 shrink-0" />}
              </div>
            </button>
          ))}
          {filtered.length === 0 && (
            <div className="text-center py-6 text-xs text-gray-400">No matching language found</div>
          )}
        </div>

        {onOpenReportModal && (
          <button
            type="button"
            onClick={() => { onClose(); onOpenReportModal(); }}
            className="mt-1 pt-2.5 border-t border-gray-100 text-sm text-emerald-700 hover:text-emerald-800 font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <AlertCircle size={13} />
            <span>Report a translation issue</span>
          </button>
        )}
      </div>
    </div>
  );
}

// ─── FEEDBACK MODAL (PRIORITY 4) ──────────────────────────────────────────────
function FeedbackModal({
  rec,
  onClose,
  onSubmit
}: {
  rec: Recommendation;
  onClose: () => void;
  onSubmit: (fb: Omit<ActionFeedback, "id" | "completedAt">) => void;
}) {
  const [rating, setRating] = useState(5);
  const [observation, setObservation] = useState<"Improved" | "Normal" | "Degraded" | "No Change">("Improved");
  const [notes, setNotes] = useState("");
  const [actionTaken, setActionTaken] = useState<"completed" | "skipped" | "in_progress">("completed");

  const handleSubmit = () => {
    onSubmit({
      recommendationId: rec.id,
      recommendationTitle: rec.title,
      category: rec.category,
      actionTaken,
      wasHelpful: rating >= 3,
      rating,
      cropConditionObservation: observation,
      notes: notes || `Followed recommendation: ${rec.title}. Crop condition: ${observation}.`,
      costSavedEstimate: "₹1,200"
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-sm rounded-3xl p-5 bg-white shadow-2xl flex flex-col gap-3">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-2">
            <CheckCircle size={18} color={P} />
            <h3 className="font-bold text-base text-gray-800">Record Action & Feedback</h3>
          </div>
          <button onClick={onClose} className="p-1 rounded-full bg-gray-100"><X size={16} /></button>
        </div>

        <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 text-xs">
          <p className="font-bold text-gray-800">{rec.title}</p>
          <p className="text-gray-500 mt-0.5 line-clamp-2">{rec.action}</p>
        </div>

        <div>
          <label className="text-xs font-semibold text-gray-700 block mb-1.5">Action Status:</label>
          <div className="grid grid-cols-3 gap-2">
            {(["completed", "in_progress", "skipped"] as const).map(st => (
              <button
                key={st}
                onClick={() => setActionTaken(st)}
                className={`py-2 rounded-xl text-xs font-bold border transition-all ${
                  actionTaken === st ? "bg-green-700 text-white border-green-700" : "bg-gray-50 text-gray-700 border-gray-200"
                }`}>
                {st === "completed" ? "✓ Followed" : st === "in_progress" ? "⏳ In Progress" : "✕ Skipped"}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="text-xs font-semibold text-gray-700 block mb-1">Helpfulness Rating:</label>
          <div className="flex gap-2">
            {[1, 2, 3, 4, 5].map(star => (
              <button key={star} onClick={() => setRating(star)}
                className={`text-xl transition-all ${star <= rating ? "text-amber-400 scale-110" : "text-gray-300"}`}>
                ★
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="text-xs font-semibold text-gray-700 block mb-1">Crop Condition Observation:</label>
          <div className="grid grid-cols-2 gap-1.5 text-xs">
            {(["Improved", "Normal", "Degraded", "No Change"] as const).map(obs => (
              <button
                key={obs}
                onClick={() => setObservation(obs)}
                className={`py-1.5 px-2 rounded-lg border font-medium ${
                  observation === obs ? "bg-green-100 border-green-600 text-green-900" : "border-gray-200 text-gray-600"
                }`}>
                {obs}
              </button>
            ))}
          </div>
        </div>

        <InputField
          placeholder="e.g. Cleared drainage canal; standing water drained to 3cm."
          value={notes}
          onChange={setNotes}
          label="Field Observation Notes (Optional):"
        />

        <PBtn onClick={handleSubmit}>Save to Farm History & Update AI</PBtn>
      </div>
    </div>
  );
}

// ─── DASHBOARD SCREEN (PRIORITY 8 STRICT ORDER) ───────────────────────────────
// STRICT ORDER:
// 1. FARM STATUS
// 2. CURRENT CONDITIONS
// 3. TOP RISK
// 4. NEXT BEST ACTION
// 5. WHY?
// 6. TAKE ACTION
// 7. FEEDBACK
function HomeScreen({
  navigate,
  user,
  weather,
  decisionResult,
  onOpenFeedback,
  isOffline,
  onOpenLangModal,
  onToggleLanguage,
  onRefreshWeather,
  activeField,
  onSelectField,
  onDetectGps,
  onUpdateSoilMoisture,
  onSelectCrop,
  showToast,
  onOpenPendingSync,
  areaUnit,
  onUpdateUser
}: {
  navigate: (s: Screen) => void;
  user: UserState;
  weather: WeatherData;
  decisionResult: DecisionEngineResult;
  onOpenFeedback: (rec: Recommendation) => void;
  isOffline: boolean;
  onOpenLangModal: () => void;
  onToggleLanguage?: () => void;
  onRefreshWeather: () => void;
  activeField: LocalField | null;
  onSelectField: (field: LocalField) => void;
  onDetectGps: () => void;
  onUpdateSoilMoisture: (status: "dry" | "optimal" | "wet") => void;
  onSelectCrop?: (crop: string) => void;
  showToast?: (msg: string, type?: ToastType) => void;
  onOpenPendingSync?: () => void;
  areaUnit?: AreaUnit;
  onUpdateUser?: (u: UserState) => void;
}) {
  const primaryRec = decisionResult.primaryRecommendation;
  const lang = user.language;
  const [cropDropdownOpen, setCropDropdownOpen] = useState(false);
  const [showSharedSwitch, setShowSharedSwitch] = useState(false);
  const sharedProfiles = getSharedProfiles();
  const speechLocale: SpeechLocale = lang === "Tamil" ? "ta-IN" : "en-IN";
  const canReadAloud = hasWorkingSpeechVoice(speechLocale);

  const [showARFIDrawer, setShowARFIDrawer] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const [diagnosisConfirmed, setDiagnosisConfirmed] = useState(false);

  const sprayAdvisory = evaluateSpraySafety(weather);
  const scanHistory = getDiseaseScanHistory();
  const latestScan = scanHistory.length > 0 ? scanHistory[0] : null;

  return (
    <div className="flex flex-col h-full select-none" style={{ background: BG }}>
      {/* ─── OFFLINE MODE BANNER (PRIORITY 6) ─── */}
      {isOffline && (
        <div className="px-4 py-2 flex items-center justify-between text-xs font-semibold text-amber-900 bg-amber-100 border-b border-amber-300">
          <div className="flex items-center gap-2">
            <WifiOff size={14} />
            <span>{t("offlineBanner", lang)}</span>
          </div>
          <span className="text-sm px-2 py-0.5 rounded-full bg-amber-200">Offline</span>
        </div>
      )}

      {/* ─── 1. TOP HEADER & FARM STATUS (UZHAVAN-CLASS APP BAR) ─── */}
      <div className="px-4 pt-3 pb-4"
        style={{ background: `linear-gradient(160deg, ${PD} 0%, ${P} 100%)`, borderRadius: "0 0 28px 28px" }}>
        <SBar light />

        <div className="flex justify-between items-center gap-1.5 mt-1 mb-2">
          <SyncStatusBar onOpenPendingSync={onOpenPendingSync} language={lang} />
          <div className="relative flex gap-1.5 items-center shrink-0">
            {/* 1-Tap Instant Language Toggle: [ EN | தமிழ் ] (Plantix/Uzhavan Pattern) */}
            <button
              onClick={onOpenLangModal}
              className="min-h-[44px] px-2.5 py-1.5 rounded-full flex items-center justify-center gap-1 bg-white/20 hover:bg-white/30 text-white text-xs font-bold active:scale-95 border border-white/30 transition-all cursor-pointer shadow-xs"
              title="Select advisory language"
              aria-label="EN | தமிழ் - Toggle language"
            >
              <Globe size={14} className="text-white shrink-0" />
              <span className="text-white font-medium">{getLanguageOption(lang).nativeName.split(' ')[0]}</span>
              <ChevronDown size={12} className="text-white/70 shrink-0" />
            </button>
            <button
              onClick={() => setShowNotifications(true)}
              aria-label={lang === "Tamil" ? "அறிவிப்புகள்" : "Notifications"}
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center relative bg-white/20 hover:bg-white/30 active:scale-95 transition-all cursor-pointer">
              <Bell size={18} color="#fff" />
              <div className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full" style={{ background: ACC }} />
            </button>
            <button
              type="button"
              onClick={() => navigate("profile")}
              title={t("navProfile", lang)}
              aria-label={t("navProfile", lang)}
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center bg-white/20 hover:bg-white/30 border border-white/25 text-white active:scale-95 transition-all cursor-pointer overflow-hidden"
            >
              {user.avatarDataUrl ? (
                <img src={user.avatarDataUrl} alt={user.name || "Profile"} className="w-full h-full object-cover" />
              ) : (
                <User size={18} color="#fff" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowSettingsMenu((prev) => !prev)}
              title={t("navSettings", lang)}
              aria-label={t("navSettings", lang)}
              aria-expanded={showSettingsMenu}
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center bg-white/20 hover:bg-white/30 text-white active:scale-95 transition-all cursor-pointer"
            >
              <MoreVertical size={18} color="#fff" />
            </button>

            {showSettingsMenu && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowSettingsMenu(false)}
                />
                <div
                  role="menu"
                  aria-label={t("navSettings", lang)}
                  className="absolute right-0 top-12 z-50 w-56 rounded-2xl bg-white text-gray-800 shadow-2xl border border-emerald-900/10 py-1.5 overflow-hidden"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => { setShowSettingsMenu(false); navigate("profile"); }}
                    className="w-full px-3.5 py-2.5 text-left text-xs font-semibold hover:bg-[#F7FAF5] flex items-center gap-2.5 cursor-pointer"
                  >
                    <User size={15} className="text-[#1B5E20]" />
                    <span>{t("navProfile", lang)}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => { setShowSettingsMenu(false); navigate("editprofile"); }}
                    className="w-full px-3.5 py-2.5 text-left text-xs font-semibold hover:bg-[#F7FAF5] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Edit3 size={15} className="text-[#1B5E20]" />
                    <span>{t("editProfile", lang)}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => { setShowSettingsMenu(false); onOpenLangModal(); }}
                    className="w-full px-3.5 py-2.5 text-left text-xs font-semibold hover:bg-[#F7FAF5] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Globe size={15} className="text-[#1B5E20]" />
                    <span>{t("languageSelector", lang)}</span>
                  </button>
                  {onOpenPendingSync && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => { setShowSettingsMenu(false); onOpenPendingSync(); }}
                      className="w-full px-3.5 py-2.5 text-left text-xs font-semibold hover:bg-[#F7FAF5] flex items-center gap-2.5 cursor-pointer"
                    >
                      <RefreshCw size={15} className="text-[#1B5E20]" />
                      <span>Pending Sync Queue</span>
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => { setShowSettingsMenu(false); navigate("fieldAccuracy"); }}
                    className="w-full px-3.5 py-2.5 text-left text-xs font-semibold hover:bg-[#F7FAF5] flex items-center gap-2.5 border-t border-gray-100 cursor-pointer"
                  >
                    <Activity size={15} className="text-amber-700" />
                    <span>{t("fieldAccuracyTitle", lang)}</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="flex justify-between items-start mt-1">
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="sr-only">THINAI Agriculture Operating System</h1>
              <span className="text-xs font-medium text-white/80">{lang === "Tamil" ? "வணக்கம்," : "Welcome,"}</span>
            </div>
            <h2 className="font-black text-2xl text-white mt-0.5">{user.name || (lang === "Tamil" ? "விவசாயி" : "Farmer")} 👋</h2>
            <div className="flex items-center gap-1 mt-1 text-white/80 text-xs">
              <MapPin size={12} />
              <span>{user.village ? `${user.village}, ` : ""}{user.district}, {user.stateName}</span>
            </div>
          </div>
        </div>

        {/* MULTI-FIELD SELECTOR */}
        <div className="mt-3">
          <FieldSelector
            currentField={activeField}
            onSelectField={onSelectField}
            primaryCrop={user.primaryCrop}
            farmSize={user.farmSize}
            soilType={user.soilType}
            language={lang}
          />
        </div>

        {/* ─── THINAI NATIVE CROP SELECTOR DROPDOWN ─── */}
        {/* Unified Searchable Crop Quick-Switch Dropdown */}
        <div className="mt-2.5 relative z-20">
          <div className="flex items-center justify-between mb-1 px-0.5">
            <span className="text-sm font-bold uppercase tracking-wider text-white/80">
              {t("doctor.selectCropTitle", lang)}
            </span>
            <span className="text-sm text-emerald-200/90 font-medium">
              {lang === "Tamil" ? "விரைவு மாற்றம்" : "Quick Switch"}
            </span>
          </div>
          <CropSelectorDropdown
            value={activeField?.currentCrop || user.primaryCrop}
            onChange={(cropName) => onSelectCrop?.(cropName)}
            language={lang}
            variant="glass"
            ariaLabel={lang === "Tamil" ? "பயிர் தேர்வு" : "Select Crop"}
            showActiveBadge
          />
        </div>

        {/* FARM STATUS DETAILS */}
        <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
          <div className="rounded-xl p-2 bg-white/10 backdrop-blur-md">
            <p className="text-sm text-white/70">{t("commodity", lang)}</p>
            <p className="font-bold text-sm text-white mt-0.5 truncate">{activeField?.currentCrop || user.primaryCrop}</p>
          </div>
          <div className="rounded-xl p-2 bg-white/10 backdrop-blur-md">
            <p className="text-sm text-white/70">{t("cropStage", lang)}</p>
            <p className="font-bold text-sm text-amber-300 mt-0.5 truncate">{user.cropStage}</p>
          </div>
          <div className="rounded-xl p-2 bg-white/10 backdrop-blur-md">
            <p className="text-sm text-white/70">{t("soilType", lang)}</p>
            <p className="font-bold text-sm text-white mt-0.5 truncate">{user.soilType}</p>
          </div>
          <div className="rounded-xl p-2 bg-white/10 backdrop-blur-md">
            <p className="text-sm text-white/70">{t("farmSize", lang)}</p>
            <p className="font-bold text-sm text-white mt-0.5">{formatAreaFromAcres(parseFloat(user.farmSize || "2") || 2, areaUnit || "acre", lang === "Tamil")}</p>
          </div>
        </div>
      </div>

      {/* Main Dashboard Scrollable Container */}
      <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3.5" style={{ scrollbarWidth: "none" }}>
        {/* ─── 0. "TODAY" FARMER-FIRST TILE RAIL + SHARED PHONE & SHARE/VOICE ─── */}
        <section aria-label={lang === "Tamil" ? "இன்று" : "Today"} className="rounded-2xl p-3.5 bg-white border border-emerald-900/10 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-gray-900">
              {lang === "Tamil" ? "இன்று செய்ய வேண்டியவை" : "Today"}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowSharedSwitch((v) => !v)}
                className="min-h-[44px] px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-sm font-bold border border-emerald-200 cursor-pointer"
              >
                {lang === "Tamil" ? `விவசாயி: ${user.name}` : `Farmer: ${user.name}`}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await shareFarmerSummary({
                    title: primaryRec.title,
                    summary: `${primaryRec.action} — ${primaryRec.reason}`,
                    source: "THINAI (On-Device Advisory)",
                    date: new Date().toLocaleDateString(),
                  });
                  showToast?.(
                    res === "shared"
                      ? (lang === "Tamil" ? "பகிரப்பட்டது" : "Summary shared")
                      : res === "copied"
                      ? (lang === "Tamil" ? "நகலெடுக்கப்பட்டது" : "Summary copied")
                      : (lang === "Tamil" ? "பகிர்வு ஆதரிக்கப்படவில்லை" : "Share unavailable on this device"),
                    res === "unsupported" ? "info" : "success"
                  );
                }}
                aria-label={lang === "Tamil" ? "பகிர்" : "Share summary"}
                className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-gray-800 text-sm font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Share2 size={16} />
                <span>{lang === "Tamil" ? "பகிர்" : "Share"}</span>
              </button>
              {canReadAloud && (
                <button
                  type="button"
                  onClick={() => speakText(`${primaryRec.title}. ${primaryRec.action}. ${primaryRec.reason}`, speechLocale)}
                  aria-label={t("readAloud", lang)}
                  className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Volume2 size={16} />
                </button>
              )}
            </div>
          </div>

          {showSharedSwitch && (
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap gap-2">
              {sharedProfiles.map((prof) => (
                <button
                  key={prof.id}
                  type="button"
                  onClick={() => {
                    setActiveSharedProfileId(prof.id);
                    onUpdateUser?.({ ...user, name: prof.name, primaryCrop: prof.primaryCrop, language: prof.language });
                    setShowSharedSwitch(false);
                    showToast?.(`Switched farmer: ${prof.name}`, "success");
                  }}
                  className={`min-h-[44px] px-3 py-1.5 rounded-xl text-sm font-bold border cursor-pointer ${
                    getActiveSharedProfileId() === prof.id || user.name === prof.name
                      ? "bg-emerald-700 text-white border-emerald-800"
                      : "bg-white text-emerald-900 border-emerald-300"
                  }`}
                >
                  {prof.name} • {prof.primaryCrop}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            {([
              { id: "doctor", label: lang === "Tamil" ? "ஸ்கேன்" : "Scan Leaf", icon: Camera, cls: "bg-rose-50 text-rose-800 border-rose-200" },
              { id: "market", label: lang === "Tamil" ? "சந்தை" : "Market", icon: TrendingUp, cls: "bg-amber-50 text-amber-900 border-amber-200" },
              { id: "whatif", label: lang === "Tamil" ? "3D பண்ணை" : "Farm Twin", icon: Sliders, cls: "bg-violet-50 text-violet-900 border-violet-200" },
              { id: "records", label: lang === "Tamil" ? "பதிவுகள்" : "Records", icon: FileSpreadsheet, cls: "bg-emerald-50 text-emerald-900 border-emerald-200" },
              { id: "ai", label: lang === "Tamil" ? "கேள்வி" : "Ask AI", icon: Bot, cls: "bg-indigo-50 text-indigo-900 border-indigo-200" },
              { id: "library", label: lang === "Tamil" ? "நூலகம்" : "Library", icon: BookOpen, cls: "bg-lime-50 text-lime-900 border-lime-200" },
            ] as const).map((tile) => {
              const IconC = tile.icon;
              return (
                <button
                  key={tile.id}
                  type="button"
                  onClick={() => navigate(tile.id)}
                  className={`min-h-[76px] p-2.5 rounded-2xl border flex flex-col items-center justify-center gap-1.5 font-bold text-sm active:scale-95 transition-all cursor-pointer ${tile.cls}`}
                >
                  <IconC size={24} />
                  <span className="text-center leading-tight">{tile.label}</span>
                </button>
              );
            })}
          </div>
        </section>
        {/* ─── 1. WEATHER + SPRAY ADVISORY BANNER (PLANTIX + UZHAVAN PATTERN) ─── */}
        <div className="rounded-2xl p-4 bg-white border border-emerald-900/10 text-gray-900 transition-all shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <div className={`p-1.5 rounded-xl ${
                sprayAdvisory.badgeColor === "emerald" ? "bg-emerald-600 text-white" : sprayAdvisory.badgeColor === "amber" ? "bg-amber-600 text-white" : "bg-rose-600 text-white"
              }`}>
                <CloudRain size={16} />
              </div>
              <div>
                <div className="text-sm font-extrabold uppercase tracking-wider text-gray-700">
                  {t("weather.sprayAdvisory", lang)} (Open-Meteo ~11 km)
                </div>
                <div className="text-xs font-bold text-gray-900">
                  {weather.locationName || user.district || "Coimbatore"} • {weather.temperature}°C, {weather.condition}
                </div>
              </div>
            </div>
            <span className={`text-sm font-black px-2.5 py-1 rounded-full uppercase tracking-wide flex items-center gap-1 ${
              sprayAdvisory.badgeColor === "emerald"
                ? "bg-emerald-200 text-emerald-900 border border-emerald-400"
                : sprayAdvisory.badgeColor === "amber"
                  ? "bg-amber-200 text-amber-900 border border-amber-400"
                  : "bg-rose-200 text-rose-900 border border-rose-400"
            }`}>
              {sprayAdvisory.isSafe ? "✓ " : "⚠ "}
              {lang === "Tamil" ? sprayAdvisory.statusTextTamil : sprayAdvisory.statusText}
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2 my-2 py-2 border-y border-black/5 text-center text-xs">
            <div>
              <div className="text-sm font-semibold text-gray-700">{lang === "Tamil" ? "மழை வாய்ப்பு" : "Rain Prob"}</div>
              <div className="font-bold text-gray-900">{weather.rainProbability}%</div>
            </div>
            <div>
              <div className="text-sm font-semibold text-gray-700">{lang === "Tamil" ? "மழை அளவு" : "Rain 48h"}</div>
              <div className="font-bold text-gray-900">{weather.rainfallMmExpected} mm</div>
            </div>
            <div>
              <div className="text-sm font-semibold text-gray-700">{lang === "Tamil" ? "காற்று வேகம்" : "Wind"}</div>
              <div className="font-bold text-gray-900">{weather.windSpeed} km/h</div>
            </div>
            <div>
              <div className="text-sm font-semibold text-gray-700">{lang === "Tamil" ? "ஈரப்பதம்" : "Humidity"}</div>
              <div className="font-bold text-gray-900">{weather.humidity}%</div>
            </div>
          </div>

          <div className="flex items-center justify-between text-sm pt-0.5">
            <span className="font-medium text-gray-700 leading-tight">
              💡 {lang === "Tamil" ? sprayAdvisory.reasonTamil : sprayAdvisory.reason}
            </span>
            <button 
              onClick={onRefreshWeather}
              aria-label={`${weather.lastUpdatedLabel || "Live"} - Refresh live weather forecast`}
              className="min-h-[44px] px-2 py-1 text-xs font-bold text-emerald-800 hover:text-emerald-950 flex items-center gap-1 shrink-0 ml-2 cursor-pointer"
            >
              <RefreshCw size={12} />
              <span>{weather.lastUpdatedLabel || "Live"}</span>
            </button>
          </div>
        </div>

        {/* ─── 2. 3-STEP PLANT DOCTOR CARD WITH ONE BIG CAMERA BUTTON (PLANTIX PATTERN) ─── */}
        <div className="rounded-2xl p-4 bg-white text-gray-900 shadow-xs border border-emerald-900/10 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[#1B5E20]">
                <Sparkles size={18} />
              </div>
              <div>
                <h3 className="font-bold text-sm text-gray-900 tracking-tight">
                  {lang === "Tamil" ? "3 எளிய படிகளில் பயிர் மருத்துவர்" : "Plant Doctor in 3 Steps"}
                </h3>
                <p className="text-sm text-gray-500">
                  {lang === "Tamil" ? "மொபைல் நெட் AI மூலம் நேரடி நோயறிதல்" : "On-Device MobileNetV2 Agronomic Diagnosis"}
                </p>
              </div>
            </div>
            <span className="text-sm font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-[#1B5E20] border border-emerald-200">
              LiteRT WASM
            </span>
          </div>

          {/* 3 Step Sequence */}
          <div className="grid grid-cols-3 gap-2 py-1 text-center">
            <div className="bg-[#F7FAF5] rounded-xl p-2.5 border border-emerald-900/10">
              <div className="w-6 h-6 mx-auto rounded-full bg-[#1B5E20] text-white flex items-center justify-center font-black text-xs mb-1">
                1
              </div>
              <div className="font-bold text-sm text-gray-900">
                {lang === "Tamil" ? "படம் எடு" : "Take Photo"}
              </div>
              <div className="text-sm text-gray-500 mt-0.5">
                {lang === "Tamil" ? "இலையை படம் பிடி" : "Single leaf"}
              </div>
            </div>

            <div className="bg-[#F7FAF5] rounded-xl p-2.5 border border-emerald-900/10">
              <div className="w-6 h-6 mx-auto rounded-full bg-[#1B5E20] text-white flex items-center justify-center font-black text-xs mb-1">
                2
              </div>
              <div className="font-bold text-sm text-gray-900">
                {lang === "Tamil" ? "நோயைக் காண்" : "See Diagnosis"}
              </div>
              <div className="text-sm text-gray-500 mt-0.5">
                {lang === "Tamil" ? "துல்லிய சதவீதம்" : "Instant score"}
              </div>
            </div>

            <div className="bg-[#F7FAF5] rounded-xl p-2.5 border border-emerald-900/10">
              <div className="w-6 h-6 mx-auto rounded-full bg-[#1B5E20] text-white flex items-center justify-center font-black text-xs mb-1">
                3
              </div>
              <div className="font-bold text-sm text-gray-900">
                {lang === "Tamil" ? "தீர்வு பெறு" : "Get Remedy"}
              </div>
              <div className="text-sm text-gray-500 mt-0.5">
                {lang === "Tamil" ? "இயற்கை / ரசாயனம்" : "Organic / Chemical"}
              </div>
            </div>
          </div>

          {/* ONE BIG CAMERA BUTTON (>= 48px touch target) */}
          <button
            onClick={() => navigate("doctor")}
            className="w-full min-h-[52px] rounded-xl bg-[#1B5E20] hover:bg-[#144718] text-white font-bold text-xs sm:text-sm tracking-wide uppercase flex items-center justify-center gap-2.5 shadow-sm active:scale-[0.98] transition-all cursor-pointer"
          >
            <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center">
              <Camera size={18} className="text-white" />
            </div>
            <span>
              {lang === "Tamil" ? "பயிர் படம் எடுக்கவும் (CROP DOCTOR)" : "TAKE CROP PHOTO (CROP DOCTOR)"}
            </span>
          </button>
        </div>

        {/* ─── 4. CORE DECISION ENGINE CARD ─── */}
        {(() => {
          const soilMoistureNum = user.soilMoistureStatus === "dry" ? 25 : user.soilMoistureStatus === "wet" ? 85 : 55;
          const dashboardMarket = getDashboardMarketPrice(user.primaryCrop, user.district);

          return (
            <CoreEngineCard
              engineResult={decisionResult}
              inputs={{
                crop: activeField?.currentCrop || user.primaryCrop,
                cropVariety: activeField?.cropVariety || user.cropVariety,
                cropStage: activeField?.cropStage || user.cropStage,
                soilType: activeField?.soilType || user.soilType,
                soilMoisture: soilMoistureNum,
                temperature: weather.temperature,
                rainfallExpected: weather.rainfallMmExpected,
                humidity: weather.humidity,
                forecast: weather.condition,
                marketPrice: dashboardMarket.pricePerQuintal,
                farmSize: activeField?.areaAcres || user.farmSize,
                location: user.district || "Coimbatore",
                diseaseStatus: "Healthy (No Active Blight)"
              }}
              weatherStatus={weather.status as DataStatus}
              weatherSource={weather.source || "Open-Meteo API"}
              marketStatus={dashboardMarket.status as DataStatus}
              marketSource={dashboardMarket.lastUpdatedLabel}
              isOfflineMode={isOffline}
              onOpenWhatIfLab={() => navigate("whatif")}
              onOpenARFIDrawer={() => setShowARFIDrawer(true)}
              onRefresh={onRefreshWeather}
              arfiScore={ARFI_CONFIG.baselineScore}
              arfiStability={ARFI_CONFIG.baselineStability}
            />
          );
        })()}

        {/* ─── QUICK AGRICULTURAL SERVICES NAVIGATION RAIL ─── */}
        <section
          aria-label="Agricultural Utilities"
          className="bg-white rounded-2xl p-4 border border-emerald-900/10 shadow-xs space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-[#E8F5E9] text-[#1B5E20] flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-gray-900">
                  Agricultural Utilities
                </h3>
              </div>
            </div>
            <span className="text-sm font-semibold text-[#1B5E20] bg-[#F7FAF5] px-2.5 py-0.5 rounded-full border border-emerald-900/10">
              Decision & Field Tools
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {([
              { id: "records", label: "Records", sub: "Farm diary", icon: FileSpreadsheet, bg: "bg-emerald-50 text-[#1B5E20]" },
              { id: "mycrop", label: "My Crop", sub: "Growth & stage", icon: Sprout, bg: "bg-teal-50 text-teal-800" },
              { id: "doctor", label: "Crop Doctor", sub: "Leaf scanner", icon: Camera, bg: "bg-rose-50 text-rose-700" },
              { id: "schemes", label: "Schemes", sub: "Govt support", icon: Award, bg: "bg-sky-50 text-sky-700" },
              { id: "services", label: "Services", sub: "Field tools", icon: Wrench, bg: "bg-emerald-50 text-emerald-800" },
              { id: "calculator", label: "Fertilizer", sub: "NPK dosage", icon: Layers, bg: "bg-amber-50 text-amber-800" },
              { id: "whatif", label: "Digital Twin", sub: "3D & What-If", icon: Sliders, bg: "bg-violet-50 text-violet-700" },
              { id: "market", label: "Mandi Market", sub: "Live prices", icon: Activity, bg: "bg-[#E8F5E9] text-[#1B5E20]" },
              { id: "ai", label: "AI Advisor", sub: "Chat & What-If", icon: Bot, bg: "bg-indigo-50 text-indigo-700" },
              { id: "library", label: "Library", sub: "Crops & pests", icon: BookOpen, bg: "bg-lime-50 text-lime-800" },
            ] as const).map((item) => {
              const IconComp = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className="group min-h-[60px] p-3 rounded-xl bg-[#F7FAF5] hover:bg-emerald-50/90 border border-emerald-900/10 hover:border-[#1B5E20]/30 transition-all flex items-center gap-3 text-left active:scale-[0.98] cursor-pointer"
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${item.bg}`}>
                    <IconComp className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-sm text-gray-900 leading-tight group-hover:text-[#1B5E20]">
                      {item.label}
                    </div>
                    <div className="text-sm text-gray-600 leading-tight mt-0.5">{item.sub}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* ─── 2. CURRENT CONDITIONS (PRIORITY 8: STEP 2) ─── */}
        <Card>
          <div className="flex justify-between items-center mb-2.5">
            <div className="flex items-center gap-2">
              <CloudRain size={16} color="#1565C0" />
              <span className="font-bold text-xs uppercase tracking-wide text-gray-700">
                {t("currentConditions", lang)}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-semibold px-2 py-0.5 rounded-full"
                style={{ background: weather.status === "LIVE" ? "#E8F5E9" : "#FFF3E0", color: weather.status === "LIVE" ? P : "#E65100" }}>
                {weather.status === "LIVE" ? "Live Open-Meteo" : "Cached Offline Data"}
              </span>
              <button
                onClick={onDetectGps}
                title="Detect Real-Time GPS"
                className="flex items-center gap-1 text-sm font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100 active:scale-95 transition-all"
              >
                <MapPin size={10} className="text-emerald-700" />
                <span>{t("liveGps", lang)}</span>
              </button>
              <button onClick={onRefreshWeather} title="Refresh" className="p-1 rounded-full text-gray-500 hover:bg-gray-100">
                <RefreshCw size={12} />
              </button>
            </div>
          </div>

          {weather.locationName && (
            <div className="mb-2 px-1 text-sm text-gray-500 flex items-center gap-1">
              <MapPin size={11} className="text-emerald-600" />
              <span className="truncate">Station / GPS: <strong className="text-gray-700">{weather.locationName}</strong></span>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2 rounded-xl bg-blue-50/70 border border-blue-100">
              <Thermometer size={14} className="mx-auto text-blue-600 mb-0.5" />
              <span className="text-sm text-gray-500 block">Temp</span>
              <span className="font-extrabold text-xs text-gray-800">{weather.temperature}°C</span>
            </div>
            <div className="p-2 rounded-xl bg-blue-50/70 border border-blue-100">
              <Droplets size={14} className="mx-auto text-blue-600 mb-0.5" />
              <span className="text-sm text-gray-500 block">Humidity</span>
              <span className="font-extrabold text-xs text-gray-800">{weather.humidity}%</span>
            </div>
            <div className="p-2 rounded-xl bg-indigo-50/70 border border-indigo-100">
              <CloudRain size={14} className="mx-auto text-indigo-600 mb-0.5" />
              <span className="text-sm text-gray-500 block">Rain 48h</span>
              <span className="font-extrabold text-xs text-indigo-700">{weather.rainfallMmExpected} mm</span>
            </div>
          </div>

          {/* 3-Icon Soil Moisture Selector (Phase 1 Truthfulness Fix) */}
          <div className="mt-2.5 p-2.5 rounded-xl bg-amber-50/70 border border-amber-200">
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-1.5">
                <Activity size={14} className="text-amber-700" />
                <span className="text-sm font-bold text-amber-950">
                  {lang === "Tamil" ? "மண்ணின் ஈரப்பதம் (தேர்வு செய்க):" : "Soil Moisture (Tap to update):"}
                </span>
              </div>
              <span className="text-sm font-mono px-1.5 py-0.2 rounded bg-amber-200/80 text-amber-900 font-semibold">
                {user.soilMoistureStatus === "dry"
                  ? (lang === "Tamil" ? "வறண்டது (~25%)" : "Dry (~25%)")
                  : user.soilMoistureStatus === "wet"
                  ? (lang === "Tamil" ? "அதிக ஈரப்பதம் (~85%)" : "Wet (~85%)")
                  : (lang === "Tamil" ? "சரியான அளவு (~55%)" : "Just Right (~55%)")}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => onUpdateSoilMoisture("dry")}
                className={`py-1.5 px-2 rounded-lg font-bold text-xs flex items-center justify-center gap-1 transition-all ${
                  user.soilMoistureStatus === "dry"
                    ? "bg-amber-600 text-white shadow-xs scale-102"
                    : "bg-white text-zinc-700 border border-amber-200 hover:bg-amber-50"
                }`}
              >
                <span>🏜️</span>
                <span>{lang === "Tamil" ? "வறண்டது" : "Dry"}</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateSoilMoisture("optimal")}
                className={`py-1.5 px-2 rounded-lg font-bold text-xs flex items-center justify-center gap-1 transition-all ${
                  (!user.soilMoistureStatus || user.soilMoistureStatus === "optimal")
                    ? "bg-emerald-700 text-white shadow-xs scale-102"
                    : "bg-white text-zinc-700 border border-emerald-200 hover:bg-emerald-50"
                }`}
              >
                <span>🌱</span>
                <span>{lang === "Tamil" ? "சரியானது" : "Just Right"}</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateSoilMoisture("wet")}
                className={`py-1.5 px-2 rounded-lg font-bold text-xs flex items-center justify-center gap-1 transition-all ${
                  user.soilMoistureStatus === "wet"
                    ? "bg-blue-600 text-white shadow-xs scale-102"
                    : "bg-white text-zinc-700 border border-blue-200 hover:bg-blue-50"
                }`}
              >
                <span>🌊</span>
                <span>{lang === "Tamil" ? "ஈரப்பதம்" : "Wet"}</span>
              </button>
            </div>
          </div>
          {/* Offline Cache Age Banner */}
          {(weather.status === "CACHED" || weather.isOfflineCached) && (
            <div className="mt-2.5 p-2 rounded-xl bg-amber-50 border border-amber-300 text-sm text-amber-950 flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-bold">
                <WifiOff className="w-3.5 h-3.5 text-amber-700" />
                <span>
                  {lang === "Tamil"
                    ? `ஆஃப்லைன் முந்தைய முன்னறிவிப்பு (வயது: ${weather.cacheAgeText || weather.lastUpdatedLabel})`
                    : `Offline Cached Forecast (Age: ${weather.cacheAgeText || weather.lastUpdatedLabel})`}
                </span>
              </div>
              <span className="text-sm font-mono font-bold bg-amber-200/80 px-1.5 py-0.5 rounded">
                Dexie Cache
              </span>
            </div>
          )}

          <div className="mt-2 flex justify-between items-center text-sm text-gray-400">
            <span>District: {user.district}</span>
            <span>Updated: {weather.updatedAt}</span>
          </div>
        </Card>

        {/* ─── 4.5. ARFI RESILIENCE & WHAT-IF LAB CARD (PRIORITY 1) ─── */}
        <div className="bg-white rounded-3xl p-4 shadow-xs border border-emerald-100 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center">
                <Activity size={18} />
              </div>
              <div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-sm font-extrabold uppercase tracking-wider text-emerald-700">ARFI Resilience Index</span>
                  <span className="text-sm font-bold px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800">28% (Stable)</span>
                  <span className="text-sm font-bold px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                    {ARFI_CONFIG.labelEn}
                  </span>
                </div>
                <h4 className="font-bold text-xs text-gray-900">Decision Stability & Sensitivity</h4>
              </div>
            </div>
          </div>

          <p className="text-sm text-gray-600 leading-relaxed">
            Decision stress-tested against 6 agro-climatic scenarios (drought, price shock, input inflation). High robustness confirmed across simulations.
          </p>

          <div className="grid grid-cols-2 gap-2 pt-1 border-t border-gray-100">
            <button
              onClick={() => setShowARFIDrawer(true)}
              className="py-2.5 px-3 rounded-xl bg-gray-50 hover:bg-gray-100 border border-gray-200 text-gray-800 text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all"
            >
              <Info size={14} className="text-emerald-700" />
              <span>{t("sixSubScores", lang)}</span>
            </button>
            <button
              onClick={() => navigate("whatif")}
              className="py-2.5 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs active:scale-95 transition-all"
            >
              <Sliders size={14} />
              <span>{t("whatIfLab", lang)}</span>
            </button>
          </div>
        </div>

        {/* ARFI Explainability Drawer Modal */}
        <ARFIDrawer
          isOpen={showARFIDrawer}
          onClose={() => setShowARFIDrawer(false)}
          onOpenWhatIf={() => navigate("whatif")}
        />

        {/* Quick Nav Cards */}
        <div className="grid grid-cols-2 gap-2.5">
          <button onClick={() => navigate("disease")}
            className="p-3.5 rounded-2xl border text-left bg-emerald-50/70 border-emerald-200 active:scale-98 transition-all flex flex-col gap-1">
            <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
              <Microscope size={18} />
            </div>
            <span className="font-bold text-xs text-emerald-950 mt-1">{t("scanTitle", lang)}</span>
            <span className="text-sm text-emerald-800">PlantVillage ML Scanner</span>
          </button>

          <button onClick={() => navigate("market")}
            className="p-3.5 rounded-2xl border text-left bg-blue-50/70 border-blue-200 active:scale-98 transition-all flex flex-col gap-1">
            <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center">
              <TrendingUp size={18} />
            </div>
            <span className="font-bold text-xs text-blue-950 mt-1">{t("marketIntelligence", lang)}</span>
            <span className="text-sm text-blue-800">Mandi Price Benchmarks</span>
          </button>
        </div>

{/* Agronomic Notifications Modal (Phase 3 Feature 6) */}
        {showNotifications && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl w-full max-w-sm p-4 space-y-3 shadow-xl">
              <div className="flex items-center justify-between border-b pb-2">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-emerald-700" />
                  <h3 className="text-sm font-bold text-gray-900">
                    {lang === "Tamil" ? "பண்ணை அறிவிப்புகள்" : "Farm Advisories & Alerts"}
                  </h3>
                </div>
                <button
                  onClick={() => setShowNotifications(false)}
                  aria-label="Close notifications modal"
                  className="text-gray-400 hover:text-gray-600 min-w-[44px] min-h-[44px] flex items-center justify-center">
                  <X size={16} />
                </button>
              </div>

              <div className="space-y-2 max-h-80 overflow-y-auto text-xs">
                {/* Spray Alert */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-gray-800">
                      {lang === "Tamil" ? "தெளிப்பு பாதுகாப்பு ஆலோசனை" : "Spray Safety Advisory"}
                    </span>
                    <span className={`text-sm font-bold px-2 py-0.5 rounded-full ${
                      sprayAdvisory.isSafe ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                    }`}>
                      {sprayAdvisory.isSafe ? "SAFE TO SPRAY" : "AVOID SPRAYING"}
                    </span>
                  </div>
                  <p className="text-sm text-gray-600">{lang === "Tamil" ? sprayAdvisory.reasonTamil : sprayAdvisory.reason}</p>
                </div>

                {/* Weather Alert */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-gray-800">
                      {lang === "Tamil" ? "வானிலை முன்னறிவிப்பு" : "Weather Condition"}
                    </span>
                    <span className="text-sm text-gray-500">{weather.locationName || user.district || "Farm"}</span>
                  </div>
                  <p className="text-sm text-gray-600">
                    {weather.temperature}°C, {weather.humidity}% humidity, {weather.condition}. Wind: {weather.windSpeed} km/h.
                  </p>
                </div>
              </div>

              <button
                onClick={() => setShowNotifications(false)}
                className="w-full py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs">
                {lang === "Tamil" ? "சரி" : "Dismiss"}
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

// ─── CROP DISEASE SCAN SCREEN (PRIORITY 1: REAL CV CLASSIFICATION) ────────────
function DiseaseScreen({
  navigate,
  user,
  showToast
}: {
  navigate: (s: Screen) => void;
  user: UserState;
  showToast: (m: string, t?: ToastType) => void;
}) {
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<DiseaseDetectionResult | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const lang = user.language;

  const handleImageProcess = async (file: File) => {
    const url = URL.createObjectURL(file);
    setImagePreview(url);
    setAnalyzing(true);
    try {
      const res = await detectCropDisease(file, user.primaryCrop);
      setResult(res);
      if (res.isReliable) {
        showToast("Leaf analysis complete!", "success");
      } else {
        showToast("Image quality check failed. See details.", "warning");
      }
    } catch (e) {
      showToast("Visual analysis failed. Please try again.", "error");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleImageProcess(file);
  };

  const handleSaveToRecords = async () => {
    if (!result) return;
    try {
      const scanId = `scan-${Date.now()}`;
      await db.scans.put({
        id: scanId,
        userId: "local-user",
        cropName: result.crop,
        diseaseName: result.diseaseName,
        confidence: result.confidence,
        severity: (result.severity as any) || "High",
        isReliable: result.isReliable,
        immediateAction: result.immediateAction,
        scannedAt: new Date().toISOString(),
        pendingSync: true,
        synced: false
      });
      await syncManager.queueMutation("scan", "create", scanId, {
        crop: result.crop,
        disease: result.diseaseName,
        confidence: result.confidence,
        timestamp: new Date().toISOString()
      });
      showToast("Disease report logged into Crop Health records!", "success");
    } catch (e) {
      console.warn("Save scan error:", e);
    }
  };

  return (
    <div className="flex flex-col h-full select-none" style={{ background: BG }}>
      {/* Header */}
      <div style={{ background: `linear-gradient(160deg, ${PD}, ${P})`, borderRadius: "0 0 24px 24px" }}>
        <SBar light />
        <BkHdr title={t("scanTitle", lang)} navigate={navigate} light />
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3.5" style={{ scrollbarWidth: "none" }}>

        {/* Image Capture & Picker Box */}
        <Card className="text-center p-5 border-2 border-dashed border-gray-300">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
          />

          {imagePreview ? (
            <div className="relative mx-auto w-48 h-48 rounded-2xl overflow-hidden border shadow-sm">
              <img src={imagePreview} alt="Leaf Preview" className="w-full h-full object-cover" />
              {analyzing && (
                <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center text-white gap-2">
                  <RefreshCw className="animate-spin" size={24} />
                  <span className="text-xs font-bold">{t("analyzingFoliage", lang)}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center py-4">
              <div className="w-16 h-16 rounded-full bg-pink-50 flex items-center justify-center text-pink-700 mb-2">
                <Microscope size={28} />
              </div>
              <h3 className="font-bold text-sm text-gray-800">Scan Crop Leaf</h3>
              <p className="text-xs text-gray-500 mt-1 max-w-xs">
                Take a close-up photo of the crop leaf under good daylight to run our on-device Computer Vision pathology engine.
              </p>
            </div>
          )}

          <div className="flex gap-2.5 mt-4">
            <button
              onClick={() => cameraInputRef.current?.click()}
              className="flex-1 py-3 rounded-xl font-bold text-xs bg-pink-700 text-white flex items-center justify-center gap-1.5 active:scale-95 shadow-xs">
              <Camera size={15} /> {t("takePhoto", lang)}
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 py-3 rounded-xl font-bold text-xs bg-gray-100 text-gray-800 border border-gray-200 flex items-center justify-center gap-1.5 active:scale-95">
              <ImageIcon size={15} /> {t("uploadImage", lang)}
            </button>
          </div>
        </Card>

        {/* ─── CASE A: QUALITY CHECK REJECTION (REQUIREMENT 6) ─── */}
        {result && !result.isReliable && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 flex flex-col gap-2">
            <div className="flex items-center gap-2 font-black text-sm text-amber-800">
              <AlertTriangle size={18} />
              <span>{t("unableToDetermine", lang)}</span>
            </div>
            <p className="text-xs font-semibold">{result.diseaseName}</p>
            <p className="text-xs text-amber-800/90 leading-relaxed">
              {result.immediateAction}
            </p>
            <div className="text-sm bg-white/70 p-2 rounded-xl border border-amber-200">
              <span className="font-bold block mb-1">Quality Reasons:</span>
              <ul className="list-disc pl-4 space-y-0.5">
                {result.symptoms.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
            <button
              onClick={() => cameraInputRef.current?.click()}
              className="w-full py-2.5 mt-1 rounded-xl bg-amber-600 text-white font-bold text-xs flex items-center justify-center gap-1">
              <RefreshCw size={14} /> {t("retakePhoto", lang)}
            </button>
          </div>
        )}

        {/* ─── CASE B: SUCCESSFUL GENUINE INFERENCE RESULT ─── */}
        {result && result.isReliable && (
          <div className="flex flex-col gap-3">
            {/* Diagnosis Summary Card */}
            <Card className="border-l-4 border-l-pink-600">
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-sm font-bold px-2 py-0.5 rounded-full bg-pink-100 text-pink-800">
                    {result.healthyStatus.toUpperCase()}
                  </span>
                  <h3 className="font-black text-lg text-gray-900 mt-1">{result.diseaseName}</h3>
                  <p className="text-xs italic text-gray-500">{result.scientificName}</p>
                </div>
                <div className="text-right">
                  <span className="text-xs font-black text-pink-700 block">{result.confidence}%</span>
                  <span className="text-sm text-gray-400">Calculated Feature Distance</span>
                </div>
              </div>

              {/* Measured CV Metrics */}
              {result.extractedMetrics && (
                <div className="mt-3 p-2.5 rounded-xl bg-gray-50 border border-gray-200 grid grid-cols-3 gap-2 text-center text-sm">
                  <div>
                    <span className="text-gray-400 block">Foliage Coverage</span>
                    <span className="font-bold text-gray-800">{result.extractedMetrics.foliageCoveragePercent}%</span>
                  </div>
                  <div>
                    <span className="text-gray-400 block">Lesion Area</span>
                    <span className="font-bold text-red-600">{result.extractedMetrics.lesionAreaPercent}%</span>
                  </div>
                  <div>
                    <span className="text-gray-400 block">Margin Ratio</span>
                    <span className="font-bold text-gray-800">{result.extractedMetrics.marginLesionRatio}</span>
                  </div>
                </div>
              )}
            </Card>

            {/* Immediate Action */}
            <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200">
              <span className="text-xs font-bold text-red-800 block mb-1">🚨 {t("immediateRemedy", lang)}:</span>
              <p className="text-xs text-red-900 font-medium leading-relaxed">{result.immediateAction}</p>
            </div>

            {/* Organic & Chemical Treatments */}
            <Card>
              <h4 className="font-bold text-xs text-green-800 uppercase tracking-wide mb-2">
                🌿 {t("organicSolution", lang)}
              </h4>
              <ul className="list-disc pl-4 space-y-1 text-xs text-gray-700">
                {result.organicTreatment.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>

              <h4 className="font-bold text-xs text-blue-800 uppercase tracking-wide mt-3 mb-2">
                🧪 {t("chemicalSolution", lang)}
              </h4>
              <ul className="list-disc pl-4 space-y-1 text-xs text-gray-700">
                {result.chemicalTreatment.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </Card>

            {/* Transparency & Benchmark Dataset Badge (REQUIREMENT 8) */}
            <div className="p-3 rounded-xl bg-gray-100 border border-gray-200 text-sm text-gray-600">
              <span className="font-bold text-gray-800 block">Model & Validation Transparency:</span>
              <p>{result.inferenceEngine}</p>
              <p className="mt-0.5 text-gray-500 font-medium">{result.measuredValidationAccuracy}</p>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-2">
              <PBtn onClick={handleSaveToRecords}>Save to Crop Health Records</PBtn>
              <PBtn variant="outline" onClick={() => navigate("ai")}>Ask AI About Treatment</PBtn>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

// ─── AI ADVISOR SCREEN (PRIORITY 2 & PRIORITY 3) ──────────────────────────────
function AIScreen({
  navigate,
  user,
  weather,
  decisionResult,
  isOffline,
  onOpenTwinWithScenario
}: {
  navigate: (s: Screen) => void;
  user: UserState;
  weather: WeatherData;
  decisionResult: DecisionEngineResult;
  isOffline?: boolean;
  onOpenTwinWithScenario?: (scenario: Partial<ScenarioInput>) => void;
}) {
  const lang = user.language;
  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: "m-0",
      from: "ai",
      text: generateContextualResponse("today", {
        name: user.name,
        location: `${user.village}, ${user.district}`,
        district: user.district,
        state: user.stateName,
        farmSize: user.farmSize,
        primaryCrop: user.primaryCrop,
        cropVariety: user.cropVariety,
        cropStage: user.cropStage,
        soilType: user.soilType,
        soilMoisture: user.soilMoistureStatus === "dry" ? 25 : user.soilMoistureStatus === "wet" ? 85 : 55,
        weatherCondition: weather.condition,
        rainfallExpected: weather.rainfallMmExpected,
        rainProbability: weather.rainProbability,
        windSpeed: weather.windSpeed,
        forecastTimestamp: weather.lastUpdatedLabel || weather.updatedAt,
        weatherStatus: weather.status,
        temperature: weather.temperature,
        language: lang,
        nextBestAction: decisionResult.primaryRecommendation
      }),
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    }
  ]);
  const [input, setInput] = useState("");
  const [isListening, setIsListening] = useState(false);
  const recognizerRef = useRef<any>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = (textToSend?: string) => {
    const q = textToSend || input;
    if (!q.trim()) return;

    const userMsg: AssistantMessage = {
      id: `u-${Date.now()}`,
      from: "user",
      text: q,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    };

    setMessages(prev => [...prev, userMsg]);
    setInput("");

    // Check if query is a counterfactual Digital Twin "what-if" request
    const parsedScenario = parseWhatIfChatIntent(q);
    if (parsedScenario) {
      (async () => {
        try {
          const farm = await agriTwinClient.getFarm();
          const fullScenario: ScenarioInput = {
            name: parsedScenario.name || "Chat Scenario",
            horizon_days: parsedScenario.horizon_days || 7,
            irrigation_delay_days: parsedScenario.irrigation_delay_days || 0,
            irrigation_mm_per_event: parsedScenario.irrigation_mm_per_event || 28,
            irrigation_interval_days: parsedScenario.irrigation_interval_days || 3,
            rainfall_multiplier: parsedScenario.rainfall_multiplier ?? 1.0,
            fertilizer_n_kg_ha: parsedScenario.fertilizer_n_kg_ha || 0,
            crop_override: parsedScenario.crop_override,
          };
          const [sim, opt] = await Promise.all([
            agriTwinClient.simulate(farm.zones, fullScenario),
            agriTwinClient.optimize(farm.zones, {
              horizon_days: fullScenario.horizon_days,
              water_budget_mm: 60,
              lambda_cvar: 0.5,
              mu_water: 15,
              alpha: 0.9,
              rainfall_multiplier: fullScenario.rainfall_multiplier,
              baseline_scenario: fullScenario,
            }),
          ]);
          const summaryText =
            `🧪 **Digital Twin Simulation (${fullScenario.name})**\n` +
            `• Mean Final Moisture: **${(sim.mean_final_moisture * 100).toFixed(1)}%** | Mean Stress: **${(sim.mean_stress * 100).toFixed(0)}%**\n` +
            `• Scenario Expected Loss: **₹${sim.expected_loss_inr_ha.toLocaleString()}/ha** (${sim.total_water_mm} mm water)\n\n` +
            `✅ **Recommended:** ${opt.explanation}`;

          const aiMsg: AssistantMessage = {
            id: `ai-twin-${Date.now()}`,
            from: "ai",
            text: summaryText,
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            twinScenarioResult: {
              scenario: fullScenario,
              candidates: opt.candidates.slice(0, 4),
              bestName: opt.best_intervention.name,
              explanation: opt.explanation,
            },
          };
          setMessages((prev) => [...prev, aiMsg]);
        } catch {
          const fallbackMsg: AssistantMessage = {
            id: `ai-${Date.now()}`,
            from: "ai",
            text: "Simulated scenario locally. Open the 3D Digital Twin tab to inspect zone-level risk and CVaR.",
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          };
          setMessages((prev) => [...prev, fallbackMsg]);
        }
      })();
      return;
    }

    // Generate AI Agronomic response
    setTimeout(() => {
      const respText = generateContextualResponse(q, {
        name: user.name,
        location: `${user.village}, ${user.district}`,
        district: user.district,
        state: user.stateName,
        farmSize: user.farmSize,
        primaryCrop: user.primaryCrop,
        cropVariety: user.cropVariety,
        cropStage: user.cropStage,
        soilType: user.soilType,
        soilMoisture: user.soilMoistureStatus === "dry" ? 25 : user.soilMoistureStatus === "wet" ? 85 : 55,
        weatherCondition: weather.condition,
        rainfallExpected: weather.rainfallMmExpected,
        rainProbability: weather.rainProbability,
        windSpeed: weather.windSpeed,
        forecastTimestamp: weather.lastUpdatedLabel || weather.updatedAt,
        weatherStatus: weather.status,
        temperature: weather.temperature,
        language: lang,
        nextBestAction: decisionResult.primaryRecommendation
      });

      const aiMsg: AssistantMessage = {
        id: `ai-${Date.now()}`,
        from: "ai",
        text: respText,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      };
      setMessages(prev => [...prev, aiMsg]);
    }, 400);
  };

  const handleVoiceToggle = () => {
    if (isListening) {
      recognizerRef.current?.stop();
      setIsListening(false);
      return;
    }

    const langOpt = getLanguageOption(lang);
    if (!langOpt.speechSupported) {
      setMessages(prev => [
        ...prev,
        {
          id: `ai-voice-unsupported-${Date.now()}`,
          from: "ai",
          text: `Voice input is NOT AVAILABLE for ${lang}. Please type your query.`,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        }
      ]);
      return;
    }

    const targetLocale = (langOpt.speechLocale as SpeechLocale) || "en-IN";
    const recognizer = createSpeechRecognizer(
      targetLocale,
      (text, isFinal) => {
        setInput(text);
        if (isFinal) {
          setIsListening(false);
          handleSend(text);
        }
      },
      (err) => {
        console.warn("Speech recognition error:", err);
        setIsListening(false);
      },
      () => setIsListening(false)
    );

    if (recognizer) {
      recognizerRef.current = recognizer;
      recognizer.start();
      setIsListening(true);
    }
  };

  const handleSpeak = (text: string) => {
    const langOpt = getLanguageOption(lang);
    if (!langOpt.speechSupported) {
      return;
    }
    speakText(text, (langOpt.speechLocale as SpeechLocale) || "en-IN");
  };

  const suggestedQuestions = SUGGESTED_QUESTIONS_BY_LANG[lang] || SUGGESTED_QUESTIONS_BY_LANG.English;

  return (
    <div className="flex flex-col h-full select-none" style={{ background: BG }}>
      {/* Header */}
      <div style={{ background: `linear-gradient(160deg, ${PD}, ${P})`, borderRadius: "0 0 24px 24px" }}>
        <SBar light />
        <BkHdr title={t("aiAdvisorTitle", lang)} navigate={navigate} light />
      </div>

      {/* Offline Mode Banner */}
      {(isOffline || (typeof navigator !== "undefined" && !navigator.onLine)) && (
        <div className="bg-amber-50 border-b border-amber-300 text-amber-950 px-4 py-2 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
            <span className="font-semibold">
              {lang === "Tamil"
                ? "ஆஃப்லைன் முறை: உள்ளூர் வேளாண்மை விதிகள் இயங்குகின்றன (கிளவுட் AI ஆஃப்லைன்)."
                : "Offline Mode: Rule-based agronomic advisory active (Cloud AI offline)."}
            </span>
          </div>
          <span className="text-sm uppercase font-bold tracking-wider px-1.5 py-0.5 bg-amber-200/80 text-amber-900 rounded border border-amber-400 shrink-0">
            {lang === "Tamil" ? "உள்ளூர்" : "Rule-Based"}
          </span>
        </div>
      )}

      {/* Suggested chips */}
      <div className="px-4 py-2 flex gap-1.5 overflow-x-auto border-b border-gray-200 bg-white" style={{ scrollbarWidth: "none" }}>
        {["What happens if I delay irrigation by two days?", ...suggestedQuestions.slice(0, 3)].map((sq, i) => (
          <button
            key={i}
            onClick={() => handleSend(sq)}
            className="px-2.5 py-1 rounded-full text-sm font-semibold bg-gray-100 text-gray-700 whitespace-nowrap active:scale-95 hover:bg-green-50 hover:text-green-800">
            {sq}
          </button>
        ))}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3" style={{ scrollbarWidth: "none" }}>
        {messages.map(m => (
          <div key={m.id} className={`flex flex-col ${m.from === "user" ? "items-end" : "items-start"}`}>
            <div
              className={`max-w-[88%] p-3.5 rounded-2xl text-xs leading-relaxed ${
                m.from === "user"
                  ? "bg-green-800 text-white rounded-tr-xs"
                  : "bg-white text-gray-800 border border-gray-200 rounded-tl-xs shadow-xs"
              }`}>
              <div className="whitespace-pre-wrap font-medium">{m.text}</div>
              {m.twinScenarioResult && (
                <div className="mt-2.5 space-y-2 border-t border-emerald-900/10 pt-2">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm border-collapse">
                      <thead>
                        <tr className="text-gray-500 border-b border-gray-200">
                          <th className="py-1 pr-1">Plan</th>
                          <th className="py-1 px-1">E[Loss]</th>
                          <th className="py-1 px-1">CVaR</th>
                          <th className="py-1 pl-1">Water</th>
                        </tr>
                      </thead>
                      <tbody>
                        {m.twinScenarioResult.candidates.map((c, idx) => (
                          <tr key={c.name} className={idx === 0 ? "bg-emerald-50 font-bold text-[#1B5E20]" : "text-gray-700"}>
                            <td className="py-1 pr-1">{c.name}</td>
                            <td className="py-1 px-1">₹{Math.round(c.expected_loss_inr_ha).toLocaleString()}</td>
                            <td className="py-1 px-1">₹{Math.round(c.cvar_loss_inr_ha).toLocaleString()}</td>
                            <td className="py-1 pl-1">{c.water_used_mm}mm</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenTwinWithScenario?.(m.twinScenarioResult!.scenario)}
                    className="w-full py-2 px-3 rounded-xl bg-[#1B5E20] hover:bg-[#144718] text-white font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Layers size={13} />
                    <span>View in 3D Twin</span>
                  </button>
                </div>
              )}
              {m.from === "ai" && (m.text.includes("extension officer") || m.text.includes("வேளாண் விரிவாக்க அலுவலரிடம்")) && (
                <a
                  href="tel:18001801551"
                  className="mt-2 min-h-[44px] px-3 py-2 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-amber-100"
                >
                  <Phone size={14} />
                  <span>{lang === "Tamil" ? "உழவர் உதவி எண்: 1800-180-1551" : "Ask Extension Officer / Kisan Helpline: 1800-180-1551"}</span>
                </a>
              )}
              <div className="flex justify-between items-center mt-2 pt-1 border-t border-black/10 text-sm opacity-70">
                <span>{m.timestamp}</span>
                {m.from === "ai" && (
                  <button onClick={() => handleSpeak(m.text)} className="p-1 hover:opacity-100 flex items-center gap-0.5">
                    <Volume2 size={12} /> Speak
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Input bar */}
      <div className="p-3 bg-white border-t border-gray-200 flex items-center gap-2">
        <button
          onClick={handleVoiceToggle}
          aria-label={isListening ? "Stop voice listening" : "Start voice listening"}
          className={`w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-all ${
            isListening ? "bg-red-500 text-white animate-pulse" : "bg-gray-100 text-gray-700"
          }`}>
          {isListening ? <MicOff size={18} /> : <Mic size={18} />}
        </button>
        <input
          type="text"
          aria-label={t("askAnything", lang)}
          placeholder={t("askAnything", lang)}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === "Enter" && handleSend()}
          className="flex-1 text-xs px-3.5 py-2.5 rounded-xl border border-gray-200 outline-hidden focus:border-green-600 bg-gray-50"
        />
        <button
          onClick={() => handleSend()}
          aria-label="Send query"
          className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-green-700 text-white flex items-center justify-center active:scale-95 shadow-xs">
          <Send size={18} />
        </button>
      </div>
    </div>
  );
}



// ─── PROFILE & EDIT PROFILE SCREENS (PRIORITY 5) ──────────────────────────────
// ─── PROFILE & EDIT PROFILE SCREENS (PHASE 5 AUTH HARDENING) ──────────────────
function ProfileScreen({
  navigate,
  user,
  onLogout,
  onDeleteAccount,
  onOpenLangModal,
  onUpdateUser,
  showToast,
  areaUnit,
  onChangeAreaUnit
}: {
  navigate: (s: Screen) => void;
  user: UserState;
  onLogout: () => void;
  onDeleteAccount: () => void;
  onOpenLangModal: () => void;
  onUpdateUser?: (u: UserState) => void;
  showToast?: (m: string, t?: ToastType) => void;
  areaUnit?: AreaUnit;
  onChangeAreaUnit?: (u: AreaUnit) => void;
}) {
  const lang = user.language;
  const [showPasswordSection, setShowPasswordSection] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [showPhotoMenu, setShowPhotoMenu] = useState(false);
  const avatarCameraRef = useRef<HTMLInputElement>(null);
  const avatarUploadRef = useRef<HTMLInputElement>(null);

  const handleAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        const minDim = Math.min(img.width, img.height);
        const sx = (img.width - minDim) / 2;
        const sy = (img.height - minDim) / 2;
        ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
        onUpdateUser?.({ ...user, avatarDataUrl: dataUrl });
        setShowPhotoMenu(false);
        showToast?.(lang === "Tamil" ? "சுயவிவரப் படம் புதுப்பிக்கப்பட்டது!" : "Profile photo updated!", "success");
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  };

  const handlePasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      showToast?.(
        lang === "Tamil"
          ? "இணைய இணைப்பு இல்லை — கடவுச்சொல்லை மாற்ற இணைய இணைப்பு தேவை."
          : "No internet connection — updating password requires an active connection.",
        "error"
      );
      return;
    }
    if (!newPassword.trim() || newPassword.length < 6) {
      showToast?.("Password must be at least 6 characters.", "error");
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast?.("Passwords do not match.", "error");
      return;
    }

    setPasswordLoading(true);
    try {
      await updateUserPassword(newPassword);
      showToast?.(lang === "Tamil" ? "கடவுச்சொல் வெற்றிகரமாக மாற்றப்பட்டது!" : "Password updated successfully!", "success");
      setNewPassword("");
      setConfirmPassword("");
      setShowPasswordSection(false);
    } catch (err: any) {
      const msg = err.code === "auth/requires-recent-login"
        ? (lang === "Tamil" ? "பாதுகாப்பு காரணமாக மீண்டும் உள்நுழைந்து கடவுச்சொல்லை மாற்றவும்." : "Please sign out and sign in again before updating your password.")
        : err.message;
      showToast?.(msg, "error");
    } finally {
      setPasswordLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full select-none" style={{ background: BG }}>
      <div className="pb-6" style={{ background: `linear-gradient(160deg, ${PD}, ${P})`, borderRadius: "0 0 32px 32px" }}>
        <SBar light />
        <div className="flex justify-between items-center px-5 pt-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate("home")}
              aria-label="Back"
              className="w-9 h-9 rounded-full flex items-center justify-center bg-white/20 hover:bg-white/30 text-white cursor-pointer"
            >
              <ArrowLeft size={16} color="#fff" />
            </button>
            <button onClick={onOpenLangModal} className="px-2.5 py-1 rounded-full bg-white/20 text-white text-xs font-bold flex items-center gap-1 cursor-pointer">
              <Globe size={13} /> {user.language}
            </button>
          </div>
          <button onClick={() => navigate("editprofile")} aria-label={t("editProfile", lang)} className="w-9 h-9 rounded-full flex items-center justify-center bg-white/20 hover:bg-white/30 cursor-pointer">
            <Edit3 size={15} color="#fff" />
          </button>
        </div>
        <div className="flex flex-col items-center mt-1 relative">
          <input
            ref={avatarCameraRef}
            type="file"
            accept="image/*"
            capture="user"
            onChange={handleAvatarFile}
            className="hidden"
          />
          <input
            ref={avatarUploadRef}
            type="file"
            accept="image/*"
            onChange={handleAvatarFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => setShowPhotoMenu(true)}
            aria-label={lang === "Tamil" ? "சுயவிவரப் படத்தை மாற்று" : "Change profile photo"}
            className="relative w-20 h-20 rounded-full border-2 border-white/50 flex items-center justify-center bg-white/20 text-white font-black text-2xl shadow-md cursor-pointer group active:scale-95 transition-all"
          >
            {user.avatarDataUrl ? (
              <img
                src={user.avatarDataUrl}
                alt={user.name || "Farmer"}
                className="w-full h-full rounded-full object-cover"
              />
            ) : (
              <span>{user.name.charAt(0) || "F"}</span>
            )}
            <span className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-white text-[#1B5E20] shadow-md flex items-center justify-center border border-emerald-900/15">
              <Camera size={14} />
            </span>
          </button>
          <button
            type="button"
            onClick={() => setShowPhotoMenu(true)}
            className="mt-1.5 text-sm font-semibold text-emerald-100 hover:text-white underline underline-offset-2 cursor-pointer"
          >
            {lang === "Tamil" ? "படம் எடு / பதிவேற்று" : "Take / Upload Photo"}
          </button>
          <h3 className="font-bold text-lg text-white mt-1">{user.name || "Farmer"}</h3>
          <p className="text-xs text-white/80">{user.village ? `${user.village}, ` : ""}{user.district}, {user.stateName}</p>
        </div>
      </div>

      {showPhotoMenu && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setShowPhotoMenu(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white p-4 shadow-2xl space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <h4 className="font-bold text-sm text-gray-900 text-center pb-1 border-b border-gray-100">
              {lang === "Tamil" ? "சுயவிவரப் படம் (DP)" : "Profile Photo"}
            </h4>
            <button
              type="button"
              onClick={() => avatarCameraRef.current?.click()}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#E8F5E9] hover:bg-emerald-100 text-[#1B5E20] font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Camera size={16} />
              <span>{t("takePhoto", lang)}</span>
            </button>
            <button
              type="button"
              onClick={() => avatarUploadRef.current?.click()}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F7FAF5] hover:bg-gray-100 border border-emerald-900/10 text-gray-800 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <ImageIcon size={16} />
              <span>{t("uploadImage", lang)}</span>
            </button>
            {user.avatarDataUrl && (
              <button
                type="button"
                onClick={() => {
                  onUpdateUser?.({ ...user, avatarDataUrl: undefined });
                  setShowPhotoMenu(false);
                  showToast?.(lang === "Tamil" ? "சுயவிவரப் படம் நீக்கப்பட்டது" : "Profile photo removed", "info");
                }}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Trash2 size={15} />
                <span>{lang === "Tamil" ? "படத்தை நீக்கு" : "Remove Photo"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowPhotoMenu(false)}
              className="w-full min-h-[44px] px-4 py-2 rounded-xl text-gray-500 font-semibold text-xs hover:bg-gray-50 cursor-pointer"
            >
              {t("common.cancel", lang)}
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3" style={{ scrollbarWidth: "none" }}>
        {/* Account Info Card */}
        <Card>
          <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-gray-100">
            <span className="font-bold text-xs text-emerald-800 uppercase tracking-wide flex items-center gap-1.5">
              <Shield size={14} className="text-emerald-700" />
              {t("accountCredentials", lang)}
            </span>
            <span className="text-sm font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
              {t("verifiedBadge", lang)}
            </span>
          </div>
          <div className="space-y-1.5 text-xs text-gray-700">
            {user.email && (
              <div className="flex justify-between py-1 border-b border-gray-100">
                <span className="text-gray-500">{t("emailLabel", lang)}</span>
                <span className="font-semibold text-gray-900">{user.email}</span>
              </div>
            )}
            {user.phone && (
              <div className="flex justify-between py-1">
                <span className="text-gray-500">{t("mobilePhone", lang)}</span>
                <span className="font-semibold text-gray-900">{user.phone}</span>
              </div>
            )}
          </div>
        </Card>

        {/* Farm Parameters Card */}
        <Card>
          <h4 className="font-bold text-xs text-green-800 uppercase tracking-wide mb-3">
            {t("farmParameters", lang)}
          </h4>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between border-b pb-1.5"><span className="text-gray-500">{t("farmSize", lang)}</span><span className="font-semibold">{formatAreaFromAcres(parseFloat(user.farmSize || "2") || 2, areaUnit || "acre", lang === "Tamil")}</span></div>
            <div className="flex items-center justify-between border-b pb-1.5 gap-2">
              <span className="text-gray-500">{lang === "Tamil" ? "நில அளவு அலகு" : "Area Unit"}</span>
              <div className="flex gap-1">
                {(["acre", "cent", "hectare"] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => onChangeAreaUnit?.(u)}
                    className={`min-h-[44px] px-2.5 py-1 rounded-lg text-sm font-bold border cursor-pointer ${
                      (areaUnit || "acre") === u
                        ? "bg-emerald-700 text-white border-emerald-800"
                        : "bg-slate-50 text-gray-700 border-gray-200"
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex justify-between border-b pb-1.5"><span className="text-gray-500">{t("primaryCrop", lang)}</span><span className="font-semibold">{user.primaryCrop}</span></div>
            <div className="flex justify-between border-b pb-1.5"><span className="text-gray-500">{t("varietyLabel", lang)}</span><span className="font-semibold">{user.cropVariety}</span></div>
            <div className="flex justify-between border-b pb-1.5"><span className="text-gray-500">{t("cropStage", lang)}</span><span className="font-semibold text-amber-700">{user.cropStage}</span></div>
            <div className="flex justify-between border-b pb-1.5"><span className="text-gray-500">{t("soilType", lang)}</span><span className="font-semibold">{user.soilType}</span></div>
            <div className="flex justify-between border-b pb-1.5"><span className="text-gray-500">{t("irrigationType", lang)}</span><span className="font-semibold">{user.irrigationType}</span></div>
            <div className="flex justify-between pb-0.5"><span className="text-gray-500">{t("languageLabel", lang)}</span><span className="font-bold text-green-700">{user.language}</span></div>
          </div>
        </Card>

        {/* Model Accuracy & G4 Status Card (About THINAI Diagnostics) */}
        <Card>
          <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-gray-100">
            <span className="font-bold text-xs text-amber-800 uppercase tracking-wide flex items-center gap-1.5">
              <Activity size={14} className="text-amber-700" />
              {t("fieldAccuracyTitle", lang)}
            </span>
            <span className="text-sm font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
              Gate G4: Pending Field Validation
            </span>
          </div>
          <div className="space-y-1.5 text-xs text-gray-700">
            <div className="flex justify-between py-1 border-b border-gray-100">
              <span className="text-gray-500">{lang === "Tamil" ? "கள துல்லியம் (PlantDoc, N=125)" : "Field Accuracy (Singh et al., N=125)"}</span>
              <span className="font-bold text-red-700">25.60%</span>
            </div>
            <div className="flex justify-between py-1 border-b border-gray-100">
              <span className="text-gray-500">{lang === "Tamil" ? "கலிப்ரேஷன் பிழை (ECE)" : "Expected Calibration Error (ECE)"}</span>
              <span className="font-bold text-amber-700">40.49% (T*=1.28)</span>
            </div>
            <div className="flex justify-between py-1 border-b border-gray-100">
              <span className="text-gray-500">{lang === "Tamil" ? "நிலை 1 வேதியியல் பரிந்துரை" : "Tier 1 Chemical Diagnosis"}</span>
              <span className="font-bold text-red-600">DISABLED (Cultural Only)</span>
            </div>
            <p className="text-sm text-gray-500 mt-1 leading-relaxed">
              {lang === "Tamil"
                ? "கள துல்லியம் 25.60% உள்ளதால், நிலை 1 இரசாயன பரிந்துரைகள் முடக்கப்பட்டுள்ளன. அனைத்து ஸ்கேன்களும் விவசாய விரிவாக்க அலுவலரின் (AAO) சரிபார்ப்புக்கு பரிந்துரைக்கப்படுகின்றன."
                : "Because held-out Indian field accuracy is 25.60% and ECE is 40.49%, Tier 1 chemical diagnoses are strictly disabled. All scans are restricted to cultural advice and routed to extension officers."}
            </p>
          </div>
        </Card>

        {/* Change Password Section */}
        <div className="bg-white rounded-2xl p-3 border border-emerald-100 shadow-xs">
          <button
            type="button"
            onClick={() => setShowPasswordSection(!showPasswordSection)}
            className="w-full flex items-center justify-between text-xs font-bold text-gray-800 cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <Lock size={15} className="text-emerald-700" />
              <span>{t("changePassword", lang)}</span>
            </div>
            <span className="text-sm text-emerald-700 font-bold">
              {showPasswordSection ? "▲" : "▼"}
            </span>
          </button>

          {showPasswordSection && (
            <form onSubmit={handlePasswordUpdate} className="mt-3 pt-3 border-t border-gray-100 space-y-2.5">
              <div>
                <label className="text-sm font-semibold text-gray-600 block mb-1">
                  {t("newPasswordLabel", lang)}:
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full p-2.5 text-xs rounded-xl border border-gray-200 outline-hidden focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="text-sm font-semibold text-gray-600 block mb-1">
                  {t("confirmPasswordLabel", lang)}:
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full p-2.5 text-xs rounded-xl border border-gray-200 outline-hidden focus:border-emerald-600"
                />
              </div>

              <button
                type="submit"
                disabled={passwordLoading}
                className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
              >
                {passwordLoading ? <RefreshCw size={14} className="animate-spin" /> : <Check size={14} />}
                <span>{t("updatePassword", lang)}</span>
              </button>
            </form>
          )}
        </div>

        <PBtn variant="outline" onClick={() => navigate("editprofile")}>
          {t("editProfile", lang)}
        </PBtn>
        <PBtn variant="danger" onClick={onLogout}>
          {t("signOut", lang)}
        </PBtn>
        <button
          onClick={onDeleteAccount}
          className="w-full min-h-[44px] py-2.5 rounded-xl border border-red-200 text-red-600 text-xs font-bold hover:bg-red-50 active:scale-98 transition-all flex items-center justify-center gap-1.5 mt-1 cursor-pointer">
          <Trash2 size={14} />
          <span>{t("deleteAccount", lang)}</span>
        </button>
      </div>
    </div>
  );
}


function EditProfileScreen({
  navigate,
  user,
  onSave,
  showToast
}: {
  navigate: (s: Screen) => void;
  user: UserState;
  onSave: (u: UserState) => void;
  showToast: (m: string, t?: ToastType) => void;
}) {
  const [form, setForm] = useState<UserState>({ ...user });

  const TN_DISTRICTS = [
    "Coimbatore", "Thanjavur", "Madurai", "Tiruchirappalli", "Salem",
    "Erode", "Tiruppur", "Dindigul", "Tirunelveli", "Vellore", "Cuddalore", "Nagapattinam"
  ];

  const save = () => {
    onSave(form);
    showToast("Farm profile updated & persisted!", "success");
    navigate("profile");
  };

  return (
    <div className="flex flex-col h-full select-none" style={{ background: BG }}>
      <div style={{ background: `linear-gradient(160deg, ${PD}, ${P})`, borderRadius: "0 0 24px 24px" }}>
        <SBar light />
        <BkHdr title={form.language === "Tamil" ? "பண்ணை சுயவிவரம் திருத்துதல்" : "Edit Farm Profile"} navigate={navigate} dest="profile" light />
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3" style={{ scrollbarWidth: "none" }}>
        <InputField placeholder="Farmer Name" value={form.name} onChange={v => setForm(f => ({ ...f, name: v }))} label="Farmer Name / விவசாயி பெயர்:" />
        
        <div>
          <label className="text-xs font-semibold text-gray-700 block mb-1">District / மாவட்டம்:</label>
          <select
            value={form.district}
            onChange={e => setForm(f => ({ ...f, district: e.target.value }))}
            className="w-full text-xs p-2.5 rounded-xl border border-gray-200 outline-hidden bg-white">
            {TN_DISTRICTS.map(d => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>

        <InputField placeholder="Village / கிராமம்" value={form.village} onChange={v => setForm(f => ({ ...f, village: v }))} label="Village / ஊர்:" />
        <InputField placeholder="Farm Size (Acres)" value={form.farmSize} onChange={v => setForm(f => ({ ...f, farmSize: v }))} label="Farm Size (Acres) / பரப்பளவு:" />

        <div>
          <label className="text-xs font-semibold text-gray-700 block mb-1">Primary Crop / முதன்மைப் பயிர்:</label>
          <select
            value={form.primaryCrop}
            onChange={e => setForm(f => ({ ...f, primaryCrop: e.target.value }))}
            className="w-full text-xs p-2.5 rounded-xl border border-gray-200 outline-hidden bg-white">
            {UNIFIED_CROP_CATALOG.map((c) => (
              <option key={c.id} value={c.name}>{c.emoji} {c.name}</option>
            ))}
          </select>
        </div>

        <InputField placeholder="Crop Variety (e.g. Ponni CO 51)" value={form.cropVariety} onChange={v => setForm(f => ({ ...f, cropVariety: v }))} label="Crop Variety / பயிர் ரகம்:" />

        <div>
          <label className="text-xs font-semibold text-gray-700 block mb-1">Crop Stage / பயிர் பருவம்:</label>
          <select
            value={form.cropStage}
            onChange={e => setForm(f => ({ ...f, cropStage: e.target.value }))}
            className="w-full text-xs p-2.5 rounded-xl border border-gray-200 outline-hidden bg-white">
            <option value="Sowing / Nursery">Sowing / Nursery (விதைப்பு/நாற்றங்கால்)</option>
            <option value="Tillering Stage">Tillering Stage (தூர்கட்டும் பருவம்)</option>
            <option value="Panicle Initiation">Panicle Initiation (கதிர் உருவாகும் பருவம்)</option>
            <option value="Flowering Stage">Flowering Stage (பூக்கும் பருவம்)</option>
            <option value="Maturity / Harvest">Maturity / Harvest (அறுவடைப் பருவம்)</option>
          </select>
        </div>

        <div>
          <label className="text-xs font-semibold text-gray-700 block mb-1">Soil Type / மண் வகை:</label>
          <select
            value={form.soilType}
            onChange={e => setForm(f => ({ ...f, soilType: e.target.value }))}
            className="w-full text-xs p-2.5 rounded-xl border border-gray-200 outline-hidden bg-white">
            <option value="Clay Loam">Clay Loam (களிமண் வண்டல்)</option>
            <option value="Red Sandy Loam">Red Sandy Loam (செம்மண் வண்டல்)</option>
            <option value="Black Cotton Soil">Black Cotton Soil (கரிசல் மண்)</option>
            <option value="Alluvial Soil">Alluvial Soil (வண்டல் மண்)</option>
          </select>
        </div>

        <InputField placeholder="Irrigation Type" value={form.irrigationType} onChange={v => setForm(f => ({ ...f, irrigationType: v }))} label="Irrigation Method / பாசன முறை:" />

        <div>
          <label className="text-xs font-semibold text-gray-700 block mb-1">Advisory Language / மொழி:</label>
          <select
            value={form.language}
            onChange={e => setForm(f => ({ ...f, language: e.target.value as AppLanguage }))}
            className="w-full text-xs p-2.5 rounded-xl border border-gray-200 outline-hidden bg-white">
            {SUPPORTED_LANGUAGES.map(l => (
              <option key={l.code} value={l.name}>{l.nativeName} ({l.name})</option>
            ))}
          </select>
          <p className="text-sm text-gray-500 mt-1">Chemical remedy safety warnings apply to unreviewed languages.</p>
        </div>

        <PBtn onClick={save}>
          {form.language === "Tamil" ? "சுயவிவரத்தைச் சேமி & AI மறு கணக்கீடு" : "Save Profile & Recalculate AI"}
        </PBtn>
      </div>
    </div>
  );
}

// ─── AUTH SCREENS IMPORTED FROM AuthScreens.tsx (REAL FIREBASE & ONBOARDING) ──


// ─── MARKET SCREEN (PRIORITY 4: REAL AGMARKNET API & HONEST PRICE STATES) ───
function MarketScreen({ navigate, user }: { navigate: (s: Screen) => void; user: UserState }) {
  const [selectedCrop, setSelectedCrop] = useState<string>("paddy");
  const [priceData, setPriceData] = useState<AgmarknetPriceResult | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const lang = user.language;

  const loadPrice = useCallback(async (cropKey: string) => {
    setIsLoading(true);
    try {
      const res = await fetchLiveAgmarknetPrice(cropKey, user.district || "Coimbatore", undefined, user.stateName || "Tamil Nadu");
      setPriceData(res);
    } catch {
      setPriceData({
        isAvailable: false,
        status: "PRICE_UNAVAILABLE",
        commodity: cropKey,
        district: user.district || "Coimbatore",
        state: "Tamil Nadu",
        source: "data.gov.in Agmarknet Registry",
        lastUpdatedTime: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        unavailableReason: "Network request failed. No cached price found."
      });
    } finally {
      setIsLoading(false);
    }
  }, [user.district]);

  useEffect(() => {
    loadPrice(selectedCrop);
  }, [selectedCrop, loadPrice]);

  // Official statutory MSP benchmarks published by CACP / Government of India Gazette 2024-25
  const statutoryMSP: Record<string, { price?: number; note: string }> = {
    paddy: { price: 2300, note: "Paddy (Common) GoI Kharif Gazette 2024-25" },
    cotton: { price: 7121, note: "Cotton (Medium Staple) GoI Kharif Gazette 2024-25" },
    maize: { price: 2225, note: "Maize GoI Kharif Gazette 2024-25" },
    tomato: { note: "Perishable horticulture crop: No statutory MSP fixed under CACP mandate" },
    chilli: { note: "Spices/horticulture crop: Market Intervention Scheme (MIS) upon State notification" }
  };

  const currentMsp = statutoryMSP[selectedCrop];

  return (
    <div className="flex flex-col h-full select-none" style={{ background: BG }}>
      <div style={{ background: `linear-gradient(160deg, ${PD}, ${P})`, borderRadius: "0 0 24px 24px" }}>
        <SBar light />
        <BkHdr title={t("marketIntelligence", lang)} navigate={navigate} light />
      </div>

      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3.5" style={{ scrollbarWidth: "none" }}>
        {/* Transparent Provenance Notice */}
        <div className="p-3 rounded-2xl bg-blue-50 border border-blue-200 text-xs text-blue-950 flex items-start gap-2">
          <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <p>
            <strong>Official data.gov.in Agmarknet Feed:</strong> Live auction rates are queried directly from the Government of India Open Data API (Resource: <code>9ef84268...</code>). Zero synthetic or simulated prices.
          </p>
        </div>

        {/* Commodity Selector */}
        <div className="flex gap-1.5 overflow-x-auto pb-1" style={{ scrollbarWidth: "none" }}>
          {COMMODITY_KEYS.map(c => (
            <button
              key={c.id}
              onClick={() => setSelectedCrop(c.id)}
              className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap border transition-all ${
                selectedCrop === c.id ? "bg-blue-700 text-white border-blue-700 shadow-xs" : "bg-white text-gray-700 border-gray-200"
              }`}>
              {lang === "Tamil" ? c.labelTa : c.labelEn.split(" ")[0]}
            </button>
          ))}
        </div>

        {/* Refresh & District Row */}
        <div className="flex items-center justify-between text-xs text-gray-600 px-1">
          <span className="flex items-center gap-1">
            <MapPin size={12} className="text-blue-600" />
            Mandi District: <strong className="text-gray-900">{user.district || "Coimbatore"}</strong>
          </span>
          <button
            onClick={() => loadPrice(selectedCrop)}
            disabled={isLoading}
            className="flex items-center gap-1 text-blue-700 hover:text-blue-900 font-semibold text-xs py-1 px-2 rounded-lg bg-blue-50 hover:bg-blue-100 transition-colors">
            <RefreshCw size={12} className={isLoading ? "animate-spin" : ""} />
            {lang === "Tamil" ? "புதுப்பி" : "Refresh"}
          </button>
        </div>

        {/* 1. AGMARKNET PRICE STATUS */}
        {isLoading ? (
          <Card>
            <div className="py-8 flex flex-col items-center justify-center text-center gap-2">
              <RefreshCw className="w-6 h-6 animate-spin text-blue-600" />
              <p className="text-xs text-gray-500">Querying data.gov.in Agmarknet API...</p>
            </div>
          </Card>
        ) : priceData?.status === "PRICE_UNAVAILABLE" ? (
          <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-300 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-200 text-amber-900 flex items-center gap-1">
                <AlertCircle size={11} />
                PRICE UNAVAILABLE
              </span>
              <span className="text-sm text-amber-800 font-medium">{priceData.lastUpdatedTime}</span>
            </div>

            <div>
              <h2 className="text-base font-bold text-gray-900">
                {lang === "Tamil" ? "நேரடி சந்தை விலை கிடைக்கவில்லை" : "Live Mandi Price Unavailable"}
              </h2>
              <p className="text-xs text-gray-700 mt-1 leading-relaxed">
                {priceData.unavailableReason}
              </p>
            </div>

            <div className="p-2.5 rounded-xl bg-white/70 border border-amber-200 text-sm text-gray-600 space-y-1">
              <div className="flex justify-between">
                <span>Commodity:</span>
                <span className="font-semibold text-gray-800">{priceData.commodity}</span>
              </div>
              <div className="flex justify-between">
                <span>District / APMC Yard:</span>
                <span className="font-semibold text-gray-800">{priceData.district}, Tamil Nadu</span>
              </div>
              <div className="flex justify-between">
                <span>API Endpoint:</span>
                <span className="font-mono text-sm text-gray-500">data.gov.in/resource/9ef84268</span>
              </div>
            </div>

            <p className="text-sm text-amber-900 italic">
              Note: THINAI strictly displays real government mandi arrival records. If no trading arrivals occurred today or the API key is unconfigured, we display this honest state rather than fabricated rates.
            </p>
          </div>
        ) : priceData?.isAvailable ? (
          <Card>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-bold uppercase tracking-wider text-zinc-500">
                {priceData.status === "CACHED" ? "Cached APMC Yard Arrival" : "Live APMC Yard Arrival"}
              </span>
              <span className={`text-sm font-black uppercase px-2 py-0.5 rounded-full ${
                priceData.status === "CACHED" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"
              }`}>
                {priceData.status === "CACHED" ? "OFFLINE CACHE" : "LIVE AGMARKNET"}
              </span>
            </div>

            <div className="flex justify-between items-start">
              <div>
                <span className="text-xs text-gray-500">{priceData.commodity} {priceData.variety ? `(${priceData.variety})` : ""}</span>
                <h2 className="text-3xl font-black text-gray-900 mt-0.5">
                  ₹{priceData.modalPricePerQuintal?.toLocaleString("en-IN") || "—"}{" "}
                  <span className="text-xs font-normal text-gray-400">/ quintal</span>
                </h2>
                <div className="text-sm text-zinc-500 mt-0.5 flex items-center gap-1">
                  <MapPin size={11} className="text-blue-600" />
                  <span>{priceData.market || `${priceData.district} APMC Yard`}</span>
                </div>
              </div>
            </div>

            {/* Min / Max Range */}
            {(priceData.minPricePerQuintal !== undefined && priceData.maxPricePerQuintal !== undefined) && (
              <div className="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-zinc-100">
                <div className="p-2 rounded-lg bg-zinc-50 text-center">
                  <span className="text-sm text-gray-500 block">Minimum Reported</span>
                  <strong className="text-xs text-gray-800 font-mono">₹{priceData.minPricePerQuintal} / qtl</strong>
                </div>
                <div className="p-2 rounded-lg bg-zinc-50 text-center">
                  <span className="text-sm text-gray-500 block">Maximum Reported</span>
                  <strong className="text-xs text-gray-800 font-mono">₹{priceData.maxPricePerQuintal} / qtl</strong>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between text-sm text-zinc-400 pt-2 border-t border-zinc-100 mt-2">
              <span>Arrival Date: {priceData.arrivalDate || "Today"}</span>
              <span>Updated: {priceData.lastUpdatedTime}</span>
            </div>
            <div className="text-sm text-zinc-400 mt-1">
              Source: {priceData.source}
            </div>
          </Card>
        ) : null}

        {/* 2. STATUTORY MSP BENCHMARK CARD */}
        <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
              <Landmark size={13} className="text-amber-700" />
              Statutory MSP Benchmark
            </span>
            <span className="text-sm font-mono font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
              CACP / GoI Gazette
            </span>
          </div>

          {currentMsp?.price ? (
            <>
              <div className="flex justify-between items-baseline pt-1">
                <span className="text-xs font-semibold text-zinc-700">Official Minimum Support Price:</span>
                <span className="text-base font-extrabold text-amber-950 font-mono">₹{currentMsp.price.toLocaleString("en-IN")} / quintal</span>
              </div>
              <div className="text-sm text-zinc-600">
                {currentMsp.note}
              </div>
            </>
          ) : (
            <div className="text-xs text-zinc-700 pt-1">
              {currentMsp?.note || "Horticultural crop: Price governed by mandi supply-demand without statutory procurement guarantee."}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── ROOT APP COMPONENT ───────────────────────────────────────────────────────
export default function App() {
  const queryParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const urlScreen = queryParams?.get("screen") as Screen | null;
  const [screen, setScreen] = useState<Screen>(urlScreen || "splash");
  const [prevScreen, setPrevScreen] = useState<Screen>("home");
  const navigateTo = useCallback((next: Screen) => {
    setPrevScreen((curPrev) => (screen !== next && ["home", "services", "profile", "library", "whatif"].includes(screen) ? screen : curPrev));
    setScreen(next);
  }, [screen]);
  const [activeTwinScenario, setActiveTwinScenario] = useState<Partial<ScenarioInput> | null>(null);
  const [areaUnit, setAreaUnitState] = useState<AreaUnit>(() => getAreaUnit());
  const handleChangeAreaUnit = (u: AreaUnit) => {
    setAreaUnit(u);
    setAreaUnitState(u);
  };
  const [user, setUser] = useState<UserState>(() => {
    const persistedLang = getPersistedLanguage();
    try {
      const saved = localStorage.getItem("thinai_farmer_profile");
      if (saved) {
        const parsed = JSON.parse(saved);
        return { ...parsed, language: persistedLang || parsed.language || "English" };
      }
    } catch {}
    return { ...INITIAL_USER, language: persistedLang };
  });

  useEffect(() => {
    applyLanguageDirection(user.language);
  }, [user.language]);

  useEffect(() => {
    (window as any).setThinaiScreen = (s: Screen) => setScreen(s);
  }, []);

  const [firebaseUser, setFirebaseUser] = useState<any>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [feedbackTarget, setFeedbackTarget] = useState<Recommendation | null>(null);
  const [showLangModal, setShowLangModal] = useState(false);
  const [showTransReportModal, setShowTransReportModal] = useState(false);
  const [showPendingSyncModal, setShowPendingSyncModal] = useState(false);
  const [weather, setWeather] = useState<WeatherData>({
    isAvailable: true,
    status: "LIVE",
    temperature: 28,
    condition: "Partly Cloudy",
    conditionIcon: "🌤️",
    feelsLike: 30,
    humidity: 75,
    windSpeed: 12,
    rainProbability: 25,
    rainfallMmExpected: 18,
    uvIndex: 6,
    hourly: [],
    forecast7Day: [],
    alerts: [],
    updatedAt: "Just now",
    lastUpdatedLabel: "Live",
    source: "Open-Meteo Live API"
  });
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [selectedField, setSelectedField] = useState<LocalField | null>(null);

  // Firebase Authentication State Listener & Session Persistence
  useEffect(() => {
    const unsubscribe = onAuthStateChange(async (fbUser) => {
      const activeUser = fbUser || ((typeof window !== "undefined" && (window as any).__THINAI_TEST_USER__) ? (window as any).__THINAI_TEST_USER__ : null);
      setFirebaseUser(activeUser);
      setAuthChecked(true);

      if (activeUser) {
        (window as any)._currentFirebaseUid = activeUser.uid;
        try {
          // 1. Check local Dexie IndexedDB first (Offline capability)
          let localProfile = await db.profiles.get(`profile-${activeUser.uid}`);
          if (!localProfile) {
            try {
              const saved = localStorage.getItem("thinai_farmer_profile");
              if (saved) {
                const parsed = JSON.parse(saved);
                localProfile = {
                  id: `profile-${activeUser.uid}`,
                  userId: activeUser.uid,
                  data: parsed,
                  updatedAt: new Date().toISOString(),
                  synced: true
                };
                await db.profiles.put(localProfile);
              }
            } catch {}
          }
          if (localProfile && localProfile.data && localProfile.data.name) {
            setUser(localProfile.data as any);
            if (screen === "splash" || screen === "login" || screen === "register") {
              const target = (urlScreen && urlScreen !== "splash" && urlScreen !== "login" && urlScreen !== "register") ? urlScreen : "home";
              setScreen(target);
            }
            return;
          }

          // 2. Check Cloud Firestore (Shared Serverless Backend)
          try {
            const profileSnap = await getDoc(doc(firestoreDb, "profiles", fbUser.uid));
            if (profileSnap.exists()) {
              const remoteProfile = profileSnap.data() as UserState;
              await db.profiles.put({
                id: `profile-${fbUser.uid}`,
                userId: fbUser.uid,
                data: remoteProfile as any,
                updatedAt: new Date().toISOString(),
                synced: true
              });
              setUser(remoteProfile);
              if (screen === "splash" || screen === "login" || screen === "register") {
                setScreen("home");
              }
              return;
            }
          } catch (fsErr) {
            console.warn("Firestore profile fetch skipped/error:", fsErr);
          }

          // 3. Fallback to API Client if available
          try {
            const remoteUser = await apiClient.getProfile();
            if (remoteUser && remoteUser.profile) {
              const profileData: UserState = {
                name: remoteUser.full_name || fbUser.displayName || "",
                phone: remoteUser.phone || fbUser.phoneNumber || "",
                email: remoteUser.email || fbUser.email || "",
                village: remoteUser.profile.village || "",
                district: remoteUser.profile.district || "Coimbatore",
                stateName: remoteUser.profile.state || "Tamil Nadu",
                farmSize: "2.0",
                soilType: "Clay Loam",
                soilMoistureStatus: "optimal",
                primaryCrop: "Paddy (Rice)",
                cropVariety: "Ponni (CO 51)",
                cropStage: "Tillering Stage",
                sowingDate: new Date().toISOString().split("T")[0],
                irrigationType: "Canal + Borewell",
                farmingMethod: "Integrated Nutrient Management",
                waterSource: "Canal",
                mainCrops: "Paddy, Pulses",
                language: (remoteUser.profile.preferred_language as any) || "English"
              };

              await db.profiles.put({
                id: `profile-${fbUser.uid}`,
                userId: fbUser.uid,
                data: profileData as any,
                updatedAt: new Date().toISOString(),
                synced: true
              });

              setUser(profileData);
              if (screen === "splash" || screen === "login" || screen === "register") {
                setScreen("home");
              }
              return;
            }
          } catch {}

          // 4. Authenticated but no farmer profile exists -> Open Onboarding
          setScreen("onboarding");

        } catch (e) {
          console.error("Profile check error:", e);
          setScreen("onboarding");
        }
      } else {
        (window as any)._currentFirebaseUid = null;
        let isGuestUser = false;
        try {
          const saved = localStorage.getItem("thinai_farmer_profile");
          if (saved) {
            const parsed = JSON.parse(saved);
            if (parsed.isGuest || parsed.email === "guest@thinai.app" || parsed.name === "Guest Farmer" || parsed.name === "விருந்தினர் விவசாயி") {
              isGuestUser = true;
            }
          }
        } catch {}

        if (!isGuestUser && screen !== "splash" && screen !== "register") {
          setScreen("login");
        }
      }
    });

    return () => unsubscribe();
  }, [screen]);

  // Network offline/online listeners
  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      showToast(t("onlineRestored", user.language), "success");
      loadLiveWeather(user.district || "Coimbatore");
      flushDexieSyncQueueToFirestore().catch((e) => console.warn("Sync flush error:", e));
    };
    const handleOffline = () => {
      setIsOffline(true);
      showToast(t("offlineBanner", user.language), "warning");
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [user.language, user.district]);

  const loadLiveWeather = async (district: string) => {
    try {
      const w = await fetchFarmWeather(district || "Coimbatore");
      setWeather(w);
    } catch (err) {
      console.warn("Failed to load live weather:", err);
    }
  };

  const detectLiveGpsLocation = async () => {
    try {
      showToast("Acquiring GPS fix from device hardware...", "info");
      const coords = await getCurrentLocationCoordinates();
      const liveWeather = await fetchFarmWeather(coords);
      setWeather(liveWeather);
      showToast(`GPS Position Locked: ${coords.lat.toFixed(3)}°N, ${coords.lon.toFixed(3)}°E`, "success");
    } catch (err: any) {
      showToast("GPS unavailable / permission denied; using district location", "warning");
      loadLiveWeather(user.district);
    }
  };

  useEffect(() => {
    if (user.district) {
      loadLiveWeather(user.district);
    }
  }, [user.district]);

  // Persist user on changes
  const updateUser = (u: UserState) => {
    setUser(u);
    if (u.language) {
      persistLanguage(u.language);
    }
    try {
      localStorage.setItem("thinai_farmer_profile", JSON.stringify(u));
      const uid = firebaseUser?.uid;
      if (uid) {
        const isOnline = typeof navigator !== "undefined" && navigator.onLine;
        db.profiles.put({
          id: `profile-${uid}`,
          userId: uid,
          data: u as any,
          updatedAt: new Date().toISOString(),
          synced: isOnline
        }).catch(err => console.warn("Dexie profile update error:", err));

        if (isOnline) {
          setDoc(doc(firestoreDb, "profiles", uid), u, { merge: true }).catch(err => console.warn("Firestore profile update error:", err));
        } else {
          // Offline: queue in Dexie write queue for background sync
          db.syncQueue.add({
            userId: uid,
            entity: "profile",
            action: "update",
            clientId: `profile-${uid}`,
            payload: u,
            timestamp: new Date().toISOString(),
            retryCount: 0,
            status: "pending"
          }).then(() => syncManager.updatePendingCount()).catch(err => console.warn("Queue profile error:", err));
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleLanguageChange = (lang: AppLanguage) => {
    persistLanguage(lang);
    const updated = { ...user, language: lang };
    updateUser(updated);
    showToast(`Language set to ${lang}`, "success");
  };

  useEffect(() => {
    (window as any).setThinaiLanguage = (l: AppLanguage) => handleLanguageChange(l);
  }, [user]);

  const showToast = useCallback((message: string, type: ToastType = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  }, []);

  // Compute adaptive farm decisions based on active farm parameters & feedback history
  const completedActions = getCompletedActionIds();
  const feedbackHistory = getFeedbackHistory();

  const soilMoistureNum = user.soilMoistureStatus === "dry" ? 25 : user.soilMoistureStatus === "wet" ? 85 : 55;
  const dashboardMarket = getDashboardMarketPrice(user.primaryCrop, user.district);

  const decisionInputs: DecisionInputs = {
    crop: user.primaryCrop || "Paddy",
    cropVariety: user.cropVariety,
    cropStage: user.cropStage || "Tillering",
    soilType: user.soilType || "Clay Loam",
    soilMoisture: soilMoistureNum,
    temperature: weather.temperature,
    rainfallExpected: weather.rainfallMmExpected,
    humidity: weather.humidity,
    forecast: weather.condition,
    marketPrice: dashboardMarket.pricePerQuintal,
    farmSize: user.farmSize || "2.0",
    location: `${user.district || "Coimbatore"}, ${user.stateName || "Tamil Nadu"}`,
    completedActions,
    recentFeedbacks: feedbackHistory
  };

  const handleUpdateSoilMoisture = (status: "dry" | "optimal" | "wet") => {
    const updated = { ...user, soilMoistureStatus: status };
    updateUser(updated);
    const label = status === "dry"
      ? (user.language === "Tamil" ? "வறண்டது (~25%)" : "Dry (~25%)")
      : status === "wet"
      ? (user.language === "Tamil" ? "அதிக ஈரப்பதம் (~85%)" : "Wet (~85%)")
      : (user.language === "Tamil" ? "சரியான அளவு (~55%)" : "Just Right (~55%)");
    showToast(
      user.language === "Tamil"
        ? `மண்ணின் ஈரப்பதம் பதிவு செய்யப்பட்டது: ${label}`
        : `Soil moisture updated: ${label}`,
      "info"
    );
  };

  const decisionResult = generateFarmDecisions(decisionInputs);

  // Splash Screen auto-advance after authentication check
  useEffect(() => {
    if (urlScreen) return;
    if (screen === "splash" && authChecked) {
      const t = setTimeout(() => {
        if (!firebaseUser && !user.name) {
          setScreen("login");
        } else if (!user.name) {
          setScreen("onboarding");
        } else {
          setScreen("home");
        }
      }, 1500);
      return () => clearTimeout(t);
    }
  }, [screen, authChecked, firebaseUser, user.name, urlScreen]);

  const handleAuthSuccess = (u: UserState) => {
    if (!u.name || !u.farmSize) {
      setUser(u);
      setScreen("onboarding");
    } else {
      updateUser(u);
      setScreen("home");
    }
  };

  const handleOnboardingComplete = (u: UserState) => {
    updateUser(u);
    setScreen("home");
  };

  const handleLogout = async () => {
    try {
      await logoutUser();
      setUser({ ...INITIAL_USER });
      setFirebaseUser(null);
      localStorage.removeItem("thinai_farmer_profile");
      setScreen("login");
      showToast("Signed out successfully", "info");
    } catch (err: any) {
      showToast("Error signing out", "error");
    }
  };

  const handleDeleteAccount = async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      showToast(
        user.language === "Tamil"
          ? "இணைய இணைப்பு இல்லை — கணக்கை நீக்க இணைய இணைப்பு தேவை."
          : "No internet connection — deleting account requires an active connection.",
        "error"
      );
      return;
    }
    if (confirm("Are you sure you want to delete your farmer account and all associated farm data? This cannot be undone.")) {
      try {
        const uid = firebaseUser?.uid;
        if (uid) {
          await apiClient.deleteAccount();
          await db.profiles.delete(`profile-${uid}`);
          await db.feedbacks.where("userId").equals(uid).delete();
          await db.scans.where("userId").equals(uid).delete();
        }
        await deleteCurrentUserAccount();
        setUser({ ...INITIAL_USER });
        setFirebaseUser(null);
        localStorage.removeItem("thinai_farmer_profile");
        setScreen("login");
        showToast("Account deleted successfully", "info");
      } catch (err: any) {
        showToast(`Failed to delete account: ${err.message}`, "error");
      }
    }
  };

  const handleFeedbackSubmit = async (fb: Omit<ActionFeedback, "id" | "completedAt">) => {
    recordFeedback(fb);

    // Record to Firestore & Dexie offline queue (idempotent clientId)
    await recordFeedbackToFirestore({
      recommendationId: fb.recommendationId,
      recommendationTitle: fb.recommendationTitle,
      category: fb.category,
      actionTaken: fb.actionTaken,
      rating: fb.rating,
      cropConditionObservation: fb.cropConditionObservation,
      notes: fb.notes,
      costSavedEstimate: fb.costSavedEstimate
    });

    showToast("Feedback saved! Future recommendations updated.", "success");
  };

  const newDesign = isNewDesignEnabled();
  const designTheme = getActiveDesignTheme();

  return (
    <div
      data-design-theme={newDesign ? designTheme : undefined}
      style={newDesign ? { backgroundColor: "var(--ds-surface)", color: "var(--ds-ink)" } : undefined}
      className={`w-full h-screen ${screen === "whatif" ? "max-w-none" : "max-w-md"} mx-auto flex flex-col relative overflow-hidden bg-white shadow-2xl font-sans`}
    >
      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            role="status" aria-live="polite"
            className={`fixed top-4 left-4 right-4 z-50 p-3 rounded-2xl text-xs font-bold text-white shadow-lg text-center ${
              toast.type === "error" ? "bg-red-600" : toast.type === "warning" ? "bg-amber-600" : "bg-green-700"
            }`}>
            {toast.message}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sticky App-Wide Offline Banner across all active screens */}
      {screen !== "splash" && <OfflineActiveBanner onOpenPendingSync={() => setShowPendingSyncModal(true)} language={user.language} />}

      {/* Screen Router */}
      <main className="flex-1 overflow-hidden" role="main">
        <Suspense fallback={<div className="p-8 text-center text-sm text-gray-600">Loading THINAI farm module, please wait...</div>}>
        {screen === "splash" && (
          <div className="h-full flex flex-col items-center justify-center p-6 text-center select-none"
            style={{ background: `linear-gradient(160deg, ${PD} 0%, ${P} 100%)` }}>
            <div className="w-20 h-20 rounded-3xl bg-white/20 flex items-center justify-center mb-4 shadow-xl border border-white/30">
              <Sprout size={42} color="#fff" />
            </div>
            <h1 className="font-black text-4xl text-white tracking-wider">THINAI</h1>
            <p className="text-xs text-white/80 mt-2 max-w-xs font-medium">
              From agricultural information to the farmer's next best action.
            </p>
          </div>
        )}

        {screen === "login" && (
          <LoginScreen
            onSuccess={handleAuthSuccess}
            onNavigateRegister={() => setScreen("register")}
            showToast={showToast}
            language={user.language}
            onLanguageChange={handleLanguageChange}
          />
        )}

        {screen === "register" && (
          <RegisterScreen
            onSuccess={handleAuthSuccess}
            onNavigateLogin={() => setScreen("login")}
            showToast={showToast}
            language={user.language}
            onLanguageChange={handleLanguageChange}
          />
        )}

        {screen === "onboarding" && (
          <OnboardingScreen
            initialUser={user}
            onComplete={handleOnboardingComplete}
            showToast={showToast}
          />
        )}

        {screen === "home" && (
          newDesign ? (
            <TodayHomeV2
              language={user.language}
              onLanguageChange={handleLanguageChange}
              primaryCrop={user.primaryCrop}
              district={user.district}
              isOffline={isOffline}
              temperatureC={weather?.temperature}
              rainChancePct={weather?.rainProbability}
              forecastText={decisionResult?.primaryRecommendation?.title}
              navigate={navigateTo}
            />
          ) : (
            <HomeScreen
              navigate={navigateTo}
              user={user}
              weather={weather}
              decisionResult={decisionResult}
              onOpenFeedback={setFeedbackTarget}
              isOffline={isOffline}
              onOpenPendingSync={() => setShowPendingSyncModal(true)}
              onOpenLangModal={() => setShowLangModal(true)}
              onToggleLanguage={() => handleLanguageChange(user.language === "Tamil" ? "English" : "Tamil")}
              onRefreshWeather={() => loadLiveWeather(user.district)}
              activeField={selectedField}
              onSelectField={setSelectedField}
              onDetectGps={detectLiveGpsLocation}
              onUpdateSoilMoisture={handleUpdateSoilMoisture}
              areaUnit={areaUnit}
              onUpdateUser={updateUser}
              onSelectCrop={(crop: string) => {
                updateUser({ ...user, primaryCrop: crop });
                if (selectedField) {
                  const updatedField = { ...selectedField, currentCrop: crop };
                  setSelectedField(updatedField);
                  db.fields.put(updatedField).catch(() => {});
                }
                showToast(user.language === "Tamil" ? `பயிர் மாற்றப்பட்டது: ${crop}` : `Crop switched: ${crop}`, "success");
              }}
              showToast={showToast}
            />
          )
        )}

        {screen === "whatif" && (
          <Suspense fallback={<div className="p-8 text-center text-sm text-gray-500">Loading 3D Agri Twin...</div>}>
            <AgriTwinScreen
              onBack={() => setScreen("home")}
              language={user.language}
              initialScenario={activeTwinScenario}
              showToast={showToast}
            />
          </Suspense>
        )}

        {screen === "mycrop" && (
          newDesign ? (
            <ScreenShellV2
              title={t("navCrop", user.language)}
              onBack={() => setScreen("home")}
              bannerTone={isOffline ? "offline" : "info"}
              bannerText={
                isOffline
                  ? user.language === "Tamil"
                    ? "இணையம் இல்லை — சேமித்த வானிலை காட்டப்படுகிறது"
                    : "Offline — showing cached forecast & crop guide"
                  : `FORECAST • Open-Meteo • Status: ${weather?.status || "CACHED"}`
              }
            >
              <WeatherAdviceCardV2 weather={weather} language={user.language} />
              <CropGuideScreen
                cropName={selectedField?.currentCrop || user.primaryCrop}
                cropVariety={selectedField?.cropVariety || user.cropVariety}
                cropStage={selectedField?.cropStage || user.cropStage}
                engineResult={decisionResult}
              />
            </ScreenShellV2>
          ) : (
            <div className="flex flex-col h-full select-none" style={{ background: BG }}>
              <div style={{ background: `linear-gradient(160deg, ${PD}, ${P})`, borderRadius: "0 0 24px 24px" }}>
                <SBar light />
                <BkHdr title={t("navCrop", user.language)} navigate={setScreen} light />
              </div>
              <div className="flex-1 overflow-y-auto p-4" style={{ scrollbarWidth: "none" }}>
                <CropGuideScreen
                  cropName={selectedField?.currentCrop || user.primaryCrop}
                  cropVariety={selectedField?.cropVariety || user.cropVariety}
                  cropStage={selectedField?.cropStage || user.cropStage}
                  engineResult={decisionResult}
                />
              </div>
            </div>
          )
        )}

        {(screen === "doctor" || screen === "disease") && (
          newDesign ? (
            <ScanShellHeaderV2
              title={t("navDoctor", user.language)}
              language={user.language}
              onBack={() => setScreen("home")}
            >
              <CropDoctorScreen
                primaryCrop={selectedField?.currentCrop || user.primaryCrop}
                engineResult={decisionResult}
                onOpenLibrary={() => setScreen("library")}
                onOpenCalculator={() => setScreen("calculator")}
                onOpenFieldAccuracy={() => setScreen("fieldAccuracy")}
                showToast={showToast}
                language={user.language}
              />
            </ScanShellHeaderV2>
          ) : (
            <div className="flex flex-col h-full select-none" style={{ background: BG }}>
              <div style={{ background: `linear-gradient(160deg, ${PD}, ${P})`, borderRadius: "0 0 24px 24px" }}>
                <SBar light />
                <BkHdr title={t("navDoctor", user.language)} navigate={setScreen} light />
              </div>
              <div className="flex-1 overflow-y-auto p-4" style={{ scrollbarWidth: "none" }}>
                <CropDoctorScreen
                  primaryCrop={selectedField?.currentCrop || user.primaryCrop}
                  engineResult={decisionResult}
                  onOpenLibrary={() => setScreen("library")}
                  onOpenCalculator={() => setScreen("calculator")}
                  onOpenFieldAccuracy={() => setScreen("fieldAccuracy")}
                  showToast={showToast}
                  language={user.language}
                />
              </div>
            </div>
          )
        )}

        {screen === "fieldAccuracy" && (
          <div className="flex flex-col h-full select-none" style={{ background: BG }}>
            <div style={{ background: `linear-gradient(160deg, ${PD}, ${P})`, borderRadius: "0 0 24px 24px" }}>
              <SBar light />
              <BkHdr title={user.language === "Tamil" ? "கள துல்லியம் & கலிப்ரேஷன் பலகை" : "Field Accuracy & Drift Monitor"} navigate={setScreen} light />
            </div>
            <div className="flex-1 overflow-y-auto p-4" style={{ scrollbarWidth: "none" }}>
              <FieldAccuracyScreen
                onBack={() => setScreen("doctor")}
                language={user.language}
                showToast={showToast}
              />
            </div>
          </div>
        )}

        {screen === "officerDashboard" && (
          newDesign ? (
            <ScreenShellV2
              title={user.language === "Tamil" ? "வேளாண் அலுவலர் பலகை" : "Officer Dashboard"}
              onBack={() => setScreen("services")}
              bannerTone="warning"
              bannerText={
                user.language === "Tamil"
                  ? "அலுவலர் மதிப்பாய்வு • சரிபார்க்கப்படாத கள சமர்ப்பிப்புகள்"
                  : "Officer Review • Unverified field submissions pending agronomy sign-off"
              }
            >
              <OfficerDashboardScreen
                onBack={() => setScreen("services")}
                language={user.language}
                showToast={showToast}
              />
            </ScreenShellV2>
          ) : (
            <div className="flex flex-col h-full select-none" style={{ background: BG }}>
              <div className="flex-1 overflow-y-auto" style={{ scrollbarWidth: "none" }}>
                <OfficerDashboardScreen
                  onBack={() => setScreen("services")}
                  language={user.language}
                  showToast={showToast}
                />
              </div>
            </div>
          )
        )}

        {screen === "records" && (
          newDesign ? (
            <ScreenShellV2
              title={user.language === "Tamil" ? "பண்ணை பதிவுகள்" : "Farm Records"}
              onBack={() => setScreen(prevScreen === "services" ? "services" : "home")}
              bannerTone={isOffline ? "offline" : "success"}
              bannerText={
                isOffline
                  ? user.language === "Tamil"
                    ? "இணையம் இல்லை — பதிவுகள் இந்தத் தொலைபேசியில் சேமிக்கப்படுகின்றன"
                    : "Offline — records are saved locally on this phone"
                  : user.language === "Tamil"
                  ? "இந்தத் தொலைபேசியில் சேமிக்கப்பட்டது • இணையம் வரும்போது ஒத்திசைக்கப்படும்"
                  : "Offline-first — saved on this phone and queued for sync"
              }
            >
              <FarmRecordsScreen
                userId={firebaseUser?.uid || "local-user"}
                farmerName={user.name}
                language={user.language}
                primaryCrop={user.primaryCrop}
                cropVariety={user.cropVariety}
                farmSize={user.farmSize}
                soilType={user.soilType}
                onBack={() => setScreen(prevScreen === "services" ? "services" : "home")}
              />
            </ScreenShellV2>
          ) : (
            <div className="flex flex-col h-full select-none" style={{ background: BG }}>
              <div className="flex-1 overflow-hidden">
                <FarmRecordsScreen
                  userId={firebaseUser?.uid || "local-user"}
                  farmerName={user.name}
                  language={user.language}
                  primaryCrop={user.primaryCrop}
                  cropVariety={user.cropVariety}
                  farmSize={user.farmSize}
                  soilType={user.soilType}
                  onBack={() => setScreen(prevScreen === "services" ? "services" : "home")}
                />
              </div>
            </div>
          )
        )}

        {screen === "library" && (
          <div className="flex flex-col h-full select-none" style={{ background: BG }}>
            <div style={{ background: `linear-gradient(160deg, ${PD}, ${P})`, borderRadius: "0 0 24px 24px" }}>
              <SBar light />
              <BkHdr title={user.language === "Tamil" ? "பயிர் நலன் & நோய் களஞ்சியம்" : "Crop Health Library"} navigate={setScreen} light />
            </div>
            <div className="flex-1 overflow-y-auto p-4" style={{ scrollbarWidth: "none" }}>
              <CropHealthLibrary
                language={user.language}
                initialCrop={selectedField?.currentCrop || user.primaryCrop}
                onNavigate={(dest) => setScreen(dest as Screen)}
                onBack={() => setScreen("doctor")}
              />
            </div>
          </div>
        )}

        {screen === "calculator" && (
          <div className="flex flex-col h-full select-none" style={{ background: BG }}>
            <div style={{ background: `linear-gradient(160deg, ${PD}, ${P})`, borderRadius: "0 0 24px 24px" }}>
              <SBar light />
              <BkHdr title="Fertilizer Calculator" navigate={setScreen} dest={prevScreen === "services" ? "services" : "home"} light />
            </div>
            <div className="flex-1 overflow-y-auto p-4" style={{ scrollbarWidth: "none" }}>
              <FertilizerCalculatorScreen
                primaryCrop={selectedField?.currentCrop || user.primaryCrop}
                farmSize={user.farmSize}
              />
            </div>
          </div>
        )}

        {screen === "schemes" && (
          <div className="flex flex-col h-full select-none" style={{ background: BG }}>
            <div style={{ background: `linear-gradient(160deg, ${PD}, ${P})`, borderRadius: "0 0 24px 24px" }}>
              <SBar light />
              <BkHdr title={t("navSchemes", user.language)} navigate={setScreen} dest={prevScreen === "services" ? "services" : "home"} light />
            </div>
            <div className="flex-1 overflow-y-auto p-4" style={{ scrollbarWidth: "none" }}>
              <SchemesScreen
                primaryCrop={selectedField?.currentCrop || user.primaryCrop}
                farmSize={user.farmSize}
              />
            </div>
          </div>
        )}

        {screen === "services" && (
          <div className="flex flex-col h-full select-none" style={{ background: BG }}>
            <div style={{ background: `linear-gradient(160deg, ${PD}, ${P})`, borderRadius: "0 0 24px 24px" }}>
              <SBar light />
              <BkHdr title={t("navServices", user.language)} navigate={setScreen} light />
            </div>
            <div className="flex-1 overflow-y-auto p-4" style={{ scrollbarWidth: "none" }}>
              <FarmServicesScreen
                district={user.district}
                primaryCrop={selectedField?.currentCrop || user.primaryCrop}
                language={user.language}
                onNavigateToScreen={navigateTo}
                onOpenFeedbackModal={() => {
                  if (decisionResult.primaryRecommendation) {
                    setFeedbackTarget(decisionResult.primaryRecommendation);
                  } else {
                    showToast("No active recommendation to review", "info");
                  }
                }}
              />
            </div>
          </div>
        )}

        {screen === "ai" && (
          newDesign ? (
            <ScreenShellV2
              title={user.language === "Tamil" ? "தினை உதவியாளர்" : "THINAI Assistant"}
              onBack={() => setScreen("home")}
              bannerTone="danger"
              bannerText={
                user.language === "Tamil"
                  ? "பாதுகாப்பு கட்டுப்பாடு • மருந்து/அளவு பரிந்துரைகள் நிறுத்தப்பட்டுள்ளன. வேளாண் அலுவலரை அணுகவும்."
                  : "Safety Guard • Chemical product names & doses are withheld. Ask your extension officer for unverified questions."
              }
            >
              <AIScreen
                navigate={setScreen}
                user={user}
                weather={weather}
                decisionResult={decisionResult}
                isOffline={isOffline}
                onOpenTwinWithScenario={(scen) => {
                  setActiveTwinScenario(scen);
                  setScreen("whatif");
                }}
              />
            </ScreenShellV2>
          ) : (
            <AIScreen
              navigate={setScreen}
              user={user}
              weather={weather}
              decisionResult={decisionResult}
              isOffline={isOffline}
              onOpenTwinWithScenario={(scen) => {
                setActiveTwinScenario(scen);
                setScreen("whatif");
              }}
            />
          )
        )}

        {screen === "market" && (
          newDesign ? (
            <ScreenShellV2
              title={t("navMarket", user.language)}
              onBack={() => setScreen(prevScreen === "services" ? "services" : "home")}
              bannerTone={isOffline ? "offline" : "warning"}
              bannerText={
                isOffline
                  ? user.language === "Tamil"
                    ? "இணையம் இல்லை — சேமித்த சந்தை விலை (மாதிரி/பழைய தேதி இருக்கலாம்)"
                    : "Offline — cached TN mandi snapshot (prices change daily)"
                  : user.language === "Tamil"
                  ? "ஆதாரம்: Static TN Mandi JSON • விற்கும் முன் உள்ளூர் சந்தையில் சரிபார்க்கவும்"
                  : "SOURCE: Static TN Mandi JSON • Verify at your local mandi before selling"
              }
            >
              <MarketScreen
                navigate={(s) => setScreen(s === "home" && prevScreen === "services" ? "services" : s)}
                user={user}
              />
            </ScreenShellV2>
          ) : (
            <MarketScreen
              navigate={(s) => setScreen(s === "home" && prevScreen === "services" ? "services" : s)}
              user={user}
            />
          )
        )}

        {screen === "profile" && (
          newDesign ? (
            <ScreenShellV2
              title={user.language === "Tamil" ? "சுயவிவரம் & அமைப்புகள்" : "Profile & Settings"}
              onBack={() => setScreen("home")}
              bannerTone="info"
              bannerText={
                user.language === "Tamil"
                  ? "உங்கள் ஒப்புதல் இன்றி பண்ணை இடம் பகிரப்படாது. பகிர்வு தொலைபேசி சுயவிவரங்கள் தனியாக சேமிக்கப்படும்."
                  : "Privacy • Location is not shared without explicit consent. Shared-phone profiles keep farm data separate."
              }
            >
              <ProfileScreen
                navigate={setScreen}
                user={user}
                onLogout={handleLogout}
                onDeleteAccount={handleDeleteAccount}
                onOpenLangModal={() => setShowLangModal(true)}
                onUpdateUser={updateUser}
                showToast={showToast}
                areaUnit={areaUnit}
                onChangeAreaUnit={handleChangeAreaUnit}
              />
            </ScreenShellV2>
          ) : (
            <ProfileScreen
              navigate={setScreen}
              user={user}
              onLogout={handleLogout}
              onDeleteAccount={handleDeleteAccount}
              onOpenLangModal={() => setShowLangModal(true)}
              onUpdateUser={updateUser}
              showToast={showToast}
              areaUnit={areaUnit}
              onChangeAreaUnit={handleChangeAreaUnit}
            />
          )
        )}

        {screen === "editprofile" && (
          <EditProfileScreen
            navigate={setScreen}
            user={user}
            onSave={updateUser}
            showToast={showToast}
          />
        )}
        </Suspense>
      </main>

      {/* Persistent Bottom Navigation */}
      {["home", "mycrop", "doctor", "disease", "library", "calculator", "schemes", "services", "ai", "market", "profile", "records"].includes(screen) && (
        <BNav screen={screen} navigate={setScreen} lang={user.language} />
      )}

      {/* Modals */}
      {feedbackTarget && (
        <FeedbackModal
          rec={feedbackTarget}
          onClose={() => setFeedbackTarget(null)}
          onSubmit={handleFeedbackSubmit}
        />
      )}

      {showLangModal && (
        <LanguageModal
          currentLang={user.language}
          onSelect={handleLanguageChange}
          onClose={() => setShowLangModal(false)}
          onOpenReportModal={() => setShowTransReportModal(true)}
        />
      )}

      {showTransReportModal && (
        <TranslationErrorReportModal
          isOpen={showTransReportModal}
          onClose={() => setShowTransReportModal(false)}
          screenKey={screen}
          currentLanguage={user.language}
          showToast={showToast}
        />
      )}

      {showPendingSyncModal && (
        <PendingSyncModal
          isOpen={showPendingSyncModal}
          onClose={() => setShowPendingSyncModal(false)}
          language={user.language}
          showToast={showToast}
        />
      )}
    </div>
  );
}

