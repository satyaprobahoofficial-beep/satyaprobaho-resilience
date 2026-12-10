const { Client } = require("pg");
const BASE="https://satyaprobaho.satyaprobaho.workers.dev";
const SUPABASE_URL="https://lqyxzdiklwzashcxhaww.supabase.co";
const SUPABASE_KEY=process.env.SUPABASE_PUBLISHABLE_KEY||"sb_publishable_8_lb5WSP1EerYUZFrrACmw_xxuGpOxp";
const EXPECTED={news:["id","title","body","category","published","created_at"],imported_headlines:["id","source","source_url","title","published_at","collected_at","content_text"],video_studio_jobs:["id","news_id","title","content_snapshot","video_storage_path","status","created_at"]};
async function probe(url,headers={}){
 const started=Date.now();
 try{const r=await fetch(url,{headers,signal:AbortSignal.timeout(9000),redirect:"follow"});const body=await r.text();return {url,status:r.status,ok:r.ok,ms:Date.now()-started,body};}
 catch(e){return {url,status:0,ok:false,ms:Date.now()-started,error:String(e&&e.message||e).slice(0,180)};}
}
async function tidb(){
 const started=Date.now();
 const {TIDB_HOST,TIDB_PORT,TIDB_USER,TIDB_PASSWORD,TIDB_DATABASE}=process.env;
 if(!TIDB_HOST||!TIDB_USER||!TIDB_PASSWORD||!TIDB_DATABASE)return {ok:false,name:"TiDB connection",detail:"TiDB server environment variables অসম্পূর্ণ।"};
 const c=new Client({host:TIDB_HOST,port:Number(TIDB_PORT||5432),user:TIDB_USER,password:TIDB_PASSWORD,database:TIDB_DATABASE,ssl:{rejectUnauthorized:true},connectionTimeoutMillis:6000,query_timeout:6000,statement_timeout:5000,application_name:"satya-agent-command"});
 try{
  await c.connect();
  const names=Object.keys(EXPECTED);
  const r=await c.query("select table_name,column_name from information_schema.columns where table_schema='public' and table_name=any($1::text[])",[names]);
  const found=new Map();for(const x of r.rows){if(!found.has(x.table_name))found.set(x.table_name,new Set());found.get(x.table_name).add(x.column_name);}
  const missing=names.filter(n=>!EXPECTED[n].every(col=>(found.get(n)||new Set()).has(col)));
  return {ok:true,connected:true,latencyMs:Date.now()-started,missing,schemaMigrated:missing.length===0};
 }catch(e){return {ok:false,name:"TiDB connection",detail:"TiDB সংযোগ ব্যর্থ ("+String(e.code||e.name||"connection error")+")."};}
 finally{try{await c.end();}catch(_){}}
}
module.exports=async function handler(req,res){
 if(req.method!=="POST"){res.setHeader("Allow","POST");return res.status(405).json({ok:false,error:"METHOD_NOT_ALLOWED"});}
 res.setHeader("Cache-Control","no-store, max-age=0");res.setHeader("X-Content-Type-Options","nosniff");
 let payload=req.body;
 if(typeof payload==="string"){try{payload=JSON.parse(payload);}catch(_){payload={};}}
 const raw=typeof payload?.command==="string"?payload.command.trim():"";
 if(!raw||raw.length>500)return res.status(400).json({ok:false,error:"COMMAND_REQUIRED",message:"একটি কমান্ড লিখুন (সর্বোচ্চ ৫০০ অক্ষর)।"});
 const lower=raw.toLowerCase();
 const kind=/repair|fix|সমাধান|ঠিক কর|মেরামত/.test(lower)?"repair":/diagnos|কেন|কারণ|সমস্যা/.test(lower)?"diagnose":/status|অবস্থা|কি চলছে/.test(lower)?"status":"audit";
 try{
  const u=new URL("/rest/v1/imported_headlines?select=id&limit=1",SUPABASE_URL);
  const [home,robots,sitemap,newsmap,supa,db]=await Promise.all([
   probe(BASE+"/"),probe(BASE+"/robots.txt"),probe(BASE+"/sitemap.xml"),probe(BASE+"/news-sitemap.xml"),
   probe(u.toString(),{apikey:SUPABASE_KEY}),tidb()
  ]);
  const locations=body=>[...(body||"").matchAll(/<loc>\\s*(https?:\\/\\/[^<]+)\\s*<\\/loc>/gi)].map(m=>m[1].trim());
  const newsLocations=locations(newsmap.body),siteLocations=locations(sitemap.body);
  const articleUrl=newsLocations[0]||siteLocations.find(url=>/\\/article\\//i.test(url))||"";
  const article=articleUrl?await probe(articleUrl):{url:"",status:0,ok:false,error:"No article URL found in either sitemap."};
  const checks=[
   {name:"Worker homepage",...home},{name:"robots.txt",...robots},{name:"sitemap.xml",...sitemap,locationCount:siteLocations.length},
   {name:"news-sitemap.xml",...newsmap,locationCount:newsLocations.length,note:newsLocations.length?"Recent news URLs are listed.":"No fresh Google News URLs; this is not itself a failure."},
   {name:"Sitemap article URL",...article},
   {name:"Supabase Data API",...supa,note:supa.status===402?"HTTP 402: exceed_egress_quota; anon policy পরিবর্তনে ঠিক হবে না.":supa.ok?"Data API responded successfully.":"Data API response unsuccessful."}
  ];
  const issues=checks.filter(x=>!x.ok).map(x=>({severity:x.status===402?"critical":"warning",name:x.name,detail:x.note||x.error||("HTTP "+x.status)}));
  if(!db.ok)issues.push({severity:"critical",name:"TiDB connection",detail:db.detail});
  else if(!db.schemaMigrated)issues.push({severity:"critical",name:"TiDB schema incomplete",detail:"প্রয়োজনীয় ৩টি application table/column এখনো তৈরি হয়নি।"});
  const recommendations=[];
  if(supa.status===402)recommendations.push("Supabase quota restriction (HTTP 402): আগে নিরাপদ backup/export, তারপর TiDB-তে schema ও data migration এবং row-count/checksum parity যাচাই।");
  if(db.ok&&!db.schemaMigrated)recommendations.push("TiDB-তে news, imported_headlines ও video_studio_jobs-এর schema তৈরি করে constraints/indexes/access controls যাচাই করতে হবে।");
  if(!articleUrl||!article.ok)recommendations.push("সাধারণ sitemap.xml-এর canonical article URL এবং article route পরীক্ষা করে ঠিক করতে হবে।");
  return res.status(200).json({
   ok:true,command:raw,intent:kind,checkedAt:new Date().toISOString(),
   summary:issues.length?issues.length+"টি সমস্যা/অসম্পূর্ণতা শনাক্ত হয়েছে।":"বর্তমান পরীক্ষায় কোনো ব্যর্থ check পাওয়া যায়নি।",
   issues,recommendations,
   actionsTaken:["কমান্ড API থেকে সরাসরি Worker, Supabase ও TiDB পরীক্ষা করা হয়েছে; নিজের Vercel API-তে internal fetch প্রয়োজন হয়নি।","কোনো ডেটা, টোকেন, production configuration বা social post পরিবর্তন করা হয়নি।"],
   executionState:kind==="repair"?"blocked_missing_executor":"diagnosed",
   repairStatus:kind==="repair"?"মেরামতের অনুরোধ শনাক্ত হয়েছে, কিন্তু এই ড্যাশবোর্ডে এখনো নিরাপদ write-executor সংযুক্ত নেই। তাই কোনো পরিবর্তন করা হয়নি।":"Read-only diagnosis completed; no production changes made.",
   requiredCapabilities:kind==="repair"?["সীমিত-অনুমতির GitHub code editor","Vercel preview deploy ও rollback access","TiDB migration runner এবং backup/restore যাচাই","প্রতিটি পরিবর্তনের আগে অনুমোদন ও audit log"]:[],
   fallbackPlan:supa.status===402?["Supabase-এ HTTP 402 থাকা অবস্থায় TiDB-কে live database হিসেবে চালু করবেন না; সেখানে core table/data নেই।","Worker-এর বর্তমান public static/cache output সাময়িকভাবে চালু রাখুন; newsroom write/login-কে সচল বলে দেখাবেন না।","Supabase owner-side backup/export অথবা provider quota পুনরুদ্ধারের পর সম্পূর্ণ schema, policies, functions ও data TiDB-তে migrate করুন।","row-count, checksum, sample article, login ও queue parity যাচাইয়ের পরই cutover করুন।"]:[],
   nextSafeStep:"Supabase quota recovery বা verified owner-side export → TiDB পূর্ণ schema/data migration → parity ও login/queue tests → অনুমোদিত একবারের cutover।",
   diagnostics:{worker:home.status,robots:robots.status,sitemap:sitemap.status,sitemapArticleFound:!!articleUrl,sitemapArticleStatus:article.status,newsSitemap:newsmap.status,newsSitemapCount:newsLocations.length,supabaseStatus:supa.status,tidbConnected:!!db.ok,tidbSchemaMigrated:!!db.schemaMigrated}
  });
 }catch(error){
  return res.status(503).json({ok:false,error:"COMMAND_EXECUTION_FAILED",message:"কমান্ড API-তে অভ্যন্তরীণ ত্রুটি হয়েছে।",detail:String(error&&error.message||error).slice(0,200)});
 }
};