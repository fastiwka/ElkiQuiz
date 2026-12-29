const {screen,dialog,app}=require('electron');
const path=require('node:path');
const fs=require('node:fs');

module.exports=function displays(host) {
  const file=path.join(app.getPath('userData'),'display.json');
  let preferred,selected,tv;
  try { preferred=JSON.parse(fs.readFileSync(file,'utf8')) } catch {}
  function candidates() {
    const current=screen.getDisplayMatching(host.getBounds());
    return screen.getAllDisplays().filter(d=>d.id!==current.id);
  }
  function choose() {
    const list=candidates();
    if(!list.length) return false;
    let i=0;
    if(list.length>1) {
      i=dialog.showMessageBoxSync(host,{
        message:'На каком экране показать игру?',
        buttons:[...list.map(d=>(d.label || 'Экран '+d.id)+' · '+d.size.width+' × '+d.size.height),'Отмена'],
        defaultId:Math.max(0,list.findIndex(d=>d.id===preferred)),cancelId:list.length
      });
    }
    if(!list[i]) return false;
    selected=list[i].id;
    preferred=selected;
    fs.writeFileSync(file,JSON.stringify(selected));
    return true;
  }
  function placement() {
    const display=candidates().find(d=>d.id===selected);
    if(!display || (tv && !tv.isDestroyed())) return {action:'deny'};
    return {action:'allow',overrideBrowserWindowOptions:{...display.bounds,show:false,frame:false,
      backgroundColor:'#061444',autoHideMenuBar:true,fullscreenable:true,
      webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true}}};
  }
  function lost() {
    if(!tv || tv.isDestroyed()) return;
    host.webContents.send('tv:lost');
    tv.hide();
    tv.destroy();
  }
  function check() {
    if(!tv || tv.isDestroyed()) return;
    const target=candidates().find(d=>d.id===selected);
    if(!target) return lost();
    tv.setBounds(target.bounds);
  }
  host.webContents.on('did-create-window',child=>{
    tv=child;
    child.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    child.webContents.on('will-navigate',e=>e.preventDefault());
    child.once('closed',()=>{if(tv===child) tv=null});
    check();
    if(!child.isDestroyed()) child.showInactive();
  });
  screen.on('display-removed',check);
  screen.on('display-metrics-changed',check);
  host.on('moved',check);
  return {choose,placement};
};
