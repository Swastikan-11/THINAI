"""
Configurable soil, crop, and risk parameters for THINAI Agri Twin.
All thresholds (wilting point, field capacity, critical moisture, Kc, Zr)
are parameterized here rather than hardcoded in simulation logic.
"""

import json
from pathlib import Path
from typing import Dict, Any, List

SOIL_PARAMETERS: Dict[str, Dict[str, float]] = {
    "Clay Loam": {
        "theta_wp": 0.18,       # volumetric wilting point (m3/m3) [ASSUMED]
        "theta_fc": 0.36,       # volumetric field capacity (m3/m3) [ASSUMED]
        "theta_sat": 0.46,      # saturation (m3/m3) [ASSUMED]
        "drainage_coeff": 0.25, # fraction of excess above FC draining per day [ASSUMED]
        "runoff_threshold_mm": 25.0,
        "puddled_percolation_mm_day": 2.5, # deep percolation under puddled paddy [ASSUMED]
    },
    "Sandy Loam": {
        "theta_wp": 0.10,
        "theta_fc": 0.22,
        "theta_sat": 0.41,
        "drainage_coeff": 0.45,
        "runoff_threshold_mm": 35.0,
        "puddled_percolation_mm_day": 8.5, # [ASSUMED]
    },
    "Alluvial": {
        "theta_wp": 0.14,
        "theta_fc": 0.30,
        "theta_sat": 0.44,
        "drainage_coeff": 0.32,
        "runoff_threshold_mm": 30.0,
        "puddled_percolation_mm_day": 4.5, # [ASSUMED]
    },
    "Black Cotton": {
        "theta_wp": 0.22,
        "theta_fc": 0.42,
        "theta_sat": 0.50,
        "drainage_coeff": 0.18,
        "runoff_threshold_mm": 20.0,
        "puddled_percolation_mm_day": 1.8, # [ASSUMED]
    },
}

PADDY_PONDING_DEFAULTS: Dict[str, float] = {
    "max_bund_height_mm": 100.0,       # 10 cm field bund overflow height [ASSUMED]
    "awd_safe_threshold_mm": -150.0,   # 15 cm below surface (Safe AWD, IRRI/TNAU) [UNVERIFIED]
    "awd_refill_mm": 45.0,             # refill to ~5 cm ponded when triggered [ASSUMED]
    "root_zone_depletion_max_mm": -250.0,
}

_CATALOG_PATH = Path(__file__).resolve().parent / "unified_crop_catalog.json"


def load_unified_crop_catalog() -> List[Dict[str, Any]]:
    with _CATALOG_PATH.open("r", encoding="utf-8") as f:
        return json.load(f)


UNIFIED_CROP_CATALOG: List[Dict[str, Any]] = load_unified_crop_catalog()
CROP_PARAMETERS: Dict[str, Dict[str, Any]] = {}
_CROP_ALIAS_MAP: Dict[str, str] = {}

for _item in UNIFIED_CROP_CATALOG:
    _name = _item["name"]
    _kc_mid = float(_item["kc"])
    _zr_max = float(_item["zr_mm"])
    _mad = float(_item["mad"])

    if _name == "Paddy (Rice)":
        _stages = {
            "Seedling": {"kc": 1.05, "zr_mm": 150.0, "mad": 0.25},
            "Tillering Stage": {"kc": 1.15, "zr_mm": 250.0, "mad": 0.30},
            "Panicle Initiation": {"kc": 1.20, "zr_mm": 300.0, "mad": 0.25},
            "Flowering": {"kc": 1.20, "zr_mm": 300.0, "mad": 0.20},
            "Maturity": {"kc": 0.90, "zr_mm": 300.0, "mad": 0.40},
        }
        _default_stage = "Tillering Stage"
    else:
        _stages = {
            "Initial": {"kc": round(max(0.35, _kc_mid * 0.55), 2), "zr_mm": round(max(150.0, _zr_max * 0.5), 1), "mad": _mad},
            "Vegetative": {"kc": round(_kc_mid * 0.88, 2), "zr_mm": round(_zr_max * 0.85, 1), "mad": _mad},
            "Flowering": {"kc": _kc_mid, "zr_mm": _zr_max, "mad": round(max(0.2, _mad - 0.05), 2)},
            "Maturity": {"kc": round(max(0.45, _kc_mid * 0.72), 2), "zr_mm": _zr_max, "mad": round(min(0.65, _mad + 0.1), 2)},
        }
        _default_stage = "Vegetative"

    CROP_PARAMETERS[_name] = {
        "stages": _stages,
        "default_stage": _default_stage,
        "max_revenue_inr_per_ha": float(_item["max_revenue_inr_per_ha"]),
        "yield_stress_penalty": float(_item["yield_stress_penalty"]),
        "water_cost_inr_per_mm_ha": float(_item["water_cost_inr_per_mm_ha"]),
    }

    _CROP_ALIAS_MAP[_name.lower()] = _name
    _CROP_ALIAS_MAP[_item["id"].lower()] = _name
    for _alias in _item.get("aliases", []):
        _CROP_ALIAS_MAP[_alias.lower()] = _name


def resolve_crop_name(crop: str) -> str:
    if not crop:
        return "Paddy (Rice)"
    if crop in CROP_PARAMETERS:
        return crop
    key = crop.strip().lower()
    if key in _CROP_ALIAS_MAP:
        return _CROP_ALIAS_MAP[key]
    for alias, canonical in _CROP_ALIAS_MAP.items():
        if alias in key or key in alias:
            return canonical
    return "Paddy (Rice)"


def get_soil_params(soil_type: str) -> Dict[str, float]:
    return SOIL_PARAMETERS.get(soil_type, SOIL_PARAMETERS["Clay Loam"])


def get_crop_stage_params(crop: str, stage: str) -> Dict[str, Any]:
    canonical = resolve_crop_name(crop)
    crop_cfg = CROP_PARAMETERS.get(canonical, CROP_PARAMETERS["Paddy (Rice)"])
    stages = crop_cfg["stages"]
    stage_cfg = stages.get(stage, stages[crop_cfg["default_stage"]])
    return {
        **stage_cfg,
        "max_revenue_inr_per_ha": crop_cfg["max_revenue_inr_per_ha"],
        "yield_stress_penalty": crop_cfg["yield_stress_penalty"],
        "water_cost_inr_per_mm_ha": crop_cfg["water_cost_inr_per_mm_ha"],
    }


def compute_theta_crit(theta_wp: float, theta_fc: float, mad: float) -> float:
    """
    Critical volumetric moisture below which crop water stress begins:
    theta_crit = theta_fc - mad * (theta_fc - theta_wp)
    """
    return theta_fc - mad * (theta_fc - theta_wp)
