import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const maxDuration = 60;

type ClosetPiece = { id:string; name:string; category:string; subcategory?:string|null; color?:string|null; imageUrl:string };

function extractResponseText(data:any):string {
  if(typeof data?.output_text==="string"&&data.output_text.trim()) return data.output_text.trim();
  const parts:string[]=[];
  for(const output of Array.isArray(data?.output)?data.output:[]) {
    for(const item of Array.isArray(output?.content)?output.content:[]) {
      if(typeof item?.text==="string"&&item.text.trim()) parts.push(item.text.trim());
    }
  }
  return parts.join("\n").trim();
}

async function requireUser(request:Request) {
  const token=request.headers.get("authorization")?.replace(/^Bearer\s+/i,"");
  if(!token) throw new Error("Please sign in again.");
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if(!url||!anon) throw new Error("Supabase is not configured.");
  const supabase=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await supabase.auth.getUser(token);
  if(error||!data.user) throw new Error("Your session has expired. Please sign in again.");
  return data.user;
}

export async function POST(request:Request) {
  try {
    const user=await requireUser(request);
    const apiKey=process.env.OPENAI_API_KEY;
    if(!apiKey) return NextResponse.json({error:"OpenAI is not configured. Add OPENAI_API_KEY to Vercel Environment Variables."},{status:503});
    const body=await request.json();
    const mood=typeof body.mood==="string"?body.mood.slice(0,120):"Let AI decide";
    const anchorId=typeof body.anchorId==="string"?body.anchorId:"";
    const pieces=Array.isArray(body.pieces)?body.pieces as ClosetPiece[]:[];
    if(pieces.length<2||pieces.length>250) return NextResponse.json({error:"Add at least two wardrobe pieces. Your stylist can review up to 250 saved pieces in one session."},{status:400});
    if(!anchorId||!pieces.some(piece=>piece.id===anchorId)) return NextResponse.json({error:"Choose a saved wardrobe piece to style."},{status:400});
    const allowedCategories=["Tops","Bottoms","Dresses","Outerwear","Shoes","Bags","Accessories"];
    const ids=new Set<string>();
    for(const piece of pieces) {
      if(!piece||typeof piece.id!=="string"||ids.has(piece.id)||typeof piece.name!=="string"||!allowedCategories.includes(piece.category))
        return NextResponse.json({error:"One or more wardrobe items are invalid. Refresh your closet and try again."},{status:400});
      ids.add(piece.id);
      if(typeof piece.imageUrl!=="string") return NextResponse.json({error:"A wardrobe photo is missing. Refresh your closet and try again."},{status:400});
      try {
        const image=new URL(piece.imageUrl);
        if(image.protocol!=="https:"||!image.hostname.endsWith(".supabase.co")||!image.pathname.includes("/storage/v1/object/sign/wardrobe/"+user.id+"/"))
          return NextResponse.json({error:"A wardrobe photo could not be verified."},{status:403});
      } catch { return NextResponse.json({error:"A wardrobe photo URL is invalid."},{status:400}); }
    }
    // Analyze photos in small batches so a large closet never becomes one oversized image request.
    const batches:ClosetPiece[][]=[];
    for(let i=0;i<pieces.length;i+=8)batches.push(pieces.slice(i,i+8));
    const visualResults=await Promise.all(batches.map(async batch=>{
      const catalog=batch.map(p=>({id:p.id,name:p.name,category:p.category,type:p.subcategory||"unspecified",color:p.color||"unknown"}));
      const content:any[]=[{type:"input_text",text:"For each wardrobe photo, describe visible silhouette, fabric, formality, colours and details. Return JSON {items:[{id,visualNotes}]}, using only exact IDs from this catalog: "+JSON.stringify(catalog)+". Images follow in catalog order. Do not guess uncertain details."},...batch.map(p=>({type:"input_image",image_url:p.imageUrl,detail:"low"}))];
      const response=await fetch("https://api.openai.com/v1/responses",{method:"POST",headers:{Authorization:"Bearer "+apiKey,"Content-Type":"application/json"},body:JSON.stringify({model:"gpt-6.3-astra",input:[{role:"user",content}],text:{format:{type:"json_object"}}}),signal:AbortSignal.timeout(48000)});
      const data=await response.json().catch(()=>null);
      if(!response.ok)throw new Error(data?.error?.message||"The stylist could not review a batch of wardrobe photos.");
      const raw=extractResponseText(data);
      if(!raw){console.warn("Stylist photo batch returned no text; continuing with saved wardrobe metadata",{batchSize:batch.length});return [];}
      let result:any;try{result=JSON.parse(raw);}catch{console.warn("Stylist photo batch returned unreadable JSON; continuing with saved wardrobe metadata",{batchSize:batch.length});return [];}
      return Array.isArray(result.items)?result.items.filter((x:any)=>x&&typeof x.id==="string"&&batch.some(p=>p.id===x.id)&&typeof x.visualNotes==="string").map((x:any)=>({id:x.id,visualNotes:x.visualNotes.slice(0,350)})):[];
    }));
    const catalog=pieces.map(piece=>({id:piece.id,name:piece.name,category:piece.category,type:piece.subcategory||"unspecified",color:piece.color||"unknown"}));
    const visualNotes=visualResults.flat();
    const styles=["Casual","Chic","Elegant","Minimalist","Smart Casual","Workwear","Date Night","Streetwear","Creative"];
    const anchor=pieces.find(piece=>piece.id===anchorId)!;
    const prompt="You are a personal fashion stylist. The user selected this exact anchor garment: "+JSON.stringify({id:anchor.id,name:anchor.name,category:anchor.category,type:anchor.subcategory,color:anchor.color,visualNotes:visualNotes.find((x:any)=>x.id===anchor.id)?.visualNotes||""})+". It MUST appear in every single outfit. Review the complete closet catalog and photo notes: "+JSON.stringify(catalog)+". Visual notes: "+JSON.stringify(visualNotes)+". Create exactly TWO complete, distinct outfit combinations for EACH of these nine style categories: "+styles.join(", ")+". This means exactly 18 plans total, two per category. Each plan must include anchor ID "+anchorId+" and at least one other compatible closet item. Use ONLY exact item IDs from the catalog. Do not replace, omit or reinterpret the anchor. Style each look to clearly express its assigned category through silhouette, colour, proportions, layering and accessories. Use real available garments; include suitable bottoms or dress, shoes, and optional outerwear/bag/accessories when appropriate. Never invent missing items or force an unsuitable category; if a style is not naturally supported by the closet, still create the closest honest interpretation and explain the limitation briefly. Do not repeat the exact same combination within a category. Make the two looks meaningfully different. User preference: "+mood+". Return ONLY JSON {plans:[...]} with exactly 18 objects, each having title (distinctive editorial name), style (must exactly equal one of the nine categories), occasion, description, itemIds (exact IDs, including anchor), stylingNotes.";
    const response=await fetch("https://api.openai.com/v1/responses",{method:"POST",headers:{Authorization:"Bearer "+apiKey,"Content-Type":"application/json"},body:JSON.stringify({model:"gpt-6.3-astra",input:[{role:"user",content:prompt}],text:{format:{type:"json_object"}}}),signal:AbortSignal.timeout(48000)});
    const data=await response.json().catch(()=>null);
    if(!response.ok){console.error("OpenAI stylist planning error",data);return NextResponse.json({error:data?.error?.message||"Your AI stylist could not build the outfit plans."},{status:response.status});}
    const raw=extractResponseText(data);
    if(!raw)throw new Error("The AI stylist returned an incomplete response. Please try again.");
    let parsed:any;try{parsed=JSON.parse(raw);}catch{throw new Error("The AI stylist returned an unreadable response. Please try again.");}
    const validOccasions=["Everyday","Work","Casual","Travel","Formal","Date","Event"];
    const plans=Array.isArray(parsed.plans)?parsed.plans.slice(0,18).map((plan:any)=>({
      title:typeof plan.title==="string"?plan.title.slice(0,70):"A considered look",
      style:typeof plan.style==="string"?plan.style.slice(0,50):"Personal style",
      occasion:validOccasions.includes(plan.occasion)?plan.occasion:"Everyday",
      description:typeof plan.description==="string"?plan.description.slice(0,240):"A balanced combination from your wardrobe.",
      itemIds:Array.isArray(plan.itemIds)?[...new Set(plan.itemIds.filter((id:unknown)=>typeof id==="string"&&ids.has(id)))]:[],
      stylingNotes:typeof plan.stylingNotes==="string"?plan.stylingNotes.slice(0,180):""
    })).filter((plan:any)=>plan.itemIds.length>=2):[];
    const counts=new Map<string,number>();for(const plan of plans){if(!plan.itemIds.includes(anchorId))throw new Error("The stylist returned a look without your selected piece. Please try again.");counts.set(plan.style,(counts.get(plan.style)||0)+1);}
    if(plans.length!==18||styles.some(style=>counts.get(style)!==2))throw new Error("The stylist could not complete two outfits for every style category. Please try again.");
    return NextResponse.json({plans});
  } catch(error) {
    console.error("AI stylist planning failed",error);
    const message=error instanceof Error?error.message:"AI styling failed.";
    const authFailure=message.includes("sign in")||message.includes("session has expired");
    return NextResponse.json({error:message},{status:authFailure?401:500});
  }
}
