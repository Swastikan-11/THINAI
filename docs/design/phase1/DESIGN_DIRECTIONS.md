# THINAI Visual Redesign — Phase 1: Three Design Directions

- **Branch**: `design/redesign-v1`
- **Base Commit SHA**: `4152fb0bed9cc54f6d3a5e4359e49099851e04a7`
- **Date**: 2026-12-21
- **Status**: Phase 1 (proposals & static mock-ups only — **no app code changed**)
- **Interactive Mock-up Viewer**: `docs/design/phase1/mockups.html` (supports `?theme=bold|earth|notebook&lang=en|ta|ur&screen=home|scan|result|weather|market|records|assistant|twin2d`)

---

## Shared Foundation (All 3 Directions)
- **Typography**: Existing offline system font stack `--font-indic-sans` in `public/fonts/fonts.css` (SIL Open Font License 1.1; zero remote font downloads, zero bundle bloat). Covers Tamil, Devanagari, Bengali, Telugu, Kannada, Malayalam, Gujarati, Gurmukhi, Odia, Perso-Arabic (Urdu, Kashmiri, Sindhi), Ol Chiki, and Meetei Mayek.
  - Minimum body text: `14 px`
  - Inputs & selects: `16 px`
  - Headings: `18–28 px`
- **Icons**: `lucide-react` (already installed), stroke width `2px`, rounded caps, **always paired with a text label** (never icon-only navigation).
- **Touch targets**: Minimum `44 × 44 px` (primary buttons `48 px`, home tiles `84 px+`).
- **Safety & honesty**: `UNVERIFIED`, `SAMPLE`, `FORECAST`, `MODEL ESTIMATE`, and chemical-advice referral banners are elevated above the fold and paired with colour + icon + text (never colour alone).

---

## Direction A — "Earth & Paddy" (Warm & Natural)
- **Inspiration**: Calm agricultural identity — warm husk paper, deep paddy green, and terracotta soil accents.
- **Radius / Borders**: `20 px` rounded cards, `1 px` soft warm border (`#D6CBB8`).
- **Verified WCAG Contrast Ratios**:
  - Ink `#1F241F` on Husk `#F6F2E9`: **`14.13:1`** (AAA)
  - Muted `#4A554A` on Card `#FFFFFF`: **`7.81:1`** (AAA)
  - White `#FFFFFF` on Paddy `#1B4332`: **`11.08:1`** (AAA)
  - White `#FFFFFF` on Terracotta `#8B4513`: **`7.10:1`** (AAA)
  - Ochre `#92400E` on Amber tint `#FEF3C7`: **`6.37:1`** (AA+)
- **Trade-offs**: Very warm and culturally grounded, but `1 px` thin warm borders can wash out slightly under direct midday glare on cheap LCD screens.

## Direction B — "Clear & Bold" (High-Contrast, Icon-First) ⭐ RECOMMENDED
- **Inspiration**: Maximum outdoor sunlight readability, crisp `2 px` card edges, unmistakable alert banners, and icon+word primary tiles.
- **Radius / Borders**: `16 px` rounded cards, `2 px` crisp slate borders (`#CBD5E1`).
- **Verified WCAG Contrast Ratios**:
  - Ink `#111827` on Canvas `#F1F5F2`: **`16.12:1`** (AAA)
  - Ink `#111827` on Card `#FFFFFF`: **`17.74:1`** (AAA)
  - White `#FFFFFF` on Forest Ink `#0F3D24`: **`12.26:1`** (AAA)
  - White `#FFFFFF` on Signal Sky `#0369A1`: **`5.93:1`** (AA+)
  - Danger `#991B1B` on `#FEE2E2`: **`6.80:1`** (AA+)
  - Caution `#92400E` on `#FEF3C7`: **`6.37:1`** (AA+)
- **Why recommended**: Best fit for Tamil Nadu smallholder farmers using budget Android phones outdoors with wet hands and varying literacy. Highest body contrast (`17.74:1`), clearest `2 px` tap boundaries, and unmistakable `UNVERIFIED` / `SAMPLE` / `HOLD` badges.
- **Trade-offs**: Slightly sharper/utilitarian look compared to the warmer "Earth & Paddy" or softer "Calm Field Notebook" aesthetics.

## Direction C — "Calm Field Notebook" (Soft & Minimal)
- **Inspiration**: Minimalist field-journal feel with calm paper cream and muted sage charcoal.
- **Radius / Borders**: `12 px` tight notebook corners, `1 px` subtle border (`#DCE2DC`).
- **Verified WCAG Contrast Ratios**:
  - Ink `#263238` on Paper Cream `#FAF9F5`: **`12.49:1`** (AAA)
  - Muted `#455A64` on Card `#FFFFFF`: **`7.24:1`** (AAA)
  - White `#FFFFFF` on Sage Charcoal `#2D4A3E`: **`9.72:1`** (AAA)
  - White `#FFFFFF` on Clay `#6D4C41`: **`7.61:1`** (AAA)
- **Trade-offs**: Very calm for desktop extension officers and farm records review, but lower border visual affordance for first-time mobile users outdoors.

---

## Mock-up Coverage (`docs/design/phase1/mockups.html`)
All 8 screens included with interactive switching across all 3 directions and EN / TA / UR (RTL):
1. Today / Home (30-second answer + 2×2 icon+word tiles)
2. Leaf Scan Guidance
3. Scan Result (Tier 2/3, prominent `UNVERIFIED` & referral message)
4. Weather & Spray Advice
5. Market (date + source banner)
6. Farm Records (offline-first)
7. Assistant (safety guard refusal & officer referral)
8. Agri Twin 2D Zone Map (flat paddy plots, icon+colour+text legend, `SAMPLE` banner)

## PNG Snapshots (`docs/design/phase1/snapshots/`)
Generated via Playwright against `docs/design/phase1/mockups.html` at `360×800`:
- `bold-en-home.png`, `bold-ta-home.png`, `bold-ur-home.png`
- `bold-en-result.png`, `bold-en-twin2d.png`
- `earth-en-home.png`, `notebook-en-home.png`

**NOT TESTED in Phase 1**: All 24 remaining screen × language combinations beyond the 7 rendered PNG snapshots above (all are interactively inspectable in `mockups.html`), real Android phone sunlight rendering, and real farmer usability testing.
