const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {startServer}=require('./server.cjs');
const net=require('node:net');
const {once}=require('node:events');

test('Веб-версия — ведущий и телефон по WebSocket, возврат после потери сети',async t=>{
  const probe=net.createServer().listen(0,'127.0.0.1');
  await once(probe,'listening');
  const {port}=probe.address();
  await new Promise(resolve=>probe.close(resolve));
  const server=await startServer({address:'127.0.0.1',port});
  t.after(()=>server.stop());
  const browser=await chromium.launch();
  t.after(()=>browser.close());
  const host=await browser.newPage();
  const phone=await browser.newPage();
  const errors=[];
  for(const p of [host,phone]) {
    p.setDefaultTimeout(6000);
    p.on('pageerror',e=>errors.push(e.message));
  }
  await host.goto(server.hostUrl,{timeout:60000});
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
