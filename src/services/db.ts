import Dexie, { Table } from "dexie";
import type { AgriTwinFarmV2 } from "./agriTwinGeometry";

export interface LocalProfile {
  id: string; // e.g. "profile-<userId>"
  userId: string;
  data: {
    name: string;
    phone?: string;
    email?: string;
    village: string;
    district: string;
    stateName: string;
    farmSize: string;
    soilType: string;
    primaryCrop: string;
    cropVariety: string;
    cropStage: string;
    sowingDate: string;
    irrigationType: string;
    farmingMethod: string;
    waterSource: string;
    mainCrops: string;
    language: string;
  };
  updatedAt: string;
  synced: boolean;
}

export interface LocalFarm {
  id: string;
  userId: string;
  name: string;
  totalAreaAcres: number;
  district: string;
  state: string;
  updatedAt: string;
  synced: boolean;
}

export interface LocalField {
  id: string;
  farmId: string;
  userId: string;
  name: string;
  areaAcres: number;
  soilType: string;
  currentCrop: string;
  cropVariety: string;
  cropStage: string;
  updatedAt: string;
  synced: boolean;
}

export interface SoilObservation {
  id: string;
  userId: string;
  fieldId: string;
  nitrogenKgPerAcre?: number;
  phosphorusKgPerAcre?: number;
  potassiumKgPerAcre?: number;
  soilPh?: number;
  organicCarbonPercent?: number;
  source: "Farmer Provided" | "Soil Health Card" | "Lab Report";
  recordedAt: string;
  synced: boolean;
}

export interface LocalFeedback {
  id: string;
  userId: string;
  recommendationId: string;
  actionTaken: "completed" | "modified" | "rejected";
  rating: number; // 1 to 5
  cropObservation: string;
  notes?: string;
  costSavedEstimate?: number;
  recordedAt: string;
  pendingSync: boolean;
  synced: boolean;
}

export interface LocalScan {
  id: string;
  userId: string;
  cropName: string;
  diseaseName: string;
  scientificName?: string;
  confidence: number;
  severity: "Low" | "Medium" | "High";
  isReliable: boolean;
  immediateAction?: string;
  preventionAdvice?: string;
  scannedAt: string;
  pendingSync: boolean;
  synced: boolean;
}

export interface CachedWeatherRecord {
  district: string;
  data: any;
  source: string;
  fetched_at: string;
  expires_at: string;
  data_version: string;
  location?: string;
  isOutdated: boolean;
}

export interface CachedMarketRecord {
  commodity: string;
  data: any;
  source: string;
  fetched_at: string;
  expires_at: string;
  data_version: string;
  location?: string;
  isLive: boolean;
}

export interface CachedRecommendationRecord {
  id: string;
  userId: string;
  fieldId: string;
  data: any;
  generatedAt: string;
  isOffline: boolean;
}

export interface CachedARFIAssessment {
  id: string;
  userId: string;
  fieldId: string;
  arfiScore: number;
  fragilityLevel: "STABLE" | "MODERATE" | "FRAGILE";
  components: any;
  evaluatedAt: string;
}

export interface CachedSchemeRecord {
  id: string;
  schemeName: string;
  category: string;
  targetCrops: string[];
  maxSubsidyPercent: number;
  maxSubsidyAmountRs: number;
  eligibilityDescription: string;
  requiredDocuments: string[];
  officialPortalUrl: string;
  lastVerifiedDate: string;
}

export interface FarmerVerdictRecord {
  id: string;
  userId: string;
  photoHash: string;
  predictedClass: string;
  calibratedConfidence: number;
  rawConfidence?: number;
  tier: "TIER_1_CONFIDENT" | "TIER_2_MODERATE" | "TIER_3_INCONCLUSIVE";
  verdict: "YES" | "NO" | "NOT_SURE";
  actualClassChoice?: string;
  model_version: string;
  timestamp: string;
  pendingSync: boolean;
  synced: boolean;
}

export interface LocalPlot {
  id: string;
  userId: string;
  farmId: string;
  name: string;
  areaAcres: number;
  soilType: string;
  currentCrop: string;
  cropVariety?: string;
  sowingDate?: string; // YYYY-MM-DD
  cropStage?: string;
  expectedHarvestDate?: string;
  status: "ACTIVE" | "FALLOW" | "HARVESTED";
  createdAt: string;
  updatedAt: string;
  synced: boolean;
}

export interface LocalSprayLog {
  id: string;
  userId: string;
  plotId: string;
  plotName: string;
  date: string; // YYYY-MM-DD
  sprayType: "PESTICIDE" | "FUNGICIDE" | "FERTILIZER" | "BIO_INPUT";
  productName: string;
  dosage: string;
  targetPestDisease?: string;
  operator?: string;
  weatherNotes?: string;
  notes?: string;
  createdAt: string;
  synced: boolean;
}

export interface LocalFarmExpense {
  id: string;
  userId: string;
  plotId?: string;
  plotName?: string;
  date: string; // YYYY-MM-DD
  category: "SEEDS" | "FERTILIZER" | "PESTICIDE" | "LABOR" | "MACHINERY" | "IRRIGATION" | "OTHER";
  amountRs: number;
  description: string;
  createdAt: string;
  synced: boolean;
}

export interface AgriTwinRunRecord {
  id: string;
  schemaVersion: number;
  userId: string;
  farmId: string;
  timestamp: string;
  scenarioInputs: any;
  userReadings: Array<{
    zoneId: string;
    value: number;
    unit: "% vol" | "cm below surface";
    timestamp: string;
  }>;
  bestIntervention: string;
  expectedLossInrHa: number;
  cvarLossInrHa: number;
  waterUsedMm: number;
  seed: number;
  nMonteCarlo: number;
  pendingSync: boolean;
  synced: boolean;
}

export interface SyncQueueItem {
  id?: number;
  userId: string;
  entity: "profile" | "farm" | "field" | "soil" | "feedback" | "scan" | "recommendation" | "post" | "verdict" | "plot" | "spray_log" | "expense" | "agri_twin_run";
  action: "create" | "update" | "delete";
  clientId: string;
  payload: any;
  timestamp: string;
  retryCount: number;
  status: "pending" | "syncing" | "failed";
}

export class ThinaiDatabase extends Dexie {
  profiles!: Table<LocalProfile, string>;
  farms!: Table<LocalFarm, string>;
  fields!: Table<LocalField, string>;
  plots!: Table<LocalPlot, string>;
  sprayLogs!: Table<LocalSprayLog, string>;
  farmExpenses!: Table<LocalFarmExpense, string>;
  soilObservations!: Table<SoilObservation, string>;
  feedbacks!: Table<LocalFeedback, string>;
  scans!: Table<LocalScan, string>;
  verdicts!: Table<FarmerVerdictRecord, string>;
  cachedWeather!: Table<CachedWeatherRecord, string>;
  cachedMarket!: Table<CachedMarketRecord, string>;
  cachedRecommendations!: Table<CachedRecommendationRecord, string>;
  cachedARFI!: Table<CachedARFIAssessment, string>;
  cachedSchemes!: Table<CachedSchemeRecord, string>;
  syncQueue!: Table<SyncQueueItem, number>;
  agriTwinRuns!: Table<AgriTwinRunRecord, string>;
  agriTwinFarmsV2!: Table<AgriTwinFarmV2, string>;

  constructor() {
    super("thinai_offline_db");
    this.version(3).stores({
      profiles: "id, userId, updatedAt",
      farms: "id, userId, district",
      fields: "id, farmId, userId",
      soilObservations: "id, userId, fieldId, recordedAt",
      feedbacks: "id, userId, recommendationId, pendingSync",
      scans: "id, userId, scannedAt, pendingSync",
      verdicts: "id, userId, predictedClass, verdict, timestamp, pendingSync",
      cachedWeather: "district, fetched_at, expires_at",
      cachedMarket: "commodity, fetched_at, expires_at",
      cachedRecommendations: "id, userId, fieldId, generatedAt",
      cachedARFI: "id, userId, fieldId, evaluatedAt",
      cachedSchemes: "id, category",
      syncQueue: "++id, userId, entity, clientId, timestamp, status"
    });
    this.version(4).stores({
      plots: "id, userId, farmId, currentCrop, sowingDate, updatedAt",
      sprayLogs: "id, userId, plotId, date, sprayType, createdAt",
      farmExpenses: "id, userId, plotId, date, category, createdAt"
    });
    this.version(5).stores({
      agriTwinRuns: "id, schemaVersion, userId, timestamp, synced"
    });
    this.version(6).stores({
      agriTwinFarmsV2: "id, schemaVersion, profileId, userId, isSample, updatedAt, synced"
    });
  }
}

export const db = new ThinaiDatabase();
