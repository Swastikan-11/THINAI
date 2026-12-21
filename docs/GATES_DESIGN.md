# THINAI Release Gates Design (`sourceHash`)

## Why Commit SHA Alone Fails (The Chicken-and-Egg Problem)
Previously, `scripts/verify_gates.mjs` compared `evidence/Gn.json`'s `sha` field to `git rev-parse HEAD`. Because committing `evidence/Gn.json` creates a **new** commit SHA, no committed evidence file can ever contain the SHA of the commit that contains it. Every commit after evidence generation immediately marked all 10 gates `STALE`, hiding real `result: "FAIL"` gates (`G4`, `G10`).

## Solution: Deterministic Git Source Tree Hash
`scripts/lib/sourceHash.mjs` computes:
```text
sha256( sorted lines of "<path> <blob sha>" from `git ls-tree -r <commit> -- <allowlist>` )
```

### Allowlist (included in hash)
- `src`
- `tests`
- `e2e`
- `public/models`
- `public/data`
- `locales`
- `firestore.rules`
- `backend`
- `scripts`
- `electron`
- `android` (excluding generated assets & build directories)
- `package.json`, `package-lock.json`
- Config files: `vite.config.ts`, `tsconfig.json`, `playwright.config.ts`, `capacitor.config.ts`, `tailwind.config.ts`, `tailwind.config.js`, `postcss.config.js`

### Excluded (do not invalidate evidence)
- `docs/`, `evidence/`, `results/`, `THINAI_IEEE_PAPER/`, `*.md` reports, screenshots
- Generated outputs: `dist/`, `android/app/build/`, `android/build/`, `android/.gradle/`, `android/app/src/main/assets/public/`

## Rules Enforced by `scripts/verify_gates.mjs`
1. A gate is **current** only when `data.sourceHash === sourceHash(HEAD).hash` **and** `git status --porcelain` has no modified/untracked files under the allowlist.
2. `verify_gates.mjs` **always** reports **both** staleness and recorded `result` (`PASS` / `FAIL` / `NOT TESTED`) under `--details`.
3. For **G7**, the script compares `sourceHash(ci_workflow_head_sha)` against `sourceHash(HEAD)`. If they differ, G7 is reported as `STALE` until a fresh CI APK is built and tested.
4. Default output stays strictly limited to the two allowed verdict lines; per-gate reasons appear only under `--details`.
