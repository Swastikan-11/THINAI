"""
Configurable soil, crop, and risk parameters for THINAI Agri Twin.
All thresholds (wilting point, field capacity, critical moisture, Kc, Zr)
are parameterized here rather than hardcoded in simulation logic.
"""

from typing import Dict, Any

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

CROP_PARAMETERS: Dict[str, Dict[str, Any]] = {
    "Paddy (Rice)": {
        "stages": {
            "Seedling": {"kc": 1.05, "zr_mm": 150.0, "mad": 0.25},
            "Tillering Stage": {"kc": 1.15, "zr_mm": 250.0, "mad": 0.30},
            "Panicle Initiation": {"kc": 1.20, "zr_mm": 300.0, "mad": 0.25},
            "Flowering": {"kc": 1.20, "zr_mm": 300.0, "mad": 0.20},
            "Maturity": {"kc": 0.90, "zr_mm": 300.0, "mad": 0.40},
        },
        "default_stage": "Tillering Stage",
        "max_revenue_inr_per_ha": 95000.0,
        "yield_stress_penalty": 0.85,
        "water_cost_inr_per_mm_ha": 18.0,
    },
    "Tomato": {
        "stages": {
            "Initial": {"kc": 0.60, "zr_mm": 250.0, "mad": 0.40},
            "Vegetative": {"kc": 0.85, "zr_mm": 400.0, "mad": 0.40},
            "Flowering": {"kc": 1.15, "zr_mm": 500.0, "mad": 0.35},
            "Maturity": {"kc": 0.80, "zr_mm": 500.0, "mad": 0.45},
        },
        "default_stage": "Flowering",
        "max_revenue_inr_per_ha": 140000.0,
        "yield_stress_penalty": 0.95,
        "water_cost_inr_per_mm_ha": 22.0,
    },
    "Maize (Corn)": {
        "stages": {
            "Initial": {"kc": 0.50, "zr_mm": 250.0, "mad": 0.50},
            "Vegetative": {"kc": 0.90, "zr_mm": 500.0, "mad": 0.50},
            "Flowering": {"kc": 1.20, "zr_mm": 700.0, "mad": 0.45},
            "Maturity": {"kc": 0.60, "zr_mm": 700.0, "mad": 0.55},
        },
        "default_stage": "Vegetative",
        "max_revenue_inr_per_ha": 78000.0,
        "yield_stress_penalty": 0.80,
        "water_cost_inr_per_mm_ha": 16.0,
    },
    "Cotton": {
        "stages": {
            "Initial": {"kc": 0.45, "zr_mm": 300.0, "mad": 0.55},
            "Vegetative": {"kc": 0.80, "zr_mm": 600.0, "mad": 0.55},
            "Flowering": {"kc": 1.15, "zr_mm": 800.0, "mad": 0.50},
            "Maturity": {"kc": 0.70, "zr_mm": 800.0, "mad": 0.60},
        },
        "default_stage": "Vegetative",
        "max_revenue_inr_per_ha": 88000.0,
        "yield_stress_penalty": 0.75,
        "water_cost_inr_per_mm_ha": 15.0,
    },
    "Sugarcane": {
        "stages": {
            "Initial": {"kc": 0.45, "zr_mm": 350.0, "mad": 0.50},
            "Vegetative": {"kc": 1.05, "zr_mm": 750.0, "mad": 0.45},
            "Flowering": {"kc": 1.25, "zr_mm": 900.0, "mad": 0.40},
            "Maturity": {"kc": 0.75, "zr_mm": 900.0, "mad": 0.55},
        },
        "default_stage": "Vegetative",
        "max_revenue_inr_per_ha": 165000.0,
        "yield_stress_penalty": 0.85,
        "water_cost_inr_per_mm_ha": 18.0,
    },
    "Groundnut (Peanut)": {
        "stages": {
            "Initial": {"kc": 0.45, "zr_mm": 200.0, "mad": 0.45},
            "Vegetative": {"kc": 0.80, "zr_mm": 400.0, "mad": 0.45},
            "Flowering": {"kc": 1.05, "zr_mm": 500.0, "mad": 0.40},
            "Maturity": {"kc": 0.65, "zr_mm": 500.0, "mad": 0.55},
        },
        "default_stage": "Flowering",
        "max_revenue_inr_per_ha": 82000.0,
        "yield_stress_penalty": 0.80,
        "water_cost_inr_per_mm_ha": 15.0,
    },
    "Banana": {
        "stages": {
            "Initial": {"kc": 0.55, "zr_mm": 250.0, "mad": 0.35},
            "Vegetative": {"kc": 0.95, "zr_mm": 450.0, "mad": 0.35},
            "Flowering": {"kc": 1.15, "zr_mm": 550.0, "mad": 0.30},
            "Maturity": {"kc": 1.00, "zr_mm": 550.0, "mad": 0.35},
        },
        "default_stage": "Vegetative",
        "max_revenue_inr_per_ha": 210000.0,
        "yield_stress_penalty": 0.90,
        "water_cost_inr_per_mm_ha": 20.0,
    },
    "Chilli": {
        "stages": {
            "Initial": {"kc": 0.60, "zr_mm": 200.0, "mad": 0.35},
            "Vegetative": {"kc": 0.85, "zr_mm": 350.0, "mad": 0.35},
            "Flowering": {"kc": 1.05, "zr_mm": 400.0, "mad": 0.30},
            "Maturity": {"kc": 0.80, "zr_mm": 400.0, "mad": 0.40},
        },
        "default_stage": "Flowering",
        "max_revenue_inr_per_ha": 135000.0,
        "yield_stress_penalty": 0.90,
        "water_cost_inr_per_mm_ha": 18.0,
    },
    "Turmeric": {
        "stages": {
            "Initial": {"kc": 0.50, "zr_mm": 200.0, "mad": 0.35},
            "Vegetative": {"kc": 0.95, "zr_mm": 350.0, "mad": 0.35},
            "Flowering": {"kc": 1.10, "zr_mm": 350.0, "mad": 0.30},
            "Maturity": {"kc": 0.75, "zr_mm": 350.0, "mad": 0.45},
        },
        "default_stage": "Vegetative",
        "max_revenue_inr_per_ha": 175000.0,
        "yield_stress_penalty": 0.85,
        "water_cost_inr_per_mm_ha": 19.0,
    },
    "Finger Millet (Ragi)": {
        "stages": {
            "Initial": {"kc": 0.40, "zr_mm": 200.0, "mad": 0.55},
            "Vegetative": {"kc": 0.80, "zr_mm": 400.0, "mad": 0.55},
            "Flowering": {"kc": 1.00, "zr_mm": 450.0, "mad": 0.50},
            "Maturity": {"kc": 0.55, "zr_mm": 450.0, "mad": 0.65},
        },
        "default_stage": "Vegetative",
        "max_revenue_inr_per_ha": 58000.0,
        "yield_stress_penalty": 0.65,
        "water_cost_inr_per_mm_ha": 12.0,
    },
}


def get_soil_params(soil_type: str) -> Dict[str, float]:
    return SOIL_PARAMETERS.get(soil_type, SOIL_PARAMETERS["Clay Loam"])


def get_crop_stage_params(crop: str, stage: str) -> Dict[str, Any]:
    crop_cfg = CROP_PARAMETERS.get(crop, CROP_PARAMETERS["Paddy (Rice)"])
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
