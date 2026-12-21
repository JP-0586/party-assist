'use strict';
// Offline party handoff. Scripts are deliberately excluded; only party state is transferred.
(function(){
 const lib=globalThis.PartyHandoffLib;
 const PREFIX='PA1.', MAX_JSON=100000, MAX_TOKEN=180000;
 const keys=['config','stage','index','run','remaining','holdRemaining','finished','status','seats','blocked','friends','note','seatHistory','arrivalRests','memoSeatHistory','memoArrivalRests','femaleStatusEvents'];
 const isObject=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 const integer=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
 function snapshot(state,now=Date.now()){
  return {v:1,sentAt:now,...Object.fromEntries(keys.map(k=>[k,state[k]]))};
 }
 function b64(bytes){
  let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(binary).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 }
 function encode(data){
  const bytes=new TextEncoder().encode(JSON.stringify(data));
  if(bytes.length>MAX_JSON)throw Error('メモが長すぎます。短くしてから引き継いでください。');
  return PREFIX+b64(lib.pako.deflateRaw(bytes,{level:9}));
 }
 function extract(value){
  const str=String(value).trim();
  if(str.length>MAX_TOKEN+2048)throw Error('引き継ぎデータが大きすぎます。');
  if(str.startsWith(PREFIX))return str;
  try{const url=new URL(str);const token=new URLSearchParams(url.hash.slice(1)).get('handoff');if(token?.startsWith(PREFIX))return token;}catch(e){}
  throw Error('PARTY ASSISTの引き継ぎリンクまたはコードを入力してください。');
 }
 function decode(value){
  const token=extract(value),raw=token.slice(PREFIX.length);
  if(!raw||raw.length>MAX_TOKEN||!/^[A-Za-z0-9_-]+$/.test(raw))throw Error('引き継ぎデータが正しくありません。');
  let data;
  try{
   const bytes=Uint8Array.from(atob(raw.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-raw.length%4)%4)),c=>c.charCodeAt(0));
   const inflater=new lib.pako.Inflate({raw:true,chunkSize:4096}),chunks=[];
   let length=0;inflater.onData=chunk=>{length+=chunk.length;if(length>MAX_JSON)throw Error('size');chunks.push(chunk);};
   if(!inflater.push(bytes,true)||inflater.err||!inflater.ended)throw Error('inflate');
   const all=new Uint8Array(length);let pos=0;for(const ch of chunks){all.set(ch,pos);pos+=ch.length;}
   data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(all));
  }catch(e){throw Error('引き継ぎデータを読み取れませんでした。再度読み取ってください。');}
  return validate(data);
 }
 function validate(d){
  const invalid=()=>{throw Error('この引き継ぎデータの形式は使用できません。');};
  if(!isObject(d)||d.v!==1||!integer(d.sentAt,0,8640000000000000)||!isObject(d.config))invalid();
  const c=d.config;
  if(!Object.hasOwn(venues,c.venue)||!venues[c.venue].booths.includes(c.booth)||!Object.hasOwn(workflows,c.format)||!integer(c.male,4,12)||!integer(c.female,4,12)||!integer(c.eventHour,0,23)||![0,10,20,30,40,50].includes(c.eventMinute)||typeof c.parallel!=='boolean'||typeof c.manual!=='boolean'||!integer(c.rounds,4,12)||!durationOptions('talk').includes(c.talk)||!durationOptions('memo').includes(c.memo))invalid();
  const max=Math.max(c.male,c.female);
  const person=(p)=>typeof p==='string'&&/^([1-9]|1[0-2])[男女]$/.test(p)&&parseInt(p,10)<=(p.endsWith('男')?c.male:c.female);
  if(!Array.isArray(d.blocked)||d.blocked.some(n=>!integer(n,1,max))||new Set(d.blocked).size!==d.blocked.length||max-d.blocked.length<4)invalid();
  if(!isObject(d.status)||Object.entries(d.status).some(([p,v])=>!person(p)||!['late','advance','noshow','arrived'].includes(v)))invalid();
  if(!isObject(d.seats)||Object.entries(d.seats).some(([p,v])=>!person(p)||!integer(v,1,max)))invalid();
  if(!Array.isArray(d.friends)||d.friends.some(g=>!Array.isArray(g)||g.length<2||g.some(p=>!person(p))||new Set(g).size!==g.length))invalid();
  const count=c.manual?c.rounds:max-d.blocked.length,steps=count+(c.memo>0?1:0);
  if(!workflows[c.format].stages.includes(d.stage)||!integer(d.index,0,steps-1)||typeof d.finished!=='boolean'||(d.finished&&d.stage!=='closing')||typeof d.note!=='string')invalid();
  if(d.run!==null&&!integer(d.run,0,8640000000000000))invalid();
  if(d.remaining!==null&&!integer(d.remaining,0,8640000))invalid();
  const holdRemaining=d.holdRemaining??null;
  if(holdRemaining!==null&&(!integer(holdRemaining,0,TIMER_ZERO_HOLD)||d.stage!=='timer'||d.run!==null||d.remaining!==0))invalid();
  if(d.stage!=='timer'&&d.run!==null)invalid();
  const seatHistory=d.seatHistory??{};
  if(!isObject(seatHistory))invalid();
  const memoSeatHistory=d.memoSeatHistory??null;
  if(memoSeatHistory!==null&&(!isObject(memoSeatHistory)||!integer(memoSeatHistory.round,1,12)))invalid();
  for(const [r,h] of [...Object.entries(seatHistory),...(memoSeatHistory?[[String(memoSeatHistory.round),memoSeatHistory]]:[])]){
   if(!/^([1-9]|1[0-2])$/.test(r)||!isObject(h)||!integer(h.male,4,12)||!integer(h.female,4,12))invalid();
   const max=Math.max(h.male,h.female),person=p=>/^([1-9]|1[0-2])[男女]$/.test(p)&&parseInt(p,10)<=(p.endsWith('男')?h.male:h.female);
   if(!isObject(h.seats)||Object.entries(h.seats).some(([p,v])=>!person(p)||!integer(v,1,max))||!isObject(h.status)||Object.entries(h.status).some(([p,v])=>!person(p)||!['late','advance','noshow','arrived'].includes(v))||!Array.isArray(h.blocked)||new Set(h.blocked).size!==h.blocked.length||h.blocked.some(v=>!integer(v,1,max))||max-h.blocked.length<4)invalid();
  }
  const arrivalRests=d.arrivalRests??{};
  if(!isObject(arrivalRests)||Object.entries(arrivalRests).some(([r,men])=>!/^([1-9]|1[0-2])$/.test(r)||!Array.isArray(men)||men.length>12||new Set(men).size!==men.length||men.some(p=>typeof p!=='string'||!/^([1-9]|1[0-2])男$/.test(p))))invalid();
  const memoArrivalRests=d.memoArrivalRests??[];
  if(!Array.isArray(memoArrivalRests)||memoArrivalRests.length>12||new Set(memoArrivalRests).size!==memoArrivalRests.length||memoArrivalRests.some(p=>typeof p!=='string'||!/^([1-9]|1[0-2])男$/.test(p)))invalid();
  const femaleStatusEvents=d.femaleStatusEvents??{};
  if(!isObject(femaleStatusEvents)||Object.entries(femaleStatusEvents).some(([p,e])=>!/^([1-9]|1[0-2])女$/.test(p)||!isObject(e)||!['arrived','noshow'].includes(e.state)||!(integer(e.phase,1,12)||['before','memo','after'].includes(e.phase))))invalid();
  const config=Object.fromEntries(['venue','format','male','female','booth','eventHour','eventMinute','parallel','manual','rounds','talk','memo'].map(k=>[k,c[k]]));
  return {v:1,sentAt:d.sentAt,config,stage:d.stage,index:d.index,run:d.run,remaining:d.remaining,holdRemaining,finished:d.finished,status:{...d.status},seats:{...d.seats},blocked:[...d.blocked],friends:d.friends.map(g=>[...g]),note:d.note,seatHistory,arrivalRests,memoSeatHistory,memoArrivalRests,femaleStatusEvents};
 }
 function progressAt(data,now=Date.now()){
  const c=data.config,count=c.manual?c.rounds:Math.max(c.male,c.female)-data.blocked.length;
  if(data.stage!=='timer')return {stage:data.stage,round:null,remaining:null};
  const steps=[];
  for(let i=1;i<=count;i++){
   steps.push({key:'talk',round:i,sec:c.talk});
   if(c.memo>0&&i===Math.ceil(count/2))steps.push({key:'memo',round:i,sec:c.memo});
  }
  let index=data.index,end=data.run;
  if(end!==null)while(now>=end+timerHoldMs(steps[index])){
   const transition=end+timerHoldMs(steps[index]);
   if(++index>=steps.length)return {stage:'talkEnd',round:null,remaining:null};
   end=transition+steps[index].sec*1000;
  }
  const cur=steps[index];
  return {stage:'timer',round:cur.round,key:cur.key,remaining:end===null?(data.remaining??cur.sec):Math.max(0,Math.ceil((end-now)/1000)),paused:end===null};
 }
 function linkFor(token){
  const url=new URL(location.href);url.search='';url.hash='handoff='+token;return url.href;
 }
 function makeQR(link){
  if(!/^[\x00-\x7f]+$/.test(link)||link.length>2953)throw Error('QRコードの容量を超えています。');
  const qr=new lib.QRCode(-1,link.length<=2331?0:1);qr.addData(link);qr.make();return qr;
 }
 function drawQR(canvas,link){
  const qr=makeQR(link),size=qr.getModuleCount(),cell=6,margin=4;
  canvas.width=canvas.height=(size+margin*2)*cell;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#000';
  for(let r=0;r<size;r++)for(let c=0;c<size;c++)if(qr.isDark(r,c))ctx.fillRect((c+margin)*cell,(r+margin)*cell,cell,cell);
 }
 // Testable protocol functions; no network or remote storage.
 const protocol={snapshot,encode,decode,validate,extract,makeQR,progressAt};
 if(typeof module==='object'&&module.exports){module.exports=protocol;return;}
 const dialog=$('handoffDialog'),content=$('handoffContent');
 let incoming=null,share='';
 function open(){if(!dialog.open){if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');document.documentElement.classList.add('handoff-open');}}
 function close(){incoming=null;share='';content.innerHTML='';if(dialog.open){if(typeof dialog.close==='function')dialog.close();else dialog.removeAttribute('open');}document.documentElement.classList.remove('handoff-open');}
 function screen(html){open();content.innerHTML=html;content.scrollTop=0;}
 function button(label,action,cls=''){return '<button type="button" class="'+cls+'" data-handoff="'+action+'">'+label+'</button>';}
 function status(message){const out=$('handoffStatus');if(out)out.textContent=message;}
 function exportParty(){
  incoming=null;share='';
  if(tick())render();
  try{
   const url=linkFor(encode(snapshot(s)));
   screen('<h2>引き継ぎQRコード</h2><p class="muted">交代するスタッフのカメラで読み取ってください。</p><canvas id="handoffQR" aria-label="引き継ぎ用QRコード"></canvas><p id="handoffQrNote" class="muted"></p><p class="muted">タイマーは停止しません。QRコードには参加者情報とメモも含まれます。必要な相手だけに共有してください。</p>');
   try{drawQR($('handoffQR'),url)}catch(e){$('handoffQR').hidden=true;$('handoffQrNote').textContent='データ量が多いためQRコードを作成できません。メモを短くしてから再表示してください。';}
  }catch(e){screen('<p class="notice">'+esc(e.message)+'</p>');}
 }
 function receive(){
  incoming=null;share='';
  screen('<h2>進行を引き継ぐ</h2><p class="muted">カメラでQRコードを読み取り、ブラウザ画面でコピーしたリンクを貼り付けてください。</p><textarea id="handoffInput" rows="3" placeholder="引き継ぎリンクを貼り付け" aria-label="引き継ぎリンク"></textarea>'+button('引き継ぐ','inspect','primary wide')+'<p id="handoffStatus" role="status" class="muted"></p>');
 }
 // QR links opened by the system camera are copy-only. Only the settings
 // paste form can initiate an import, including when the browser opens the same app.
 function linkCopyPage(value){
  incoming=null;share='';
  try{decode(value);share=linkFor(extract(value));
   screen('<h2>引き継ぎリンク</h2><p>リンクをコピーし、PARTY ASSISTの設定画面から「引き継ぐ」を開いて貼り付けてください。</p>'+button('引き継ぎリンクをコピー','copy','primary wide')+'<textarea id="handoffShare" rows="2" readonly aria-label="引き継ぎリンク"></textarea><p id="handoffStatus" role="status" class="muted"></p>');
   $('handoffShare').value=share;
  }catch(e){screen('<p class="notice">'+esc(e.message)+'</p>');}
 }
 function inspect(value){
  try{
   const data=decode(value);incoming=data;share='';const c=data.config;
   const count=c.manual?c.rounds:Math.max(c.male,c.female)-data.blocked.length;
   const progress=progressAt(data),stage=progress.stage==='timer'?(progress.key==='memo'?'メモタイム':'トークタイム '+progress.round+' / '+count)+'（'+(progress.paused?'一時停止中':'進行中')+'・確認時の残り '+clock(progress.remaining)+'）':(labels[progress.stage]||progress.stage);
   screen('<h2>引き継ぎ内容を確認</h2><section class="card"><div class="line">'+esc(venues[c.venue].name)+' ／ '+esc(c.booth)+'</div><div class="line">'+esc(c.format==='single'?'シングル':'複数')+' ・ '+c.eventHour+'時'+String(c.eventMinute).padStart(2,'0')+'分開催</div><div class="line">男性'+c.male+'名 ／ 女性'+c.female+'名 ・ トーク'+count+'回</div><div class="line">進行状況：'+esc(stage)+'</div></section><p class="notice">この端末の現在のパーティー設定・進行状況・参加者情報・メモを上書きします。台本は変更しません。</p>'+(data.stage==='timer'&&data.run!==null?'<p class="muted">終了予定時刻を引き継ぎ、経過した分も自動進行します。両端末の時刻設定を合わせてください。</p>':'')+button('この内容で引き継ぐ','apply','primary wide')+button('キャンセル','receive','wide'));
  }catch(e){status(e.message);}
 }
 function apply(){
  if(!incoming)return;
  if(!confirm('この端末に保存されているパーティーを引き継ぎデータで上書きしますか？'))return;
  const data=incoming;
  release();for(const key of keys)s[key]=data[key];
  s.friends=s.friends.map(sortFriendGroup);selected=[];editFriend=-1;seatMoveMode=false;lateChoice=null;memoManage=false;kind='late';scriptFormat=s.config.format;
  close();tab='progress';tick();save();render();wake();window.scrollTo({top:0,left:0,behavior:'instant'});
 }
 async function copy(){
  if(!share)return;
  try{if(!navigator.clipboard?.writeText)throw Error('clipboard');await navigator.clipboard.writeText(share);status('リンクをコピーしました。');}
  catch(e){const field=$('handoffShare');field?.focus();field?.select();try{if(document.execCommand('copy')){status('リンクをコピーしました。');return;}}catch(err){}status('表示されたリンクを長押ししてコピーしてください。');}
 }
 document.addEventListener('click',e=>{const b=e.target.closest('[data-handoff]');if(!b)return;const action=b.dataset.handoff;const actions={export:exportParty,receive,inspect:()=>{const input=$('handoffInput');if(input)inspect(input.value);},apply,copy,close};actions[action]?.();});
 dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
 dialog.addEventListener('close',()=>{document.documentElement.classList.remove('handoff-open');});
 function handleLink(){
  const token=new URLSearchParams(location.hash.slice(1)).get('handoff');if(!token)return;
  try{history.replaceState(null,'',location.pathname+location.search);}catch(e){}
  linkCopyPage(token);
 }
 window.addEventListener('hashchange',handleLink);handleLink();
})();
