const ALLOWED = new Set(["audit","diagnose","status","repair"]);
module.exports = async function handler(req,res){
 if(req.method!=="POST"){res.setHeader("Allow","POST");return res.status(405).json({ok:false,error:"METHOD_NOT_ALLOWED"});}
 res.setHeader("Cache-Control","no-store, max-age=0");
 res.setHeader("X-Content-Type-Options","nosniff");
 const raw=typeof req.body?.command==="string"?req.body.command.trim():"";
 if(!raw||raw.length>500)return res.status(400).json({ok:false,error:"COMMAND_REQUIRED",message:"একটি কমান্ড লিখুন (সর্বোচ্চ ৫০০ অক্ষর)।"});
 const lower=raw.toLowerCase();
 const kind=/repair|fix|সমাধান|ঠিক কর|মেরামত/.test(lower)?"repair":/diagnos|কেন|কারণ|সমস্যা/.test(lower)?"diagnose":/status|অবস্থা|কি চলছে/.test(lower)?"status":"audit";
 if(!ALLOWED.has(kind))return res.status(400).json({ok:false,error:"COMMAND_NOT_SUPPORTED"});
 const base=(process.env.VERCEL_URL?("https://"+process.env.VERCEL_URL):"");
 try{
  const origin=base||"https://satyaprobaho-autonomous-agent.vercel.app";
  const [siteResponse,dbResponse]=await Promise.all([
   fetch(origin+"/api/health",{headers:{"cache-control":"no-cache"},signal:AbortSignal.timeout(15000)}),
   fetch(origin+"/api/tidb-health",{headers:{"cache-control":"no-cache"},signal:AbortSignal.timeout(10000)})
  ]);
  const site=siteResponse.ok?await siteResponse.json():null;
  const db=dbResponse.ok?await dbResponse.json():{ok:false,code:"TIDB_HEALTH_UNAVAILABLE",message:"TiDB health endpoint unavailable"};
  if(!site)return res.status(502).json({ok:false,error:"AUDIT_FAILED",message:"স্বাস্থ্য পরীক্ষা সম্পন্ন হয়নি; পরে আবার চেষ্টা করুন।"});
  const issues=[];
  for(const c of site.checks||[])if(!c.ok)issues.push({severity:c.status===402?"critical":"warning",name:c.name,detail:c.note||c.error||("HTTP "+(c.status||"unknown"))});
  if(!db.ok)issues.push({severity:"critical",name:"TiDB connection",detail:db.message||db.code});
  else if(!db.schemaMigrated)issues.push({severity:"critical",name:"TiDB schema incomplete",detail:"প্রয়োজনীয় application table/column নেই; migration এখনো করা হয়নি।"});
  else if(!db.dataParityVerified)issues.push({severity:"warning",name:"Database parity",detail:"Supabase ও TiDB-এর row/data parity যাচাই হয়নি।"});
  const recommendations=[];
  for(const i of issues){
   if(i.name==="Supabase Data API"&&/402/.test(i.detail))recommendations.push("Supabase organization quota exceed_egress_quota: billing/usage restriction; anon policy বদলে ঠিক হবে না। বর্তমান backup ও export যাচাই করে database cutover plan প্রয়োজন।");
   if(i.name==="TiDB schema incomplete")recommendations.push("Supabase schema, constraints, indexes, RLS-equivalent access, functions ও row data inventory করে staged migration + row-count/checksum parity test চালাতে হবে।");
   if(i.name==="news-sitemap.xml")recommendations.push("Worker deployment এবং news-sitemap generator পরীক্ষা করুন; sitemap-এ live article URL না আসা পর্যন্ত SEO coverage অসম্পূর্ণ।");
   if(i.name==="Sitemap article URL")recommendations.push("প্রকাশিত article detail route ও full Bengali body rendering পরীক্ষা করুন।");
   if(i.name==="Deplexo Health API")recommendations.push("Deplexo Health API endpoint ও authentication contract configure না থাকায় এই integration এখনো পরীক্ষিত নয়।");
  }
  const repairRequested=kind==="repair";
  return res.status(200).json({
   ok:true,command:raw,intent:kind,checkedAt:site.checkedAt||new Date().toISOString(),
   summary:issues.length?issues.length+"টি সমস্যা/অসম্পূর্ণতা শনাক্ত হয়েছে।":"বর্তমান অডিটে কোনো ব্যর্থ check পাওয়া যায়নি।",
   issues,recommendations,
   actionsTaken:["Live website/Supabase/TiDB read-only diagnostics চালানো হয়েছে।","কোনো database row, token, production configuration বা social post পরিবর্তন করা হয়নি।"],
   repairStatus:repairRequested?"পরিবর্তনকারী repair এখনো চালানো হয়নি: প্রতিটি fix-এর জন্য আলাদা least-privilege integration, backup ও approval gate প্রয়োজন।":"Read-only diagnosis completed.",
   nextSafeStep:repairRequested?"প্রথমে Supabase থেকে backup/export এবং TiDB schema/data parity plan; তারপর আলাদা অনুমোদিত migration action।":"যে সমস্যা দেখানো হয়েছে, সেটির জন্য 'সমাধান পরিকল্পনা' কমান্ড দিন।"
  });
 }catch(error){
  return res.status(503).json({ok:false,error:"COMMAND_EXECUTION_FAILED",message:"কমান্ড চালানো যায়নি। Health APIs বা নেটওয়ার্ক সংযোগ পরীক্ষা করুন।"});
 }
};