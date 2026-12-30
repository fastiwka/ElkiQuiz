const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {startServer}=require('./server.cjs');
const net=require('node:net');
const {once}=require('node:events');

async function clients(t) {
  const probe=net.createServer().listen(0,'127.0.0.1');
  await once(probe,'listening');
  const {port}=probe.address();
  await new Promise(resolve=>probe.close(resolve));
  const server=await startServer({address:'127.0.0.1',port,folder:true});
  t.after(()=>server.stop());
  const browser=await chromium.launch();
  t.after(()=>browser.close());
  const host=await browser.newPage();
  const phone=await browser.newPage();
  const errors=[];
  for(const p of [host,phone]) {
    p.setDefaultTimeout(6000);
    p.on('pageerror',e=>errors.push(e.stack));
  }
  await host.goto(server.hostUrl,{timeout:60000});
  return {host,phone,server,errors};
}

test('Веб-версия — ведущий и телефон по WebSocket, возврат после потери сети',async t=>{
  const {host,phone,server,errors}=await clients(t);
  await host.click('#mobile');
  await phone.goto(server.link);
  await phone.fill('#player-name','Аня');
  await phone.click('#join-form button');
  await host.locator('#connected-players').filter({hasText:'Аня'}).waitFor();
  await host.click('#close');
  await host.click('#rehearsal');
  await phone.click('#buzz');
  await host.locator('#test-players').getByText(/Получено/).waitFor();
  const token=await phone.evaluate(()=>sessionStorage.getItem('player'));
  await phone.context().setOffline(true);
  await phone.context().setOffline(false);
  await phone.reload();
  await phone.getByText('Нажатие получено!').waitFor();
  assert.equal(await phone.evaluate(()=>sessionStorage.getItem('player')),token);
  assert.deepEqual(errors,[]);
});

for(const tv of [false,true]) test('Телефон, способности и ручная оценка — '+(tv?'два экрана':'общий экран'),async t=>{
  const {host,phone,server,errors}=await clients(t);
  await host.evaluate(()=>{
    Game.settings({phones:true,powers:true,surprises:false,readFirst:false,rotation:false,sound:false,music:false});
    Game.setPlayers([{name:'Аня',avatar:3},{name:'Яна',avatar:1}]);
    Game.start(0,[0]);
  });
  await host.reload();
  let audience;
  if(tv) {
    await host.click('#tv');
    [audience]=await Promise.all([host.waitForEvent('popup'),host.click('#open-tv')]);
    await host.waitForFunction(()=>Game.twoScreens);
  }
  await phone.goto(server.link);
  await phone.fill('#player-name','Аня');
  await phone.click('#join-form button');
  await host.waitForFunction(()=>Phones.result?.connected.length);
  for(const byHost of [true,false]) {
    await host.locator('.cell:enabled').first().click();
    await phone.click('#buzz');
    await host.locator('#quick-name').filter({hasText:'Аня отвечает'}).waitFor();
    assert.equal(await host.locator('#quick-wrong,#quick-right').count(),0);
    await phone.locator('.power').waitFor();
    await host.locator('#powers-panel button').waitFor();
    if(byHost) await host.click('#powers-panel button');
    else await phone.click('.power');
    await phone.locator('.clue b').waitFor();
    const clue=await phone.textContent('.clue b');
    assert.ok(clue);
    assert.equal(await host.textContent('#powers-panel .sent b'),tv?clue:'На телефоне');
    if(tv) {
      await audience.locator('.active-power').waitFor({timeout:5000});
      assert.ok(!(await audience.innerText('body')).includes(clue));
    } else assert.ok(!(await host.innerText('body')).includes(clue));
    assert.equal(await host.innerText('#reveal'),'Показать ответ');
    await host.click('#reveal');
    assert.equal(await host.evaluate(()=>Game.state.played.length),byHost?0:1);
    if(byHost) {
      await host.locator('.ruling .wrong').first().click();
      await host.click('#skip');
    } else await host.locator('.ruling .right').first().click();
  }
  assert.equal(await host.evaluate(()=>Game.powerCount(Game.state.players[0].id)),1);
  assert.equal(await host.evaluate(()=>Game.state.played.length),2);
  assert.deepEqual(errors,[]);
});
