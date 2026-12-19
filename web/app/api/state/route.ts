import { getChatGPTUser } from "../../chatgpt-auth";
import { getDb } from "../../../db";
import { trackers } from "../../../db/schema";
import { eq } from "drizzle-orm";
import { bridgeConfigured, sheetBridge } from "./bridge";
import type { Data } from "../../model";
export const dynamic = "force-dynamic";
const headers={"Cache-Control":"no-store"};
const failure=(error:string,status:number)=>Response.json({error},{status,headers});
export async function GET() {
  const user=await getChatGPTUser();
  if(!user)return failure("Sign in to access your tracker.",401);
  try{
    if(!bridgeConfigured()){
      const record=await getDb().select().from(trackers).where(eq(trackers.userId,user.userId)).get();
      return Response.json({data:record?JSON.parse(record.data):null,updatedAt:record?.updatedAt??null,revision:null,storage:"site-database"},{headers});
    }
    const remote=await sheetBridge(user.userId,"read");
    if(!remote.ok)return failure("Google Sheets could not load your entries. Your existing records have not been changed.",503);
    if(remote.data)return Response.json({data:remote.data,updatedAt:remote.savedAt,revision:remote.revision,storage:"google-sheets"},{headers});
    // A first load reads existing private records without mutating the workbook.
    const record=await getDb().select().from(trackers).where(eq(trackers.userId,user.userId)).get();
    return Response.json({data:record?JSON.parse(record.data):null,updatedAt:record?.updatedAt??null,revision:null,storage:"google-sheets",migrationPending:!!record},{headers});
  }catch{return failure("Unable to connect to Google Sheets. Check the bridge and reload; your existing entries are safe.",503);}
}
export async function PUT(req:Request){
  const user=await getChatGPTUser();
  if(!user)return failure("Sign in to save your tracker.",401);
  const origin=req.headers.get("origin");if(origin&&origin!==new URL(req.url).origin)return failure("Invalid request origin.",403);
  try{
    const raw=await req.text();if(raw.length>700000)return failure("Tracker is too large.",413);
    const data=JSON.parse(raw) as Data;
    if(!data||typeof data!=="object"||!data.plan||!data.entries||!data.photos||typeof data.entries!=="object"||Array.isArray(data.entries))return failure("Invalid tracker data.",400);
    if(!bridgeConfigured()){
      const updatedAt=new Date().toISOString();
      await getDb().insert(trackers).values({userId:user.userId,data:raw,updatedAt}).onConflictDoUpdate({target:trackers.userId,set:{data:raw,updatedAt}});
      return Response.json({ok:true,updatedAt,revision:null,storage:"site-database"},{headers});
    }
    const revision=req.headers.get("x-tracker-revision")||null;
    if(revision!==null&&!/^[a-f0-9-]{36}$/.test(revision))return failure("Invalid save revision.",400);
    const result=await sheetBridge(user.userId,"write",data,revision);
    if(!result.ok){
      if(result.code==="conflict")return failure("Your spreadsheet has a newer save. Reload before retrying so you don't overwrite it.",409);
      return failure("Google Sheets did not confirm the save. Your changes remain on screen; retry once the connection is available.",503);
    }
    const updatedAt=result.savedAt||new Date().toISOString();
    // Keep the existing Site database as a private recovery copy, not the source of truth.
    try{await getDb().insert(trackers).values({userId:user.userId,data:raw,updatedAt}).onConflictDoUpdate({target:trackers.userId,set:{data:raw,updatedAt}})}catch{}
    return Response.json({ok:true,updatedAt,revision:result.revision,storage:"google-sheets",warning:result.warning||""},{headers});
  }catch{return failure("The Google Sheets save could not be verified. Your changes are still on screen; retry or reload to check the latest record.",503);}
}
