const {app,BrowserWindow,dialog,ipcMain,shell}=require('electron');
const {Worker}=require('node:worker_threads');
const path=require('node:path');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {startServer,localAddresses}=require('../server.cjs');
let index=path.resolve(__dirname,'../index.html');
let host,server,pending;
let phoneFile=path.resolve(__dirname,'../phone.html');

function prepare(script,workerData) {
  return new Promise((resolve,reject)=>{
    const worker=new Worker(script,{workerData});
    worker.on('message',message=>{
      if(!host.isDestroyed()) host.webContents.executeJavaScript(
        'document.querySelector("[role=status]").textContent='+JSON.stringify(message)
      ).catch(()=>{});
    });
    worker.once('error',reject);
    worker.once('exit',code=>code?reject(Error('Проверка прервана')):resolve());
  });
}

async function startPhones() {
  const addresses=localAddresses();
  if(!addresses.length) throw Error('Подключите компьютер и телефоны к одной сети Wi-Fi и повторите попытку.');
  let address=addresses[0];
  if(addresses.length>1) {
    const {response}=await dialog.showMessageBox(host,{message:'Выберите адрес сети игроков',buttons:[...addresses,'Отмена'],cancelId:addresses.length});
    address=addresses[response];
    if(!address) return null;
  }
  server=await startServer({embedded:true,address,phoneFile,onChange:()=>{
    if(!host.isDestroyed()) host.webContents.send('phones:change');
  }});
  return {link:server.link,qr:server.qr};
}

function handle(channel,action) {
  ipcMain.handle(channel,(event,...args)=>{
    if(event.senderFrame!==host.webContents.mainFrame || event.senderFrame.url!==pathToFileURL(index).href)
      throw Error('Нет доступа');
    return action(...args);
  });
}
function backupDir() { return path.join(app.getPath('userData'),'backups') }
handle('saves:open',async()=>{
  fs.mkdirSync(backupDir(),{recursive:true});
  return shell.openPath(backupDir());
});
ipcMain.on('saves:backup',(event,text)=>{
  if(event.senderFrame!==host.webContents.mainFrame || event.senderFrame.url!==pathToFileURL(index).href ||
     typeof text!=='string' || text.length>16000000) { event.returnValue=false; return }
  try {
    fs.mkdirSync(backupDir(),{recursive:true});
    const file=path.join(backupDir(),'quiz-'+new Date().toISOString().replaceAll(':','-')+'.json');
    fs.writeFileSync(file,text,{flag:'wx',mode:0o600});
    event.returnValue=true;
  } catch(error) { console.error(error.message); event.returnValue=false }
});
handle('phones:start',async()=>{
  if(server) return {link:server.link,qr:server.qr};
  pending??=startPhones().finally(()=>{pending=null});
  return pending;
});
handle('phones:pulse',()=>server?.pulse());
handle('phones:host',data=>server.sendHost(data));

async function openGame() {
  const icon=path.join(__dirname,'icons',process.platform==='win32'?'icon.ico':'icon.png');
  if(!app.isPackaged && app.dock) app.dock.setIcon(icon);
  const worker=path.join(process.resourcesPath,'local-update.cjs');
  const local=app.isPackaged && fs.existsSync(worker);
  const splash=local || !app.isPackaged;
  host=new BrowserWindow({width:splash?420:1366,height:splash?260:850,show:false,backgroundColor:'#061444',
    ...(!app.isPackaged && process.platform!=='darwin'?{icon}:{}),
    autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'preload.cjs'),
      sandbox:true,contextIsolation:true,nodeIntegration:false}});
  host.webContents.on('will-navigate',event=>event.preventDefault());
  const displays=require('./displays.cjs')(host);
  ipcMain.on('tv:choose',event=>{
    event.returnValue=event.senderFrame===host.webContents.mainFrame && displays.choose();
  });
  host.webContents.setWindowOpenHandler(({url})=>url==='about:blank'?displays.placement():{action:'deny'});
  host.on('closed',()=>app.quit());
  if(splash) {
    await host.loadFile(path.join(__dirname,'start.html'));
    host.show();
  }
  if(local) {
    const cache=path.join(app.getPath('userData'),'local-game');
    const cachedIndex=path.join(cache,'index.html');
    const source=require('../package.json').quizSource;
    try {
      if(await require('./upgrade.cjs')(app,host,source)) return;
    } catch(error) {
      await dialog.showMessageBox(host,{type:'warning',message:'Не удалось установить новую версию',detail:error.message});
    }
    await require('./source-picker.cjs')(host,worker,prepare,cache,source);
    if(fs.existsSync(cachedIndex) && fs.existsSync(path.join(cache,'stamp'))) {
      index=cachedIndex;
      phoneFile=path.join(cache,'phone.html');
    }
  } else if(!app.isPackaged) {
    const backup=path.join(app.getPath('userData'),'last-good');
    try { await prepare(path.join(__dirname,'prepare.cjs'),{backup}) }
    catch(error) {
      const fallback=fs.existsSync(path.join(backup,'index.html'));
      const {response}=await dialog.showMessageBox(host,{type:'error',message:'Не удалось подготовить игру',
        detail:error.message,buttons:fallback?['Открыть последнюю рабочую версию','Выйти']:['Выйти'],cancelId:fallback?1:0});
      if(!fallback || response) return app.quit();
      index=path.join(backup,'index.html');
    }
  }
  if(host.isDestroyed()) return;
  if(splash) {
    host.hide();
    const {width,height}=require('electron').screen.getDisplayMatching(host.getBounds()).workAreaSize;
    host.setSize(Math.min(1366,width),Math.min(850,height));
    host.center();
  }
  require('./updates.cjs')(host);
  await host.loadFile(index);
  host.show();
}

if(!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance',()=>{if(host && !host.isDestroyed()){host.restore();host.focus()}});
  app.on('before-quit',()=>server?.stop());
  app.whenReady().then(openGame).catch(error=>{
    dialog.showErrorBox('Не удалось открыть игру',error.message);
    app.quit();
  });
}
