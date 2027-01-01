import fs from 'node:fs';
import assert from 'node:assert/strict';
export const registry=JSON.parse(fs.readFileSync(new URL('./registry.json',import.meta.url),'utf8'));
export const years=['2022','2023','2024','2025','2026'], period='2022–2026';
export const requests=[[],[{column_id:'countries_distinct_count',operator:'>',value:1}],[{column_id:'primary_location.source.id',value:'S4210232670'}]].map(extra=>({
  get_rows:'works',
  filter_rows:[{column_id:'type',value:'article'},{column_id:'primary_location.source.type',value:'journal'},
    {column_id:'publication_year',value:2022,operator:'>='},{column_id:'publication_year',value:2026,operator:'<='},...extra],
  group_by:[{column_id:'authorships.institutions.id',values:registry.map(([id])=>id)},{column_id:'publication_year'}],
  calculate:[{measure:'count'},{measure:'sum',column_id:'cited_by_count'},{measure:'mean',column_id:'fwci'},{measure:'percent',column_id:'open_access.is_oa'},{measure:'percent',column_id:'citation_normalized_percentile.is_in_top_10_percent'}]
}));
export const urls=requests.map(q=>'https://api.openalex.org/?oqo='+encodeURIComponent(JSON.stringify(q))+'&per_page=100');
export function compact(data){
  assert.equal(data.length,3);
  for(const r of data){
    assert(r.meta?.more_groups===false && !r.meta.timed_out && Array.isArray(r.group_by),'Неповна відповідь API');
    assert.equal(r.meta.splits[0].column_id,'authorships.institutions.id');
    assert.equal(r.meta.splits[1].column_id,'publication_year');
    for(const b of r.group_by) assert(b.groups && b.groups.reduce((s,g)=>s+g.count,0)===b.count,'Розподіл за роками неповний');
  }
  return registry.map(([id])=>{
    const blocks=data.map(r=>r.group_by.find(b=>b.key.split('/').pop()===id));
    return [id,...[period,...years].map(y=>{
      const [r,i,j]=blocks.map(b=>y===period?b:b?.groups.find(g=>g.key===y));
      assert(r && r.count>0,'Перевірте профіль та повноту даних для '+id+' за '+y);
      const exact=p=>{assert(Number.isFinite(p));const n=p*r.count/100;assert(Math.abs(n-Math.round(n))<0.005,'Змінився знаменник показника');return Math.round(n)};
      return [r.count,r.sum_cited_by_count,r.mean_fwci,exact(r.percent_open_access_is_oa),exact(r.percent_citation_normalized_percentile_is_in_top_10_percent),i?.count??0,j?.count??0];
    })];
  });
}
export function checked(records){
  assert.equal(registry.length,records.length);
  assert.equal(new Set(records.map(r=>r[0])).size,registry.length);
  return registry.flatMap(([id,short,school,ror])=>{
    const [,total,...annual]=records.find(r=>r[0]===id);
    assert.equal(annual.length,5);
    for(const j of [0,1,3,4,5,6])assert.equal(annual.reduce((s,r)=>s+r[j],0),total[j],id+' не збігаються суми '+j);
    return [total,...annual].map(([n,c,fwci,oa,top,international,journal],i)=>{
      assert(n>0 && [n,c,oa,top,international,journal].every(x=>Number.isSafeInteger(x)&&x>=0));
      assert([oa,top,international,journal].every(x=>x<=n));
      assert(Number.isFinite(fwci)&&fwci>=0);
      return {short,school,id,ror,period:[period,...years][i],n,c,fwci,oa,top,international,journal};
    });
  });
}
export function snapshot(records,stamp,previous={}){
 const rows=checked(records);
 const defs=[
  ['Журнальні статті','Записи типу article з основним джерелом journal і прямою афіліацією автора. Одна робота може належати кільком ЗВО.'],
  ['Цитування','Сума cited_by_count на дату зрізу для праць обраних років. Цитування на статтю дорівнюють цій сумі, поділеній на кількість статей.'],
  ['Міжнародні афіліації','Частка статей, де афіліації охоплюють понад одну країну. Можлива подвійна афіліація однієї особи.'],
  ['Відкритий доступ','Частка статей з ознакою open_access.is_oa.'],
  ['Топ 10%','Частка статей, які OpenAlex відносить до 10% найцитованіших серед подібних праць за роком, типом та підгалуззю. Знаменник охоплює всі відібрані статті.'],
  ['FWCI','Середнє доступних FWCI за даними OpenAlex. Значення 1 відповідає очікуваній цитованості за роком, типом і підгалуззю. Вікно охоплює рік виходу і три наступні роки.'],
  ['Вчені записки','Статті в журналі «Вчені записки Університету «КРОК»» з ID S4210232670.'],
  ['Медіана інших ЗВО','Серединне значення показника серед решти п’яти профілів, кожному ЗВО надано однакову вагу.']
 ].map(([label,definition])=>({label,definition}));
 return {...previous,surface:'dashboard',title:previous.title||'Публікації приватних ЗВО України',generatedAt:stamp,status:'reviewed',buildStatus:previous.buildStatus||'creating',filters:[],queries:{output:{rows,source:{
 label:'OpenAlex · Журнальні статті за прямою афіліацією',url:'https://help.openalex.org/api/oql/',metricDefinitions:defs,
 evidenceFlow:[{title:'Вибірка',detail:'Шість профілів за OpenAlex ID. Фіксовані календарні роки публікації 2022–2026. Зріз '+stamp.slice(0,10)+'. Основний корпус OpenAlex. Один запис на профіль і рік та окремий підсумок за всі роки. Не підсумовувати ці рівні.'},...requests.map((r,i)=>({title:['Статті й цитування','Країни афіліацій','Статті у «Вчених записках»'][i],detail:'OpenAlex API GET /, per_page=100, параметр oqo = '+JSON.stringify(r)}))]},
 methods:[{language:'text',code:'Взяти group_by за точним ID, його groups за роком. Підсумковий рядок повертає сам API. У додаткових повних вибірках відсутня група означає 0 статей. Частки відкритого доступу й топ 10% перевести у кількості округленням добутку частки та n до цілого, перевірити рівність сум. Інші частки = 100 × кількість / n. Місце = 1 + кількість ЗВО з більшим значенням. Афіліації авторів розпізнаються автоматично. Останній рік може бути неповним.'}]}}};
}
