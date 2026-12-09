import React, { useState, useMemo, useEffect, useRef } from "react";
import { ChevronDown, Search, Sprout } from "lucide-react";
import { UNIFIED_CROP_CATALOG, resolveCropEntry } from "../../services/cropCatalog";

interface CropSelectorDropdownProps {
  value: string;
  onChange: (cropName: string) => void;
  language?: string;
  variant?: "light" | "glass";
  ariaLabel?: string;
  showActiveBadge?: boolean;
}

export function CropSelectorDropdown({
  value,
  onChange,
  language = "English",
  variant = "light",
  ariaLabel = "Select Crop",
  showActiveBadge = false,
}: CropSelectorDropdownProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const isTa = language === "Tamil";
  const activeCrop = useMemo(() => resolveCropEntry(value), [value]);

  const filteredCrops = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return UNIFIED_CROP_CATALOG;
    return UNIFIED_CROP_CATALOG.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.label_ta.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.aliases.some((a) => a.toLowerCase().includes(q))
    );
  }, [search]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const isGlass = variant === "glass";

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
        className={
          isGlass
            ? "w-full flex items-center justify-between bg-white/15 hover:bg-white/20 backdrop-blur-md rounded-xl p-2 px-3 text-white border border-white/20 shadow-xs transition-colors cursor-pointer"
            : "min-h-[44px] w-full flex items-center justify-between gap-2 bg-[#F7FAF5] hover:bg-emerald-50 rounded-xl px-3 py-2 text-gray-900 border border-emerald-900/15 shadow-xs transition-colors cursor-pointer"
        }
      >
        <div className="flex items-center gap-2 min-w-0">
          {isGlass ? (
            <div className="w-7 h-7 rounded-lg bg-white/20 flex items-center justify-center text-sm shrink-0">
              {activeCrop.emoji}
            </div>
          ) : (
            <span className="text-base shrink-0" aria-hidden="true">
              {activeCrop.emoji}
            </span>
          )}
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`text-xs font-bold truncate ${
                isGlass ? "text-white tracking-wide" : "text-[#1B5E20]"
              }`}
            >
              {isTa ? activeCrop.label_ta : activeCrop.name}
            </span>
            {showActiveBadge && (
              <span className="text-[9px] px-1.5 py-0.5 bg-amber-400 text-emerald-950 rounded-full font-extrabold uppercase tracking-tight shrink-0">
                {isTa ? "செயலில்" : "Active"}
              </span>
            )}
          </div>
        </div>
        <ChevronDown
          size={15}
          className={`transition-transform duration-150 shrink-0 ${
            isGlass ? "text-white/80" : "text-[#1B5E20]"
          } ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/20 backdrop-blur-[1px]"
            onClick={() => setOpen(false)}
          />
          <div
            role="listbox"
            aria-label={ariaLabel}
            className="absolute top-full left-0 right-0 min-w-[250px] mt-1.5 z-50 bg-white rounded-2xl shadow-2xl border border-emerald-900/15 overflow-hidden"
          >
            {/* Search Input */}
            <div className="p-2 border-b border-emerald-900/10 bg-[#F7FAF5] flex items-center gap-2">
              <Search size={14} className="text-gray-500 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isTa ? "பயிர் தேடுங்கள்..." : `Search ${UNIFIED_CROP_CATALOG.length} crops...`}
                className="w-full bg-transparent text-xs text-gray-900 placeholder-gray-500 focus:outline-none"
                autoFocus
              />
            </div>

            <div className="p-1.5 max-h-64 overflow-y-auto space-y-0.5">
              {filteredCrops.length === 0 ? (
                <div className="p-4 text-center text-xs text-gray-500 flex flex-col items-center gap-1">
                  <Sprout size={16} className="text-gray-400" />
                  <span>{isTa ? "பயிர்கள் இல்லை" : "No matching crops"}</span>
                </div>
              ) : (
                filteredCrops.map((c) => {
                  const isSelected = c.name === activeCrop.name;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        onChange(c.name);
                        setOpen(false);
                        setSearch("");
                      }}
                      className={`w-full min-h-[42px] flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-emerald-50 text-[#1B5E20] font-bold"
                          : "text-gray-800 hover:bg-[#F7FAF5] font-medium"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-base shrink-0">{c.emoji}</span>
                        <div className="text-left min-w-0">
                          <div className="truncate">{isTa ? c.label_ta : c.name}</div>
                          <div className="text-[10px] text-gray-500 font-normal truncate">{c.category}</div>
                        </div>
                      </div>
                      {isSelected && (
                        <span className="text-[11px] font-extrabold text-[#1B5E20] bg-emerald-100 px-2 py-0.5 rounded-full shrink-0">
                          ✓
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
