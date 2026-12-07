import { runMonteCarloRisk, McZoneInput, McScenarioInput } from "../services/agriTwinMcEngine";

export interface McWorkerRequest {
  id: number;
  zones: McZoneInput[];
  scenario: McScenarioInput;
  nMc: number;
  alpha: number;
  seed: number;
}

self.onmessage = (e: MessageEvent<McWorkerRequest>) => {
  const { id, zones, scenario, nMc, alpha, seed } = e.data;
  const result = runMonteCarloRisk(zones, scenario, nMc, alpha, seed);
  self.postMessage({ id, result });
};
