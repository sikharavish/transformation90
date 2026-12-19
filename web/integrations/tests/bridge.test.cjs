const { test }=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const vm=require('node:vm');
const fs=require('node:fs');
function makeContext(){
 const secret='test-only-secret-1234567890-1234567890',owner='a'.repeat(64);
 class Range{
  constructor(sheet,r,c,rows=1,cols=1){Object.assign(this,{sheet,r,c,rows,cols})}
  getValues(){return Array.from({length:this.rows},(_,i)=>Array.from({length:this.cols},(_,j)=>this.sheet.values[this.r+i-1]?.[this.c+j-1]??''))}
  getFormulas(){return Array.from({length:this.rows},()=>Array(this.cols).fill(''))}
  getValue(){return this.getValues()[0][0]}
  setValues(a){for(let i=0;i<this.rows;i++){const row=this.sheet.values[this.r+i-1]||=[];for(let j=0;j<this.cols;j++){let v=a[i][j];if(typeof v==='string'&&v.startsWith("'"))v=v.slice(1);row[this.c+j-1]=v;}}return this}
  setValue(v){return this.setValues([[v]])}
  setFontWeight(){return this}setBackground(){return this}setFontColor(){return this}setWrap(){return this}setNumberFormat(){return this}
 }
 class Sheet{
  values=[];cols=50;rows=1000;
  getRange(r,c,rows,cols){if(typeof r==='string')return new Range(this,1,1,1,1);return new Range(this,r,c,rows,cols)}
  getLastRow(){let n=this.values.length;while(n&&this.values[n-1].every(v=>v===''||v===null||v===undefined))n--;return n}
  getMaxColumns(){return this.cols}getMaxRows(){return this.rows}getLastColumn(){return this.values[0]?.length||1}
  insertColumnsAfter(_,n){this.cols+=n}insertRowsAfter(_,n){this.rows+=n}
  setFrozenRows(){}setRowHeight(){}setColumnWidth(){}setColumnWidths(){}hideColumns(){}
 }
 const sheets={};const book={getSheetByName:n=>sheets[n]||null,insertSheet:n=>(sheets[n]=new Sheet),getSpreadsheetTimeZone:()=>'Asia/Kolkata',getName:()=>'Mock Project 90'};
 const cache=new Map();let hasLock=false;
 const context={ContentService:{MimeType:{JSON:'json'},createTextOutput:s=>({setMimeType:()=>JSON.parse(s)})},Utilities:{Charset:{UTF_8:'utf8'},DigestAlgorithm:{SHA_256:'sha256'},computeDigest:(_,s)=>[...crypto.createHash('sha256').update(s).digest()],computeHmacSha256Signature:(s,k)=>[...crypto.createHmac('sha256',k).update(s).digest()],getUuid:()=>crypto.randomUUID(),formatDate:()=>''},SpreadsheetApp:{openById:()=>book,flush:()=>{}},PropertiesService:{getScriptProperties:()=>({getProperty:(key)=>key==="WORKBOOK_ID"?"synthetic-workbook-id":secret})},CacheService:{getScriptCache:()=>({get:k=>cache.get(k),put:(k,v)=>cache.set(k,v)})},LockService:{getScriptLock:()=>({tryLock:()=>{hasLock=true;return true},hasLock:()=>hasLock,releaseLock:()=>{hasLock=false}})},console};
 vm.createContext(context);vm.runInContext(fs.readFileSync('integrations/Project90Bridge.gs','utf8'),context);
 const call=(op,data,rev,opts={})=>{const ts=Date.now(),nonce=crypto.randomUUID(),payload=JSON.stringify({op,owner:opts.owner||owner,data,revision:rev??null});const signature=crypto.createHmac('sha256',opts.invalid?'wrong-secret':secret).update(ts+'\n'+nonce+'\n'+payload).digest('hex');return context.doPost({postData:{contents:JSON.stringify({ts,nonce,payload,signature})}})};
 return {call,sheets,context};
}
test('unsigned requests cannot read or write; authorized read is non-mutating',()=>{const {call,sheets}=makeContext();assert.equal(call('read',null,null,{invalid:true}).code,'unauthorized');assert.equal(call('read').data,null);assert.equal(Object.keys(sheets).length,0)});
test('same date updates in place; duplicate retry and stale revision are safe',()=>{const {call,sheets}=makeContext();const d={plan:{start:'2027-01-05'},photos:{},entries:{'2027-01-05':{weight:'105',runKm:'4',runMin:'35',sets:[{exercise:'Bench',weight:'20',sets:'2',reps:'10'}],habits:{abc:true},hairShedding:'',notes:'=NOT_A_FORMULA'}}};const a=call('write',d);assert.equal(a.ok,true);assert.equal(sheets['Site Check-ins'].getLastRow(),3);assert.equal(sheets['Site Strength Log'].getLastRow(),2);assert.equal(call('read').data.entries['2027-01-05'].weight,'105');assert.equal(call('write',d,null).duplicate,true);const d2=JSON.parse(JSON.stringify(d));d2.entries['2027-01-05'].weight='104';assert.equal(call('write',d2,null).code,'conflict');assert.equal(call('write',d2,a.revision).ok,true);assert.equal(sheets['Site Check-ins'].getLastRow(),3);assert.equal(call('read').data.entries['2027-01-05'].weight,'104');assert.equal(call('read',null,null,{owner:'b'.repeat(64)}).code,'owner_mismatch')});
