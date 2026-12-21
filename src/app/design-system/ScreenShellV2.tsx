import React from "react";
import { ArrowLeft } from "lucide-react";
import { DsBanner } from "./components";

export function ScreenShellV2({
  title,
  onBack,
  bannerTone = "info",
  bannerText,
  children,
}: {
  title: string;
  onBack: () => void;
  bannerTone?: "offline" | "warning" | "danger" | "info" | "success";
  bannerText?: string;
  children: React.ReactNode;
}) {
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
        {bannerText && <DsBanner tone={bannerTone}>{bannerText}</DsBanner>}
        {children}
      </div>
    </div>
  );
}
