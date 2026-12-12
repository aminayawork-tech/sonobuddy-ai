import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { getProtocolById } from "@/lib/protocols";
import { buildAnalyzePrompts } from "@/lib/analyzePrompt";
import { COMPARE_MODELS } from "@/lib/modelCompare";

// Admin-only: runs one test image through one model with the app's real scan prompt, so models can be
// compared side by side on /admin/models. Uses the server's ANTHROPIC_API_KEY; the key never leaves Vercel.
export const maxDuration = 300;

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export async function POST(req: NextRequest) {
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { data: isAdmin, error: adminErr } = await supabase.rpc("is_admin");
  if (adminErr) {
    return NextResponse.json({ error: "Run supabase/migrations/007_analytics.sql and add yourself to admins first." }, { status: 403 });
  }
  if (!isAdmin) return NextResponse.json({ error: "Admins only." }, { status: 403 });

  const { imageBase64, mediaType, protocolId, model } = await req.json();
  const spec = COMPARE_MODELS.find((m) => m.id === model);
  const protocol = getProtocolById(protocolId);
  if (!spec || !protocol || !imageBase64) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const { systemPrompt, analysisPrompt } = buildAnalyzePrompts(protocolId, protocol, true);
  const started = Date.now();
  try {
    const response = await client.messages.create({
      model: spec.id,
      max_tokens: spec.effort ? 16000 : 8000,
      system: systemPrompt,
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mediaType, data: imageBase64 } },
          { type: "text", text: analysisPrompt },
        ],
      }],
      ...(spec.effort ? { output_config: { effort: spec.effort } } : {}),
    });
    const ms = Date.now() - started;
    const inTok = response.usage.input_tokens;
    const outTok = response.usage.output_tokens;
    const costUsd = (inTok * spec.inPerM + outTok * spec.outPerM) / 1_000_000;
    const base = { model: spec.id, ms, inputTokens: inTok, outputTokens: outTok, costUsd, stopReason: response.stop_reason };

    if (response.stop_reason === "refusal") {
      return NextResponse.json({ ...base, error: "The model declined this image (refusal)." });
    }
    const textBlock = response.content.find((b): b is Anthropic.TextBlock => b.type === "text");
    if (!textBlock) return NextResponse.json({ ...base, error: "No text in the response." });
    const raw = textBlock.text.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```\s*$/i, "").trim();
    try {
      return NextResponse.json({ ...base, analysis: JSON.parse(raw) });
    } catch {
      // The app would show an error for this scan, so it counts against the model
      return NextResponse.json({ ...base, error: "Response was not valid JSON (the app would fail this scan).", rawText: raw.slice(0, 1500) });
    }
  } catch (err) {
    return NextResponse.json({ model: spec.id, ms: Date.now() - started, error: err instanceof Error ? err.message : "Request failed" });
  }
}
