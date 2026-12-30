import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const maxDuration = 60;

async function requireUser(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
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
    const user = await requireUser(request);
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) return NextResponse.json({ error: "OpenAI is not configured yet. Add OPENAI_API_KEY to Vercel Environment Variables." }, { status: 503 });
    const body = await request.json();
    const { personImageUrl, garmentImageUrls, measurements } = body;
    const allowed = (value: unknown) => {
      if (typeof value !== "string") return false;
      try {
        const parsed = new URL(value);
        return parsed.protocol === "https:" && parsed.hostname.endsWith(".supabase.co") && parsed.pathname.includes("/storage/v1/object/sign/wardrobe/"+user.id+"/");
      } catch { return false; }
    };
    if (!allowed(personImageUrl) || !Array.isArray(garmentImageUrls) || garmentImageUrls.length < 1 || garmentImageUrls.length > 3 || !garmentImageUrls.every(allowed)) {
      return NextResponse.json({ error: "Add a character image and select one to three wardrobe pieces." }, { status: 400 });
    }
    const fitNotes = measurements && typeof measurements === "object"
      ? `Body proportion reference (visual guidance only): height ${measurements.height_cm} cm; bust ${measurements.bust_cm} cm; waist ${measurements.waist_cm} cm; hips ${measurements.hips_cm} cm; shoulder width ${measurements.shoulder_cm} cm; torso ${measurements.torso_cm} cm; leg length ${measurements.leg_length_cm} cm; thigh ${measurements.thigh_cm} cm; arm length ${measurements.arm_length_cm} cm.`
      : "";
    const content: Array<Record<string, unknown>> = [
      { type: "input_text", text: `Edit the supplied character reference into a polished full-body fashion illustration for a premium digital wardrobe lookbook. Treat image 1 as the identity and character reference. Preserve the same person's recognizable face, hair, skin tone, pose, illustration style, and overall identity. Dress the character using every garment reference image supplied after image 1. Reproduce each garment as faithfully as possible: exact color, neckline, sleeves, silhouette, print, material impression, and visible details. Combine the pieces into one naturally coordinated outfit. Keep the full body and shoes visible, with a clean warm ivory studio background and soft editorial lighting. Do not add unrelated clothing, accessories, text, logos, or watermarks. Do not invent details that are not visible in the references. The proportions are guidance, not a promise of exact physical fit. ${fitNotes}` },
      { type: "input_image", image_url: personImageUrl as string, detail: "high" },
      ...garmentImageUrls.map((url: string) => ({ type: "input_image", image_url: url, detail: "high" }))
    ];
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-6.3-astra",
        input: [{ role: "user", content }],
        tools: [{ type: "image_generation", model: "gpt-image-2.5-sunburst", action: "edit", size: "1024x1536", quality: "medium" }]
      }),
      signal: AbortSignal.timeout(55000)
    });
    const data = await response.json();
    if (!response.ok) {
      console.error("OpenAI image generation error", data);
      return NextResponse.json({ error: data?.error?.message || "OpenAI could not generate this outfit preview." }, { status: response.status });
    }
    const image = Array.isArray(data.output) ? data.output.find((item: { type?: string }) => item.type === "image_generation_call") : null;
    if (!image?.result) return NextResponse.json({ error: "OpenAI returned no image. Please try again." }, { status: 502 });
    return NextResponse.json({ imageBase64: image.result, mimeType: "image/png", requestId: data.id });
  } catch (error) {
    console.error("OpenAI virtual try-on failed", error);
    const message = error instanceof Error ? error.message : "Virtual try-on failed.";
    const authFailure = message.includes("sign in") || message.includes("session has expired");
    return NextResponse.json({ error: message }, { status: authFailure ? 401 : 500 });
  }
}
