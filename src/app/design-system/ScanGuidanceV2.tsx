import React from "react";
import { ArrowLeft, Camera, ShieldAlert } from "lucide-react";
import { DsBanner, DsCard } from "./components";

export function ScanShellHeaderV2({
  title,
  language,
  onBack,
  children,
}: {
  title: string;
  language: string;
  onBack: () => void;
  children: React.ReactNode;
}) {
  const isTa = language === "Tamil";
  const isUr = language === "Urdu";

  return (
    <div
      style={{ backgroundColor: "var(--ds-surface)", color: "var(--ds-ink)" }}
      className="flex flex-col h-full select-none"
    >
      <header
        style={{ backgroundColor: "var(--ds-primary)", color: "var(--ds-primary-ink)" }}
        className="px-4 py-3 flex items-center gap-2.5 shrink-0"
      >
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="min-w-[44px] min-h-[44px] rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
        >
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-lg font-extrabold truncate">{title}</h1>
      </header>

      <div className="flex-1 overflow-y-auto p-4 space-y-3" style={{ scrollbarWidth: "none" }}>
        {/* Prominent Safety / Uncertainty Banner (Non-Negotiable) */}
        <DsBanner tone="danger">
          {isTa
            ? "சரிபார்க்கப்படாதது (UNVERIFIED) • G4 கள சரிபார்ப்பு முடியும் வரை மருந்து/அளவு பரிந்துரைகள் நிறுத்தப்பட்டுள்ளன."
            : isUr
            ? "غیر تصدیق شدہ (UNVERIFIED) • فیلڈ تصدیق مکمل ہونے تک دوا کی مقدار روک دی گئی ہے۔"
            : "UNVERIFIED • Chemical product names & doses are withheld until G4 field validation is complete."}
        </DsBanner>

        {/* Simple Leaf Scan Guidance Card */}
        <DsCard className="py-3">
          <div className="flex items-start gap-2.5">
            <Camera size={20} className="shrink-0 mt-0.5" style={{ color: "var(--ds-primary)" }} />
            <div className="space-y-0.5">
              <div className="text-base font-extrabold">
                {isTa
                  ? "தெளிவான இலை புகைப்படம் எடுக்கவும்"
                  : isUr
                  ? "پتے کی صاف تصویر لیں"
                  : "Photo Guidance"}
              </div>
              <p className="text-sm" style={{ color: "var(--ds-ink-muted)" }}>
                {isTa
                  ? "நல்ல வெளிச்சத்தில் ஒரு இலையை நேராக வைத்து எடுக்கவும். மங்கலான படங்களை தவிர்க்கவும்."
                  : isUr
                  ? "اچھی روشنی میں ایک پتے کی سیدھی تصویر لیں۔ دھندلی تصویر سے بچیں۔"
                  : "Place 1 leaf in good daylight with a plain background. Avoid blurry or dark photos."}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-sm font-semibold" style={{ color: "var(--ds-warning-ink)" }}>
            <ShieldAlert size={16} className="shrink-0" />
            <span>
              {isTa
                ? "உறுதி இல்லாத முடிவுகளுக்கு வேளாண் அலுவலரை அணுகவும்."
                : "Ask your local extension officer to confirm any scan result."}
            </span>
          </div>
        </DsCard>

        {children}
      </div>
    </div>
  );
}
