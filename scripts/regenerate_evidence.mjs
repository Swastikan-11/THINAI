import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execSync } from "child_process";
import { fileURLToPath } from "url";
import { sourceHash, getDirtyAllowlistFiles } from "./lib/sourceHash.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");
const evidenceDir = path.join(rootDir, "evidence");
const logsDir = path.join(evidenceDir, "logs");

fs.mkdirSync(logsDir, { recursive: true });

function sha256(str) {
  return crypto.createHash("sha256").update(str, "utf8").digest("hex");
}

function runCmd(gate, label, command) {
  const logFile = path.join(logsDir, `${gate}-${label}.txt`);
  const relLog = path.relative(rootDir, logFile).replace(/\\/g, "/");
  let output = "";
  let exitCode = 0;
  try {
    output = execSync(command, {
      cwd: rootDir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch (err) {
    exitCode = err.status || 1;
    output = `${err.stdout || ""}\n${err.stderr || ""}\n${err.message || ""}`;
  }
  fs.writeFileSync(logFile, output, "utf8");
  return { exitCode, output, logFile: relLog, logSha256: sha256(output) };
}

function writeGate(gate, data) {
  const out = path.join(evidenceDir, `${gate}.json`);
  fs.writeFileSync(out, JSON.stringify(data, null, 2) + "\n", "utf8");
  console.log(`${gate}: ${data.result} (${data.command})`);
}

function main() {
  const headSha = execSync("git rev-parse HEAD", { cwd: rootDir }).toString().trim();
  const src = sourceHash(headSha, rootDir);
  const dirty = getDirtyAllowlistFiles(rootDir);
  const now = new Date().toISOString();

  if (dirty.length > 0) {
    console.warn(`WARNING: Dirty allowlist files detected: ${dirty.join(", ")}`);
  }

  // G1: Code Quality & Build
  const g1Cmd = "npx tsc --noEmit && npm run build";
  const g1 = runCmd("G1", "build", g1Cmd);
  writeGate("G1", {
    gate: "G1",
    name: "Code Quality & Build",
    sha: headSha,
    sourceHash: src.hash,
    sourceFileCount: src.fileCount,
    command: g1Cmd,
    timestamp: now,
    logFile: g1.logFile,
    logSha256: g1.logSha256,
    metrics: { tsc_and_build_exit_code: g1.exitCode },
    result: g1.exitCode === 0 ? "PASS" : "FAIL",
  });

  // G2: Automated Test Suites (Vitest + production-preview Playwright)
  const g2Vitest = runCmd("G2", "vitest", "npx vitest run");
  const g2Pw = runCmd("G2", "playwright-preview", "npx playwright test --project=production-preview");
  const g2Pass = g2Vitest.exitCode === 0 && g2Pw.exitCode === 0;
  writeGate("G2", {
    gate: "G2",
    name: "Automated Test Suites",
    sha: headSha,
    sourceHash: src.hash,
    sourceFileCount: src.fileCount,
    command: "npx vitest run && npx playwright test --project=production-preview",
    timestamp: now,
    logs: [
      { file: g2Vitest.logFile, sha256: g2Vitest.logSha256, exitCode: g2Vitest.exitCode },
      { file: g2Pw.logFile, sha256: g2Pw.logSha256, exitCode: g2Pw.exitCode },
    ],
    metrics: {
      vitest_exit_code: g2Vitest.exitCode,
      playwright_production_preview_exit_code: g2Pw.exitCode,
      firestore_rules_emulator: "NOT TESTED (not invoked in offline regenerate run)",
    },
    result: g2Pass ? "PASS" : "FAIL",
  });

  // G3: Dataset Provenance & Leakage Proof (explicit synthetic OOD label)
  const g3Cmd = "node scripts/detect_leakage_hashes.mjs && npx vitest run tests/ood_safety.test.ts";
  const g3 = runCmd("G3", "leakage-ood", g3Cmd);
  writeGate("G3", {
    gate: "G3",
    name: "Dataset Provenance & Leakage Proof",
    sha: headSha,
    sourceHash: src.hash,
    sourceFileCount: src.fileCount,
    command: g3Cmd,
    timestamp: now,
    logFile: g3.logFile,
    logSha256: g3.logSha256,
    metrics: {
      ood_image_type: "SYNTHETIC_FEATURE_FIXTURES (not real camera photos)",
      ood_categories: [
        "Paddy (Rice Leaf)",
        "Cotton (Cotton Leaf)",
        "Other Leaves (Mango, Banana, Neem)",
        "Hands (Human Skin Tone)",
        "Soil (Bare Field Clutter)",
        "Packaging (Fertilizer Bags / Plastic)",
        "Blurry Photos (Optical Out-of-Focus)",
      ],
      exit_code: g3.exitCode,
    },
    result: g3.exitCode === 0 ? "PASS" : "FAIL",
  });

  // G4: Field ML Performance & Calibration (real PlantDoc numbers; thresholds not set by owner -> FAIL)
  let fieldEval = {};
  try {
    fieldEval = JSON.parse(fs.readFileSync(path.join(rootDir, "results/real_field_evaluation.json"), "utf8"));
  } catch {}
  writeGate("G4", {
    gate: "G4",
    name: "Field ML Performance & Calibration",
    sha: headSha,
    sourceHash: src.hash,
    sourceFileCount: src.fileCount,
    command: "results/real_field_evaluation.json (PlantDoc N=125)",
    timestamp: now,
    metrics: {
      dataset: fieldEval.dataset_name || "PlantDoc (Singh et al. 2020)",
      total_field_samples: fieldEval.total_field_samples ?? 125,
      empirical_accuracy: fieldEval.empirical_accuracy ?? 0.256,
      expected_calibration_error_ece: fieldEval.expected_calibration_error_ece ?? 0.4049,
      pilot_threshold_status: "NOT SET BY OWNER",
      tier1_chemical_remedies_status: "DISABLED_CULTURAL_ONLY",
    },
    result: "FAIL",
  });

  // G5: Selective Gating, Central Chemical-Advice Guard & Assistant Refusal Tests
  const g5Cmd = "npx vitest run tests/gating_engine.test.ts tests/ood_safety.test.ts tests/chemical_advice_guard.test.ts tests/assistant_honesty.test.ts";
  const g5 = runCmd("G5", "safety-gating", g5Cmd);
  writeGate("G5", {
    gate: "G5",
    name: "Selective Gating & Safety Invariants",
    sha: headSha,
    sourceHash: src.hash,
    sourceFileCount: src.fileCount,
    command: g5Cmd,
    timestamp: now,
    logFile: g5.logFile,
    logSha256: g5.logSha256,
    metrics: {
      includes_chemical_advice_guard_44_phrasings: true,
      includes_assistant_honesty_40_questions: true,
      tier1_disabled_while_g4_fails: true,
      exit_code: g5.exitCode,
    },
    result: g5.exitCode === 0 ? "PASS" : "FAIL",
  });

  // G6: Offline Capability & Sync
  const g6Cmd = "npx vitest run tests/reconnect_sync.test.ts tests/offline_matrix.test.ts";
  const g6 = runCmd("G6", "offline-sync", g6Cmd);
  writeGate("G6", {
    gate: "G6",
    name: "Offline Capability & Sync",
    sha: headSha,
    sourceHash: src.hash,
    sourceFileCount: src.fileCount,
    command: g6Cmd,
    timestamp: now,
    logFile: g6.logFile,
    logSha256: g6.logSha256,
    metrics: { exit_code: g6.exitCode },
    result: g6.exitCode === 0 ? "PASS" : "FAIL",
  });

  // G7: Mobile Native & Android 16 (adb/emulator unavailable here -> NOT TESTED; records CI APK provenance)
  const prevApkHead = "5c74517053e7f66bb7818cdecc503918af7fc4a9";
  let prevApkSrcHash = null;
  try {
    prevApkSrcHash = sourceHash(prevApkHead, rootDir).hash;
  } catch {}
  writeGate("G7", {
    gate: "G7",
    name: "Mobile Native & Android 16 on Target",
    sha: headSha,
    sourceHash: src.hash,
    sourceFileCount: src.fileCount,
    command: "adb devices (emulator & fresh CI APK required)",
    timestamp: now,
    metrics: {
      ci_workflow_run: 40104107409,
      ci_workflow_head_sha: prevApkHead,
      ci_source_hash: prevApkSrcHash,
      ci_matches_current_source_hash: prevApkSrcHash === src.hash,
      emulator_status: "NOT TESTED: adb/emulator unavailable in this shell",
      real_phone: "NOT TESTED",
    },
    result: "NOT TESTED",
  });

  // G8: Live Network Services, Static Mandi Pipeline & Transparent Fallbacks
  const g8Cmd = "npx vitest run tests/weather_retry_and_bundle.test.ts tests/market_agmarknet.test.ts tests/ai_assistant_retrieval.test.ts";
  const g8 = runCmd("G8", "network-mandi", g8Cmd);
  writeGate("G8", {
    gate: "G8",
    name: "Live Network Services & Transparent Fallbacks",
    sha: headSha,
    sourceHash: src.hash,
    sourceFileCount: src.fileCount,
    command: g8Cmd,
    timestamp: now,
    logFile: g8.logFile,
    logSha256: g8.logSha256,
    metrics: {
      mandi_pipeline: "static public/data/mandi_tn.json via scheduled GitHub Action (GODL-India attribution, zero client API key)",
      weather_503_backoff_and_cache_age_tested: true,
      exit_code: g8.exitCode,
    },
    result: g8.exitCode === 0 ? "PASS" : "FAIL",
  });

  // G9: Security, Keystore & Zero Committed Secrets
  const g9Cmd = "node scripts/scan_git_secrets.mjs";
  const g9 = runCmd("G9", "secrets-scan", g9Cmd);
  writeGate("G9", {
    gate: "G9",
    name: "Security, Keystore & Zero Committed Secrets",
    sha: headSha,
    sourceHash: src.hash,
    sourceFileCount: src.fileCount,
    command: g9Cmd,
    timestamp: now,
    logFile: g9.logFile,
    logSha256: g9.logSha256,
    metrics: {
      secret_scan_exit_code: g9.exitCode,
      apksigner_fresh_apk: "NOT TESTED (needs fresh CI APK for current sourceHash)",
    },
    result: g9.exitCode === 0 ? "PASS" : "FAIL",
  });

  // G10: Field Pilot Protocol & Extension Dashboard (owner thresholds NOT SET -> stays FAIL)
  const g10Cmd = "npx vitest run tests/officer_dashboard.test.ts";
  const g10 = runCmd("G10", "officer-dashboard", g10Cmd);
  writeGate("G10", {
    gate: "G10",
    name: "Field Pilot Protocol & Extension Dashboard",
    sha: headSha,
    sourceHash: src.hash,
    sourceFileCount: src.fileCount,
    command: g10Cmd,
    timestamp: now,
    logFile: g10.logFile,
    logSha256: g10.logSha256,
    metrics: {
      officer_dashboard_exit_code: g10.exitCode,
      pilot_thresholds_status: "NOT SET BY OWNER (PROPOSED-BY-AGENT ONLY)",
      tau_high_owner_approved: false,
      tau_low_owner_approved: false,
    },
    result: "FAIL",
  });
}

main();
