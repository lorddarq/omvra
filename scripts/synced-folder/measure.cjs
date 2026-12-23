// See METHOD.md. Usage: node measure.cjs <sync-status binary> <empty test folder> [runs]
const fs=require('fs'),path=require('path'),os=require('os'),crypto=require('crypto');const {execFileSync}=require('child_process');
const [bin,dir,n='10']=process.argv.slice(2),N=+n,SIZE=1_200_000,LIMIT=90_000;
if(fs.readdirSync(dir).filter(f=>f!=='.DS_Store').length)throw new Error('The test folder must be empty');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'omvra-sync-'));
const read=(...p)=>execFileSync(bin,p,{encoding:'utf8'}).trim().split('\n').map(JSON.parse);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const sha=b=>crypto.createHash('sha1').update(b).digest('hex');
const make=name=>{const b=crypto.randomBytes(SIZE),t=path.join(tmp,name);fs.writeFileSync(t,b);return{t,to:path.join(dir,name),sha:sha(b)}};
const until=async(files,t0)=>{const seen=new Set(),at={};while(performance.now()-t0<LIMIT){for(const s of read(...files)){seen.add(s.error?'error '+s.error:s.uploaded?'uploaded':s.uploading?'uploading':'waiting');if(s.uploaded&&!at[s.path])at[s.path]=Math.round(performance.now()-t0)}if(Object.keys(at).length===files.length)break;await sleep(50)}return{at,seen:[...seen]}};
const sum=a=>{const s=a.filter(x=>x!=null).sort((x,y)=>x-y);return{runs:a.length,finished:s.length,median:s.length?Math.round((s[(s.length-1)>>1]+s[s.length>>1])/2):null,slowest:s.at(-1)??null,fastest:s[0]??null}};
(async()=>{const out={when:new Date().toISOString(),os:os.release(),node:process.version,raw:{}};const files=[];
 const A=[];for(let i=0;i<N;i++){const f=make(`copy-${i}.bin`);const t0=performance.now();fs.renameSync(f.t,f.to);const r=await until([f.to],t0);A.push({ms:r.at[f.to]??null,seen:r.seen});files.push(f)}out.raw.A=A;console.error('A',JSON.stringify(sum(A.map(x=>x.ms))));
 const B=[];for(const f of files){const ev=read('--evict',f.to)[0];if(ev.error){B.push({error:ev.error});continue}await sleep(200);const st=fs.statSync(f.to),info=read(f.to)[0];const t0=performance.now();const b=fs.readFileSync(f.to);const ms=Math.round(performance.now()-t0);B.push({ms,size:st.size,blocks:st.blocks,listed:fs.readdirSync(dir).includes(path.basename(f.to)),download:info.download,uploaded:info.uploaded,same:sha(b)===f.sha,blocksAfter:fs.statSync(f.to).blocks})}out.raw.B=B;console.error('B',JSON.stringify(sum(B.map(x=>x.ms))));
 const C=[];for(let i=0;i<N;i++){const f=make(`copy-${i}.bin`);const t0=performance.now();fs.renameSync(f.t,f.to);const r=await until([f.to],t0);C.push({ms:r.at[f.to]??null,seen:r.seen})}out.raw.C=C;console.error('C',JSON.stringify(sum(C.map(x=>x.ms))));
 const d=Array.from({length:10},(_,i)=>make(`burst-${i}.bin`));const t0=performance.now();for(const f of d)fs.renameSync(f.t,f.to);const r=await until(d.map(f=>f.to),t0);out.raw.D={each:d.map(f=>r.at[f.to]??null),seen:r.seen};console.error('D',JSON.stringify(sum(out.raw.D.each)));
 out.summary={A:sum(A.map(x=>x.ms)),B:sum(B.map(x=>x.ms)),C:sum(C.map(x=>x.ms)),D:sum(out.raw.D.each)};out.names=fs.readdirSync(dir);fs.rmSync(tmp,{recursive:true});console.log(JSON.stringify(out,null,1))})();
