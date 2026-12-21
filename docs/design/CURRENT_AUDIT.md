# THINAI Visual Redesign — Phase 0: Current UI & Design Audit

- **Branch**: `design/redesign-v1`
- **Base Commit SHA**: `608a39451d8593ee096fdec666187faa25fd4964`
- **Date**: 2026-12-21
- **Status**: Phase 0 (read-only audit — no app code changed)

---

## 1. Automated Inventory of `src/` (134 `.ts` / `.tsx` / `.css` files)

### Typography Classes
| Tailwind Class | Count | Note |
| --- | ---: | --- |
| `text-sm` (14 px) | 736 | Meets minimum body size |
| `text-xs` (12 px) | **528** | **Below 14 px minimum body token — major redesign target** |
| `text-base` (16 px) | 70 | Used mainly for headings/buttons |
| `text-lg` (18 px) | 37 | Section titles |
| `text-xl` (20 px) | 15 | Key numbers / headings |
| `text-2xl` (24 px) | 12 | Display metrics |
| `text-3xl` (30 px) | 1 | Rare |
| `text-4xl` (36 px) | 2 | Splash title |

### Hard-Coded Hex Colours (`99` unique values)
Top recurring values show **fragmented green & surface palettes** across screens:
- `#1B5E20` (143), `#1B4332` (36), `#2E7D32` (8), `#144718` (9), `#15803D` (5), `#16A34A` (6), `#4CAF50` (4)
- `#F7FAF5` (54), `#F3F5F0` (10), `#E8F5E9` (25), `#E8F0E5` (10), `#D8F3DC` (9)
- `#4A6355` (14), `#14291E` (10), `#1A2E1B` (9)
- `#38BDF8` (7), `#0284C7` (6), `#F59E0B` (5), `#DC2626` (5), `#D97706` (4), `#CA8A04` (4)
- Earthy browns: `#5C4033` (4), `#6D4C41` (4)

### Fonts (`public/fonts/fonts.css`)
- Uses CSS variable `--font-indic-sans` with system font stacks covering Tamil, Devanagari, Bengali/Assamese, Telugu, Kannada, Malayalam, Gujarati, Gurmukhi, Odia, Perso-Arabic (Urdu, Kashmiri, Sindhi), Ol Chiki, and Meetei Mayek.
- Zero large remote webfont downloads in the initial bundle (good for offline-first low-end phones).
- Licence comment: SIL Open Font License 1.1 note in `fonts.css`.

### Theme CSS (`src/styles/theme.css`)
- Defines CSS custom properties (`--background`, `--foreground`, `--primary`, `--secondary`, `--muted`, `--accent`, `--destructive`, `--border`, `--radius`, `--font-size`, `--text-body-min: 14px`, `--text-input-min: 16px`, `--touch-target-min: 44px`).
- Most components bypass these tokens and hard-code hex values directly (`99` unique hexes).
- `.dark` theme tokens exist but use inconsistent `oklch` chart/sidebar defaults alongside `#` brand colours.

### Components Inventory (`src/app/components/`, 31 files)
`AgriTwin3DCanvas.tsx`, `AgriTwin3DView.tsx`, `AgriTwinFarm2D.tsx`, `AgriTwinHealthGauge.tsx`, `AgriTwinRecommendationCardV2.tsx`, `AgriTwinRiskCompareV2.tsx`, `AgriTwinScreen.tsx`, `AgriTwinStudioNav.tsx`, `ARFIDrawer.tsx`, `AuthScreens.tsx`, `CommunityScreen.tsx`, `CoreEngineCard.tsx`, `CropDoctorScreen.tsx`, `CropGuideScreen.tsx`, `CropHealthLibrary.tsx`, `CropSelectorDropdown.tsx`, `DataBadge.tsx`, `FarmRecordsScreen.tsx`, `FarmServicesScreen.tsx`, `FertilizerCalculatorScreen.tsx`, `FieldAccuracyScreen.tsx`, `FieldDataSubmissionModal.tsx`, `FieldSelector.tsx`, `LanguageDropdown.tsx`, `OfficerDashboardScreen.tsx`, `PendingSyncModal.tsx`, `PlantixLibraryHub.tsx`, `SchemesScreen.tsx`, `SyncStatusBar.tsx`, `TranslationErrorReportModal.tsx`, `WhatIfLabScreen.tsx`.

---

## 2. Key Design & Consistency Issues Identified
1. **Tiny text (`text-xs` = 12 px, 528 occurrences)**: Widely used across legacy screens (`App.tsx`, `CropDoctorScreen`, `FarmRecordsScreen`, `Market`, `Schemes`), making outdoor sunlight reading difficult.
2. **Mixed colour systems**: Classic Material greens (`#1B5E20`, `#2E7D32`, `#E8F5E9`) mixed with the newer forest/sage palette (`#1B4332`, `#F3F5F0`, `#E8F0E5`, `#D8F3DC`) across screens.
3. **2D vs 3D sample farm mismatch (Agri Twin)**: `Sample Paddy Farm (Demo)` in 2D renders a `3×4` (12-zone) grid, while the 3D Spatial Farm Twin and `Next Best Action` text reference a `4×4` grid.
4. **Duplicate below-the-fold sections in Agri Twin `Risk Analysis`**: Legacy `Field Map & Zone Inspector` / `Irrigation Options` / `Loss Distribution` sections still appear below `Recommended Action Plan`.
5. **Hard-coded `max-w-md` phone container in `App.tsx`**: Unlocked for `screen === "whatif"` (`608a394`), still applied to all other screens (fine on phones, narrower card on desktop).
6. **Legacy `CommunityScreen.tsx`**: Still exists in `src/app/components/` although the Community tab was previously removed from navigation (do not delete without user approval).

---

## 3. Screenshots & `NOT TESTED` Status (Phase 0)
- Captured at `360×800` via Playwright against `http://127.0.0.1:5173/`:
  - `docs/design/screenshots/home-en-360x800.png` (71,712 bytes)
  - `docs/design/screenshots/home-ta-360x800.png` (71,712 bytes — same byte size as EN because `localStorage` test script used `'thinai_language'` instead of `STORAGE_KEY` in `src/services/i18n.ts`)
  - `docs/design/screenshots/home-ur-360x800.png` (71,712 bytes — same note as TA)
- **NOT TESTED in Phase 0**:
  - Per-screen `360×800` screenshots in Tamil and Urdu RTL for every secondary screen (Crop Doctor, Weather, Market, Farm Records, Assistant, Profile, Officer Dashboard) — to be captured via the app's real language switch during Phase 1/3.
  - Real Android phone sunlight legibility, TalkBack traversal, and 200% font scaling.
  - `lucide-react` licence verification (scheduled in Phase 2 before adding any new icon/asset).
