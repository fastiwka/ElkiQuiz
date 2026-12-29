const {contextBridge,ipcRenderer}=require('electron');
if(location.protocol==='file:' && location.pathname.endsWith('/index.html') && process.isMainFrame) {
  contextBridge.exposeInMainWorld('quizDesktop',{
    onUpdate:fn=>ipcRenderer.on('update:ready',()=>fn()),
    install:()=>ipcRenderer.invoke('update:install'),
    backup:text=>ipcRenderer.sendSync('saves:backup',text),
    openBackups:()=>ipcRenderer.invoke('saves:open'),
    chooseTV:()=>ipcRenderer.sendSync('tv:choose'),
    onTVLost:fn=>ipcRenderer.on('tv:lost',()=>fn()),
    startPhones:()=>ipcRenderer.invoke('phones:start'),
    onChange:fn=>ipcRenderer.on('phones:change',()=>fn()),
    pulse:()=>ipcRenderer.invoke('phones:pulse'),
    sendHost:data=>ipcRenderer.invoke('phones:host',data)
  });
}

if(location.protocol==='file:' && location.pathname.endsWith('/desktop/start.html') && process.isMainFrame) {
  const showPicker=(message)=>{
    document.querySelector('[role=status]').textContent=message?'Папка для обновлений':'Проверяем обновления';
    document.querySelector('progress').hidden=!!message;
    document.querySelector('#source').hidden=!message;
    document.querySelector('#reason').textContent=message || '';
    if(message) document.querySelector('#choose').focus();
  };
  ipcRenderer.on('source:prompt',(_,message)=>showPicker(message));
  ipcRenderer.on('source:checking',()=>showPicker());
  window.addEventListener('DOMContentLoaded',()=>{
    for(const action of ['choose','skip']) {
      document.getElementById(action).onclick=()=>ipcRenderer.send('source:action',action);
    }
  });
}
