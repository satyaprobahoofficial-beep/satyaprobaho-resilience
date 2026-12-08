const auditBtn=document.getElementById('auditBtn');
const list=document.querySelector('.check-list');
const statusText=x=>x.ok?'সফল':'সমস্যা';
const makeRow=(name,detail,ok)=>{const row=document.createElement('div');const left=document.createElement('span');left.textContent=name;const right=document.createElement('b');right.textContent=detail;right.className=ok?'ok':'bad';row.append(left,right);list.append(row);};
function renderIssues(db){
 const target=document.getElementById('issueList');target.innerHTML='';
 const heading=document.createElement('b');heading.textContent='ডেটাবেস থেকে সরাসরি পাওয়া সারাংশ';target.append(heading);
 const note=document.createElement('p');note.textContent='এগুলো শুধু গণনা; কোনো queue পরিবর্তন, retry বা social publish করা হয়নি।';target.append(note);
 const grid=document.createElement('div');grid.className='check-list';
 [['প্রকাশিত নিজস্ব সংবাদ',db.publishedNews+' টি',db.publishedNews>0],['আমদানি করা শিরোনাম',db.importedHeadlines+' টি',db.importedHeadlines>0],['Video Studio ব্যর্থ',db.videoFailed+' টি',db.videoFailed===0],['Facebook ভিডিও ব্যর্থ',db.facebookVideoFailed+' টি',db.facebookVideoFailed===0],['Facebook পোস্ট ব্যর্থ',db.facebookPostFailed+' টি',db.facebookPostFailed===0],['Facebook ভিডিও uploading',db.facebookUploading+' টি · যাচাই প্রয়োজন',db.facebookUploading===0],['YouTube pending',db.youtubePending+' টি',db.youtubePending===0],['YouTube uploaded',db.youtubeUploaded+' টি',true]].forEach(([name,value,ok])=>{const row=document.createElement('div');const label=document.createElement('span');label.textContent=name;const count=document.createElement('b');count.textContent=value;count.className=ok?'ok':'bad';row.append(label,count);grid.append(row);});
 target.append(grid);const tag=document.getElementById('tidbStatus');if(tag){tag.textContent='Connected · read-only';tag.className='tag ok';}
}
auditBtn.addEventListener('click',async()=>{
 auditBtn.disabled=true;auditBtn.textContent='পরীক্ষা চলছে…';list.innerHTML='<div class="check-loading">ওয়েবসাইট ও ডেটাবেসের লাইভ পরীক্ষা চলছে…</div>';
 try{
  const [sr,dr]=await Promise.all([fetch('/api/health',{cache:'no-store'}),fetch('/api/tidb-health',{cache:'no-store'})]);
  if(!sr.ok)throw new Error('Website health API HTTP '+sr.status);if(!dr.ok)throw new Error('TiDB health API HTTP '+dr.status);
  const data=await sr.json(),db=await dr.json();list.innerHTML='';
  data.checks.forEach(item=>makeRow(item.name,item.note||statusText(item)+(item.status?' · HTTP '+item.status:''),item.ok));
  makeRow('TiDB Cloud database',db.ok?'সংযুক্ত · '+db.latencyMs+' ms · '+db.database:(db.message||db.code||'সংযোগ হয়নি'),db.ok);
  if(db.ok)renderIssues(db);
  document.getElementById('lastAudit').textContent=new Date(data.checkedAt).toLocaleTimeString('bn-BD',{hour:'2-digit',minute:'2-digit'});
  document.getElementById('activityList').textContent='ওয়েবসাইট, SEO, TiDB এবং newsroom queue-এর read-only audit সম্পন্ন। কোনো ডেটা পরিবর্তন হয়নি।';
 }catch(error){list.innerHTML='';makeRow('অডিট',String(error.message),false);document.getElementById('activityList').textContent='Health API অনুপলব্ধ: '+String(error.message);}
 finally{auditBtn.disabled=false;auditBtn.textContent='আবার অডিট চালান ↗';}
});