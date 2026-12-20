import {
  runMonteCarloV2,
  optimizeStrategiesV2,
  ScenarioV2,
} from "../services/agriTwinSimV2";
import type { AgriTwinFarmV2 } from "../services/agriTwinGeometry";

export type AgriTwinV2WorkerRequest =
  | {
      id: number;
      type: "mc";
      farm: AgriTwinFarmV2;
      scenario: ScenarioV2;
      nScenarios: number;
      alpha: number;
      seed: number;
    }
  | {
      id: number;
      type: "optimize";
      farm: AgriTwinFarmV2;
      params: {
        horizonDays?: number;
        waterBudgetMm?: number;
        lambdaCvar?: number;
        muWater?: number;
        alpha?: number;
        rainMultiplier?: number;
        tempDeltaC?: number;
        nScenarios?: number;
        seed?: number;
      };
    };

self.onmessage = (e: MessageEvent<AgriTwinV2WorkerRequest>) => {
  const msg = e.data;
  if (msg.type === "mc") {
    const result = runMonteCarloV2(msg.farm, msg.scenario, msg.nScenarios, msg.alpha, msg.seed);
    self.postMessage({ id: msg.id, type: "mc", result });
  } else if (msg.type === "optimize") {
    const result = optimizeStrategiesV2(msg.farm, msg.params);
    self.postMessage({ id: msg.id, type: "optimize", result });
  }
};
