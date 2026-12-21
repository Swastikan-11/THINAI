import React from "react";
import {
  Camera,
  CloudRain,
  Layers,
  TrendingUp,
  BookOpen,
  MessageCircle,
  FileText,
  Home,
  User,
} from "lucide-react";
import { DsBanner, DsCard, DsChip, DsListRow, DsTile } from "./components";
import { LanguageDropdown } from "../components/LanguageDropdown";
import type { AppLanguage } from "../../services/i18n";

interface TodayHomeV2Props {
  language: AppLanguage;
  onLanguageChange: (lang: AppLanguage) => void;
  primaryCrop: string;
  district: string;
  isOffline: boolean;
  temperatureC?: number;
  rainChancePct?: number;
  forecastText?: string;
  navigate: (screen: any) => void;
}

export function TodayHomeV2({
  language,
  onLanguageChange,
  primaryCrop,
  district,
  isOffline,
  temperatureC,
  rainChancePct,
  forecastText,
  navigate,
}: TodayHomeV2Props) {
  const isTa = language === "Tamil";
  const isUr = language === "Urdu";

  const tempLabel = typeof temperatureC === "number" ? `${Math.round(temperatureC)}°C` : "—";
  const rainLabel = typeof rainChancePct === "number" ? `${Math.round(rainChancePct)}%` : "—";

  const actionLine =
    forecastText ||
    (isTa
      ? "நீர் பாய்ச்சும் முன் வயல் ஈரப்பதத்தை சரிபார்க்கவும்."
      : isUr
      ? "پانی دینے سے پہلے کھیت کی نمی چیک کریں۔"
      : "Check soil moisture or standing water before irrigating today.");

  return (
    <div
      style={{ backgroundColor: "var(--ds-surface)", color: "var(--ds-ink)" }}
      className="flex flex-col h-full"
    >
      {/* Header */}
      <header
        style={{ backgroundColor: "var(--ds-primary)", color: "var(--ds-primary-ink)" }}
        className="px-4 py-3.5 flex items-center justify-between gap-2 shrink-0"
      >
        <div className="min-w-0">
          <h1 className="text-lg font-extrabold truncate">
            {isTa ? "தினை • இன்று" : isUr ? "تھنائی • آج" : "THINAI • Today"}
          </h1>
          <p className="text-sm opacity-90 truncate">
            {district || "Coimbatore"} • {primaryCrop || "Paddy"}
          </p>
        </div>
        <LanguageDropdown
          currentLanguage={language}
          onLanguageChange={onLanguageChange}
          variant="header"
        />
      </header>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 pb-24">
        <DsBanner tone={isOffline ? "offline" : "info"}>
          {isOffline
            ? isTa
              ? "இணையம் இல்லை — சேமித்த தரவு காட்டப்படுகிறது"
              : "Offline — showing cached farm data"
            : isTa
            ? `முன்னறிவிப்பு • Open-Meteo • ${tempLabel} • மழை ${rainLabel}`
            : `FORECAST • Open-Meteo • ${tempLabel} • Rain ${rainLabel}`}
        </DsBanner>

        {/* 30-Second Answer Card */}
        <DsCard>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold">
              {isTa ? "இன்றைய செயல்" : isUr ? "آج کا قدم" : "Today's Action"}
            </h2>
            <DsChip tone="warning">
              {isTa ? "மாதிரி / வழிகாட்டி" : "UNVERIFIED GUIDE"}
            </DsChip>
          </div>
          <p className="text-base font-bold leading-snug">{actionLine}</p>
          <p className="text-sm" style={{ color: "var(--ds-ink-muted)" }}>
            {isTa
              ? "மருந்து அளவுகளுக்கு வேளாண் அலுவலரை அணுகவும்."
              : "For chemical or dose decisions, consult your extension officer."}
          </p>
        </DsCard>

        {/* Primary 2x2 Icon+Word Tiles */}
        <div className="grid grid-cols-2 gap-3">
          <DsTile
            icon={Camera}
            label={isTa ? "இலை ஸ்கேன்" : isUr ? "پتا اسکین" : "Scan Leaf"}
            onClick={() => navigate("doctor")}
          />
          <DsTile
            icon={Layers}
            label={isTa ? "அக்ரி ட்வின்" : isUr ? "ایگری ٹوئن" : "Agri Twin"}
            onClick={() => navigate("whatif")}
          />
          <DsTile
            icon={CloudRain}
            label={isTa ? "பயிர் வழிகாட்டி" : isUr ? "فصل گائیڈ" : "My Crop"}
            onClick={() => navigate("mycrop")}
          />
          <DsTile
            icon={TrendingUp}
            label={isTa ? "சந்தை விலை" : isUr ? "منڈی" : "Market"}
            onClick={() => navigate("market")}
          />
        </div>

        {/* Secondary Actions */}
        <DsCard className="p-0 overflow-hidden">
          <DsListRow
            title={isTa ? "பண்ணை பதிவுகள்" : isUr ? "کھیت ریکارڈ" : "Farm Records"}
            subtitle={isTa ? "செலவுகள் & சாகுபடி குறிப்புகள்" : "Plots, tasks & expenses (offline)"}
            trailing={<FileText size={18} />}
            onClick={() => navigate("records")}
          />
          <DsListRow
            title={isTa ? "உதவியாளர்" : isUr ? "مددگار" : "Assistant"}
            subtitle={isTa ? "கேள்வி கேளுங்கள்" : "Plain-language Q&A & referral"}
            trailing={<MessageCircle size={18} />}
            onClick={() => navigate("ai")}
          />
          <DsListRow
            title={isTa ? "நூலகம்" : isUr ? "لائبریری" : "Library"}
            subtitle={isTa ? "பயிர் தகவல்" : "Crop care references"}
            trailing={<BookOpen size={18} />}
            onClick={() => navigate("library")}
          />
        </DsCard>
      </div>

      {/* Bottom Navigation — always icon + text label */}
      <nav
        aria-label="Primary navigation"
        style={{
          backgroundColor: "var(--ds-surface-card)",
          borderTop: "var(--ds-border-width) solid var(--ds-border)",
        }}
        className="grid grid-cols-4 gap-1 p-1.5 shrink-0"
      >
        {[
          { label: isTa ? "இன்று" : isUr ? "آج" : "Today", icon: Home, target: "home", active: true },
          { label: isTa ? "ஸ்கேன்" : isUr ? "اسکین" : "Scan", icon: Camera, target: "doctor", active: false },
          { label: isTa ? "ட்வின்" : isUr ? "ٹوئن" : "Twin", icon: Layers, target: "whatif", active: false },
          { label: isTa ? "நீங்கள்" : isUr ? "پروفائل" : "Profile", icon: User, target: "profile", active: false },
        ].map((item) => {
          const IconC = item.icon;
          return (
            <button
              key={item.target}
              type="button"
              onClick={() => navigate(item.target)}
              style={{
                backgroundColor: item.active ? "var(--ds-accent-soft)" : "transparent",
                color: item.active ? "var(--ds-primary)" : "var(--ds-ink-muted)",
                borderRadius: "var(--ds-radius-sm)",
              }}
              className="min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-sm font-bold cursor-pointer"
            >
              <IconC size={18} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
