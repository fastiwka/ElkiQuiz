const {_electron,chromium}=require('playwright');
const path=require('node:path');
const fs=require('node:fs');
const os=require('node:os');
const {pathToFileURL}=require('node:url');
async function measure(page) {
  await page.waitForFunction(()=>window.Game);
  await page.evaluate(()=>{
    Game.setPlayers([{name:'Аня',avatar:0}]);
    Game.settings({frequency:100,powers:true,surprises:true,music:false,sound:false,grandFinal:false});
    Game.start(0,[0]);
  });
  await page.reload();
  return page.evaluate(async()=>{
    window.confirm=()=>true;
    Math.random=()=>0.05;
    const click=sel=>{
      const el=document.querySelector(sel);
      if(!el || el.disabled) throw Error(sel+' / '+document.querySelector('dialog')?.innerText.slice(0,100));
      el.click();
    };
    const stats={};
    const frame=()=>new Promise(requestAnimationFrame);
    async function scene(name,selector) {
      let last=await frame();
      const start=last,intervals=[];
      click(selector);
      do {
        const time=await frame();
        intervals.push(time-last);
        last=time;
      } while(last-start<1200);
      intervals.sort((a,b)=>a-b);
      stats[name]=[.5,.95,1].map(q=>Number(intervals[Math.ceil(intervals.length*q)-1].toFixed(1)));
    }
    await scene('gift','.cell:enabled');
    click('#open-question');
    await scene('power','#powers-panel .power-card');
    click('#reveal');
    await scene('score','.right:enabled');
    Game.settings({surprises:false});
    for(let i=1;i<6;i++) {
      click('.cell:enabled');
      click('#reveal');
      if(i<5) click('.right:enabled');
      else await scene('fireworks','.right:enabled');
    }
    if(!document.querySelector('.results')) throw Error('Нет итогов');
    return stats;
  });
}
(async()=>{
  const browser=await chromium.launch();
  try {
    const page=await browser.newPage({viewport:{width:1366,height:850}});
    await page.goto(pathToFileURL(path.resolve('index.html')).href);
    console.log('Chromium',await measure(page));
  } finally { await browser.close() }
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'quiz-frames-'));
  const app=await _electron.launch({args:['--user-data-dir='+profile,__dirname]});
  try {
    const page=await app.firstWindow();
    await page.waitForURL('**/index.html');
    await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(1366,850));
    console.log('Electron',await measure(page));
  } finally { await app.close(); fs.rmSync(profile,{recursive:true,force:true}) }
})();
