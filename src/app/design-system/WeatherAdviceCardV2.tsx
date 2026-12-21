import React from "react";
import { CloudRain, Wind, Droplets } from "lucide-react";
import { DsCard, DsChip } from "./components";
import type { WeatherData } from "../../services/weatherService";

export function WeatherAdviceCardV2({
  weather,
  language,
}: {
  weather: WeatherData | null;
  language: string;
}) {
  const isTa = language === "Tamil";
  const isUr = language === "Urdu";

  const temp = weather?.isAvailable ? `${Math.round(weather.temperature)}°C` : "—";
  const rainProb = weather?.isAvailable ? `${Math.round(weather.rainProbability)}%` : "—";
  const rainMm = weather?.isAvailable ? `${Number(weather.rainfallMmExpected || 0).toFixed(1)} mm` : "—";
  const wind = weather?.isAvailable ? `${Math.round(weather.windSpeed)} km/h` : "—";
  const holdSpray = Boolean(
    weather?.isAvailable && (weather.rainProbability >= 40 || weather.windSpeed >= 15)
  );

  return (
    <DsCard>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-extrabold">
          {isTa ? "வானிலை & தெளிப்பு ஆலோசனை" : isUr ? "موسم اور اسپرے مشورہ" : "Weather & Spray Advice"}
        </h2>
        <DsChip tone={holdSpray ? "warning" : weather?.isAvailable ? "success" : "info"}>
          {holdSpray
            ? isTa ? "காத்திருக்கவும்" : "HOLD"
            : weather?.isAvailable
            ? isTa ? "சரி" : "CHECK"
            : isTa ? "இல்லை" : "NO DATA"}
        </DsChip>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center pt-1">
        <div className="space-y-0.5">
          <div className="text-xl font-black">{temp}</div>
          <div className="text-sm" style={{ color: "var(--ds-ink-muted)" }}>
            {isTa ? "வெப்பம்" : "Temp"}
          </div>
        </div>
        <div className="space-y-0.5">
          <div className="text-base font-extrabold flex items-center justify-center gap-1">
            <CloudRain size={16} />
            {rainProb}
          </div>
          <div className="text-sm" style={{ color: "var(--ds-ink-muted)" }}>
            {rainMm}
          </div>
        </div>
        <div className="space-y-0.5">
          <div className="text-base font-extrabold flex items-center justify-center gap-1">
            <Wind size={16} />
            {wind}
          </div>
          <div className="text-sm" style={{ color: "var(--ds-ink-muted)" }}>
            {isTa ? "காற்று" : "Wind"}
          </div>
        </div>
      </div>

      <div className="flex items-start gap-2 text-sm pt-1" style={{ color: "var(--ds-ink-muted)" }}>
        <Droplets size={16} className="shrink-0 mt-0.5" style={{ color: "var(--ds-primary)" }} />
        <span>
          {holdSpray
            ? isTa
              ? "மழை அல்லது காற்று அதிகமாக உள்ளது. தெளிப்பதை தள்ளி வைக்கவும்."
              : "Rain chance or wind is elevated. Hold spraying until conditions settle."
            : isTa
            ? "வானிலை முன்னறிவிப்பை சரிபார்த்து செயல்படவும். மருந்து அளவுக்கு வேளாண் அலுவலரை அணுகவும்."
            : "Check field leaf dryness before any action. Ask your extension officer for product/dose advice."}
        </span>
      </div>
    </DsCard>
  );
}
