import rawCatalog from "../data/unifiedCropCatalog.json";

export type CropGrowthForm =
  | "paddy"
  | "row_bush"
  | "tall_stalk"
  | "tree_orchard"
  | "vine_creeper"
  | "root_tuber"
  | "shrub_boll"
  | "flower_clump";

export interface UnifiedCropEntry {
  id: string;
  name: string;
  label_ta: string;
  emoji: string;
  category: string;
  growth_form: CropGrowthForm;
  accent_color: string;
  kc: number;
  zr_mm: number;
  mad: number;
  max_revenue_inr_per_ha: number;
  yield_stress_penalty: number;
  water_cost_inr_per_mm_ha: number;
  aliases: string[];
}

export const UNIFIED_CROP_CATALOG: UnifiedCropEntry[] = rawCatalog as UnifiedCropEntry[];

export const AGRI_TWIN_CROPS: string[] = UNIFIED_CROP_CATALOG.map((c) => c.name);

export const CROP_HYDRAULIC_CFG: Record<
  string,
  { kc: number; zrMm: number; mad: number; growthForm: CropGrowthForm; accentColor: string; emoji: string }
> = Object.fromEntries(
  UNIFIED_CROP_CATALOG.map((c) => [
    c.name,
    {
      kc: c.kc,
      zrMm: c.zr_mm,
      mad: c.mad,
      growthForm: c.growth_form,
      accentColor: c.accent_color,
      emoji: c.emoji,
    },
  ])
);

const ALIAS_INDEX = new Map<string, UnifiedCropEntry>();
for (const c of UNIFIED_CROP_CATALOG) {
  ALIAS_INDEX.set(c.name.toLowerCase(), c);
  ALIAS_INDEX.set(c.id.toLowerCase(), c);
  for (const a of c.aliases || []) {
    ALIAS_INDEX.set(a.toLowerCase(), c);
  }
}

export function resolveCropEntry(cropName?: string | null): UnifiedCropEntry {
  if (!cropName) return UNIFIED_CROP_CATALOG[0];
  const lower = cropName.trim().toLowerCase();
  const exact = ALIAS_INDEX.get(lower);
  if (exact) return exact;
  for (const [alias, entry] of ALIAS_INDEX.entries()) {
    if (lower.includes(alias) || alias.includes(lower)) {
      return entry;
    }
  }
  return UNIFIED_CROP_CATALOG[0];
}
