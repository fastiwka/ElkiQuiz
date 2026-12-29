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
  await page.selectOption('#local-responder',{label:'Вера'});
  assert.equal(await page.innerText('#first-response:visible'),'Отвечает Вера');
  assert.ok(await page.evaluate(()=>document.querySelector('#first-response').getBoundingClientRect().bottom<=document.querySelector('#heading').getBoundingClientRect().top));
  await page.locator('.misses button').nth(1).click();
  assert.doesNotMatch(await page.innerText('#first-response'),/Вера/);
  await page.evaluate(()=>Game.resetAll());
  await page.reload();
};
