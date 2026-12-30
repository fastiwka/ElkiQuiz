const { _electron }=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {test}=require('node:test');

test('Electron — запуск, подключение игрока и закрытие сервера',async t=>{
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'quiz-test-'));
  t.after(()=>fs.rmSync(profile,{recursive:true,force:true}));
  const options={args:['--user-data-dir='+profile],timeout:20000};
  if(process.env.QUIZ_EXECUTABLE) options.executablePath=path.resolve(process.env.QUIZ_EXECUTABLE);
  else if(process.platform==='darwin') options.executablePath=path.join(__dirname,'Ёлки-квиз.app/Contents/MacOS/quiz');
  else options.args.push(__dirname);
  const app=await _electron.launch(options);
  let url;
  try {
    const page=await app.firstWindow();
    page.setDefaultTimeout(8000);
    await page.waitForURL('**/index.html');
    await page.waitForFunction(()=>window.Game && window.Phones);
    assert.deepEqual(await page.evaluate(()=>[typeof require,!!window.quizDesktop,!!Phones.link,QUESTIONS.length]),['undefined',true,false,29]);
    await require('./board-check.cjs')(page);
    await app.evaluate(({screen})=>{
      const primary=screen.getPrimaryDisplay();
      const virtual={...primary,id:primary.id+10,label:'Проверка HDMI'};
      screen.getAllDisplays=()=>[primary,virtual];
      screen.getDisplayMatching=()=>primary;
    });
    await page.locator('#two-screens').click();
    await page.waitForFunction(()=>Game.twoScreens);
    await page.evaluate(()=>Game.settings({surprises:false,music:false,sound:false}));
    await page.locator('#practice').click();
    await page.locator('.cell:enabled').first().click();
    await page.locator('#host-secret').waitFor();
    const tv=app.windows().find(p=>p!==page);
    assert.ok(tv);
    await tv.locator('.audience main').waitFor();
    assert.equal(await tv.locator('#host-secret, .private-answer').count(),0);
    await app.evaluate(({screen})=>{
      const [primary,external]=screen.getAllDisplays();
      screen.getAllDisplays=()=>[primary];
      screen.emit('display-removed',{},external);
      screen.getAllDisplays=()=>[primary,external];
    });
    await page.locator('#reconnect').waitFor();
    assert.ok(await page.locator('#host-secret').isHidden());
    const time=await page.locator('#counter').innerText();
    await new Promise(resolve=>setTimeout(resolve,1150));
    assert.equal(await page.locator('#counter').innerText(),time);
    await page.locator('#reconnect').click();
    await page.locator('#host-secret').waitFor();
    await page.locator('.right:enabled').first().click();
    assert.equal(await page.evaluate(()=>Game.state.players[0].score),100);
    await page.reload();
    const before=await page.evaluate(()=>{
      Game.setPlayers(Game.state.players.map((p,i)=>({...p,name:['Лена','Вера','Олег'][i]})));
      Game.start(0,[0]);
      const old=Game.exportSave();
      Game.importSave(old);
      return old;
    });
    const backups=path.join(profile,'backups');
    assert.equal(fs.readFileSync(path.join(backups,fs.readdirSync(backups)[0]),'utf8'),before);
    await page.evaluate(()=>Game.resetAll());
    await page.reload();
    await app.evaluate(({dialog})=>{
      dialog.showMessageBox=async()=>({response:0});
      process.getBuiltinModule('os').networkInterfaces=()=>({test:[{family:'IPv4',address:'192.168.1.1',internal:false}]});
    });
    await page.locator('#mobile').click();
    await page.locator('.phone-setup img').waitFor();
    url=new URL(await page.evaluate(()=>Phones.link));
    url.hostname='127.0.0.1';
    assert.equal((await fetch(url)).status,200);
    assert.equal((await fetch(url.origin)).status,404);
    const post=(route,data)=>fetch(url.origin+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    assert.equal((await post('/host',{})).status,404);
    await page.waitForFunction(()=>Phones.result);
    const {token}=await (await post('/phone',{join:'Аня'})).json();
    assert.ok(token);
    await page.locator('#connected-players').filter({hasText:'Аня'}).waitFor({timeout:3000});
    await page.locator('#close').click();
    await page.locator('#rehearsal').click();
    await page.waitForFunction(()=>Phones.result?.checked);
    const {round,phase}=await (await post('/phone',{token})).json();
    assert.equal(phase,'rehearsal');
    await post('/phone',{token,round,action:'buzz'});
    await page.locator('#test-players').getByText(/Получено/).waitFor();
    await page.click('#end-rehearsal');
    await page.click('#settings');
    assert.equal(await page.locator('#build-version').innerText(),'version '+require('./package.json').version);
    await page.selectOption('#quality','reduced');
    await page.click('#close');
    await page.evaluate(()=>{
      Game.settings({phones:false,tvPreferred:false,surprises:false,sound:false,music:false});
      Game.setPlayers([{name:'Аня',avatar:0}]);
      Game.start(0,[0]);
    });
    await page.reload();
    assert.equal(await page.locator('body').getAttribute('data-quality'),'reduced');
    await page.evaluate(()=>{window.confirm=()=>{throw Error("Лишнее подтверждение ответа")}});
    for(let i=0;i<6;i++) {
      await page.locator('.cell:enabled').first().click();
      await page.click('#reveal');
      await page.locator('.right:enabled').first().click();
    }
    await page.click('#start-final');
    while(await page.locator('[data-exclude]:enabled').count()) {
      await page.locator('[data-exclude]:enabled').first().click();
    }
    await page.click('#open-final-question');
    await page.click('#final-answer');
    await page.fill('#final-stake','0');
    await page.click('.verdict [value="miss"]');
    await page.click('#next-final');
    await require('./ranking-check.cjs')(page);
    await page.click('#diplomas');
    await page.locator('.certificate').waitFor();
  } finally { await app.close() }
  await assert.rejects(fetch(url));
});
