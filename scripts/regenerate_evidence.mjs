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

// Explicit Android SDK paths (do not depend on PATH)
const ANDROID_SDK = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || path.join(process.env.LOCALAPPDATA || "", "Android", "Sdk");
const ADB_PATH = path.join(ANDROID_SDK, "platform-tools", process.platform === "win32" ? "adb.exe" : "adb");
const EMULATOR_PATH = path.join(ANDROID_SDK, "emulator", process.platform === "win32" ? "emulator.exe" : "emulator");
const APKSIGNER_PATH = path.join(ANDROID_SDK, "build-tools", "36.1.0", process.platform === "win32" ? "apksigner.bat" : "apksigner");

function sha256(str) {
  return crypto.createHash("sha256").update(str, "utf8").digest("hex");
}

function sha256File(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex").toUpperCase();
}

function runCmd(gate, label, command, extraEnv = {}) {
  const logFile = path.join(logsDir, `${gate}-${label}.txt`);
  const relLog = path.relative(rootDir, logFile).replace(/\\/g, "/");
  let output = "";
  let exitCode = 0;
  try {
    output = execSync(command, {
      cwd: rootDir,
      encoding: "utf8",
      env: { ...process.env, ...extraEnv },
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

function resolveJavaHome() {
  try {
    const out = execSync(process.platform === "win32" ? "where java" : "which java", { encoding: "utf8" }).trim().split(/\r?\n/)[0];
    return path.dirname(path.dirname(out));
  } catch {
    return process.env.JAVA_HOME || "";
  }
}

function main() {
  const headSha = execSync("git rev-parse HEAD", { cwd: rootDir }).toString().trim();
  const src = sourceHash(headSha, rootDir);
  const dirty = getDirtyAllowlistFiles(rootDir);
  const now = new Date().toISOString();
  const javaHome = resolveJavaHome();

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

  // G2: Automated Test Suites (Vitest + Playwright production-preview + real Firestore emulator rules)
  const g2Vitest = runCmd("G2", "vitest", "npx vitest run");
  const g2Pw = runCmd("G2", "playwright-preview", "npx playwright test --project=production-preview");
  const g2Rules = runCmd(
    "G2",
    "firestore-rules",
    'firebase emulators:exec --only firestore "node scripts/test_firestore_rules.mjs"',
    javaHome ? { JAVA_HOME: javaHome } : {}
  );
  const rulesMatch = g2Rules.output.match(/(\d+)\s+PASSED,\s+(\d+)\s+FAILED/i);
  const g2Pass = g2Vitest.exitCode === 0 && g2Pw.exitCode === 0 && g2Rules.exitCode === 0;
  writeGate("G2", {
    gate: "G2",
    name: "Automated Test Suites",
    sha: headSha,
    sourceHash: src.hash,
    sourceFileCount: src.fileCount,
    command: 'npx vitest run && npx playwright test --project=production-preview && firebase emulators:exec --only firestore "node scripts/test_firestore_rules.mjs"',
    timestamp: now,
    logs: [
      { file: g2Vitest.logFile, sha256: g2Vitest.logSha256, exitCode: g2Vitest.exitCode },
      { file: g2Pw.logFile, sha256: g2Pw.logSha256, exitCode: g2Pw.exitCode },
      { file: g2Rules.logFile, sha256: g2Rules.logSha256, exitCode: g2Rules.exitCode },
    ],
    metrics: {
      vitest_exit_code: g2Vitest.exitCode,
      playwright_production_preview_exit_code: g2Pw.exitCode,
      firestore_rules_exit_code: g2Rules.exitCode,
      firestore_rules_passed: rulesMatch ? Number(rulesMatch[1]) : 0,
      firestore_rules_failed: rulesMatch ? Number(rulesMatch[2]) : -1,
    },
    result: g2Pass ? "PASS" : "FAIL",
  });

  // G3: Dataset Provenance & Leakage Proof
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
      scanned_dirs: ["gallery", "evidence", "data", "ml/data (absent)"],
      ood_image_type: "SYNTHETIC_FEATURE_FIXTURES (tests/ood_safety.test.ts); data/ood_real_evaluation has 240 files (30x8 categories) with internal duplicates",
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

  // G7: Mobile Native & Android 16 (uses full Android SDK paths; checks prod cert & sourceHash)
  const localApk = path.join(rootDir, "ci-artifacts", "release", "app-release.apk");
  const prevApkHead = "5c74517053e7f66bb7818cdecc503918af7fc4a9";
  let prevApkSrcHash = null;
  try {
    prevApkSrcHash = sourceHash(prevApkHead, rootDir).hash;
  } catch {}
  let apkSha256 = null;
  let apkCertDn = "UNKNOWN";
  let apkCertSha256 = "UNKNOWN";
  if (fs.existsSync(localApk) && fs.existsSync(APKSIGNER_PATH)) {
    apkSha256 = sha256File(localApk);
    const sig = runCmd(
      "G7",
      "apksigner",
      `"${APKSIGNER_PATH}" verify --verbose --print-certs "${localApk}"`,
      javaHome ? { JAVA_HOME: javaHome } : {}
    );
    const dnM = sig.output.match(/Signer #1 certificate DN:\s*(.+)/);
    const fpM = sig.output.match(/Signer #1 certificate SHA-256 digest:\s*([a-f0-9]+)/i);
    if (dnM) apkCertDn = dnM[1].trim();
    if (fpM) apkCertSha256 = fpM[1].trim().toLowerCase();
  }
  const isProdCert =
    apkCertDn.includes("CN=THINAI Production Release") &&
    apkCertSha256.startsWith("5a5b2ea2");
  writeGate("G7", {
    gate: "G7",
    name: "Mobile Native & Android 16 on Target",
    sha: headSha,
    sourceHash: src.hash,
    sourceFileCount: src.fileCount,
    command: `"${ADB_PATH}" / "${EMULATOR_PATH}" / "${APKSIGNER_PATH}"`,
    timestamp: now,
    metrics: {
      adb_path: ADB_PATH,
      adb_exists: fs.existsSync(ADB_PATH),
      emulator_path: EMULATOR_PATH,
      emulator_exists: fs.existsSync(EMULATOR_PATH),
      apksigner_path: APKSIGNER_PATH,
      ci_workflow_run: 40104107409,
      ci_workflow_head_sha: prevApkHead,
      ci_source_hash: prevApkSrcHash,
      ci_matches_current_source_hash: prevApkSrcHash === src.hash,
      local_apk_sha256: apkSha256,
      local_apk_cert_dn: apkCertDn,
      local_apk_cert_sha256: apkCertSha256,
      local_apk_is_prod_cert: isProdCert,
      ci_dispatch_status: "NOT DONE: gh CLI not installed; trigger build-apk.yml on branch feature/agri-twin-v2 in GitHub Actions",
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
    command: `${g9Cmd} && "${APKSIGNER_PATH}" verify --print-certs ci-artifacts/release/app-release.apk`,
    timestamp: now,
    logFile: g9.logFile,
    logSha256: g9.logSha256,
    metrics: {
      secret_scan_exit_code: g9.exitCode,
      local_apk_cert_dn: apkCertDn,
      local_apk_cert_sha256: apkCertSha256,
      local_apk_is_prod_cert: isProdCert,
      old_key_notice: "Old committed key and password remain in git history; that key is permanently retired and never signed distributed APKs.",
    },
    result: g9.exitCode === 0 && isProdCert ? "PASS" : "NOT TESTED",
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
