// 由 Muse 撰寫（2026-12-14），Claude 驗證後收進專案。跑法：node tests/rules_tests.js
const assert = require('assert');
const R = require('../rules.js');
const results = [];
function t(name, fn){ try{ fn(); results.push(['PASS', name]); }catch(e){ results.push(['FAIL', name, '預期/實際: ' + e.message]); } }
function eq(a,b,msg){ assert.strictEqual(a,b, msg + ' | 預期=' + b + ' 實際=' + a); }
function ok(v,msg){ assert.ok(v, msg + ' | 實際=' + v); }
function longPos(){ const S=R.newState(); const r=R.openOrder(S,{side:'多',entry:100,stop:99,risk:100,px:90,sp:0.1,why:'test'}); assert.ok(r.ok); return {S,id:r.id}; }
t('A2 openOrder 單邊上限500', ()=>{ const S=R.newState(); const r=R.openOrder(S,{side:'多',entry:100,stop:99,risk:600,px:100,sp:0.1,why:'x'}); eq(r.ok,false,'超額應拒絕'); });
t('B1 lock 對鎖不佔籌碼', ()=>{ const {S,id}=longPos(); const before=S.used['多']; const lk=R.lock(S,id,100,0.1,[{side:'空',lo:99,hi:101}]); ok(lk.ok,'lock應成功'); eq(S.used['多'],before,'lock後多方已用不變'); eq(S.used['空'],0,'空方已用應為0'); });
t('B2 keep 類保本平掉風險份額且歸還籌碼', ()=>{ const {S,id}=longPos(); const k=R.keep(S,id,101,0.1); ok(k.ok,'keep應成功'); eq(S.used['多'],0,'keep後已用應歸還為0'); ok(S.pos.find(x=>x.id===id).lots<1,'keep後持倉應減少'); });
t('B3 protect 保本移止損到成本且歸還籌碼', ()=>{ const {S,id}=longPos(); const p=R.protect(S,id,100.5); ok(p.ok,'protect應成功'); eq(S.pos.find(x=>x.id===id).stop,100,'止損應移到成本價'); eq(S.used['多'],0,'保本後籌碼應整張歸還'); });
t('B4 stopFor 空單結構位+點差+1', ()=>{ eq(R.stopFor({side:'空',hi:100,lo:99},0.2),101.2,'空止損'); });
t('B4 stopFor 多單結構位-點差-1', ()=>{ eq(R.stopFor({side:'多',hi:101,lo:99},0.2),97.8,'多止損'); });
t('B5 closeAll 虧損只還未虧部分', ()=>{ const {S,id}=longPos(); const c=R.closeAll(S,id,99.5,0.1); ok(c.ok,'close應成功'); ok(Math.abs(S.used['多']-50)<1e-6,'虧50應只剩已用50，實際='+S.used['多']); });
t('B5 closeAll 獲利全額歸還', ()=>{ const {S,id}=longPos(); const c=R.closeAll(S,id,100.5,0.1); eq(S.used['多'],0,'獲利平倉應全額歸還'); });
t('B12 lock 前鎖平掉後可再鎖', ()=>{ const {S,id}=longPos(); const l1=R.lock(S,id,100,0.1,[{side:'空',lo:99,hi:101}]); ok(l1.ok,'第一次lock'); const c=R.closeAll(S,l1.id,100,0.1); ok(c.ok,'平掉鎖單'); const l2=R.lock(S,id,100,0.1,[{side:'空',lo:99,hi:101}]); ok(l2.ok,'前鎖已平應可再鎖'); });
t('B13 pairClose 兩邊各平', ()=>{ const {S,id}=longPos(); const lk=R.lock(S,id,100,0.1,[{side:'空',lo:99,hi:101}]); const before=S.pos.find(x=>x.id===id).lots; const pc=R.pairClose(S,id,0.5,100,0.1); ok(pc.ok,'pairClose應成功'); eq(S.pos.find(x=>x.id===id).lots,before-0.5,'原單應少0.5'); eq(S.pos.find(x=>x.id===lk.id).lots,before-0.5,'鎖單應少0.5'); });
t('B19 overnightProtect 帶隔夜且浮盈達平均波幅自動保本', ()=>{ const {S,id}=longPos(); const q=S.pos.find(x=>x.id===id); q.carried=true; const done=R.overnightProtect(S,102,0.1,1.5); ok(done.includes(id),'應自動保本'); eq(q.stop,100,'止損應移到成本'); eq(S.used['多'],0,'應歸還籌碼'); });
t('B19 overnightProtect 未帶隔夜不觸發', ()=>{ const {S,id}=longPos(); const done=R.overnightProtect(S,102,0.1,1.5); eq(done.length,0,'未carried不應觸發'); });
t('B25 layerPlan 三層 3/6/9%', ()=>{ const pl=R.layerPlan({side:'多',stop:99,risk:300,adr:10,px:100}); eq(pl.rows.map(r=>r.pct).join(','),'3,6,9','三層pct'); eq(pl.rows.map(r=>r.w).join(','),'30,50,20','三層分配'); });
t('B25 edgePlan 邊緣單掛在最外緣', ()=>{ const pl=R.edgePlan({band:{name:'D',side:'多',lo:99,hi:101},sp:0.1,risk:100,px:103}); eq(pl.entry,101,'多邊緣單掛在hi'); });
t('B24 逆勢單只開剩餘籌碼的1/3', ()=>{ const S=R.newState(); S.used['多']=200; eq(R.counterCap(S,'多'),100,'剩300→最多100'); const bad=R.openOrder(S,{side:'多',entry:100,stop:99,risk:150,px:90,sp:0.1,why:'x',counter:true}); eq(bad.ok,false,'超過1/3應拒絕'); const good=R.openOrder(S,{side:'多',entry:100,stop:99,risk:100,px:90,sp:0.1,why:'x',counter:true}); ok(good.ok,'剛好1/3可開'); const nc=R.openOrder(R.newState(),{side:'多',entry:100,stop:99,risk:400,px:90,sp:0.1,why:'x'}); ok(nc.ok,'順勢單不受限'); });
t('B18 carryOver 過夜單不佔隔天額度', ()=>{ const {S,id}=longPos(); eq(S.used['多'],100,'開單後已用100'); R.carryOver(S); eq(S.used['多'],0,'過夜後已用歸0'); ok(S.pos.find(x=>x.id===id).carried,'標成過夜'); const r=R.openOrder(S,{side:'多',entry:200,stop:199,risk:500,px:190,sp:0.1,why:'x'}); ok(r.ok,'隔天仍可開滿500'); const c=R.closeAll(S,id,99,0.1); eq(c.rf,0,'平掉過夜單不會重複還籌碼'); });
t('B20 keep 沒占籌碼的單不能類保本', ()=>{ const {S,id}=longPos(); const lk=R.lock(S,id,100,0.1,[{side:'空',lo:99,hi:101}]); const k=R.keep(S,lk.id,98,0.1); eq(k.ok,false,'對鎖單不能類保本'); const o=S.pos.find(x=>x.id===id); o.risk=0; eq(R.keep(S,id,102,0.1).ok,false,'risk=0的單不能類保本'); });
results.forEach(r=>{ if(r[0]==='PASS') console.log('PASS '+r[1]); else console.log('FAIL '+r[1]+' | '+r[2]); });
console.log('共 '+results.length+' 個, 失敗 '+results.filter(r=>r[0]==='FAIL').length+' 個');
if(results.some(r=>r[0]==='FAIL')) process.exitCode=1;
