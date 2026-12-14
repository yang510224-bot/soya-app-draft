/* SOYA 下單規則（單一標準）。由 docs/handoff/muse/tpl8.html（盲走考場頁面）的算法逐行抽出，不含任何畫面。
   狀態 S = {pos:[], pend:[], used:{多:0,空:0}, closedPnl:0, uid:1}；價格 px 與點差 sp 由呼叫端傳入。
   頁面 xp('多')=px（多單用賣價）、xp('空')=px+sp。改規則只改這個檔，再跑 node rules/run_tests.js。 */
(function(root){
const R2=x=>Math.floor(x*100+0.5)/100;           // JS Math.round(x*100)/100
const xp=(side,px,sp)=>side==='多'?px:px+sp;
const fl=(q,px,sp,lt)=>(q.side==='多'?xp('多',px,sp)-q.entry:q.entry-xp('空',px,sp))*(lt!=null?lt:q.lots)*100;
function newState(){return {pos:[],pend:[],used:{'多':0,'空':0},closedPnl:0,uid:1}}
function lotsFor(risk,entry,stop){if(!entry||!stop||entry===stop)return 0;return Math.max(0.01,Math.floor(risk/Math.abs(entry-stop)/100*100)/100)}
function keepLots(lots,pp,d0){if(!(pp>0)||!(d0>0))return 0;let f=lots*d0/(pp+d0);f=Math.max(0.01,Math.ceil(f*100-1e-9)/100);return Math.min(f,lots)}
function curRisk(q){const d=q.side==='多'?q.entry-q.stop:q.stop-q.entry;return d>0?d:0}
function giveBack(S,q,lt,p,whole){if(q.lock||!(q.risk>0))return{rf:0,share:0,loss:0};const left=q.riskLeft!=null?q.riskLeft:q.risk;const share=whole?left:Math.min(left,left*lt/q.lots);const loss=Math.max(0,-p);const rf=Math.max(0,share-loss);q.riskLeft=left-share;S.used[q.side]=Math.max(0,S.used[q.side]-rf);q.lastRf=rf;q.lastShare=share;return{rf,share,loss}}
function stopFor(b,sp){const lvl=b.side==='空'?b.hi:b.lo;return b.side==='空'?Math.ceil((lvl+sp+1)*10-1e-9)/10:Math.floor((lvl-sp-1)*10+1e-9)/10}
function nearBand(bands,side,px){let best=null,bd=1e9;bands.filter(b=>b.side===side).forEach(b=>{const d=px<b.lo?b.lo-px:px>b.hi?px-b.hi:0;if(d<bd){bd=d;best=b}});return best?Object.assign({},best,{dist:bd}):null}
function lockedNow(S,q){return q.lock?S.pos.some(x=>x.id===q.pair&&x.open):!!(q.lockedBy&&S.pos.some(x=>x.id===q.lockedBy&&x.open))}
function counterCap(S,side){return Math.floor(Math.max(0,500-S.used[side])/3)}  // B24 逆勢單每次最多開「剩餘籌碼」的三分之一
function openOrder(S,o){let{side,entry:en,stop:st,risk,px,sp,why}=o;const need=o.requireWhy!==false;
 if(o.counter&&risk>counterCap(S,side)+0.5)return{ok:false,msg:'逆勢單每次只開剩餘籌碼的三分之一（這次最多 $'+counterCap(S,side)+'）。'};
 if(S.used[side]+risk>500&&S.used[side]+risk<=501.5)risk=Math.max(0.01,500-S.used[side]);
 if(!st)return{ok:false,msg:'要先寫止損才能下單。'};
 if(side==='多'?st>=en:st<=en)return{ok:false,msg:'止損方向不對：做多止損要在進場價下面，做空要在上面。'};
 if(need&&!why)return{ok:false,msg:'請寫一句為什麼做這張單。'};
 if(!(risk>0))return{ok:false,msg:'先填這張單願意賠多少。'};
 if(S.used[side]+risk>500)return{ok:false,msg:'這一邊今天額度不夠（已用 $'+S.used[side]+'）。'};
 const lots=lotsFor(risk,en,st);S.used[side]+=risk;
 const en2=(side==='多'&&Math.abs(en-px)<0.006)?+(en+sp).toFixed(2):en;
 const q={id:S.uid++,side,entry:en2,stop:st,d0:Math.abs(en2-st),lots,open:true,risk,riskLeft:risk,locked:false};S.pos.push(q);return{ok:true,id:q.id,lots}}
function hitCheck(S,bar,sp){const hits=[];S.pos.filter(q=>q.open&&q.stop>0&&q.stop<99999).forEach(q=>{const hit=q.side==='多'?bar[3]<=q.stop:bar[2]+sp>=q.stop;if(hit){const ep=q.side==='多'?Math.min(q.stop,bar[1]):Math.max(q.stop,bar[1]+sp);q.open=false;q.pnl=(q.side==='多'?ep-q.entry:q.entry-ep)*q.lots*100;S.closedPnl+=q.pnl;const gb=giveBack(S,q,0,q.pnl,true);hits.push({id:q.id,ep,pnl:q.pnl,rf:gb.rf})}});return hits}
function closeAll(S,id,px,sp){const q=S.pos.find(x=>x.id===id);if(!q||!q.open)return{ok:false};q.pnl=fl(q,px,sp);const gb=giveBack(S,q,0,q.pnl,true);q.open=false;S.closedPnl+=q.pnl;return{ok:true,pnl:q.pnl,rf:gb.rf}}
function partClose(S,id,lt,px,sp){const q=S.pos.find(x=>x.id===id);if(!q||!q.open)return{ok:false};if(!(lt>0))return{ok:false,msg:'先填要平幾手。'};lt=Math.min(lt,q.lots);lt=R2(lt);if(lt<=0)return{ok:false};const p=fl(q,px,sp,lt);const gb=giveBack(S,q,lt,p,false);q.lots=R2(q.lots-lt);S.closedPnl+=p;if(q.lots<=0.001){q.lots=0;q.open=false;q.pnl=0}return{ok:true,pnl:p,lots:q.lots,rf:gb.rf}}
function protect(S,id,px){const q=S.pos.find(x=>x.id===id);if(!q||!q.open||curRisk(q)<=0)return{ok:false};const pp=q.side==='多'?px-q.entry:q.entry-px;if(pp<=0)return{ok:false,msg:'還沒有賺錢，不能把止損移到成本價。'};q.stop=q.entry;const g=giveBack(S,q,0,0,true);return{ok:true,rf:g.rf}}
function keep(S,id,px,sp){const q=S.pos.find(x=>x.id===id);if(!q||!q.open)return{ok:false};if(q.lock||!(q.risk>0))return{ok:false,msg:'這張單沒占籌碼（例如對鎖後留下的單），不用類保本。'};const d0=curRisk(q),pp=q.side==='多'?px-q.entry:q.entry-px;if(d0<=0||pp<d0)return{ok:false,msg:'還沒賺到一倍止損距離，不能類保本。'};
 const f=keepLots(q.lots,pp,d0),Rr=f*pp*100;const g1=giveBack(S,q,f,Rr,false);q.lots=q.lots-f;q.kept=1;S.closedPnl+=Rr;const rest=Math.max(0,q.riskLeft||0);let rfTot=g1.rf;
 if(rest>0&&q.lots>=0.005){S.used[q.side]=Math.max(0,S.used[q.side]-rest);q.riskLeft=0;q.lastRf=(q.lastRf||0)+rest;rfTot+=rest}
 if(q.lots<0.005){q.lots=0;q.open=false;q.pnl=0}return{ok:true,f,R:Rr,lots:q.lots,rf:rfTot}}
function setStop(S,id,v,px){const q=S.pos.find(x=>x.id===id);if(!q||!q.open||!v)return{ok:false};if(q.side==='多'&&v>=px||q.side==='空'&&v<=px)return{ok:false,msg:'止損要在現價的另一邊（多單放現價下面、空單放上面）。'};q.stop=v;q.d0=Math.abs(q.entry-v);return{ok:true}}
function lock(S,id,px,sp,bands){const q=S.pos.find(x=>x.id===id);if(!q||!q.open||(q.lockedBy&&S.pos.some(x=>x.id===q.lockedBy&&x.open)))return{ok:false};const sd=q.side==='多'?'空':'多';const nb=nearBand(bands,sd,px);const sp0=nb?stopFor(nb,sp):null;
 const n={id:S.uid++,side:sd,entry:sd==='多'?px+sp:px,stop:sp0!==null?sp0:(sd==='多'?0:99999),d0:sp0!==null?Math.abs(px-sp0):0,lots:q.lots,open:true,risk:0,locked:true,lock:true,pair:q.id};q.lockedBy=n.id;S.pos.push(n);return{ok:true,id:n.id,stop:sp0,lots:n.lots}}
function pairClose(S,id,lt,px,sp){const o=S.pos.find(x=>x.id===id),n=o&&S.pos.find(x=>x.id===o.lockedBy);if(!o||!n||!o.open||!n.open)return{ok:false};if(!(lt>0))return{ok:false,msg:'先填兩邊各要平幾手。'};lt=Math.min(Math.max(0.01,R2(lt)),o.lots,n.lots);
 const pf=q=>(q.side==='多'?xp('多',px,sp)-q.entry:q.entry-xp('空',px,sp))*lt*100;const po=pf(o),pn=pf(n);const gb=giveBack(S,o,lt,po,false);o.lots=R2(o.lots-lt);n.lots=R2(n.lots-lt);S.closedPnl+=po+pn;
 if(o.lots<=0.001){o.lots=0;o.open=false;o.pnl=0}if(n.lots<=0.001){n.lots=0;n.open=false;n.pnl=0}return{ok:true,po,pn,rf:gb.rf}}
function overnightProtect(S,px,sp,avg){const done=[];S.pos.filter(q=>q.open&&q.carried&&!q.kept&&!lockedNow(S,q)&&curRisk(q)>0&&(q.side==='多'?xp('多',px,sp)-q.entry:q.entry-xp('空',px,sp))>=avg).forEach(q=>{q.stop=q.entry;giveBack(S,q,0,0,true);done.push(q.id)});return done}
// B18 過夜單不佔當天額度：按「下一天」時呼叫。所有還開著的單標成過夜、把它們占的籌碼還回（每邊隔天又是完整 $500），掛單撤掉。
function carryOver(S){const c=cancelAllPend(S);S.pos.filter(q=>q.open).forEach(q=>{q.carried=true;if(!q.lock&&q.riskLeft>0){S.used[q.side]=Math.max(0,S.used[q.side]-q.riskLeft);q.riskLeft=0}});return{ok:true,canceled:c.n}}
function chipsLeft(S){return{'多':500-S.used['多'],'空':500-S.used['空']}}

// ===== 掛單（抽自 tpl8 的 layerPlan / edgePlan / oneclick / edgego / fillPend / cancelAllPend）=====
// 掛三層的三層設定：極深水 3%、深水 6%、淺水 9% ADR，下單金額按 30:50:20 分配。layerOn 預設三層全開、邊緣關。
const LAYERS=[{k:'極深水',pct:3,w:30,note:'選擇性'},{k:'深水',pct:6,w:50,note:'主力'},{k:'淺水',pct:9,w:20,note:'輕倉'}];
function layerPlan(o){const{side,stop:st,risk,adr,px}=o;const layerOn=o.layerOn||{極深水:1,深水:1,淺水:1};if(!st||!(risk>0)||!(adr>0))return null;
 if(side==='多'?st>=px:st<=px)return{err:'止損要在現價的另一邊（多單放下面、空單放上面）。'};
 const on=LAYERS.filter(L=>layerOn[L.k]),ws=on.reduce((a,L)=>a+L.w,0)||1;
 const rows=LAYERS.map(L=>{const dist=Math.round(adr*L.pct)/100,entry=Math.round((side==='多'?st+dist:st-dist)*100)/100;const r=layerOn[L.k]?Math.floor(risk*L.w/ws):0;const lots=r>0?Math.floor(r/dist)/100:0;
  const ok=side==='多'?entry<px-0.05:entry>px+0.05;return Object.assign({},L,{dist,entry,r,lots,ok,real:lots*dist*100})});
 return{side,st,rows}}
function placeLayers(S,o){const pl=layerPlan(o),why=o.why;
 if(!pl)return{ok:false,msg:'先選結構或寫好止損，並填願意賠多少。'};if(pl.err)return{ok:false,msg:pl.err};
 if(o.requireWhy!==false&&!why)return{ok:false,msg:'請寫一句為什麼掛這組單。'};
 const rs=pl.rows.filter(r=>r.r>0&&r.lots>0&&r.ok);if(!rs.length)return{ok:false,msg:'沒有可以掛的層（價位已經在現價裡面，或金額太小）。'};
 const tot=rs.reduce((a,r)=>a+r.r,0);if(S.used[pl.side]+tot>500)return{ok:false,msg:'這一邊額度不夠（已用 $'+S.used[pl.side]+'，這組要 $'+tot+'）。'};
 const ids=[];rs.forEach(r=>{const id=S.uid++;S.used[pl.side]+=r.r;S.pend.push({id,side:pl.side,layer:r.k,entry:r.entry,stop:pl.st,lots:r.lots,risk:r.r,rule:o.rule||'',why});ids.push(id)});
 return{ok:true,ids,tot,n:rs.length}}
// 邊緣單：掛在選定領域最外緣（多單掛 hi、空單掛 lo），止損由 stopFor 自動算。band={name,side,lo,hi}
function edgePlan(o){const b=o.band;if(!b)return null;const side=b.side,st=stopFor(b,o.sp),entry=Math.round((side==='多'?b.hi:b.lo)*100)/100,dist=Math.round(Math.abs(entry-st)*100)/100,r=o.risk,lots=r>0&&dist>0?Math.floor(r/dist)/100:0,p=o.px,ok=side==='多'?entry<p-0.05:entry>p+0.05;return{b,side,st,entry,dist,r,lots,ok}}
function placeEdge(S,o){const pl=edgePlan(o);if(!pl)return{ok:false,msg:'先選結構，才知道掛哪個領域邊緣。'};
 if(!(pl.r>0)||!(pl.lots>0))return{ok:false,msg:'籌碼太小，掛不出邊緣單。'};
 if(!pl.ok)return{ok:false,msg:'現價已在邊緣價裡面，不掛。'};
 if(S.used[pl.side]+pl.r>500)return{ok:false,msg:'這一邊額度不夠（已用 $'+S.used[pl.side]+'，邊緣單要 $'+pl.r+'）。'};
 const id=S.uid++;S.used[pl.side]+=pl.r;
 S.pend.push({id,side:pl.side,layer:'邊緣',entry:pl.entry,stop:pl.st,lots:pl.lots,risk:pl.r,rule:o.rule||'',why:o.why||('邊緣單 '+pl.b.name)});
 return{ok:true,id,entry:pl.entry,stop:pl.st,lots:pl.lots}}
// 每根 K 棒先 fillPend 再 hitCheck（tpl8 的 step 順序）。成交價：多單 min(掛價, 開盤+點差)、空單 max(掛價, 開盤)。
function fillPend(S,bar,sp){const fills=[];S.pend=S.pend.filter(o=>{const hit=o.side==='多'?bar[3]+sp<=o.entry:bar[2]>=o.entry;if(!hit)return true;const fp=o.side==='多'?Math.min(o.entry,bar[1]+sp):Math.max(o.entry,bar[1]);
  S.pos.push({id:o.id,side:o.side,entry:fp,stop:o.stop,d0:Math.abs(fp-o.stop),lots:o.lots,open:true,risk:o.risk,riskLeft:o.risk,locked:false,layer:o.layer});fills.push({id:o.id,fp});return false});return fills}
function cancelPend(S,id){const o=S.pend.find(x=>x.id===id);if(!o)return{ok:false};S.used[o.side]=Math.max(0,S.used[o.side]-o.risk);S.pend=S.pend.filter(x=>x!==o);return{ok:true,rf:o.risk}}
function cancelAllPend(S){S.pend.forEach(o=>{S.used[o.side]=Math.max(0,S.used[o.side]-o.risk)});const n=S.pend.length;S.pend=[];return{ok:true,n}}
// 盤型提示（照 tpl8 suspectRange 三判準中二；疑似 V 型／疑似到 V 為草案）。
// prev＝前一日 {h,l,c}；pp＝前前日 {h,l,c}（可缺）；bars＝前一日分鐘棒 [[ts,o,h,l,c]]（可缺）；domains＝今日領域 [{lo,hi}]
function suspectRange(prev,pp,bars,domains,module){let n=0;try{const p=prev;if(pp&&p.h<=pp.h&&p.l>=pp.l)n++;
 const R=p.h-p.l;if(R>0&&bars&&bars.length){const up=p.l+R*.75,dn=p.l+R*.25;let last='',tr=0;bars.forEach(b=>{const zs=(b[2]>=up&&b[3]<=dn)?(b[4]>=b[1]?['L','U']:['U','L']):b[2]>=up?['U']:b[3]<=dn?['L']:[];zs.forEach(z=>{if(last&&z!==last)tr++;last=z})});if(tr>=2)n++}
 if((domains||[]).some(d=>p.c>=d.lo&&p.c<=d.hi))n++}catch(e){}return n>=2&&!/震盪|V/.test(module||'')}
// 疑似 V 型：前一天先破前前日低（高），之後反向走了全幅 60% 以上，收盤回到前前日區間內。回 '上V'（破低後翻上）、'下V'、或 ''。
function suspectV(prev,pp){if(!prev||!pp)return'';const R=prev.h-prev.l;if(!(R>0))return'';
 if(prev.l<pp.l&&prev.c>=pp.l&&prev.c<=pp.h&&prev.c-prev.l>=R*.6)return'上V';
 if(prev.h>pp.h&&prev.c<=pp.h&&prev.c>=pp.l&&prev.h-prev.c>=R*.6)return'下V';return''}
// 疑似到 V：今天盤中已破前一天低（高）、現價還在外面沒回到前一天區間。lo/hi＝今天到目前為止的最低／最高，px＝現價。回 '下破待V'／'上破待V'／''。
function suspectToV(prev,lo,hi,px){if(!prev)return'';if(lo<prev.l&&px<prev.l)return'下破待V';if(hi>prev.h&&px>prev.h)return'上破待V';return''}
const API={counterCap,carryOver,suspectRange,suspectV,suspectToV,LAYERS,layerPlan,placeLayers,edgePlan,placeEdge,fillPend,cancelPend,cancelAllPend,newState,lotsFor,keepLots,curRisk,giveBack,stopFor,nearBand,lockedNow,openOrder,hitCheck,closeAll,partClose,protect,keep,setStop,lock,pairClose,overnightProtect,chipsLeft};
if(typeof module!=='undefined'&&module.exports)module.exports=API;else root.SOYA=API;
})(typeof window!=='undefined'?window:this);
