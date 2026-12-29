const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {Worker}=require('node:worker_threads');
const {_electron}=require('playwright');
const {version}=require('./package.json');
const appPath=process.env.QUIZ_LOCAL_APP || 'release/'+version+'/desktop/mac-arm64/ElkiQuiz.app';
const resources=path.resolve(appPath,'Contents/Resources');

test('Локальное обновление, повторный запуск и сбой чтения проекта',async t=>{
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'quiz-local-'));
  t.after(()=>fs.rmSync(profile,{recursive:true,force:true}));
  const cache=path.join(profile,'local-game');
  const stamp=path.join(cache,'stamp');
  async function launch(first) {
    const app=await _electron.launch({executablePath:path.resolve(appPath,'Contents/MacOS/ElkiQuiz'),
      args:['--user-data-dir='+profile],timeout:20000});
    app.process().stderr.on('data',chunk=>{if(chunk.toString().includes('обновление')) console.log(chunk.toString())});
    try {
      const page=await app.firstWindow();
      if(page.url().endsWith('/start.html')) {
        await page.screenshot({path:path.join(os.tmpdir(),'quiz-splash-test.png')});
      }
      await page.waitForURL('**/index.html',{timeout:15000});
      assert.ok(page.url().endsWith('/local-game/index.html'),page.url());
      await page.waitForFunction(()=>window.Game && window.quizDesktop);
      if(first) await page.evaluate(()=>Game.settings({winnerChooses:false}));
      else assert.equal(await page.evaluate(()=>Game.state.winnerChooses),false);
    } finally {await app.close()}
  }
  await launch(true);
  const old=fs.statSync(stamp).mtimeMs;
  await launch(false);
  assert.equal(fs.statSync(stamp).mtimeMs,old);
  const run=quizSource=>new Promise((resolve,reject)=>{
    const worker=new Worker(path.join(resources,'local-update.cjs'),{workerData:{
      quizSource,ino:fs.existsSync(quizSource)?fs.statSync(quizSource).ino:0,version,cache}});
    worker.on('error',reject);
    worker.on('exit',code=>code?reject(Error('worker '+code)):resolve());
  });
  const source=path.join(profile,'project');
  fs.mkdirSync(source);
  for(const name of ['bank','practice','finale','assets','index.html','app.js','game.js','phones.js','audience.js','style.css','phone.html'])
    fs.cpSync(name,path.join(source,name),{recursive:true,mode:fs.constants.COPYFILE_FICLONE});
  fs.appendFileSync(path.join(source,'style.css'),'\n/* update-test */');
  await run(source);
  assert.ok(fs.readFileSync(path.join(cache,'style.css'),'utf8').endsWith('/* update-test */'));
  const current=fs.readFileSync(stamp,'utf8');
  fs.writeFileSync(path.join(source,'app.js'),'function (');
  await assert.rejects(run(source),/SyntaxError/);
  await assert.rejects(run(path.join(profile,'missing')),/ENOENT/);
  assert.equal(fs.readFileSync(stamp,'utf8'),current);
  assert.deepEqual(fs.readFileSync(path.join(cache,'app.js')),fs.readFileSync('app.js'));
});

const previous=path.resolve('release',version,'previous-installation/ElkiQuiz.app/Contents/MacOS/ElkiQuiz');
test('Переход с предыдущей версии сохраняет партию', {skip:!fs.existsSync(previous)},async t=>{
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'quiz-migration-'));
  t.after(()=>fs.rmSync(profile,{recursive:true,force:true}));
  for(const executablePath of [previous,path.resolve(appPath,'Contents/MacOS/ElkiQuiz')]) {
    const app=await _electron.launch({executablePath,args:['--user-data-dir='+profile],timeout:20000});
    try {
      const page=await app.firstWindow();
      await page.waitForURL('**/index.html');
      await page.waitForFunction(()=>window.Game);
      if(executablePath===previous) await page.evaluate(()=>{
        Game.settings({surprises:false,music:false,sound:false});
        Game.start(0,[0],1,Game.state.players.map((p,i)=>({...p,name:['Антон','Вера','Костя'][i]})));
        Game.finish('0-0',Game.state.players[1].id);
      });
      else {
        assert.deepEqual(await page.evaluate(()=>Game.state.players.map(p=>p.score)),[0,100,0]);
        assert.equal(await page.innerText('#chooser strong:visible'),'Вера');
      }
    } finally {await app.close()}
  }
});

test('Выбор папки, проверка, запоминание и запуск без обновления',async t=>{
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'quiz-picker-'));
  t.after(()=>fs.rmSync(profile,{recursive:true,force:true}));
  const config=path.join(profile,'update-source.json');
  const source=path.join(profile,'Исходники игры');
  fs.mkdirSync(source);
  fs.writeFileSync(config,'{}');
  async function launch(check) {
    const app=await _electron.launch({executablePath:path.resolve(appPath,'Contents/MacOS/ElkiQuiz'),
      args:['--user-data-dir='+profile],timeout:20000});
    try {
      const page=await app.firstWindow();
      page.setDefaultTimeout(9000);
      await check(app,page);
      await page.waitForURL('**/index.html');
      await page.waitForFunction(()=>window.Game && window.quizDesktop);
      assert.ok(page.url().endsWith('/local-game/index.html'));
    } finally {await app.close()}
  }
  await launch(async(app,page)=>{
    await page.locator('#choose').waitFor();
    await page.screenshot({path:path.join(os.tmpdir(),'quiz-picker.png')});
    await app.evaluate(({dialog},folder)=>{
      let count=0;
      dialog.showOpenDialog=async()=>++count===1?{canceled:true,filePaths:[]}:{canceled:false,filePaths:[folder]};
    },source);
    await page.click('#choose');
    await page.click('#choose');
    await page.getByText(/Не удалось проверить/).waitFor();
    assert.equal(fs.readFileSync(config,'utf8'),'{}');
    for(const name of ['bank','practice','finale','assets','index.html','app.js','game.js','phones.js','audience.js','style.css','phone.html'])
      fs.cpSync(name,path.join(source,name),{recursive:true,mode:fs.constants.COPYFILE_FICLONE});
    await page.click('#choose');
  });
  assert.equal(JSON.parse(fs.readFileSync(config)).path,fs.realpathSync(source));
  fs.appendFileSync(path.join(source,'style.css'),'\n/* second-launch */');
  await launch(async()=>{});
  assert.ok(fs.readFileSync(path.join(profile,'local-game/style.css'),'utf8').endsWith('/* second-launch */'));
  fs.renameSync(source,source+' moved');
  await launch(async(app,page)=>{await page.click('#skip')});
});
