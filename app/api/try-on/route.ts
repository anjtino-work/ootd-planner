import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { fal } from "@fal-ai/client";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(request: Request) {
  try {
    const token = request.headers.get("authorization")?.replace(/^Bearer\\s+/i, "");
    if (!token) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anon = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !anon) return NextResponse.json({ error: "Supabase is not configured." }, { status: 500 });
    const supabase = createClient(url, anon, { auth: { persistSession: false } });
    const { data: auth, error: authError } = await supabase.auth.getUser(token);
    if (authError || !auth.user) return NextResponse.json({ error: "Your session has expired. Please sign in again." }, { status: 401 });
    const { personImageUrl, garmentImageUrls, measurements } = await request.json();
    if (!process.env.FAL_KEY) return NextResponse.json({ error: "AI provider is not configured yet. Add FAL_KEY to your Vercel environment variables." }, { status: 503 });
    if (typeof personImageUrl !== "string" || !Array.isArray(garmentImageUrls) || garmentImageUrls.length < 1 || garmentImageUrls.length > 3) return NextResponse.json({ error: "Add a character image and select one to three wardrobe pieces." }, { status: 400 });
    const allowed = (value: string) => { try { const parsed = new URL(value); return parsed.protocol === "https:" && parsed.hostname.endsWith(".supabase.co") && parsed.pathname.includes("/storage/v1/object/sign/wardrobe/"); } catch { return false; } };
    if (!allowed(personImageUrl) || !garmentImageUrls.every((item: unknown) => typeof item === "string" && allowed(item))) return NextResponse.json({ error: "Only private Lookbook wardrobe images can be used for try-on." }, { status: 400 });
    fal.config({ credentials: process.env.FAL_KEY });
    const fitNotes = measurements && typeof measurements === "object" ? "Use this body proportion reference as visual guidance: height " + measurements.height_cm + " cm, bust " + measurements.bust_cm + " cm, waist " + measurements.waist_cm + " cm, hips " + measurements.hips_cm + " cm, shoulder width " + measurements.shoulder_cm + " cm, torso " + measurements.torso_cm + " cm, leg length " + measurements.leg_length_cm + " cm. This is not exact tailoring." : "";
    const result = await fal.subscribe("bria/fibo-edit-1.5/virtual-try-on", { input: { person_image_url: personImageUrl, garment_image_urls: garmentImageUrls, prompt: "Preserve the person's face, hairstyle, body identity, pose and overall character illustration style. Dress the person in all supplied garments together as one coherent outfit. Keep clothing colors, prints, silhouettes and details faithful to the references. " + fitNotes } });
    const data = result.data as { image?: { url?: string }; images?: Array<{ url?: string }> };
    const imageUrl = data.image?.url || data.images?.[0]?.url;
    if (!imageUrl) return NextResponse.json({ error: "The AI provider returned no preview image." }, { status: 502 });
    return NextResponse.json({ imageUrl, requestId: result.requestId });
  } catch (error) {
    console.error("Virtual try-on failed", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Virtual try-on failed." }, { status: 500 });
  }
}