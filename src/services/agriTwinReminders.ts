/**
 * Offline Local Irrigation Reminders & Consented Extension Officer Sharing.
 * Uses Capacitor LocalNotifications when running on native Android/iOS,
 * and falls back to offline Dexie/localStorage reminder scheduling on web.
 */

import { Capacitor } from "@capacitor/core";
import { db } from "./db";
import { OptimizeResponse } from "./agriTwinService";
import { guardChemicalAdvice } from "./chemicalSafetyGuard";

export interface ScheduledIrrigationReminder {
  id: number;
  title: string;
  body: string;
  scheduledAt: string;
  channel: "capacitor-local-notifications" | "web-offline-schedule";
}

export async function scheduleIrrigationReminder(params: {
  strategyName: string;
  waterMm: number;
  delayDays: number;
  language?: string;
}): Promise<ScheduledIrrigationReminder> {
  const isTa = params.language === "Tamil";
  const targetDate = new Date();
  targetDate.setDate(targetDate.getDate() + Math.max(1, params.delayDays || 1));
  targetDate.setHours(7, 0, 0, 0);

  const id = Math.floor((Date.now() % 1_000_000) + 100);
  const title = isTa ? "THINAI பாசன நினைவூட்டல்" : "THINAI Irrigation Reminder";
  const rawBody = isTa
    ? `நாளை காலை ${Math.round(params.waterMm)} மி.மீ பாசனம் (${params.strategyName}).`
    : `Irrigate tomorrow morning: ${Math.round(params.waterMm)} mm (${params.strategyName}).`;
  const body = guardChemicalAdvice(rawBody, { language: params.language });

  let channel: ScheduledIrrigationReminder["channel"] = "web-offline-schedule";

  try {
    const capPlugins = (globalThis as any)?.Capacitor?.Plugins;
    if (Capacitor.isNativePlatform() && capPlugins?.LocalNotifications) {
      await capPlugins.LocalNotifications.requestPermissions?.();
      await capPlugins.LocalNotifications.schedule({
        notifications: [
          {
            id,
            title,
            body,
            schedule: { at: targetDate },
          },
        ],
      });
      channel = "capacitor-local-notifications";
    }
  } catch {
    // Fallback to offline schedule record
  }

  const reminder: ScheduledIrrigationReminder = {
    id,
    title,
    body,
    scheduledAt: targetDate.toISOString(),
    channel,
  };

  try {
    if (typeof localStorage !== "undefined") {
      const existing = JSON.parse(localStorage.getItem("thinai_agri_reminders") || "[]");
      existing.unshift(reminder);
      localStorage.setItem("thinai_agri_reminders", JSON.stringify(existing.slice(0, 10)));
    }
  } catch {
    // Non-fatal
  }

  return reminder;
}

export interface OfficerSharePayload {
  shareId: string;
  consentGranted: true;
  consentedAt: string;
  farmId: string;
  scenarioName: string;
  recommendedPlan: string;
  waterUsedMm: number;
  expectedLossInrHa: number;
  cvarLossInrHa: number;
}

export async function shareScenarioWithOfficer(params: {
  consentGranted: boolean;
  farmId: string;
  scenarioName: string;
  optResult: OptimizeResponse;
}): Promise<OfficerSharePayload> {
  if (!params.consentGranted) {
    throw new Error("Explicit farmer consent is required before sharing with an extension officer.");
  }

  const ts = new Date().toISOString();
  const shareId = `officer-share-${Date.now()}`;
  const best = params.optResult.best_intervention;

  const payload: OfficerSharePayload = {
    shareId,
    consentGranted: true,
    consentedAt: ts,
    farmId: params.farmId,
    scenarioName: params.scenarioName,
    recommendedPlan: best.name,
    waterUsedMm: best.water_used_mm,
    expectedLossInrHa: best.expected_loss_inr_ha,
    cvarLossInrHa: best.cvar_loss_inr_ha,
  };

  try {
    await db.syncQueue.add({
      userId: "local_farmer",
      entity: "agri_twin_run",
      action: "create",
      clientId: shareId,
      payload,
      timestamp: ts,
      retryCount: 0,
      status: "pending",
    });
  } catch {
    // Graceful fallback if IndexedDB is unavailable
  }

  return payload;
}
