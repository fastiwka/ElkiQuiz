const {app,ipcMain,dialog}=require('electron');
const fs=require('node:fs');
const path=require('node:path');

module.exports=function enableUpdates(host) {
  if(!app.isPackaged || !fs.existsSync(path.join(process.resourcesPath,'app-update.yml'))) return;
  const {autoUpdater}=require('electron-updater');
  autoUpdater.autoInstallOnAppQuit=false;
  autoUpdater.allowDowngrade=false;
  let ready=false,busy=false;
  function show() {
    if(ready && !host.isDestroyed()) host.webContents.send('update:ready');
  }
  autoUpdater.on('error',error=>console.warn('Обновление недоступно',error.message));
  autoUpdater.on('update-downloaded',()=>{ready=true;show()});
  host.webContents.on('did-finish-load',show);
  ipcMain.handle('update:install',async event=>{
    if(!ready || busy || event.senderFrame!==host.webContents.mainFrame) return;
    busy=true;
    try {
      const {response}=await dialog.showMessageBox(host,{message:'Установить обновление и перезапустить игру?',
        detail:'Подключение телефонов прервётся.',buttons:['Перезапустить','Позже'],cancelId:1});
      if(!response) autoUpdater.quitAndInstall();
    } finally { busy=false }
  });
  const check=()=>autoUpdater.checkForUpdates().catch(error=>console.warn(error.message));
  check();
  setInterval(check,6*60*60*1000).unref();
};
