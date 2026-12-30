// Проверка офлайн-запуска в чистой папке без сервера, сборки и node_modules.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

test('Два ZIP, вложенные и объединённые материалы',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'Ёлки квиз '));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const code=path.join(root,'ElkiQuiz-main');
  const media=path.join(root,'ElkiQuiz-Media-main');
  fs.mkdirSync(code);
  for(const name of ['index.html','style.css','game.js','phones.js','audience.js','app.js'])
    fs.copyFileSync(path.join(__dirname,name),path.join(code,name));
  const browser=await chromium.launch();
  t.after(()=>browser.close());
  const page=await browser.newPage({offline:true,reducedMotion:'reduce'});
  page.setDefaultTimeout(5000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',req=>{if(/^https?:/.test(req.url())) errors.push(req.url())});
  await page.goto(pathToFileURL(path.join(code,'index.html')).href);
  assert.match(await page.innerText('#loading'),/Не найдены материалы/);
  fs.mkdirSync(media);
  for(const name of ['assets','questions.js'])
    fs.cpSync(path.join(__dirname,name),path.join(media,name),{recursive:true,mode:fs.constants.COPYFILE_FICLONE});
  async function check(prefix) {
    await page.reload();
    await page.locator('#start').waitFor();
    assert.deepEqual(await page.evaluate(()=>[window.QUIZ_MEDIA_ROOT,QUESTIONS.length,PRACTICE.length]),[prefix,29,6]);
    assert.match(await page.evaluate(()=>getComputedStyle(document.body,'::before').backgroundImage),/winter\.webp/);
    await page.evaluate(async()=>{
      await Promise.all([...document.images].map(img=>img.decode()));
      Game.setPlayers(Game.state.players.map((p,i)=>({...p,name:['Аня','Вера','Костя'][i]})));
      Game.settings({surprises:false,music:false,sound:false});
    });
    await page.click('#start');
    await page.click('[data-key="0-0"]');
    await page.locator('.clue img').first().evaluate(img=>img.decode());
    await page.evaluate(()=>localStorage.clear());
  }
  await check('../ElkiQuiz-Media-main/');
  const nested=path.join(code,'ElkiQuiz-Media-main');
  fs.renameSync(media,nested);
  await check('ElkiQuiz-Media-main/');
  for(const name of ['assets','questions.js']) fs.renameSync(path.join(nested,name),path.join(code,name));
  await check('');
  assert.deepEqual(errors,[]);
});
