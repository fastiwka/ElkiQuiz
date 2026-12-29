// Проверка реальных клиентов через loopback. Вместо IPC — привязка Playwright.
const {chromium}=require('playwright');
const {startServer}=require('./server.cjs');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');
function stats(values) {
  values.sort((a,b)=>a-b);
  return [0.5,0.95].map(p=>Math.round(values[Math.ceil(values.length*p)-1]));
}
async function run(browser,n) {
  let notify=()=>{};
  const server=await startServer({embedded:true,address:'127.0.0.1',onChange:()=>notify()});
  const host=await browser.newPage();
  const phones=[];
  try {
    await host.exposeFunction('sendHost',server.sendHost);
    await host.exposeFunction('pulse',server.pulse);
    await host.addInitScript(link=>{
      window.quizDesktop={startPhones:async()=>({link,qr:[[true]]}),pulse:window.pulse,sendHost:window.sendHost,onChange:fn=>window.refresh=fn};
    },server.link);
    notify=()=>host.evaluate(()=>window.refresh?.()).catch(()=>{});
    await host.goto(pathToFileURL(path.resolve('index.html')).href);
    await host.evaluate(async n=>{
      await Phones.connect();
      Game.settings({phones:true,sound:false});
      window.players=Array.from({length:n},(_,i)=>({id:'p'+i,name:'Команда '+i}));
      Phones.configure({players:()=>players,chooserId:()=>null,canJoin:()=>false});
      Phones.show('wait');
    },n);
    await host.waitForFunction(()=>Phones.result);
    for(let i=0;i<n;i++) {
      const p=await browser.newPage();
      phones.push(p);
      await p.goto(server.link);
      await p.fill('#player-name','Команда '+i);
      await p.click('#join-form button');
    }
    await host.waitForFunction(n=>Phones.result?.connected.length===n,n);
    const ready=[],buzz=[];
    for(let i=0;i<20;i++) {
      const p=phones[i%n];
      const start=await host.evaluate(()=>{
        window.hit=null;
        const t=Date.now();
        Phones.show('buzz',{eligible:players.map(p=>p.id),onBuzz:id=>{
          if(!window.hit) {
            document.title=players.find(p=>p.id===id).name;
            window.hit={id,time:Date.now()};
          }
        }});
        return t;
      });
      const press=await p.evaluate(()=>new Promise(resolve=>{
        function check(){
          const button=document.querySelector('#buzz:enabled');
          if(!button) return requestAnimationFrame(check);
          const time=Date.now();
          button.click();
          resolve(time);
        }
        check();
      }));
      await host.waitForFunction(()=>window.hit,null,{timeout:4000});
      const hit=await host.evaluate(()=>window.hit);
      assert.equal(hit.id,'p'+i%n);
      ready.push(press-start);
      buzz.push(hit.time-press);
      await host.evaluate(()=>Phones.show('wait'));
      await Promise.all(phones.map(p=>p.waitForSelector('#buzz',{state:'detached'})));
    }
    console.log({n,ready:stats(ready),buzz:stats(buzz)});
  } finally { await host.close(); for(const p of phones) await p.close(); await server.stop() }
}
(async()=>{
  const browser=await chromium.launch();
  try { for(const n of [1,8]) await run(browser,n) } finally { await browser.close() }
})();
