/* 領域衍生（照搬走盤頁 tpl8 的 derive／gapWarn／applyFilter，只把全域 D、sigTf 改成參數）。
   輸入一天：{m1:[[ts,o,h,l,c,...]],Z,domains:[{name,side,lo,hi,sl}],events:[{i,k,t}],cands,prev:{c,h,l}}
   輸出（原地修改）：domains[].off、brk、events（含被破／起漲起跌點／提醒）、marks。 */
(function(root){
var GD=null,sigTf={5:1,15:1,30:1,60:1};
function derive(D){if(D._dv)return;D._dv=1;const M=D.m1,Z=D.Z,H=D.domains.find(x=>x.name==='突破口高')||D.domains.find(x=>x.side==='空'),L=D.domains.find(x=>x.name==='突破口低')||D.domains.find(x=>x.side==='多');D.brk=[];D.marks=[];D.markBase=[];const o0=M[0][1];const p0=M[59][4];D.domains.forEach(d=>{const inside=o0>=d.lo&&o0<=d.hi,skip=d.side==='多'?o0<d.lo:o0>d.hi;d.off=inside||skip;d.gray=d.off;d.offK=inside?'open':skip?'skip':'';});if(D.near)D.near=D.near.map((v,i)=>{if(!v)return v;const px=M[i]?M[i][4]:o0;return D.domains.some(d=>!d.off&&(px<d.lo?d.lo-px:px>d.hi?px-d.hi:0)<=12)?1:0});const offH=H.off,offL=L.off;
 D.events=D.events.filter(e=>!D.domains.some(d=>d.off&&(e.k===d.name||((e.k==='接近領域'||e.k==='進領域')&&e.t.indexOf(d.name)>=0))));
 D.domains.filter(d=>d.off).forEach(d=>D.events.push(d.offK==='seven'?{i:1,k:d.name+'開盤已在裡面',t:`價格從開盤沒多久就進了${d.name}領域 ${d.lo}～${d.hi}，到 07:00 你開始看盤時已經在裡面（${p0}），這個領域不能用（圖上灰色），也不產生衍生結構`,why:'開盤後一小時內就已經在領域裡，等於開盤直接在領域內，領域失效'}:{i:1,k:d.name+'開盤就在裡面',t:d.offK==='skip'?`開盤價 ${o0} 已越過${d.name}領域 ${d.lo}～${d.hi}，這個領域反灰不能用（圖上灰色），也不產生衍生結構`:`開盤價 ${o0} 就在${d.name}領域 ${d.lo}～${d.hi} 裡面，這個領域反灰不能用（圖上灰色），也不產生衍生結構`,why:'規則：開盤價真的落在領域範圍內、或已越過領域＝領域失效反灰（擦邊在外不算），衍生結構也不產生，不顯示進領域機會'}));
 const hmm=i=>{const t=M[i-1][0].slice(11);return t};
 const kh=M.findIndex(b=>b[2]>=H.hi+1.24),kl=M.findIndex(b=>b[3]<=L.lo-1.24);
 const both=kh>=0&&kl>=0;
 const cand=[];if(!offH&&kh>0)cand.push(kh);if(!offL&&kl>0)cand.push(kl);D.domains.filter(d=>!/^突破口/.test(d.name)&&!d.off).forEach(d=>{const up=d.side==='空';const kx=M.findIndex(b=>up?b[2]>=d.hi+1.24:b[3]<=d.lo-1.24);if(kx>0)cand.push(kx)});
 const firstK=cand.length?Math.min(...cand):-1;const NODER='；但今天已經出過衍生結構了（衍生結構一天只出現一次），這次不再衍生';
 if(offH){}else if(kh===0){D.brk.push({side:'空',name:H.name,i:1});D.events.push({i:1,k:'突破口高被跳過',brk:1,t:`開盤就在突破口高 ${H.hi} 之上，這個領域失效，也不產生衍生結構`,why:'規則：開盤跳過領域＝領域失效，衍生結構也不產生'})}
 else if(kh>0){const hiP=Math.max(...M.slice(0,kh+1).map(b=>b[2]));const bi=kh+1;D.brk.push({side:'空',name:H.name,i:bi});
  let lowP=1e9,kk=0;for(let j=0;j<kh;j++)if(M[j][3]<lowP){lowP=M[j][3];kk=j}lowP=+lowP.toFixed(2);
  const der=kh===firstK;const early=kh<75;D.events.push({i:bi,k:'突破口高被破',brk:1,t:`突破口高 ${H.hi} 被突破（破到 ${hiP.toFixed(2)}）。這個領域消失，不能再在這裡做空`+(der?`；衍生出起漲點 ${lowP}（破位前的當日最低點）`:NODER),why:'規則：突破口高被破＝領域消失，並衍生起漲點（標在破位前的當日最低點），領域往上畫一個領域寬，回落到那裡看反應做多；之後才能在新高找轉空'+(early?'。注意：開盤 15 分鐘內破位形成的，原則上不用，自己判斷':'')+(both?'。注意：今天兩邊都破＝掃盤行情，結構位置作廢':'')});
  if(der)D.events.push({i:bi,k:'起漲點出現',t:`起漲點 ${lowP}，領域 ${lowP}～${(lowP+Z).toFixed(2)}（做多），止損 ${(lowP-1.24).toFixed(2)}`,why:'衍生結構位（突破口高被破後才算數）：回落進領域看反應做多；第一次進領域就試單，起漲點被破就消失、不再衍生',sig:{side:'多',lo:lowP,hi:+(lowP+Z).toFixed(2),sl:+(lowP-1.24).toFixed(2),name:'起漲點領域'}});
  D.markBase.push({k:kh,e:bi,txt:'破高',side:'空',kind:'brk'});if(der)D.markBase.push({k:kk,e:bi,txt:'起漲點',side:'多',kind:'src'})}
 if(offL){}else if(kl===0){D.brk.push({side:'多',name:L.name,i:1});D.events.push({i:1,k:'突破口低被跳過',brk:1,t:`開盤就在突破口低 ${L.lo} 之下，這個領域失效，也不產生衍生結構`,why:'規則：開盤跳過領域＝領域失效，衍生結構也不產生'})}
 else if(kl>0){const loP=Math.min(...M.slice(0,kl+1).map(b=>b[3]));const bi=kl+1;D.brk.push({side:'多',name:L.name,i:bi});
  let hP=-1e9,kk=0;for(let j=0;j<kl;j++)if(M[j][2]>hP){hP=M[j][2];kk=j}hP=+hP.toFixed(2);
  const der=kl===firstK;const early=kl<75;D.events.push({i:bi,k:'突破口低被破',brk:1,t:`突破口低 ${L.lo} 被跌破（破到 ${loP.toFixed(2)}）。這個領域消失，不能再在這裡做多`+(der?`；衍生出起跌點 ${hP}（破位前的當日最高點）`:NODER),why:'規則：突破口低被破＝領域消失，並衍生起跌點（標在破位前的當日最高點），領域往下畫一個領域寬，反彈到那裡看反應做空；之後才能在新低找轉多'+(early?'。注意：開盤 15 分鐘內破位形成的，原則上不用，自己判斷':'')+(both?'。注意：今天兩邊都破＝掃盤行情，結構位置作廢':'')});
  if(der)D.events.push({i:bi,k:'起跌點出現',t:`起跌點 ${hP}，領域 ${(hP-Z).toFixed(2)}～${hP}（做空），止損 ${(hP+1.24).toFixed(2)}`,why:'衍生結構位（突破口低被破後才算數）：反彈進領域看反應做空；第一次進領域就試單，起跌點被破就消失、不再衍生',sig:{side:'空',lo:+(hP-Z).toFixed(2),hi:hP,sl:+(hP+1.24).toFixed(2),name:'起跌點領域'}});
  D.markBase.push({k:kl,e:bi,txt:'破低',side:'多',kind:'brk'});if(der)D.markBase.push({k:kk,e:bi,txt:'起跌點',side:'空',kind:'src'})}
 D.domains.filter(d=>!/^突破口/.test(d.name)&&!d.off).forEach(d=>{const up=d.side==='空';const kx=M.findIndex(b=>up?b[2]>=d.hi+1.24:b[3]<=d.lo-1.24);if(kx<0)return;
  if(kx===0){D.brk.push({side:d.side,name:d.name,i:1});D.events.push({i:1,k:d.name+'被跳過',brk:1,t:`開盤就越過 ${d.name}，這個領域失效，也不產生衍生結構`,why:'規則：開盤跳過領域＝領域失效，衍生結構也不產生'});return}
  const der=kx===firstK;const bi=kx+1,ext=up?'低':'高',nm=up?'小起漲點':'小起跌點',sd=up?'多':'空';D.brk.push({side:d.side,name:d.name,i:bi});
  let px=up?1e9:-1e9,kk=0;for(let j=0;j<kx;j++){if(up?M[j][3]<px:M[j][2]>px){px=up?M[j][3]:M[j][2];kk=j}}px=+px.toFixed(2);
  const lo=up?px:+(px-Z).toFixed(2),hi=up?+(px+Z).toFixed(2):px,sl=up?+(px-1.24).toFixed(2):+(px+1.24).toFixed(2);
  D.events.push({i:bi,k:d.name+'被破',brk:1,t:`${d.name} ${up?d.hi:d.lo} 被${up?'突破':'跌破'}。這個領域消失，不能再在這裡做${up?'空':'多'}`+(der?`；衍生出${nm} ${px}（破位前的當日最${ext}點）`:NODER),why:`規則：${d.name}（美盤回調點）被破＝領域消失，並衍生${nm}（標在破位前的當日最${ext}點），領域往${up?'上':'下'}畫一個領域寬，回${up?'落':'彈'}到那裡看反應做${sd}`});
  if(der)D.events.push({i:bi,k:nm+'出現',t:`${nm} ${px}，領域 ${lo}～${hi}（做${sd}），止損 ${sl}`,why:`衍生結構位（${d.name}被破後才算數）：第一次進領域就試單；${nm}被破就消失、不再衍生`,sig:{side:sd,lo,hi,sl,name:nm+'領域'}});
  D.markBase.push({k:kx,e:bi,txt:up?'破高':'破低',side:d.side,kind:'brk'});if(der)D.markBase.push({k:kk,e:bi,txt:nm,side:sd,kind:'src'})});
 D.events.sort((a,b)=>a.i-b.i);D.evBase=D.events.slice();applyFilter(D)}
function gapWarn(side,i){const M=GD.m1,pc=GD.prev.c,gp=M[0][1]-pc;if(Math.abs(gp)<3)return null;if(!(gp<0?side==='空':side==='多'))return null;for(let k=0;k<Math.min(i,M.length);k++){if(gp>0?M[k][3]<=pc:M[k][2]>=pc)return null}return{gp,pc}}
function applyFilter(D){const M=D.m1,ev=D.evBase.slice(),mk=D.markBase.slice();const offN=D.domains.filter(d=>d.off).map(d=>d.name);
 (D.cands||[]).forEach(c=>{const tfs=Object.keys(c.tfs).map(Number).sort((a,b)=>a-b).filter(tf=>{if(!sigTf[tf])return false;if(!released(D,c.side,c.tfs[tf].i))return false;const kk=c.tfs[tf].k;if(offN.indexOf(kk)<0)return true;const dd=D.domains.find(d=>d.name===kk);return !(dd&&c.px>=dd.lo&&c.px<=dd.hi)});if(!tfs.length)return;const f=tfs.map(tf=>c.tfs[tf]).sort((a,b)=>a.i-b.i)[0];
  const act=[];D.domains.forEach(d=>{if(d.side!==c.side||d.off)return;if((D.brk||[]).some(x=>x.name===d.name&&x.i<=f.i))return;act.push(d)});
  D.evBase.forEach(e=>{if(!e.sig||e.i>f.i||e.sig.side!==c.side)return;let dead=false;for(let q=e.i;q<f.i;q++){if(e.sig.side==='多'?M[q][3]<=e.sig.sl:M[q][2]>=e.sig.sl){dead=true;break}}if(!dead)act.push({name:e.sig.name,lo:e.sig.lo,hi:e.sig.hi})});
  let nd=null,nd0=1e9;act.forEach(d=>{const dist=c.px<d.lo?d.lo-c.px:c.px>d.hi?c.px-d.hi:0;if(dist<nd0){nd0=dist;nd=d}});
  const rem=false; /* 12/13 裁定：訊號在領域附近也畫自己的訊號領域，不再只當提醒（原：nd&&nd0<=D.Z） */
  const gw=gapWarn(c.side,f.i);
  ev.push({i:f.i,k:f.k+(rem?'（提醒）':''),t:(gw?'⚠️缺口未回補，傾向不參考｜':'')+(rem?'提醒：':'')+`當日${c.side==='多'?'新低':'新高'} ${c.px}，轉${c.side}｜`+tfs.map(tf=>(c.tfs[tf].srcs||[c.tfs[tf].k]).map(s=>tf+'分K '+s).join('；')).join('；'),why:(!rem&&D.domains.some(d=>d.off&&d.name===f.k&&(c.px<d.lo||c.px>d.hi)))?`「${f.k}」雖然開盤時在領域裡（領域灰色不能做單），但價格已經穿過它（${c.side==='多'?'跌破':'突破'}昨日${c.side==='多'?'低點':'高點'}），所以這一邊的轉頭訊號放行：當日${c.side==='多'?'新低':'新高'}出現轉${c.side}`:rem?`這個轉${c.side}在「${nd.name}」${nd0===0?'領域裡面':'領域附近（差 '+nd0.toFixed(1)+' 點）'}，做單看領域的結構和止損，不看轉頭的低高點，所以不另外畫領域，只當提醒。要等「${nd.name}」被破了，這類訊號才會另外畫領域`:f.why+(f.i<=90?'。注意：07:00 前後太早，只能試單（規則 2f）':''),sig:rem?undefined:c.sig,tfs,cand:c});
  if(gw){const le=ev[ev.length-1];le.why=(le.why||'')+'。⚠️今天開盤有'+(gw.gp<0?'向下':'向上')+'跳空缺口（'+Math.abs(gw.gp).toFixed(1)+' 點）還沒回補到昨收 '+gw.pc.toFixed(2)+'，缺口方向有利做'+(gw.gp<0?'多':'空')+'，這個轉'+c.side+'訊號傾向不參考'}
  const px=c.px;let k=-1;for(let j=Math.min(f.i,M.length)-1;j>=0;j--){if(Math.abs((c.side==='多'?M[j][3]:M[j][2])-px)<0.011){k=j;break}}if(k>=0)mk.push({k,e:f.i,txt:'轉'+c.side,side:c.side,kind:'sig'})});
 ev.sort((a,b)=>a.i-b.i);D.events=ev.filter(e=>!((e.k==='接近領域'||e.k==='進領域')&&e.t&&((D.brk||[]).some(x=>e.t.indexOf(x.name)>=0&&x.i<=e.i)||D.domains.some(d=>d.off&&e.t.indexOf(d.name)>=0))));D.marks=mk}
/* 轉頭訊號放行（書豪 12/11、12/12、12/14 裁定）：B1 順方向直接；其餘（B1 逆方向、B2、震盪）要先破對應的突破口才放行：轉空要突破口高被破、轉多要突破口低被破；開盤已在領域裡或已越過（領域反灰）就不用等破。 */
/* 12/15 01:55 書豪確認（規則本 SOYA_RULES_CLEAN）：B2 看回調點那一邊——上漲B2 轉多只要美盤回調低被破就放行（不用等突破口低）；下跌B2 轉空只要美盤回調高被破就放行。另一邊照舊看突破口。12/11「回調點被破不放行」作廢。 */
function released(D,side,i){var mod=D.module||'',b1=/B1/.test(mod),trend=mod[0]==='上'?'多':mod[0]==='下'?'空':'';if(b1&&side===trend)return true;var nm=side==='空'?'突破口高':'突破口低',dm=(D.domains||[]).find(function(x){return x.name===nm});
 var ml=null;if(/B2/.test(mod)&&!b1&&!/震盪|V|掃盤/.test(mod)){var mn=(trend==='多'&&side==='多')?'美盤回調低':(trend==='空'&&side==='空')?'美盤回調高':'';if(mn)ml=(D.domains||[]).find(function(x){return x.name===mn})||null}
 var brk=function(n){return (D.brk||[]).some(function(x){return x.name===n&&x.i<=i})};
 if(ml){if(ml.off||brk(ml.name))return true;if(dm&&(dm.off||brk(nm)))return true;return false}
 if(!dm)return true;if(dm.off)return true;return brk(nm)}
function deriveDay(day,tf){if(tf)sigTf=tf;GD=day;day._dv=0;day.evBase=null;derive(day);applyFilter(day);return day}
var API={deriveDay:deriveDay,released:released};
if(typeof module!=='undefined'&&module.exports)module.exports=API;else root.SOYA_DERIVE=API;
})(typeof window!=='undefined'?window:globalThis);
