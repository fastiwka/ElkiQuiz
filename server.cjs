const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const {randomUUID} = require('node:crypto');
const {execFile} = require('node:child_process');
const {promisify} = require('node:util');
const runFile = promisify(execFile);
const gui = process.argv.includes('--gui');
function report(event) {
  if(gui) console.log(JSON.stringify(event));
  else if(event.message) console.log(event.message);
}
function fail(message) {
  report({type:'error',message});
  process.exitCode=1;
}
const portable=require.main===module && process.argv.includes('--folder');
const {WebSocketServer,WebSocket}=portable?require('./runtime/ws'):require('ws');
const QRCode=portable?require('./runtime/qrcode-terminal/vendor/QRCode'):require('qrcode-terminal/vendor/QRCode');

let preparation;
async function prepareGame() {
  // В готовой копии без исходников используется вложенный HTML.
  if(!fs.existsSync(__dirname+'/pack.cjs')) return;
  if(!preparation) {
    preparation=runFile(process.execPath,['pack.cjs','--if-changed'],{cwd:__dirname,windowsHide:true})
      .then(({stdout})=>report({type:'log',message:stdout.trim()}))
      .finally(()=>{preparation=undefined});
  }
  await preparation;
}

function localAddresses() {
  return Object.values(os.networkInterfaces()).flat()
    .filter(n => n.family === 'IPv4' && !n.internal && /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(n.address))
    .map(n=>n.address);
}

async function startServer({embedded=false,folder=portable,phoneFile=__dirname+'/phone.html',onChange=()=>{},port=embedded?0:Number(process.env.PORT || 8080),
  addresses=localAddresses(),address=process.env.QUIZ_IP || addresses[0]}={}) {
  if(!address) throw Error('Подключите компьютер к Wi-Fi и попробуйте снова.');
  if(!Number.isInteger(port) || port<(embedded?0:1) || port>65535) throw Error('Укажите порт от 1 до 65535.');
  let link,qr;
  const hostKey = randomUUID();
  const clients = new Map();
  const joining = new Map();
  const bets = new Map(), answers = new Map();
  const checks = new Set();
  let state = {players:[],phase:'off'};
  let lastHost = 0, first = null, powerId = null;
  let hostPage, passed=false;
  const online = () => Date.now()-lastHost < 5000 && state.phase!=='off';
  const connected = () => state.players.filter(p=>Date.now()-clients.get(p.id)?.time<5000);
  let lastPlayers=new Map(), wasOnline=false;
  function monitor() {
    const live=online();
    const players=new Map(live?connected().map(p=>[p.id,p.name]):[]);
    if(live!==wasOnline) report({type:'log',message:live?'Игровые кнопки включены':'Игровые кнопки отключены'});
    for(const [id,name] of lastPlayers) if(players.get(id)!==name) report({type:'log',message:'Отключение · '+name});
    for(const [id,name] of players) if(lastPlayers.get(id)!==name) report({type:'log',message:'Подключение · '+name});
    report({type:'status',live,players:[...players.values()]});
    if(live!==wasOnline) pushPlayers();
    if(players.size!==lastPlayers.size) notifyHost();
    lastPlayers=players;
    wasOnline=live;
  }

  function host(data) {
    if (data.key!==hostKey || typeof data.page!=='string' || !data.page) throw Error('Нет доступа');
    if (data.release) {
      if (hostPage===data.page) hostPage=undefined;
      return {};
    }
    if (!Array.isArray(data.players)) throw Error('Нет доступа');
    if (!data.takeover && hostPage!==data.page && state.phase!=='off' &&
        (data.game!==state.game || (hostPage && Date.now()-lastHost<5000)))
      return {busy:true};
    hostPage=data.page;
    lastHost = Date.now();
    // Передача управления сохраняет комнату и принятые записи.
    if (data.takeover && state.game) data.game=state.game;
    if (data.phase==='pause') {
      if (state.phase!=='off') state={players:state.players,game:state.game,phase:'wait',canJoin:false};
      return {game:state.game};
    }
    if (state.round!==data.round || state.phase!==data.phase || data.game!==state.game) {
      passed=false;
      checks.clear();
      first=data.phase==='buzz' && data.eligible?.includes(data.assigned) ? data.assigned : null;
      powerId=null;
    }
    if (data.phase==='off' || data.game!==state.game) {
      bets.clear();
      answers.clear();
    }
    if (data.phase==='off' || (!data.keepPlayers && data.game!==state.game)) {
      clients.clear();
      joining.clear();
    }
    state=data;
    if (data.phase==='buzz' && first && data.clue) powerId=first;
    for (const [token,entry] of joining) {
      if (Date.now()-entry.time>5000) {
        joining.delete(token);
        continue;
      }
      const player=data.players.find(p=>p.name.toLowerCase()===entry.name.toLowerCase());
      if (player) {
        clients.set(player.id,{token,time:entry.time});
        joining.delete(token);
      } else if (data.errors?.[token]) entry.error=data.errors[token];
    }
    const result = {game:state.game,connected:connected().map(p=>p.id),first,betIds:[...bets.keys()],answerIds:[...answers.keys()]};
    result.joins=[];
    for (const [token,entry] of joining) {
      if (!entry.error) result.joins.push({token,name:entry.name});
    }
    if (data.phase==='buzz') {
      result.powerId=powerId;
      result.passed=passed;
    }
    if (data.phase==='rehearsal') result.checked=[...checks];
    if (data.phase==='judge') result.entry={stake:bets.get(data.reveal),answer:answers.get(data.reveal)};
    return result;
  }

  function phone({token,join,action,round,value},touch=true) {
    if (!online()) return {phase:'off'};
    const players = state.players;
    const reserved = id => clients.has(id) && Date.now()-clients.get(id).time<5000;
    let player = token && players.find(p=>clients.get(p.id)?.token===token);
    if (action==='leave' && player) {
      clients.delete(player.id);
      player=null;
    }
    if (!player && joining.has(token)) {
      const entry=joining.get(token);
      if (entry.error) {
        joining.delete(token);
        return {phase:'join',error:entry.error};
      }
      if(touch) entry.time=Date.now();
      return {phase:'joining',name:entry.name,token};
    }
    if (!player && join!==undefined) {
      const name=typeof join==='string'?join.trim():'';
      if (!name || name.length>18 || /^игрок\s*№?\s*\d+$/i.test(name))
        return {phase:'join',error:'Введите своё имя или название команды (до 18 символов).'};
      const lower=name.toLowerCase();
      player=players.find(p=>p.name.toLowerCase()===lower);
      if ((player && reserved(player.id)) || [...joining.values()].some(p=>p.name.toLowerCase()===lower))
        return {phase:'join',error:'Это имя уже занято. Введите другое.'};
      token=randomUUID();
      if (player) clients.set(player.id,{token});
      else {
        if (!state.canJoin) return {phase:'join',error:'Добавить игрока можно на экране подготовки или между вопросами.'};
        if (players.length+joining.size>=8) return {phase:'join',error:'В игре уже восемь игроков.'};
        joining.set(token,{name,time:Date.now()});
        return {phase:'joining',name,token};
      }
    }
    if (!player) return {phase:'join'};
    const {id,name,limit}=player;
    const client=clients.get(id);
    if(touch) client.time=Date.now();
    if(state.tvPaused) return {phase:'wait',name,token:client.token,round:state.round};
    const allowed=state.eligible?.includes(id);
    const paper=state.paper?.includes(id);
    if (round===state.round) {
      if (action==='buzz' && state.phase==='rehearsal' && allowed) checks.add(id);
      if (state.phase==='buzz' && allowed && !passed) {
        if (action==='buzz' && !first) first=id;
        if (action==='pass' && state.exclusive && (!first || first===id)) {
          passed=true;
          first=null;
          powerId=null;
        }
      }
      if (action==='power' && state.phase==='buzz' && allowed && first===id && state.offers?.some(p=>p.id===id))
        powerId=id;
      if (!paper && action==='bet' && state.phase==='bets' && Number.isSafeInteger(value) && value>=0 && value<=limit && !bets.has(id))
        bets.set(id,value);
      if (!paper && action==='answer' && state.phase==='answer' && Date.now()<state.endsAt && typeof value==='string' && value.trim() && value.length<=200 && !answers.has(id))
        answers.set(id,value.trim());
    }
    const phase=paper && ['bets','answer'].includes(state.phase)?'paper':
      state.phase==='answer' && Date.now()>=state.endsAt?'wait':state.phase;
    const chooser=phase==='wait' && players.find(p=>p.id===state.chooserId);
    const buzz=phase==='buzz';
    const firstPower=buzz ? state.offers?.find(p=>p.id===first) : undefined;
    const reason=state.reasons?.find(p=>p.id===id)?.text;
    return {phase,token:client.token,name,limit,score:player.score,
      choices:chooser?.id===id?state.choices:undefined,
      reason:buzz?reason:undefined,
      firstName:buzz?players.find(p=>p.id===first)?.name:undefined,
      firstPower:firstPower && first!==id ? firstPower.icon+' '+firstPower.title : undefined,
      exclusive:buzz && state.exclusive && allowed,
      tutorial:state.tutorial,endsAt:phase==='answer'?state.endsAt:undefined,
      bonus:phase==='bets' && state.bonus,
      delta:phase==='result'?state.deltas?.find(p=>p.id===id):undefined,
      submittedAnswer:state.phase==='answer' && answers.has(id),
      round:state.round,allowed,won:first===id,locked:!!first,
      choosing:chooser?.id===id, chooserName:chooser?.name,
      power:buzz && first===id ? firstPower : undefined,
      clue:buzz && first===id && powerId===id ? state.clue : undefined,
      requested:buzz && first===id && powerId===id,
      submitted:phase==='rehearsal'?checks.has(id):phase==='bets'?bets.has(id):answers.has(id)};
  }

  const serveFolder=folder && !embedded && require('./folder-server.cjs')();
  const files = {'/play':'phone.html','/':'Ёлки-квиз.html'};
  const server=http.createServer(async (req,res)=>{
    res.setHeader('Cache-Control','no-store');
    const local=isHost(req);
    const send = obj=>{
      res.setHeader('Content-Type','application/json; charset=utf-8');
      res.end(JSON.stringify(obj));
    };
    try {
      if (local && serveFolder && req.method==='GET' && serveFolder(req,res)) return;
      if (req.method==='GET' && files[req.url] && (local || req.url==='/play')) {
        res.setHeader('Content-Type','text/html; charset=utf-8');
        if (req.url==='/play') return res.end(fs.readFileSync(phoneFile));
        try {
          if(!serveFolder) await prepareGame();
        } catch(error) {
          const message='Не удалось подготовить игру. '+(error.stderr || error.message);
          report({type:'error',message});
          res.writeHead(500,{'Content-Type':'text/plain; charset=utf-8'});
          return res.end(message);
        }
        const html=fs.readFileSync(__dirname+(serveFolder?'/index.html':'/Ёлки-квиз.html'),'utf8');
        return res.end(html.replace('</head>','<script>window.PHONE_SERVER='+JSON.stringify({link,qr:qr.modules,key:hostKey})+'</script></head>'));
      }
      if (req.method!=='POST' || !['/phone','/host'].includes(req.url) || (req.url==='/host' && !local) ||
          req.headers['content-type']!=='application/json') {
        res.writeHead(404);
        return res.end();
      }
      let body='';
      for await (const chunk of req.setEncoding('utf8')) {
        body+=chunk;
        if (body.length>32768) throw Error('Слишком длинный запрос');
      }
      const data=JSON.parse(body);
      send(req.url==='/host'?updateHost(data):updatePlayer(data));
    } catch {
      res.writeHead(400);
      res.end();
    }
  });
  const sockets=new WebSocketServer({noServer:true,maxPayload:32768});
  const isHost=req=>!embedded && req.socket.remoteAddress==='127.0.0.1' &&
    ['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host);
  function pushPlayers() {
    for(const ws of sockets.clients) {
      if(ws.host || ws.readyState!==WebSocket.OPEN || !ws.synced) continue;
      const view=JSON.stringify(phone({token:ws.token},false));
      if(view!==ws.view) {
        ws.view=view;
        ws.send(view);
      }
    }
  }
  function notifyHost() {
    onChange();
    for(const ws of sockets.clients) {
      if(ws.host && ws.page===hostPage && ws.readyState===WebSocket.OPEN) ws.send('{"refresh":true}');
    }
  }
  function updateHost(data) {
    const result=host(data);
    if(!result.busy) pushPlayers();
    return result;
  }
  function updatePlayer(data) {
    const result=phone(data);
    if(data.join!==undefined || data.action || data.token) notifyHost();
    return result;
  }
  server.on('upgrade',(req,socket,head)=>{
    const isPlayer=req.url==='/events/phone';
    if((!isPlayer && !(req.url==='/events/host' && isHost(req))) ||
        req.headers.origin!=='http://'+req.headers.host) return socket.destroy();
    sockets.handleUpgrade(req,socket,head,ws=>{
      ws.host=!isPlayer;
      ws.alive=true;
      ws.on('error',()=>ws.terminate());
      ws.on('pong',()=>{
        ws.alive=true;
        if(ws.host && ws.page && ws.page===hostPage) lastHost=Date.now();
        if(ws.token) {
          const entry=joining.get(ws.token) || [...clients.values()].find(c=>c.token===ws.token);
          if(entry) entry.time=Date.now();
        }
      });
      ws.on('message',raw=>{
        try {
          const data=JSON.parse(raw);
          if(ws.host) {
            const result=updateHost(data);
            if(!result.busy) ws.page=data.page;
            ws.send(JSON.stringify(result));
          } else {
            const result=updatePlayer(data);
            ws.synced=true;
            ws.token=result.token;
            ws.view=JSON.stringify(result);
            ws.send(JSON.stringify({...result,ack:data.seq}));
            pushPlayers();
          }
        } catch { ws.close(1008) }
      });
    });
  });
  const heartbeat=setInterval(()=>{
    for(const ws of sockets.clients) {
      if(!ws.alive) { ws.terminate(); continue }
      ws.alive=false;
      ws.ping();
    }
  },1800);
  heartbeat.unref();
  await new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(port,'0.0.0.0',()=>{
      server.off('error',reject);
      resolve();
    });
  });
  port=server.address().port;
  const hostUrl='http://127.0.0.1:'+port+'/';
  link='http://'+address+':'+port+'/play';
  qr=new QRCode(-1,1);
  qr.addData(link);
  qr.make();
  const timer=setInterval(monitor,500);
  timer.unref();
  function stop() {
    clearInterval(timer);
    clearInterval(heartbeat);
    for(const ws of sockets.clients) ws.terminate();
    sockets.close();
    return new Promise(resolve=>{
      server.close(resolve);
      server.closeAllConnections();
    });
  }
  return {stop,hostUrl,link,qr:qr.modules,addresses,pulse:()=>{lastHost=Date.now()},sendHost:data=>updateHost({...data,key:hostKey})};
}

module.exports={startServer,localAddresses};
if(require.main===module) startServer().then(({stop,hostUrl,link,qr,addresses})=>{
  report({type:'ready',host:hostUrl,link,qr,addresses,message:'Ведущий · '+hostUrl+'\nИгроки · '+link});
  if(gui) {
    process.stdin.resume();
    process.stdin.once('end',stop);
  } else if(process.argv.includes('--open')) {
    const {spawn}=require('node:child_process');
    const setupUrl=hostUrl+'#phones';
    const [command,args]=process.platform==='win32'?['rundll32.exe',['url.dll,FileProtocolHandler',setupUrl]]:
      [process.platform==='darwin'?'open':'xdg-open',[setupUrl]];
    spawn(command,args,{stdio:'ignore'}).on('error',()=>console.log('Откройте '+hostUrl));
  }
}).catch(error=>{
  fail(error.code==='EADDRINUSE'?'Порт '+error.port+' уже занят. Закройте другое окно сервера.':error.message);
});
