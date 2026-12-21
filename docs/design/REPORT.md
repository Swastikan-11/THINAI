# THINAI Visual Redesign — Final Report (`design/redesign-v1`)

- **Branch**: `design/redesign-v1` (branched from `608a39451d8593ee096fdec666187faa25fd4964`)
- **Latest Code Commit SHA**: `c56bef85ea9536a723b60fcd678b4eb510ab3690`
- **Date**: 2026-12-21
- **Chosen Default Theme**: **Direction A — "Earth & Paddy"** (`data-design-theme="earth"`)
- **Feature Flag Status**: `newDesign` is **OFF by default** (`src/config/designConfig.ts`). Preview via `?newDesign=1` or `localStorage.setItem("thinai_new_design", "true")`.
- **Merge Status**: NOT merged to `main`, NOT pushed.

---

## 1. Commit History (Small, Reviewable Commits)
| Phase | SHA | Summary |
| --- | --- | --- |
| Phase 0 | `4152fb0` | Reference analysis (10 images) & current UI/token audit |
| Phase 1 | `cef64b1` | 3 visual directions (A, B, C), WCAG contrast audit, interactive HTML mock-ups & 7 PNG snapshots |
| Phase 2 | `aa6b951` | `design-tokens.css` (A/B/C), accessible `components.tsx`, dev-only `Gallery.tsx` |
| Phase 3 (1/10) | `d8dc876` | `newDesign` flag (default OFF, theme A `earth`) + `LanguageDropdown` min-44px/14px |
| Phase 3 (2/10) | `ac068d5` | `TodayHomeV2` (30-second action card, 2×2 icon+word tiles, icon+text bottom nav) |
| Phase 3 (3/10) | `99ee652` | `ScanShellHeaderV2` (`UNVERIFIED` / doses withheld banner + photo guidance) |
| Phase 3 (4/10) | `e8861a8` | `ScreenShellV2` + `WeatherAdviceCardV2` (`FORECAST` / `HOLD` / `CHECK`) |
| Phase 3 (5/10) | `725178c` | Market shell with `Static TN Mandi JSON` source/offline banner |
| Phase 3 (6/10) | `c56bef8` / `c562952` | Farm Records shell with offline-first storage banner |
| Phase 3 (7/10) | `44c300b` | AI Assistant shell with Safety Guard banner |
| Phase 3 (8/10) | `3de99d2` | Agri Twin defaults to 2D zone map when `newDesign` is enabled |
| Phase 3 (9/10) | `18c66bc` | Profile & Settings shell with privacy / shared-phone banner |
| Phase 3 (10/10) | `f985fea` | Officer Dashboard shell with unverified submission review banner |
| Phase 4 | `c56bef8` | Reduced-motion-safe `DsSkeleton` loader |

---

## 2. Verification Results (at `c56bef8`)
- `npx tsc --noEmit`: **`exit=0`** (`0` errors)
- `node scripts/audit_a11y_tokens.mjs --fail`: **`exit=0`** (`sub14Count: 0`, `sub44Count: 0`)
- `npx vitest run` (chemical guard + Agri Twin v2 suite): **`exit=0`** (`7 passed (7)`, `26 passed (26)` in `1.90s`):
  - `tests/chemical_advice_guard.test.ts` (6 tests)
  - `tests/agri_twin_v2_geometry.test.ts` (6 tests)
  - `tests/agri_twin_v2_3d.test.ts` (2 tests)
  - `tests/agri_twin_v2_risk.test.ts` (3 tests)
  - `tests/agri_twin_v2_rec.test.ts` (2 tests)
  - `tests/agri_twin_v2_sim.test.ts` (5 tests)
  - `tests/agri_twin_v2_privacy.test.ts` (2 tests)
- `npm run build`: **`exit=0`** (`✓ built in 10.85s`)

---

## 3. Bundle Size Before vs After (Gzipped)
| Asset | Before (`608a394`) | After (`c56bef8`) | Delta |
| --- | ---: | ---: | ---: |
| Initial CSS (`index-*.css`) | `24.57 kB` | `25.13 kB` | `+0.56 kB` |
| Initial JS (`index-*.js`) | `318.01 kB` | `319.65 kB` | `+1.64 kB` |
| `ScreenShellV2` (lazy) | — | `0.57 kB` | new |
| `components` (lazy) | — | `0.97 kB` | new |
| `WeatherAdviceCardV2` (lazy) | — | `1.43 kB` | new |
| `ScanGuidanceV2` (lazy) | — | `1.46 kB` | new |
| `TodayHomeV2` (lazy) | — | `2.41 kB` | new |
| `Gallery.tsx` (dev-only) | — | excluded | `0.00 kB` |

Zero new npm packages or remote webfonts were added.

---

## 4. Licences Verified
- `lucide-react`: **ISC License** (portions Feather, MIT) — verified in `node_modules/lucide-react/LICENSE` and recorded in `THIRD_PARTY_LICENSES.md`.
- Noto / system Indic & Perso-Arabic font stack: **SIL Open Font License 1.1** (`public/fonts/fonts.css`).

---

## 5. Open Issues, `NOT DONE`, and `NOT TESTED`
- **NOT DONE**:
  - Full inner-screen refactor of legacy `text-xs` (`528` occurrences across `src/`), `99` hard-coded hex colours, and all 23-language i18n keys for every new banner string (currently EN/TA/UR covered on the new shells).
  - Full Playwright production-preview visual regression snapshots & `axe-core` audit across all 10 redesigned screens × 3 languages.
  - Lighthouse (mobile) run against the `newDesign=1` bundle.
  - CI release APK build & Android API 36 emulator run for `design/redesign-v1`.
  - Automated CI lint blocking ad hoc hex colours and `text-xs`.
- **NOT TESTED**:
  - Real Android phones, outdoor sunlight legibility, real rural 2G/3G networks, TalkBack traversal, 200% OS font scaling, and real smallholder farmer testing.

---

## 6. Decisions Needed from Owner
1. Approve enabling `newDesign` by default or keep it behind `?newDesign=1` until inner legacy screens (`text-xs` & 23-language keys) are migrated.
2. Confirm whether to push `design/redesign-v1` to GitHub and trigger a CI APK build.
3. Confirm whether to remove unused `CommunityScreen.tsx`.
