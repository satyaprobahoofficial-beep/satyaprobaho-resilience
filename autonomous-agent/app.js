const auditBtn=document.getElementById('auditBtn');
const list=document.querySelector('.check-list');
const statusText=(x)=>x.ok?'সফল':'সমস্যা';
const makeRow=(name,detail,ok)=>{
  const row=document.createElement('div');
  const left=document.createElement('span');left.textContent=name;
  const right=document.createElement('b');right.textContent=detail;right.className=ok?'ok':'bad';
  row.append(left,right);list.append(row);
};
auditBtn.addEventListener('click',async()=>{
  auditBtn.disabled=true;auditBtn.textContent='পরীক্ষা চলছে…';
  list.innerHTML='<div class="check-loading">ওয়েবসাইট ও ডেটাবেসের লাইভ পরীক্ষা চলছে…</div>';
  try{
    const [siteResponse,dbResponse]=await Promise.all([
      fetch('/api/health',{cache:'no-store'}),
      fetch('/api/tidb-health',{cache:'no-store'})
    ]);
    if(!siteResponse.ok)throw new Error('Website health API HTTP '+siteResponse.status);
    const data=await siteResponse.json();
    const db=await dbResponse.json();
    list.innerHTML='';
    data.checks.forEach(item=>{
      const detail=item.note||statusText(item)+(item.status?' · HTTP '+item.status:'');
      makeRow(item.name,detail,item.ok);
    });
    makeRow('TiDB Cloud database',db.ok
      ? 'সংযুক্ত · '+db.latencyMs+' ms · '+db.database
      : (db.message||db.code||'সংযোগ হয়নি'),db.ok);
    document.getElementById('lastAudit').textContent=new Date(data.checkedAt).toLocaleTimeString('bn-BD',{hour:'2-digit',minute:'2-digit'});
    document.getElementById('activityList').textContent='ওয়েবসাইট, SEO ও TiDB-এর read-only health audit সম্পন্ন। ফলাফল স্বাস্থ্য পরীক্ষার তালিকায় দেখুন।';
  }catch(error){
    list.innerHTML='';
    makeRow('অডিট',String(error.message),false);
    document.getElementById('activityList').textContent='Health API অনুপলব্ধ: '+String(error.message);
  }finally{auditBtn.disabled=false;auditBtn.textContent='আবার অডিট চালান ↗';}
});
