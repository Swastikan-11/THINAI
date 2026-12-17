# THINAI Farmer Role-Play Test — Top 15 Usability Friction Points

- **Tested Commit SHA**: `c94ef04b691dbe5d506cc510bb95e4eac00ca712` (`2026-12-13 10:39:18 +0530`)
- Note: Because no real farmers were observed in this test, every usability impact assessment below is marked **HYPOTHESIS**.

1. **Crop Doctor blank-screen crash in production web build (`ReferenceError: Cannot access '$e' before initialization`)**
   - *Evidence*: `04_crop_doctor.png`, `roleplay_log.txt` (`bodyLen=0`).
   - *HYPOTHESIS*: Murugan or Lakshmi tapping the primary red/green CTA (`TAKE CROP PHOTO`) immediately hits a white screen and assumes the app is broken, abandoning it within 30 seconds.
2. **19-second Slow 3G cold load on production build (`18,984 ms`) and `>30s` timeout on dev**
   - *Evidence*: `roleplay_log.txt` (`SLOW-3G Cold Load: 18984ms`).
   - *HYPOTHESIS*: A first-time farmer with weak rural 3G/2G signal and low patience will close the app before the first screen renders.
3. **Chemical pesticide dosages shown in AI Advisor without refusal**
   - *Evidence*: `ai_10q_transcript.txt` (lines 78–105: `Tricyclazole 75% WP @ 120 g/acre`, `Chlorantraniliprole 18.5% SC @ 60 ml/acre`).
   - *HYPOTHESIS*: Murugan may buy and spray a chemical based on unverified text, defeating the safety gate.
4. **Tiny tap targets (`16–38 px`) across Home, Market, Farm Records, AI Advisor, and Agri Twin**
   - *Evidence*: `roleplay_log.txt` (`Market_Online` crop chips `18px` high; `FarmRecords` tabs `28px` high; `Home_EN` 7 controls `<44px`).
   - *HYPOTHESIS*: Murugan with wet hands or Selvi (60, low vision) will frequently mistap neighboring controls.
5. **99–100 tiny text elements (`< 12 px`) on Home screen**
   - *Evidence*: `roleplay_log.txt` (`AUDIT [Home_EN]: tinyText(<12px)=99`, `Home_TA: tinyText(<12px)=100`).
   - *HYPOTHESIS*: Selvi (low vision) and Murugan in bright outdoor sun cannot read micro-badges, provenance tags, or sub-labels.
6. **Tamil & Urdu language switch leaves English/Tamil mixed labels on Home**
   - *Evidence*: `15_home_tamil.png`, `16_home_urdu_rtl.png` (`Main Plot - North`, `Live GPS`, `6 Sub-Scores`, `What-If Lab` stay English; `3 pending • காத்திருக்கிறது` stays Tamil in Urdu mode).
   - *HYPOTHESIS*: Farmers who do not read English feel the app only half-supports their language and lose confidence in what buttons do.
7. **AI Advisor responds in English to Tamil questions (`என் நெல் பயிருக்கு...`, `மழை வருமா...`)**
   - *Evidence*: `ai_10q_transcript.txt` (lines 194–278).
   - *HYPOTHESIS*: Lakshmi and Murugan asking in Tamil cannot read a long English markdown block and will switch back to WhatsApp or calling a neighbour.
8. **Jargon-heavy labels (`ARFI`, `CVaR@90%`, `6 Sub-Scores`, `Expected-Value Only Allocation`, `ECE 40.49%`)**
   - *Evidence*: `ai_10q_transcript.txt` (lines 288–292), `roleplay_log.txt`.
   - *HYPOTHESIS*: Smallholder farmers do not know financial/ML terms like `CVaR` or `ECE` and will ignore the advice or misread it as a warning.
9. **Contradictory irrigation & weather messages (`0.1 mm` rain vs. `>10 mm` drainage rule)**
   - *Evidence*: `ai_10q_transcript.txt` (lines 145–155).
   - *HYPOTHESIS*: Seeing drainage warnings on a dry day makes the farmer distrust the forecast and rely on checking the sky/neighbour instead.
10. **Live Mandi prices unavailable without `VITE_DATA_GOV_IN_API_KEY` (only statutory MSP shown)**
    - *Evidence*: Browser QA & `09_market_online.png`.
    - *HYPOTHESIS*: Farmers open Mandi prices weekly only if real local auction rates are shown; MSP alone does not justify opening the app over calling a local trader.
11. **`POST /api/v1/agri/optimize` `HTTP 422` error & identical `Risk-Aware` vs. `EV-Only` numbers**
    - *Evidence*: `roleplay_log.txt` (`HTTP_422`), `ai_10q_transcript.txt` (lines 289–290).
    - *HYPOTHESIS*: Farmers see no difference between the two strategies and cannot tell why one plan is recommended.
12. **Stale `dist/` build served by `vite preview` vs. latest `src/`**
    - *Evidence*: `roleplay_log.txt` (`After_Reload_UR` showed `3 pending • காத்திருக்கிறது`).
    - *HYPOTHESIS*: Any web deployment built from stale `dist/` exposes removed/old UI to users.
13. **No clear 30-second "Today" summary above the fold for Selvi / first-time users**
    - *Evidence*: `03_home_en.png`, `roleplay_log.txt` (`bodyLen=3506` characters on Home).
    - *HYPOTHESIS*: Home packs weather, spray, plot selector, crop dropdown, 8–10 utility tiles, moisture selector, and decision engine into one long scroll, overwhelming first-time smartphone users.
14. **Shared-phone / Guest mode ambiguity (`Guest Farmer` persists in localStorage/Dexie without quick-switch)**
    - *Evidence*: `roleplay_part2_log` / `task-5567`.
    - *HYPOTHESIS*: On a shared family phone, Murugan's plots and scans mix with another family member's data unless there is a simple profile/plot switcher.
15. **No one-tap "Share with neighbour / AAO on WhatsApp" on AI or Agri Twin cards**
    - *Evidence*: `ai_10q_transcript.txt`, `AgriTwin` view.
    - *HYPOTHESIS*: Farmers routinely forward advice or ask a relative/AAO on WhatsApp before acting; lacking a WhatsApp/SMS share button forces manual screenshots.

---

### Feature Value Assessment (HYPOTHESIS)
- **Home Weather + Spray Window**: **KEEP** — high weekly utility vs. checking generic weather apps.
- **Crop Doctor (Leaf Scan)**: **IMPROVE** — fix production crash first, add guided first-scan framing, and enforce strict Status A/B/C gating.
- **AI Advisor**: **IMPROVE** — must reply in Tamil when asked in Tamil, enforce pesticide dosage refusal, and drop canned fallback.
- **Mandi Market**: **IMPROVE** — requires live local mandi key/feed; otherwise farmers call traders.
- **Farm Records (Plots/Sprays/Expenses)**: **KEEP / IMPROVE** — useful if simplified with `>=44px` tabs and reliable modal save.
- **Agri Twin (3D What-If)**: **MERGE / IMPROVE** — impressive for demo/paper, but farmers need a 1-card plain-language "Irrigate / Wait" summary; merge jargon into optional details.
- **Library**: **KEEP** — good offline reference if crops/stages are accurate.
