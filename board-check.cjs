const assert=require('node:assert/strict');

module.exports=async function checkBoard(page) {
  await page.click('#start');
  for(const [i,name] of ['Антон','Вера','Костя'].entries()) await page.locator('#rows input').nth(i).fill(name);
  await page.click('#roster [type=submit]');
  assert.equal(await page.innerText('#chooser strong:visible'),'Антон');
  await page.evaluate(()=>{
    Game.settings({phones:false,tvPreferred:false,surprises:false,sound:false,music:false});
    const topics=QUESTIONS.map((_,i)=>i).filter(i=>Game.supports(0,i));
    Game.start(0,topics,1,Game.state.players.map((p,i)=>({...p,name:['Антон','Вера','Костя'][i]})));
  });
  await page.reload();
  await page.locator('#board').waitFor();
  await page.evaluate(()=>document.fonts.ready);
  async function checkRows() {
    const layout=await page.locator('#board').evaluate(board=>{
      const rows=[...board.querySelectorAll('.topic:not([hidden])')];
      const heights=[...board.children].filter(b=>!b.hidden).map(b=>b.offsetHeight);
      return {count:rows.length,spread:Math.max(...heights)-Math.min(...heights),
        overflow:Math.max(board.scrollHeight-board.clientHeight,board.scrollWidth-board.clientWidth,
          document.documentElement.scrollHeight-innerHeight)};
    });
    assert.ok(layout.spread<=1 && layout.overflow<=1,JSON.stringify(layout));
    return layout.count;
  }
  assert.ok(await checkRows()>19);
  await page.click('#board-size');
  await page.click('#board-next');
  assert.ok(await checkRows()<=8);
  await page.click('#board-size');
  // Смешанные иконки (картинки и эмодзи) раньше давали ряды разной высоты.
  await page.evaluate(()=>{
    const topics=Game.state.topics;
    Game.start(0,[...topics.slice(0,5),...topics.slice(-5)]);
  });
  await page.reload();
  await page.locator('#board').waitFor();
  await page.evaluate(()=>document.fonts.ready);
  assert.equal(await checkRows(),10);
  assert.equal(await page.innerText('#chooser strong:visible'),'Антон');
  await page.locator('.cell:enabled').first().click();
  assert.equal(await page.innerText('.round-chooser b:visible'),'Антон');
  assert.match(await page.innerText('#miss-label:visible'),/Кто ошибся/);
  assert.equal(await page.innerText('#first-response'),'Отвечает Антон');
  assert.equal(await page.locator('#local-responder option:checked').innerText(),'Антон');
  await page.selectOption('#local-responder',{label:'Вера'});
  assert.equal(await page.innerText('#first-response:visible'),'Отвечает Вера');
  assert.ok(await page.evaluate(()=>document.querySelector('#first-response').getBoundingClientRect().bottom<=document.querySelector('#heading').getBoundingClientRect().top));
  const checkError=async button=>{
    const avatar=button.locator('img'),cross=button.locator('svg');
    assert.ok(await avatar.isVisible() && await cross.isVisible());
    assert.ok((await avatar.boundingBox()).x < (await cross.boundingBox()).x);
    await button.click();
    assert.ok(await avatar.isVisible() && await cross.isHidden());
  };
  const miss=page.locator('.misses button').nth(1);
  await miss.click();
  assert.doesNotMatch(await page.innerText('#first-response'),/Вера/);
  await checkError(miss);
  await page.click('#close');
  await page.evaluate(()=>{
    Game.settings({powers:true});
    Game.setChooser(Game.state.players[2].id);
  });
  await page.locator('.topic').first().click();
  assert.match(await page.innerText('#turn-label:visible'),/Кто отвечает/);
  assert.equal(await page.innerText('.round-chooser b'),'Костя');
  assert.equal(await page.innerText('#first-response'),'Отвечает Костя');
  assert.equal(await page.innerText('.turn-controls [aria-pressed=true] .name'),'Костя');
  assert.ok(await page.locator('#powers-panel .power-card').isVisible());
  const responder=page.locator('.turn-controls button').nth(1);
  await responder.click();
  assert.equal(await page.innerText('#first-response'),'Отвечает Вера');
  assert.ok(await page.locator('#powers-panel .power-card').isVisible());
  await page.click('#mark-error');
  assert.match(await page.innerText('#attempt-info'),/Ошибка — Вера/);
  assert.ok(await page.locator('#power-prompt').isVisible());
  assert.equal(await page.locator('.turn-controls [aria-pressed=true]').count(),0);
  await checkError(responder);
  assert.equal(await page.innerText('#attempt-info'),'');
  await page.click('#close');
  await page.evaluate(()=>Game.settings({rotation:true}));
  await page.locator('.cell:enabled').first().click();
  assert.equal(await page.innerText('.round-chooser b'),'Костя');
  assert.equal(await page.innerText('#first-response'),'Отвечает Антон');
  await page.click('#pass-seat');
  assert.equal(await page.locator('.turn-controls [aria-pressed=true]').count(),0);
  await page.evaluate(()=>Game.resetAll());
  await page.reload();
};
