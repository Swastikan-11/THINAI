import React from "react";

interface AgriTwinHealthGaugeProps {
  /** 0..100 estimated field health index derived from avg moisture & stress */
  score: number;
  label: string;
  subtitle: string;
  provenance?: string;
}

export function AgriTwinHealthGauge({
  score,
  label,
  subtitle,
  provenance = "MODEL ESTIMATE",
}: AgriTwinHealthGaugeProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const radius = 58;
  const stroke = 11;
  const circumference = Math.PI * radius; // semicircle length
  const dashOffset = circumference * (1 - clamped / 100);

  const toneColor =
    clamped >= 70 ? "#1B4332" : clamped >= 45 ? "#B45309" : "#BE123C";
  const badgeCls =
    clamped >= 70
      ? "bg-[#E8F0E5] text-[#1B4332] border-[#1B4332]/20"
      : clamped >= 45
      ? "bg-amber-50 text-amber-900 border-amber-200"
      : "bg-rose-50 text-rose-800 border-rose-200";
  const statusWord =
    clamped >= 70 ? "Good" : clamped >= 45 ? "Watch" : "At Risk";

  return (
    <div className="bg-white rounded-3xl border border-[#1B4332]/12 p-4 shadow-xs flex flex-col items-center">
      <div className="w-full flex items-center justify-between gap-2 mb-1">
        <span className="text-sm font-bold text-[#1B4332]">{label}</span>
        <span className={`text-sm font-bold px-2.5 py-0.5 rounded-full border ${badgeCls}`}>
          {statusWord}
        </span>
      </div>

      <div className="relative w-40 h-24 flex items-end justify-center">
        <svg viewBox="0 0 140 82" className="w-full h-full overflow-visible" role="img" aria-label={`${label}: ${clamped}%`}>
          <path
            d={`M ${70 - radius} 70 A ${radius} ${radius} 0 0 1 ${70 + radius} 70`}
            fill="none"
            stroke="#E5EAE2"
            strokeWidth={stroke}
            strokeLinecap="round"
          />
          <path
            d={`M ${70 - radius} 70 A ${radius} ${radius} 0 0 1 ${70 + radius} 70`}
            fill="none"
            stroke={toneColor}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{ transition: "stroke-dashoffset 0.5s ease" }}
          />
        </svg>
        <div className="absolute bottom-1 text-center">
          <div className="text-2xl font-extrabold text-[#14291E] leading-none">
            {clamped}%
          </div>
          <div className="text-sm text-[#4A6355] font-medium mt-0.5">{subtitle}</div>
        </div>
      </div>

      <span className="text-sm font-semibold text-[#52796F] mt-2">
        {provenance}
      </span>
    </div>
  );
}
