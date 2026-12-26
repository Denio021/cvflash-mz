const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EVENTS=new Set(['page_view','buy_click','payment_started']);
const DEVICES=new Set(['mobile','tablet','desktop']);
module.exports=async function handler(req,res){
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Method not allowed'});}
 const origin=req.headers.origin,host=req.headers.host;
 if(origin&&host){try{if(new URL(origin).host!==host)return res.status(403).json({error:'Origin not allowed'});}catch(_){return res.status(403).json({error:'Origin not allowed'});}}
 const body=req.body||{},event=String(body.event||''),visitorId=String(body.visitorId||''),sessionId=String(body.sessionId||''),device=String(body.device||'');
 const page=typeof body.page==='string'&&/^\/[a-zA-Z0-9/_-]{0,119}$/.test(body.page)?body.page:'/';
 if(!EVENTS.has(event)||!UUID.test(visitorId)||!UUID.test(sessionId)||!DEVICES.has(device))return res.status(400).json({error:'Invalid analytics event'});
 const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)return res.status(503).json({error:'Analytics not configured'});
 try{
  const response=await fetch(url.replace(/\/$/,'')+'/rest/v1/cvflash_analytics_events',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify({event,visitor_id:visitorId,session_id:sessionId,device,page})});
  if(!response.ok){console.error('CVFLASH analytics insert failed:',response.status,(await response.text()).slice(0,300));return res.status(503).json({error:'Could not record analytics'});}
  return res.status(204).end();
 }catch(error){console.error('CVFLASH analytics error:',error.message);return res.status(503).json({error:'Could not record analytics'});}
};