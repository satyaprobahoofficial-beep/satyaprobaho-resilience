const auditBtn=document.getElementById('auditBtn');
const list=document.querySelector('.check-list');
const statusText=(x)=>x.ok?'সফল':'সমস্যা';
auditBtn.addEventListener('click',async()=>{
  auditBtn.disabled=true;auditBtn.textContent='পরীক্ষা চলছে…';
  list.innerHTML='<div class="check-loading">লাইভ HTTP পরীক্ষা চলছে…</div>';
  try{
    const response=await fetch('/api/health',{cache:'no-store'});
    if(!response.ok)throw new Error('Health API HTTP '+response.status);
    const data=await response.json();
    list.innerHTML='';
    data.checks.forEach(item=>{
      const row=document.createElement('div');
      const left=document.createElement('span');left.textContent=item.name;
      const right=document.createElement('b');right.textContent=item.note||statusText(item)+(item.status?' · HTTP '+item.status:'');
      right.className=item.ok?'ok':'bad';row.append(left,right);list.append(row);
    });
    document.getElementById('lastAudit').textContent=new Date(data.checkedAt).toLocaleTimeString('bn-BD',{hour:'2-digit',minute:'2-digit'});
    document.getElementById('activityList').textContent='লাইভ ওয়েব ও SEO অডিট সম্পন্ন। ফলাফল স্বাস্থ্য পরীক্ষার তালিকায় দেখুন।';
  }catch(error){
    list.innerHTML='<div class="check-loading">অডিট ব্যর্থ: '+String(error.message)+'</div>';
    document.getElementById('activityList').textContent='Health API অনুপলব্ধ: '+String(error.message);
  }finally{auditBtn.disabled=false;auditBtn.textContent='আবার অডিট চালান ↗';}
});