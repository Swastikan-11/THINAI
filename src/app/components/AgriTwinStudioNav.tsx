import React from "react";
import {
  Compass,
  Map as MapIcon,
  FlaskConical,
  ShieldCheck,
  ArrowLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Sprout,
  X,
  type LucideIcon,
} from "lucide-react";

export type StudioTabId = "overview" | "editor" | "lab" | "risk";

interface NavItem {
  id: StudioTabId;
  label: string;
  labelTa: string;
  icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  { id: "overview", label: "Twin Overview", labelTa: "பண்ணை காட்சி", icon: Compass },
  { id: "editor", label: "Field Editor", labelTa: "2D வரைபடம்", icon: MapIcon },
  { id: "lab", label: "Simulation Lab", labelTa: "ஒத்திகை கூடம்", icon: FlaskConical },
  { id: "risk", label: "Risk Analysis", labelTa: "இடர் பகுப்பாய்வு", icon: ShieldCheck },
];

interface AgriTwinStudioNavProps {
  activeTab: StudioTabId;
  onSelectTab: (tab: StudioTabId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onBack: () => void;
  isTa: boolean;
  provenanceNote: string;
}

export function AgriTwinStudioNav({
  activeTab,
  onSelectTab,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onBack,
  isTa,
  provenanceNote,
}: AgriTwinStudioNavProps) {
  const handleSelect = (id: StudioTabId) => {
    onSelectTab(id);
    onCloseMobile();
  };

  return (
    <>
      {/* Desktop Collapsible Left Sidebar */}
      <aside
        aria-label="Agri Twin Navigation"
        className={`hidden lg:flex flex-col shrink-0 bg-[#1B4332] text-white transition-all duration-200 border-r border-white/10 ${
          collapsed ? "w-20" : "w-64"
        }`}
      >
        {/* Brand Header */}
        <div className="p-3.5 flex items-center justify-between gap-2 border-b border-white/10 min-h-[68px]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#2D6A4F] border border-white/15 flex items-center justify-center shrink-0">
              <Sprout size={20} className="text-[#D8F3DC]" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="text-base font-extrabold tracking-tight leading-tight truncate">
                  THINAI
                </div>
                <div className="text-sm text-[#B7E4C7] leading-tight truncate">
                  {isTa ? "அக்ரி ட்வின்" : "Agri Twin"}
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 p-2.5 space-y-1.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const IconC = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                title={collapsed ? (isTa ? item.labelTa : item.label) : undefined}
                aria-current={active ? "page" : undefined}
                className={`w-full min-h-[48px] px-3 rounded-2xl flex items-center gap-3 text-sm font-bold transition-colors cursor-pointer ${
                  active
                    ? "bg-[#D8F3DC] text-[#14291E] shadow-xs"
                    : "bg-transparent text-emerald-50/90 hover:bg-white/10"
                } ${collapsed ? "justify-center px-0" : ""}`}
              >
                <IconC size={19} className="shrink-0" />
                {!collapsed && (
                  <span className="truncate">{isTa ? item.labelTa : item.label}</span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Back + Provenance */}
        <div className="p-2.5 border-t border-white/10 space-y-2">
          {!collapsed && (
            <div className="px-3 py-2 rounded-2xl bg-white/10 text-sm text-[#D8F3DC] leading-snug">
              {provenanceNote}
            </div>
          )}
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to THINAI"
            className={`w-full min-h-[44px] px-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white text-sm font-bold flex items-center gap-2.5 transition-colors cursor-pointer ${
              collapsed ? "justify-center px-0" : ""
            }`}
          >
            <ArrowLeft size={18} className="shrink-0" />
            {!collapsed && <span>{isTa ? "முகப்புக்கு" : "Back to App"}</span>}
          </button>
        </div>
      </aside>

      {/* Mobile / Tablet Slide-over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={onCloseMobile}
            className="fixed inset-0 bg-black/45 cursor-pointer"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[#1B4332] text-white flex flex-col shadow-2xl h-full">
            <div className="p-4 flex items-center justify-between border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#2D6A4F] flex items-center justify-center">
                  <Sprout size={20} className="text-[#D8F3DC]" />
                </div>
                <div>
                  <div className="text-base font-extrabold leading-tight">THINAI</div>
                  <div className="text-sm text-[#B7E4C7] leading-tight">
                    {isTa ? "அக்ரி ட்வின்" : "Agri Twin"}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close menu"
                className="min-w-[44px] min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const IconC = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className={`w-full min-h-[48px] px-3.5 rounded-2xl flex items-center gap-3 text-sm font-bold cursor-pointer ${
                      active ? "bg-[#D8F3DC] text-[#14291E]" : "text-emerald-50 hover:bg-white/10"
                    }`}
                  >
                    <IconC size={19} />
                    <span>{isTa ? item.labelTa : item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-white/10 space-y-2">
              <div className="px-3 py-2 rounded-2xl bg-white/10 text-sm text-[#D8F3DC]">
                {provenanceNote}
              </div>
              <button
                type="button"
                onClick={onBack}
                className="w-full min-h-[44px] px-3.5 rounded-2xl bg-white/10 hover:bg-white/20 text-white text-sm font-bold flex items-center gap-2.5 cursor-pointer"
              >
                <ArrowLeft size={18} />
                <span>{isTa ? "முகப்புக்கு" : "Back to App"}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Mobile Compact Bottom Tab Bar */}
      <nav
        aria-label="Agri Twin Mobile Tabs"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#1B4332]/15 px-2 py-1.5 grid grid-cols-4 gap-1 shadow-lg"
      >
        {NAV_ITEMS.map((item) => {
          const IconC = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-sm font-bold transition-colors cursor-pointer ${
                active ? "bg-[#E8F0E5] text-[#1B4332]" : "text-[#52796F] hover:bg-[#F3F5F0]"
              }`}
            >
              <IconC size={18} />
              <span className="truncate max-w-full px-1">
                {item.id === "overview"
                  ? isTa ? "பண்ணை" : "Twin"
                  : item.id === "editor"
                  ? isTa ? "2D" : "Editor"
                  : item.id === "lab"
                  ? isTa ? "ஒத்திகை" : "Lab"
                  : isTa ? "இடர்" : "Risk"}
              </span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
