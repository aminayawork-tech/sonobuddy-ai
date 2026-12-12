// Models and test images for the admin model comparison (/admin/models).
// Prices are Anthropic's per-million-token list prices. Thinking tokens bill as output.

export type CompareModel = {
  id: string;
  name: string;
  note: string;
  inPerM: number;
  outPerM: number;
  effort?: "low" | "medium" | "high";
};

export const COMPARE_MODELS: CompareModel[] = [
  { id: "claude-opus-4-6", name: "Opus 4.6", note: "What the app uses today", inPerM: 5, outPerM: 25 },
  { id: "claude-opus-5-5", name: "Opus 5.5", note: "Newest Opus, effort medium", inPerM: 4, outPerM: 20, effort: "medium" },
  { id: "claude-sonnet-5-5", name: "Sonnet 5.5", note: "Mid-price, effort medium", inPerM: 2, outPerM: 10, effort: "medium" },
  { id: "claude-haiku-5-5", name: "Haiku 5.5", note: "Cheapest, effort medium", inPerM: 0.1, outPerM: 0.5, effort: "medium" },
];

export type CompareSample = {
  file: string;
  title: string;
  protocolId: string;
  /** Words a good answer should mention (case-insensitive); any one counts as a hit */
  keywords: string[];
};

// Real ultrasound images from the SonoBuddy pathology library, picked without the answer written on them
export const COMPARE_SAMPLES: CompareSample[] = [
  { file: "aortic-aneurysm.jpg", title: "Abdominal aortic aneurysm", protocolId: "aaa", keywords: ["aneurysm", "dilat", "AAA"] },
  { file: "dvt.jpg", title: "DVT in common femoral vein", protocolId: "dvt", keywords: ["thromb", "clot", "DVT", "non-compress", "noncompress"] },
  { file: "hepatic-steatosis.jpg", title: "Hepatic steatosis (fatty liver)", protocolId: "ruq", keywords: ["steatosis", "fatty", "echogenic liver", "increased echogenicity"] },
  { file: "acute-cholecystitis.jpg", title: "Acute cholecystitis", protocolId: "gallbladder", keywords: ["cholecystitis", "wall thicken", "gallstone", "stone"] },
  { file: "bakers-cyst.jpg", title: "Baker's cyst", protocolId: "soft-tissue", keywords: ["baker", "popliteal cyst", "cyst"] },
  { file: "hashimoto-thyroiditis.jpg", title: "Hashimoto thyroiditis", protocolId: "thyroid", keywords: ["hashimoto", "thyroiditis", "heterogeneous", "heterogenous"] },
  { file: "hydronephrosis.jpg", title: "Hydronephrosis", protocolId: "renal", keywords: ["hydronephrosis", "dilat", "pelvicaliectasis", "calyc"] },
  { file: "rotator-cuff-tear.jpg", title: "Rotator cuff tear", protocolId: "shoulder", keywords: ["tear", "supraspinatus", "defect"] },
  { file: "splenic-infarct.jpg", title: "Splenic infarct", protocolId: "abdominal-complete", keywords: ["infarct", "wedge", "hypoechoic"] },
  { file: "appendicitis.jpg", title: "Acute appendicitis", protocolId: "abdominal-complete", keywords: ["appendicitis", "appendix"] },
];
