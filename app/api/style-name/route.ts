import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const maxDuration = 20;

async function requireUser(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\\s+/i, "");
  if (!token) throw new Error("Please sign in again.");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !anon) throw new Error("Supabase is not configured.");
  const supabase = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) throw new Error("Your session has expired. Please sign in again.");
  return data.user;
}

export async function POST(request: Request) {
  try {
    await requireUser(request);
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) return NextResponse.json({ error: "OpenAI is not configured. Add OPENAI_API_KEY to Vercel Environment Variables." }, { status: 503 });
    const body = await request.json();
    const pieces = Array.isArray(body.pieces) ? body.pieces.slice(0, 20) : [];
    if (!pieces.length || pieces.some((piece: any) => !piece || typeof piece.name !== "string" || typeof piece.category !== "string")) {
      return NextResponse.json({ error: "Choose at least one saved wardrobe piece before naming this outfit." }, { status: 400 });
    }
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-6.3-astra",
        input: [{ role: "user", content: `Create ONE memorable, stylish outfit name for this real wardrobe combination. Make it sound like a considered fashion editorial look title: evocative, concise (2–6 words), natural and specific to the colours, garment types, textures and overall mood. Avoid generic names like "New Look", "Elevated Look", "Casual Outfit", "Outfit 1", or simply repeating a garment name. Occasion: ${String(body.occasion || "Everyday").slice(0, 60)}. Pieces: ${JSON.stringify(pieces)}. Return only JSON: {"title":"..."}.` }],
        text: { format: { type: "json_object" } }
      }),
      signal: AbortSignal.timeout(18000)
    });
    const data = await response.json();
    if (!response.ok) return NextResponse.json({ error: data?.error?.message || "The AI could not name this outfit." }, { status: response.status });
    const parsed = JSON.parse(data.output_text || "{}");
    const title = typeof parsed.title === "string" ? parsed.title.trim().replace(/^["']|["']$/g, "").slice(0, 70) : "";
    if (!title) return NextResponse.json({ error: "The AI did not return an outfit name. Please try again." }, { status: 502 });
    return NextResponse.json({ title });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not generate an outfit name." }, { status: 500 });
  }
}
