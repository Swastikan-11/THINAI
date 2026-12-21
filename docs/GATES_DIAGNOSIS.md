# THINAI Gates Diagnosis & Source-Hash Fix Report

- **Branch**: `feature/agri-twin-v2`
- **Code Commit Tested**: `0994fba376f34a143495df9c30897cf0c6432612`
- **Source Hash**: `0572f2e1c7f171f1b934908e5d13ca844fd2ab6d80f3a73349ff0da565cd7fda` (`401` files)
- **Dirty Allowlist Files**: `[]`
- **Date**: `2026-12-21`

---

## 1. Before Table (at `ed474e4`, legacy commit-SHA check)

| Gate | Evidence SHA | HEAD | Tree State | Recorded Result | Legacy Script Reason |
| --- | --- | --- | --- | --- | --- |
| G1 | `cde89aa` | `ed474e4` | DIRTY | `PASS` | `stale SHA` (hid dirty tree) |
| G2 | `cde89aa` | `ed474e4` | DIRTY | `PASS` | `stale SHA` |
| G3 | `cde89aa` | `ed474e4` | DIRTY | `PASS` | `stale SHA` |
| G4 | `cde89aa` | `ed474e4` | DIRTY | **`FAIL`** | `stale SHA` (**hid real FAIL**) |
| G5 | `cde89aa` | `ed474e4` | DIRTY | `PASS` | `stale SHA` |
| G6 | `cde89aa` | `ed474e4` | DIRTY | `PASS` | `stale SHA` |
| G7 | `cde89aa` | `ed474e4` | DIRTY | `PASS` | `stale SHA` (**hid stale CI APK `5c74517`**) |
| G8 | `cde89aa` | `ed474e4` | DIRTY | `PASS` | `stale SHA` |
| G9 | `cde89aa` | `ed474e4` | DIRTY | `PASS` | `stale SHA` |
| G10 | `cde89aa` | `ed474e4` | DIRTY | **`FAIL`** | `stale SHA` (**hid real FAIL**) |

---

## 2. What Changed
1. **`scripts/lib/sourceHash.mjs`**: Deterministic SHA-256 over sorted `"<path> <blob sha>"` lines from `git ls-tree -r <commit> -- <allowlist>` (excludes `docs/`, `evidence/`, `results/`, `THINAI_IEEE_PAPER/`, `dist/`, and generated Android assets).
2. **`scripts/verify_gates.mjs`**: Reports **both** staleness (sourceHash + dirty allowlist check) **and** `recordedResult`, and checks G7 APK provenance (`sourceHash(ci_workflow_head_sha)` vs `sourceHash(HEAD)`).
3. **Generated Android Assets Untracked**: Verified all 47 files under `android/app/src/main/assets/public/` have identical sources in `public/`/`dist/` or Capacitor/Vite build output (`missingSource: 0`, `notMatchedCount: 0`). Untracked via `git rm -r --cached` and added `android/app/src/main/assets/public/` to `.gitignore`.
4. **`.github/workflows/build-apk.yml`**: Updated from `npm install --legacy-peer-deps` + `cp -r dist/*` to `npm ci --legacy-peer-deps` + `mkdir -p android/app/src/main/assets/public && npx cap sync android`.
5. **`scripts/regenerate_evidence.mjs`**: Runs real gate commands, stores raw logs with SHA-256 in `evidence/logs/`, never writes `PASS` on non-zero exit, marks unrunnable checks `NOT TESTED` (failing), includes `chemical_advice_guard.test.ts` and `assistant_honesty.test.ts` in G5, marks G3 OOD images `SYNTHETIC_FEATURE_FIXTURES`, and tests the static `mandi_tn.json` pipeline in G8.
6. **`docs/GATES_DESIGN.md`**: Documents the source-hash design and allowlist.

---

## 3. After Table (at `0994fba`, clean allowlist tree)

| Gate | Current or Stale | Recorded Result | Real Reason |
| --- | --- | --- | --- |
| G1 | Current | `PASS` | `npx tsc --noEmit && npm run build` exited 0 |
| G2 | Current | `PASS` | `npx vitest run && npx playwright test --project=production-preview` exited 0 (Firestore rules emulator `NOT TESTED` in offline run) |
| G3 | Current | `PASS` | Leakage check + OOD suite exited 0 (`ood_image_type: SYNTHETIC_FEATURE_FIXTURES`) |
| G4 | Current | **`FAIL`** | Real PlantDoc evaluation (`N=125`, `accuracy: 0.256`, `ECE: 0.4049`), owner pilot thresholds not set, Tier 1 disabled |
| G5 | Current | `PASS` | Gating engine + OOD + 44-phrasing chemical guard + 40-question assistant honesty tests exited 0 |
| G6 | Current | `PASS` | Reconnect sync + offline matrix tests exited 0 |
| G7 | **Stale** | **`NOT TESTED`** | CI APK built at `5c74517` (`sourceHash 9f9ec5ffe41b != current 0572f2e1c7f1`); `adb`/emulator unavailable in this shell |
| G8 | Current | `PASS` | Static `mandi_tn.json` pipeline + weather 503 backoff/cache age + assistant retrieval exited 0 |
| G9 | Current | `PASS` | `scan_git_secrets.mjs` exited 0 (`apksigner` on fresh CI APK `NOT TESTED`) |
| G10 | Current | **`FAIL`** | `pilot_thresholds_status: "NOT SET BY OWNER (PROPOSED-BY-AGENT ONLY)"`, `tau_high/low_owner_approved: false` |

---

## 4. What Still Fails & Exact Requirements to Clear
- **G4**: Requires improved real-world Indian field ML performance & calibration **and** owner-approved acceptance thresholds.
- **G7**: Requires a fresh GitHub Actions APK build (`build-apk.yml`) from the current `sourceHash`, `apksigner` verification, and execution on the Android 16 (API 36) emulator.
- **G10**: Requires the repository owner to set and commit `tau_high` / `tau_low` acceptance thresholds in `PILOT_PROTOCOL.md`.

---

## 5. `scripts/verify_gates.mjs` Output (Unchanged)
```text
THINAI IS NOT READY - failing gates: G4, G7, G10.
```
