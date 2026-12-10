const auditBtn=document.getElementById('auditBtn');
const list=document.querySelector('.check-list');
const statusPill=document.querySelector('.status-pill');
const statusText=x=>x.ok?'সফল':'সমস্যা';
const setAgentStatus=(message,kind='pending')=>{
 if(!statusPill)return;
 statusPill.textContent=message;
 statusPill.className='status-pill '+kind;
};
const makeRow=(name,detail,ok)=>{
 const row=document.createElement('div');
 const left=document.createElement('span');left.textContent=name;
 const right=document.createElement('b');right.textContent=detail;right.className=ok?'ok':'bad';
 row.append(left,right);list.append(row);
};
function renderIssues(db){
 const target=document.getElementById('issueList');if(!target)return;target.innerHTML='';
 const connected=db.ok===true;
 const heading=document.createElement('b');heading.textContent='ডেটাবেস অবস্থা';target.append(heading);
 const note=document.createElement('p');
 note.textContent=!connected
  ?'TiDB সংযোগ পাওয়া যায়নি। Supabase-এর বিদ্যমান ডেটা অক্ষত আছে; কোনো migration বা write operation চালানো হয়নি।'
  :db.schemaMigrated
   ?'TiDB-তে প্রয়োজনীয় core table ও column পাওয়া গেছে। তবে Supabase-এর সঙ্গে row-count/data parity এখনো যাচাই হয়নি; তাই এটিকে সম্পূর্ণ migration বলা যাচ্ছে না।'
   :'TiDB সংযুক্ত, কিন্তু প্রয়োজনীয় application schema অসম্পূর্ণ। Supabase-এর ডেটা অক্ষত আছে; backup ও compatibility যাচাই ছাড়া migration শুরু করা হয়নি।';
 target.append(note);
 const grid=document.createElement('div');grid.className='check-list';
 const counts=db.rowCounts||{};
 [
  ['TiDB connection',connected?'Connected · '+(db.latencyMs??'?')+' ms':(db.message||db.code||'Disconnected'),connected],
  ['Database',db.database||'Unavailable',connected&&!!db.database],
  ['Core tables present',connected?String(db.publicTableCount??0)+' / 3':'Not checked',connected&&db.publicTableCount===3],
  ['Required schema',connected?(db.schemaMigrated?'Verified':'Incomplete'):'Not checked',connected&&db.schemaMigrated],
  ['news rows',connected?String(counts.news??'N/A'):'Not checked',connected&&db.schemaMigrated],
  ['imported_headlines rows',connected?String(counts.imported_headlines??'N/A'):'Not checked',connected&&db.schemaMigrated],
  ['video_studio_jobs rows',connected?String(counts.video_studio_jobs??'N/A'):'Not checked',connected&&db.schemaMigrated],
  ['Supabase data parity','Not verified',false]
 ].forEach(([name,value,ok])=>{
  const row=document.createElement('div'),label=document.createElement('span'),count=document.createElement('b');
  label.textContent=name;count.textContent=value;count.className=ok?'ok':'bad';row.append(label,count);grid.append(row);
 });
 target.append(grid);
 const tag=document.getElementById('tidbStatus');
 if(tag){tag.textContent=connected?'Connected · read-only':'Disconnected · read-only';tag.className=connected?'tag ok':'tag bad';}
}
async function runAudit(){
 if(auditBtn.disabled)return;
 auditBtn.disabled=true;auditBtn.textContent='পরীক্ষা চলছে…';
 setAgentStatus('Read-only audit চলছে…','pending');
 list.innerHTML='<div class="check-loading">ওয়েবসাইট, Supabase ও TiDB-এর live পরীক্ষা চলছে…</div>';
 try{
  const [sr,dr]=await Promise.all([
   fetch('/api/health',{cache:'no-store'}),
   fetch('/api/tidb-health',{cache:'no-store'}).catch(error=>({ok:false,status:0,json:async()=>({ok:false,message:error.message||'TiDB health request failed'})}))
  ]);
  if(!sr.ok)throw new Error('Website health API HTTP '+sr.status);
  const data=await sr.json();
  let db={ok:false,message:'TiDB health response unavailable'};
  try{db=await dr.json();}catch(error){db={ok:false,message:error.message||'TiDB health response was not valid JSON'};}
  if(!dr.ok){db.ok=false;db.httpStatus=dr.status;db.message=db.message||db.error||('TiDB health API HTTP '+dr.status);}
  list.innerHTML='';
  (data.checks||[]).forEach(item=>makeRow(item.name,item.note||statusText(item)+(item.status?' · HTTP '+item.status:''),item.ok));
  makeRow('TiDB Cloud database',db.ok?'সংযুক্ত · '+db.latencyMs+' ms · '+db.database:(db.message||db.code||'সংযোগ হয়নি'),db.ok===true);
  renderIssues(db);
  const quota=(data.checks||[]).find(item=>item.name==='Supabase Data API');
  if(quota&&quota.status===402)setAgentStatus('Audit active · Supabase quota blocked','bad');
  else if(!db.ok)setAgentStatus('Audit active · TiDB connection failed','bad');
  else setAgentStatus('Read-only audit active · repairs disabled','ok');
  document.getElementById('lastAudit').textContent=new Date(data.checkedAt).toLocaleTimeString('bn-BD',{hour:'2-digit',minute:'2-digit'});
  document.getElementById('activityList').textContent='ওয়েবসাইট, SEO, Supabase ও TiDB-এর read-only audit সম্পন্ন। কোনো ডেটা পরিবর্তন হয়নি।'+(!db.ok?' TiDB সংযোগ ব্যর্থ; বাকি পরীক্ষার ফলাফল আলাদাভাবে দেখানো হয়েছে।':'');
 }catch(error){
  list.innerHTML='';makeRow('অডিট',String(error.message),false);
  document.getElementById('activityList').textContent='Health API অনুপলব্ধ: '+String(error.message);
  setAgentStatus('Audit API unavailable','bad');
 }finally{
  auditBtn.disabled=false;auditBtn.textContent='আবার অডিট চালান ↗';
 }
}

function installCommandConsole(){
 const style=document.createElement('style');style.textContent='.command-form{background:var(--panel);border:1px solid var(--line);border-radius:13px;padding:18px}.command-form label{display:block;font-weight:700;margin-bottom:9px}.command-entry{display:flex;gap:10px}.command-entry input{flex:1;min-width:0;background:#081827;border:1px solid #36516c;border-radius:9px;color:var(--text);padding:12px;font:inherit}.command-examples{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.command-examples button{background:#1b344d;border:1px solid #36516c;border-radius:20px;color:#c9e4f2;padding:7px 11px;cursor:pointer}.command-result{margin-top:12px;text-align:left}.command-result h3{font-size:13px;margin:18px 0 6px;color:var(--cyan)}.command-result ul{padding-left:20px}.command-result li{margin:7px 0}.command-result p{color:var(--muted)}.command-result small{color:var(--muted)}@media(max-width:700px){.command-entry{flex-direction:column}.command-entry button{width:100%}}';document.head.append(style);
 const nav=document.querySelector('nav');if(nav&&!nav.querySelector('[href="#command-center"]')){const link=document.createElement('a');link.href='#command-center';link.textContent='⌘ কমান্ড';nav.insertBefore(link,nav.querySelector('[href="#issues"]'));}
 const section=document.createElement('section');section.id='command-center';section.className='section';
 section.innerHTML='<div class="section-head"><div><div class="eyebrow">NATURAL LANGUAGE COMMANDS</div><h2>এজেন্ট কমান্ড সেন্টার</h2></div><span class="tag pending">Safe diagnostic mode</span></div><form id="agentCommandForm" class="command-form"><label for="agentCommand">আপনার নির্দেশ লিখুন</label><div class="command-entry"><input id="agentCommand" name="command" maxlength="500" placeholder="যেমন: নিউজরুমে কী সমস্যা আছে খুঁজে বের করো" autocomplete="off" required><button id="commandRun" class="primary" type="submit">কমান্ড চালান ↗</button></div><div class="command-examples"><button type="button" data-command="সম্পূর্ণ অডিট চালাও">সম্পূর্ণ অডিট</button><button type="button" data-command="Supabase ও TiDB সমস্যার কারণ দেখাও">ডেটাবেস সমস্যা</button><button type="button" data-command="সমস্যাগুলোর সমাধান পরিকল্পনা দাও">সমাধান পরিকল্পনা</button></div></form><div id="commandResult" class="command-result empty compact" aria-live="polite">কমান্ড দিলে এখানে ফলাফল, শনাক্ত সমস্যা ও পরবর্তী নিরাপদ পদক্ষেপ দেখাবে।</div>';
 const anchor=document.getElementById('issues');anchor.parentNode.insertBefore(section,anchor);
 const form=section.querySelector('#agentCommandForm'),input=section.querySelector('#agentCommand'),button=section.querySelector('#commandRun'),result=section.querySelector('#commandResult');
 section.querySelectorAll('[data-command]').forEach(b=>b.addEventListener('click',()=>{input.value=b.dataset.command;form.requestSubmit();}));
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(button.disabled)return;
  button.disabled=true;button.textContent='কমান্ড চলছে…';result.className='command-result empty compact';result.textContent='লাইভ পরীক্ষা চলছে; কোনো ডেটা পরিবর্তন করা হচ্ছে না…';
  try{
   const response=await fetch('/api/command',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({command:input.value.trim()})});
   const data=await response.json();if(!response.ok||!data.ok)throw new Error(data.message||(data.detail?data.message+' ('+data.detail+')':data.error)||'কমান্ড ব্যর্থ');
   result.innerHTML='';
   const title=document.createElement('b');title.textContent=data.summary;result.append(title);
   const status=document.createElement('p');status.textContent=data.repairStatus;result.append(status);
   const makeList=(heading,items,field)=>{const h=document.createElement('h3');h.textContent=heading;result.append(h);if(!items.length){const p=document.createElement('p');p.textContent='কিছু পাওয়া যায়নি।';result.append(p);return;}const ul=document.createElement('ul');items.forEach(item=>{const li=document.createElement('li');li.textContent=typeof item==='string'?item:(item.name+': '+item.detail);ul.append(li);});result.append(ul);};
   makeList('শনাক্ত সমস্যা',data.issues||[]);makeList('সমাধানের সুপারিশ',data.recommendations||[]);makeList('সম্পন্ন পদক্ষেপ',data.actionsTaken||[]);
   if(data.fallbackPlan?.length)makeList('বিকল্প ব্যবস্থা',data.fallbackPlan);
   if(data.requiredCapabilities?.length)makeList('স্বয়ংক্রিয় মেরামত চালু করতে যা লাগবে',data.requiredCapabilities);
   const next=document.createElement('p');next.textContent='পরবর্তী পদক্ষেপ: '+data.nextSafeStep;result.append(next);
   const time=document.createElement('small');time.textContent='পরীক্ষা: '+new Date(data.checkedAt).toLocaleString('bn-BD');result.append(time);
   document.getElementById('activityList').textContent='কমান্ড: '+data.command+' — '+data.summary;
  }catch(error){result.textContent='কমান্ড সম্পন্ন হয়নি: '+error.message+'। এই বার্তাটি দেখালে ফলাফল API থেকে পাওয়া যায়নি; কোনো মেরামত সম্পন্ন হয়েছে বলে ধরে নেবেন না।';result.className='command-result empty compact';}
  finally{button.disabled=false;button.textContent='কমান্ড চালান ↗';}
 });
}
installCommandConsole();

auditBtn.addEventListener('click',runAudit);
// Run a read-only audit automatically so the dashboard does not remain in
// the misleading "Agent not activated" state until the user clicks a button.
runAudit();
