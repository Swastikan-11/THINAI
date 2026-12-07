"""
Hybrid Physics + ML Residual Predictor with Split Conformal Prediction Intervals (MAPIE).
Keeps both Physics-Only and Hybrid (Physics + ML Residual) predictions available
for scientific comparison in evaluation and UI.
"""

from typing import Dict, Any, List, Tuple
import numpy as np
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor, VotingRegressor
from sklearn.metrics import mean_squared_error, mean_absolute_error
from mapie.regression import SplitConformalRegressor

from app.core.agri_params import get_soil_params, get_crop_stage_params
from app.services.agri_water_balance import step_water_balance, compute_stress_index


FEATURE_NAMES = [
    "theta_t",
    "precip_mm",
    "irrigation_mm",
    "et0_mm",
    "tmin_c",
    "tmax_c",
    "humidity_pct",
    "kc",
    "zr_mm",
    "nitrogen_kg_ha",
    "clay_ratio",
]


def _soil_clay_ratio(soil_type: str) -> float:
    mapping = {
        "Clay Loam": 0.35,
        "Black Cotton": 0.55,
        "Alluvial": 0.25,
        "Sandy Loam": 0.12,
    }
    return mapping.get(soil_type, 0.30)


def _true_residual_fn(
    theta_t: float,
    precip: float,
    irrig: float,
    et0: float,
    tmax: float,
    humidity: float,
    clay_ratio: float,
    rng: np.random.Generator,
) -> float:
    """
    Simulates structured unmodeled physical residuals (capillary rise in clay,
    vapor pressure deficit nonlinearity, micro-topography) + small sensor noise.
    """
    capillary = 0.012 * clay_ratio * (1.0 - theta_t)
    heat_loss = -0.0009 * max(0.0, tmax - 31.0) * (1.0 - humidity / 100.0)
    infil_bias = 0.00018 * (precip + irrig) * (clay_ratio - 0.25)
    noise = float(rng.normal(0.0, 0.0055))
    return capillary + heat_loss + infil_bias + noise


class HybridMoisturePredictor:
    def __init__(self, confidence_level: float = 0.90, seed: int = 42):
        self.confidence_level = confidence_level
        self.seed = seed
        self.model = VotingRegressor([
            ("gbr", GradientBoostingRegressor(n_estimators=70, max_depth=3, learning_rate=0.06, random_state=seed)),
            ("rf", RandomForestRegressor(n_estimators=60, max_depth=6, random_state=seed)),
        ])
        self.conformal = None
        self.metrics: Dict[str, float] = {}
        self._fit_and_calibrate()

    def _generate_dataset(self, n_samples: int = 600) -> Tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
        rng = np.random.default_rng(self.seed)
        soil_types = ["Clay Loam", "Sandy Loam", "Alluvial", "Black Cotton"]
        crops = ["Paddy (Rice)", "Tomato", "Maize (Corn)", "Cotton"]

        X_list = []
        y_res_list = []
        y_phys_list = []
        y_true_list = []

        for i in range(n_samples):
            soil_type = soil_types[i % len(soil_types)]
            crop = crops[(i // 3) % len(crops)]
            soil_p = get_soil_params(soil_type)
            crop_p = get_crop_stage_params(crop, "Tillering Stage" if crop == "Paddy (Rice)" else "Vegetative")

            theta_t = float(rng.uniform(soil_p["theta_wp"] + 0.01, soil_p["theta_fc"] - 0.01))
            precip = float(rng.choice([0.0, 0.0, 0.0, 5.0, 14.0, 28.0]))
            irrig = float(rng.choice([0.0, 0.0, 20.0, 35.0]))
            et0 = float(rng.uniform(3.2, 6.2))
            tmin = float(rng.uniform(20.0, 25.5))
            tmax = float(tmin + rng.uniform(6.0, 12.0))
            hum = float(rng.uniform(48.0, 88.0))
            n_kg = float(rng.uniform(25.0, 85.0))
            clay = _soil_clay_ratio(soil_type)

            theta_phys, _ = step_water_balance(
                theta_t, precip, irrig, et0, soil_type, crop,
                "Tillering Stage" if crop == "Paddy (Rice)" else "Vegetative",
            )
            res = _true_residual_fn(theta_t, precip, irrig, et0, tmax, hum, clay, rng)
            theta_true = float(min(soil_p["theta_fc"], max(soil_p["theta_wp"], theta_phys + res)))
            actual_res = theta_true - theta_phys

            X_list.append([
                theta_t, precip, irrig, et0, tmin, tmax, hum,
                float(crop_p["kc"]), float(crop_p["zr_mm"]), n_kg, clay,
            ])
            y_res_list.append(actual_res)
            y_phys_list.append(theta_phys)
            y_true_list.append(theta_true)

        return (
            np.array(X_list, dtype=float),
            np.array(y_res_list, dtype=float),
            np.array(y_phys_list, dtype=float),
            np.array(y_true_list, dtype=float),
        )

    def _fit_and_calibrate(self) -> None:
        X, y_res, y_phys, y_true = self._generate_dataset(n_samples=600)
        # Split: 360 train, 140 conformal calibration, 100 held-out test
        X_train, y_train = X[:360], y_res[:360]
        X_cal, y_cal = X[360:500], y_res[360:500]
        X_test, y_test_true, y_test_phys = X[500:], y_true[500:], y_phys[500:]

        self.model.fit(X_train, y_train)
        self.conformal = SplitConformalRegressor(
            estimator=self.model,
            confidence_level=self.confidence_level,
            prefit=True,
        )
        self.conformal.conformalize(X_cal, y_cal)

        pred_res, pis = self.conformal.predict_interval(X_test)
        y_hybrid = y_test_phys + pred_res
        lower = y_test_phys + pis[:, 0, 0]
        upper = y_test_phys + pis[:, 1, 0]

        physics_rmse = float(np.sqrt(mean_squared_error(y_test_true, y_test_phys)))
        hybrid_rmse = float(np.sqrt(mean_squared_error(y_test_true, y_hybrid)))
        physics_mae = float(mean_absolute_error(y_test_true, y_test_phys))
        hybrid_mae = float(mean_absolute_error(y_test_true, y_hybrid))
        coverage = float(np.mean((y_test_true >= lower) & (y_test_true <= upper)))

        self.metrics = {
            "physics_rmse": round(physics_rmse, 5),
            "hybrid_rmse": round(hybrid_rmse, 5),
            "physics_mae": round(physics_mae, 5),
            "hybrid_mae": round(hybrid_mae, 5),
            "empirical_coverage": round(coverage, 4),
            "held_out_samples": int(len(y_test_true)),
            "is_simulated": 1.0,
        }

    def predict_zone(
        self,
        theta_t: float,
        soil_type: str,
        crop: str,
        stage: str,
        nitrogen: float,
        weather_days: List[Dict[str, float]],
        irrigation_schedule_mm: Optional[List[float]] = None,
    ) -> Dict[str, float]:
        soil_p = get_soil_params(soil_type)
        crop_p = get_crop_stage_params(crop, stage)
        clay = _soil_clay_ratio(soil_type)

        theta_curr = theta_t
        last_res = 0.0
        last_half_width = 0.012

        for idx, wx in enumerate(weather_days):
            irrig = irrigation_schedule_mm[idx] if irrigation_schedule_mm and idx < len(irrigation_schedule_mm) else 0.0
            theta_phys, _ = step_water_balance(
                theta_curr,
                wx.get("precipitation_mm", 0.0),
                irrig,
                wx.get("et0_mm", 4.5),
                soil_type,
                crop,
                stage,
            )
            feats = np.array([[
                theta_curr,
                wx.get("precipitation_mm", 0.0),
                irrig,
                wx.get("et0_mm", 4.5),
                wx.get("tmin_c", 22.0),
                wx.get("tmax_c", 32.0),
                wx.get("humidity_pct", 68.0),
                float(crop_p["kc"]),
                float(crop_p["zr_mm"]),
                float(nitrogen),
                clay,
            ]], dtype=float)

            pred_res, pis = self.conformal.predict_interval(feats)
            last_res = float(pred_res[0])
            lo_res = float(pis[0, 0, 0])
            hi_res = float(pis[0, 1, 0])
            last_half_width = max(0.004, 0.5 * (hi_res - lo_res))
            theta_curr = float(min(soil_p["theta_fc"], max(soil_p["theta_wp"], theta_phys + last_res)))

        # Final bounds clamped to physical limits
        hybrid_val = float(min(soil_p["theta_fc"], max(soil_p["theta_wp"], theta_curr)))
        physics_only_val = float(min(soil_p["theta_fc"], max(soil_p["theta_wp"], hybrid_val - last_res)))
        lower = float(max(soil_p["theta_wp"], hybrid_val - last_half_width))
        upper = float(min(soil_p["theta_fc"], hybrid_val + last_half_width))
        stress = compute_stress_index(hybrid_val, soil_type, crop, stage)

        return {
            "physics_moisture": round(physics_only_val, 4),
            "ml_residual": round(last_res, 5),
            "hybrid_moisture": round(hybrid_val, 4),
            "interval_lower": round(lower, 4),
            "interval_upper": round(upper, 4),
            "predicted_stress": stress,
        }


_PREDICTOR_CACHE: Dict[float, HybridMoisturePredictor] = {}


def get_hybrid_predictor(confidence_level: float = 0.90) -> HybridMoisturePredictor:
    key = round(confidence_level, 2)
    if key not in _PREDICTOR_CACHE:
        _PREDICTOR_CACHE[key] = HybridMoisturePredictor(confidence_level=key)
    return _PREDICTOR_CACHE[key]
