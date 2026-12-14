// SOYA 無畫面考場（純 Node）。用法：
//   node exam.js '[{"till":30}]' [reset DAYIDX]
// 指令陣列，依序執行，最後印出目前盤面。狀態存在 ./state.json。
// 指令：till(N分鐘，遇到新事件/單被掃/掛單成交就停)、step(N)、open{side:多|空,stop,risk,why,rule,counter}、limit{side,entry,stop,risk,why}掛限價單、cancel id、
//       keep id、prot id、close id、partn [id,手數]、setstop [id,價]、lock id、pair [id,手數]、skip "理由"、nday、score
const fs=require('fs'),path=require('path');
const R=require('../rules.js'),X=require('../derive.js');
const DATA=require('../data/2026-07.json');
const SF=path.join(__dirname,'state.json'),SP=0.3,TFS={5:1,15:1,30:1,60:1};
const hm=ts=>new Date(ts*60000).toISOString().slice(11,16);
const f2=x=>+(+x).toFixed(2);
let st;
function loadDay(i){const d=DATA.days[i];const D=X.deriveDay({m1:DATA.m1.slice(d.s,d.e),Z:d.Z,avg:d.avg,date:d.date,prev:d.prev,domains:JSON.parse(JSON.stringify(d.domains)),events:JSON.parse(JSON.stringify(d.events||[])),cands:d.cands,module:d.module,gap:d.gap},TFS);return D}
let D;
const args=process.argv.slice(2);let ops=[];try{ops=JSON.parse(args[0]||'[]')}catch(e){console.log('指令不是合法 JSON');process.exit(1)}
if(args[1]==='reset'){st={day:+(args[2]||0),idx:1,S:R.newState(),seen:0,log:[],skipped:[]}}
else{try{st=JSON.parse(fs.readFileSync(SF,'utf8'))}catch(e){console.log('沒有進度，請先 reset');process.exit(1)}}
D=loadDay(st.day);let M=D.m1,N=M.length;let newDay=args[1]==='reset';
const price=()=>M[st.idx-1][4];
const hi=()=>Math.max(...M.slice(0,st.idx).map(b=>b[2])),lo=()=>Math.min(...M.slice(0,st.idx).map(b=>b[3]));
const out=[];
function newEv(){const e=(D.events||[]).filter(x=>x.i<=st.idx&&x.i>st.seen&&x.k!=='盤別').map(x=>hm(M[Math.max(0,x.i-1)][0])+' ['+x.k+'] '+x.t.slice(0,150));st.seen=st.idx;return e}
function stepOne(){if(st.idx>=N)return{end:1};const bar=M[st.idx];const fills=R.fillPend(st.S,bar,SP),hits=R.hitCheck(st.S,bar,SP);st.idx++;return{fills,hits}}
function flo(q){return f2((q.side==='多'?price()-q.entry:q.entry-(price()+SP))*q.lots*100)}
function find(id){return st.S.pos.find(x=>x.id===id&&x.open)}
for(const o of ops){let r='';
 if(o.till||o.step){const n=o.till||o.step;let k=0,why='';for(;k<n;k++){const s=stepOne();if(s.end){why='今天收盤';break}
   if(s.fills&&s.fills.length){why='掛單成交 '+JSON.stringify(s.fills);k++;break}
   if(s.hits&&s.hits.length){why='止損被掃 '+s.hits.map(h=>'#'+h.id+' '+f2(h.pnl)).join(',');k++;break}
   if(o.till&&(D.events||[]).some(x=>x.i===st.idx&&x.k!=='盤別')){why='新事件';k++;break}}
  r='走了'+k+'分鐘'+(why?'，停在：'+why:'')}
 else if(o.open){const a=o.open;const side=/^(空|s)/i.test(a.side)?'空':'多';const rr=R.openOrder(st.S,{side,entry:price(),stop:+a.stop,risk:+a.risk,px:price(),sp:SP,why:a.why||'',rule:a.rule,counter:!!a.counter});r=rr.ok?'開單 #'+rr.id+' '+side+' '+rr.lots+'手 損'+a.stop:'被擋：'+rr.msg;if(rr.ok)st.log.push({t:hm(M[st.idx-1][0]),day:D.date,side,stop:a.stop,risk:a.risk,why:a.why||'',rule:a.rule||''})}
 else if(o.keep){const x=R.keep(st.S,o.keep,price(),SP);r=x.ok?'類保本 收'+f2(x.f)+'手 $'+f2(x.R):'不行：'+(x.msg||'')}
 else if(o.prot){const x=R.protect(st.S,o.prot,price());r=x.ok?'保本 止損移到成本':'不行：'+(x.msg||'')}
 else if(o.close){const x=R.closeAll(st.S,o.close,price(),SP);r=x.ok?'全平 '+f2(x.pnl):'不行'}
 else if(o.partn){const x=R.partClose(st.S,o.partn[0],+o.partn[1],price(),SP);r=x.ok?'平 '+o.partn[1]+'手 '+f2(x.pnl)+' 剩'+x.lots:'不行：'+(x.msg||'')}
 else if(o.setstop){const x=R.setStop(st.S,o.setstop[0],+o.setstop[1],price());r=x.ok?'止損改 '+o.setstop[1]:'不行：'+(x.msg||'')}
 else if(o.lock){const bands=(D.domains||[]).filter(d=>!d.off).map(d=>({side:d.side==='空'?'空':'多',lo:d.lo,hi:d.hi,sl:d.sl,hiLvl:d.hi,n:d.name,name:d.name}));const x=R.lock(st.S,o.lock,price(),SP,bands);r=x.ok?'對鎖 #'+x.id+' '+x.lots+'手':'不行'}
 else if(o.pair){const x=R.pairClose(st.S,o.pair[0],+o.pair[1],price(),SP);r=x.ok?'兩邊各收 '+o.pair[1]+'手':'不行：'+(x.msg||'')}
 else if(o.skip){st.skipped.push({t:hm(M[st.idx-1][0]),day:D.date,why:o.skip});r='不做，已記錄'}
 else if(o.nday){const ap=R.overnightProtect(st.S,price(),SP,D.avg);R.carryOver(st.S);if(st.day+1>=DATA.days.length){r='七月走完了'}else{st.day++;st.idx=1;st.seen=0;D=loadDay(st.day);M=D.m1;N=M.length;newDay=true;r='下一天 '+D.date+(ap.length?'（自動保本 '+ap.join(',')+'）':'')}}
 else if(o.limit){const a=o.limit,side=/^(空|s)/i.test(a.side)?'空':'多',en=+a.entry,sl=+a.stop,rk=+a.risk,d=Math.abs(en-sl);
  if(!(a.why||'').trim())r='掛單要寫 why';else if(!(d>0)||!(rk>0))r='價格或 risk 不對';else if((side==='多'&&(en>=price()||sl>=en))||(side==='空'&&(en<=price()||sl<=en)))r='掛價要在現價外側（多單低於現價、空單高於現價），止損在掛價另一側';
  else if(st.S.used[side]+rk>500)r='這一邊額度不夠';else{const lots=Math.floor(rk/(d*100)*100)/100;if(!(lots>0))r='籌碼太小';else{const id=st.S.uid++;st.S.used[side]+=rk;st.S.pend.push({id,side,layer:'限價',entry:en,stop:sl,lots,risk:rk,rule:a.rule||'',why:a.why});r='掛單 #'+id+' '+side+' '+lots+'手 掛'+en+' 損'+sl}}}
 else if(o.cancel){const c=R.cancelPend(st.S,+o.cancel);r=c.ok?'取消掛單 #'+o.cancel:'找不到這張掛單'}
 else if(o.score){const fl=st.S.pos.filter(q=>q.open).reduce((a,q)=>a+(+flo(q)),0);r='已實現 '+f2(st.S.closedPnl)+' 浮動 '+f2(fl)+' 合計 '+f2(st.S.closedPnl+fl)}
 else r='不認得的指令';
 out.push(JSON.stringify(o)+' -> '+r)}
const M2=M;const ev=newEv();
const agg=n=>{const b=[];for(let i=0;i<st.idx;i+=0){break}let cur=null,key=-1;for(let i=0;i<st.idx;i++){const k=Math.floor(i/n);if(k!==key){key=k;cur=[M2[i][0],M2[i][1],M2[i][2],M2[i][3],M2[i][4]];b.push(cur)}else{cur[2]=Math.max(cur[2],M2[i][2]);cur[3]=Math.min(cur[3],M2[i][3]);cur[4]=M2[i][4]}}return b};
const bars=(n,c)=>agg(n).slice(-c).map(b=>hm(b[0])+' '+f2(b[1])+'/'+f2(b[2])+'/'+f2(b[3])+'/'+f2(b[4])).join(' | ');
const C=R.chipsLeft(st.S);
console.log(out.join('\n'));
const pre=newDay?'【開盤前】'+D.date+' 模組 '+D.module+' Z='+D.Z+' 平均五日波幅 '+D.avg+(D.gap?' 跳空 '+D.gap:'')+' 前日 高'+D.prev.h+' 低'+D.prev.l+' 收'+D.prev.c+'\n':'';
console.log(pre+hm(M[st.idx-1][0])+' 價 '+f2(price())+' 日高 '+f2(hi())+' 日低 '+f2(lo())+' | 還能用籌碼 多$'+f2(C['多'])+' 空$'+f2(C['空']));
ev.forEach(e=>console.log('EV '+e));
console.log('領域 '+(D.domains||[]).map(d=>d.name+(d.off?'(灰)':'')+'('+d.side+')'+d.lo+'～'+d.hi+' 損'+d.sl).join('；'));
console.log('5分 '+bars(5,10));console.log('15分 '+bars(15,6));console.log('60分 '+bars(60,4));
console.log('持倉 '+(st.S.pos.filter(q=>q.open).map(q=>'#'+q.id+' '+q.side+' '+f2(q.lots)+'手 進'+f2(q.entry)+' 損'+f2(q.stop)+' 浮'+flo(q)+(q.kept?' 已類保本':'')+(q.carried?' 過夜':'')).join('；')||'無'));
if(st.S.pend.length)console.log('掛單 '+st.S.pend.map(o=>'#'+o.id+o.side+o.entry).join(','));
fs.writeFileSync(SF,JSON.stringify(st));
