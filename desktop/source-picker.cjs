const {app,dialog,ipcMain}=require('electron');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');

function chooseAction(host,message) {
  host.setContentSize(480,428);
  host.center();
  return new Promise(resolve=>{
    function finish(action) {
      ipcMain.off('source:action',receive);
      host.off('closed',close);
      resolve(action);
    }
    function close() { finish('skip') }
    function receive(event,action) {
      if(event.senderFrame!==host.webContents.mainFrame ||
        event.senderFrame.url!==pathToFileURL(path.join(__dirname,'start.html')).href) return;
      if(action==='choose' || action==='skip') finish(action);
    }
    host.once('closed',close);
    ipcMain.on('source:action',receive);
    host.webContents.send('source:prompt',message);
  });
}

module.exports=async function updateFromFolder(host,worker,prepare,cache,initial) {
  const config=path.join(app.getPath('userData'),'update-source.json');
  let source=initial,selected=false;
  let message='Укажите папку с исходниками игры.';
  if(fs.existsSync(config)) {
    try { source=JSON.parse(fs.readFileSync(config,'utf8')) }
    catch { source=null }
  }
  while(!host.isDestroyed()) {
    if(typeof source?.path==='string' && path.isAbsolute(source.path) && Number.isInteger(source.ino)) {
      try {
        await prepare(worker,{quizSource:source.path,ino:source.ino,cache,version:app.getVersion()});
        if(selected) {
          try {
            fs.writeFileSync(config+'.tmp',JSON.stringify(source),{mode:0o600});
            fs.renameSync(config+'.tmp',config);
          } catch {
            if(!host.isDestroyed()) await dialog.showMessageBox(host,{type:'warning',
              message:'Игра обновлена, но папку не удалось запомнить. При следующем запуске выберите её снова.'});
          }
        }
        break;
      } catch(error) {
        console.warn('Локальное обновление недоступно',error.message);
        message='Не удалось проверить исходники. Выберите папку проекта ещё раз.';
      }
    }
    if(host.isDestroyed() || await chooseAction(host,message)==='skip') return;
    const {canceled,filePaths}=await dialog.showOpenDialog(host,{
      title:'Папка с исходниками «Ёлки-квиз»',buttonLabel:'Выбрать папку',properties:['openDirectory']
    });
    source=null;
    if(canceled || !filePaths.length || host.isDestroyed()) continue;
    try {
      const folder=fs.realpathSync(filePaths[0]);
      selected=true;
      source={path:folder,ino:fs.lstatSync(folder).ino};
      host.webContents.send('source:checking');
    } catch { message='Нет доступа к этой папке. Выберите другую.' }
  }
};
