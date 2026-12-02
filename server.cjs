const http=require('node:http');
const fs=require('node:fs');
const limits=new Map();let total=0,day='';
http.createServer(async(req,res)=>{
const origin=req.headers.origin;
if(['https://bitkiguard.onrender.com','https://boteogretmeni-rgb.github.io'].includes(origin))res.setHeader('Access-Control-Allow-Origin',origin);
res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');res.setHeader('Access-Control-Allow-Headers','Content-Type');res.setHeader('Vary','Origin');
const send=(status,obj)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(obj));};
if(req.method==='OPTIONS'){res.writeHead(204);return res.end();}
if(req.method==='GET'&&req.url==='/')return send(200,{service:'BitkiAI',configured:!!process.env.GEMINI_API_KEY});
if(req.method!=='POST'||req.url!=='/chat')return send(404,{error:'Bulunamadı'});
if(!process.env.GEMINI_API_KEY)return send(503,{error:'API anahtarı henüz tanımlanmadı.'});
try{
let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>20000)return send(413,{error:'Mesaj çok uzun.'});}
const {messages}=JSON.parse(raw);
if(!Array.isArray(messages)||!messages.length||messages.length>12||messages.some(m=>!['user','model'].includes(m.role)||typeof m.text!=='string'||m.text.length>2000)||messages.at(-1).role!=='user')return send(400,{error:'Geçersiz mesaj.'});
const now=Date.now(),today=new Date().toISOString().slice(0,10);if(day!==today){day=today;total=0;limits.clear();}
const ip=req.socket.remoteAddress;const prev=limits.get(ip)||0;if(now-prev<3000||total>=100)return send(429,{error:'Kullanım sınırına ulaşıldı. Daha sonra tekrar dene.'});limits.set(ip,now);total++;
const model=process.env.GEMINI_MODEL||'gemini-2.5-flash';
const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':process.env.GEMINI_API_KEY},body:JSON.stringify({systemInstruction:{parts:[{text:'Sen BitkiGuard oyunundaki Türkçe konuşan BitkiAI bitki danışmanısın. Bitki bakımı, türleri, sulama, ışık, evcil hayvan toksisitesi ve oyun hakkında kısa, anlaşılır cevap ver. Emin olmadığında belirt, türü doğrulamadan güvenli olduğunu söyleme. Zehirlenme şüphesinde hemen veteriner veya sağlık uzmanına yönlendir; kusturma önerme. Kişisel bilgi isteme. Bitki dışı soruları nazikçe yönlendir.'}]},contents:messages.map(m=>({role:m.role,parts:[{text:m.text}]})),generationConfig:{maxOutputTokens:700}}),signal:AbortSignal.timeout(25000)});
if(!r.ok){const j=await r.json().catch(()=>({}));const code=j.error?.status||'UNKNOWN';console.warn('Gemini upstream status',r.status,code);return send(r.status===429?429:502,{error:'Gemini bağlantı hatası ('+r.status+' / '+code+'). '+(r.status===429?'Kota sınırı.':r.status===404?'Model bulunamadı.':r.status===403||r.status===401?'API erişim iznini kontrol et.':r.status===400?'API anahtarı veya istek ayarını kontrol et.':'Daha sonra tekrar dene.')});}
const j=await r.json();const reply=j.candidates?.[0]?.content?.parts?.filter(p=>!p.thought).map(p=>p.text||'').join('');return reply?send(200,{reply}):send(502,{error:'Yanıt alınamadı.'});
}catch(e){return send(500,{error:'Bağlantı hatası. Tekrar dene.'});}
}).listen(process.env.PORT||10000,'0.0.0.0');
