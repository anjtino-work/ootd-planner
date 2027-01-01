import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const maxDuration = 45;

type ClosetPiece = {
  id: string;
  name: string;
  category: string;
  subcategory?: string | null;
  color?: string | null;
  imageUrl: string;
};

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
    const anchorId = typeof body.anchorId === "string" ? body.anchorId : "";
    const mood = typeof body.mood === "string" ? body.mood.slice(0, 120) : "Let AI decide";
    const pieces = Array.isArray(body.pieces) ? body.pieces as ClosetPiece[] : [];
    if (!anchorId || pieces.length < 2 || pieces.length > 80) {
      return NextResponse.json({ error: "Choose a wardrobe piece and make sure your closet has at least one other item to style with it." }, { status: 400 });
    }
    const allowedCategories = ["Tops", "Bottoms", "Dresses", "Outerwear", "Shoes", "Bags", "Accessories"];
    const ids = new Set<string>();
    for (const piece of pieces) {
      if (!piece || typeof piece.id !== "string" || ids.has(piece.id) || typeof piece.name !== "string" || !allowedCategories.includes(piece.category)) {
        return NextResponse.json({ error: "One or more wardrobe items are invalid. Refresh your closet and try again." }, { status: 400 });
      }
      ids.add(piece.id);
      if (typeof piece.imageUrl !== "string") return NextResponse.json({ error: "A wardrobe photo is missing. Refresh your closet and try again." }, { status: 400 });
      try {
        const image = new URL(piece.imageUrl);
        if (image.protocol !== "https:" || !image.hostname.endsWith(".supabase.co") || !image.pathname.includes("/storage/v1/object/sign/wardrobe/" + user.id + "/")) {
          return NextResponse.json({ error: "A wardrobe photo could not be verified." }, { status: 403 });
        }
      } catch {
        return NextResponse.json({ error: "A wardrobe photo URL is invalid." }, { status: 400 });
      }
    }
    if (!ids.has(anchorId)) return NextResponse.json({ error: "The starting piece was not found in your closet." }, { status: 400 });
    const anchor = pieces.find(piece => piece.id === anchorId)!;
    const catalog = pieces.map(piece => ({
      id: piece.id,
      name: piece.name,
      category: piece.category,
      type: piece.subcategory || "unspecified",
      color: piece.color || "unknown"
    }));
    const content: Array<Record<string, unknown>> = [
      {
        type: "input_text",
        text: `You are a thoughtful, practical personal fashion stylist. Build exactly FOUR distinct, wearable outfit plans using ONLY the user's real wardrobe items listed below. The user has chosen this anchor piece and it MUST appear in every plan: ${JSON.stringify({ id: anchor.id, name: anchor.name, category: anchor.category, type: anchor.subcategory, color: anchor.color })}. Style direction requested: ${mood}. Closet catalog with exact valid IDs: ${JSON.stringify(catalog)}.

Look at the attached wardrobe photos in the same order as the catalog. Each image corresponds to the catalog entry at the same index. Use the actual visible garment details and catalog metadata together. Do not invent, rename, or request items that are not in the closet. Keep the anchor item in every plan. Build coherent outfits from complementary colors, silhouettes, proportions, textures and occasion. For a dress, do not add bottoms unless clearly appropriate as a visible layering piece. For tops, choose a bottom. Add shoes and a bag when available; add accessories or outerwear only when they improve the look. Do not force every category into every outfit. Avoid duplicate items from the same category except sensible layering. Each plan should use as many or as few useful pieces as the look genuinely needs, including the anchor; do not apply an arbitrary item-count cap. Give all four plans meaningfully different style directions when the closet allows. Style names are open-ended: do not restrict yourself to a preset taxonomy. Interpret the requested aesthetic freely, and invent a fitting style direction based on the actual garments. Be realistic and flattering, not trend-chasing.

Return ONLY a JSON object with key "plans", an array of exactly 4 objects. Each object must have: "title" (a distinctive, evocative editorial outfit name inspired by the actual colours, silhouettes and mood of the pieces; avoid generic labels like New Look, Elevated Look, Casual Outfit or Look 1), "style" (2-4 word style direction), "occasion" (one of Everyday, Work, Casual, Travel, Formal, Date, Event), "description" (one concise sentence explaining why the combination works), "itemIds" (array of exact IDs from the catalog, including anchor ID), and "stylingNotes" (one short practical tip). Do not include markdown or any extra keys.`
      },
      ...pieces.map(piece => ({ type: "input_image", image_url: piece.imageUrl, detail: "high" }))
    ];
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-6.3-astra",
        input: [{ role: "user", content }],
        text: { format: { type: "json_object" } }
      }),
      signal: AbortSignal.timeout(40000)
    });
    const data = await response.json();
    if (!response.ok) {
      console.error("OpenAI stylist planning error", data);
      return NextResponse.json({ error: data?.error?.message || "Your AI stylist could not build the outfit plans." }, { status: response.status });
    }
    const parsed = JSON.parse(data.output_text || "{}");
    const validOccasions = ["Everyday", "Work", "Casual", "Travel", "Formal", "Date", "Event"];
    const plans = Array.isArray(parsed.plans) ? parsed.plans.slice(0, 4).map((plan: any) => {
      const itemIds = Array.isArray(plan.itemIds) ? [...new Set(plan.itemIds.filter((id: unknown) => typeof id === "string" && ids.has(id))) ] : [];
      if (!itemIds.includes(anchorId)) itemIds.unshift(anchorId);
      // If the user owns shoes, every complete styled look should include
      // a footwear option rather than stopping at socks or accessories.
      const shoe = pieces.find(piece => piece.category === "Shoes");
      if (shoe && !itemIds.includes(shoe.id)) {
        if (itemIds.length >= 20) itemIds.pop();
        itemIds.push(shoe.id);
      }
      return {
        title: typeof plan.title === "string" ? plan.title.slice(0, 70) : "A considered look",
        style: typeof plan.style === "string" ? plan.style.slice(0, 50) : "Personal style",
        occasion: validOccasions.includes(plan.occasion) ? plan.occasion : "Everyday",
        description: typeof plan.description === "string" ? plan.description.slice(0, 240) : "A balanced combination built around your chosen piece.",
        itemIds,
        stylingNotes: typeof plan.stylingNotes === "string" ? plan.stylingNotes.slice(0, 180) : ""
      };
    }).filter((plan: { itemIds: string[] }) => plan.itemIds.length >= 2) : [];
    // Never make a sparse or unbalanced wardrobe a dead end. If the model
    // cannot produce a complete plan, build practical fallback combinations
    // from the user's actual closet items instead of returning an error.
    const fallbackPool = pieces
      .filter(piece => piece.id !== anchorId)
      .sort((a, b) => {
        const score = (piece: ClosetPiece) => {
          if (anchor.category === "Tops" && piece.category === "Bottoms") return 0;
          if (anchor.category === "Bottoms" && piece.category === "Tops") return 0;
          if (anchor.category === "Dresses" && ["Shoes", "Outerwear", "Bags"].includes(piece.category)) return 0;
          if (anchor.category === "Shoes" && ["Tops", "Bottoms", "Dresses"].includes(piece.category)) return 0;
          if (anchor.category !== piece.category) return 1;
          return 2;
        };
        return score(a) - score(b);
      });
    const directions = [
      { title: "The Easy Edit", style: "Relaxed and effortless", occasion: "Everyday", tip: "Keep the rest of the look simple and let the anchor piece lead." },
      { title: "The Polished Pairing", style: "Clean and polished", occasion: "Work", tip: "Use neat proportions and a restrained colour story." },
      { title: "The Off-Duty Look", style: "Casual and modern", occasion: "Casual", tip: "Try a relaxed silhouette and keep accessories intentional." },
      { title: "The Elevated Mix", style: "Creative and elevated", occasion: "Event", tip: "Play with contrast in texture, proportion or colour." }
    ];
    const fallbackPlans = directions.map((direction, index) => {
      const primary = fallbackPool[index % Math.max(1, fallbackPool.length)];
      const chosen = [anchorId, ...(primary ? [primary.id] : [])];
      // Add a useful finishing piece when one exists, without forcing shoes,
      // bags or accessories into every outfit.
      const finishing = fallbackPool.find(piece => !chosen.includes(piece.id) && piece.category === "Shoes")
        || fallbackPool.find(piece => !chosen.includes(piece.id) &&
          ["Bags", "Accessories", "Outerwear"].includes(piece.category));
      if (finishing && chosen.length < 4) chosen.push(finishing.id);
      return {
        title: direction.title,
        style: direction.style,
        occasion: direction.occasion,
        description: primary
          ? `A flexible combination built around your ${anchor.name}, using ${primary.name} from your closet.`
          : `A fresh styling direction built around your ${anchor.name}.`,
        itemIds: chosen,
        stylingNotes: direction.tip
      };
    }).filter(plan => plan.itemIds.length >= 2);
    const finalPlans = plans.length >= 4 ? plans.slice(0, 4) : [
      ...plans,
      ...fallbackPlans.filter(fallback => !plans.some((plan: { itemIds: string[] }) =>
        plan.itemIds.length === fallback.itemIds.length &&
        plan.itemIds.every(id => fallback.itemIds.includes(id))
      ))
    ].slice(0, 4);
    if (!finalPlans.length) return NextResponse.json({ error: "Add at least one more wardrobe piece so your stylist can build a look around it." }, { status: 400 });
    return NextResponse.json({ plans: finalPlans });
  } catch (error) {
    console.error("AI stylist planning failed", error);
    const message = error instanceof Error ? error.message : "AI styling failed.";
    const authFailure = message.includes("sign in") || message.includes("session has expired");
    return NextResponse.json({ error: message }, { status: authFailure ? 401 : 500 });
  }
}
