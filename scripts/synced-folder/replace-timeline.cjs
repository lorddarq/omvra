// Test C, second method: after replacing an uploaded file, watch for a fixed time and record every
// state change, instead of stopping at the first "uploaded". Usage: node replace-timeline.cjs <sync-status> <folder> [runs] [new|replace]
const fs=require('fs'),path=require('path'),os=require('os'),crypto=require('crypto');const {execFileSync}=require('child_process');
const [bin,dir,n='10',mode='replace']=process.argv.slice(2),WATCH=8000;const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'omvra-sync-'));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const out=[];
(async()=>{for(let i=0;i<+n;i++){const name=mode==='new'?`fresh-${Date.now()}.bin`:`copy-${i}.bin`,t=path.join(tmp,name),to=path.join(dir,name);fs.writeFileSync(t,crypto.randomBytes(1_200_000));
 const log=[];let last='';const t0=performance.now();fs.renameSync(t,to);let end=WATCH;
 while(performance.now()-t0<end){const s=JSON.parse(execFileSync(bin,[to],{encoding:'utf8'}));const k=(s.error?'error '+s.error:s.uploaded?'uploaded':s.uploading?'uploading':'waiting')+(s.uploadError?' ('+s.uploadError+')':'');const at=Math.round(performance.now()-t0);if(k!==last){log.push([at,k]);last=k}await sleep(20)}
 out.push(log);console.log(JSON.stringify(log))}fs.rmSync(tmp,{recursive:true})})();
