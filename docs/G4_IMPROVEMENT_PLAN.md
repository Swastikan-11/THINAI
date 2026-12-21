# Gate G4 Field ML Improvement Plan (Proposal Only — No Training Run)

> **Status**: Proposal only. Do **not** train or modify production weights until approved by the repository owner and acceptance thresholds are committed in `PILOT_PROTOCOL.md`.
> **Current Baseline (`results/real_field_evaluation.json`, PlantDoc N=125)**: `empirical_accuracy: 0.256` (25.60%), `expected_calibration_error_ece: 0.4049` (40.49%). Tier 1 chemical advice remains **disabled**.

---

## 1. Training Split Hygiene (Preventing Test Leakage)
- Source training images strictly from the **PlantDoc training split** (Singh et al., ACM CoDS-COMAD 2020, CC BY 4.0).
- Before training, run **both** exact SHA-256 and perceptual dHash (`scripts/detect_leakage_hashes.mjs`) against all 125 held-out test images in `data/held_out_field_test/`. Exclude any training image with exact match or Hamming distance `<= 4`.
- **Pre-existing leakage finding to clean first**: `node scripts/detect_leakage_hashes.mjs` (379 scanned files) flagged 42 near-duplicate pairs (`Dist 0`), including `gallery/test_inputs/*` copies matching `data/held_out_field_test/*` and internal duplicates inside `data/ood_real_evaluation/` (`banana`, `paddy`, `sugarcane`).

## 2. Field-Style Augmentation
- Apply realistic smartphone-field augmentations during training:
  - Exposure / sunlight glare / shadow gradients (brightness ±35%, contrast ±30%)
  - Random motion & optical defocus blur (simulating unsteady hands)
  - Random crop / scale / rotation with background clutter (soil, hands, neighboring leaves)
  - JPEG compression artifacts (quality 45–85) to match low-bandwidth captures

## 3. Strictly Disjoint Calibration Set
- Reserve a stratified validation/calibration split disjoint from **both** train and the 125-image PlantDoc test set (verified by SHA-256 + dHash).
- Fit temperature scaling ($T^*$) on the calibration split only; never tune $T^*$ or decision thresholds on the held-out test set.

## 4. Required Evaluation Metrics (No Single-Number Claims)
- Per-crop accuracy with **Wilson 95% confidence intervals** (using `tests/wilson_interval.test.ts` helper)
- **Top-1** and **Top-3** accuracy
- Macro F1 and per-class confusion matrix
- **Expected Calibration Error (ECE)** before and after temperature scaling
- **Risk-coverage curve** across selective-gating thresholds ($\tau_{\text{high}}, \tau_{\text{low}}$)

## 5. Incorporating Tamil Nadu Agronomist-Verified Photos
- Collect field photographs via opt-in `SHARE_CROPPED_LEAF` / `SHARE_FULL` consent (DPDP Act unbundled consent already enforced in `firestore.rules`).
- Require two-step verification by an authenticated extension officer (`officers` RBAC collection).
- Keep Tamil Nadu field photos in a separate chronological held-out evaluation cohort (`tn_field_eval`) before mixing any older season cohort into training.

## 6. Candidate Dataset: Paddy Doctor (Candidate Only — Not Downloaded)
- **Paper**: Petchiammal et al., *Paddy Doctor: A Visual Image Dataset for Automated Paddy Disease Classification and Benchmarking* (`arXiv:2205.11108`, `paddydoc.github.io`).
- **Licence**: **CC BY-SA 4.0** (ACM / arXiv) or **CC BY 4.0** (IEEE DataPort channel); companion GitHub site code under **Apache-2.0**. Commercial and research reuse permitted with attribution and share-alike where CC BY-SA 4.0 applies.
- **Note**: Direct download of the dataset files was **not attempted** in this shell (proposal only; awaiting owner approval and licence review).
