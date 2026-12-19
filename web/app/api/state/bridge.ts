import { env } from "cloudflare:workers";
import type { Data } from "../../model";
export type BridgeResult = {ok:boolean;code?:string;data?:Data|null;revision?:string|null;savedAt?:string|null;warning?:string;duplicate?:boolean};
const te=new TextEncoder();
const asHex=(buf:ArrayBuffer)=>Array.from(new Uint8Array(buf)).map(x=>x.toString(16).padStart(2,"0")).join("");
export function bridgeConfigured(){return !!(env.GOOGLE_SHEETS_BRIDGE_URL&&env.GOOGLE_SHEETS_BRIDGE_SECRET);}
async function sign(message:string,secret:string) {
 const key=await crypto.subtle.importKey("raw",te.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 return asHex(await crypto.subtle.sign("HMAC",key,te.encode(message)));
}
export async function sheetBridge(userId:string,op:"read"|"write",data?:Data,revision?:string|null):Promise<BridgeResult>{
 const url=env.GOOGLE_SHEETS_BRIDGE_URL,secret=env.GOOGLE_SHEETS_BRIDGE_SECRET;
 if(!url||!secret||secret.length<32||!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url))throw new Error("Google Sheets bridge is not configured.");
 const owner=asHex(await crypto.subtle.digest("SHA-256",te.encode("Transform90 owner:"+userId)));
 const payload=JSON.stringify({op,owner,data,revision:revision||null}),ts=Date.now(),nonce=crypto.randomUUID(),signature=await sign(ts+"\n"+nonce+"\n"+payload,secret);
 let response=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({ts,nonce,payload,signature}),redirect:"manual",signal:AbortSignal.timeout(25000)});
 if([301,302,303].includes(response.status)){
   const location=response.headers.get("location");if(!location)throw Error("Google returned an invalid response.");
   const redirect=new URL(location);
   if(redirect.protocol!=="https:"||redirect.hostname!=="script.googleusercontent.com")throw Error("Google authorization is incomplete.");
   response=await fetch(redirect.toString(),{method:"GET",redirect:"error",signal:AbortSignal.timeout(20000)});
 }
 if(!response.ok)throw Error("Google Sheets did not acknowledge the request.");
 const result=await response.json() as BridgeResult;
 if(!result||typeof result.ok!=="boolean")throw Error("Google returned an invalid response.");
 return result;
}
