import fs from 'node:fs';
import assert from 'node:assert/strict';
import {period,years,registry,checked,urls} from './source.mjs';
import {model,labels} from './dashboard/src/content/dashboard/dashboard-data.js';
const data=JSON.parse(fs.readFileSync(new URL('./dashboard/src/data.json',import.meta.url)));
const rows=data.queries.output.rows;
const allPeriods=[period,...years];
const compactRows=registry.map(([id])=>[id,...allPeriods.map(p=>{
  const row=rows.find(r=>r.period===p && r.id===id);
  assert(row);
  return ['n','c','fwci','oa','top','international','journal'].map(k=>row[k]);
})]);
assert.deepEqual(checked(compactRows),rows);
assert.equal(rows.length,36);
let views=0;
for (const [,s] of registry) for (const p of allPeriods) for (const k of Object.keys(labels)){
  const {source,history,one,rank,series,picked}=model(rows,s,p,k);
  assert.equal(one.short,s);assert.equal(one.period,p);
  assert.equal(history.length,30);assert.equal(source.length,6);
  assert.equal(one.avg,one.c/one.n);
  assert(Math.abs(one.intl-100*one.international/one.n)<1e-7);
  assert.equal(series.length,5); assert.equal(rank(k),picked.findIndex(x=>x[k]===one[k])+1);
  for(const r of series){
   const rest=history.filter(t=>t.period===r.year&&t.short!==s).map(t=>({avg:t.c/t.n,intl:t.international/t.n*100,access:t.oa/t.n*100,topRate:t.top/t.n*100,...t})[k]).sort((x,y)=>y-x);
   assert(Math.abs(rest[2]-r.middle)<1e-7);assert(Number.isFinite(r.point));
   if(p===r.year) assert.equal(r.point,one[k]);
  }
  views++;
}
for(const u of urls){const q=JSON.parse(new URL(u).searchParams.get('oqo'));assert.equal(q.group_by[0].column_id,'authorships.institutions.id');assert.equal(q.group_by[0].values.length,6)}
console.log(views+' комбінацій перевірено. '+data.generatedAt);
console.log(model(rows,'КРОК',period,'n').picked.map(r=>[r.short,r.n,r.c,r.intl.toFixed(2),r.fwci,r.topRate.toFixed(2)]));
