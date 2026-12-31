// Pictures with full graphics: menu, the roulette, a spinning machine, a machine with coins, the fourth fighter's machine, the plan, the fight. About 2 minutes without a video card.
// Usage: node tools/qa.js <folder for pictures>
const path=require('path'),fs=require('fs'),OUT=path.resolve(process.argv[2]||'.');fs.mkdirSync(OUT,{recursive:true});
const {chromium}=require('playwright');(async()=>{const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:1440,height:860}});p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('file://'+path.resolve(__dirname,'..','index.html')+'?scene=title&lang=ru&seed=5');await p.waitForFunction(()=>!document.getElementById('load'),null,{timeout:180000});
await p.screenshot({path:path.join(OUT,'F0.png')});
await p.evaluate(()=>{window.__raf=0;closeMenu();game.newMatch('bot','atk')});await p.waitForTimeout(500);await p.click('[data-bet=red]');await p.click('[data-wheel=turn]');await p.waitForTimeout(1200);await p.screenshot({path:path.join(OUT,'F7.png')});await p.waitForFunction(()=>state.wheel.phase==='done',null,{timeout:60000});await p.screenshot({path:path.join(OUT,'F8.png')});await p.click('[data-wheel=next]');await p.waitForTimeout(300);await p.click('[data-spin]');await p.waitForTimeout(700);await p.screenshot({path:path.join(OUT,'F1.png')});
await p.waitForFunction(()=>!spinBusy(),null,{timeout:60000});await p.screenshot({path:path.join(OUT,'F2.png')});
await p.evaluate(()=>{const P=me();P.bank=20;nextMachine(P);spin(P);buildUI()});await p.waitForTimeout(300);await p.screenshot({path:path.join(OUT,'F3.png')});
await p.evaluate(()=>{const P=me();nextMachine(P);P.spin.lucky=false;const S=SLOTS.zone;const o={...S};for(const k in S)S[k]=k=='joker'?100:0;spin(P);Object.assign(S,o);nextMachine(P);spin(P);buildUI()});await p.waitForTimeout(300);await p.screenshot({path:path.join(OUT,'F4.png')});
await p.evaluate(()=>{const P=me();P.spin.prize=true;Object.assign(P.squad[0],{weapon:'aug',ammo:60,cond:'worn'});Object.assign(P.squad[1],{weapon:'p90',ammo:50,cond:'mid'});Object.assign(P.squad[2],{weapon:'ssg',ammo:20,cond:'new'});Object.assign(P.squad[3],{weapon:'bizon',ammo:32,cond:'worn'});P.spin.done=true;planStep='plan';showStep(false)});await p.waitForTimeout(1500);await p.screenshot({path:path.join(OUT,'F5.png')});
await p.evaluate(()=>{game.ready();askPause(0)});await p.waitForTimeout(500);
await p.evaluate(()=>{const u=units.filter(u=>u.side==='atk');askPause(0);game.step(40);askPause(0);const m=u[1];game.look(m.x,m.z,2.5,3,3.5)});await p.waitForTimeout(400);await p.screenshot({path:path.join(OUT,'F6.png')});
await b.close()})()
