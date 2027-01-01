"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { supabaseBrowser, supabaseConfigured } from "@/lib/supabase";
import { CalendarDays, Check, ChevronLeft, ChevronRight, Heart, LayoutGrid, LogOut, Plus, Search, Shirt, Sparkles, Trash2, UploadCloud, WandSparkles } from "lucide-react";

type Category = "Tops" | "Bottoms" | "Dresses" | "Outerwear" | "Shoes" | "Bags" | "Accessories";
type Item = { id:string; item_code:string; name:string; category:Category; subcategory:string|null; color:string|null; style_tags?:string[]; original_path:string; is_favorite:boolean; imageUrl?:string };
type Outfit = { id:string; name:string; occasion:string|null; is_favorite:boolean; created_at:string; illustration_path?:string|null; itemIds?:string[]; imageUrl?:string; previewItems?:Item[] };
type Event = { id:string; title:string; event_date:string; occasion:string|null; outfit_id:string|null };
type StylePlan = { title:string; style:string; occasion:string; description:string; itemIds:string[]; stylingNotes:string; previewUrl?:string; previewPath?:string };
type AvatarProfile = { profile_name:string; height_cm:number; waist_cm:number; hips_cm:number; bust_cm:number; shoulder_cm:number; torso_cm:number; leg_length_cm:number; thigh_cm:number; arm_length_cm:number };
const defaultAvatar:AvatarProfile={profile_name:"My current shape",height_cm:165,waist_cm:72,hips_cm:96,bust_cm:88,shoulder_cm:39,torso_cm:48,leg_length_cm:82,thigh_cm:54,arm_length_cm:56};
const categories:Category[]=["Tops","Bottoms","Dresses","Outerwear","Shoes","Bags","Accessories"];
const wardrobeColors=["Black","White","Cream","Beige","Brown","Gray","Charcoal","Navy","Blue","Red","Pink","Purple","Green","Yellow","Orange","Burgundy","Denim","Gold","Silver","Multicolor"];
const subcategoryOptions:Record<Category,string[]>={Tops:["Blouse","Button-down shirt","T-shirt","Tank top","Sleeveless top","Tube top","Halter top","Crop top","Knit top","Sweater","Cardigan","Bodysuit","Other"],Bottoms:["Jeans","Trousers","Wide-leg pants","Straight-leg pants","Cargo pants","Palazzo pants","Leggings","Joggers","Sweatpants","Capri pants","Bermuda shorts","Denim shorts","Tailored shorts","Athletic shorts","Shorts","Mini skirt","Midi skirt","Maxi skirt","A-line skirt","Pencil skirt","Pleated skirt","Tennis skirt","Wrap skirt","Slip skirt","Denim skirt","Cargo skirt","Skort","Other"],Dresses:["Mini dress","Midi dress","Maxi dress","Slip dress","Shirt dress","Bodycon dress","A-line dress","Other"],Outerwear:["Blazer","Jacket","Coat","Trench coat","Cardigan","Vest","Other"],Shoes:["Sneakers","Flats","Heels","Sandals","Boots","Loafers","Slippers","Other"],Bags:["Tote bag","Shoulder bag","Crossbody bag","Handbag","Clutch","Backpack","Other"],Accessories:["Belt","Scarf","Hat","Jewelry","Sunglasses","Hair accessory","Watch","Socks","Other"]};
const parseItemColors=(value:string|null|undefined)=>value?value.split(",").map(x=>x.trim()).filter(Boolean).map(x=>wardrobeColors.find(c=>c.toLowerCase()===x.toLowerCase())||x):[];
const styleCategories=["Casual","Chic","Elegant","Minimalist","Smart Casual","Workwear","Date Night","Streetwear","Creative"];
const getStyleCategory=(style:string)=>{const value=style.toLowerCase();if(/date|romantic|evening/.test(value))return "Date Night";if(/work|office|professional/.test(value))return "Workwear";if(/street|urban|edgy/.test(value))return "Streetwear";if(/minimal|clean|simple/.test(value))return "Minimalist";if(/elegant|feminine|refined|graceful/.test(value))return "Elegant";if(/smart casual/.test(value))return "Smart Casual";if(/creative|fashion-forward|bold/.test(value))return "Creative";if(/chic|polished|elevated|sophisticated/.test(value))return "Chic";return "Casual";};
const prefix:Record<Category,string>={Tops:"T",Bottoms:"B",Dresses:"D",Outerwear:"O",Shoes:"S",Bags:"G",Accessories:"A"};

export default function Home() {
  const [session,setSession]=useState<any>(null), [email,setEmail]=useState(""), [password,setPassword]=useState(""), [authMode,setAuthMode]=useState<"signin"|"signup">("signin");
  const [tab,setTab]=useState<"room"|"closet"|"planner"|"saved"|"avatar">("room"), [items,setItems]=useState<Item[]>([]), [outfits,setOutfits]=useState<Outfit[]>([]), [events,setEvents]=useState<Event[]>([]);
  const [avatar,setAvatar]=useState<AvatarProfile>(defaultAvatar),[avatarSaving,setAvatarSaving]=useState(false),[avatarImagePath,setAvatarImagePath]=useState<string|null>(null),[avatarImageUrl,setAvatarImageUrl]=useState<string|null>(null),[generatedImageUrl,setGeneratedImageUrl]=useState<string|null>(null),[generatedImagePath,setGeneratedImagePath]=useState<string|null>(null),[generating,setGenerating]=useState(false);
  const [measurementUnit,setMeasurementUnit]=useState<"cm"|"in">("cm");
  const hairstyleOptions=[{value:"original",label:"Keep original",detail:"Your reference hairstyle"},{value:"sleek-straight",label:"Sleek straight",detail:"Smooth, straight and polished"},{value:"sleek-ponytail",label:"Sleek ponytail",detail:"Neat ponytail with one loose side strand"},{value:"sleek-low-bun",label:"Sleek low bun",detail:"Low bun with a loose side strand"},{value:"sleek-high-bun",label:"Sleek high bun",detail:"High bun with a loose side strand"}];
  const [hairstyle,setHairstyle]=useState("original");
  const toDisplay=(cm:number)=>measurementUnit==="cm"?cm:cm/2.54;
  const toCentimeters=(value:number)=>measurementUnit==="cm"?value:value*2.54;
  const formatMeasurement=(cm:number)=>measurementUnit==="cm"?String(Math.round(cm*10)/10):(cm/2.54).toFixed(1);
  const [selected,setSelected]=useState<Partial<Record<Category,string>>>({}), [activeCategory,setActiveCategory]=useState<Category>("Tops");
  const [busy,setBusy]=useState(false), [message,setMessage]=useState(""), [search,setSearch]=useState(""), [outfitName,setOutfitName]=useState("A new look");
  const [eventDate,setEventDate]=useState(new Date().toISOString().slice(0,10)), [eventTitle,setEventTitle]=useState("Outfit plan"), [eventOccasion,setEventOccasion]=useState("Everyday");
  const [showEvent,setShowEvent]=useState(false);
  const [editingItem,setEditingItem]=useState<Item|null>(null),[editName,setEditName]=useState(""),[editColors,setEditColors]=useState<string[]>([]),[editCustomColor,setEditCustomColor]=useState(""),[editCategory,setEditCategory]=useState<Category>("Tops"),[editSubtype,setEditSubtype]=useState("");
  const [subcategoryFilter,setSubcategoryFilter]=useState("All"),[colorFilter,setColorFilter]=useState("All"),[styleFilter,setStyleFilter]=useState("All");
  const [stylingItem,setStylingItem]=useState<Item|null>(null),[stylePlans,setStylePlans]=useState<StylePlan[]>([]),[styling,setStyling]=useState(false),[styleMood,setStyleMood]=useState("Let AI decide"),[savedStyleFilter,setSavedStyleFilter]=useState("All");
  const [styleAnalyzingId,setStyleAnalyzingId]=useState<string|null>(null);
  const [pendingDelete,setPendingDelete]=useState<{item:Item;wasSelected:boolean}|null>(null);
  const deleteTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const supabase=useMemo(()=>supabaseConfigured()?supabaseBrowser():null,[]);
  const signedIn=Boolean(session?.user);

  useEffect(()=>{ if(!supabase)return; supabase.auth.getSession().then(({data})=>setSession(data.session)); const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,next)=>setSession(next)); return()=>subscription.unsubscribe(); },[supabase]);
  useEffect(()=>{ if(signedIn) void loadData(); },[signedIn]);
  useEffect(()=>()=>{if(deleteTimer.current)clearTimeout(deleteTimer.current);},[]);
  async function loadData(){
    if(!supabase)return; setBusy(true);
    const [i,o,e,a,links]=await Promise.all([
      supabase.from("wardrobe_items").select("*").order("created_at",{ascending:false}),
      supabase.from("outfits").select("*").order("created_at",{ascending:false}),
      supabase.from("planner_events").select("*").order("event_date",{ascending:true}),
      supabase.from("avatar_profiles").select("*").maybeSingle(),
      supabase.from("outfit_items").select("outfit_id,wardrobe_item_id")
    ]);
    if(i.error||o.error||e.error){setMessage(i.error?.message||o.error?.message||e.error?.message||"Could not load your wardrobe.");}
    const rows=(i.data||[]) as Item[];
    const withUrls=await Promise.all(rows.map(async item=>{const {data}=await supabase.storage.from("wardrobe").createSignedUrl(item.original_path,3600);return {...item,imageUrl:data?.signedUrl};}));
    setItems(withUrls);
    const itemById=new Map(withUrls.map(item=>[item.id,item]));
    const linksByOutfit=new Map<string,string[]>();
    for(const link of links.data||[]){const ids=linksByOutfit.get(link.outfit_id)||[];ids.push(link.wardrobe_item_id);linksByOutfit.set(link.outfit_id,ids);}
    const outfitsWithCovers=await Promise.all(((o.data||[]) as Outfit[]).map(async outfit=>{
      let imageUrl:string|undefined;
      if(outfit.illustration_path){const {data}=await supabase.storage.from("wardrobe").createSignedUrl(outfit.illustration_path,3600);imageUrl=data?.signedUrl;}
      const itemIds=linksByOutfit.get(outfit.id)||[];
      return {...outfit,itemIds,imageUrl,previewItems:itemIds.map(id=>itemById.get(id)).filter(Boolean) as Item[]};
    }));
    setOutfits(outfitsWithCovers); setEvents((e.data||[]) as Event[]); if(a.data){setAvatar({...defaultAvatar,...a.data});setAvatarImagePath(a.data.avatar_image_path||null);if(a.data.avatar_image_path){const {data:avatarUrl}=await supabase.storage.from("wardrobe").createSignedUrl(a.data.avatar_image_path,3600);setAvatarImageUrl(avatarUrl?.signedUrl||null);}} setBusy(false);
  }
  async function authenticate(e:React.FormEvent){
    e.preventDefault(); if(!supabase)return; setBusy(true); setMessage("");
    const result=authMode==="signup"?await supabase.auth.signUp({email,password}):await supabase.auth.signInWithPassword({email,password});
    if(result.error)setMessage(result.error.message); else if(authMode==="signup"&&!result.data.session)setMessage("Check your inbox to confirm your email, then sign in."); else setMessage("Welcome to your Lookbook.");
    setBusy(false);
  }
  async function detectColor(file:File):Promise<string|null>{
    try{
      const bitmap=await createImageBitmap(file);
      const canvas=document.createElement("canvas");canvas.width=48;canvas.height=48;
      const ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx){bitmap.close();return null;}
      ctx.drawImage(bitmap,0,0,48,48);bitmap.close();
      const pixels=ctx.getImageData(0,0,48,48).data;let r=0,g=0,b=0,n=0;
      for(let i=0;i<pixels.length;i+=16){
        const a=pixels[i+3];if(a<150)continue;
        const rr=pixels[i],gg=pixels[i+1],bb=pixels[i+2];
        const max=Math.max(rr,gg,bb),min=Math.min(rr,gg,bb);
        if(max>247&&min>232)continue;
        if(max<22)continue;
        r+=rr;g+=gg;b+=bb;n++;
      }
      if(!n)return "Black";
      r/=n;g/=n;b/=n;
      const max=Math.max(r,g,b),min=Math.min(r,g,b),avg=(r+g+b)/3;
      if(avg<48)return "Black";
      if(max-min<18){if(avg>220)return "White";if(avg>175)return "Cream";if(avg>125)return "Gray";return "Charcoal";}
      if(r>g*1.22&&r>b*1.2)return r>175&&g>105?"Coral":"Red";
      if(r>g*1.12&&g>b*1.15)return "Brown";
      if(g>r*1.12&&g>b*1.08)return "Green";
      if(b>r*1.15&&b>g*1.08)return "Blue";
      if(r>g*1.12&&b>g*1.05)return "Purple";
      if(r>145&&g>105&&b<105)return "Yellow";
      if(r>145&&g>95&&b>85)return "Beige";
      return "Multicolor";
    }catch{return null;}
  }
  async function imageForAI(file:File):Promise<string>{
    const bitmap=await createImageBitmap(file);
    const scale=Math.min(1,1024/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement("canvas");canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
    const ctx=canvas.getContext("2d");if(!ctx){bitmap.close();throw new Error("Could not prepare image");}
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
    return canvas.toDataURL("image/jpeg",0.78);
  }
  async function classifyItem(file:File):Promise<{name:string;category:Category;subcategory:string;color:string|null;styleTags:string[];confidence:number}|null>{
    if(!supabase)return null;
    try{
      const image=await imageForAI(file);
      const {data:{session:current}}=await supabase.auth.getSession();
      const response=await fetch("/api/recognize",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+current?.access_token},body:JSON.stringify({image})});
      const data=await response.json();if(!response.ok||data.error)throw new Error(data.error||"AI classification unavailable");
      return data as {name:string;category:Category;subcategory:string;color:string|null;styleTags:string[];confidence:number};
    }catch(err){
      console.warn("AI wardrobe recognition unavailable; using selected category.",err);
      return null;
    }
  }
  async function analyzeSavedItemStyles(item:Item){
    if(!supabase)return;
    setStyleAnalyzingId(item.id);setMessage("AI is reviewing the style of "+item.name+"…");
    try{
      const {data:signed,error:signedError}=await supabase.storage.from("wardrobe").createSignedUrl(item.original_path,600);
      if(signedError||!signed?.signedUrl)throw new Error("Could not access this wardrobe photo.");
      const imageResponse=await fetch(signed.signedUrl);
      if(!imageResponse.ok)throw new Error("Could not load this wardrobe photo.");
      const blob=await imageResponse.blob();
      const file=new File([blob],item.name+".jpg",{type:blob.type||"image/jpeg"});
      const guess=await classifyItem(file);
      if(!guess||guess.confidence<0.5)throw new Error("AI could not confidently identify this piece. Try a clearer photo.");
      const styleTags=guess.styleTags||[];
      const {error}=await supabase.from("wardrobe_items").update({style_tags:styleTags}).eq("id",item.id);
      if(error)throw new Error(error.message);
      setItems(v=>v.map(x=>x.id===item.id?{...x,style_tags:styleTags}:x));
      setMessage(styleTags.length?"Style tags updated: "+styleTags.join(", "):"AI couldn't assign a confident style to this piece.");
    }catch(err){setMessage(err instanceof Error?err.message:"Could not analyze this piece.");}
    finally{setStyleAnalyzingId(null);}
  }
  async function uploadFiles(files:FileList|null){
    if(!supabase||!session?.user||!files?.length)return;
    const batch=Array.from(files);setBusy(true);setMessage("Preparing your wardrobe photos…");
    let succeeded=0,aiCount=0,aiUnavailable=false;const failures:string[]=[];
    try{
      for(let index=0;index<batch.length;index++){
        const file=batch[index];
        setMessage("Recognizing piece "+(index+1)+" of "+batch.length+"…");
        if(!file.type.startsWith("image/")){failures.push(file.name+": not an image");continue;}
        if(file.size>10*1024*1024){failures.push(file.name+": over the 10 MB limit");continue;}
        const guess=await classifyItem(file);
        const category=guess&&guess.confidence>=0.5?guess.category:activeCategory;
        if(guess&&guess.confidence>=0.5)aiCount++;
        const name=guess&&guess.confidence>=0.5?guess.name:file.name.replace(/\.[^.]+$/,"");
        const color=guess?.color||await detectColor(file);
        const subcategory=guess?.subcategory||"Other";
        const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
        const path=session.user.id+"/"+crypto.randomUUID()+"-"+safeName;
        const {error:uploadError}=await supabase.storage.from("wardrobe").upload(path,file,{contentType:file.type,upsert:false});
        if(uploadError){failures.push(file.name+": "+uploadError.message);continue;}
        const {error:insertError}=await supabase.rpc("add_wardrobe_item",{
          p_name:name,
          p_category:category,
          p_subcategory:subcategory,
          p_color:color,
          p_original_path:path,
          p_style_tags:guess&&guess.confidence>=0.5?guess.styleTags:[]
        });
        if(insertError){
          await supabase.storage.from("wardrobe").remove([path]);
          failures.push(file.name+": "+insertError.message);continue;
        }
        succeeded++;
      }
      await loadData();
      setMessage(failures.length
        ? "Added "+succeeded+" of "+batch.length+" photos ("+aiCount+" AI-recognized). "+failures.length+" need another try: "+failures.slice(0,3).join(" · ")
        : "Added "+succeeded+" photos. "+aiCount+" recognized automatically.");
    }catch(err){setMessage(err instanceof Error?err.message:"The batch could not be completed.");}
    finally{setBusy(false);}
  }
  function renameItem(item:Item){setEditingItem(item);setEditName(item.name);setEditColors(parseItemColors(item.color));setEditCustomColor("");setEditCategory(item.category);setEditSubtype(item.subcategory||"Other");}
  function addCustomColor(){const color=editCustomColor.trim().replace(/\s+/g," ");if(!color)return;setEditColors(current=>current.some(value=>value.toLowerCase()===color.toLowerCase())?current:[...current,color]);setEditCustomColor("");}
  async function saveItemDetails(e:React.FormEvent){
    e.preventDefault();if(!supabase||!editingItem)return;
    const name=editName.trim(),color=editColors.join(", "),subcategory=editSubtype.trim();
    if(!name){setMessage("Please give this piece a name.");return;}
    setBusy(true);
    const {error}=await supabase.from("wardrobe_items").update({name,color:color||null,category:editCategory,subcategory:subcategory||null}).eq("id",editingItem.id);
    if(error){setMessage("Could not rename this piece: "+error.message);setBusy(false);return;}
    setItems(v=>v.map(x=>x.id===editingItem.id?{...x,name,color:color||null,category:editCategory,subcategory:subcategory||null}:x));
    setEditingItem(null);setMessage("Your wardrobe piece has been renamed.");setBusy(false);
  }
  async function saveAvatarProfile(){
    if(!supabase||!session?.user)return;setAvatarSaving(true);
    const {error}=await supabase.from("avatar_profiles").upsert({user_id:session.user.id,...avatar,avatar_image_path:avatarImagePath,updated_at:new Date().toISOString()});
    setMessage(error?"Could not save body profile: "+error.message:"Your avatar proportions have been saved.");setAvatarSaving(false);
  }
  async function uploadAvatarImage(file:File){
    if(!supabase||!session?.user)return;
    if(!file.type.startsWith("image/")){setMessage("Please choose an image file.");return;}
    setBusy(true);const path=session.user.id+"/avatar-"+crypto.randomUUID()+"-"+file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
    const {error}=await supabase.storage.from("wardrobe").upload(path,file,{contentType:file.type,upsert:false});
    if(error){setMessage(error.message);setBusy(false);return;}
    const {error:profileError}=await supabase.from("avatar_profiles").upsert({user_id:session.user.id,...avatar,avatar_image_path:path,updated_at:new Date().toISOString()});
    if(profileError){await supabase.storage.from("wardrobe").remove([path]);setMessage("The image uploaded, but its avatar profile could not be saved: "+profileError.message);setBusy(false);return;}
    if(avatarImagePath)await supabase.storage.from("wardrobe").remove([avatarImagePath]);
    const {data}=await supabase.storage.from("wardrobe").createSignedUrl(path,3600);
    setAvatarImagePath(path);setAvatarImageUrl(data?.signedUrl||null);setGeneratedImageUrl(null);setGeneratedImagePath(null);
    setMessage("Your character reference image has been saved and is ready for outfit generation.");setBusy(false);
  }
  async function generateOutfit(){
    if(!supabase||!session?.user)return;
    if(!selectedItems.length){setMessage("Choose at least one clothing piece first.");return;}
    if(selectedItems.length>20){setMessage("You can include up to 20 wardrobe pieces in one generated look. Remove a few items and try again.");return;}
    setGenerating(true);setMessage("Preparing your outfit for the AI fitting room…");
    try{
      // Recover the saved character image path from Supabase if the in-memory state is missing.
      let characterPath=avatarImagePath;
      if(!characterPath){
        const {data:profile,error:profileError}=await supabase.from("avatar_profiles").select("avatar_image_path").maybeSingle();
        if(profileError)throw new Error("Could not load your saved character image: "+profileError.message);
        characterPath=profile?.avatar_image_path||null;
        if(characterPath)setAvatarImagePath(characterPath);
      }
      if(!characterPath)throw new Error("Your avatar image is not linked to your saved profile yet. Open My Avatar, upload or re-save your character image, then try again.");
      const {data:person,error:personError}=await supabase.storage.from("wardrobe").createSignedUrl(characterPath,600);
      if(personError||!person?.signedUrl)throw new Error("Could not access your character image.");
      const garmentUrls=await Promise.all(selectedItems.map(async item=>{const {data,error}=await supabase.storage.from("wardrobe").createSignedUrl(item.original_path,600);if(error||!data?.signedUrl)throw new Error("Could not access "+item.name+".");return data.signedUrl;}));
      const {data:{session:current}}=await supabase.auth.getSession();
      const response=await fetch("/api/try-on",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+current?.access_token},body:JSON.stringify({personImageUrl:person.signedUrl,garmentImageUrls:garmentUrls,measurements:avatar,hairstyle})});
      const result=await response.json();if(!response.ok)throw new Error(result.error||"The AI fitting room could not complete this request.");
      const bytes=Uint8Array.from(atob(result.imageBase64),c=>c.charCodeAt(0));
      const generatedFile=new File([bytes],"look-"+Date.now()+".png",{type:"image/png"});
      const generatedPath=session.user.id+"/generated/"+generatedFile.name;
      const {error:saveError}=await supabase.storage.from("wardrobe").upload(generatedPath,generatedFile,{contentType:"image/png",upsert:false});
      if(saveError)throw new Error("Preview generated, but could not save it: "+saveError.message);
      const {data:savedImage}=await supabase.storage.from("wardrobe").createSignedUrl(generatedPath,3600);
      setGeneratedImagePath(generatedPath);setGeneratedImageUrl(savedImage?.signedUrl||null);setMessage("Your outfit preview is ready and saved to your private wardrobe storage.");
    }catch(err){setMessage(err instanceof Error?err.message:"Something went wrong while generating your outfit.");}
    finally{setGenerating(false);}
  }
  async function saveOutfit(){
    if(!supabase||!session?.user)return; const ids=Object.values(selected).filter(Boolean) as string[];
    if(!ids.length){setMessage("Choose at least one piece before saving.");return;}if(!generatedImagePath){setMessage("Generate the AI avatar outfit photo first. Saved looks are always saved with the finished try-on image.");return;}
    setBusy(true);setMessage("Your AI stylist is naming this look…");
    let finalName=outfitName;
    try{
      const {data:{session:current}}=await supabase.auth.getSession();
      const namingResponse=await fetch("/api/style-name",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+current?.access_token},body:JSON.stringify({pieces:ids.map(id=>{const item=items.find(piece=>piece.id===id);return item?{name:item.name,category:item.category,subcategory:item.subcategory,color:item.color}:null;}).filter(Boolean),occasion:eventOccasion})});
      const namingResult=await namingResponse.json();
      if(!namingResponse.ok||typeof namingResult.title!=="string"||!namingResult.title.trim())throw new Error(namingResult.error||"The AI could not name this outfit. Please try saving again.");
      finalName=namingResult.title.trim().slice(0,70);
      setOutfitName(finalName);
    }catch(nameError){setMessage(nameError instanceof Error?nameError.message:"Could not generate an outfit name.");setBusy(false);return;}
    const {data,error}=await supabase.from("outfits").insert({user_id:session.user.id,name:finalName,illustration_path:generatedImagePath}).select().single();
    if(error||!data){setMessage(error?.message||"Could not save look.");setBusy(false);return;}
    const {error:linkError}=await supabase.from("outfit_items").insert(ids.map(wardrobe_item_id=>({outfit_id:data.id,wardrobe_item_id,user_id:session.user.id})));
    if(linkError){await supabase.from("outfits").delete().eq("id",data.id);setMessage(linkError.message);}else{setMessage("Look saved to your collection.");await loadData();}
    setBusy(false);
  }
  async function addPlan(){
    if(!supabase||!session?.user)return;const ids=Object.values(selected).filter(Boolean) as string[];
    if(!ids.length){setMessage("Choose pieces and save the look before planning it.");return;}
    setBusy(true);const {data:outfit,error}=await supabase.from("outfits").insert({user_id:session.user.id,name:outfitName,occasion:eventOccasion}).select().single();
    if(error||!outfit){setMessage(error?.message||"Could not save outfit.");setBusy(false);return;}
    const link=await supabase.from("outfit_items").insert(ids.map(wardrobe_item_id=>({outfit_id:outfit.id,wardrobe_item_id,user_id:session.user.id})));
    const plan=link.error?link:await supabase.from("planner_events").insert({user_id:session.user.id,outfit_id:outfit.id,event_date:eventDate,title:eventTitle,occasion:eventOccasion});
    if(plan.error)setMessage(plan.error.message);else{setMessage("Added to your planner.");setShowEvent(false);await loadData();}setBusy(false);
  }
  async function generateStylePlans(anchor:Item){
    if(!supabase||!session?.user)return;
    if(items.length<2){setMessage("Add at least one more wardrobe piece so your stylist has something to work with.");return;}
    setStyling(true);setStylePlans([]);setStylingItem(anchor);setMessage("");
    try{
      // Outfit combinations are useful even when the avatar image is missing.
      // Only the optional portrait-rendering step below depends on that image.
      const pieces=await Promise.all(items.map(async item=>{
        const {data,error}=await supabase!.storage.from("wardrobe").createSignedUrl(item.original_path,600);
        if(error||!data?.signedUrl)throw new Error("Could not access "+item.name+". Refresh your closet and try again.");
        return {id:item.id,name:item.name,category:item.category,subcategory:item.subcategory,color:item.color,imageUrl:data.signedUrl};
      }));
      const {data:{session:current}}=await supabase.auth.getSession();
      const response=await fetch("/api/style-plan",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+current?.access_token},body:JSON.stringify({anchorId:anchor.id,mood:styleMood,pieces})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Your AI stylist could not build the outfit plans.");
      const plans=Array.isArray(result.plans)?result.plans as StylePlan[]:[];
      if(!plans.length)throw new Error("No complete outfit plans were returned. Try another piece.");
      // Show the styling combinations immediately; avatar rendering is a separate,
      // slower step and must not block the useful outfit ideas from appearing.
      setStylePlans(plans);
      let characterPath=avatarImagePath;
      if(!characterPath){
        const {data:profile,error}=await supabase.from("avatar_profiles").select("avatar_image_path").maybeSingle();
        if(error)throw new Error("Your outfit ideas are ready, but the avatar profile could not be loaded: "+error.message);
        characterPath=profile?.avatar_image_path||null;
        if(characterPath)setAvatarImagePath(characterPath);
      }
      if(!characterPath){
        setMessage("Your outfit ideas are ready. Add a full-body character image in My Avatar whenever you want the optional previews.");
        return;
      }
      const {data:person,error:personError}=await supabase.storage.from("wardrobe").createSignedUrl(characterPath,600);
      if(personError||!person?.signedUrl){
        setMessage("Your outfit ideas are ready, but the avatar photo could not be opened. You can still wear the combinations.");
        return;
      }
      setMessage("Your outfit ideas are ready. Preparing avatar previews…");
      const rendered=await Promise.all(plans.map(async(plan,index)=>{
        try{
          const planItems=plan.itemIds.map(id=>items.find(item=>item.id===id)).filter(Boolean) as Item[];
          const garmentUrls=planItems.map(item=>{
            const piece=pieces.find(p=>p.id===item.id);
            if(!piece)throw new Error("Missing photo for "+item.name);
            return piece.imageUrl;
          });
          const previewResponse=await fetch("/api/try-on",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+current?.access_token},body:JSON.stringify({personImageUrl:person.signedUrl,garmentImageUrls:garmentUrls,measurements:avatar,hairstyle})});
          const preview=await previewResponse.json();
          if(!previewResponse.ok)throw new Error(preview.error||"Could not render look "+(index+1)+".");
          const bytes=Uint8Array.from(atob(preview.imageBase64),c=>c.charCodeAt(0));
          const file=new File([bytes],"stylist-look-"+Date.now()+"-"+index+".png",{type:"image/png"});
          const path=session.user.id+"/generated/"+crypto.randomUUID()+"-"+file.name;
          const {error:uploadError}=await supabase!.storage.from("wardrobe").upload(path,file,{contentType:"image/png",upsert:false});
          if(uploadError)throw new Error("Could not save look "+(index+1)+": "+uploadError.message);
          const {data:saved}=await supabase!.storage.from("wardrobe").createSignedUrl(path,3600);
          const updated={...plan,previewUrl:saved?.signedUrl,previewPath:path};
          setStylePlans(current=>current.map((entry,i)=>i===index?updated:entry));
          return updated;
        }catch(previewError){
          console.warn("Stylist preview failed for look "+(index+1),previewError);
          return {...plan,previewError:previewError instanceof Error?previewError.message:"Avatar preview unavailable"};
        }
      }));
      const ready=rendered.filter(plan=>plan.previewUrl).length;
      setMessage(ready===rendered.length
        ? "Your outfit ideas and avatar previews are ready."
        : "Your outfit ideas are ready. "+ready+" of "+rendered.length+" avatar previews loaded; you can still wear the styling combinations.");
    }catch(err){setMessage(err instanceof Error?err.message:"AI styling failed.");}
    finally{setStyling(false);}
  }
  async function saveStylePlan(plan:StylePlan){
    if(!supabase||!session?.user||!plan.previewPath){setMessage("Generate the avatar preview before saving this styling idea.");return;}
    setBusy(true);
    const category=getStyleCategory(plan.style);
    const {data:outfit,error}=await supabase.from("outfits").insert({user_id:session.user.id,name:plan.title,occasion:"Style: "+category,illustration_path:plan.previewPath}).select().single();
    if(error||!outfit){setMessage(error?.message||"Could not save this styling idea.");setBusy(false);return;}
    const {error:linkError}=await supabase.from("outfit_items").insert(plan.itemIds.map(wardrobe_item_id=>({outfit_id:outfit.id,wardrobe_item_id,user_id:session.user.id})));
    if(linkError){await supabase.from("outfits").delete().eq("id",outfit.id);setMessage("Could not save the outfit pieces: "+linkError.message);}
    else{setMessage("Styling idea saved under "+category+".");await loadData();}
    setBusy(false);
  }
  function wearSavedStyle(outfit:Outfit){
    wearStylePlan({title:outfit.name,style:(outfit.occasion||"Style: Casual").replace(/^Style:\s*/,""),occasion:"Everyday",description:"A saved outfit combination from your wardrobe.",itemIds:outfit.itemIds||[],stylingNotes:"Previously saved styling idea.",previewUrl:outfit.imageUrl,previewPath:outfit.illustration_path||undefined});
  }
  function wearStylePlan(plan:StylePlan){
    const next:Partial<Record<Category,string>>={};
    for(const id of plan.itemIds){const item=items.find(x=>x.id===id);if(item)next[item.category]=item.id;}
    setSelected(next);setOutfitName(plan.title);setGeneratedImageUrl(plan.previewUrl||null);setGeneratedImagePath(plan.previewPath||null);
    setStylingItem(null);setTab("room");setMessage("Your stylist's "+plan.style.toLowerCase()+" look is ready on your avatar in the Dressing Room.");
  }
  async function finalizePendingDelete(item:Item){
    if(!supabase)return;
    const {error}=await supabase.from("wardrobe_items").delete().eq("id",item.id);
    if(error){setItems(v=>v.some(x=>x.id===item.id)?v:[item,...v]);setMessage("The piece could not be deleted, so it has been restored: "+error.message);return;}
    const {error:storageError}=await supabase.storage.from("wardrobe").remove([item.original_path]);
    setMessage(storageError?"The wardrobe record was deleted, but its photo could not be removed from storage: "+storageError.message:"Piece permanently deleted.");
  }
  async function deleteItem(item:Item){
    if(!supabase)return;
    if(deleteTimer.current&&pendingDelete){clearTimeout(deleteTimer.current);deleteTimer.current=null;await finalizePendingDelete(pendingDelete.item);}
    const wasSelected=selected[item.category]===item.id;
    setItems(v=>v.filter(x=>x.id!==item.id));
    setSelected(v=>{const next={...v};if(next[item.category]===item.id)delete next[item.category];return next;});
    setPendingDelete({item,wasSelected});
    setMessage(item.name+" was removed from your closet.");
    deleteTimer.current=setTimeout(()=>{
      deleteTimer.current=null;
      setPendingDelete(current=>{if(current?.item.id===item.id){void finalizePendingDelete(item);return null;}return current;});
    },8000);
  }
  function undoDelete(){
    if(!pendingDelete)return;
    if(deleteTimer.current)clearTimeout(deleteTimer.current);
    deleteTimer.current=null;
    const {item,wasSelected}=pendingDelete;
    setItems(v=>v.some(x=>x.id===item.id)?v:[item,...v]);
    if(wasSelected)setSelected(v=>v[item.category]?v:{...v,[item.category]:item.id});
    setPendingDelete(null);
    setMessage("Restored "+item.name+" with its original photo and saved details.");
  }
  async function toggleFavorite(item:Item){
    if(!supabase)return;await supabase.from("wardrobe_items").update({is_favorite:!item.is_favorite}).eq("id",item.id);setItems(v=>v.map(x=>x.id===item.id?{...x,is_favorite:!x.is_favorite}:x));
  }
  async function deleteOutfit(id:string){if(!supabase)return;await supabase.from("outfits").delete().eq("id",id);setOutfits(v=>v.filter(x=>x.id!==id));}
  async function openOutfit(id:string){
    if(!supabase)return;const {data}=await supabase.from("outfit_items").select("wardrobe_item_id").eq("outfit_id",id);const outfit=outfits.find(x=>x.id===id);if(!data||!outfit)return;
    const next:Partial<Record<Category,string>>={};for(const row of data){const item=items.find(x=>x.id===row.wardrobe_item_id);if(item)next[item.category]=item.id;}setSelected(next);setOutfitName(outfit.name);setGeneratedImagePath(outfit.illustration_path||null);setGeneratedImageUrl(outfit.imageUrl||null);setTab("room");
  }
  const filtered=items.filter(x=>(x.name+" "+x.item_code+" "+(x.color||"")+" "+(x.style_tags||[]).join(" ")).toLowerCase().includes(search.toLowerCase()));
  const selectedItems=categories.map(c=>items.find(i=>i.id===selected[c])).filter(Boolean) as Item[];
  if(!supabaseConfigured())return <main className="setup"><div className="setup-card"><span className="eyebrow">THE LOOKBOOK · PRIVATE WARDROBE</span><h1>Your wardrobe,<br/><i>reimagined.</i></h1><p>Connect your Supabase project to begin. Add the project URL and publishable key to your local environment.</p><code>NEXT_PUBLIC_SUPABASE_URL</code><code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code><p className="muted">The project schema and private wardrobe bucket have been prepared.</p></div></main>;
  if(!signedIn)return <main className="auth-shell"><div className="auth-brand"><span className="eyebrow">A PERSONAL STYLE JOURNAL</span><h1>THE<br/><i>LOOKBOOK</i></h1><p>Get dressed with intention.</p></div><form className="auth-card" onSubmit={authenticate}><span className="eyebrow">{authMode==="signin"?"WELCOME BACK":"YOUR STYLE STORY STARTS HERE"}</span><h2>{authMode==="signin"?"Sign in to your closet":"Create your account"}</h2><label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email"/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength={6} required autoComplete={authMode==="signin"?"current-password":"new-password"}/></label><button className="primary wide" disabled={busy}>{busy?"Please wait…":authMode==="signin"?"Enter your Lookbook":"Create account"}</button>{message&&<p className="notice">{message}</p>}<button type="button" className="text-button" onClick={()=>{setAuthMode(authMode==="signin"?"signup":"signin");setMessage("");}}>{authMode==="signin"?"New here? Create an account":"Already have an account? Sign in"}</button><p className="fine">Your wardrobe is private to your account.</p></form></main>;

  return <main className="app-shell">
    <header className="topbar"><a className="wordmark" href="#" onClick={e=>{e.preventDefault();setTab("room")}}>THE <i>LOOKBOOK</i></a><div className="top-actions"><span className="user-email">{session.user.email}</span><button className="icon-button" title="Sign out" onClick={()=>supabase?.auth.signOut()}><LogOut size={17}/></button></div></header>
    <div className="page-wrap"><aside className="sidebar"><div className="side-intro"><span className="eyebrow">YOUR PERSONAL WARDROBE</span><h2>Wear what<br/><i>feels like you.</i></h2><p>A little space to collect, combine and plan the pieces you love.</p></div><nav><button className={tab==="room"?"active":""} onClick={()=>setTab("room")}><WandSparkles/> Dressing room</button><button className={tab==="closet"?"active":""} onClick={()=>setTab("closet")}><Shirt/> My closet <small>{items.length}</small></button><button className={tab==="planner"?"active":""} onClick={()=>setTab("planner")}><CalendarDays/> Outfit planner</button><button className={tab==="saved"?"active":""} onClick={()=>setTab("saved")}><Heart/> Saved looks <small>{outfits.length}</small></button><button className={tab==="avatar"?"active":""} onClick={()=>setTab("avatar")}><Sparkles/> My avatar</button></nav><div className="sidebar-note"><Sparkles size={15}/><span>Your style, one thoughtful outfit at a time.</span></div></aside>
    <section className="content">
      {message&&<div className="toast" role="status"><span>{message}</span><div className="toast-actions">{pendingDelete&&<button type="button" className="toast-undo" onClick={undoDelete}>Undo</button>}<button type="button" aria-label="Dismiss notification" onClick={()=>setMessage("")}>×</button></div></div>}
      {tab==="room"&&<><div className="section-heading"><div><span className="eyebrow">THE DAILY EDIT</span><h1>Dressing <i>room</i></h1><p>Build a look from the pieces you already own.</p></div><div className="room-actions"><button className="outline" onClick={()=>setTab("avatar")}>Customize avatar</button><button className="outline" onClick={()=>{setSelected({});setGeneratedImageUrl(null);setGeneratedImagePath(null);setMessage("Your outfit selection has been reset.");}}>Reset look</button></div></div>
        <div className="studio"><div className="studio-art"><div className="art-topline"><span>LOOK NO. 001</span><span>YOUR STYLE CANVAS</span></div><div className="canvas-empty">{generatedImageUrl?<img className="generated-look" src={generatedImageUrl} alt="AI-generated outfit preview"/>:avatarImageUrl?<img className="avatar-full-reference dressing-avatar" src={avatarImageUrl} alt="Your full-body avatar in the dressing room"/>:<><div className="canvas-mark"><Sparkles size={26}/></div><h3>Your next look<br/><i>starts here.</i></h3><p>Select pieces from your wardrobe to compose an outfit.</p><div className="selected-chips">{selectedItems.length?selectedItems.map(x=><span key={x.id}>{x.name}</span>):<span>YOUR OUTFIT PREVIEW</span>}</div></>}</div><div className="art-foot"><span>THE LOOKBOOK</span><span>01 / PERSONAL STYLE</span></div></div>
          <div className="studio-controls"><div className="hairstyle-panel"><div className="hairstyle-heading"><span className="eyebrow">HAIR STUDIO</span><span>YOUR STYLE, YOUR WAY</span></div><p>Choose a polished straight-hair look. No curls or waves.</p><div className="hairstyle-options">{hairstyleOptions.map(option=><button type="button" key={option.value} className={hairstyle===option.value?"hairstyle-option active":"hairstyle-option"} onClick={()=>{setHairstyle(option.value);setGeneratedImageUrl(null);}}><b>{option.label}</b><small>{option.detail}</small></button>)}</div><small className="hairstyle-note">The loose side strand is kept subtle on the ponytail and bun styles. Your avatar’s face, identity and hair colour stay consistent.</small></div><div className="control-title"><span className="eyebrow">WARDROBE RAIL</span><span>{items.length} PIECES</span></div><div className="category-tabs">{categories.map(c=><button key={c} className={activeCategory===c?"chosen":""} onClick={()=>{setActiveCategory(c);setSubcategoryFilter("All");setColorFilter("All");}}>{c}</button>)}</div><div className="rail">{items.filter(x=>x.category===activeCategory).map(item=><button key={item.id} className={"rail-item "+(selected[activeCategory]===item.id?"picked":"")} onClick={()=>{setSelected(v=>({...v,[activeCategory]:item.id}));setGeneratedImageUrl(null);setGeneratedImagePath(null);}}>{item.imageUrl?<img src={item.imageUrl} alt={item.name}/>:<div className="thumb-placeholder"><Shirt/></div>}<span>{item.item_code}</span><b>{item.name}</b>{selected[activeCategory]===item.id&&<em><Check size={12}/></em>}</button>)}{!items.some(x=>x.category===activeCategory)&&<div className="rail-empty"><span>Nothing here just yet.</span><button onClick={()=>setTab("closet")}>Add a piece <ChevronRight size={14}/></button></div>}</div><div className="control-bottom"><span>{selectedItems.length} pieces selected</span><div className="room-primary-actions"><button className="outline" onClick={generateOutfit} disabled={generating||busy}>{generating?"Generating…":"Generate outfit"} <Sparkles size={14}/></button><button className="primary" onClick={saveOutfit} disabled={busy}>Save look <Heart size={15}/></button></div></div><button className="planner-link" onClick={()=>setShowEvent(true)}>Add this look to your planner <ChevronRight size={14}/></button></div></div>
        <div className="render-note"><Sparkles size={17}/><div><b>Character styling studio</b><p>OpenAI powers garment recognition and character-based outfit generation. Add your private OpenAI API key in Vercel to activate these features.</p></div><span className="status-pill">IN DEVELOPMENT</span></div>
      </>}
      {tab==="avatar"&&<><div className="section-heading"><div><span className="eyebrow">YOUR PERSONAL FIT MODEL</span><h1>My <i>avatar</i></h1><p>Adjust your proportions as your body changes. Add a full-body character image to power virtual try-on.</p></div><button className="outline" onClick={()=>setAvatar(defaultAvatar)}>Reset</button></div><div className="avatar-studio"><div className="avatar-preview"><span className="eyebrow">BODY PROFILE · LIVE PREVIEW</span>{avatarImageUrl?<img className="avatar-full-reference" src={avatarImageUrl} alt="Your full-body Korean manhwa character reference"/>:<div className="avatar-empty-reference"><Sparkles size={28}/><h3>Your character<br/><i>belongs here.</i></h3><p>Upload a full-body Korean manhwa-style character image to establish the look. We’ll keep this character as your consistent reference.</p></div>}<p>A proportion guide, not a body scan or exact clothing-fit simulation.</p></div><div className="avatar-settings"><div className="avatar-profile-heading"><div><span className="eyebrow">BODY STUDIO</span><h2>Shape & proportions</h2></div><span className="profile-chip">PRIVATE PROFILE</span></div><label className="profile-name">Character reference image<input type="file" accept="image/*" onChange={e=>{const file=e.target.files?.[0];if(file)void uploadAvatarImage(file);}} disabled={busy}/>{avatarImageUrl&&<img className="avatar-reference-thumb" src={avatarImageUrl} alt="Saved character reference"/>}</label><label className="profile-name">Profile name<input value={avatar.profile_name} onChange={e=>setAvatar(v=>({...v,profile_name:e.target.value}))}/></label><div className="unit-switch" role="group" aria-label="Measurement unit"><span>Measurements</span><div><button type="button" className={measurementUnit==="cm"?"active":""} onClick={()=>setMeasurementUnit("cm")}>CM</button><button type="button" className={measurementUnit==="in"?"active":""} onClick={()=>setMeasurementUnit("in")}>IN</button></div></div><div className="measure-grid">{([ ["height_cm","Height",130,205],["bust_cm","Bust",65,130],["waist_cm","Waist",50,125],["hips_cm","Hips",65,145],["shoulder_cm","Shoulder width",30,55],["torso_cm","Torso length",35,70],["leg_length_cm","Leg length",60,115],["thigh_cm","Thigh",35,85],["arm_length_cm","Arm length",40,75]] as const).map(([key,label,minCm,maxCm])=>{const min=toDisplay(minCm),max=toDisplay(maxCm),step=measurementUnit==="cm"?0.5:0.1,value=toDisplay(avatar[key]);return <label className="measure-control" key={key}><span>{label}</span><b>{formatMeasurement(avatar[key])} {measurementUnit}</b><input type="range" min={min} max={max} step={step} value={value} onChange={e=>setAvatar(v=>({...v,[key]:toCentimeters(Number(e.target.value))}))}/><small>{formatMeasurement(minCm)}–{formatMeasurement(maxCm)} {measurementUnit}</small></label>;})}</div><div className="avatar-actions"><button className="primary" onClick={saveAvatarProfile} disabled={avatarSaving}>{avatarSaving?"Saving…":"Save body profile"}</button><button className="outline" onClick={()=>setAvatar(defaultAvatar)}>Reset values</button></div></div></div><div className="render-note"><Sparkles size={17}/><div><b>One avatar, changing with you</b><p>Your saved measurements will become the body-proportion reference for the character renderer. Exact garment drape and fit will still need a dedicated virtual try-on engine.</p></div></div></>}
      {tab==="closet"&&<><div className="section-heading"><div><span className="eyebrow">THE PIECES THAT MAKE YOU</span><h1>My <i>closet</i></h1><p>A digital home for the clothes you actually own.</p></div><label className="primary upload-button"><UploadCloud size={16}/> Add pieces<input type="file" accept="image/*" multiple onChange={e=>uploadFiles(e.target.files)} disabled={busy}/></label></div><div className="closet-tools"><div className="searchbox"><Search size={16}/><input placeholder="Search your wardrobe…" value={search} onChange={e=>{setSearch(e.target.value);setSubcategoryFilter("All");setColorFilter("All");}}/></div><span>{filtered.length} ITEMS</span></div><div className="filter-row">{categories.map(c=><button key={c} className={activeCategory===c?"chosen":""} onClick={()=>{setActiveCategory(c);setSubcategoryFilter("All");setColorFilter("All");}}>{c} <small>{items.filter(x=>x.category===c).length}</small></button>)}</div><div className="closet-filters"><label>TYPE<select value={subcategoryFilter} onChange={e=>setSubcategoryFilter(e.target.value)}><option>All</option>{Array.from(new Set(items.filter(x=>x.category===activeCategory&&x.subcategory).map(x=>x.subcategory as string))).sort().map(v=><option key={v}>{v}</option>)}</select></label><label>COLOUR<select value={colorFilter} onChange={e=>setColorFilter(e.target.value)}><option>All</option>{Array.from(new Set([...wardrobeColors,...items.flatMap(item=>parseItemColors(item.color))])).sort((a,b)=>a.localeCompare(b)).map(v=><option key={v}>{v}</option>)}</select></label><label>STYLE<select value={styleFilter} onChange={e=>setStyleFilter(e.target.value)}><option value="All">All styles</option>{styleCategories.map(v=><option key={v}>{v}</option>)}</select></label><button className="clear-filters" onClick={()=>{setSubcategoryFilter("All");setColorFilter("All");setStyleFilter("All");}}>Clear filters</button></div><div className="closet-grid">{filtered.filter(x=>x.category===activeCategory&&(subcategoryFilter==="All"||x.subcategory===subcategoryFilter)&&(colorFilter==="All"||parseItemColors(x.color).includes(colorFilter))&&(styleFilter==="All"||(x.style_tags||[]).includes(styleFilter))).map(item=><article className="closet-card" key={item.id}><div className="closet-photo">{item.imageUrl?<img src={item.imageUrl} alt={item.name}/>:<Shirt/>}<button className="favorite" onClick={()=>toggleFavorite(item)}><Heart size={16} fill={item.is_favorite?"currentColor":"none"}/></button></div><div className="closet-meta"><span>{item.item_code} · {item.category}{item.color?" · "+item.color:""}</span><b>{item.name}</b>{item.style_tags?.length?<div className="item-style-tags">{item.style_tags.map(tag=><span key={tag}>{tag}</span>)}</div>:<small className="style-pending">Style tags not available yet</small>}<div className="item-actions"><button onClick={()=>void analyzeSavedItemStyles(item)} disabled={styleAnalyzingId===item.id} aria-label={"Analyze styles for "+item.name} title="Analyze style with AI">{styleAnalyzingId===item.id?"…":"AI style"}</button><button onClick={()=>renameItem(item)} aria-label={"Edit "+item.name} title="Edit name and colour"><span aria-hidden="true">✎</span></button><button onClick={()=>void generateStylePlans(item)} aria-label={"Style "+item.name+" with AI"} title="Style this piece with AI" disabled={styling}><WandSparkles size={14}/></button><button onClick={()=>deleteItem(item)} aria-label={"Delete "+item.name}><Trash2 size={14}/></button></div></div></article>)}</div>{!items.length&&<div className="empty-state"><UploadCloud size={28}/><h3>Your closet is waiting.</h3><p>Upload a few clothing photos to start building your digital wardrobe.</p><label className="outline">Choose photos<input type="file" accept="image/*" multiple onChange={e=>uploadFiles(e.target.files)} hidden/></label></div>}</>}
      {tab==="saved"&&<><div className="section-heading"><div><span className="eyebrow">YOUR PERSONAL ARCHIVE</span><h1>Saved <i>looks</i></h1><p>AI-generated outfit portraits, with the pieces saved alongside each look.</p></div><span className="saved-count">{outfits.length} {outfits.length===1?"LOOK":"LOOKS"}</span></div><div className="saved-grid">{outfits.map(o=><article className="saved-card" key={o.id}><button type="button" className="saved-cover" onClick={()=>openOutfit(o.id)} aria-label={"Open "+o.name}>{o.imageUrl?<img src={o.imageUrl} alt={o.name+" AI-generated avatar wearing this outfit"}/>:<div className="saved-no-cover"><Sparkles size={25}/><span>AI OUTFIT PHOTO NOT SAVED</span><small>Open this look, select the pieces and generate its avatar photo.</small></div>}<span className="saved-open-hint">VIEW LOOK <ChevronRight size={13}/></span></button><div className="saved-card-meta"><span className="eyebrow">{new Date(o.created_at).toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"})}</span><h3>{o.name}</h3><p>{o.occasion||"Personal style"} · {o.previewItems?.length||0} pieces</p><div className="saved-piece-strip" aria-label="Pieces worn in this look">{o.previewItems?.map(item=><span key={item.id} title={item.name}>{item.imageUrl?<img src={item.imageUrl} alt={item.name}/>:<Shirt/>}</span>)}</div><div className="saved-actions"><button className="outline" onClick={()=>openOutfit(o.id)}>Wear this look</button><button className="icon-button" onClick={()=>deleteOutfit(o.id)} aria-label={"Delete "+o.name}><Trash2 size={15}/></button></div></div></article>)}</div>{!outfits.length&&<div className="empty-state"><Heart size={27}/><h3>Your visual style archive starts here.</h3><p>Generate an AI avatar photo in the Dressing Room, then save the look. The avatar photo will be the main image; garment thumbnails will only be reminders of what you wore.</p></div>}</>}
      {tab==="planner"&&<><div className="section-heading"><div><span className="eyebrow">A LITTLE PLAN, A LOT LESS WHAT-TO-WEAR</span><h1>Outfit <i>planner</i></h1><p>Give your future self one less decision to make.</p></div><button className="primary" onClick={()=>setShowEvent(true)}><Plus size={16}/> Plan a look</button></div><div className="planner-list">{events.map(ev=><article key={ev.id} className="planner-card"><div className="date-block"><b>{new Date(ev.event_date+"T12:00:00").getDate()}</b><span>{new Date(ev.event_date+"T12:00:00").toLocaleDateString(undefined,{month:"short"})}</span></div><div><h3>{ev.title}</h3><p>{ev.occasion||"Planned outfit"} · {ev.event_date}</p></div>{ev.outfit_id&&<button className="outline" onClick={()=>openOutfit(ev.outfit_id!)}>Open look</button>}</article>)}</div>{!events.length&&<div className="empty-state"><CalendarDays size={28}/><h3>Your calendar, with more intention.</h3><p>Plan an outfit from the dressing room to see it here.</p><button className="outline" onClick={()=>setShowEvent(true)}>Create a plan</button></div>}</>}
    </section></div>
    <nav className="mobile-nav"><button className={tab==="room"?"active":""} onClick={()=>setTab("room")}><WandSparkles/><span>Dress</span></button><button className={tab==="closet"?"active":""} onClick={()=>setTab("closet")}><Shirt/><span>Closet</span></button><button className={tab==="planner"?"active":""} onClick={()=>setTab("planner")}><CalendarDays/><span>Planner</span></button><button className={tab==="saved"?"active":""} onClick={()=>setTab("saved")}><Heart/><span>Saved</span></button></nav>
    {stylingItem&&<div className="modal-backdrop stylist-backdrop" onClick={()=>{if(!styling)setStylingItem(null);}}><section className="event-modal stylist-modal" onClick={e=>e.stopPropagation()}><button type="button" className="modal-close" onClick={()=>{if(!styling)setStylingItem(null);}}>×</button><span className="eyebrow">YOUR PERSONAL AI STYLIST</span><h2>Style this <i>piece.</i></h2><div className="stylist-anchor">{stylingItem.imageUrl?<img src={stylingItem.imageUrl} alt={stylingItem.name}/>:<Shirt/>}<div><b>{stylingItem.name}</b><span>{stylingItem.color||"Colour not set"} · {stylingItem.subcategory||stylingItem.category}</span><small>This piece stays in every outfit plan.</small></div></div>
      <div className="saved-style-section"><div className="saved-style-heading"><div><span className="eyebrow">YOUR STYLE LIBRARY</span><h3>Saved ideas for this piece</h3></div><span>{outfits.filter(o=>(o.occasion||"").startsWith("Style: ")&&(o.itemIds||[]).includes(stylingItem.id)).length} saved</span></div>
      <div className="style-filter-chips"><button className={savedStyleFilter==="All"?"active":""} onClick={()=>setSavedStyleFilter("All")}>All</button>{styleCategories.map(category=><button key={category} className={savedStyleFilter===category?"active":""} onClick={()=>setSavedStyleFilter(category)}>{category}</button>)}</div>
      <div className="saved-style-grid">{outfits.filter(o=>(o.occasion||"").startsWith("Style: ")&&(o.itemIds||[]).includes(stylingItem.id)&&(savedStyleFilter==="All"||o.occasion==="Style: "+savedStyleFilter)).map(outfit=><article className="saved-style-card" key={outfit.id}><button type="button" className="saved-style-preview" onClick={()=>wearSavedStyle(outfit)}>{outfit.imageUrl?<img src={outfit.imageUrl} alt={outfit.name}/>:<Sparkles/>}</button><div><b>{outfit.name}</b><small>{(outfit.occasion||"").replace(/^Style:\s*/,"")}</small><button type="button" className="text-button" onClick={()=>wearSavedStyle(outfit)}>Wear this <ChevronRight size={13}/></button></div></article>)}
      {!outfits.some(o=>(o.occasion||"").startsWith("Style: ")&&(o.itemIds||[]).includes(stylingItem.id)&&(savedStyleFilter==="All"||o.occasion==="Style: "+savedStyleFilter))&&<p className="saved-style-empty">No saved ideas in this category yet. Generate a few looks and save the ones you love.</p>}</div></div>
      <label className="stylist-mood">Style direction<input value={styleMood==="Let AI decide"?"":styleMood} onChange={e=>setStyleMood(e.target.value.trim()?e.target.value:"Let AI decide")} placeholder="Any aesthetic, vibe or occasion — or leave blank for AI to decide" maxLength={120}/><small>Try anything: quiet luxury, coquette, old money, street style, romantic minimalism, office siren, or your own idea.</small></label>
      {styling?<div className="stylist-loading"><Sparkles size={24}/><b>Your stylist is checking your closet…</b><span>Matching colours, silhouettes and finishing pieces.</span></div>:stylePlans.length?<div className="stylist-plans">{stylePlans.map((plan,index)=><article className="stylist-plan" key={index}><div className="stylist-plan-top"><div><span className="eyebrow">LOOK 0{index+1} · {getStyleCategory(plan.style).toUpperCase()}</span><h3>{plan.title}</h3><small>{plan.style}</small></div><div className="stylist-plan-actions"><button className="outline" onClick={()=>void saveStylePlan(plan)} disabled={busy||!plan.previewPath}>Save idea <Heart size={13}/></button><button className="primary" onClick={()=>wearStylePlan(plan)}>Wear this <ChevronRight size={14}/></button></div></div><p>{plan.description}</p>{plan.previewUrl?<div className="stylist-plan-model"><img src={plan.previewUrl} alt={plan.title+" shown on your full-body avatar"}/><span>YOUR AVATAR · COMPLETE LOOK</span></div>:<div className="stylist-plan-model-placeholder"><Sparkles size={18}/> Full-body avatar preview unavailable</div>}<div className="stylist-plan-pieces">{plan.itemIds.map(id=>{const piece=items.find(x=>x.id===id);return piece?<span key={id} title={piece.name}>{piece.imageUrl?<img src={piece.imageUrl} alt={piece.name}/>:<Shirt/>}<small>{piece.name}</small></span>:null;})}</div><div className="stylist-tip"><b>Stylist tip</b> {plan.stylingNotes}</div></article>)}</div>:<div className="stylist-loading"><Sparkles size={24}/><b>Ready to style your closet?</b><span>Choose a direction and let AI build four outfits around this piece.</span></div>}
      {message&&!styling&&<p className="stylist-feedback" role="status">{message}</p>}
      <div className="stylist-footer"><button className="outline" onClick={()=>void generateStylePlans(stylingItem)} disabled={styling||items.length<2}>{styling?"Styling…":"Generate outfit ideas"} <Sparkles size={14}/></button></div></section></div>}
    {editingItem&&<div className="modal-backdrop item-edit-backdrop" onClick={()=>setEditingItem(null)}><form className="event-modal item-edit-modal" onClick={e=>e.stopPropagation()} onSubmit={saveItemDetails}><button type="button" className="modal-close" onClick={()=>setEditingItem(null)}>×</button><span className="eyebrow">MAKE IT YOURS</span><h2>Edit this <i>piece.</i></h2><div className="item-edit-fields"><label>Item name<input value={editName} onChange={e=>setEditName(e.target.value)} required maxLength={80}/></label><label>Category<select value={editCategory} onChange={e=>{setEditCategory(e.target.value as Category);setEditSubtype("Other");}}>{categories.map(category=><option key={category} value={category}>{category}</option>)}</select></label><fieldset className="color-picker"><legend>Colours <small>Select all that apply</small></legend><div>{Array.from(new Set([...wardrobeColors,...editColors])).map(color=><label key={color}><input type="checkbox" checked={editColors.includes(color)} onChange={e=>setEditColors(v=>e.target.checked?[...v,color]:v.filter(x=>x!==color))}/><span>{color}</span></label>)}</div><div className="custom-color-entry"><input aria-label="Custom colour or pattern" placeholder="Type a colour or pattern (e.g. Sage Green, Camouflage)" value={editCustomColor} onChange={e=>setEditCustomColor(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();addCustomColor();}}}/><button type="button" className="outline" onClick={addCustomColor} disabled={!editCustomColor.trim()}>Add colour</button></div>{editColors.filter(color=>!wardrobeColors.some(preset=>preset.toLowerCase()===color.toLowerCase())).length>0&&<p className="custom-color-note">Custom: {editColors.filter(color=>!wardrobeColors.some(preset=>preset.toLowerCase()===color.toLowerCase())).join(" · ")}</p>}</fieldset><label>Garment type<select value={editSubtype} onChange={e=>setEditSubtype(e.target.value)}>{Array.from(new Set([editSubtype,...subcategoryOptions[editCategory]])).map(type=><option key={type} value={type}>{type}</option>)}</select></label></div><div className="item-edit-actions"><button type="button" className="outline" onClick={()=>setEditingItem(null)}>Cancel</button><button type="submit" className="primary" disabled={busy}>{busy?"Saving…":"Save changes"}</button></div></form></div>}
    {showEvent&&<div className="modal-backdrop" onClick={()=>setShowEvent(false)}><form className="event-modal" onClick={e=>e.stopPropagation()} onSubmit={e=>{e.preventDefault();addPlan();}}><button type="button" className="modal-close" onClick={()=>setShowEvent(false)}>×</button><span className="eyebrow">MAKE SPACE FOR A GOOD OUTFIT</span><h2>Plan your <i>look.</i></h2><label>Plan name<input value={eventTitle} onChange={e=>setEventTitle(e.target.value)} required/></label><label>Date<input type="date" value={eventDate} onChange={e=>setEventDate(e.target.value)} required/></label><label>Occasion<select value={eventOccasion} onChange={e=>setEventOccasion(e.target.value)}><option>Everyday</option><option>Work</option><option>Casual</option><option>Travel</option><option>Formal</option><option>Date</option><option>Event</option></select></label><button className="primary wide" disabled={busy}>Save to planner</button></form></div>}
  </main>;
}
