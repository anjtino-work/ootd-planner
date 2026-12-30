import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(request: Request) {
  try {
    const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anon = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !anon) return NextResponse.json({ error: "Supabase is not configured." }, { status: 500 });
    const supabase = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: auth, error: authError } = await supabase.auth.getUser(token);
    if (authError || !auth.user) return NextResponse.json({ error: "Your session has expired. Please sign in again." }, { status: 401 });
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) return NextResponse.json({ error: "OpenAI is not configured yet. Add OPENAI_API_KEY to Vercel Environment Variables." }, { status: 503 });
    const { image } = await request.json();
    if (typeof image !== "string" || !image.startsWith("data:image/") || image.length > 8_000_000) return NextResponse.json({ error: "Please upload a valid image under 6 MB." }, { status: 400 });
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-6.3-astra",
        input: [{ role: "user", content: [
          { type: "input_text", text: "Identify the main wearable item in this product/wardrobe photo. Return ONLY valid JSON with keys name, category, subcategory, color, confidence. category must be exactly one of Tops, Bottoms, Dresses, Outerwear, Shoes, Bags, Accessories. subcategory must be a concise specific garment type: for Tops use blouse, tube top, sleeveless top, tank top, t-shirt, shirt, crop top, polo, knit top, or long-sleeved top; for Bottoms use jeans, trousers, shorts, skirt, leggings, or other; for Dresses use mini dress, midi dress, maxi dress, or other; for Outerwear use blazer, cardigan, jacket, coat, or other; for Shoes use sneakers, heels, flats, boots, sandals, or other; for Bags use tote, shoulder bag, crossbody, backpack, clutch, or other; for Accessories use jewelry, belt, hat, scarf, sunglasses, or other. Choose the closest accurate type, not a guess based on background. name should be a concise human-friendly item name. color should list every clearly visible main garment colour, not the background, as a comma-separated string using only these common labels when applicable: Black, White, Cream, Beige, Brown, Gray, Charcoal, Navy, Blue, Red, Pink, Purple, Green, Yellow, Orange, Burgundy, Denim, Gold, Silver, Multicolor. Include up to three colours when the piece visibly has multiple colours; use Multicolor only when the pattern is genuinely mixed and no short list describes it. Do not infer colours from shadows or background. confidence must be a number from 0 to 1. If the image is not a clothing/accessory item, use the closest category and low confidence." },
          { type: "input_image", image_url: image, detail: "high" }
        ] }],
        text: { format: { type: "json_object" } }
      }),
      signal: AbortSignal.timeout(25000)
    });
    const data = await response.json();
    if (!response.ok) {
      console.error("OpenAI wardrobe recognition error", data);
      return NextResponse.json({ error: data?.error?.message || "Could not recognize this wardrobe photo." }, { status: response.status });
    }
    const text = data.output_text || "";
    const parsed = JSON.parse(text);
    const categories = ["Tops", "Bottoms", "Dresses", "Outerwear", "Shoes", "Bags", "Accessories"];
    const category = categories.includes(parsed.category) ? parsed.category : "Tops";
    return NextResponse.json({
      name: typeof parsed.name === "string" ? parsed.name.slice(0, 80) : "New wardrobe piece",
      category,
      subcategory: typeof parsed.subcategory === "string" ? parsed.subcategory.slice(0, 40) : "Other",
      color: typeof parsed.color === "string" ? parsed.color.slice(0, 40) : null,
      confidence: Math.max(0, Math.min(1, Number(parsed.confidence) || 0))
    });
  } catch (error) {
    console.error("Wardrobe recognition failed", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Wardrobe recognition failed." }, { status: 500 });
  }
}
