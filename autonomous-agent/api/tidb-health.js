const { Client } = require("pg");
function safeErrorCode(error){const code=String(error&&(error.code||error.name)||"UNKNOWN");if(["ENOTFOUND","ECONNREFUSED","ETIMEDOUT","EHOSTUNREACH","ECONNRESET"].includes(code))return code;if(code==="28P01"||code==="28000")return "AUTH_FAILED";if(code==="3D000")return "DATABASE_NOT_FOUND";if(["SELF_SIGNED_CERT_IN_CHAIN","CERT_HAS_EXPIRED","UNABLE_TO_VERIFY_LEAF_SIGNATURE"].includes(code))return "TLS_CERTIFICATE_ERROR";return "CONNECTION_FAILED";}
module.exports=async function handler(req,res){
 if(req.method!=="GET"){res.setHeader("Allow","GET");return res.status(405).json({ok:false,error:"METHOD_NOT_ALLOWED"});}
 res.setHeader("Cache-Control","no-store, max-age=0");res.setHeader("X-Content-Type-Options","nosniff");
 const {TIDB_HOST,TIDB_PORT,TIDB_USER,TIDB_PASSWORD,TIDB_DATABASE}=process.env;
 if(!TIDB_HOST||!TIDB_USER||!TIDB_PASSWORD||!TIDB_DATABASE)return res.status(503).json({ok:false,configured:false,code:"MISSING_SERVER_CONFIGURATION",message:"TiDB server-side environment variables are incomplete."});
 const client=new Client({host:TIDB_HOST,port:Number(TIDB_PORT||5432),user:TIDB_USER,password:TIDB_PASSWORD,database:TIDB_DATABASE,ssl:{rejectUnauthorized:true},connectionTimeoutMillis:6000,query_timeout:6000,statement_timeout:5000,application_name:"satyaprobaho-autonomous-agent-health"});
 const started=Date.now();
 try{
  await client.connect();
  const result=await client.query(`select current_database() as database,current_user as db_user,now() as checked_at,
   (select count(*)::int from public.news where published is true and deleted_at is null) as "publishedNews",
   (select count(*)::int from public.imported_headlines) as "importedHeadlines",
   (select count(*)::int from public.video_studio_jobs where status='failed') as "videoFailed",
   (select count(*)::int from public.facebook_video_queue where status='failed') as "facebookVideoFailed",
   (select count(*)::int from public.facebook_video_queue where status='uploading') as "facebookUploading",
   (select count(*)::int from public.facebook_post_log where status='failed') as "facebookPostFailed",
   (select count(*)::int from public.youtube_news_queue where status='pending') as "youtubePending",
   (select count(*)::int from public.youtube_news_queue where status='uploaded') as "youtubeUploaded"`);
  const row=result.rows[0];return res.status(200).json({ok:true,configured:true,connected:true,latencyMs:Date.now()-started,database:row.database,user:row.db_user,checkedAt:row.checked_at,publishedNews:row.publishedNews,importedHeadlines:row.importedHeadlines,videoFailed:row.videoFailed,facebookVideoFailed:row.facebookVideoFailed,facebookUploading:row.facebookUploading,facebookPostFailed:row.facebookPostFailed,youtubePending:row.youtubePending,youtubeUploaded:row.youtubeUploaded});
 }catch(error){const code=safeErrorCode(error);return res.status(503).json({ok:false,configured:true,connected:false,latencyMs:Date.now()-started,code,message:code==="AUTH_FAILED"?"TiDB rejected the configured database credentials.":code==="DATABASE_NOT_FOUND"?"The configured database name was not found.":code==="TLS_CERTIFICATE_ERROR"?"TLS certificate validation failed.":"TiDB connection could not be completed. Check endpoint, network access and cluster status."});}
 finally{try{await client.end();}catch(_){}}
};