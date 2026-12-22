'use strict';
// The release manifest is the only list of public files. Neither server
// modules nor career storage can be retrieved by constructing a path.
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {Readable,Transform}=require('node:stream');
const {pipeline}=require('node:stream/promises');
const zlib=require('node:zlib');
const release=require('./release.json');
const {roomsForDelivery}=require(release.site?'./rooms':'./delivery-server');
const career=release.site?require('./accounts'):null;
const files=new Map(Object.entries(release.files));
const port=Number(process.env.PORT||process.argv[2]||(release.site?3198:8845));
const bind=process.env.RENDER==='true'?'0.0.0.0':'127.0.0.1';
for(const entry of files.values()){
  entry.parts=entry.parts.map(part=>{
    const file=path.join(__dirname,'files',part);
    return {file,length:fs.statSync(file).size,offset:0}
  });
  if(entry.parts.reduce((acc,item)=>acc+item.length,0)!==entry.bytes)throw Error('Incomplete playtest upload.');
}
// Fixed, public game slices only. Request paths never name files on disk.
for(const [id,runs] of Object.entries(release.streetData||{})){
  if(!/^[a-f0-9]{64}$/.test(id))throw Error('Invalid street data id');
  const parts=[];
  let bytes=0;
  for(const [key,start,count] of runs){
    const item=files.get(key);
    if(!item||item.br||!/^\/Palmer\/Content\/Paks\/Palmer-Wasm\.(pak|ucas)$/.test(key)||
       !Number.isSafeInteger(start)||!Number.isSafeInteger(count)||start<0||count<1||start+count>item.raw)
      throw Error('Invalid archive extent');
    let pos=0;
    for(const part of item.parts){
      const first=Math.max(start-pos,0),end=Math.min(part.length,start+count-pos);
      if(end>first)parts.push({file:part.file,offset:first,length:end-first});
      pos+=part.length
    }
    bytes+=count
  }
  files.set('/street-data/'+id,{id,parts,raw:bytes,bytes,type:'application/octet-stream',immutable:true})
}
const accounts=career?.accountsForServer('');
const routes=new Map([['/','/start.html'],['/unreal','/index.html'],['/classic','/classic.html'],['/postcode.html','/classic.html']]);
const server=http.createServer(async(req,res)=>{
  const route=req.url.split('?')[0];
  const stop=code=>{res.writeHead(code);res.end()};
  for(const [key,value] of Object.entries({
    'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp',
    'Cross-Origin-Resource-Policy':'same-origin','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
    'Cache-Control':'no-store','Permissions-Policy':'camera=(), microphone=(), geolocation=()'
  }))res.setHeader(key,value);
  if(route==='/__ue/log'||route==='/favicon.ico')return stop(204);
  if(career && (route==='/admin'||route==='/admin/'))return career.serveAccounts(accounts,req,res,'studio');
  if(career && route.startsWith('/api/'))return career.serveAccounts(accounts,req,res,route.slice(5));
  if(!['GET','HEAD'].includes(req.method))return stop(405);
  if(route==='/healthz'){
    if(release.site){
      res.writeHead(200,{'Content-Type':'text/plain','X-RR-Revision':release.revision,'X-RR-Accounts':accounts?'ready':'unavailable'});
      return res.end('ok')
    }
    res.writeHead(200,{'Content-Type':'application/json'});
    return res.end(JSON.stringify({ready:true,revision:release.revision,protocol:release.protocol}));
  }
  const f=files.get(release.site?(routes.get(route)||route):(route==='/'?'/index.html':route));
  if(!f)return stop(404);
  res.setHeader('Content-Type',f.type);
  res.setHeader('Accept-Ranges','bytes');
  res.setHeader('Vary','Accept-Encoding');
  const range=req.headers.range;
  const br=f.br&&!range&&/(^|,)\s*br(\s*;|\s*,|$)/i.test(req.headers['accept-encoding']||'');
  const tag='"'+f.id+(br?'-br':'')+'"';
  res.setHeader('ETag',tag);
  res.setHeader('Cache-Control',f.type.startsWith('text/html')?'no-store':
    f.immutable||/^\/assets\/rr-[a-f0-9]{16}\./.test(route)?'public,max-age=31536000,immutable':'public,max-age=0,must-revalidate,no-transform');
  if(!range && req.headers['if-none-match']===tag)return stop(304);
  if(br)res.setHeader('Content-Encoding','br');
  let start=0,end=(br?f.bytes:f.raw)-1;
  if(range){
    const m=/^bytes=(\d*)-(\d*)$/.exec(range);
    if(!m||!(m[1]||m[2]))return stop(416);
    start=m[1]?Number(m[1]):Math.max(0,f.raw-Number(m[2]));
    if(m[1]&&m[2])end=Math.min(end,Number(m[2]));
    if(start>end){res.setHeader('Content-Range','bytes */'+f.raw);return stop(416)}
    res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+f.raw);
  }
  res.setHeader('Content-Length',end-start+1);
  res.writeHead(range?206:200);
  if(!f.raw||req.method==='HEAD')return res.end();
  const decode=f.br&&!br;
  async function* pieces(){
    let pos=0;
    for(const part of f.parts){
      const first=decode?0:Math.max(0,start-pos);
      const last=decode?part.length-1:Math.min(part.length-1,end-pos);
      if(first<=last) yield* fs.createReadStream(part.file,{start:first+part.offset,end:last+part.offset});
      pos+=part.length;
      if(!decode && pos>end)break;
    }
  }
  const chain=[Readable.from(pieces(),{objectMode:false})];
  if(decode){
    chain.push(zlib.createBrotliDecompress());
    if(range){
      let pos=0;
      chain.push(new Transform({transform(chunk,encoding,cb){
        const a=Math.max(0,start-pos), b=Math.min(chunk.length,end+1-pos);
        pos+=chunk.length;
        cb(null,b>a?chunk.subarray(a,b):undefined);
      }}));
    }
  }
  try{await pipeline(...chain,res)}
  catch(e){if(!res.destroyed)res.destroy()}
});
roomsForDelivery(server,'/delivery-ws',null,undefined,accounts);
server.keepAliveTimeout=120000;
server.listen(port,bind,()=>console.log('Roadman Rumble UE',release.revision,'on port',port));
