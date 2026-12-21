import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
import { sourceHash, getDirtyAllowlistFiles } from './lib/sourceHash.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

// Expected 10 standard gates
const GATES = [
  'G1', 'G2', 'G3', 'G4', 'G5',
  'G6', 'G7', 'G8', 'G9', 'G10'
];

function getTargetSha() {
  const args = process.argv.slice(2);
  const shaIdx = args.indexOf('--sha');
  if (shaIdx !== -1 && args[shaIdx + 1]) {
    return args[shaIdx + 1].trim();
  }
  try {
    return execSync('git rev-parse HEAD', { cwd: rootDir }).toString().trim();
  } catch (e) {
    return null;
  }
}

function verifyGates() {
  const targetSha = getTargetSha();
  const current = sourceHash(targetSha || 'HEAD', rootDir);
  const dirtyFiles = getDirtyAllowlistFiles(rootDir);
  const evidenceDir = path.join(rootDir, 'evidence');
  const failingGates = [];
  const results = {};

  for (const gate of GATES) {
    const filePath = path.join(evidenceDir, `${gate}.json`);
    if (!fs.existsSync(filePath)) {
      failingGates.push(gate);
      results[gate] = { status: 'FAIL', stale: true, recordedResult: 'MISSING', reasons: ['evidence file missing'] };
      continue;
    }

    try {
      const raw = fs.readFileSync(filePath, 'utf8');
      const data = JSON.parse(raw);
      const reasons = [];
      let stale = false;

      // Check source tree hash match (preferred) or legacy SHA match
      if (data.sourceHash) {
        if (data.sourceHash !== current.hash) {
          stale = true;
          reasons.push(`stale sourceHash (expected ${current.hash.slice(0, 12)}, got ${String(data.sourceHash).slice(0, 12)})`);
        }
      } else {
        const shaMatch = targetSha && (data.sha === targetSha || targetSha.startsWith(data.sha) || data.sha.startsWith(targetSha));
        if (!shaMatch) {
          stale = true;
          reasons.push(`stale SHA (expected ${targetSha?.slice(0, 7)}, got ${data.sha?.slice(0, 7)})`);
        }
      }

      // Check dirty allowlisted working tree
      if (dirtyFiles.length > 0) {
        stale = true;
        reasons.push(`dirty allowlist tree (${dirtyFiles.length} file(s))`);
      }

      // For G7: verify CI APK provenance sourceHash matches current sourceHash
      if (gate === 'G7') {
        const apkHeadSha = data.metrics?.ci_workflow_head_sha;
        let apkSourceHash = data.metrics?.ci_source_hash || null;
        if (!apkSourceHash && apkHeadSha) {
          try {
            apkSourceHash = sourceHash(apkHeadSha, rootDir).hash;
          } catch {
            apkSourceHash = null;
          }
        }
        if (!apkSourceHash || apkSourceHash !== current.hash) {
          stale = true;
          reasons.push(
            `APK built at ${apkHeadSha ? apkHeadSha.slice(0, 7) : 'unknown'} (sourceHash ${apkSourceHash ? apkSourceHash.slice(0, 12) : 'unavailable'} != current ${current.hash.slice(0, 12)})`
          );
        }
      }

      // ALWAYS check recorded result (never mask FAIL / NOT TESTED behind stale SHA)
      const recordedResult = data.result || 'MISSING';
      if (recordedResult !== 'PASS') {
        reasons.push(`recorded result is ${recordedResult}`);
      }

      if (reasons.length > 0) {
        failingGates.push(gate);
        results[gate] = {
          status: 'FAIL',
          stale,
          recordedResult,
          reasons,
          reason: reasons.join('; '),
        };
      } else {
        results[gate] = {
          status: 'PASS',
          stale: false,
          recordedResult,
          metrics: data.metrics,
        };
      }
    } catch (err) {
      failingGates.push(gate);
      results[gate] = { status: 'FAIL', stale: true, recordedResult: 'INVALID_JSON', reasons: [`invalid JSON: ${err.message}`] };
    }
  }

  try {
    execSync('npx vitest run tests/chemical_advice_guard.test.ts', { cwd: rootDir, stdio: 'pipe' });
  } catch (err) {
    failingGates.push('CHEM_GUARD_TEST');
    results['CHEM_GUARD_TEST'] = { status: 'FAIL', stale: false, recordedResult: 'FAIL', reasons: ['chemical_advice_guard.test.ts failed'] };
  }

  const isDetails = process.argv.includes('--details');

  if (failingGates.length > 0) {
    if (isDetails) {
      console.log(JSON.stringify({
        targetSha,
        sourceHash: current.hash,
        sourceFileCount: current.fileCount,
        dirtyAllowlistFiles: dirtyFiles,
        failingGates,
        results
      }, null, 2));
    }
    console.log(`THINAI IS NOT READY - failing gates: ${failingGates.join(', ')}.`);
    process.exit(1);
  } else {
    if (isDetails) {
      console.log(JSON.stringify({
        targetSha,
        sourceHash: current.hash,
        sourceFileCount: current.fileCount,
        dirtyAllowlistFiles: dirtyFiles,
        results
      }, null, 2));
    }
    console.log(`THINAI IS READY TO USE - tested at commit ${targetSha.slice(0, 7)}, all gates G1-G10 pass with evidence; known limitations are listed in THINAI_FINAL_REPORT.md.`);
    process.exit(0);
  }
}

verifyGates();
