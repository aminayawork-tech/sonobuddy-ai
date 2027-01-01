import { getMockAnalysis, type AnalysisResult } from "./mock-analysis";

// The sample scan anyone can open without an account. The picture and its walkthrough ship with the
// app, so opening it costs nothing and never uses one of the free AI sessions.
export const SAMPLE_PROTOCOL_ID = "efast";
export const SAMPLE_IMAGE = "/samples/sample-ruq-efast.jpg";
export const SAMPLE_HREF = "/results?sample=1";

// Label spots measured on SAMPLE_IMAGE (% from left / top)
const LABEL_SPOTS: Record<string, { x: number; y: number }> = {
  liver: { x: 50, y: 22 },
  kidney: { x: 76, y: 58 },
  pouch: { x: 49, y: 60.5 },
};

export function getSampleAnalysis(): AnalysisResult {
  const a = getMockAnalysis(SAMPLE_PROTOCOL_ID);
  return {
    ...a,
    imageQualityNote: "Good depth and gain: the liver, the whole kidney and the space between them are all in view.",
    labels: a.labels.map((l) => ({ ...l, ...LABEL_SPOTS[l.id] })),
  };
}
