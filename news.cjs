'use strict';
// A database-side operation only. No public address-list endpoint. Never send
// mail from this command and never print a contact or unsubscribe token.
const fs=require('node:fs'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
function audience(db){
 const rows=db.prepare('SELECT email,changed,leaveKey FROM contacts WHERE subscribed=1 AND verified>0 ORDER BY player').all();
 const lines=['email,subscribed_utc,unsubscribe_url'];
 for(const row of rows){
   if(!/^[a-z0-9][a-z0-9._%+-]*@[a-z0-9.-]+$/.test(row.email)||!/^[a-f0-9]{48}$/.test(row.leaveKey))
     throw Error('Review invalid contact data before export.');
   lines.push([row.email,new Date(row.changed).toISOString(),'https://roadmanrumble.com/api/unsubscribe#'+row.leaveKey].join(','))
 }
 return lines.join('\r\n')+'\r\n'
}
if(require.main===module){
 const target=process.argv[3];
 if(process.argv[2]!=='--opted-in'||!target||!path.isAbsolute(target)||path.extname(target)!=='.csv')
   throw Error('Specify --opted-in and a new absolute private CSV path outside the game.');
 const dir=fs.realpathSync(path.dirname(target));
 if(!path.relative(__dirname,dir).startsWith('..'+path.sep)&&path.parse(dir).root===path.parse(__dirname).root)
   throw Error('Choose a private directory outside the site.');
 const db=new DatabaseSync(process.env.RENDER?'/var/data/careers.sqlite':process.env.RR_DATABASE,{readOnly:true});
 try{
   const csv=audience(db);
   fs.writeFileSync(target,csv,{flag:'wx',mode:0o600});
   console.log('Verified opt-ins exported',csv.split('\r\n').length-2)
 }finally{db.close()}
}
module.exports={audience};
