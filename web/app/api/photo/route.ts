import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
export const dynamic = "force-dynamic";
async function access(req:Request) {
  const u=await getChatGPTUser(); const k=new URL(req.url).searchParams.get("key")||"";
  if(!u || !/^(body|hair)-(0|30|60|90)-(front|side|back)$/.test(k)) return null;
  return `${u.userId}/${k}`;
}
export async function GET(req:Request){
  const key=await access(req); if(!key)return new Response("Unauthorized",{status:401});
  const obj=await env.BUCKET?.get(key);
  if(!obj)return new Response("No photo",{status:404});
  return new Response(obj.body,{headers:{"Content-Type":obj.httpMetadata?.contentType||"image/jpeg","Cache-Control":"private, no-store"}});
}
export async function PUT(req:Request){
 const key=await access(req);if(!key)return new Response("Unauthorized",{status:401});
 const type=req.headers.get("content-type")||"";
 if(!["image/jpeg","image/png","image/webp"].includes(type))return new Response("Use JPEG, PNG or WebP",{status:415});
 const buf=await req.arrayBuffer();
 if(buf.byteLength>8*1024*1024 || !buf.byteLength)return new Response("Photo must be under 8 MB",{status:413});
 if(!env.BUCKET)return new Response("Storage unavailable",{status:503});
 await env.BUCKET.put(key,buf,{httpMetadata:{contentType:type}});
 return Response.json({ok:true});
}
export async function DELETE(req:Request){
 const key=await access(req);if(!key)return new Response("Unauthorized",{status:401});
 await env.BUCKET?.delete(key);
 return Response.json({ok:true});
}
