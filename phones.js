window.Phones = (() => {
  const desktop=window.quizDesktop;
  let server=window.PHONE_SERVER;
  let game=(server || desktop) && sessionStorage.getItem('quiz-room') || String(Date.now());
  // Один и тот же номер после перезагрузки ведущего принял бы старое нажатие.
  const page=(server || desktop) && crypto.randomUUID();
  let takeover=server && sessionStorage.getItem('quiz-takeover')==='yes';
  let viewing=false;
  let details={};
  let round=0, phase='wait', eligible=[], reveal, endsAt, paper;
  let result, onBuzz, onUpdate, assigned, offers, clue, busy=false, changed=false, last;
  let roster, keepPlayers=false, errors={};
  const enabled=()=>!!server && Game.state.phones && !Game.practicing;
  function showViewer() {
    viewing=true;
    const dialog=document.createElement('dialog');
    dialog.className='options';
    dialog.innerHTML=`
      <h2>Только просмотр</h2>
      <p>Игра открыта в другой вкладке. Здесь показан счёт на момент загрузки.</p>
      <div class="summary-list"></div>
      <button class="primary">Передать управление сюда</button>`;
    for(const player of Game.state.players) {
      const row=document.createElement('p');
      row.textContent=player.name+' · '+player.score;
      dialog.querySelector('.summary-list').append(row);
    }
    dialog.oncancel=e=>e.preventDefault();
    dialog.querySelector('button').onclick=()=>{
      sessionStorage.setItem('quiz-takeover','yes');
      location.reload();
    };
    document.body.append(dialog);
    dialog.showModal();
  }
  let socket,reply,refreshPending=false;
  function refresh() {
    if(busy) refreshPending=true;
    else send();
  }
  function connectSocket() {
    socket=new WebSocket('ws://'+location.host+'/events/host');
    socket.onopen=()=>{last=null;refresh()};
    socket.onmessage=event=>{
      const next=JSON.parse(event.data);
      if(next.refresh) return refresh();
      reply?.resolve(next);
      reply=null;
    };
    socket.onclose=()=>{
      reply?.reject(Error('Нет связи'));
      reply=null;
      result=null;
      onUpdate?.(null);
      if(!viewing) setTimeout(connectSocket,750);
    };
  }
  function request(body) {
    return new Promise((resolve,reject)=>{
      reply={resolve,reject};
      socket.send(body);
    });
  }
  async function send() {
    if (!server || busy || viewing || (!desktop && socket?.readyState!==WebSocket.OPEN)) return;
    refreshPending=false;
    const live=enabled();
    const paused=Game.practicing;
    const players=live?roster.players():[];
    const chooserId=live && phase==='wait' ? roster.chooserId() : undefined;
    const data={...details,page,takeover,game,phase:paused?'pause':live?phase:'off',round:page+'-'+round,eligible,chooserId,assigned,offers,clue,reveal,endsAt,paper,key:server.key,
      choices:chooserId ? roster.choices() : undefined,
      keepPlayers,errors,canJoin:live && roster.canJoin(),
      players:players.map(p=>({id:p.id,name:p.name,score:p.score??0,limit:Math.max(0,p.score??0)}))};
    if(!live && !last && !changed && !takeover) return;
    const body=JSON.stringify(data);
    if(!live && !paused && body===last) return;
    last=body;
    busy=true;
    changed=false;
    try {
      const next=desktop ? await desktop.sendHost(JSON.parse(body)) :
        await request(body);
      if(next.busy) return showViewer();
      if(takeover) {
        takeover=false;
        sessionStorage.removeItem('quiz-takeover');
        if(game===data.game) {
          game=next.game;
          sessionStorage.setItem('quiz-room',game);
        }
      }
      if(game===data.game) keepPlayers=false;
      errors={};
      if(!changed && !paused) {
        result=next;
        if(next.joins?.length) {
          for(const {token,name} of next.joins) {
            try { roster.add(name) }
            catch(error) { errors[token]=error.message }
          }
          changed=true;
        }
        if(phase==='buzz' && next.first) onBuzz?.(next.first);
        onUpdate?.(next);
      }
    } catch {
      last=null;
      result=null;
      onUpdate?.(null);
    } finally {
      busy=false;
      if((refreshPending || changed) && last!==null) send();
    }
  }
  function show(next, options={}) {
    phase=next;
    details=options.details??{};
    round++;
    ({eligible=[],assigned,offers,clue,reveal,endsAt,paper,onBuzz,onUpdate}=options);
    changed=true;
    result=null;
    send();
  }
  if(server || desktop) {
    sessionStorage.setItem('quiz-room',game);
    if(desktop) {
      desktop.onChange(refresh);
      setInterval(()=>{if(server) desktop.pulse?.()},1800);
    }
    window.addEventListener('pagehide',()=>{
      if(viewing || !server) return;
      if(desktop) return void desktop.sendHost({page,release:true}).catch(()=>{});
      fetch('/host',{method:'POST',headers:{'Content-Type':'application/json'},keepalive:true,
        body:JSON.stringify({key:server.key,page,release:true})}).catch(()=>{});
    });
  }
  return {
    enabled,show,
    async connect(){
      if(!server && desktop) {
        try {
          server=await desktop.startPhones();
          window.PHONE_SERVER=server;
        } catch(error) {
          alert(error.message.replace(/^.*Error: /,''));
          return false;
        }
      }
      return !!server;
    },
    configure(options){
      roster=options;
      // При загрузке из папки сокет может открыться раньше app.js.
      if(server && !desktop && !socket) connectSocket();
    },
    usePaper(ids){
      // Не меняем номер этапа. Другие игроки могут в этот момент отправлять ответ.
      paper=[...ids];
      changed=true;
      send();
    },
    setDeadline(time){ endsAt=time },
    update(extra){
      Object.assign(details,extra);
      changed=true;
      send();
    },
    hint(text){
      clue=text;
      changed=true;
      send();
    },
    reset(preservePlayers=false){
      game=String(Date.now());
      keepPlayers=preservePlayers;
      if(server) sessionStorage.setItem('quiz-room',game);
      show('wait');
    },
    get link(){return server?.link},
    get result(){return result},
    qr(canvas){
      const size=server.qr.length;
      canvas.width=canvas.height=(size+8)*6;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='white';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.fillStyle='black';
      server.qr.forEach((row,y)=>row.forEach((dark,x)=>{
        if(dark) ctx.fillRect((x+4)*6,(y+4)*6,6,6);
      }));
    }
  };
})();
