import datetime
from typing import Dict, Any, List

# Standard APMC reference benchmark prices across major Indian commodity hubs
BENCHMARK_MARKET_DATA = {
    "Paddy (Rice)": {
        "commodity": "Paddy (Ponni / Common)",
        "market": "Coimbatore APMC Mandi",
        "district": "Coimbatore",
        "state": "Tamil Nadu",
        "modal_price": 2840.0,
        "msp_benchmark": 2183.0,
        "min_price": 2750.0,
        "max_price": 2920.0,
        "weekly_trend_percent": 2.4,
        "recommendation_signal": "HOLD — Upward Price Momentum",
        "source": "APMC Mandi Feed",
        "is_benchmark": True,
        "status_label": "Reference Benchmark (Historical APMC Feed)"
    },
    "Wheat": {
        "commodity": "Wheat (Dara / Sharbati)",
        "market": "Khanna Mandi",
        "district": "Ludhiana",
        "state": "Punjab",
        "modal_price": 2275.0,
        "msp_benchmark": 2275.0,
        "min_price": 2200.0,
        "max_price": 2350.0,
        "weekly_trend_percent": 0.5,
        "recommendation_signal": "HOLD / STEADY",
        "source": "APMC Mandi Feed",
        "is_benchmark": True,
        "status_label": "Reference Benchmark (Historical APMC Feed)"
    },
    "Tomato": {
        "commodity": "Tomato (Hybrid)",
        "market": "Otta-chathiram Market",
        "district": "Dindigul",
        "state": "Tamil Nadu",
        "modal_price": 1850.0,
        "msp_benchmark": 1400.0,
        "min_price": 1600.0,
        "max_price": 2100.0,
        "weekly_trend_percent": -3.5,
        "recommendation_signal": "SELL NOW — High Volatility",
        "source": "APMC Mandi Feed",
        "is_benchmark": True,
        "status_label": "Reference Benchmark (Historical APMC Feed)"
    },
    "Maize": {
        "commodity": "Maize (Yellow)",
        "market": "Davanagere Mandi",
        "district": "Davanagere",
        "state": "Karnataka",
        "modal_price": 2120.0,
        "msp_benchmark": 2090.0,
        "min_price": 2050.0,
        "max_price": 2180.0,
        "weekly_trend_percent": 1.2,
        "recommendation_signal": "HOLD Buffer Stock",
        "source": "APMC Mandi Feed",
        "is_benchmark": True,
        "status_label": "Reference Benchmark (Historical APMC Feed)"
    }
}

def get_market_price_record(commodity: str = "Paddy (Rice)") -> Dict[str, Any]:
    matched = None
    for k, v in BENCHMARK_MARKET_DATA.items():
        if k.lower() in commodity.lower() or commodity.lower() in k.lower():
            matched = v
            break

    if not matched:
        return {
            "commodity": commodity,
            "market": "APMC Benchmark Unavailable",
            "district": "All India",
            "state": "India",
            "modal_price": None,
            "msp_benchmark": None,
            "min_price": None,
            "max_price": None,
            "weekly_trend_percent": None,
            "recommendation_signal": "PRICE_UNAVAILABLE — No benchmark feed for this crop",
            "source": "APMC Mandi Feed",
            "is_benchmark": False,
            "is_available": False,
            "status_label": f"Benchmark unavailable for {commodity}",
            "date": datetime.date.today().isoformat(),
            "last_updated": datetime.datetime.now(datetime.timezone.utc).isoformat()
        }

    return {
        **matched,
        "is_available": True,
        "date": datetime.date.today().isoformat(),
        "last_updated": datetime.datetime.now(datetime.timezone.utc).isoformat()
    }

def get_all_market_prices() -> List[Dict[str, Any]]:
    today = datetime.date.today().isoformat()
    now = datetime.datetime.utcnow().isoformat()
    return [
        {**v, "date": today, "last_updated": now}
        for v in BENCHMARK_MARKET_DATA.values()
    ]

