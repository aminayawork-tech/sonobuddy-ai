import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { getProtocolById } from "@/lib/protocols";
import { buildAnalyzePrompts } from "@/lib/analyzePrompt";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// Auth + scan-limits are only enforced when Supabase is configured
const AUTH_ENABLED = !!(
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export async function POST(req: NextRequest) {
  let userId: string | null = null;

  // ── 1. Auth + scan-limit check (only when Supabase is configured) ──
  if (AUTH_ENABLED) {
    const { createClient, createServiceClient } = await import("@/lib/supabase/server");

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Not authenticated", code: "UNAUTHENTICATED" },
        { status: 401 },
      );
    }

    userId = user.id;
    // A lapsed Google Play subscription drops back to the free plan here.
    const { refreshPlayEntitlement } = await import("@/lib/googlePlay");
    await refreshPlayEntitlement(user.id);
    const service = createServiceClient();
    const { data: statusRaw, error: statusError } = await service.rpc(
      "check_scan_status",
      { p_user_id: user.id },
    );

    if (statusError) {
      console.error("check_scan_status error:", statusError);
    } else if (statusRaw) {
      const status = statusRaw as {
        tier: string; scans_used: number;
        limit_reached: boolean; error?: string;
      };
      if (status.error === "profile_not_found") {
        return NextResponse.json({ error: "User profile not found" }, { status: 404 });
      }
      if (status.limit_reached) {
        return NextResponse.json(
          { error: "Monthly scan limit reached", code: "LIMIT_REACHED" },
          { status: 429 },
        );
      }
    }
  }

  // ── 2. Parse request body ─────────────────────────────────────
  try {
    const { imageBase64, mediaType, protocolId } = await req.json();

    if (!protocolId) {
      return NextResponse.json({ error: "protocolId is required" }, { status: 400 });
    }

    const protocol = getProtocolById(protocolId);
    if (!protocol) {
      return NextResponse.json({ error: "Protocol not found" }, { status: 404 });
    }

    const hasImage = imageBase64 && mediaType;

    const { systemPrompt, analysisPrompt } = buildAnalyzePrompts(protocolId, protocol, !!hasImage);

    const messageContent: Anthropic.MessageParam["content"] = hasImage
      ? [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: mediaType as "image/jpeg" | "image/png" | "image/gif" | "image/webp",
              data: imageBase64,
            },
          },
          { type: "text", text: analysisPrompt },
        ]
      : analysisPrompt;

    const response = await client.messages.create({
      model: "claude-opus-4-6",
      max_tokens: 8000,
      system: systemPrompt,
      messages: [{ role: "user", content: messageContent }],
    });

    const textBlock = response.content.find((b): b is Anthropic.TextBlock => b.type === "text");
    if (!textBlock) {
      return NextResponse.json({ error: "No text response from AI" }, { status: 500 });
    }

    const raw = textBlock.text
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```\s*$/i, "")
      .trim();

    const analysis = JSON.parse(raw);
    analysis.timestamp = analysis.timestamp ?? new Date().toISOString();

    // ── 3. Increment scan count (fire-and-forget) ─────────────────
    if (AUTH_ENABLED && userId) {
      import("@/lib/supabase/server").then(({ createServiceClient }) => {
        createServiceClient()
          .rpc("increment_scan_count", { p_user_id: userId })
          .then(({ error }: { error: unknown }) => {
            if (error) console.error("increment_scan_count error:", error);
          });
      });
    }

    return NextResponse.json(analysis);
  } catch (err) {
    console.error("Analyze error:", err);
    const message = err instanceof Error ? err.message : "Unknown error";

    // Anthropic 529 overloaded — surface a clean retry message
    if (message.includes("overloaded") || message.startsWith("529")) {
      return NextResponse.json(
        { error: "The AI is experiencing high demand right now. Please wait a moment and try again." },
        { status: 503 },
      );
    }

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
