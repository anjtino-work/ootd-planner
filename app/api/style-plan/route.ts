import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const maxDuration = 45;

type ClosetPiece = { id:string; name:string; category:string; subcategory?:string|null; color?:string|null; imageUrl:string };

async function requireUser(request:Request) {
  const token=request.headers.get("authorization")?.replace(/^Bearer\\s+/i,"");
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
    const pieces=Array.isArray(body.pieces)?body.pieces as ClosetPiece[]:[];
    if(pieces.length<2||pieces.length>80) return NextResponse.json({error:"Add at least two wardrobe pieces so your stylist can create outfit combinations."},{status:400});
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
    const catalog=pieces.map(piece=>({id:piece.id,name:piece.name,category:piece.category,type:piece.subcategory||"unspecified",color:piece.color||"unknown"}));
    const content:Array<Record<string,unknown>>=[
      {type:"input_text",text:`You are a thoughtful, practical personal fashion stylist. Review the user's ENTIRE closet catalog and all attached garment photos. Create exactly FOUR distinct, wearable outfit plans using ONLY items in this closet. There is NO selected anchor item: choose the most suitable combinations yourself from everything available. Style direction requested: ${mood}. Closet catalog with exact valid IDs: ${JSON.stringify(catalog)}.

Each image is in the same order as the catalog. Use visible garment details and metadata together. Build coherent outfits using complementary colours, silhouettes, proportions and textures. A normal outfit should include a top and bottom, or a dress, plus shoes when available. Add outerwear, bags, socks and accessories when they improve the outfit. Consider every category in the closet, including shoes and smaller accessories, and do not repeatedly ignore the same categories. Only use items that exist in the catalog. Do not invent missing garments. Avoid duplicate items from the same category except sensible layering. Make four genuinely different combinations and style directions where the available wardrobe allows. Use as many pieces as each look genuinely needs; no arbitrary item-count cap. If the closet is limited, create distinct ways to wear the available pieces rather than refusing.

Return ONLY a JSON object with key "plans", an array of exactly 4 objects. Each object must have "title" (a distinctive editorial outfit name inspired by actual pieces, not generic labels), "style" (2-4 word style direction), "occasion" (one of Everyday, Work, Casual, Travel, Formal, Date, Event), "description" (one concise sentence explaining why the combination works), "itemIds" (array of exact IDs from the catalog), and "stylingNotes" (one short practical tip). Do not include markdown or extra keys.`},
      ...pieces.map(piece=>({type:"input_image",image_url:piece.imageUrl,detail:"high"}))
    ];
    const response=await fetch("https://api.openai.com/v1/responses",{
      method:"POST",headers:{Authorization:`Bearer ${apiKey}`,"Content-Type":"application/json"},
      body:JSON.stringify({model:"gpt-6.3-astra",input:[{role:"user",content}],text:{format:{type:"json_object"}}}),
      signal:AbortSignal.timeout(40000)
    });
    const data=await response.json();
    if(!response.ok) {
      console.error("OpenAI stylist planning error",data);
      return NextResponse.json({error:data?.error?.message||"Your AI stylist could not build the outfit plans."},{status:response.status});
    }
    const parsed=JSON.parse(data.output_text||"{}");
    const validOccasions=["Everyday","Work","Casual","Travel","Formal","Date","Event"];
    const plans=Array.isArray(parsed.plans)?parsed.plans.slice(0,4).map((plan:any)=>{
      const itemIds=Array.isArray(plan.itemIds)?[...new Set(plan.itemIds.filter((id:unknown)=>typeof id==="string"&&ids.has(id)))]:[];
      return {
        title:typeof plan.title==="string"?plan.title.slice(0,70):"A considered look",
        style:typeof plan.style==="string"?plan.style.slice(0,50):"Personal style",
        occasion:validOccasions.includes(plan.occasion)?plan.occasion:"Everyday",
        description:typeof plan.description==="string"?plan.description.slice(0,240):"A balanced combination from your wardrobe.",
        itemIds,
        stylingNotes:typeof plan.stylingNotes==="string"?plan.stylingNotes.slice(0,180):""
      };
    }).filter((plan:any)=>plan.itemIds.length>=2):[];
    const categories=(category:string)=>pieces.filter(piece=>piece.category===category);
    const tops=categories("Tops"), bottoms=categories("Bottoms"), dresses=categories("Dresses"), shoes=categories("Shoes");
    const extras=[...categories("Outerwear"),...categories("Bags"),...categories("Accessories")];
    const fallback=Array.from({length:4},(_,index)=>{
      const chosen:ClosetPiece[]=[];
      const add=(piece?:ClosetPiece)=>{if(piece&&!chosen.some(x=>x.id===piece.id))chosen.push(piece);};
      if(dresses.length) add(dresses[index%dresses.length]);
      else {add(tops[index%Math.max(1,tops.length)]);add(bottoms[index%Math.max(1,bottoms.length)]);}
      if(shoes.length)add(shoes[index%shoes.length]);
      if(extras.length)add(extras[index%extras.length]);
      if(chosen.length<2) pieces.forEach(piece=>{if(chosen.length<2)add(piece);});
      const directions=[
        {title:"The Everyday Edit",style:"Effortless everyday",occasion:"Everyday",tip:"Keep the proportions relaxed and let the main piece lead."},
        {title:"The Polished Perspective",style:"Modern polished",occasion:"Work",tip:"Use clean lines and a cohesive colour story."},
        {title:"The Off-Duty Formula",style:"Relaxed contemporary",occasion:"Casual",tip:"Balance a relaxed piece with a more structured one."},
        {title:"The Evening Point of View",style:"Elevated minimal",occasion:"Event",tip:"Add a refined finishing detail and play with texture."}
      ][index];
      return {...directions,description:"A considered combination assembled from pieces already in your closet.",itemIds:chosen.map(x=>x.id),stylingNotes:directions.tip};
    }).filter(plan=>plan.itemIds.length>=2);
    const finalPlans=plans.length>=4?plans.slice(0,4):[...plans,...fallback.filter(f=>!plans.some(p=>p.itemIds.length===f.itemIds.length&&p.itemIds.every(id=>f.itemIds.includes(id))))].slice(0,4);
    if(!finalPlans.length)return NextResponse.json({error:"Your closet needs at least two saved pieces before it can build outfit combinations."},{status:400});
    return NextResponse.json({plans:finalPlans});
  } catch(error) {
    console.error("AI stylist planning failed",error);
    const message=error instanceof Error?error.message:"AI styling failed.";
    const authFailure=message.includes("sign in")||message.includes("session has expired");
    return NextResponse.json({error:message},{status:authFailure?401:500});
  }
}
