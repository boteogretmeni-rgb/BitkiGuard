const http=require('node:http');
const fs=require('node:fs');
const limits=new Map();let total=0,day='';
http.createServer(async(req,res)=>{
const origin=req.headers.origin;
if(['https://bitkiguard.onrender.com','https://boteogretmeni-rgb.github.io'].includes(origin))res.setHeader('Access-Control-Allow-Origin',origin);
res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');res.setHeader('Access-Control-Allow-Headers','Content-Type');res.setHeader('Vary','Origin');
const send=(status,obj)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(obj));};
if(req.method==='OPTIONS'){res.writeHead(204);return res.end();}
if(req.method==='GET'&&req.url==='/')return send(200,{service:'BitkiAI',configured:!!process.env.EVREN_API_KEY});
if(req.method!=='POST'||req.url!=='/chat')return send(404,{error:'Bulunamadı'});
if(!process.env.EVREN_API_KEY)return send(503,{error:'API anahtarı henüz tanımlanmadı.'});
try{
let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>20000)return send(413,{error:'Mesaj çok uzun.'});}
const {messages}=JSON.parse(raw);
if(!Array.isArray(messages)||!messages.length||messages.length>12||messages.some(m=>!['user','model'].includes(m.role)||typeof m.text!=='string'||m.text.length>2000)||messages.at(-1).role!=='user')return send(400,{error:'Geçersiz mesaj.'});
const now=Date.now(),today=new Date().toISOString().slice(0,10);if(day!==today){day=today;total=0;limits.clear();}
const ip=req.socket.remoteAddress;const prev=limits.get(ip)||0;if(now-prev<3000||total>=20)return send(429,{error:'Kullanım sınırına ulaşıldı. Daha sonra tekrar dene.'});limits.set(ip,now);total++;
const model=process.env.EVREN_MODEL||'auto';
const r=await fetch('https://evren-llmapi.ssyz.org.tr/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json','X-API-Key':process.env.EVREN_API_KEY},body:JSON.stringify({model,messages:[{role:'system',content:'Sen BitkiGuard oyunundaki Türkçe konuşan BitkiAI bitki danışmanısın. Bitki bakımı, türleri, sulama, ışık, evcil hayvan toksisitesi ve oyun hakkında kısa, anlaşılır cevap ver. Emin olmadığında belirt, türü doğrulamadan güvenli olduğunu söyleme. Zehirlenme şüphesinde hemen veteriner veya sağlık uzmanına yönlendir; kusturma önerme. Kişisel bilgi isteme. Bitki dışı soruları nazikçe yönlendir.'},...messages.map(m=>({role:m.role==='model'?'assistant':'user',content:m.text}))],max_tokens:350,stream:false}),signal:AbortSignal.timeout(45000)});
const j=await r.json().catch(()=>({}));
if(!r.ok){const raw=j.error?.code||j.error?.type||j.code||'';const code=typeof raw==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(raw)?raw:'UNKNOWN';console.warn('EVREN upstream status',r.status,code);return send(r.status===429?429:502,{error:'EVREN bağlantı hatası ('+r.status+' / '+code+'). '+(r.status===402?'Kredi bakiyesini kontrol et.':r.status===403?'Kullanım şartlarını ve erişim iznini kontrol et.':r.status===429?'Kota sınırı.':'API ayarlarını kontrol et.')});}
const reply=j.choices?.[0]?.message?.content;return typeof reply==='string'&&reply.trim()?send(200,{reply}):send(502,{error:'EVREN yanıtı alınamadı.'});
}catch(e){return send(500,{error:'Bağlantı hatası. Tekrar dene.'});}
}).listen(process.env.PORT||10000,'0.0.0.0');
