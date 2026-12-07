"""
Spatial Water-Balance Physics Engine, Open-Meteo Weather Ingestion, and Farm Seeder.
"""

import datetime
import math
import uuid
from typing import Dict, Any, List, Optional, Tuple
import httpx
from sqlalchemy.orm import Session

from app.core.agri_params import (
    get_soil_params,
    get_crop_stage_params,
    compute_theta_crit,
    PADDY_PONDING_DEFAULTS,
)
from app.core.logging import logger
from app.models import Farm
from app.models.agri_twin import AgriZone, AgriObservation, AgriWeather


def compute_stress_index(
    theta: float,
    soil_type: str,
    crop: str,
    stage: str,
) -> float:
    """
    Computes crop water stress index in [0.0, 1.0]:
      stress = max(0, (theta_crit - theta) / (theta_crit - theta_wp))
    """
    soil = get_soil_params(soil_type)
    crop_cfg = get_crop_stage_params(crop, stage)
    theta_wp = soil["theta_wp"]
    theta_fc = soil["theta_fc"]
    theta_crit = compute_theta_crit(theta_wp, theta_fc, crop_cfg["mad"])

    denom = max(1e-6, theta_crit - theta_wp)
    raw = (theta_crit - theta) / denom
    return round(float(min(1.0, max(0.0, raw))), 4)


def step_paddy_ponded_balance(
    water_level_mm: float,
    precip_mm: float,
    irrigation_mm: float,
    et0_mm: float,
    soil_type: str,
    crop: str,
    stage: str,
) -> Tuple[float, float, Dict[str, float]]:
    """
    Ponded water balance for Paddy (Rice):
      h[t+1] = h[t] + P + I - ETc - Percolation - BundOverflow
    where h > 0 is standing ponded depth (mm), and h <= 0 is depth below surface (mm).
    Maps h[t+1] to equivalent volumetric moisture theta for compatibility.
    """
    soil = get_soil_params(soil_type)
    crop_cfg = get_crop_stage_params(crop, stage)
    theta_wp = soil["theta_wp"]
    theta_fc = soil["theta_fc"]
    perc_rate = float(soil.get("puddled_percolation_mm_day", 3.0))
    max_bund = PADDY_PONDING_DEFAULTS["max_bund_height_mm"]
    min_depth = PADDY_PONDING_DEFAULTS["root_zone_depletion_max_mm"]
    awd_thresh = PADDY_PONDING_DEFAULTS["awd_safe_threshold_mm"]

    kc = float(crop_cfg["kc"])
    et_c = kc * max(0.0, et0_mm)

    # Percolation is full when ponded (h > 0), tapering to 0 as water table drops below -150mm
    perc_scale = 1.0 if water_level_mm > 0 else max(0.0, 1.0 + water_level_mm / abs(awd_thresh))
    percolation = perc_rate * perc_scale

    h_tentative = water_level_mm + precip_mm + irrigation_mm - et_c - percolation
    overflow = max(0.0, h_tentative - max_bund)
    h_next = float(min(max_bund, max(min_depth, h_tentative - overflow)))

    # Map water level (mm) -> volumetric theta in [theta_wp, theta_fc]
    if h_next >= 0.0:
        theta_next = theta_fc
        stress = 0.0
    elif h_next >= awd_thresh:
        # Within Safe AWD window (0 to -15 cm): gentle stress up to 0.12
        frac = abs(h_next) / abs(awd_thresh)
        theta_next = theta_fc - 0.35 * (theta_fc - theta_wp) * frac
        stress = round(0.12 * frac, 4)
    else:
        # Below -15 cm threshold: rapid stress escalation toward 1.0 at -25 cm
        over_frac = min(1.0, (abs(h_next) - abs(awd_thresh)) / max(1.0, abs(min_depth) - abs(awd_thresh)))
        theta_next = theta_fc - (0.35 + 0.65 * over_frac) * (theta_fc - theta_wp)
        stress = round(min(1.0, 0.12 + 0.88 * over_frac), 4)

    return round(h_next, 2), round(float(theta_next), 4), {
        "et_c_mm": round(et_c, 3),
        "runoff_mm": round(overflow, 3),
        "deep_percolation_mm": round(percolation, 3),
        "water_level_mm": round(h_next, 2),
        "stress_index": stress,
    }


def step_water_balance(
    theta_t: float,
    precip_mm: float,
    irrigation_mm: float,
    et0_mm: float,
    soil_type: str,
    crop: str,
    stage: str,
) -> Tuple[float, Dict[str, float]]:
    """
    Daily soil water balance per zone:
    - Uses ponded water balance for Paddy (Rice).
    - Uses root-zone volumetric water balance for upland crops.
    """
    if "paddy" in crop.lower() or "rice" in crop.lower():
        soil = get_soil_params(soil_type)
        theta_wp = soil["theta_wp"]
        theta_fc = soil["theta_fc"]
        awd_thresh = PADDY_PONDING_DEFAULTS["awd_safe_threshold_mm"]
        min_depth = PADDY_PONDING_DEFAULTS["root_zone_depletion_max_mm"]
        # Invert theta_t -> approximate water_level_mm
        if theta_t >= theta_fc - 1e-4:
            h_t = 20.0
        else:
            def_frac = max(0.0, min(1.0, (theta_fc - theta_t) / max(1e-6, theta_fc - theta_wp)))
            if def_frac <= 0.35:
                h_t = -(def_frac / 0.35) * abs(awd_thresh)
            else:
                h_t = -(abs(awd_thresh) + ((def_frac - 0.35) / 0.65) * (abs(min_depth) - abs(awd_thresh)))
        _, theta_next, info = step_paddy_ponded_balance(h_t, precip_mm, irrigation_mm, et0_mm, soil_type, crop, stage)
        return theta_next, info

    soil = get_soil_params(soil_type)
    crop_cfg = get_crop_stage_params(crop, stage)

    theta_wp = soil["theta_wp"]
    theta_fc = soil["theta_fc"]
    drainage_coeff = soil["drainage_coeff"]
    runoff_thresh = soil["runoff_threshold_mm"]

    kc = float(crop_cfg["kc"])
    zr = float(crop_cfg["zr_mm"])

    et_c = kc * max(0.0, et0_mm)

    # Surface runoff if daily rainfall exceeds soil infiltration threshold
    runoff = max(0.0, precip_mm - runoff_thresh) * 0.45

    # Tentative moisture before percolation
    net_water_mm = precip_mm + irrigation_mm - et_c - runoff
    theta_tentative = theta_t + (net_water_mm / zr)

    # Deep percolation when moisture exceeds field capacity
    deep_perc_mm = 0.0
    if theta_tentative > theta_fc:
        excess_mm = (theta_tentative - theta_fc) * zr
        deep_perc_mm = excess_mm * drainage_coeff
        theta_tentative -= deep_perc_mm / zr

    theta_next = float(min(theta_fc, max(theta_wp, theta_tentative)))
    stress = compute_stress_index(theta_next, soil_type, crop, stage)

    return theta_next, {
        "et_c_mm": round(et_c, 3),
        "runoff_mm": round(runoff, 3),
        "deep_percolation_mm": round(deep_perc_mm, 3),
        "stress_index": stress,
    }


def _build_zone_geojson(
    base_lat: float,
    base_lon: float,
    row_idx: int,
    col_idx: int,
    cell_deg: float = 0.00035,
) -> Dict[str, Any]:
    lat0 = base_lat + row_idx * cell_deg
    lon0 = base_lon + col_idx * cell_deg
    lat1 = lat0 + cell_deg
    lon1 = lon0 + cell_deg
    return {
        "type": "Polygon",
        "coordinates": [[
            [round(lon0, 6), round(lat0, 6)],
            [round(lon1, 6), round(lat0, 6)],
            [round(lon1, 6), round(lat1, 6)],
            [round(lon0, 6), round(lat1, 6)],
            [round(lon0, 6), round(lat0, 6)],
        ]],
    }


def ensure_demo_farm_seeded(
    db: Session,
    user_id: str = "dev-farmer-test-uid",
    grid_rows: int = 4,
    grid_cols: int = 4,
) -> Farm:
    """
    Ensures a demo 4x4 Paddy (Rice) farm with GeoJSON zones, observations,
    and 14 days of weather exists in the database so the Digital Twin works
    with zero physical sensors.
    """
    farm = db.query(Farm).first()
    if not farm:
        farm = Farm(
            id="farm-thinai-twin-01",
            user_id=user_id,
            name="Coimbatore Precision Paddy Twin",
            total_area_acres=4.94,  # ~2.0 ha
            district="Coimbatore",
            state="Tamil Nadu",
            ownership_type="Owned",
        )
        db.add(farm)
        db.commit()
        db.refresh(farm)

    existing_zones = db.query(AgriZone).filter(AgriZone.farm_id == farm.id).all()
    if not existing_zones:
        base_lat, base_lon = 11.0168, 76.9558
        soil_pattern = ["Clay Loam", "Clay Loam", "Alluvial", "Sandy Loam"]
        now = datetime.datetime.utcnow()

        for r in range(grid_rows):
            for c in range(grid_cols):
                zone_id = f"zone-{r}-{c}"
                soil_type = soil_pattern[(r + c) % len(soil_pattern)]
                soil_p = get_soil_params(soil_type)
                # Spatial moisture gradient: upper-right drier, lower-left wetter
                gradient = 0.05 * (1.0 - (r + c) / max(1, grid_rows + grid_cols - 2))
                init_moisture = round(
                    min(soil_p["theta_fc"], max(soil_p["theta_wp"] + 0.03, soil_p["theta_wp"] + 0.08 + gradient)),
                    4,
                )
                elevation = round(0.4 * r + 0.25 * c, 2)
                crop = "Paddy (Rice)"
                stage = "Tillering Stage"

                zone = AgriZone(
                    id=zone_id,
                    farm_id=farm.id,
                    row_idx=r,
                    col_idx=c,
                    name=f"Zone R{r+1}-C{c+1}",
                    geometry=_build_zone_geojson(base_lat, base_lon, r, c),
                    soil_type=soil_type,
                    crop=crop,
                    stage=stage,
                    area_ha=0.125,
                    elevation_m=elevation,
                )
                db.add(zone)

                stress = compute_stress_index(init_moisture, soil_type, crop, stage)
                obs = AgriObservation(
                    id=f"obs-init-{r}-{c}",
                    zone_id=zone_id,
                    ts=now,
                    moisture=init_moisture,
                    temp=29.5 + 0.3 * r,
                    humidity=67.0 - 1.2 * c,
                    nitrogen=40.0 + 3.0 * ((r + 1) % 3),
                    phosphorus=18.0 + 1.5 * (c % 2),
                    potassium=142.0 + 4.0 * (r % 2),
                    stress_index=stress,
                    source="synthetic",
                )
                db.add(obs)

        db.commit()

    existing_weather = db.query(AgriWeather).filter(AgriWeather.farm_id == farm.id).count()
    if existing_weather == 0:
        _seed_synthetic_weather(db, farm.id, days=14)

    return farm


def _seed_synthetic_weather(db: Session, farm_id: str, days: int = 14) -> List[AgriWeather]:
    now = datetime.datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    records: List[AgriWeather] = []
    for offset in range(-7, days - 7):
        day_ts = now + datetime.timedelta(days=offset)
        # Deterministic realistic Coimbatore dry/humid pattern
        precip = 14.0 if offset in (-4, 3) else (4.2 if offset in (-1, 5) else 0.0)
        et0 = round(4.4 + 0.6 * math.sin(offset * 0.7), 2)
        tmin = round(22.5 + 0.8 * math.cos(offset * 0.5), 1)
        tmax = round(32.0 + 1.2 * math.sin(offset * 0.4), 1)
        w = AgriWeather(
            id=f"wx-{farm_id}-{day_ts.strftime('%Y%m%d')}",
            farm_id=farm_id,
            ts=day_ts,
            precipitation_mm=precip,
            et0_mm=et0,
            tmin_c=tmin,
            tmax_c=tmax,
            humidity_pct=68.0 if precip == 0 else 82.0,
            wind_kmh=11.0,
            source="synthetic-seed",
        )
        db.add(w)
        records.append(w)
    db.commit()
    return records


async def fetch_and_store_open_meteo(
    db: Session,
    farm_id: str,
    latitude: float = 11.0168,
    longitude: float = 76.9558,
    past_days: int = 7,
    forecast_days: int = 7,
) -> Tuple[List[AgriWeather], bool]:
    """
    Fetches daily precipitation, ET0 (FAO Penman-Monteith), Tmin, Tmax from Open-Meteo
    and caches them in `weather`. Falls back gracefully to cached DB records if offline.
    Returns (records, is_cached_fallback).
    """
    url = (
        "https://api.open-meteo.com/v1/forecast"
        f"?latitude={latitude}&longitude={longitude}"
        "&daily=precipitation_sum,et0_fao_evapotranspiration,temperature_2m_min,temperature_2m_max,relative_humidity_2m_mean,wind_speed_10m_max"
        f"&past_days={past_days}&forecast_days={forecast_days}&timezone=auto"
    )
    try:
        async with httpx.AsyncClient(timeout=6.0) as client:
            resp = await client.get(url)
            resp.raise_for_status()
            data = resp.json()

        daily = data.get("daily", {})
        dates = daily.get("time", [])
        precips = daily.get("precipitation_sum", [])
        et0s = daily.get("et0_fao_evapotranspiration", [])
        tmins = daily.get("temperature_2m_min", [])
        tmaxs = daily.get("temperature_2m_max", [])
        hums = daily.get("relative_humidity_2m_mean", [])
        winds = daily.get("wind_speed_10m_max", [])

        stored: List[AgriWeather] = []
        for idx, d_str in enumerate(dates):
            day_ts = datetime.datetime.strptime(d_str, "%Y-%m-%d")
            rec_id = f"wx-{farm_id}-{d_str.replace('-', '')}"
            existing = db.query(AgriWeather).filter(AgriWeather.id == rec_id).first()
            p_val = float(precips[idx] or 0.0) if idx < len(precips) else 0.0
            e_val = float(et0s[idx] or 4.5) if idx < len(et0s) else 4.5
            tmin_val = float(tmins[idx] or 22.0) if idx < len(tmins) else 22.0
            tmax_val = float(tmaxs[idx] or 32.0) if idx < len(tmaxs) else 32.0
            hum_val = float(hums[idx] or 68.0) if idx < len(hums) else 68.0
            wind_val = float(winds[idx] or 10.0) if idx < len(winds) else 10.0

            if existing:
                existing.precipitation_mm = p_val
                existing.et0_mm = e_val
                existing.tmin_c = tmin_val
                existing.tmax_c = tmax_val
                existing.humidity_pct = hum_val
                existing.wind_kmh = wind_val
                existing.source = "open-meteo"
                stored.append(existing)
            else:
                w = AgriWeather(
                    id=rec_id,
                    farm_id=farm_id,
                    ts=day_ts,
                    precipitation_mm=p_val,
                    et0_mm=e_val,
                    tmin_c=tmin_val,
                    tmax_c=tmax_val,
                    humidity_pct=hum_val,
                    wind_kmh=wind_val,
                    source="open-meteo",
                )
                db.add(w)
                stored.append(w)

        db.commit()
        return stored, False
    except Exception as exc:
        logger.warning(f"Open-Meteo fetch failed, using cached weather: {exc}")
        cached = (
            db.query(AgriWeather)
            .filter(AgriWeather.farm_id == farm_id)
            .order_by(AgriWeather.ts.asc())
            .all()
        )
        if not cached:
            cached = _seed_synthetic_weather(db, farm_id, days=14)
        return cached, True
