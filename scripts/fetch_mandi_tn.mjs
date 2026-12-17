import fs from "node:fs";
import path from "node:path";

const API_KEY = (process.env.DATA_GOV_IN_API_KEY || "").trim();
if (!API_KEY) {
  console.error("Missing DATA_GOV_IN_API_KEY environment variable.");
  process.exit(1);
}

const COMMODITIES = [
  { id: "paddy", agmarknetName: "Paddy(Dhan)(Common)" },
  { id: "tomato", agmarknetName: "Tomato" },
  { id: "chilli", agmarknetName: "Chilli Red" },
  { id: "cotton", agmarknetName: "Cotton" },
  { id: "maize", agmarknetName: "Maize" },
];

const records = [];
for (const c of COMMODITIES) {
  const url =
    `https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070` +
    `?api-key=${encodeURIComponent(API_KEY)}&format=json` +
    `&filters%5Bstate%5D=${encodeURIComponent("Tamil Nadu")}` +
    `&filters%5Bcommodity%5D=${encodeURIComponent(c.agmarknetName)}&limit=50`;
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) {
    console.warn(`Warning: ${c.id} returned HTTP ${res.status}`);
    continue;
  }
  const json = await res.json();
  if (Array.isArray(json.records)) {
    for (const r of json.records) {
      records.push({
        commodity_id: c.id,
        commodity: r.commodity || c.agmarknetName,
        variety: r.variety || "Local FAQ",
        market: r.market || "",
        district: r.district || "",
        state: r.state || "Tamil Nadu",
        modal_price: Number(r.modal_price) || 0,
        min_price: Number(r.min_price) || 0,
        max_price: Number(r.max_price) || 0,
        arrival_date: r.arrival_date || "",
      });
    }
  }
}

const outPath = path.resolve(process.cwd(), "public/data/mandi_tn.json");
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(
  outPath,
  JSON.stringify(
    {
      fetchedAt: new Date().toISOString(),
      source: "Data sourced from Open Government Data (OGD) Platform India - data.gov.in",
      license: "Government Open Data License - India (GODL)",
      records,
    },
    null,
    2
  ) + "\n",
  "utf8"
);
console.log(`Wrote ${records.length} Tamil Nadu mandi records to public/data/mandi_tn.json`);
