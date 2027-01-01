import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const maxDuration = 60;

type ClosetPiece = {
  id: string;
  name: string;
  category: string;
  subcategory?: string | null;
  color?: string | null;
};

function extractResponseText(data: any): string {
  if (typeof data?.output_text === "string" && data.output_text.trim()) return data.output_text.trim();
  const parts: string[] = [];
  for (const output of Array.isArray(data?.output) ? data.output : []) {
    for (const item of Array.isArray(output?.content) ? output.content : []) {
      if (typeof item?.text === "string" && item.text.trim()) parts.push(item.text.trim());
    }
  }
  return parts.join("\n").trim();
}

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
    if (!apiKey) return NextResponse.json({ error: "OpenAI is not configured. Add OPENAI_API_KEY to Vercel Environment Variables." }, { status: 503 });

    const body = await request.json();
    const mood = typeof body.mood === "string" ? body.mood.slice(0, 120) : "Let AI decide";
    const anchorId = typeof body.anchorId === "string" ? body.anchorId : "";
    const pieces = Array.isArray(body.pieces) ? body.pieces as ClosetPiece[] : [];
    if (pieces.length < 2 || pieces.length > 250) {
      return NextResponse.json({ error: "Add at least two wardrobe pieces. Your stylist can review up to 250 saved pieces in one session." }, { status: 400 });
    }
    if (!anchorId || !pieces.some(piece => piece?.id === anchorId)) {
      return NextResponse.json({ error: "Choose a saved wardrobe piece to style." }, { status: 400 });
    }

    const allowedCategories = ["Tops", "Bottoms", "Dresses", "Outerwear", "Shoes", "Bags", "Accessories"];
    const ids = new Set<string>();
    for (const piece of pieces) {
      if (!piece || typeof piece.id !== "string" || ids.has(piece.id) || typeof piece.name !== "string" || !allowedCategories.includes(piece.category)) {
        return NextResponse.json({ error: "One or more wardrobe items are invalid. Refresh your closet and try again." }, { status: 400 });
      }
      ids.add(piece.id);
    }

    // Styling uses saved wardrobe metadata only. Do not re-upload or re-analyse closet photos here.
    const catalog = pieces.map(piece => ({
      id: piece.id,
      name: piece.name.slice(0, 80),
      category: piece.category,
      type: (piece.subcategory || "unspecified").slice(0, 50),
      color: (piece.color || "unknown").slice(0, 60)
    }));
    const styles = ["Casual", "Chic", "Elegant", "Minimalist", "Smart Casual", "Workwear", "Date Night", "Streetwear", "Creative"];
    const anchor = catalog.find(piece => piece.id === anchorId)!;
    const prompt = [
      "Act as a practical personal fashion stylist. Use ONLY the user's saved wardrobe catalog below; never invent garments or IDs.",
      "The selected anchor is " + JSON.stringify(anchor) + ". It must appear in every outfit.",
      "Create exactly 18 distinct outfit plans: exactly TWO for each style category in this list: " + styles.join(", ") + ".",
      "Every plan must contain the anchor ID and at least one other compatible item ID. Include a wearable combination with a suitable bottom or dress and shoes whenever those exist in the catalog. Add outerwear, bags and accessories only when they improve the look and are available.",
      "Use the exact style category spelling. Make the two options in each category meaningfully different. If the closet cannot fully express a category, provide the closest honest interpretation using available pieces; never fabricate missing pieces.",
      "User's optional direction: " + mood + ".",
      "Saved wardrobe catalog: " + JSON.stringify(catalog),
      'Return only JSON: {"plans":[{"title":"2–6 word editorial title","style":"one exact category","occasion":"Everyday|Work|Casual|Travel|Formal|Date|Event","description":"brief explanation","itemIds":["exact-id"],"stylingNotes":"brief practical tip"}]}.'
    ].join("\n");

    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-6.3-astra",
        input: [{ role: "user", content: prompt }],
        text: { format: { type: "json_object" } },
        max_output_tokens: 4500
      }),
      signal: AbortSignal.timeout(48000)
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      console.error("OpenAI stylist planning error", { status: response.status, error: data?.error?.message });
      return NextResponse.json({ error: data?.error?.message || "Your AI stylist could not build the outfit plans." }, { status: response.status });
    }

    const raw = extractResponseText(data);
    if (!raw) throw new Error("The AI stylist returned an incomplete response. No wardrobe photos were re-analysed. Please try again once.");
    let parsed: any;
    try { parsed = JSON.parse(raw); }
    catch { throw new Error("The AI stylist returned an unreadable response. Please try again once."); }

    const validOccasions = ["Everyday", "Work", "Casual", "Travel", "Formal", "Date", "Event"];
    const plans = Array.isArray(parsed.plans) ? parsed.plans.slice(0, 18).map((plan: any) => ({
      title: typeof plan.title === "string" ? plan.title.slice(0, 70) : "A considered look",
      style: typeof plan.style === "string" ? plan.style.slice(0, 50) : "Personal style",
      occasion: validOccasions.includes(plan.occasion) ? plan.occasion : "Everyday",
      description: typeof plan.description === "string" ? plan.description.slice(0, 240) : "A balanced combination from your wardrobe.",
      itemIds: Array.isArray(plan.itemIds) ? [...new Set(plan.itemIds.filter((id: unknown) => typeof id === "string" && ids.has(id)))] : [],
      stylingNotes: typeof plan.stylingNotes === "string" ? plan.stylingNotes.slice(0, 180) : ""
    })).filter((plan: any) => plan.itemIds.length >= 2) : [];

    const counts = new Map<string, number>();
    for (const plan of plans) {
      if (!plan.itemIds.includes(anchorId)) throw new Error("The stylist returned a look without your selected piece. Please try again once.");
      counts.set(plan.style, (counts.get(plan.style) || 0) + 1);
    }
    if (plans.length !== 18 || styles.some(style => counts.get(style) !== 2)) {
      throw new Error("The stylist could not complete two outfits for every style category. Your saved wardrobe details were used without re-analysing photos. Please try again once.");
    }
    return NextResponse.json({ plans });
  } catch (error) {
    console.error("AI stylist planning failed", error);
    const message = error instanceof Error ? error.message : "AI styling failed.";
    const authFailure = message.includes("sign in") || message.includes("session has expired");
    return NextResponse.json({ error: message }, { status: authFailure ? 401 : 500 });
  }
}
