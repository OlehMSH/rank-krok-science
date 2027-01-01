import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {compact,snapshot,urls} from './source.mjs';
const dir=path.dirname(fileURLToPath(import.meta.url));
const app=path.join(dir,'dashboard'), src=path.join(app,'src','data.json');
const mode=process.argv[2]||'--refresh';
const prev=fs.readFileSync(src,'utf8');
const copy=JSON.parse(prev);
function save(name,data){
  const target=path.join(dir,name);
  const temp=target+'.tmp-'+process.pid;
  fs.writeFileSync(temp,data);
  fs.renameSync(temp,target);
}
function exportCSV(snap){
  const header=['ЗВО','OpenAlex ID','Період','Статті','Цитування','FWCI','Відкритий доступ','Топ 10%','Щонайменше дві країни','Вчені записки КРОК'];
  const lines=snap.queries.output.rows.map(r=>[r.school,r.id,r.period,r.n,r.c,String(r.fwci).replace('.',','),r.oa,r.top,r.international,r.journal]);
  return '\uFEFF'+[header,...lines].map(row=>row.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(';')).join('\r\n')+'\r\n';
}
function findBuild(){
 const parent=path.join(os.homedir(),'.codex','plugins','cache','openai-curated-remote','data-analytics');
 const choices=fs.existsSync(parent)?fs.readdirSync(parent).sort((a,b)=>b.localeCompare(a,'en',{numeric:true})).map(v=>path.join(parent,v,'output_formats','html','scripts','data-app.mjs')):[];
 const cli=process.env.DATA_APP_CLI || choices.find(f=>fs.existsSync(f));
 if(!cli||!fs.existsSync(cli))throw Error('Потрібен інструмент збирання Data для Codex. Для вивантаження лише даних використайте node update.mjs --csv');
 return cli;
}
async function get(url){
 const headers={Accept:'application/json'};
 if(process.env.OPENALEX_API_KEY)headers.Authorization='Bearer '+process.env.OPENALEX_API_KEY;
 const response=await fetch(url,{signal:AbortSignal.timeout(45000),headers,redirect:'error'});
 if(!response.ok)throw Error('Помилка OpenAlex HTTP '+response.status+' — перевірте доступ або добовий ліміт.');
 return response.json();
}
async function run(){
 if(mode==='--links'){console.log(urls.join('\n\n'));return}
 if(!['--build','--refresh','--csv','--import'].includes(mode))throw Error('Підтримуються --refresh, --build, --csv, --links, --import');
 let snap=copy;
 if(mode!=='--build'){
  const data=[];
  if(mode==='--import'){
   for(const filename of ['all.json','countries.json','journal.json'])data.push(JSON.parse(fs.readFileSync(path.join(dir,filename),'utf8')));
  }else{
   for(const [i,url] of urls.entries()){console.log('OpenAlex '+(i+1)+'/3');data.push(await get(url));}
  }
  snap=snapshot(compact(data),new Date().toISOString(),copy);
 }
 if(mode==='--csv'){save('OpenAlex-data.csv',exportCSV(snap));console.log('Готово. OpenAlex-data.csv');return;}
 const cli=findBuild();
 const call=(...args)=>execFileSync(process.execPath,args,{cwd:dir,stdio:['ignore','pipe','inherit'],env:{...process.env,OPENALEX_API_KEY:''}});
 snap.buildStatus='complete';
 try{
   save('dashboard/src/data.json',JSON.stringify(snap,null,2)+'\n');
   call('check.mjs');
   call(cli,'build','--project-dir',app,'--separate-data');
   const dest=path.join(app,'.data-app-offline','exports','OpenAlex-UA.html');
   call(cli,'export-html','--project-dir',app,'--output',dest);
   const html=fs.readFileSync(dest);
   if(!html.includes(snap.generatedAt))throw Error('Експорт не містить поточного зрізу.');
   save('OpenAlex-data.csv',exportCSV(snap));
   save('OpenAlex-UA.html',html);
 }catch(e){save('dashboard/src/data.json',prev);throw e}
 console.log('Готово. OpenAlex-UA.html та OpenAlex-data.csv. Зріз '+snap.generatedAt);
}
run().catch(e=>{console.error('Оновлення не завершено. Попередній HTML збережено.',e.cause?.code||e.message);process.exitCode=1});
