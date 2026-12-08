const { Client } = require("pg");
const EXPECTED = {
  news: ["id","title","body","category","published","created_at"],
  imported_headlines: ["id","source","source_url","title","published_at","collected_at","content_text"],
  video_studio_jobs: ["id","news_id","title","content_snapshot","video_storage_path","status","created_at"]
};
function safeErrorCode(error){
 const code=String(error&&(error.code||error.name)||"UNKNOWN");
 if(["ENOTFOUND","ECONNREFUSED","ETIMEDOUT","EHOSTUNREACH","ECONNRESET"].includes(code))return code;
 if(code==="28P01"||code==="28000")return "AUTH_FAILED";
 if(code==="3D000")return "DATABASE_NOT_FOUND";
 if(["SELF_SIGNED_CERT_IN_CHAIN","CERT_HAS_EXPIRED","UNABLE_TO_VERIFY_LEAF_SIGNATURE"].includes(code))return "TLS_CERTIFICATE_ERROR";
 return "CONNECTION_FAILED";
}
module.exports=async function handler(req,res){
 if(req.method!=="GET"){res.setHeader("Allow","GET");return res.status(405).json({ok:false,error:"METHOD_NOT_ALLOWED"});}
 res.setHeader("Cache-Control","no-store, max-age=0");res.setHeader("X-Content-Type-Options","nosniff");
 const {TIDB_HOST,TIDB_PORT,TIDB_USER,TIDB_PASSWORD,TIDB_DATABASE}=process.env;
 if(!TIDB_HOST||!TIDB_USER||!TIDB_PASSWORD||!TIDB_DATABASE)return res.status(503).json({ok:false,configured:false,code:"MISSING_SERVER_CONFIGURATION",message:"TiDB server-side environment variables are incomplete."});
 const client=new Client({host:TIDB_HOST,port:Number(TIDB_PORT||5432),user:TIDB_USER,password:TIDB_PASSWORD,database:TIDB_DATABASE,ssl:{rejectUnauthorized:true},connectionTimeoutMillis:6000,query_timeout:6000,statement_timeout:5000,application_name:"satyaprobaho-autonomous-agent-health"});
 const started=Date.now();
 try{
  await client.connect();
  const names=Object.keys(EXPECTED);
  const tableResult=await client.query("select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE' and table_name = any($1::text[])",[names]);
  const present=tableResult.rows.map(row=>row.table_name);
  const columnResult=await client.query("select table_name,column_name from information_schema.columns where table_schema='public' and table_name = any($1::text[])",[names]);
  const columns=new Map();
  for(const row of columnResult.rows){if(!columns.has(row.table_name))columns.set(row.table_name,new Set());columns.get(row.table_name).add(row.column_name);}
  const missingColumns={};
  for(const [table,required] of Object.entries(EXPECTED)){
   const available=columns.get(table)||new Set();
   const missing=required.filter(column=>!available.has(column));
   if(!present.includes(table)||missing.length)missingColumns[table]=missing.length?missing:(required.slice());
  }
  const rowCounts={};
  for(const table of present){
   if(!names.includes(table))continue;
   const count=await client.query('select count(*)::bigint as total from public."'+table+'"');
   rowCounts[table]=Number(count.rows[0].total);
  }
  const schemaMigrated=Object.keys(missingColumns).length===0;
  return res.status(200).json({
   ok:true,configured:true,connected:true,latencyMs:Date.now()-started,database:TIDB_DATABASE,
   checkedAt:new Date().toISOString(),publicTableCount:present.length,expectedTables:names,
   presentTables:present,missingColumns,schemaMigrated,rowCounts,
   dataParityVerified:false,
   note:"Schema presence and TiDB row counts are checked read-only. Supabase-to-TiDB data parity has not been verified."
  });
 }catch(error){
  const code=safeErrorCode(error);
  return res.status(503).json({ok:false,configured:true,connected:false,latencyMs:Date.now()-started,code,message:code==="AUTH_FAILED"?"TiDB rejected the configured database credentials.":code==="DATABASE_NOT_FOUND"?"The configured database name was not found.":code==="TLS_CERTIFICATE_ERROR"?"TLS certificate validation failed.":"TiDB connection could not be completed. Check endpoint, network access and cluster status."});
 }finally{try{await client.end();}catch(_){}}
};
