export type Entry = {
 runKm:string; runMin:string; burpees:string; protein:string; seaBuckthorn:string;
 weight:string; waist:string; chest:string; arm:string; hips:string; thigh:string;
 sleep:string; energy:string; hairShedding:string; hairDensity:string; scalp:string;
 habits:Record<string,boolean>; sets:{exercise:string;weight:string;sets:string;reps:string}[];
 meals:string; notes:string; hairNotes:string; recovery:boolean; targets?:Targets;
}
export type Plan = {start:string;runKm:string;longRunKm:string;burpees:string;protein1:string;protein2:string;protein3:string;seaBuckthorn:string;
 schedule:{run:string;gym:string;habits:string[]}[]; exercises:Record<string,{exercise:string;weight:string;sets:string;reps:string}[]>;}
export type Targets={run:string;runKm:number;gym:string;burpees:number;protein:number;seaBuckthorn:number;habits:string[]}
export type Data={plan:Plan;entries:Record<string,Entry>;photos:Record<string,string>}
export const days=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
export const groups=["Chest","Legs","Back","Biceps"];
export const habits=[["oats","Oats bowl","nutrition"],["abc","ABC juice","nutrition"],["methi","Methi water","nutrition"],["serum","Ekmi Veda serum","hair"],["amla","Amla mask","hair"],["curd","Amla + bhringraj + curd","hair"],["oil","Castor + bhringraj oil","hair"],["hairOil","Sea buckthorn hair oil","hair"]] as const;
export const habitLabel=(k:string)=>habits.find(h=>h[0]===k)?.[1]||k;
export const n=(s:unknown)=>s===""||s==null?0:Number(s)||0;
export const inputSet=(exercise="",weight="",sets="",reps="")=>({exercise,weight,sets,reps});
export const initialPlan:Plan={start:"2027-01-05",runKm:"4",longRunKm:"",burpees:"100",protein1:"105",protein2:"",protein3:"",seaBuckthorn:"10",
 schedule:[
 {run:"Rest",gym:"Rest",habits:["abc","methi","serum","amla"]},
 {run:"Rest",gym:"Rest",habits:["abc","methi","serum","curd"]},
 {run:"Run",gym:"Chest",habits:["abc","methi","serum","oats","oil"]},
 {run:"Run",gym:"Back",habits:["abc","methi","serum"]},
 {run:"Run",gym:"Legs",habits:["abc","methi","serum","oats","curd"]},
 {run:"Rest",gym:"Rest",habits:["abc","methi","serum","oil"]},
 {run:"Long run",gym:"Biceps",habits:["abc","methi","serum","oats"]}],
 exercises:{Chest:[inputSet("Bench press"),inputSet("Incline dumbbell press"),inputSet("Cable fly")],Legs:[inputSet("Squat"),inputSet("Leg press"),inputSet("Leg curl")],Back:[inputSet("Lat pulldown"),inputSet("Seated row"),inputSet("Deadlift")],Biceps:[inputSet("Barbell curl"),inputSet("Hammer curl")]}}
export const initData=():Data=>({plan:JSON.parse(JSON.stringify(initialPlan)),entries:{},photos:{}});
export const blankEntry=():Entry=>({runKm:"",runMin:"",burpees:"",protein:"",seaBuckthorn:"",weight:"",waist:"",chest:"",arm:"",hips:"",thigh:"",sleep:"",energy:"",hairShedding:"",hairDensity:"",scalp:"",habits:{},sets:[],meals:"",notes:"",hairNotes:"",recovery:false});
export const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
export const dObj=(d:string)=>new Date(d+"T12:00:00Z");
export function addDays(date:string,offset:number){const d=dObj(date);d.setUTCDate(d.getUTCDate()+offset);return d.toISOString().slice(0,10)}
export function dayIndex(date:string,start:string){return Math.round((dObj(date).getTime()-dObj(start).getTime())/86400000)+1}
export function displayDate(date:string,opts:Intl.DateTimeFormatOptions={month:"short",day:"numeric"}){return dObj(date).toLocaleDateString("en-GB",{...opts,timeZone:"UTC"})}
export function targets(p:Plan,date:string):Targets{const i=dayIndex(date,p.start),s=p.schedule[dObj(date).getUTCDay()];return {run:s.run,runKm:s.run==="Long run"?n(p.longRunKm):n(p.runKm),gym:s.gym,burpees:n(p.burpees),protein:n(i<=30?p.protein1:i<=60?p.protein2:p.protein3),seaBuckthorn:n(p.seaBuckthorn),habits:[...s.habits]}}
export function checks(p:Plan,date:string,e?:Entry){
 const t=e?.targets||targets(p,date);const items:{key:string;label:string;done:boolean;category:string}[]=[];
 const a=(key:string,label:string,done:boolean,category:string)=>items.push({key,label,done,category});
 if(!e?.recovery){
  if(t.run!=="Rest")a("run",t.run,n(e?.runKm)>0&&(t.runKm===0||n(e?.runKm)>=t.runKm),"body");
  if(t.gym!=="Rest")a("gym",t.gym+" workout",!!e?.sets.some(s=>s.exercise.trim()&&n(s.sets)>0&&n(s.reps)>0),"body");
  if(t.burpees>0)a("burpees",t.burpees+" burpees",n(e?.burpees)>=t.burpees,"body");
 }
 if(t.protein>0)a("protein","Protein "+t.protein+" g",n(e?.protein)>=t.protein,"body");
 if(t.seaBuckthorn>0)a("sea","Sea buckthorn "+t.seaBuckthorn+" ml",n(e?.seaBuckthorn)>=t.seaBuckthorn,"body");
 for(const k of t.habits){a(k,habitLabel(k),!!e?.habits[k],habits.find(h=>h[0]===k)?.[2]==="hair"?"hair":"body")}
 return items;
}
export function tally(items:{done:boolean}[]){return {done:items.filter(i=>i.done).length,total:items.length,pct:items.length?Math.round(100*items.filter(i=>i.done).length/items.length):0}}
export function weekDates(p:Plan,w:number){return Array.from({length:Math.min(7,90-(w-1)*7)},(_,i)=>addDays(p.start,(w-1)*7+i))}
