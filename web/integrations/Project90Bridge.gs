/**
 * Transform 90 — Google Apps Script web-app bridge.
 * Owner installs in their Project 90 workbook. Only authenticated server requests
 * can read/write a single fixed workbook. Set BRIDGE_SECRET in Script Properties.
 * The original tabs and formulas are not replaced.
 */
const TAB = 'Site Check-ins';
const STRENGTH_TAB = 'Site Strength Log';
const HEAD = ['Record date / type','Body weight kg','Waist cm','Chest cm','Upper arm cm','Hips cm','Thigh cm','Run km','Run minutes','Burpees','Protein g','Sea buckthorn ml','Sleep hours','Energy','Oats bowl','ABC juice','Methi water','Serum','Amla mask','Amla + bhringraj + curd','Castor + bhringraj oil','Sea buckthorn hair oil','Shedding count','Hair density /5','Scalp','Recovery day','Meals / nutrition','Workout / wellbeing notes','Hair notes','Workout actuals (kg × sets × reps)','Saved UTC','Revision','Content hash','Owner fingerprint','Record JSON'];
const STRENGTH_HEAD = ['Date','Exercise','Actual kg','Sets','Reps','Saved UTC'];
function json_(v){return ContentService.createTextOutput(JSON.stringify(v)).setMimeType(ContentService.MimeType.JSON);}
function hex_(bytes){return bytes.map(x=>('0'+((x+256)%256).toString(16)).slice(-2)).join('');}
function sha_(s){return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,s,Utilities.Charset.UTF_8));}
function equal_(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;}
function plain_(val){if(val===undefined||val===null||val==='')return '';if(typeof val==='number'||typeof val==='boolean')return val;const s=String(val);return /^[=+\-@]/.test(s)?"'"+s:s;}
function num_(v){if(v===undefined||v===null||v==='')return '';const n=Number(v);return Number.isFinite(n)?n:'';}
function habit_(e,k){return Object.prototype.hasOwnProperty.call(e.habits||{},k)?(e.habits[k]?'Y':'N'):'';}
function ensureHeader_(book,name,head,create){let sh=book.getSheetByName(name);if(!sh){if(!create)return null;sh=book.insertSheet(name);if(sh.getMaxColumns()<head.length)sh.insertColumnsAfter(sh.getMaxColumns(),head.length-sh.getMaxColumns());sh.getRange(1,1,1,head.length).setValues([head]).setFontWeight('bold').setBackground('#173c32').setFontColor('#ffffff').setWrap(true);sh.setFrozenRows(1);sh.setRowHeight(1,48);sh.getRange('A:A').setNumberFormat('@');sh.setColumnWidth(1,150);sh.setColumnWidths(2,Math.min(25,head.length-1),125);if(name===TAB){sh.setColumnWidths(27,4,230);sh.hideColumns(32,4);}return sh;}
 if(sh.getMaxColumns()<head.length)throw Error('schema_mismatch');const actual=sh.getRange(1,1,1,head.length).getValues()[0];if(head.some((h,i)=>actual[i]!==h))throw Error('schema_mismatch');return sh;
}
function recordDate_(v,tz){return v instanceof Date?Utilities.formatDate(v,tz,'yyyy-MM-dd'):String(v||'');}
function read_(book,owner){
 const sh=ensureHeader_(book,TAB,HEAD,false);
 if(!sh||sh.getLastRow()<2)return {data:null,revision:null,savedAt:null,hash:null};
 const rows=sh.getRange(2,1,sh.getLastRow()-1,HEAD.length).getValues();
 const meta=rows.find(r=>String(r[0])==='@plan');
 if(!meta||!meta[34])throw Error('schema_mismatch');
 if(!equal_(String(meta[33]),owner))throw Error('owner_mismatch');
 const config=JSON.parse(meta[34]),entries={};const tz=book.getSpreadsheetTimeZone();
 for(const row of rows){const k=recordDate_(row[0],tz);if(/^\d{4}-\d{2}-\d{2}$/.test(k)&&row[34]){if(entries[k])throw Error('duplicate_date');entries[k]=JSON.parse(row[34]);}}
 return {data:{plan:config.plan,photos:config.photos||{},entries:entries},revision:String(meta[31]),savedAt:String(meta[30]),hash:String(meta[32])};
}
function validate_(d){
 if(!d||typeof d!=='object'||!d.plan||typeof d.plan!=='object'||!d.entries||typeof d.entries!=='object'||Array.isArray(d.entries)||!d.photos||typeof d.photos!=='object')throw Error('invalid_state');
 const keys=Object.keys(d.entries);
 if(keys.length>365||JSON.stringify({plan:d.plan,photos:d.photos}).length>44000)throw Error('too_large');
 for(const date of keys){const e=d.entries[date];if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!e||typeof e!=='object'||!Array.isArray(e.sets)||JSON.stringify(e).length>44000||e.sets.length>100)throw Error('invalid_entry');}
}
function summary_(e){return (e.sets||[]).filter(s=>s.exercise&&Number(s.sets)>0&&Number(s.reps)>0).map(s=>String(s.exercise)+' · '+(s.weight===''?'bodyweight / not entered':s.weight+' kg')+' × '+s.sets+' × '+s.reps).join('\n').slice(0,44000);}
function row_(date,e,saved){
 return [date,num_(e.weight),num_(e.waist),num_(e.chest),num_(e.arm),num_(e.hips),num_(e.thigh),num_(e.runKm),num_(e.runMin),num_(e.burpees),num_(e.protein),num_(e.seaBuckthorn),num_(e.sleep),plain_(e.energy),habit_(e,'oats'),habit_(e,'abc'),habit_(e,'methi'),habit_(e,'serum'),habit_(e,'amla'),habit_(e,'curd'),habit_(e,'oil'),habit_(e,'hairOil'),num_(e.hairShedding),num_(e.hairDensity),plain_(e.scalp),e.recovery?'Y':'N',plain_(e.meals),plain_(e.notes),plain_(e.hairNotes),plain_(summary_(e)),saved,'','','',JSON.stringify(e)];
}
function write_(book,d,owner,revision,saved,hash){
 const sh=ensureHeader_(book,TAB,HEAD,true);
 const meta=Array(HEAD.length).fill('');meta[0]='@plan';meta[30]=saved;meta[31]=revision;meta[32]=hash;meta[33]=owner;meta[34]=JSON.stringify({plan:d.plan,photos:d.photos});
 const rows=[meta].concat(Object.keys(d.entries).sort().map(k=>row_(k,d.entries[k],saved)));
 // One rectangular write is the authoritative state. Never clear other tabs.
 const oldCount=Math.max(0,sh.getLastRow()-1),count=Math.max(rows.length,oldCount);
 while(rows.length<count)rows.push(Array(HEAD.length).fill(''));
 if(sh.getMaxRows()<count+1)sh.insertRowsAfter(sh.getMaxRows(),count+1-sh.getMaxRows());
 sh.getRange(2,1,count,HEAD.length).setValues(rows);
 SpreadsheetApp.flush();
}
function strength_(book,d,saved){
 const sh=ensureHeader_(book,STRENGTH_TAB,STRENGTH_HEAD,true);
 const rows=[];for(const date of Object.keys(d.entries).sort())for(const s of d.entries[date].sets||[]){if(s.exercise&&s.sets!==''&&s.reps!=='')rows.push([date,plain_(s.exercise),num_(s.weight),num_(s.sets),num_(s.reps),saved]);}
 const count=Math.max(rows.length,sh.getLastRow()-1);if(!count)return;
 while(rows.length<count)rows.push(Array(STRENGTH_HEAD.length).fill(''));
 if(sh.getMaxRows()<count+1)sh.insertRowsAfter(sh.getMaxRows(),count+1-sh.getMaxRows());sh.getRange(2,1,count,STRENGTH_HEAD.length).setValues(rows);
}
// Mirror compatible actuals only: write blank cells or cells still equal to the
// last Site-owned value. Never overwrite formulas or unrelated manual edits.
function compatible_(e){return e?{10:num_(e.weight),11:num_(e.runKm),12:num_(e.burpees),14:num_(e.protein),15:num_(e.sleep),16:habit_(e,'abc'),18:habit_(e,'serum'),19:((e.habits||{}).amla||(e.habits||{}).curd||(e.habits||{}).oil||(e.habits||{}).hairOil)?'Y':'',20:e.hairShedding!==''&&e.hairShedding!=null?String(e.hairShedding):'',23:e.notes||'',24:num_(e.runMin)}:{};}
function upsertCompatible_(sh,row,next,previous,report){
 const range=sh.getRange(row,1,1,sh.getLastColumn()),values=range.getValues()[0],formulas=range.getFormulas()[0];
 for(const col of Object.keys(next)){const i=Number(col)-1,old=values[i],value=next[col],prev=previous[col];if(formulas[i])continue;if(String(old)===String(value))continue;if(old===''&&value==='')continue;
 if(old===''||(prev!==undefined&&prev!==''&&String(old)===String(prev))){sh.getRange(row,i+1).setValue(plain_(value));}
 else if(value!==''){report.skipped++;}
 }
}
function sameHead_(sh,labels){return !!sh&&labels.every(([col,h])=>sh.getRange(1,col).getValue()===h);}
function mirror_(book,d,prior){
 const report={skipped:0};const tz=book.getSpreadsheetTimeZone(),prev=prior?.entries||{};
 const daily=book.getSheetByName('90 Day Log');
 if(sameHead_(daily,[[2,'Date'],[10,'Weight kg actual'],[11,'Run km actual'],[12,'Burpees actual'],[14,'Protein actual g'],[15,'Sleep h'],[16,'ABC smoothie (Y/N)'],[18,'Serum per label (Y/N)'],[19,'Hair oil/mask (Y/N)'],[20,'Shedding (notes)'],[23,'Notes'],[24,'Run minutes actual']])){
  const dates=daily.getRange(2,2,Math.max(1,daily.getLastRow()-1),1).getValues();
  for(let i=0;i<dates.length;i++){const date=recordDate_(dates[i][0],tz);const e=d.entries[date];if(e&&JSON.stringify(e)!==JSON.stringify(prev[date]))upsertCompatible_(daily,i+2,compatible_(e),compatible_(prev[date]),report);}
 }
 const cp=book.getSheetByName('Checkpoints');
 if(sameHead_(cp,[[2,'Date'],[3,'Weight kg'],[4,'Waist cm'],[5,'Chest cm'],[6,'Arm cm'],[14,'Shedding / notes']])){
  const fields=e=>e?{3:num_(e.weight),4:num_(e.waist),5:num_(e.chest),6:num_(e.arm),14:e.hairNotes||(e.hairShedding!==''&&e.hairShedding!=null?String(e.hairShedding):'')}:{};const dates=cp.getRange(2,2,Math.max(1,cp.getLastRow()-1),1).getValues();
  for(let i=0;i<dates.length;i++){const date=recordDate_(dates[i][0],tz);const e=d.entries[date];if(e&&JSON.stringify(e)!==JSON.stringify(prev[date]))upsertCompatible_(cp,i+2,fields(e),fields(prev[date]),report);}
 }
 return report;
}
function doGet(){return json_({ok:false,error:'Authenticated POST required'});}
function doPost(ev){
 let lock;
 try{
  const raw=ev?.postData?.contents||'';if(raw.length>1500000)return json_({ok:false,code:'too_large'});
  const outer=JSON.parse(raw),secret=PropertiesService.getScriptProperties().getProperty('BRIDGE_SECRET');
  if(!secret||secret.length<32||!Number.isInteger(outer.ts)||Math.abs(Date.now()-outer.ts)>120000||typeof outer.nonce!=='string'||!/^[a-f0-9-]{36}$/.test(outer.nonce)||typeof outer.payload!=='string')return json_({ok:false,code:'unauthorized'});
  const signed=outer.ts+'\n'+outer.nonce+'\n'+outer.payload,expected=hex_(Utilities.computeHmacSha256Signature(signed,secret,Utilities.Charset.UTF_8));
  if(!equal_(expected,outer.signature))return json_({ok:false,code:'unauthorized'});
  const p=JSON.parse(outer.payload);if(!['read','write','ping'].includes(p.op)||!/^[a-f0-9]{64}$/.test(p.owner||''))return json_({ok:false,code:'invalid_request'});
  lock=LockService.getScriptLock();if(!lock.tryLock(10000))return json_({ok:false,code:'busy'});
  const cache=CacheService.getScriptCache();if(cache.get(outer.nonce))return json_({ok:false,code:'replay'});cache.put(outer.nonce,'1',180);
  const workbookId=PropertiesService.getScriptProperties().getProperty('WORKBOOK_ID');
  if(!workbookId||! /^[A-Za-z0-9_-]+$/.test(workbookId))return json_({ok:false,code:'configuration_required'});
  const book=SpreadsheetApp.openById(workbookId);
  if(p.op==='ping')return json_({ok:true,workbook:book.getName(),protocol:1});
  const prev=read_(book,p.owner);
  if(p.op==='read')return json_({ok:true,data:prev.data,revision:prev.revision,savedAt:prev.savedAt});
  validate_(p.data);const hash=sha_(JSON.stringify(p.data));
  if(prev.hash===hash){return json_({ok:true,revision:prev.revision,savedAt:prev.savedAt,duplicate:true});}
  if((p.revision||null)!==prev.revision)return json_({ok:false,code:'conflict'});
  const saved=new Date().toISOString(),revision=Utilities.getUuid();
  write_(book,p.data,p.owner,revision,saved,hash);
  let warning='';try{strength_(book,p.data,saved);const result=mirror_(book,p.data,prev.data);if(result.skipped)warning=result.skipped+' manually edited original-log cells were preserved.';}catch(e){warning='Primary Site Check-ins data saved; a secondary log could not be refreshed.';}
  return json_({ok:true,revision:revision,savedAt:saved,warning:warning});
 }catch(err){const allowed=['schema_mismatch','owner_mismatch','duplicate_date','invalid_state','invalid_entry','too_large'];return json_({ok:false,code:allowed.includes(err.message)?err.message:'bridge_error'});}
 finally{if(lock&&lock.hasLock())lock.releaseLock();}
}
