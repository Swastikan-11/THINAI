import datetime
from sqlalchemy import (
    Column, String, Integer, Float, DateTime, ForeignKey, Text, JSON
)
from sqlalchemy.orm import relationship
from app.db.session import Base


class AgriZone(Base):
    __tablename__ = "zones"

    id = Column(String, primary_key=True, index=True)
    farm_id = Column(String, ForeignKey("farms.id", ondelete="CASCADE"), nullable=False, index=True)
    row_idx = Column(Integer, nullable=False)
    col_idx = Column(Integer, nullable=False)
    name = Column(String, nullable=False)
    geometry = Column(JSON, nullable=False)  # GeoJSON Polygon
    soil_type = Column(String, default="Clay Loam")
    crop = Column(String, default="Paddy (Rice)")
    stage = Column(String, default="Tillering Stage")
    area_ha = Column(Float, default=0.125)
    elevation_m = Column(Float, default=0.0)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    observations = relationship("AgriObservation", back_populates="zone", cascade="all, delete-orphan")


class AgriObservation(Base):
    __tablename__ = "observations"

    id = Column(String, primary_key=True, index=True)
    zone_id = Column(String, ForeignKey("zones.id", ondelete="CASCADE"), nullable=False, index=True)
    ts = Column(DateTime, default=datetime.datetime.utcnow, index=True)
    moisture = Column(Float, nullable=False)        # volumetric (0.0 - 0.6)
    temp = Column(Float, default=29.0)              # Celsius
    humidity = Column(Float, default=68.0)          # %
    nitrogen = Column(Float, default=42.0)          # kg/ha
    phosphorus = Column(Float, default=18.5)        # kg/ha
    potassium = Column(Float, default=145.0)        # kg/ha
    stress_index = Column(Float, default=0.0)       # [0, 1]
    source = Column(String, default="synthetic")    # synthetic | sensor | manual

    zone = relationship("AgriZone", back_populates="observations")


class AgriWeather(Base):
    __tablename__ = "weather"

    id = Column(String, primary_key=True, index=True)
    farm_id = Column(String, ForeignKey("farms.id", ondelete="CASCADE"), nullable=False, index=True)
    ts = Column(DateTime, nullable=False, index=True)
    precipitation_mm = Column(Float, default=0.0)
    et0_mm = Column(Float, default=4.5)
    tmin_c = Column(Float, default=22.0)
    tmax_c = Column(Float, default=32.0)
    humidity_pct = Column(Float, default=68.0)
    wind_kmh = Column(Float, default=10.0)
    source = Column(String, default="open-meteo")


class AgriScenario(Base):
    __tablename__ = "scenarios"

    id = Column(String, primary_key=True, index=True)
    farm_id = Column(String, ForeignKey("farms.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String, nullable=False)
    params_json = Column(JSON, nullable=False)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)


class AgriSimulationRun(Base):
    __tablename__ = "simulation_runs"

    id = Column(String, primary_key=True, index=True)
    scenario_id = Column(String, ForeignKey("scenarios.id", ondelete="CASCADE"), nullable=False, index=True)
    farm_id = Column(String, ForeignKey("farms.id", ondelete="CASCADE"), nullable=False, index=True)
    horizon_days = Column(Integer, default=7)
    trajectories_json = Column(JSON, nullable=False)
    expected_loss = Column(Float, default=0.0)
    cvar_alpha = Column(Float, default=0.9)
    cvar_loss = Column(Float, default=0.0)
    failure_prob = Column(Float, default=0.0)
    water_used_mm = Column(Float, default=0.0)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)


class AgriRecommendation(Base):
    __tablename__ = "agri_recommendations"

    id = Column(String, primary_key=True, index=True)
    farm_id = Column(String, ForeignKey("farms.id", ondelete="CASCADE"), nullable=False, index=True)
    scenario_id = Column(String, ForeignKey("scenarios.id", ondelete="SET NULL"), nullable=True)
    best_intervention = Column(String, nullable=False)
    objective_score = Column(Float, nullable=False)
    expected_loss = Column(Float, nullable=False)
    cvar_loss = Column(Float, nullable=False)
    water_used_mm = Column(Float, nullable=False)
    explanation = Column(Text, nullable=False)
    drivers_json = Column(JSON, nullable=False)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
