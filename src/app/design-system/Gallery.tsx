import React, { useState } from "react";
import { Camera, CloudRain, Layers, Sprout } from "lucide-react";
import {
  DesignThemeId,
  DsBanner,
  DsButton,
  DsCard,
  DsChip,
  DsEmptyState,
  DsListRow,
  DsTile,
  DsToggle,
} from "./components";

export function DesignSystemGallery() {
  const [theme, setTheme] = useState<DesignThemeId>("earth");
  const [offline, setOffline] = useState(true);

  return (
    <div
      data-design-theme={theme}
      style={{ backgroundColor: "var(--ds-surface)", color: "var(--ds-ink)" }}
      className="min-h-screen p-4 space-y-4 max-w-md mx-auto"
    >
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "earth", label: "A: Earth & Paddy" },
            { id: "bold", label: "B: Clear & Bold" },
            { id: "notebook", label: "C: Field Notebook" },
          ] as const
        ).map((t) => (
          <DsButton
            key={t.id}
            variant={theme === t.id ? "primary" : "outline"}
            onClick={() => setTheme(t.id)}
            className="text-sm px-3"
          >
            {t.label}
          </DsButton>
        ))}
      </div>

      <DsBanner tone={offline ? "offline" : "info"}>
        {offline
          ? "Offline mode — saved farm data is shown."
          : "FORECAST • Open-Meteo • Sample preview"}
      </DsBanner>

      <DsBanner tone="danger">
        UNVERIFIED • Chemical doses withheld until G4 field validation.
      </DsBanner>

      <DsCard>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-extrabold">Today's Action</h2>
          <DsChip tone="warning">SAMPLE</DsChip>
        </div>
        <p className="text-sm" style={{ color: "var(--ds-ink-muted)" }}>
          Light rain expected today. Check standing water in Paddy before irrigating.
        </p>
        <DsButton>Check Farm Twin</DsButton>
      </DsCard>

      <div className="grid grid-cols-2 gap-3">
        <DsTile icon={Camera} label="Scan Leaf" />
        <DsTile icon={CloudRain} label="Weather" />
        <DsTile icon={Layers} label="Agri Twin" />
        <DsTile icon={Sprout} label="My Crops" />
      </div>

      <DsCard className="p-0 overflow-hidden">
        <DsListRow title="Paddy (Coimbatore)" subtitle="2.5 acre • Tillering" trailing={<DsChip tone="success">OK</DsChip>} />
        <DsListRow title="Plot B — South" subtitle="Low water depth" trailing={<DsChip tone="warning">Watch</DsChip>} />
      </DsCard>

      <DsCard>
        <DsToggle label="Preview offline banner" checked={offline} onChange={setOffline} />
      </DsCard>

      <DsEmptyState
        icon={Sprout}
        title="No records yet"
        description="Add your first plot or expense offline. It will sync when signal returns."
        action={<DsButton variant="outline">Add Record</DsButton>}
      />
    </div>
  );
}

export default DesignSystemGallery;
