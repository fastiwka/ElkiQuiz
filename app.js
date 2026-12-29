(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const {values}=Game;
  const abilities={
    hint:['💡','Первая буква','Показывает первую букву или цифру ответа'],
    last:['🏁','Последняя буква','Показывает последний символ ответа'],
    anagram:['🔀','Анаграмма','Перемешивает буквы и цифры ответа и скрывает одну букву или цифру'],
    edges:['🧩','По краям','Открывает первый и последний символ ответа'],
    vowels:['🎵','Гласные','Открывает все гласные в ответе'],
    initials:['🔍','Инициалы','Открывает начало каждого слова'],
    immune:['🛡️','Иммунитет','Отменяет штраф за одну ошибку'],
    middle:['🎯','Середина','Открывает символ в середине ответа'],
    ends:['🔑','Окончания','Открывает последний символ каждого слова'],
    consonants:['🔤','Согласные','Открывает все согласные в ответе'],
    pair:['✨','Две буквы','Открывает первые два символа ответа']
  };
  const vowel=/[аеёиоуыэюяaeiouy]/i;
  function clueFor(power,answer) {
    if(power==='immune') return 'Штраф за ошибку отменён';
    const words=answer.match(/[\p{L}\p{N}]+/gu) ?? [answer];
    const letters=words.join('');
    if(power==='anagram') {
      const original=letters.toUpperCase();
      const symbols=[...original];
      for(let i=symbols.length-1;i>0;i--) {
        const j=Math.floor(Math.random()*(i+1));
        [symbols[i],symbols[j]]=[symbols[j],symbols[i]];
      }
      if(symbols.join('')===original) symbols.push(symbols.shift());
      const positions=symbols.flatMap((symbol,i)=>/\p{L}/u.test(symbol)?[i]:[]);
      const index=positions.length ? positions[Math.floor(Math.random()*positions.length)] :
        Math.floor(Math.random()*symbols.length);
      symbols[index]='＿';
      return symbols.join(' ');
    }
    if(letters.length===1) return '1 символ';

    const visible={
      hint:i=>i===0,
      last:i=>i===letters.length-1,
      edges:i=>i===0 || i===letters.length-1,
      vowels:(i,c)=>vowel.test(c),
      consonants:(i,c)=>/[бвгджзйклмнпрстфхцчшщbcdfghjklmnpqrstvwxz]/i.test(c),
      initials:(i,c,j)=>j===0,
      ends:(i,c,j,word)=>j===word.length-1,
      middle:i=>i===Math.floor(letters.length/2),
      pair:i=>i<2
    };
    let index=0;
    const mask=words.map(word=>[...word].map((c,j)=>visible[power](index++,c,j,word)?c:'•').join('')).join(' ');
    return mask.includes('•') && /[^• ]/.test(mask) ? mask : 'Первый символ · '+letters[0];
  }
  const modal = $('modal');
  function downloadSave(text,filename) {
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));
    link.download=filename+'-'+Date.now()+'.json';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
  window.onQuizStorage = message=>{
    const banner=$('save-warning');
    banner.textContent=message;
    banner.hidden=!message;
    if(Game.unreadableSave===null) return;
    const download=document.createElement('button');
    download.id='download-original';
    download.textContent='Скачать исходные данные';
    download.onclick=()=>downloadSave(Game.unreadableSave,'Ёлки-квиз-исходные-данные');
    const replace=document.createElement('button');
    replace.id='replace-save';
    replace.textContent='Заменить сохранение';
    replace.onclick=()=>{
      if(confirm('Перезаписать нечитаемое сохранение текущей игрой? Исходные данные будут удалены из браузера.')) Game.replaceUnreadableSave();
    };
    banner.append(download,replace);
  };
  window.onQuizStorage(Game.warning);
  window.quizDesktop?.onUpdate?.(()=>{
    if($('install-update')) return;
    const button=document.createElement('button');
    button.id='install-update';
    button.className='secondary';
    button.textContent='Установить обновление';
    button.onclick=()=>{
      if(!draft || Game.practicing || modal.open) return;
      if(Game.state.started && !window.quizDesktop.backup(Game.exportSave()))
        return alert('Не удалось создать резервную копию. Установка отложена.');
      window.quizDesktop.install();
    };
    $('setup-help').after(button);
  });
  if(window.quizDesktop?.backup && !localStorage.getItem('quiz-import-notice')) {
    const note=document.createElement('p');
    note.textContent='Партии браузера хранятся отдельно. В браузере нажмите «Скачать копию», затем в настройках приложения — «Загрузить партию». ';
    const dismiss=document.createElement('button');
    dismiss.className='secondary';
    dismiss.textContent='Понятно';
    dismiss.onclick=()=>{localStorage.setItem('quiz-import-notice','yes');note.remove()};
    note.append(dismiss);
    $('setup-rules').after(note);
  }
  window.addEventListener('storage',e=>{
    if (e.key===null || e.key===Game.storageKey) window.onQuizStorage('Другая вкладка изменила игру. Скачайте копию перед обновлением.');
  });
  const icons = {
    tv:'<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M12 17v4M7 21h10"/>',
    present:'<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v9h14v-9M12 8v13M12 8C1 8 5-3 12 8c7-11 11 0 0 0Z"/>',
    grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    back:'<path d="M20 12H4m7-7-7 7 7 7"/>',
    check:'<path d="m5 12 4 4L19 6" stroke-width="3"/>',
    people:'<circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v1M16 5a3.5 3.5 0 0 1 0 6.5M18.5 14.5Q22 15.5 22 20"/>',
    music:'<path d="M9 17V5l12-2v12M9 9l12-2"/><circle cx="6" cy="17" r="3"/><circle cx="18" cy="15" r="3"/>',
    sound:'<path d="M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
    mute:'<path d="M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5"/>',
    expand:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
    shrink:'<path d="M3 8h5V3m8 0v5h5m0 8h-5v5m-8 0v-5H3"/>',
    gear:'<path d="m9.5 4 .7-2h3.6l.7 2 2.8 1.6 2.1-.3 1.9 3.3-1.5 1.7v3.4l1.5 1.7-1.9 3.3-2.1-.3-2.8 1.6-.7 2h-3.6l-.7-2-2.8-1.6-2.1.3-1.9-3.3 1.5-1.7v-3.4L2.7 8.6l1.9-3.3 2.1.3z"/><circle cx="12" cy="12" r="3.5"/>',
    undo:'<path d="M9 5 3 11l6 6M3 11h11a7 7 0 0 1 7 7v1"/>',
    shuffle:'<path d="M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2q2.3 0 4-2.5m5.9-7.9Q16.5 6 18 6h3m-3-3 3 3-3 3"/>',
    time:'<circle cx="12" cy="14" r="8"/><path d="M12 14V9M10 2h4M12 2v3M18 8l2-2"/>',
    down:'<path d="m6 9 6 6 6-6"/>',
    close:'<path d="m6 6 12 12M6 18 18 6"/>',
    plus:'<path d="M5 12h14M12 5v14"/>',
    lock:'<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    play:'<path fill="currentColor" d="M7 4v16l12-8z"/>',
    pause:'<path stroke-width="4" d="M8 5v14M16 5v14"/>',
    restart:'<path d="M3 5v6h6M3 11a9 9 0 1 1 2.5 7"/>',
    star:'<path fill="#ffda54" stroke="#fff094" stroke-width="1.25" d="M10.8 2.8q1.2-2.3 2.4 0l2.5 5 5.5.9q2.5.3.8 2.1l-4.1 4 .9 5.4q.4 2.5-1.8 1.4l-5-2.6-5 2.6q-2.2 1.1-1.8-1.4l.9-5.4-4.1-4Q.3 9 2.8 8.7l5.5-.9z"/>'
  };
  const icon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>';
  const escape = str => str.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  function image(kind,i) {
    if(kind==='topic' && i>=Game.companyId) return '<span class="village-icon">🎄</span>';
    if(kind==='topic' && QUESTIONS[i]?.firstPack) return `<span class="village-icon" aria-hidden="true">${['🏡','🍒','🌾'][i-15]}</span>`;
    if(kind==='topic' && QUESTIONS[i]?.icon) return `<span class="village-icon" aria-hidden="true">${escape(QUESTIONS[i].icon)}</span>`;
    const file='assets/'+kind+'-'+i+'.webp';
    return '<img src="'+(window.QUIZ_ASSETS?.[file] || file)+'" alt="">';
  }
  const face = p => image('player',p.avatar);
  const name = p => '<span class="name">'+escape(p.name)+'</span>';
  const score = (p, value=p.score) => '<span class="score">'+icon('star')+value.toLocaleString('ru-RU')+'</span>';
  const label = (el,text) => { el.title = text; el.setAttribute('aria-label',text) };
  document.querySelectorAll('[data-icon]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.icon)));
  label($('players'),'Игроки');
  label($('undo'),'Отменить ход');
  label($('settings'),'Настройки и правила');
  function lights(offset) {
    const colors = ['#ffc348','#ff565b','#51edcb','#ffc348','#71baff','#ff586a'];
    let lamps = '';
    for (let i=0; i<10; i++) {
      const t = (i+.35)/10;
      const x = t*480;
      const y = 8+104*t-142*t*t;
      const color=colors[(i+offset)%colors.length];
      const secret=offset===3 && i===1;
      const angle=(104-284*t)*.115+Math.sin(i*12.91)*15;
      if(secret) {
        // Центр голубой лампочки в координатах отражённой гирлянды.
        const rad=angle*Math.PI/180;
        $('practice').style.setProperty('--x',(x-18*Math.sin(rad))/480);
        $('practice').style.setProperty('--y',(y+18*Math.cos(rad))/480);
      }
      lamps += `<g ${secret?'id="blue-light"':''} transform="translate(${x} ${y}) rotate(${angle})">
        <circle cy="15" r="20" fill="${color}" opacity=".36" style="filter:blur(8px)"/>
        <path d="M-5 1h10v9h-10z" fill="#121c3b"/><path d="M-3 3h6" stroke="#5d6590"/>
        <path d="M-4 9Q-11 24 0 27Q11 24 4 9Z" fill="${color}" stroke="${color}" stroke-width="1.5" style="filter:drop-shadow(0 0 5px ${color})"/>
        <ellipse rx="2.6" ry="5.6" cy="18" cx="-1" fill="#fffada" opacity=".91"/>
      </g>`;
    }
    return `<svg aria-hidden="true" viewBox="0 0 480 78"><path d="M0 8Q240 60 480 -30" fill="none" stroke="#050b26" stroke-width="4"/>${lamps}</svg>`;
  }
  $('lights').insertAdjacentHTML('beforeend',lights(0)+lights(3));

  const playlist=window.QUIZ_MUSIC ?? Array.from({length:6},(_,i)=>'assets/music-'+i+'.mp3');
  const music=new Audio();
  music.volume=.18;
  let track=0, failedTracks=0;
  let playingClip;
  function playMusic() {
    if(!music.paused || !Game.state.music || playingClip) return;
    if(!music.src) music.src=playlist[track];
    music.play().catch(()=>{});
  }
  function nextTrack() {
    track=(track+1)%playlist.length;
    music.src=playlist[track];
    playMusic();
  }
  music.onplaying=()=>{failedTracks=0};
  music.onended=nextTrack;
  music.onerror=()=>{
    if(++failedTracks<playlist.length) nextTrack();
    else {
      Game.settings({music:false});
      updateMusic();
      toast('Музыка недоступна');
    }
  };
  function updateMusic() {
    const enabled=Game.state.music;
    $('music').innerHTML=icon('music');
    $('music').setAttribute('aria-pressed',String(enabled));
    label($('music'),enabled?'Выключить музыку':'Включить музыку');
    if($('music-setting')) $('music-setting').checked=enabled;
    if(!enabled) music.pause();
    else if(navigator.userActivation?.hasBeenActive) playMusic();
  }
  function toggleMusic() {
    Game.settings({music:!Game.state.music});
    failedTracks=0;
    updateMusic();
    playMusic();
  }
  $('music').onclick=toggleMusic;
  for(const event of ['click','keydown']) {
    document.addEventListener(event,e=>{
      if(!e.target.closest('#music,#music-setting')) playMusic();
    },{once:true});
  }

  let audio;
  function chime(notes, duration=.58, test=false) {
    if ((!test && !Game.state.sound) || !window.AudioContext) return;
    try {
      audio ??= new AudioContext();
      if (audio.state==='suspended') audio.resume().catch(()=>{});
      notes.forEach((f,i)=>{
        const start=audio.currentTime+i*.105;
        const osc=audio.createOscillator(), gain=audio.createGain();
        osc.frequency.value=f;
        gain.gain.setValueAtTime(0,start);
        gain.gain.linearRampToValueAtTime(.085,start+.012);
        gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
        osc.connect(gain).connect(audio.destination);
        osc.start(start); osc.stop(start+duration+.02);
      });
    } catch { /* Звук в браузере недоступен. */ }
  }
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const qualityModes=['balanced','full','light','reduced'];
  let quality='balanced';
  try {
    const saved=localStorage.getItem('quiz-quality');
    if(qualityModes.includes(saved)) quality=saved;
  } catch {}
  const minimalMotion=()=>quality==='reduced' || reducedMotion.matches;
  document.body.dataset.quality=quality;
  let flashId;
  function flash(correct) {
    if(!Game.state.effects || minimalMotion()) return;
    const lights=$('lights');
    lights.dataset.flash=correct?'hit':'miss';
    audience.flash(lights.dataset.flash);
    clearTimeout(flashId);
    flashId=setTimeout(()=>{delete lights.dataset.flash; audience.flash()},850);
  }
  function leader(players) {
    const best=Math.max(...players.map(p=>p.score));
    const top=players.filter(p=>p.score===best);
    return top.length===1 ? top[0] : null;
  }
  function leaderChange(before) {
    if(!Game.state.effects) return '';
    const next=leader(Game.state.players);
    return next && next.id!==before?.id ? 'Новый лидер — '+next.name : '';
  }
  function flyPoints(source,target,amount) {
    if(!Game.state.effects || minimalMotion() || !source || !target || !amount) return;
    const dest=target.getBoundingClientRect();
    const token=document.createElement('span');
    token.className='flight';
    token.textContent=signed(amount);
    token.style.left=source.x+source.width/2+'px';
    token.style.top=source.y+source.height/2+'px';
    (modal.open?modal:document.body).append(token);
    const x=dest.x+dest.width/2-source.x-source.width/2;
    const y=dest.y+dest.height/2-source.y-source.height/2;
    const flight=token.animate([
      {transform:'translate(-50%,-50%) scale(1.25)'},
      {transform:`translate(calc(-50% + ${x*.5}px),calc(-50% + ${y*.5-45}px))`},
      {transform:`translate(calc(-50% + ${x}px),calc(-50% + ${y}px)) scale(.65)`,opacity:0}
    ],{duration:730,easing:'ease-in-out'});
    flight.onfinish=()=>token.remove();
  }
  let toastId;
  function toast(message) {
    $('toast').textContent=message;
    $('toast').classList.add('show');
    clearTimeout(toastId);
    toastId=setTimeout(()=>$('toast').classList.remove('show'),2100);
  }
  let tvLost=false,resumeTV;
  const tvHelp=window.quizDesktop?'Подключите телевизор и включите расширение рабочего стола.':'Разрешите всплывающие окна и повторите';
  function pauseForTV() {
    if(resumeTV || !tvLost) return;
    if(active && !active.revealed) {
      const turn=active;
      const running=turn.running;
      if(running) turn.remaining=Math.max(0,turn.end-performance.now());
      clearInterval(timerId);
      turn.running=false;
      const alreadyPaused=turn.pausedAt!==undefined;
      turn.pausedAt??=performance.now();
      resumeTV=()=>{
        if(turn!==active || alreadyPaused) return;
        endPause();
        if(running) startClock();
        else if(turn.exclusive && turn.seatEnd) timerId=setInterval(tick,100);
      };
    } else if(modal.matches('.final-question')) {
      resumeTV=freezeFinal?.();
    }
    if(resumeTV) Phones.update({tvPaused:true});
  }
  let freezeFinal;
  function resumeAfterTV() {
    if(!resumeTV) return;
    const resume=resumeTV;
    resumeTV=null;
    resume();
    Phones.update({tvPaused:false});
  }
  function allowReveal() {
    return !resumeTV && (!window.quizDesktop || Game.practicing || audience.connected() ||
      confirm('Ответ увидят все на общем экране. Показать его?'));
  }
  modal.addEventListener('click',e=>{
    if(resumeTV && !e.target.closest('#reconnect,#use-shared')) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  },true);
  const audience=createAudience(()=>{
    tvLost=!!active && !active.revealed || modal.matches('.final-question');
    pauseForTV();
    setTVStatus();
    toast('Окно игроков закрыто');
  });
  function setTVStatus() {
    const live=audience.connected();
    if(Game.twoScreens!==live) {
      Game.twoScreens=live;
      if(!draft && !active) draw();
    }
    $('tv').setAttribute('aria-pressed',String(live));
    label($('tv'),live?'Экран игроков подключён':'Два экрана');
    if(live) { tvLost=false; resumeAfterTV() }
    if(active && !active.revealed && $('reconnect')) updatePowers();
    if($('reconnect')) {
      $('reconnect').hidden=live;
      $('use-shared').hidden=live;
      $('tv-status').textContent=live?'На ТВ вопрос':'Экран отключён';
      $('host-secret').hidden=!live;
      if(active && !active.revealed) {
        modal.classList.toggle('disconnected',!live);
        if(!live && active.clues.size) Phones.hint(undefined);
        if(live && active.first && active.clues.has(active.first)) Phones.hint(active.clues.get(active.first));
      }
    }
    if($('tv-answer-status')) $('tv-answer-status').textContent=live?'На ТВ ответ':'Экран отключён';
    if(draft) updatePlayOptions();
    if($('bet-reconnect')) {
      $('bet-reconnect').hidden=live;
      $('private-bets').hidden=!live;
      $('open-final-question').disabled=!live;
    }
    if(modal.open && modal.classList.contains('tv-settings')) tvSettings();
    if(modal.open && modal.classList.contains('rules')) settings();
  }
  function connectTV() {
    if(!audience.open()) return false;
    if(!Game.state.tvPreferred) Game.settings({tvPreferred:true});
    setTVStatus();
    syncTV();
    return true;
  }
  function tvSettings() {
    const live=audience.connected();
    openPanel('options tv-settings',`
      <h2 id="heading">${live?'Экран игроков подключён':'Два экрана'}</h2>
      <p>${window.quizDesktop?'Включите расширение рабочего стола. Игра откроется на втором дисплее. Если их несколько, выберите телевизор.':'Выберите расширение рабочего стола и перетащите окно игроков на телевизор. Разверните его на весь экран.'}</p>
      <p>Оставьте это окно на ноутбуке. Здесь вы увидите ответ сразу. При дублировании экрана его увидят все.</p>
      <p>Пока подключён экран игроков, ответы оценивает ведущий. Автопроверка отключается автоматически.</p>
      <label class="rule"><span>Штрафы за ошибки<small>Списывать стоимость вопроса сразу после ошибки.</small></span>
        <input type="checkbox" role="switch" id="tv-penalties" ${Game.state.penalties?'checked':''}></label>
      <p id="tv-error" role="alert" hidden>${tvHelp}</p>
      <button id="open-tv" class="primary">${icon('tv')}${live?'Перейти к окну игроков':'Открыть экран игроков'}</button>
      ${live?'<button class="ghost" id="stop-tv">Закрыть экран игроков</button>':''}`);
    $('tv-penalties').onchange=e=>Game.settings({penalties:e.target.checked});
    $('open-tv').onclick=()=>{
      if(!connectTV()) { $('tv-error').hidden=false; return }
      close();
      audience.focus();
    };
    if(live) $('stop-tv').onclick=()=>{useSharedScreen();close()};
  }
  function useSharedScreen() {
    audience.stop();
    tvLost=false;
    resumeAfterTV();
    Game.settings({tvPreferred:false});
    setTVStatus();
  }
  $('tv').onclick=tvSettings;
  let tvPending=false;
  function syncTV() {
    if(tvPending || !audience.connected()) return;
    // Собираем кадр после всех изменений хода, включая открытие следующей панели.
    tvPending=true;
    queueMicrotask(()=>{
      tvPending=false;
      let scores=$('scores');
      let players;
      if(active && !active.turn) {
        scores=scores.cloneNode(false);
        players=Game.previewMisses(active.rules,active.misses,active.actions);
        drawScores(scores,players,Game.state.surprises);
        [...scores.children].forEach((el,i)=>el.classList.toggle('missed',active.misses.has(players[i].id)));
      } else if(active) players=Game.state.players;
      if(active?.first && !active.revealed) scores.children[players.findIndex(p=>p.id===active.first)]?.classList.add('buzzed');
      audience.render(scores,players,draft && tvTopics());
    });
  }
  // Выбор для новой партии изолирован от текущей до нажатия «Начать игру».
  let draft=null;
  function phonePlayers() {
    return (draft?.players??Game.state.players).filter(p=>!Game.defaultName(p.name));
  }
  function canJoin() {
    if(modal.open && !modal.matches('.phone-setup')) return false;
    const state=Game.state;
    return !!draft || (!state.finale && state.played.length<state.total);
  }
  function saveRoster(players,setup) {
    if(setup && Game.state.started) {
      setup.players=Game.newRoster(players);
      return;
    }
    Game.setPlayers(players);
    if(setup) setup.players=Game.state.players;
  }
  function addPhonePlayer(name) {
    if(!canJoin()) throw Error('Дождитесь игрового поля и попробуйте ещё раз.');
    const players=phonePlayers();
    const avatar=Array.from({length:8},(_,i)=>i).find(i=>!players.some(p=>p.avatar===i));
    saveRoster([...players,{name,avatar}],draft);
    if(draft) showSetupPlayers();
    else draw();
  }
  function phoneChooserId() {
    if(draft) return phonePlayers()[0]?.id;
    if(active && !active.turn) return;
    const {finale,played,total,chooserId}=Game.state;
    if(!finale && played.length<total) return chooserId;
  }
  function phoneChoices() {
    if(draft || active || modal.open) return;
    return Game.state.topics.flatMap(id=>{
      const prices=[...$('board').querySelectorAll('[data-key^="'+id+'-"]:enabled:not(.pending)')].map(b=>Number(b.textContent));
      return prices.length?[{topic:currentTopic(id).topic,prices}]:[];
    });
  }
  Phones.configure({choices:phoneChoices,players:phonePlayers,canJoin,add:addPhonePlayer,chooserId:phoneChooserId});
  function showSetupPlayers() {
    const list=$('setup-players');
    list.hidden=!Phones.enabled();
    if(list.hidden) return;
    const names=phonePlayers().map(p=>p.name);
    list.textContent=names.length?names.join(' · '):'Подключить игроков';
  }
  $('setup-players').onclick=phoneSetup;
  $('rehearsal').onclick=()=>{
    const players=phonePlayers();
    const phones=Phones.enabled();
    const signal=()=>chime([523,784],.25,true);
    openPanel('options rehearsal',`
      <div class="test-picture">
        ${document.querySelector('h1 img').outerHTML}
        <h2 id="heading">Проверка экрана</h2>
        <p>Если вы видите этот текст, можно начинать игру.</p>
        <div class="test-colors"></div>
        ${phones?'<strong>Нажмите «Я знаю!» на телефоне</strong>':''}
      </div>
      <button id="test-sound" class="secondary">Повторить сигнал</button>
      ${phones?'<div id="test-players" aria-live="polite"></div>':''}
      <button id="end-rehearsal" class="primary">К настройке партии</button>`);
    $('test-sound').onclick=signal;
    $('end-rehearsal').onclick=close;
    signal();
    if(!phones) return;
    const list=$('test-players');
    list.innerHTML=players.map(p=>`<p>${name(p)} <strong>Ждём</strong></p>`).join('') || 'Сначала подключите игроков по QR-коду.';
    Phones.show('rehearsal',{eligible:players.map(p=>p.id),onUpdate:result=>{
      players.forEach((p,i)=>{
        const status=list.children[i].lastElementChild;
        const text=!result?'Нет связи':result.checked.includes(p.id)?'✓ Получено':'Ждём';
        if(status.textContent!==text) status.textContent=text;
      });
    }});
  };
  const topicIds=QUESTIONS.map((_,i)=>i);
  const packs=QUESTIONS[0].packs.map((_,i)=>i);
  const pageSize=5;
  const gift=i=>image('gift',i%pageSize);
  $('choose-packs').append(' · '+packs.length);
  const plural=new Intl.PluralRules('ru');
  const questionCount=n=>n+' '+({one:'вопрос',few:'вопроса',many:'вопросов'}[plural.select(n)]);
  const packSuffix=i=>Game.supports(i,15)?' (для деревни)':'';
  const packLabel=i=>(i+1)+packSuffix(i);
  function packNumbers(order) {
    const groups=[];
    for(let i=0;i<order.length;i++){
      const start=order[i];
      while(order[i+1]===order[i]+1 && packSuffix(order[i+1])===packSuffix(start)) i++;
      groups.push((start===order[i]?'':(start+1)+'–')+packLabel(order[i]));
    }
    return groups.join(', ');
  }
  const splitKey=key=>key.split('-').map(Number);
  const check=icon('check');
  function showGifts(index) {
    if($('packs').dataset.page===String(index)) return;
    $('packs').dataset.page=index;
    const start=Math.min(index*pageSize,Math.max(0,packs.length-pageSize));
    $('packs').innerHTML=packs.slice(start,start+pageSize).map(i=>
      `<button class="gift" data-pack="${i}">${gift(i)}<span>Набор ${i+1}${packSuffix(i)?'<br><em>'+packSuffix(i)+'</em>':''}</span><small></small>${check}</button>`
    ).join('');
  }
  $('themes').innerHTML=QUESTIONS.map(({topic},i)=>
    `<button class="theme" data-topic="${i}">${image('topic',i)}<span>${escape(topic)}</span>${check}</button>`
  ).join('');
  const themeButtons=[...$('themes').children];
  let packPreview;
  function tvTopics() {
    const plan=modal.open && modal.matches('.pack-picker') ? packPreview : draft.plan;
    const available=topicIds.filter(id=>plan.every(pack=>Game.supports(pack,id)));
    const topics=[...available.map(id=>({id,topic:QUESTIONS[id].topic})),...Game.customTopics];
    const selected=topics.filter(({id})=>draft.topics.includes(id)).length;
    return `
      <h2>${plan.length?'Набор'+(plan.length>1?'ы':'')+' № '+packNumbers(plan):'Выберите набор'}</h2>
      <p>Темы · ${selected} из ${topics.length}</p>
      <div class="tv-themes">${topics.map(({id,topic})=>
        `<div class="theme" data-topic="${id}" aria-pressed="${draft.topics.includes(id)}">
          ${image('topic',id)}<span>${escape(topic)}</span>${check}
        </div>`).join('')}</div>`;
  }
  function mediaCount(pack,topics) {
    let count=0;
    for (const id of topics) {
      const row=QUESTIONS[id];
      const items=row ? row.packs[pack-(row.firstPack ?? 1)+1] :
        Game.customTopic(id)?.items;
      count+=(items ?? []).filter(item=>item.picture || item.photo || item.audio || item.video).length;
    }
    return count;
  }
  function powerCard(key,effect=abilities[key][2]) {
    const [icon,title]=abilities[key];
    return `<span class="power-icon" aria-hidden="true">${icon}</span>
      <span><b>${title}</b><small>${effect}</small></span>`;
  }
  $('board-powers').onclick=()=>{
    const players=Game.state.players;
    openPanel('options power-guide',`
      <h2 id="heading">⚡ Суперспособности</h2>
      <p>У каждого игрока три применения за партию. Используйте способность до ответа.</p>
      ${players.map(p=>`<div class="power-owner">${face(p)}${name(p)}
        <strong>⚡ ${Game.powerCount(p.id)}</strong>
        <div>${powerCard(Game.powerSet(p.avatar)[0])}</div>
      </div>`).join('')}
      <button class="primary" id="power-done">Понятно</button>`);
    $('power-done').onclick=close;
  };
  function rulesText() {
    const s=Game.state;
    const live=audience.connected();
    const direct=live || Phones.enabled();
    const rules=[
      live?'Ответ видит ведущий.':Phones.enabled()?'Ведущий может открыть ответ на общем экране.':'Ответ виден всем после раскрытия.',
      direct?'Ведущий оценивает ответы.':s.autoCheck?'Автопроверка и ручной зачёт.':'Ведущий оценивает ответы после раскрытия.',
      s.blitz?'Блиц · 10 секунд без паузы.':s.seconds?s.seconds+' секунд.':'Без таймера.',
      s.penalties?'Ошибка стоит цену вопроса.':'Обычные вопросы без штрафов.',
      s.singleAttempt?'Одна попытка на всех.':'После ошибки могут ответить остальные.',
      Phones.enabled()?'Тему выбирает победитель.':live || s.winnerChooses?'Тему выбирает победитель. После трёх побед подряд выбирает отстающий.':'Тему выбираете вместе.'
    ];
    if(s.ordered) rules.push('Сначала дешёвые вопросы.');
    if(s.alternate) rules.push('Чередуйте темы.');
    if(s.readFirst) rules.push('Ведущий запускает отсчёт после чтения.');
    if(s.rotation && !s.blitz) rules.push('Первые 10 секунд отвечает один игрок по очереди. Пас открывает вопрос для всех.');
    if(s.surprises) rules.push('Сюрпризы · '+s.frequency+'%.');
    if(s.powers) rules.push('Три применения способностей за партию.');
    if(s.grandFinal) rules.push('Финал с тайными ставками.');
    return rules.join(' ');
  }
  function partyRules() {
    openPanel('options',`
      <h2 id="heading">Правила партии</h2>
      <p>${rulesText()}</p>
      <p>Выберите тему и цену. Отметьте «Ошибка» рядом с именем. Нажмите «Снять ошибку», чтобы отменить отметку. «Засчитать» начисляет очки.</p>
      <button id="tutorial-toggle" class="secondary">${Game.state.tutorial?'Убрать подсказки':'Показать подсказки'}</button>
      <button id="rules-done" class="primary">Готово</button>`);
    $('rules-done').onclick=close;
    $('tutorial-toggle').onclick=()=>{
      Game.settings({tutorial:!Game.state.tutorial});
      draw();
      partyRules();
    };
  }
  $('party-rules').onclick=$('setup-help').onclick=partyRules;
  function updatePlayOptions() {
    const live=audience.connected();
    for(const [id,pressed] of [['shared-screen',!live],['two-screens',live],['voice',!Phones.enabled()],['mobile',Phones.enabled()]]) {
      $(id).setAttribute('aria-pressed',String(pressed));
    }
    $('setup-rules').textContent=rulesText()+(Phones.link || window.quizDesktop?'':' Для телефонов откройте «Сервер», нажмите «Запустить» и «Открыть игру».');
    $('two-screens').textContent=live?'Ноутбук ведущего и телевизор':Game.state.tvPreferred?'Вернуть телевизор':'Ноутбук ведущего и телевизор';
  }
  $('shared-screen').onclick=useSharedScreen;
  $('two-screens').onclick=()=>{if(!connectTV()) tvSettings()};
  $('voice').onclick=()=>{Game.settings({phones:false});Phones.show('wait');draw()};
  $('mobile').onclick=async()=>{
    if(window.quizDesktop && !await Phones.connect()) return;
    if(Phones.link) Game.settings({phones:true});
    draw();
    phoneSetup();
  };
  function updateSetup() {
    updatePlayOptions();
    syncTV();
    showSetupPlayers();
    const pack=draft.pack;
    const availableTopics=topicIds.filter(t=>Game.supports(pack,t));
    draft.topics=draft.topics.filter(t=>t>=Game.companyId || availableTopics.includes(t));
    const own=Game.customTopics;
    $('custom-themes').hidden=!own.length;
    $('custom-themes').innerHTML=own.map(({id,topic})=>`
      <div class="custom-card">
        <button class="secondary" data-custom="${id}" aria-pressed="${draft.topics.includes(id)}">${escape(topic)}</button>
        <button class="tool" data-edit="${id}" aria-label="Изменить тему «${escape(topic)}»">${icon('gear')}</button>
      </div>`).join('');
    const topics=draft.topics;
    const counts=Game.seenCounts(topics);
    const familiar=Game.familiarFragments(topics);
    const total=topics.length*values.length;
    const order=Game.packOrder(pack,topics);
    const count=Math.min(draft.count,order.length);
    // При смене тем в очередь могут вернуться ранее недоступные номера.
    const preferred=draft.queue.filter(i=>order.includes(i));
    draft.plan=[pack,...preferred,...order.slice(1).filter(i=>!preferred.includes(i))].slice(0,count);
    const menu=$('pack-count');
    if(menu.length!==order.length) menu.replaceChildren(...order.map((_,i)=>new Option(i+1,i+1)));
    menu.value=count;
    menu.disabled=order.length===1;
    $('fewer').disabled=count===1;
    $('more').disabled=count===order.length;
    const plan=draft.plan;
    const replaced=draft.queue.slice(0,draft.count-1).filter(i=>counts[i]>0 && !order.includes(i));
    $('plan').hidden=!total || (count===1 && order.length>1);
    $('plan').textContent=count>1?'Наборы № '+packNumbers(plan)+' · '+questionCount(total)+' в каждом':'Для этих тем нет других несыгранных наборов';
    if(total && replaced.length) $('plan').textContent+=' · Уже играли № '+packNumbers(replaced);
    showGifts(Math.floor(pack/pageSize));
    for(const b of $('packs').children){
      const i=Number(b.dataset.pack);
      b.setAttribute('aria-pressed',String(i===pack));
      b.classList.toggle('queued',i!==pack && plan.includes(i));
      const media=mediaCount(i,topics);
      const seen=counts[i]?'Сыграно '+counts[i]+' из '+total:media?'Медиа · '+media:'';
      b.querySelector('small').textContent=familiar[i]?counts[i]+'/'+total+' · Мемы '+familiar[i]:seen;
      b.title=familiar[i]?'Сыграно '+counts[i]+' из '+total+' · Знакомых фрагментов мемов '+familiar[i]:'';
    }
    themeButtons.forEach((b,i)=>{
      b.hidden=!availableTopics.includes(i);
      b.setAttribute('aria-pressed',String(topics.includes(i)));
    });
    $('selected-count').textContent=topics.length+' из '+(availableTopics.length+own.length);
    if(topics.some(t=>t>=Game.companyId)) {
      $('plan').hidden=false;
      $('plan').textContent='С выбранными темами можно сыграть один набор.';
    }
    $('start').disabled=!topics.length;
    $('all').disabled=availableTopics.every(t=>topics.includes(t));
    $('none').disabled=!topics.length;
    $('start').querySelector('span').textContent=total?'Начать игру':'Выберите темы';
    $('amount').textContent=total?questionCount(total*count):'';
    $('duration').textContent=total?'Примерно '+Math.ceil(total*count*.75)+'–'+Math.ceil(total*count*1.25)+' мин без перерывов и финала':'';
    if(total && draft.minutes) {
      const {perTurn,reserve}=Game.timePlan(draft.minutes,topics.length);
      const estimate=Math.ceil(total*count*perTurn/60)+reserve;
      $('duration').textContent='План · '+draft.minutes+' мин. Прогноз · '+estimate+' мин'+(reserve?' с финалом':'')+' без перерывов';
    }
    $('resume').hidden=!Game.state.started;
  }
  function showSetup() {
    const {pack,played}=Game.state;
    const own=Game.customTopics;
    const topics=Game.state.topics.filter(t=>t<Game.companyId || own.some(entry=>entry.id===t));
    const counts=Game.seenCounts(topics);
    let next=pack;
    if(played.length && !topics.some(t=>t>=Game.companyId)) {
      // При равном количестве повторов предлагаем следующий набор по кругу.
      const order=[...packs.slice(pack+1),...packs.slice(0,pack+1)];
      const eligible=order.filter(i=>topics.every(t=>Game.supports(i,t)));
      next=eligible.find(i=>counts[i]===Math.min(...eligible.map(n=>counts[n])));
    }
    draft={pack:next,topics,count:1,queue:[]};
    draw();
    window.scrollTo(0,0);
  }
  function showBoard() {
    draft=null;
    draw();
    window.scrollTo(0,0);
  }
  $('choose-packs').onclick=()=>choosePacks();
  $('plan-time').onclick=()=>{
    const available=[
      ...topicIds.filter(id=>Game.supports(draft.pack,id)).map(id=>({id,topic:QUESTIONS[id].topic})),
      ...Game.customTopics
    ];
    const initialMinutes=draft.minutes??30;
    const initialPlan=Game.timePlan(initialMinutes,available.length);
    const favorites=draft.topics.length<=initialPlan.count ? draft.topics : [];
    openPanel('options time-plan',`
      <h2 id="heading">Подобрать по времени</h2>
      <label>Минут на игру <input id="minutes" type="number" min="1" max="1440" value="${initialMinutes}" required></label>
      <p id="time-proposal" role="status"></p>
      <div class="favorite-tools">
        <strong id="favorite-count"></strong>
        <button id="clear-favorites" class="ghost">Снять все</button>
      </div>
      <div class="favorites">${available.map(({id,topic})=>`<label>
        <input type="checkbox" value="${id}" ${favorites.includes(id)?'checked':''}>${escape(topic)}
      </label>`).join('')}</div>
      <p id="favorite-note"></p>
      <button id="apply-time" class="primary">Подобрать темы</button>`);
    const minutes=$('minutes');
    const favorite=()=>[...modal.querySelectorAll('.favorites input:checked')].map(box=>Number(box.value));
    function preview() {
      const plan=minutes.validity.valid && Game.timePlan(minutes.valueAsNumber,available.length);
      const message=$('time-proposal');
      const selected=favorite().length;
      const limit=plan?.count??0;
      $('apply-time').disabled=!limit || selected>limit;
      $('clear-favorites').disabled=!selected;
      $('favorite-count').textContent='Любимые темы · '+selected+' из '+limit;
      $('favorite-note').textContent=!limit?'':selected>limit?'Снимите лишние отметки или увеличьте время.':
        selected<limit?'Игра заполнит свободные места случайными темами из набора № '+(draft.pack+1)+'.':'';
      if(!plan) return message.textContent='Укажите от 1 до 1440 минут.';
      const {count,questions,reserve,estimate,perTurn}=plan;
      const note=reserve?' · '+reserve+' мин на финал':'';
      message.textContent=count?`${count} ${{one:'тема',few:'темы',many:'тем'}[plural.select(count)]} · ${questionCount(questions)} · около ${estimate} мин. На ход ${perTurn} с${note}.`:
        'На одну тему нужно минимум '+(Math.ceil(perTurn*values.length/60)+reserve)+' мин.';
    }
    minutes.oninput=preview;
    modal.querySelector('.favorites').onchange=preview;
    $('clear-favorites').onclick=()=>{
      modal.querySelectorAll('.favorites input:checked').forEach(box=>box.checked=false);
      preview();
    };
    $('apply-time').onclick=()=>{
      const selected=favorite();
      const {count}=Game.timePlan(minutes.valueAsNumber,available.length);
      const pool=available.map(t=>t.id).filter(id=>!selected.includes(id));
      while(selected.length<count) selected.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0]);
      draft.minutes=minutes.valueAsNumber;
      draft.count=1;
      draft.queue=[];
      draft.topics=selected;
      close();
      updateSetup();
    };
    preview();
  };
  function questionBank() {
    const rows=Game.bankStats();
    const sum=key=>rows.reduce((total,row)=>total+row[key],0);
    const count=value=>value.toLocaleString('ru-RU');
    const cells=row=>['total','used','unused','reserve'].map(key=>'<td>'+count(row[key])+'</td>').join('');
    const total={total:sum('total'),used:sum('used'),unused:sum('unused'),reserve:sum('reserve')};
    openPanel('bank-panel',`
      <h2 id="heading">Банк вопросов</h2>
      <p>В игре ${count(total.total)} вопросов, включая финал.</p>
      <table>
        <thead><tr><th>Тема</th><th>В игре</th><th>Сыграно</th><th>Осталось</th><th>Резерв</th></tr></thead>
        <tbody>${rows.map(row=>`<tr><th scope="row">${escape(row.topic)}</th>${cells(row)}</tr>`).join('')}</tbody>
        <tfoot><tr><th scope="row">Всего</th>${cells(total)}</tr></tfoot>
      </table>
      <p>«Осталось» показывает, сколько вопросов ещё не сыграла ваша компания. Резерв хранится вне наборов. В таблицу входят только основные темы, спецтемы и финал.</p>
      <button class="secondary" id="bank-back">К настройкам</button>`);
    $('bank-back').onclick=onDismiss=settings;
  }
  function confirmPackChange(topics,selected) {
    return topics.every(t=>selected.every(i=>Game.supports(i,t))) ||
      confirm('Спецтемы доступны только в наборах 62–71. Снять их и выбрать наборы № '+packNumbers(selected)+'?');
  }
  function choosePacks(available, proposedTopics=draft?.topics) {
    const extending=!!available;
    const topics=extending?Game.state.topics:proposedTopics;
    const total=topics.length*values.length;
    const counts=Game.seenCounts(topics);
    const familiar=Game.familiarFragments(topics);
    const numbers=extending?[...available].sort((a,b)=>a-b):packs;
    let selected=extending?[]:[...draft.plan];
    let multiple=extending || selected.length>1;
    openPanel('pack-picker',`
      <h2 id="heading">${extending?'Продолжение игры':'Выбор наборов'}</h2>
      ${extending?'<p>Темы и общий счёт сохранятся. Выберите наборы по порядку.</p>':`
        <div class="pack-modes">
          <button id="single">Один набор</button><button id="multiple" ${topics.some(t=>t>=Game.companyId)?'disabled':''}>Несколько</button>
        </div>`}
      <div class="pack-actions">
        <button id="surprise">${icon('shuffle')}Случайный</button>
        <button id="clear-packs">Снять все</button>
      </div>
      ${familiar.some(Boolean)?'<p class="fragment-label">Под номером · сыгранные ячейки и знакомые фрагменты мемов</p>':''}
      <div class="pack-grid" role="group" aria-label="Номера наборов">${numbers.map((i,index)=>{
        const seen=(counts[i]?'Сыграно '+counts[i]+' из '+total:'')+(familiar[i]?' · Знакомых фрагментов мемов '+familiar[i]:'');
        const heading=packSuffix(i) && !packSuffix(numbers[index-1])?'<strong class="pack-group-title">Наборы'+packSuffix(i)+'</strong>':'';
        return `${heading}<button data-number="${i}" aria-label="Набор ${packLabel(i)}${seen?', '+seen:''}" title="Набор ${packLabel(i)}${seen?', '+seen:''}">
          ${i+1}${seen?`<small>${counts[i]}/${total}${familiar[i]?'<br>Мемы '+familiar[i]:''}</small>`:''}</button>`;
      }).join('')}</div>
      <div class="pack-footer">
        <div id="selection" aria-live="polite"></div>
        <button id="apply-packs" class="primary"></button>
      </div>`);
    const buttons=[...modal.querySelectorAll('[data-number]')];
    function randomPool() {
      const eligible=numbers.filter(i=>!selected.includes(i) && !counts[i]);
      const compatible=eligible.filter(i=>topics.every(t=>Game.supports(i,t)));
      const pool=compatible.length?compatible:eligible;
      const minimum=Math.min(...pool.map(i=>familiar[i]));
      return pool.filter(i=>familiar[i]===minimum);
    }
    function refresh() {
      if(!extending) {
        packPreview=selected;
        syncTV();
        $('single').setAttribute('aria-pressed',String(!multiple));
        $('multiple').setAttribute('aria-pressed',String(multiple));
      }
      $('clear-packs').hidden=!multiple;
      $('clear-packs').disabled=!selected.length;
      $('surprise').disabled=!randomPool().length;
      $('surprise').lastChild.textContent=multiple?'Добавить случайный':'Случайный набор';
      buttons.forEach((b,index)=>{
        const i=numbers[index], pos=selected.indexOf(i);
        b.disabled=multiple && selected.length>0 && counts[i]>0 && pos<0;
        b.setAttribute('aria-pressed',String(pos>=0));
        b.dataset.order=multiple && pos>=0?pos+1:'';
      });
      const info=selected.length?(multiple?'Порядок игры · ':'Набор № ')+packNumbers(selected):'Выберите наборы по порядку';
      const compatible=topics.filter(t=>selected.every(i=>Game.supports(i,t)));
      const note=compatible.length!==topics.length?'Спецтемы доступны только в наборах 62–71 и будут сняты':
        selected.length && counts[selected[0]]?'Сыграно '+counts[selected[0]]+' из '+total:
        (!extending && counts.some(Boolean) && multiple?'Повторить можно только первый набор':'');
      $('selection').textContent=info+(note?' · '+note:'');
      $('apply-packs').disabled=!selected.length;
      $('apply-packs').textContent=(extending?'Добавить':'Готово')+(selected.length && compatible.length?' · '+questionCount(compatible.length*values.length*selected.length):'');
    }
    function select(i) {
      if(!multiple) selected=[i];
      else if(selected.includes(i)) selected=selected.filter(n=>n!==i);
      else selected.push(i);
      refresh();
    }
    if(!extending) {
      $('single').onclick=()=>{multiple=false; selected=selected.slice(0,1); refresh()};
      $('multiple').onclick=()=>{multiple=true; refresh()};
    }
    $('clear-packs').onclick=()=>{selected=[]; refresh()};
    $('surprise').onclick=()=>{
      const pool=randomPool();
      const i=pool[Math.floor(Math.random()*pool.length)];
      select(i);
      buttons[numbers.indexOf(i)].scrollIntoView({block:'nearest'});
    };
    buttons.forEach((b,index)=>b.onclick=()=>select(numbers[index]));
    $('apply-packs').onclick=()=>{
      if(extending) return continuePlaying(selected);
      if(!confirmPackChange(topics,selected)) return;
      draft.topics=topics.filter(t=>selected.every(i=>Game.supports(i,t)));
      draft.pack=selected[0];
      draft.queue=selected.slice(1);
      draft.count=selected.length;
      close();
      updateSetup();
    };
    if(extending) onDismiss=()=>results(false);
    refresh();
    if(selected.length) buttons[numbers.indexOf(selected[0])].scrollIntoView({block:'nearest'});
  }
  function setCount(n) {
    draft.count=n;
    updateSetup();
  }
  $('pack-count').onchange=e=>setCount(Number(e.target.value));
  $('fewer').onclick=()=>setCount(Number($('pack-count').value)-1);
  $('more').onclick=()=>setCount(Number($('pack-count').value)+1);
  $('packs').onclick=e=>{
    const button=e.target.closest('[data-pack]');
    if(!button) return;
    const pack=Number(button.dataset.pack);
    if(pack===draft.pack) return;
    if(!confirmPackChange(draft.topics,[pack])) return;
    draft.queue=draft.queue.map(i=>i===pack?draft.pack:i);
    draft.pack=pack;
    updateSetup();
    chime([523+(draft.pack%pageSize)*65]);
  };
  function selectTopics(topics) {
    if(topics.some(t=>t>=Game.companyId)) draft.count=1;
    const incompatible=draft.plan.filter(i=>topics.some(t=>!Game.supports(i,t)));
    if(!incompatible.length || topics.some(t=>t>=Game.companyId)) {
      draft.topics=topics;
      updateSetup();
      return;
    }
    openPanel('confirm',`
      <h2 id="heading">Не все наборы поддерживают спецтемы</h2>
      <p>Порядок игры · № ${packNumbers(draft.plan)}. В наборах № ${packNumbers(incompatible)} нет спецтем. Они доступны только в № 62–71.</p>
      <button class="primary" id="keep-packs">Оставить наборы без спецтем</button>
      <button class="secondary" id="edit-packs">Сменить наборы</button>`);
    $('keep-packs').onclick=()=>{
      close();
      draft.topics=topics.filter(t=>draft.plan.every(i=>Game.supports(i,t)));
      updateSetup();
    };
    $('edit-packs').onclick=()=>choosePacks(undefined,topics);
  }
  themeButtons.forEach((b,i)=>b.onclick=()=>{
    const chosen=new Set(draft.topics);
    if(chosen.has(i)) chosen.delete(i);
    else chosen.add(i);
    selectTopics([...chosen].sort((a,b)=>a-b));
  });
  function toggleExtra(id) {
    selectTopics(draft.topics.includes(id)?draft.topics.filter(t=>t!==id):[...draft.topics,id]);
  }
  $('add-topic').onclick=()=>editTopic();
  $('custom-themes').onclick=e=>{
    const button=e.target.closest('button');
    if(button?.dataset.edit) editTopic(Number(button.dataset.edit));
    if(button?.dataset.custom) toggleExtra(Number(button.dataset.custom));
  };
  $('mix').onclick=()=>{
    const pool=topicIds.filter(t=>Game.supports(draft.pack,t));
    const chosen=new Set();
    while(chosen.size<7) chosen.add(pool.splice(Math.floor(Math.random()*pool.length),1)[0]);
    selectTopics([...topicIds.filter(id=>chosen.has(id)),...draft.topics.filter(t=>t>=Game.companyId)]);
    chime([523,659]);
  };
  $('all').onclick=()=>selectTopics([...topicIds.filter(t=>Game.supports(draft.pack,t)),...draft.topics.filter(t=>t>=Game.companyId)]);
  $('none').onclick=()=>{draft.topics=[];updateSetup()};
  $('resume').onclick=()=>{
    showBoard();
    if(Game.state.finale) results(false);
  };
  function currentTopic(row) {
    if(row===Game.mediaId) return {topic:'Удалённая тема'};
    if(row>=Game.companyId) {
      const {topic,items}=Game.customTopic(row,true);
      return {topic,packs:{[Game.state.pack]:items}};
    }
    const data=(Game.practicing?PRACTICE:QUESTIONS)[row];
    return data.firstPack?{...data,packs:villagePacks[row]}:data;
  }
  const villagePacks=QUESTIONS.map(t=>t.firstPack && Array(t.firstPack-1).concat(t.packs));
  const topicIcon=row=>image(Game.practicing?'practice':'topic',row);
  let beforeTest;
  function switchTest() {
    if(!Game.practicing) beforeTest={draft};
    Game.switchPractice();
    showBoard();
    toast('Тест '+(Game.state.pack+1)+' из 2 · '+questionCount(Game.state.total));
    chime([659,988,1319]);
  }
  function exitTest() {
    Game.exitPractice();
    ({draft}=beforeTest);
    beforeTest=null;
    draw();
    window.scrollTo(0,0);
    toast('Тест закрыт');
  }
  $('practice').onclick=switchTest;
  $('change').onclick=()=>Game.practicing?exitTest():showSetup();
  function launch() {
    if(Game.state.tvPreferred && !audience.connected() && !connectTV()) return tvSettings();
    boardPage=0;
    showTotal=false;
    Game.start(draft.pack,draft.topics,draft.plan.slice(1),draft.players,draft.minutes);
    Phones.reset(true);
    showBoard();
    chime([523,659,784]);
  }
  function withNames(proceed) {
    if(draft && Phones.enabled() && !phonePlayers().length) return phoneSetup();
    const players=draft?.players??Game.state.players;
    const index=players.findIndex(p=>Game.defaultName(p.name));
    if(index>=0 && !Game.practicing) return editPlayers(index,proceed);
    proceed();
  }
  $('start').onclick=()=>{
    const {played,total,pack,round,rounds,finale,revealed}=Game.state;
    const inFinale=finale && finale.phase!=='done';
    if(finale?.phase==='done' || (!played.length && !revealed.length && round===1 && !inFinale) || (played.length===total && round===rounds && !inFinale)) return withNames(launch);
    openPanel('options',`
      <h2 id="heading">Начать новую игру?</h2>
      <p>${inFinale?'Финал ещё не завершён.':`В наборе ${packLabel(pack)} сыграно ${played.length} из ${total}.`} Счёт этой партии обнулится. Игроки и настройки сохранятся.</p>
      ${revealed.length?'<p>Удалятся версии ответов и отметки об ошибках в отложенных вопросах.</p>':''}
      <button id="confirm-start" class="primary">Начать новую игру</button>
      <button id="cancel" class="ghost">Отмена</button>`);
    $('confirm-start').onclick=()=>{close();withNames(launch)};
    $('cancel').onclick=close;
  };

  $('change-chooser').onclick=()=>{
    const {players,chooserId}=Game.state;
    openPanel('options chooser-picker',`
      <h2 id="heading">Кто выбирает тему?</h2>
      <div class="choices" style="--n:2">
        ${players.map(p=>`<button data-color="${p.avatar}" aria-pressed="${p.id===chooserId}">${face(p)+name(p)}${p.id===chooserId?check:''}</button>`).join('')}
      </div>`);
    modal.querySelectorAll('.choices button').forEach((button,i)=>button.onclick=()=>{
      Game.setChooser(players[i].id);
      close();
      draw();
    });
  };
  $('break').onclick=()=>{
    const {players,chooserId}=Game.state;
    const chooser=players.find(p=>p.id===chooserId);
    openPanel('options intermission',`
      <h2 id="heading">Перерыв</h2>
      <p class="break-chooser">${chooser?'Следующую тему выбирает '+escape(chooser.name):'Следующую тему выбираем вместе'}</p>
      <div class="break-scores">${players.map(p=>`<div>${face(p)+name(p)+score(p)}</div>`).join('')}</div>
      <label id="break-length">Минут на перерыв <input type="number" id="break-minutes" value="5" min="1" max="120" required></label>
      <p id="break-clock" role="timer">Продолжим через 5 минут</p>
      <button id="start-break" class="secondary">Запустить отсчёт</button>
      <button id="resume-game" class="primary">Продолжить игру</button>`);
    const minutes=$('break-minutes');
    const clock=$('break-clock');
    const showTime=seconds=>{
      clock.textContent=seconds?'Продолжим через '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):
        'Время вышло. Ждём ведущего';
      audience.clock();
    };
    minutes.oninput=()=>{
      $('start-break').disabled=!minutes.validity.valid;
      if(minutes.validity.valid) showTime(minutes.valueAsNumber*60);
    };
    $('start-break').onclick=()=>{
      const end=Date.now()+minutes.valueAsNumber*60000;
      $('break-length').hidden=$('start-break').hidden=true;
      const tickBreak=()=>{
        const remaining=Math.max(0,Math.ceil((end-Date.now())/1000));
        showTime(remaining);
        if(!remaining) clearInterval(timerId);
      };
      timerId=setInterval(tickBreak,1000);
      tickBreak();
    };
    $('resume-game').onclick=close;
    if(Phones.enabled()) Phones.show('break');
  };
  function boardPages(topics) {
    const count=Math.ceil(topics.length/8);
    return Array.from({length:count},(_,i)=>topics.slice(Math.floor(i*topics.length/count),Math.floor((i+1)*topics.length/count)));
  }
  let boardPage=0, showTotal=false, roundNoteTimer;
  function showDeferred(early=false) {
    const {players,retired,revealed}=Game.state;
    openPanel('options',`
      <h2 id="heading">Ждут зачёта · ${revealed.length}</h2>
      ${revealed.map(key=>{
        const {chooserId,price}=Game.pending(key);
        const who=[...players,...retired].find(p=>p.id===chooserId);
        return `<button class="secondary" data-deferred="${key}">${escape(currentTopic(splitKey(key)[0]).topic)} · ${price??Game.questionRules(key).value} · ${escape(who?.name??'Общий выбор')}</button>`;
      }).join('')}
      ${early?'<button id="skip-deferred" class="ghost">Пропустить эти вопросы и перейти к финалу</button>':''}`);
    modal.querySelectorAll('[data-deferred]').forEach(b=>b.onclick=()=>question(b.dataset.deferred));
    if(early) $('skip-deferred').onclick=()=>startEarly(true);
  }
  $('deferred').onclick=()=>showDeferred();
  $('board-size').onclick=()=>{
    Game.settings({largeBoard:!Game.state.largeBoard});
    boardPage=0;
    draw();
  };
  $('board-prev').onclick=()=>{boardPage--;draw()};
  $('board-next').onclick=()=>{boardPage++;draw()};
  $('total-score').onclick=()=>{showTotal=!showTotal;draw()};
  function draw() {
    syncTV();
    const {players,played,history,sound,seconds,topics,total,pack,round,rounds,ordered,blitz,chooserId,surprises,finale,revealed}=Game.state;
    const blocked=Game.blockedTopic;
    document.body.classList.toggle('quiet',!Game.state.effects);
    $('surprise-menu').setAttribute('aria-pressed',String(surprises));
    label($('surprise-menu'),surprises?'Сюрпризы включены':'Сюрпризы');
    updateMusic();
    $('sound').innerHTML=icon(sound?'sound':'mute');
    label($('sound'),sound?'Выключить звук':'Включить звук');
    $('playfield').hidden=$('change').hidden=!!draft;
    $('setup').hidden=!draft;
    $('board-powers').hidden=!Game.state.powers;
    if(draft) {
      if(Phones.enabled()) Phones.show('wait');
      return updateSetup();
    }
    const large=topics.length>7 && Game.state.largeBoard;
    const groups=boardPages(topics);
    const pages=groups.length;
    boardPage=Math.min(boardPage,pages-1);
    $('board-size').hidden=topics.length<=7;
    $('board-size').textContent=large?'Всё поле':'Крупно';
    $('board-prev').hidden=$('board-next').hidden=$('board-page').hidden=!large;
    $('board-prev').disabled=!boardPage;
    $('board-next').disabled=boardPage===pages-1;
    const pageTopics=groups[boardPage];
    $('board-page').textContent=(boardPage+1)+' / '+pages+' · Осталось '+(pageTopics.length*values.length-played.filter(key=>pageTopics.includes(splitKey(key)[0])).length);
    $('deferred').hidden=!revealed.length || !!finale;
    $('deferred').textContent='Ждут зачёта · '+revealed.length;
    $('score-type').textContent=showTotal?'Общий счёт':'За раунд';
    $('total-score').textContent=showTotal?'За раунд':'Общий счёт';
    $('total-score').hidden=round===1;
    const progress=rounds>1?'<small>Раунд '+round+' из '+rounds+'</small>':'';
    $('change').innerHTML=Game.practicing?icon('back')+'Тест '+(pack+1):gift(pack)+'<span>Набор '+(pack+1)+'<span class="pack-suffix">'+packSuffix(pack)+'</span>'+progress+'</span>';
    label($('change'),Game.practicing?'Выйти из теста':'Сменить темы и набор вопросов. Сейчас набор '+packLabel(pack)+', раунд '+round+' из '+rounds);
    const chooser=!finale && played.length<total && players.find(p=>p.id===chooserId);
    $('break').hidden=!!finale || played.length===total;
    const forecast=Game.forecast;
    $('forecast').hidden=!forecast || played.length===total;
    if(forecast) {
      const {measured,minutes,remaining,estimate}=forecast;
      $('forecast').textContent=(measured?'По темпу':'Прогноз')+' · '+estimate+' из '+minutes+' мин · осталось около '+remaining+' мин';
    }
    $('turn').hidden=!chooser;
    if(chooser) {
      const instruction=Game.state.tutorial && !played.length && round===1?'назовите':'выберите';
      const reason=Game.chooserReason;
      $('chooser').innerHTML=face(chooser)+'<span><strong>'+escape(chooser.name)+'</strong>, '+instruction+' тему и цену'+(reason?'<small>'+reason+'</small>':'')+'</span>';
      $('change-chooser').hidden=players.length===1;
    }
    const board=$('board');
    board.replaceChildren();
    const visibleTopics=large?pageTopics:topics;
    board.style.setProperty('--rows',visibleTopics.length);
    const half=Math.ceil(visibleTopics.length/2);
    board.style.setProperty('--half',half);
    $('playfield').classList.toggle('dense',topics.length>4);
    $('playfield').classList.toggle('many-topics',visibleTopics.length>19);
    topics.forEach(r=>{
      const {topic}=currentTopic(r);
      let unlocked=true;
      const cells=values.map((v,c)=>{
        const key=r+'-'+c;
        const b=document.createElement('button');
        b.textContent=v;
        b.className='cell';
        b.dataset.key=key;
        const done=played.includes(key);
        const locked=!done && (!!finale || (!revealed.includes(key) && (blocked===r || (ordered && !unlocked))));
        if(!done) unlocked=false;
        b.disabled=done || locked;
        if(locked) {
          b.classList.add('locked');
          b.insertAdjacentHTML('beforeend',icon('lock'));
        }
        const reason=finale?'Идёт финал':blocked===r?'Смените тему на один ход':'Сначала сыграйте более дешёвые вопросы';
        if(locked) b.title=reason;
        if(!finale && revealed.includes(key)) {
          b.classList.add('pending');
          b.title='Ответ открыт · выберите результат';
        }
        b.setAttribute('aria-label',topic+', '+v+(done?', сыграно':locked?', '+reason:''));
        b.onclick=()=>question(key);
        return b;
      });
      const first=cells.find(b=>!b.disabled);
      const b=document.createElement('button');
      b.className='topic';
      b.innerHTML=topicIcon(r)+'<span class="topic-title">'+escape(topic)+'</span>';
      if(r>=Game.companyId) {
        b.classList.add('custom-title');
        b.title=topic;
      }
      b.disabled=!first;
      if(first) b.title='Открыть вопрос · '+topic+' за '+first.textContent;
      else if(blocked===r) b.title='Смените тему на один ход';
      if(first) {
        b.dataset.price='▶ '+first.textContent;
        b.setAttribute('aria-label',b.title);
      }
      b.onclick=()=>first?.click();
      // На низком широком экране две половины поля стоят рядом.
      const index=visibleTopics.indexOf(r);
      const offset=index<half?0:values.length+1;
      [b,...cells].forEach((button,column)=>{
        button.hidden=index<0;
        if(button.hidden) return;
        button.style.setProperty('--line',index%half+1);
        button.style.setProperty('--column',offset+column+1);
      });
      board.append(b,...cells);
    });
    if(Phones.enabled() && !modal.open) Phones.show('wait');
    drawScores($('scores'),players,surprises,chooser);
    [...$('scores').children].forEach((el,i)=>el.onclick=()=>editPlayers(i));
    $('time').innerHTML=icon('time')+(blitz?'Блиц · 10 с':seconds?seconds+' с':'Выкл.')+icon('down');
    label($('time'),blitz?'Блиц, 10 секунд':seconds?'Таймер на '+seconds+' секунд':'Таймер выключен');
    $('undo').disabled=!history.length || !!finale;
    $('random').innerHTML=finale || played.length===total?icon('star')+(finale && finale.phase!=='done'?'Продолжить финал':round<rounds?'Итоги раунда':'Итоги игры'):icon('shuffle')+'Случайный вопрос';
  }
  function drawScores(scores,players,surprises,chooser) {
    scores.style.setProperty('--players',players.length);
    scores.style.setProperty('--cols',players.length>4?Math.ceil(players.length/2):players.length);
    scores.classList.toggle('compact',players.length>4);
    scores.classList.toggle('four',players.length===4 || players.length>6);
    const streaks=Game.state.effects?Game.streaks:new Map();
    const powerBadge=p=>{
      if(!Game.state.powers) return '';
      const count=Game.powerCount(p.id);
      const left=count?Game.remaining(p.id):[];
      const label=count?'Осталось '+count+' · '+left.map(key=>abilities[key][1]).join(', '):'Все применения потрачены';
      return `<span class="ability-count" title="${label}" aria-label="${label}">⚡${count}${left.map(key=>'<span aria-hidden="true">'+abilities[key][0]+'</span>').join('')}</span>`;
    };
    const protection=p=>surprises && p.shields ? '<span class="protection" aria-label="Защита от штрафа">☃'+(p.shields>1?' ×'+p.shields:'')+'</span>' : '';
    scores.innerHTML=players.map(p=>`<button class="player${streaks.get(p.id)>=3?' streak':''}" data-color="${p.avatar}" ${p===chooser?'aria-current="true"':''} title="Изменить игрока — ${escape(p.name)}">${face(p)+name(p)+score(p,showTotal?p.score:p.roundScore)+(!showTotal && !$('round-note').hidden?'<small>Всего '+p.score+'</small>':'')+protection(p)+powerBadge(p)}</button>`).join('');
  }
  $('sound').onclick=()=>{
    Game.settings({sound:!Game.state.sound});
    draw();
    chime([660,880]);
  };
  const fs=$('fullscreen');
  fs.hidden=!document.fullscreenEnabled;
  fs.onclick=async()=>{
    try {
      if(document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { toast('Браузер заблокировал полноэкранный режим') }
  };
  document.onfullscreenchange=()=>{
    fs.innerHTML=icon(document.fullscreenElement?'shrink':'expand');
    label(fs,document.fullscreenElement?'Выйти из полноэкранного режима':'На весь экран');
  };
  document.onfullscreenchange();
  $('random').onclick=()=>{
    const available=document.querySelectorAll('.cell:enabled:not(.pending)');
    if(!available.length && document.querySelector('.cell.pending:enabled')) return document.querySelector('.cell.pending:enabled').click();
    if(!available.length) return results();
    const selected=available[Math.floor(Math.random()*available.length)];
    draw();
    question(selected.dataset.key);
  };
  $('undo').onclick=()=>{
    const {key}=Game.state.history.at(-1);
    const [row,col]=splitKey(key);
    const before=leader(Game.state.players);
    Game.undo();
    draw();
    toast(leaderChange(before)||'Ход отменён · '+currentTopic(row).topic+' за '+values[col]);
  };
  $('players').onclick=()=>editPlayers();
  $('time').onclick=()=>timerSettings();
  $('settings').onclick=()=>settings();
  $('surprise-menu').onclick=()=>surpriseSettings();
  const surpriseInfo = {
    double:['Щедрый Дед Мороз','Стоимость вопроса удваивается.'],
    cat:['Кот в мешке','Передайте вопрос сопернику. Ответить сможет только он.'],
    freeze:['Заморозка','Выберите соперника, который пропустит вопрос.'],
    auction:['Аукцион','Отвечает тот, кто поставит больше всех. Он выиграет или потеряет свою ставку.'],
    union:['Новогодний союз','Выберите напарника. Напарник — один из отстающих. Отвечаете только вы двое. Если один угадает, очки получат оба.'],
    risk:['Всё или ничего','Можно ответить в одиночку за тройную награду. При неудаче вы потеряете двойную стоимость вопроса.'],
    shield:['Снеговик-защитник','Тот, кто выбрал вопрос, получает защиту от одного штрафа. Она действует уже на этом ходу. В запасе не больше двух защит.']
  };
  function surpriseSettings(fromSettings=false) {
    const {surprises,frequency,players}=Game.state;
    openPanel('options surprises',`
      <div class="parcel">${gift(0)}</div>
      <h2 id="heading">Сюрпризы</h2>
      <label class="rule"><span>Подарки под вопросами<small>Особые правила откроются до запуска таймера.</small></span>
        <input type="checkbox" role="switch" id="surprises" ${surprises?'checked':''}></label>
      <h3 id="frequency-title">Шанс найти подарок</h3>
      <div class="durations chances" role="group" aria-labelledby="frequency-title">
        ${Game.frequencies.map(n=>`<button class="secondary" data-chance="${n}" aria-pressed="${n===frequency}">${n}%</button>`).join('')}
      </div>
      <p>Шанс меняется только для новых ячеек. Уже открытые подарки сохраняются.</p>
      <details class="instructions"><summary>Что может выпасть?</summary>
        ${Object.values(surpriseInfo).map(([title,desc])=>`<p><b>${title}</b><br>${desc}</p>`).join('')}
      </details>
      ${players.length===1?'<p>Для одного игрока доступны Дед Мороз, Снеговик и «Всё или ничего».</p>':''}
      <button class="primary" id="gifts-done">${fromSettings?icon('back')+'К настройкам':'Готово'}</button>`);
    const buttons=modal.querySelectorAll('[data-chance]');
    function refresh() {
      for(const b of buttons) {
        b.disabled=!$('surprises').checked;
        b.setAttribute('aria-pressed',String(Number(b.dataset.chance)===Game.state.frequency));
      }
    }
    $('surprises').onchange=e=>{
      Game.settings({surprises:e.target.checked});
      refresh();
      draw();
    };
    for(const b of buttons) b.onclick=()=>{
      Game.settings({frequency:Number(b.dataset.chance)});
      refresh();
    };
    $('gifts-done').onclick=fromSettings?settings:close;
    refresh();
  }

  function giftNote(rules,includeTitle=true) {
    const {type,ownerId,targetId,responders,risk}=rules;
    if(!type) return '';
    const {players,retired}=Game.state;
    const who=id=>escape([...players,...retired].find(p=>p.id===id)?.name??'Выбыл');
    let note='';
    if(type==='cat' || type==='auction') note='отвечает '+who(responders[0]);
    if(type==='freeze') note='пропускает '+who(targetId);
    if(type==='union') note=responders.map(who).join(' и ')+' · по '+rules.value;
    if(type==='shield') note='защита для '+who(ownerId);
    if(type==='risk') note=risk?'рискует '+who(ownerId):'обычный вопрос';
    if(!includeTitle) return note?`<p>${note}</p>`:'';
    return `<div class="gift-note">${surpriseInfo[type][0]}${note?' · '+note:''}</div>`;
  }

  function question(key) {
    const page=boardPages(Game.state.topics).findIndex(group=>group.includes(splitKey(key)[0]));
    if(Game.state.largeBoard && page>=0 && boardPage!==page) {
      boardPage=page;
      draw();
    }
    turnStarted=performance.now();
    if(Phones.enabled()) Phones.show('wait');
    const pending=Game.pending(key);
    if(pending) return askQuestion(key,Game.questionRules(key),pending);
    const event=Game.openCell(key);
    if(!event) return askQuestion(key,Game.questionRules(key));
    const {type,decided}=event;
    const {players,chooserId,penalties}=Game.state;
    const [row,col]=splitKey(key), base=values[col];
    const [title,desc]=surpriseInfo[type];
    const choice={};
    const owner=players.find(p=>p.id===chooserId) || (players.length===1?players[0]:null);
    const show=()=>askQuestion(key,Game.questionRules(key,choice));
    const rules=decided?Game.questionRules(key):null;
    const intro=rules ? giftNote(rules,false) : `<p>${desc}</p>`;
    openPanel('options event',`
      <div class="parcel">${gift(col)}</div>
      <div class="unwrapped">
        <h2 id="heading">${title}</h2>
        <div class="gift-price">${escape(currentTopic(row).topic)} ${icon('star')}${base}</div>
        ${intro}
        <div id="gift-action"></div>
      </div>`);
    chime([523,659,784,1047]);
    const action=$('gift-action');
    function ready(text='Открыть вопрос') {
      action.innerHTML=`<button id="open-question" class="primary">${text}</button>`;
      $('open-question').onclick=show;
    }
    function pick(prompt,list,select) {
      action.innerHTML=`<h3>${prompt}</h3>
        <div class="choices" style="--n:${Math.min(2,list.length)}">
          ${list.map(p=>`<button data-color="${p.avatar}">${face(p)+name(p)}</button>`).join('')}
        </div>`;
      action.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>select(list[i]));
    }
    function withOwner(player) {
      choice.ownerId=player.id;
      const who=escape(player.name);
      if(type==='shield') return ready(player.shields>=2?'Уже две защиты · открыть вопрос':'Получить защиту · '+who);
      if(type==='risk') {
        action.innerHTML=`<h3>${who} · выигрыш +${base*3}, штраф −${base*2}</h3>
          <p>${player.shields?'Снеговик отменит штраф.':'Штраф действует и при выключенных общих штрафах.'} Пропуск считается ошибкой.</p>
          <button class="primary" id="risk-yes">Рискнуть</button>
          <button class="ghost" id="risk-no">Обычный вопрос за ${base}</button>`;
        $('risk-yes').onclick=()=>{choice.risk=true;show()};
        $('risk-no').onclick=()=>{choice.risk=false;show()};
        return;
      }
      const prompts={cat:'кому передаёте вопрос?',freeze:'кого заморозить?',union:'кто ваш напарник?'};
      const others=players.filter(p=>p!==player);
      const least=Math.min(...others.map(p=>p.roundScore));
      pick(who+', '+prompts[type],others.filter(p=>type!=='union' || p.roundScore===least),target=>{
        choice.targetId=target.id;
        show();
      });
    }
    if(decided) return ready('Открыть вопрос за '+rules.value);
    if(type==='double') return ready('Играть за '+base*2+(penalties?' · ошибка −'+base*2:''));
    if(type==='auction') {
      action.innerHTML=`<form id="bids">
        <p>Ставьте до полной суммы своих очков с шагом 100. При нуле или минусе можно поставить 100. Пустое поле — пас. Если все пасуют, вопрос обычный. При равенстве решает жребий. Ошибка или пропуск стоят всей ставки даже при выключенных штрафах.</p>
        ${players.map(p=>`<label>${face(p)}<span class="bid-info">${name(p)}<span class="bid-score">Счёт ${p.roundScore.toLocaleString('ru-RU')}</span><span>Ставка до ${Game.bidLimit(p)}</span></span>${p.shields?'<span title="Снеговик отменит штраф">☃</span>':''}<input type="number" inputmode="numeric" min="0" max="${Game.bidLimit(p)}" step="100" placeholder="Пас"></label>`).join('')}
        <p id="bid-error" role="alert"></p>
        <button class="primary">Завершить торги</button>
      </form>`;
      syncTV();
      $('bids').onsubmit=e=>{
        e.preventDefault();
        choice.bids=Array.from($('bids').querySelectorAll('input'),input=>Number(input.value));
        const high=Math.max(...choice.bids);
        const tied=players.map((p,i)=>i).filter(i=>choice.bids[i]===high);
        if(high && tied.length>1) {
          const winner=tied[Math.floor(Math.random()*tied.length)];
          for(const i of tied) if(i!==winner) choice.bids[i]=0;
          Game.questionRules(key,choice);
          action.innerHTML='<h3>По жребию отвечает '+escape(players[winner].name)+' · '+high+'</h3><button class="primary" id="open-question">Открыть вопрос</button>';
          $('open-question').onclick=show;
          syncTV();
          return;
        }
        try { show() } catch(err) { $('bid-error').textContent=err.message }
      };
      return;
    }
    if(owner) withOwner(owner);
    else pick('Кто выбрал вопрос?',players,withOwner);
  }

  let timerId, active, onDismiss;
  const closeButton = '<button class="tool close" id="close" aria-label="Закрыть">'+icon('close')+'</button>';
  function openPanel(kind,content) {
    syncTV();
    clearTimeout(toastId);
    $('toast').classList.remove('show');
    modal.className=kind;
    modal.innerHTML=content+closeButton;
    onDismiss=close;
    $('close').onclick=()=>onDismiss();
    if (!modal.open) modal.showModal();
    modal.scrollTop=0;
    $('heading').tabIndex=-1;
    $('heading').focus({preventScroll:true});
  }
  function clickedBackdrop(e) {
    if(e.target!==e.currentTarget) return false;
    const rect=e.currentTarget.getBoundingClientRect();
    return e.clientX<rect.left || e.clientX>rect.right || e.clientY<rect.top || e.clientY>rect.bottom;
  }
  function addQuestionButton(item) {
    $('close').insertAdjacentHTML('beforebegin',`
      <button class="tool repeat-question" aria-label="Повторить вопрос" title="Повторить вопрос" aria-haspopup="dialog">?</button>`);
    modal.querySelector('.repeat-question').onclick=()=>{
      const popup=document.createElement('dialog');
      popup.className='question-popup';
      popup.setAttribute('aria-labelledby','original-question');
      popup.innerHTML=`
        <h2 id="original-question">${escape(questionHeading(item))}</h2>
        ${media(item)}
        <button class="tool close" aria-label="Закрыть вопрос">${icon('close')}</button>`;
      popup.querySelector('.close').onclick=()=>popup.close();
      popup.onclick=e=>{if(clickedBackdrop(e)) popup.close()};
      popup.onclose=()=>{
        popup.querySelector('video')?.pause();
        stopClip();
        popup.remove();
      };
      modal.append(popup);
      setupMedia(item,popup);
      popup.showModal();
    };
  }
  function close() {
    const refreshBoard=active?.revealed && !active.turn;
    clearInterval(timerId);
    modal.querySelector('video')?.pause();
    stopClip();
    active=null;
    modal.close();
    if((Phones.enabled() || refreshBoard) && !draft) draw();
    else Phones.show('wait');
    syncTV();
  }
  modal.oncancel=e=>{e.preventDefault(); if(!resumeTV) onDismiss()};
  modal.onclick=e=>{if(clickedBackdrop(e)) onDismiss()};
  if(Game.state.started) {
    draw();
    if(Game.state.finale || Game.state.played.length===Game.state.total) results();
  } else showSetup();
  if(Phones.link && location.hash==='#phones' && !modal.open) phoneSetup();

  function privateAnswer(item) {
    const live=audience.connected();
    if(!live && !Phones.enabled() && !tvLost) return '';
    const answer=`
      <strong>${escape(item.a)}</strong>
      ${item.aliases?.length?'<div>'+item.aliases.map(escape).join(' · ')+'</div>':''}
    `;
    if(!live && !tvLost) return `<details class="private-answer"><summary>Посмотреть ответ ведущему · Экран отключён</summary>${answer}</details>`;
    return `<aside class="private-answer">
      <small>${icon('lock')}Только ведущему · <span id="tv-status">${live?'На ТВ вопрос':'Экран отключён'}</span></small>
      <div id="host-secret" ${live?'':'hidden'}>${answer}</div>
      <button id="reconnect" class="secondary" ${live?'hidden':''}>Вернуть телевизор</button>
      <button id="use-shared" class="secondary" ${live?'hidden':''}>Играть на общем экране</button>
    </aside>`;
  }
  function enableReconnect(item) {
    if($('use-shared')) $('use-shared').onclick=()=>{
      useSharedScreen();
      const aside=modal.querySelector('.private-answer');
      aside.outerHTML=privateAnswer(active?.item??item);
      if(active) {
        modal.classList.remove('disconnected');
        updatePowers();
        if(active.first && active.clues.has(active.first)) Phones.hint(active.clues.get(active.first));
      }
    };
    if($('reconnect')) $('reconnect').onclick=()=>{
      if(!connectTV()) $('reconnect').textContent=tvHelp;
    };
  }
  function rulingAmounts(p) {
    const {rules,actions,value}=active;
    const gain=actions.some(a=>a.id===p.id && a.power==='double')?value*2:value;
    const partner=rules.type==='union' && active.players.find(other=>other.id!==p.id);
    const protectedPlayer=actions.some(a=>a.id===p.id && a.power==='immune') ||
      p.shields && Game.state.surprises || rules.type==='shield' && rules.ownerId===p.id;
    const loss=protectedPlayer?0:rules.penalty;
    return {
      gain:'+'+gain+(partner?' · '+partner.name+' +'+value:''),
      loss:loss?'−'+loss:protectedPlayer?'0 · защита':'0'
    };
  }
  function hostRulings(singleAttempt,review=false) {
    const {players,misses,rules,guesses}=active;
    const panel=$('host-rulings');
    const phones=Phones.enabled();
    function refresh() {
      const preview=Game.previewMisses(rules,misses,active.actions);
      const locked=singleAttempt && misses.size>0;
      const eligible=Game.eligibleWinners(active);
      panel.innerHTML=players.map(p=>{
        const current=preview.find(row=>row.id===p.id)??p;
        const missed=misses.has(p.id);
        const waiting=active.exclusive && p.id!==active.exclusive;
        const blocked=active.reading || waiting;
        const canMarkError=!blocked && !locked && (review || !phones || active.first===p.id);
        const {loss,gain}=rulingAmounts(p);
        const guess=guesses.get(p.id);
        const result=guess?'<small>'+(Game.matchesAnswer(active.item,guess)?'✓ ':'')+escape(guess)+'</small>':'';
        const select=!review && !phones;
        const power=select && !blocked ? availablePower(p.id) : null;
        const player=select ? `<button class="ruling-name" title="Выбрать отвечающего" aria-pressed="${active.first===p.id}"
          ${blocked || missed || locked?'disabled':''}>${name(p)}
          ${power?`<small>⚡ ${abilities[power][1]}</small>`:''}</button>` :
          `<span class="ruling-name">${name(p)+result}</span>`;
        return `<div class="ruling ${active.first===p.id?'buzzed':''}" ${p.id===active.chooserId?'aria-current="true"':''}>
          ${face(p)}${player}${score(current,current.roundScore)}
          <button class="wrong" aria-pressed="${missed}" ${!canMarkError && !missed?'disabled':''}>${missed?'Снять ошибку':'Ошибка '+loss}</button>
          <button class="right" ${blocked || !eligible.includes(p)?'disabled':''}>${review?'Засчитать':'Верно'} ${escape(gain)}</button>
        </div>`;
      }).join('');
      [...panel.children].forEach((row,i)=>{
        const p=players[i];
        if(!review && !phones) {
          const select=row.querySelector('.ruling-name');
          select.onclick=event=>{
            active.first=p.id;
            active.updateBuzz();
            refresh();
            const card=$('powers-panel')?.querySelector('button');
            if(card) card.focus();
            else if(!event.detail) panel.children[i].querySelector('.right').focus();
          };
        }
        row.querySelector('.right').onclick=()=>review?finish(p):reveal(p);
        row.querySelector('.wrong').onclick=()=>{
          if(misses.has(p.id)) misses.delete(p.id);
          else {
            misses.add(p.id);
            flash(false);
            if(active.exclusive) releaseSeat();
          }
          if(!review) active.updateBuzz?.();
          refresh();
          syncTV();
        };
      });
      if(review) Game.remember(active.key,misses,guesses,active.autoCheck,active.actions,active.value);
      const info=$('attempt-info');
      if(info) info.textContent=locked?'Общая попытка использована. Снимите ошибку, чтобы вернуть выбор.':
        misses.size && !review && misses.size<players.length?'Остальные могут отвечать.':
        review && active.autoCheck?'✓ — точное совпадение. Можно пересмотреть ошибку.':'';
      const current=players.find(p=>p.id===active.first);
      if($('quick-ruling')) {
        const row=panel.children[players.indexOf(current)];
        const quick=$('quick-ruling');
        quick.hidden=!row || active.reading;
        if(row) {
          const {gain,loss}=rulingAmounts(current);
          const power=currentPower(current.id);
          $('quick-name').textContent=current.name+' отвечает'+(power?' · '+powerLabel(power):'');
          $('quick-wrong').textContent='Ошибка '+loss;
          $('quick-right').textContent='Верно '+gain;
          $('quick-wrong').onclick=()=>row.querySelector('.wrong').click();
          $('quick-right').onclick=()=>row.querySelector('.right').click();
        }
      }
    }
    active.refresh=refresh;
    refresh();
  }
  function questionItem(key,actions=[]) {
    const [row,col]=splitKey(key);
    const pack=actions.find(a=>a.power==='swap')?.pack??Game.state.pack;
    return currentTopic(row).packs[pack][col];
  }
  function stopClip() {
    if(!playingClip) return;
    playingClip.pause();
    playingClip=null;
    playMusic();
  }
  function asset(file) {
    return window.QUIZ_ASSETS?.['assets/'+file] || 'assets/'+file;
  }
  function filmQuote(item) {
    return '<blockquote class="film-quote">«'+escape(item.quote)+'»</blockquote>';
  }
  // В истории и старых сборках полная формулировка включает цепочку эмодзи.
  // В игровом окне она уже выводится крупно отдельной строкой.
  function questionHeading({q,emoji}) {
    const suffix=' · '+emoji;
    return emoji && q.endsWith(suffix)?q.slice(0,-suffix.length):q;
  }

  function media(item,answer=false) {
    if(item.quote) return filmQuote(item);
    if(item.emoji) return '<div class="emoji-clue">'+escape(item.emoji)+'</div>';
    if(item.video && !answer) {
      return `<div class="clue"><video muted playsinline preload="auto" src="${asset(item.video)}"></video>
        ${item.hideTitle?'<span class="film-label" aria-hidden="true">🍿</span>':''}</div>
        <button id="watch" class="secondary">▶ ${item.hideTitle?'Смотреть 10 секунд':'Смотреть видео'}</button>`;
    }
    if(item.audio) return answer?'':'<button id="listen" class="secondary">▶ Послушать фрагмент</button>';
    if(item.tile!==undefined) {
      const position=(item.tile%4)*100/3+'% '+Math.floor(item.tile/4)*50+'%';
      return `<div class="clue mask-pair">
        <div class="mask-picture" role="img" aria-label="Рисунок" style="background-image:url('${asset(item.picture)}');background-position:${position}"></div>
        ${answer?'<img alt="Исходное фото" src="'+asset(item.after)+'">':''}
      </div>`;
    }
    if(item.cropSide && !answer) {
      return `<div class="clue meme ${item.cropSide}"><img alt="Фрагмент мема" src="${asset(item.picture)}"></div>`;
    }
    if(item.zoom && !answer) {
      return `<div class="clue zoom"><img alt="Фрагмент фотографии" src="${asset(item.picture)}" style="transform-origin:${item.focus??'50% 50%'};transform:scale(${item.zoom})"></div>
        <button id="zoom-out" class="secondary">Отдалить</button>`;
    }
    const file=answer && item.after ? item.after : item.picture;
    if(!file && !item.photo) return '';
    const src=item.photo || asset(file);
    return `<div class="clue ${item.crop && !answer?'crop':''}"><img alt="Иллюстрация к вопросу" src="${src}"></div>`;
  }
  function setupMedia(item,root=modal) {
    const zoom=root.querySelector('#zoom-out');
    const watch=root.querySelector('#watch');
    const listen=root.querySelector('#listen');
    if(zoom){
      const photo=root.querySelector('.zoom img');
      let step=0;
      zoom.onclick=()=>{
        step++;
        photo.style.transform='scale('+Math.max(1,item.zoom/(2**step))+')';
        zoom.disabled=2**step>=item.zoom;
        syncTV();
      };
    }
    if(watch) {
      const video=root.querySelector('video');
      watch.onclick=()=>{
        video.currentTime=0;
        video.play().catch(()=>toast('Видео недоступно'));
        syncTV();
      };
    }
    if(listen) listen.onclick=()=>{
      stopClip();
      music.pause();
      const clip=playingClip=new Audio(asset(item.audio));
      clip.onended=()=>{if(playingClip===clip) stopClip()};
      clip.play().catch(()=>{if(playingClip===clip) {stopClip(); toast('Не удалось воспроизвести запись')}});
    };
  }
  function availablePower(id) {
    const {actions,misses,rules,singleAttempt,failed}=active;
    if(!Game.state.powers || !id || misses.has(id) || failed.has(id) ||
        (singleAttempt && misses.size) || actions.some(a=>a.id===id)) return;
    const power=Game.remaining(id)[0];
    if(power==='immune' && !rules.penalty) return;
    return power;
  }
  function currentPower(id) {
    return active.actions.find(a=>a.id===id)?.power??availablePower(id);
  }
  function powerLabel(power) {
    const [icon,title]=abilities[power];
    return icon+' '+title;
  }
  function usePower(id) {
    if(!active || tvLost || active.revealed || id!==active.first) return;
    const power=availablePower(id);
    if(!power) return;
    const clue=clueFor(power,active.item.a);
    active.actions.push({id,power});
    active.clues.set(id,clue);
    Game.remember(active.key,[],[],active.autoCheck,active.actions,active.value,active.clues);
    if(Phones.enabled()) {
      Phones.hint(clue);
      const player=active.players.find(p=>p.id===id);
      const notice=document.createElement('div');
      notice.className='power-announcement';
      notice.setAttribute('role','status');
      notice.innerHTML=`
        <div class="choice-player">${face(player)}<b>${escape(player.name)}</b></div>
        <span>Активирует суперспособность</span>
        <strong>${powerLabel(power)}</strong>`;
      modal.append(notice);
      setTimeout(()=>{
        if(!notice.isConnected) return;
        notice.remove();
        syncTV();
      },3000);
    }
    if($('mark-error')) active.updateBuzz();
    else updatePowers();
    active.refresh?.();
    syncTV();
  }
  function updatePowers() {
    const panel=$('powers-panel');
    if(!panel) return;
    const {first,actions,misses,failed}=active;
    panel.replaceChildren();
    if(tvLost || active.reading || !first || misses.has(first) || failed.has(first)) return;
    const power=currentPower(first);
    if(!power) return;
    const used=actions.some(a=>a.id===first);
    if(Phones.enabled()) {
      panel.innerHTML=`<p class="power-result sent">
        <span>${powerLabel(power)}</span><b>${used?'На телефоне':'⚡ '+Game.powerCount(first)}</b>
      </p>`;
    } else if(used) {
      const result=escape(active.clues.get(first)).replace(/•+/g,'<i>$&</i>');
      panel.innerHTML=`<p class="power-result"><span>${powerLabel(power)}</span><b>${result}</b></p>`;
    } else {
      panel.innerHTML=`<button class="secondary power-card" data-power="${power}">
        ${powerCard(power)}<span class="power-left" title="Осталось применений">⚡ ${Game.powerCount(first)}</span>
      </button>`;
      panel.querySelector('button').onclick=()=>usePower(first);
    }
  }
  function openBuzz() {
    if(!Phones.enabled() || active.revealed) return;
    modal.querySelector('.power-announcement')?.remove();
    if(active.reading) return Phones.show('reading');
    const {players,misses,singleAttempt,exclusive,rules}=active;
    const eligible=players.filter(p=>!misses.has(p.id) && !(singleAttempt && misses.size) && (!exclusive || p.id===exclusive)).map(p=>p.id);
    const reasons=Game.state.players.map(p=>({id:p.id,text:misses.has(p.id)?'Вы уже отвечали':
      singleAttempt && misses.size?'Общая попытка использована':
      rules.type==='freeze' && rules.targetId===p.id?'Заморозка на один вопрос':
      !rules.responders.includes(p.id)?'В этом вопросе отвечают другие игроки':
      exclusive && p.id!==exclusive?'Сначала отвечает '+players.find(player=>player.id===exclusive).name:''}));
    const assigned=rules.type && players.length===1 ? players[0].id : undefined;
    if(assigned && eligible.includes(assigned)) active.first=assigned;
    const offers=eligible.flatMap(id=>{
      const power=currentPower(id);
      if(!power) return [];
      const [icon,title,effect]=abilities[power];
      return [{id,icon,title,effect,count:Game.powerCount(id)}];
    });
    Phones.show('buzz',{details:{reasons,exclusive:!!exclusive,tutorial:Game.state.tutorial && !Game.journal.length},eligible,assigned,offers,clue:tvLost?undefined:active.clues.get(assigned),onBuzz:id=>{
      if(!active || active.first || active.revealed || !eligible.includes(id)) return;
      active.first=id;
      if(!tvLost && active.clues.has(id)) Phones.hint(active.clues.get(id));
      active.updateBuzz();
      active.refresh();
      chime([784,1046]);
    },onUpdate:result=>{
      if(result?.passed && active?.exclusive) return releaseSeat();
      if(result?.powerId) usePower(result.powerId);
    }});
  }
  function releaseSeat() {
    if(!active?.exclusive) return;
    active.exclusive=null;
    if(!active.running) clearInterval(timerId);
    active.first=null;
    active.updateBuzz?.();
    active.refresh?.();
    active.select?.(null);
    if($('pass-seat')) $('pass-seat').hidden=true;
    if($('seat-time')) $('seat-time').textContent='Можно отвечать всем';
    if($('reveal')) $('reveal').disabled=false;
    syncTV();
  }
  function startAnswering() {
    active.reading=false;
    if($('start-answers')) $('start-answers').hidden=true;
    $('pause').classList.remove('reading');
    $('pause').onclick=toggleClock;
    if($('restart')) $('restart').disabled=false;
    if($('pass-seat')) $('pass-seat').hidden=!active.exclusive;
    if($('reveal')) $('reveal').disabled=false;
    if($('manual-review')) $('manual-review').disabled=false;
    if(active.exclusive) active.seatEnd=performance.now()+10000;
    if(active.seconds) startClock();
    else if(active.exclusive) {timerId=setInterval(tick,100);tick()}
    if(!$('miss-label')) active.updateBuzz?.();
    active.refresh?.();
    if(active.select) active.select(active.players.find(p=>p.id===active.first));
    syncTV();
  }
  function askQuestion(key,rules,pending) {
    const {seconds:duration,blitz,singleAttempt:currentAttempt,autoCheck:checkOnOneScreen,chooserId:currentChooser,surprises,players:current,retired}=Game.state;
    const chooserId=pending ? pending.chooserId : currentChooser;
    const singleAttempt=pending?.singleAttempt??currentAttempt;
    const allPlayers=pending?pending.ids.map(id=>[...current,...retired].find(p=>p.id===id)):current;
    const players=allPlayers.filter(p=>rules.responders.includes(p.id));
    const {value,penalty}=rules;
    const protectedNames=players.filter(p=>surprises && (p.shields || (rules.type==='shield' && rules.ownerId===p.id)))
      .map(p=>escape(p.name));
    const seconds=blitz?10:duration;
    const [row]=splitKey(key);
    const {topic}=currentTopic(row);
    const actions=pending?.actions??[];
    const item=questionItem(key,actions);
    const misses=new Set();
    const phones=Phones.enabled();
    const direct=audience.connected() || phones || tvLost;
    const autoCheck=!direct && checkOnOneScreen;
    const chooseResponder=!direct && !autoCheck && players.length>1 && (Game.state.powers || Game.state.rotation);
    // После зачёта Game уже знает следующего игрока. В карточке оставляем автора выбора этого вопроса.
    const chooser=allPlayers.find(p=>p.id===(chooserId ?? rules.ownerId));
    const meta=`<div class="meta round-meta">
      <span class="question-price">${topicIcon(row)}${escape(topic)}<strong>${icon('star')}<span id="price">${pending?.price??value}</span></strong></span>
      ${chooser?`<span class="round-chooser">${face(chooser)}<span>Выбор темы — <b>${escape(chooser.name)}</b></span></span>`:''}
    </div>`;
    active={key,meta,chooserId:chooser?.id,value:pending?.price??value,item,rules,actions,players,blitz,singleAttempt,seconds,remaining:seconds*1000,running:false,revealed:false,misses,autoCheck,direct,clues:new Map(),guesses:new Map(),failed:new Set()};
    const seat=Game.firstSeat(key);
    active.exclusive=players.some(p=>p.id===seat)?seat:null;
    active.reading=Game.state.readFirst || blitz && item.q.length>120;
    if(active.exclusive && !Phones.enabled()) active.first=active.exclusive;
    if(players.length===1 && !Phones.enabled()) active.first=players[0].id;
    if(pending?.clues) {
      active.clues=new Map(pending.clues);
      if(!Phones.enabled()) active.first=pending.clues.at(-1)[0];
    } else if(pending) {
      const known=id=>rules.responders.includes(id);
      active.misses=new Set(pending.misses.filter(known).slice(0,singleAttempt?1:players.length));
      active.guesses=new Map(pending.guesses.filter(([id])=>known(id)));
      active.autoCheck=pending.auto;
      active.reading=false;
      active.exclusive=null;
      return reveal();
    }
    const guide=Game.state.tutorial && (!Game.journal.length || rules.type && !Game.journal.some(t=>t.type));
    const guideText=rules.type?players.map(p=>escape(p.name)+' '+escape(rulingAmounts(p).gain)+' / '+rulingAmounts(p).loss).join(' · '):
      'Отметьте ошибку или засчитайте ответ. Ошибку можно снять.';
    const askResponder=chooseResponder || direct && Game.state.powers;
    openPanel('round'+(direct?' host-layout':'')+(tvLost?' disconnected':''),`
      <div class="question-side">
      ${meta}
      ${giftNote(rules)}
      ${penalty && protectedNames.length?`<div class="gift-note">☃ От штрафа защищены · ${protectedNames.join(', ')}</div>`:''}
      <div class="buzz"><span id="first-response" role="status"></span>
        <button class="ghost" id="clear-buzz" hidden>Снова открыть кнопки</button></div>
      <h2 id="heading">${escape(questionHeading(item))}</h2>
      <p id="seat-time" ${active.exclusive?'':'hidden'}></p>
      ${Game.state.powers?'<div id="powers-panel" aria-live="polite"></div>':''}
      <div id="question-media">${media(item)}</div>
      </div>
      <div class="control-side">
      ${privateAnswer(item)}
      <div class="clock" ${seconds?'':'hidden'}>
        ${blitz?'<strong>Блиц</strong>':''}
        <button id="pause" class="ghost"></button>
        <div class="track"><div id="fill"></div></div>
        <span id="counter" role="timer"></span>
        <button id="restart" ${blitz?'hidden':''} class="ghost" title="Запустить заново" aria-label="Запустить заново">${icon('restart')}</button>
      </div>
      ${active.reading && Game.state.readFirst?'<button id="start-answers" class="primary">Можно отвечать</button>':''}
      ${active.exclusive?'<button id="pass-seat" class="secondary">Пас</button>':''}
      ${phones?'<div id="quick-ruling" hidden><strong id="quick-name"></strong><button id="quick-wrong"></button><button id="quick-right"></button></div>':''}
      ${guide?'<div id="guide">'+guideText+' <button id="hide-guide" class="ghost">Убрать подсказки</button></div>':''}
      ${chooseResponder?`<div class="responders turn-controls" role="group" aria-label="Кто отвечает?">
        ${players.map(p=>`<button aria-pressed="false">${face(p)+name(p)}${icon('close')}</button>`).join('')}
      </div>`:''}
      ${direct?`<div id="host-rulings" role="group" aria-label="Оценка ответов"></div>
        <small id="attempt-info" role="status"></small>  `:autoCheck?`
      <div class="attempts checking" role="group" aria-labelledby="turn-label">
        <h3 id="turn-label">Кто отвечает? <span>${singleAttempt?'Одна попытка на всех · ':''}${penalty?'−'+penalty+' за ошибку':'Без штрафа'}</span></h3>
        <div class="responders">
          ${players.map(p=>`<button aria-pressed="false">${face(p)+name(p)}</button>`).join('')}
        </div>
        <form id="guess-form">
          <input id="guess" aria-label="Ответ игрока" autocomplete="off" placeholder="Ответ игрока" enterkeyhint="done">
          <button class="primary" id="check">Проверить</button>
        </form>
        <small id="feedback" aria-live="polite"></small>
        <div class="rulings">
          <button class="secondary" id="pass"></button>
          <button class="secondary" id="accept">Засчитать</button>
        </div>
      </div>`:chooseResponder?`<button class="ghost" id="mark-error" disabled>Ошибка</button>`:missPanel(players,singleAttempt)}
      ${chooseResponder?'<small id="attempt-info" role="status"></small>':''}
      ${direct?'<button class="secondary" id="manual-review">Сверить ответы</button>':''}
      <button class="${autoCheck?'ghost':direct?'secondary':'primary'}" id="reveal">${direct?'Никто не угадал · показать ответ':'Показать ответ'}</button>
      </div>`);
    if($('hide-guide')) $('hide-guide').onclick=()=>{
      Game.settings({tutorial:false});
      $('guide').remove();
      Phones.update({tutorial:false});
    };
    if($('pass-seat')) $('pass-seat').onclick=releaseSeat;
    if($('start-answers')) $('start-answers').onclick=startAnswering;
    enableReconnect();
    if(!autoCheck) {
      const controls=modal.querySelector('.turn-controls');
      const markError=$('mark-error');
      const buttons=controls?[...controls.children]:[];
      buttons.forEach((button,i)=>button.onclick=()=>{
        const {id}=players[i];
        if(misses.has(id)) misses.delete(id);
        else active.first=id;
        $('attempt-info').textContent='';
        active.updateBuzz();
        active.refresh?.();
      });
      if(markError) markError.onclick=()=>{
        if(!active.first || active.revealed) return;
        misses.add(active.first);
        if(active.exclusive) releaseSeat();
        flash(false);
        active.updateBuzz();
        $('attempt-info').textContent=singleAttempt?'Общая попытка использована.':misses.size<players.length?'Остальные могут отвечать.':'Попытки закончились.';
      };
      active.updateBuzz=()=>{
        if(misses.has(active.first)) active.first=null;
        const assigned=phones && rules.type && players.length===1;
        if(phones && !active.first) openBuzz();
        updatePowers();
        const first=players.find(p=>p.id===active.first);
        buttons.forEach((button,i)=>{
          const player=players[i];
          const missed=misses.has(player.id);
          button.disabled=active.reading || !missed && (singleAttempt && misses.size>0 || active.exclusive && player.id!==active.exclusive);
          button.classList.toggle('missed',missed);
          button.setAttribute('aria-pressed',String(player===first));
          button.title=missed?'Снять отметку об ошибке':'Выбрать отвечающего';
        });
        if(markError) {
          markError.disabled=!first || active.reading;
          const immune=active.actions.some(a=>a.id===active.first && a.power==='immune');
          const shield=surprises && (first?.shields || rules.type==='shield' && first?.id===rules.ownerId);
          markError.textContent='Ошибка'+(immune?' · 🛡️':shield?' · ☃':penalty?' · −'+penalty:'');
        }
        $('clear-buzz').hidden=!first || assigned || !!active.exclusive || !phones;
        $('first-response').replaceChildren();

        const ended=misses.size && (singleAttempt || misses.size===players.length);
        const current=first??players.find(p=>p.id===active.exclusive);
        if(current && !active.reading) $('first-response').insertAdjacentHTML('beforeend',face(current));
        $('first-response').append(active.reading?'Слушаем вопрос':current?'Отвечает '+current.name:ended?'Попытки закончились':
          phones?'Можно отвечать · «Я знаю!»':askResponder?'Кто отвечает?':'Можно отвечать');
        syncTV();
      };
      $('clear-buzz').onclick=()=>{active.first=null;active.updateBuzz();active.refresh?.()};
      active.updateBuzz();
    }
    if($('manual-review')) $('manual-review').onclick=()=>reveal();
    if(active.reading) {
      $('reveal').disabled=true;
      if($('manual-review')) $('manual-review').disabled=true;
      if($('pass-seat')) $('pass-seat').hidden=true;
      $('restart').disabled=true;
      $('first-response').textContent='Слушаем вопрос';
    }
    $('reveal').onclick=()=>reveal(direct?null:undefined);
    if(autoCheck) setupCheck(players,singleAttempt,chooserId);
    else if(direct) hostRulings(singleAttempt);
    else if(!chooseResponder) setupMisses(players,singleAttempt);
    setupMedia(item);
    updatePowers();
    $('pause').onclick=toggleClock;
    $('restart').onclick=()=>{
      if(blitz) return;
      active.remaining=active.seconds*1000;
      active.lastSecond=undefined;
      startClock();
    };
    if(active.reading) {
      $('counter').textContent=seconds?seconds+' с':'';
      $('pause').hidden=Game.state.readFirst;
      $('pause').classList.add('reading');
      $('pause').textContent='Старт';
      $('pause').onclick=startAnswering;
    } else {
      if(active.exclusive) active.seatEnd=performance.now()+10000;
      if(seconds) startClock();
      else if(active.exclusive) {timerId=setInterval(tick,100);tick()}
    }
    chime([523,784]);
  }
  function missPanel(players,singleAttempt) {
    return `<div class="attempts" role="group" aria-labelledby="miss-label">
      <h3 id="miss-label">${singleAttempt?'Одна попытка на всех. ':''}Кто ошибся? <span>${active.rules.penalty?'−'+(active.rules.penalty===active.rules.value?active.value:active.rules.penalty)+' за ошибку':'Без штрафа'}</span></h3>
      <div class="misses">
        ${players.map(p=>`<button aria-pressed="${active.misses.has(p.id)}">${face(p)+name(p)+icon('close')}</button>`).join('')}
      </div>
      <small id="attempt-info" aria-live="polite"></small>
    </div>`;
  }
  function setupMisses(players,singleAttempt) {
    const {misses}=active;
    const buttons=modal.querySelectorAll('.misses button');
    const picker=document.createElement('select');
    if(players.length>1) {
      picker.id='local-responder';
      picker.setAttribute('aria-label','Выбрать отвечающего');
      picker.add(new Option('Кто отвечает?', ''));
      players.forEach(p=>picker.add(new Option(p.name,p.id)));
      picker.onchange=()=>{
        active.first=picker.value || null;
        refresh();
      };
      $('first-response').after(picker);
    }
    function refresh() {
      buttons.forEach((button,i)=>{
        const marked=misses.has(players[i].id);
        if(picker.options.length) picker.options[i+1].disabled=marked;
        button.disabled=active.reading || singleAttempt && misses.size>0 && !marked;
        button.setAttribute('aria-pressed',String(marked));
      });
      $('attempt-info').textContent=
        !misses.size?'Отметку можно снять повторным нажатием.':
        singleAttempt?'Попытка использована. Откройте ответ или снимите отметку.':
        misses.size===players.length?'Все ошиблись. Можно открыть ответ.':'Остальные могут ответить.';
      active.updateBuzz();
      picker.value=active.first || '';
      picker.hidden=active.reading || misses.size===players.length || singleAttempt && misses.size>0;
      syncTV();
    }
    buttons.forEach((button,i)=>button.onclick=()=>{
      const {id}=players[i];
      if(misses.has(id)) misses.delete(id);
      else { misses.add(id); flash(false) }
      refresh();
    });
    active.refresh=refresh;
    refresh();
  }
  function evaluateGuesses(answers,{item,guesses,rules}) {
    const matches=answers.filter(p=>Game.matchesAnswer(item,guesses.get(p.id)));
    const review=!!rules.penalty && answers.length>1 && matches.length>0;
    return {matches,review};
  }
  function setupCheck(players,singleAttempt,chooserId) {
    const {misses,guesses,blitz,seconds}=active;
    const buttons=[...modal.querySelectorAll('.responders button')];
    const input=$('guess'), feedback=$('feedback'), pass=$('pass');
    const extraTime=seconds && !blitz ? 15 : 0;
    let selected;

    // Отклонённые версии остаются для ручной сверки, но повторно не проверяются.
    const pending=()=>players.filter(p=>guesses.has(p.id) && !misses.has(p.id));

    function select(player) {
      selected=player;
      active.first=player?.id;
      if(singleAttempt) guesses.clear(); // У единственной версии можно сменить автора.
      else input.value=guesses.get(selected?.id) ?? '';
      buttons.forEach((button,i)=>{
        button.disabled=active.reading || misses.has(players[i].id) || !!active.exclusive && players[i].id!==active.exclusive;
        button.setAttribute('aria-pressed',String(players[i]===selected));
      });
      input.disabled=pass.disabled=$('accept').disabled=!selected || active.reading;
      $('accept').textContent=selected?'Засчитать '+selected.name+' '+rulingAmounts(selected).gain:'Засчитать';
      $('first-response').textContent=active.reading?'Слушаем вопрос':selected?'Отвечает '+selected.name:'Можно отвечать';
      if(selected && !active.reading) $('first-response').insertAdjacentHTML('afterbegin',face(selected));
      pass.textContent=singleAttempt || misses.size===players.length-1 ? 'Ошибка · открыть ответ' :
        'Передать ход'+(extraTime?' · 15 с':'');
      updateInput();
      updatePowers();
    }
    function updateInput() {
      if(selected) {
        if(input.value.trim()) guesses.set(selected.id,input.value);
        else guesses.delete(selected.id);
      }
      const answers=pending();
      buttons.forEach((button,i)=>button.classList.toggle('has-guess',answers.includes(players[i])));
      feedback.classList.remove('unmatched');
      if(answers.length>1) feedback.textContent='Ответов для проверки — '+answers.length+'. Для правки нажмите на имя.';
      else if(answers.length && answers[0]!==selected) feedback.textContent='Записан ответ игрока «'+answers[0].name+'».';
      else if(!selected) feedback.textContent='Выберите игрока, который ответил вслух.';
      else if(!singleAttempt && players.length-misses.size>1) feedback.textContent='Переключайтесь между игроками, чтобы проверить ответы вместе.';
      else feedback.textContent='Длинный ответ можно засчитать без ввода текста.';
      $('check').disabled=active.reading || !answers.length;
    }
    buttons.forEach((button,i)=>button.onclick=()=>{
      select(players[i]);
      input.focus();
    });
    input.oninput=updateInput;
    $('guess-form').onsubmit=e=>{
      e.preventDefault();
      const answers=pending();
      if(!answers.length) return;
      const {matches,review}=evaluateGuesses(answers,active);
      if(review) return reveal();
      if(matches.length===1) return reveal(matches[0]);
      for(const player of answers) if(!matches.includes(player)) active.failed.add(player.id);
      updatePowers();
      if(active.running && !blitz) toggleClock();
      feedback.classList.add('unmatched');
      feedback.textContent=matches.length ? 'Верно ответили '+matches.map(p=>p.name).join(', ')+'. Выберите победителя и нажмите «Засчитать».' :
        'Нет точного совпадения. Исправьте текст или решите, засчитать ли ответ.';
    };
    $('accept').onclick=()=>reveal(selected);
    pass.onclick=()=>{
      misses.add(selected.id);
      if(active.exclusive) releaseSeat();
      updatePowers();
      flash(false);
      syncTV();
      const left=players.filter(p=>!misses.has(p.id));
      if(singleAttempt || !left.length) return reveal();
      select(left.length===1 ? left[0] : null);
      if(extraTime) {
        active.seconds=extraTime;
        active.remaining=extraTime*1000;
        startClock();
      }
    };
    active.select=select;
    select(players.length===1 ? players[0] : players.find(p=>p.id===(active.first??chooserId)));
    if(selected && matchMedia('(pointer: fine)').matches) input.focus({preventScroll:true});
  }
  function tick() {
    if(!active || active.revealed) return;
    if(active.exclusive && active.seatEnd) {
      const left=Math.ceil((active.seatEnd-performance.now())/1000);
      if(left<=0) releaseSeat();
      else $('seat-time').textContent=active.players.find(p=>p.id===active.exclusive).name+' · Остальные через '+left+' с';
      if(!active.seconds && !active.exclusive) clearInterval(timerId);
      audience.clock();
    }
    if(!active.running) return;
    active.remaining=Math.max(0,active.end-performance.now());
    const sec=Math.ceil(active.remaining/1000);
    if(sec>0 && sec<=5 && sec!==active.lastSecond) chime([920],.07);
    active.lastSecond=sec;
    $('fill').style.width=(active.remaining/(active.seconds*10))+'%';
    $('counter').textContent=sec ? sec+' с' : 'Время вышло';
    $('counter').parentElement.classList.toggle('urgent',sec<=5);
    audience.clock();
    if(!sec) {
      if(!active.exclusive) clearInterval(timerId);
      active.running=false;
      $('pause').hidden=true;
      chime([659,523,392]);
    }
  }
  let turnStarted;
  function endPause() {
    if(active.pausedAt===undefined) return;
    if(active.exclusive) active.seatEnd+=performance.now()-active.pausedAt;
    turnStarted+=performance.now()-active.pausedAt;
    active.pausedAt=undefined;
  }
  function startClock() {
    endPause();
    clearInterval(timerId);
    active.end=performance.now()+active.remaining;
    active.running=true;
    $('pause').hidden=active.blitz;
    $('pause').innerHTML=icon('pause');
    label($('pause'),'Пауза');
    timerId=setInterval(tick,100);
    tick();
  }
  function toggleClock() {
    if(active?.reading || !active?.seconds || active.blitz || active.revealed || !active.remaining) return;
    if(!active.running) return startClock();
    clearInterval(timerId);
    tick();
    active.running=false;
    active.pausedAt=performance.now();
    $('pause').innerHTML=icon('play');
    label($('pause'),'Продолжить');
  }
  function reveal(winner) {
    if(!active || active.reading || active.revealed || ($('reveal') && !allowReveal())) return;
    endPause();
    clearInterval(timerId);
    modal.querySelector('video')?.pause();
    stopClip();
    Phones.show('wait');
    active.revealed=true;
    active.exclusive=null;
    const {value,item,players,rules}=active;
    const meta=active.meta.replace(/id="price">\d+/, 'id="price">'+value);
    const {forced}=rules;
    const penalty=rules.penalty===rules.value?value:rules.penalty;
    const {singleAttempt}=active;
    if(winner!==undefined) recordAnswer(winner);
    const turn=active.turn;
    const names=ids=>players.filter(p=>ids?.includes(p.id)).map(p=>escape(p.name)).join(', ');
    openPanel('round answer',`
      ${meta}
      ${active.direct?'<small id="tv-answer-status">'+(audience.connected()?'На ТВ ответ':'Экран отключён')+'</small>':''}
      ${giftNote({...rules,value})}
      <h2 id="heading">${escape(item.a)}</h2>
      ${media(item,true)}
      ${item.fact?'<p class="fact">'+escape(item.fact)+'</p>':''}
      ${item.source?'<a class="source" href="'+escape(item.source)+'" target="_blank" rel="noopener noreferrer">Источник</a>':''}
      ${turn?.immune?`<p class="saved-by-shield">Иммунитет · ${names(turn.immune)}</p>`:''}
      ${turn?.penalized?`<p class="deductions">Штраф −${penalty} · ${names(turn.penalized)}</p>`:''}
      ${turn?.protectedIds?`<p class="saved-by-shield">Снеговик отменил штраф · ${names(turn.protectedIds)}</p>`:''}
      ${turn?`
        <h3 class="credited">${winner?icon('check')+' Верно! '+names([winner.id])+' +'+(turn.value??value)+(turn.bonusId?' · '+names([turn.bonusId])+' +'+value:''):'Никто не угадал'}</h3>
        ${nextChooser()}
        <button id="next-question"  class="primary">${Game.state.played.length===Game.state.total?'К итогам':'К полю'}</button>
      `:`
      <div id="host-rulings" role="group" aria-label="Сверка ответов"></div>
      <small id="attempt-info" role="status"></small>
      <button id="skip">${forced?(players[0].shields || active.actions.some(a=>a.power==='immune')?'Не угадал · использовать защиту':'Не угадал · −'+penalty):'Никто не угадал'}</button>`}`);
    addQuestionButton(item);
    addBookmark();
    if(turn) {
      draw();
      $('next-question').onclick=onDismiss=()=>returnToBoard(winner);
      chime(winner?[784,988,1175,1568]:[660,784,988]);
      return;
    }
    hostRulings(singleAttempt,true);
    $('skip').onclick=()=>finish(null);
    chime([660,784,988]);
  }
  function addBookmark() {
    const {key,turn}=active;
    const reason=turn?.bookmark??Game.pending(key)?.bookmark;
    $('heading').insertAdjacentHTML('afterend',`
      <details class="instructions bookmark" ${reason!==undefined?'open':''}>
        <summary>${reason!==undefined?'★ Отмечено':'Отметить спорный вопрос'}</summary>
        <label>Причина <input id="bookmark-reason" maxlength="200" value="${escape(reason??'')}" placeholder="Например, два верных ответа"></label>
        <button id="bookmark" class="secondary">${reason!==undefined?'Снять отметку':'Отметить'}</button>
      </details>`);
    const button=$('bookmark');
    const input=$('bookmark-reason');
    const summary=button.parentElement.querySelector('summary');
    let marked=reason!==undefined;
    input.oninput=()=>{
      if(marked) Game.bookmark(key,input.value);
    };
    button.onclick=()=>{
      marked=!marked;
      Game.bookmark(key,marked?input.value:undefined);
      summary.textContent=marked?'★ Отмечено':'Отметить спорный вопрос';
      button.textContent=marked?'Снять отметку':'Отметить';
      if(marked) input.focus();
    };
  }
  function bookmarks(fromSettings=false) {
    const entries=Game.disputes;
    if(fromSettings) {
      openPanel('options disputes-panel',`
        <h2 id="heading">Спорные моменты</h2>
        ${entries.length?'':'<p>После раскрытия ответа нажмите «Отметить спорный вопрос» и запишите причину.</p>'}
        <button id="disputes-back" class="secondary">К настройкам</button>`);
      $('disputes-back').onclick=onDismiss=settings;
    }
    if(!entries.length) return;
    $('heading').insertAdjacentHTML('afterend',`
      <details class="instructions disputes" ${fromSettings?'open':''}>
        <summary>Спорные вопросы · ${entries.length}</summary>
        ${entries.map(entry=>`<article>
          <strong>№ ${entry.pack} · ${escape(entry.topic)} · ${entry.price}</strong>
          <p>${escape(entry.question)}</p>
          <p>Ответ · ${escape(entry.answer)}</p>
          ${entry.reason?'<p>'+escape(entry.reason)+'</p>':''}
          <p>${escape(entry.points)}</p>
          ${entry.source.startsWith('https://')?'<a href="'+escape(entry.source)+'" target="_blank" rel="noopener noreferrer">Источник</a>':'Источник не указан'}
        </article>`).join('')}
        <button id="download-bookmarks" class="secondary">Скачать список</button>
      </details>`);
    $('download-bookmarks').onclick=()=>downloadSave(JSON.stringify(entries,null,2),'Ёлки-квиз-спорные-вопросы');
  }
  function nextChooser() {
    const {players,chooserId,played,total}=Game.state;
    const next=players.find(p=>p.id===chooserId);
    return next && played.length<total?'<p class="next-chooser">Дальше выбирает '+escape(next.name)+' · '+Game.chooserReason+'</p>':'';
  }
  function recordAnswer(player) {
    const {key,misses,guesses}=active;
    if(guesses.size) Game.remember(key,misses,guesses,active.autoCheck,active.actions,active.value);
    const previous=leader(Game.state.players);
    const duration=(performance.now()-turnStarted)/1000;
    active.turn=Game.finish(key,player?.id??null,[...misses].filter(id=>id!==player?.id),guesses.keys(),active.actions,active.value,duration);
    active.leader=leaderChange(previous);
    if(Phones.enabled()) {
      const turn=active.turn;
      const deltas=Game.state.players.map(p=>({
        id:p.id,score:p.roundScore,
        amount:p.id===player?.id?turn.value??active.value:p.id===turn.bonusId?turn.bonusValue??active.value:
          turn.penalized?.includes(p.id)?-(turn.penalty??active.value):0
      }));
      Phones.show('result',{details:{deltas}});
    }
    if(player || active.turn.penalized || active.turn.protectedIds || misses.size || guesses.size) flash(!!player);
  }
  function finish(player) {
    if(!active?.revealed) return;
    recordAnswer(player);
    if(player) chime([784,988,1175,1568]);
    returnToBoard(player);
  }
  function returnToBoard(player) {
    const {turn,leader:announcement}=active;
    const value=turn.value??active.value;
    const source=(modal.querySelector('.credited,.question-price')||modal).getBoundingClientRect();
    close();
    draw();
    const {played,total,players}=Game.state;
    const animate=(p,target)=>{
      if(p.id===player?.id || p.id===turn.bonusId) flyPoints(source,target,p.id===turn.bonusId ? turn.bonusValue??value : value);
      if(turn.penalized?.includes(p.id)) flyPoints(source,target,-(turn.penalty??value));
    };
    if(played.length===total) {
      results(true,announcement);
      const scores=modal.querySelectorAll('.ranking .score');
      players.sort((a,b)=>b.score-a.score).forEach((p,i)=>animate(p,scores[i]));
      return;
    }
    const messages=[];
    const winners=players.filter((p,i)=>{
      const card=$('scores').children[i];
      animate(p,card.querySelector('.score'));
      if(p.id!==player?.id && p.id!==turn.bonusId) return false;
      card.classList.add('awarded');
      return true;
    });
    if(winners.length) messages.push(winners.map(p=>p.name+' +'+(p.id===turn.bonusId?turn.bonusValue??value:value)).join(' · '));
    if(turn.penalized) messages.push('Штраф за ошибку · −'+(turn.penalty??value));
    if(turn.immune) messages.push('Иммунитет отменил штраф');
    if(turn.protectedIds) messages.push('Снеговик отменил штраф');
    if(announcement) audience.announce(announcement);
    const next=Game.state.players.find(p=>p.id===Game.state.chooserId);
    if(next) messages.push('Дальше выбирает '+next.name+' · '+Game.chooserReason);
    toast(messages.join(' · ') || 'Вопрос сыгран без очков');
  }
  document.addEventListener('keydown',e=>{
    if(resumeTV || !active || active.reading || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
    if(e.target.closest('input') || e.isComposing) return;
    if(!Phones.enabled() && !active.revealed && active.updateBuzz && !active.first && /^[1-8]$/.test(e.key)) {
      const {players,singleAttempt}=Game.state;
      const id=players[Number(e.key)-1]?.id;
      if((!active.exclusive || active.exclusive===id) && active.players.some(p=>p.id===id) && !active.misses.has(id) && !(singleAttempt && active.misses.size)) {
        active.first=id;
        active.updateBuzz();
        active.refresh?.();
        chime([784]);
      }
      return;
    }
    if(e.code==='KeyP') return toggleClock();
    if(active.autoCheck || active.direct) return;
    if(e.target.closest('button')) return;
    if(e.code==='Space' || e.code==='Enter') {
      e.preventDefault();
      reveal();
    }
  });
  function timerSettings() {
    const {seconds,blitz}=Game.state;
    const times=[15,30,45,60,90,0];
    openPanel('options',`
      <h2 id="heading">Время на ответ</h2>
      <p>${blitz?'Сейчас включён блиц на 10 секунд. Выберите другое время, чтобы выключить блиц.':Game.state.readFirst?'Нажмите «Можно отвечать», чтобы запустить таймер.':'Таймер запускается вместе с вопросом. Когда время истечёт, ведущий сам откроет ответ.'}</p>
      <div class="durations">${times.map(t=>`<button class="secondary" aria-pressed="${!blitz && t===seconds}">${t?t+' с':'Выкл.'}</button>`).join('')}</div>`);
    [...modal.querySelectorAll('.durations button')].forEach((el,i)=>el.onclick=()=>{
      Game.settings({seconds:times[i],blitz:false}); close(); draw();
    });
  }
  function difficulty() {
    const turns=Game.journal;
    return values.map((value,i)=>{
      const played=turns.filter(t=>splitKey(t.key)[1]===i);
      if(!played.length) return '';
      const correct=played.filter(t=>t.playerId).length;
      return `<p>${value} · угадано ${correct} из ${played.length} (${Math.round(100*correct/played.length)}%)</p>`;
    }).join('');
  }
  function journal() {
    const {players,retired,finale,history}=Game.state;
    const all=[...players,...retired];
    const who=id=>escape(all.find(p=>p.id===id)?.name??'Бывший игрок');
    const turns=Game.journal.reverse();
    openPanel('options',`<h2 id="heading">История игры</h2>
      ${history.length && !finale?'<button id="correct" class="secondary">Исправить последний результат</button>':''}
      <div class="log">${turns.map(t=>{
        const [row,col]=splitKey(t.key);
        const changes=[t.playerId,t.bonusId].filter(Boolean).map(id=>who(id)+' +'+(id===t.bonusId?t.bonusValue??t.value:t.value));
        for(const id of t.penalized??[]) changes.push(who(id)+' −'+t.penalty);
        for(const id of t.protectedIds??[]) changes.push(who(id)+' ☃');
        if(t.shieldId) changes.push(who(t.shieldId)+' · защита');
        const item=currentTopic(row).packs?.[t.actions?.find(a=>a.power==='swap')?.pack??t.pack][col];
        return `<details><summary>№${packLabel(t.pack)} · ${escape(currentTopic(row).topic)} ${values[col]} · ${changes.join(', ')||'Без очков'}</summary>${item?escape(item.q):''}${item?.quote?filmQuote(item):''}</details>`;
      }).join('')||'Пока нет ходов'}</div>`);
    if($('correct')) $('correct').onclick=()=>{
      Game.undo(true);
      const key=turns[0].key;
      draw();
      if(splitKey(key)[0]===Game.mediaId) close();
      else question(key);
    };
  }
  function startEarly(skipPending=false) {
    if(!skipPending && Game.state.revealed.length) return showDeferred(true);
    if(!confirm('Перейти к финалу? Оставшиеся вопросы и наборы будут пропущены. Состав и обычные ходы будут закреплены.')) return;
    Game.startFinale({early:true,skipPending});
    showBoard();
    showFinale();
  }
  async function phoneSetup() {
    if(window.quizDesktop && !Phones.link && !await Phones.connect()) return;
    openPanel('options phone-setup',`
      <h2 id="heading">Игровые кнопки на телефонах</h2>
      ${Phones.link?`<p>Подключитесь к одной сети Wi-Fi. Отсканируйте код и введите своё имя на телефоне.</p>
        <canvas aria-label="QR-код для игроков"></canvas>
        <p>${escape(Phones.link)}</p><p id="connected-players"></p>
        ${Game.state.phones?'':'<button class="primary" id="enable-phones">Включить игровые кнопки</button>'}`:
        '<p>Откройте «Сервер» в папке игры, нажмите «Запустить» и «Открыть игру». В новом окне включите игровые кнопки и покажите QR-код.</p>'}
      <button class="primary" id="phone-done">К настройкам</button>`);
    $('phone-done').onclick=settings;
    if(!Phones.link) return;
    if($('enable-phones')) $('enable-phones').onclick=()=>{
      Game.settings({phones:true});
      draw();
      phoneSetup();
    };
    const qr=modal.querySelector('canvas');
    Phones.qr(qr);
    const image=document.createElement('img');
    image.src=qr.toDataURL();
    image.alt='QR-код для игроков';
    qr.replaceWith(image);
    syncTV();
    if(!Game.state.phones) return;
    Phones.show('wait',{onUpdate:result=>{
      if(!$('connected-players')) return;
      const names=phonePlayers().filter(p=>result?.connected.includes(p.id)).map(p=>p.name);
      const text=result ? 'Подключились · '+(names.join(', ')||'ждём игроков'):'Нет связи с сервером';
      if($('connected-players').textContent===text) return;
      $('connected-players').textContent=text;
      syncTV();
    }});
  }

  async function photoData(file) {
    const bitmap=await createImageBitmap(file);
    const scale=Math.min(1,960/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));
    canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
    bitmap.close();
    return canvas.toDataURL('image/jpeg',.78);
  }
  function parseTopics(text) {
    const lines=text.split(/\r\n?|\n/).map(line=>line.trim()).filter(Boolean);
    const entries=[];
    for(let i=0;i<lines.length;i+=values.length+1) {
      const topic=lines[i].replace(/^#\s*/,'');
      const items=values.map((value,j)=>{
        const line=lines[i+j+1]??'';
        const bar=line.indexOf('|');
        if(bar<1 || !line.slice(bar+1).trim())
          throw Error('«'+topic+'» · '+value+' очков. Напишите вопрос и ответ через |.');
        return {q:line.slice(0,bar).trim(),a:line.slice(bar+1).trim()};
      });
      entries.push({topic,items});
    }
    if(!entries.length) throw Error('В файле нет тем.');
    return entries;
  }
  function manageTopics() {
    const topics=Game.customTopics;
    openPanel('options company',`
      <h2 id="heading">Мои темы</h2>
      <p>Изменения вступят в силу при запуске новой партии.</p>
      ${topics.map(({id,topic})=>`<div class="topic-transfer">
        <input type="checkbox" value="${id}" aria-label="Скачать тему «${escape(topic)}»">
        <button class="secondary" data-edit="${id}">${escape(topic)}</button>
      </div>`).join('')}
      ${topics.length?'<button id="export-topics" class="secondary" disabled>Скачать отмеченные темы</button>':''}
      <label class="secondary">Загрузить темы из файла<input id="import-topics" hidden type="file" accept=".json,application/json"></label>
      <p id="topics-error" role="alert"></p>
      <button id="new-topic" class="primary">${icon('plus')}Добавить тему</button>`);
    modal.querySelectorAll('[data-edit]').forEach(button=>button.onclick=()=>editTopic(Number(button.dataset.edit),true));
    $('new-topic').onclick=()=>editTopic(undefined,true);
    const selected=()=>[...modal.querySelectorAll('.topic-transfer input:checked')].map(box=>Game.customTopic(Number(box.value)));
    if(topics.length) {
      modal.querySelectorAll('.topic-transfer input').forEach(box=>box.onchange=()=>{
        $('export-topics').disabled=!selected().length;
      });
      $('export-topics').onclick=()=>downloadSave(JSON.stringify({format:'quiz-topics-v1',topics:selected()}),'Ёлки-квиз-темы');
    }
    const file=$('import-topics');
    file.onchange=async()=>{
      if(!file.files.length) return;
      try {
        const text=await file.files[0].text();
        if(file.isConnected && modal.open) previewTopics(Game.readTopics(text));
      } catch(error) {
        if(file.isConnected) $('topics-error').textContent=error.message;
      } finally {
        file.value='';
      }
    };
  }
  function previewTopics(entries) {
    const key=title=>title.trim().toLowerCase();
    const reserved=new Set(Game.customTopics.map(t=>key(t.topic)));
    const conflicts=entries.map(({topic})=>{
      const duplicate=reserved.has(key(topic));
      reserved.add(key(topic));
      return duplicate;
    });
    openPanel('options company',`
      <h2 id="heading">Загрузка тем</h2>
      <form id="topics-preview">
        ${entries.map(({topic,items},i)=>`<fieldset>
          <legend>${escape(topic)} · ${items.length} карточек</legend>
          ${conflicts[i]?`<label>Название уже есть
            <select><option value="skip">Пропустить</option><option value="copy">Создать копию</option></select>
          </label>
          <input disabled required maxlength="40" aria-label="Новое название" value="${escape(topic.slice(0,34))} (2)">`:''}
        </fieldset>`).join('')}
        <p id="topics-error" role="alert"></p>
        <button class="primary">Добавить темы</button>
      </form>`);
    onDismiss=manageTopics;
    const form=$('topics-preview');
    const rows=[...form.querySelectorAll('fieldset')];
    rows.forEach(row=>{
      const choice=row.querySelector('select');
      if(choice) choice.onchange=()=>row.querySelector('input').disabled=choice.value==='skip';
    });
    form.onsubmit=e=>{
      e.preventDefault();
      const names=new Set(Game.customTopics.map(t=>key(t.topic)));
      const added=[];
      for(const [i,entry] of entries.entries()) {
        const input=rows[i].querySelector('input');
        if(input?.disabled) continue;
        const topic=input?input.value.trim():entry.topic;
        if(!topic || names.has(key(topic))) {
          $('topics-error').textContent='Укажите свободное название для «'+entry.topic+'».';
          input?.focus();
          return;
        }
        names.add(key(topic));
        added.push({...entry,topic});
      }
      if(added.length) Game.addTopics(added);
      if(draft) updateSetup();
      manageTopics();
      toast('Добавлено тем · '+added.length);
    };
  }
  function editTopic(id,fromSettings=false) {
    const entry=Game.customTopic(id);
    const items=entry?.items??values.map(()=>({q:'',a:''}));
    openPanel('options company',`
      <h2 id="heading">${entry?'Изменить тему':'Добавить тему'}</h2>
      ${entry?'':`<details class="topic-import">
        <summary>Загрузить темы из TXT</summary>
        <p>Напишите название темы, затем шесть строк «вопрос | ответ» по порядку от 100 до 1000 очков. Для следующей темы повторите этот блок.</p>
        <a id="topic-template" download="Темы.txt">Скачать шаблон</a>
        <label class="secondary">Выбрать TXT<input id="topic-file" type="file" accept=".txt,text/plain"></label>
        <p id="import-error" role="alert"></p>
      </details>`}
      <form id="company-form">
        <label class="topic-name">Название темы
          <input id="topic-name" required maxlength="40" placeholder="Например, Наши путешествия" value="${escape(entry?.topic??'')}">
        </label>
        ${items.map((item,i)=>`<fieldset>
          <legend>${values[i]} очков</legend>
          <textarea required maxlength="300" placeholder="Вопрос" aria-label="Вопрос за ${values[i]}">${escape(item.q)}</textarea>
          <input required maxlength="150" placeholder="Ответ" aria-label="Ответ за ${values[i]}" value="${escape(item.a)}">
          <div class="photo-row">
            <img alt="Фото" ${item.photo?'src="'+item.photo+'"':'hidden'}>
            <label class="secondary">Выбрать фото<input hidden type="file" accept="image/*"></label>
            <button type="button" class="ghost" ${item.photo?'':'hidden'}>Убрать</button>
          </div>
        </fieldset>`).join('')}
        <p id="company-error" role="alert"></p>
        <button id="save-company" class="primary">${entry?'Сохранить изменения':draft?'Сохранить и выбрать':'Сохранить тему'}</button>
        ${entry?'<button id="delete-topic" class="ghost" type="button">Удалить тему</button>':''}
      </form>`);
    const form=$('company-form');
    function done(added=[]) {
      if(draft) selectTopics([...draft.topics,...added]);
      if(fromSettings) manageTopics();
      else close();
      if(added.length) toast('Добавлено тем · '+added.length);
    }
    if(fromSettings) onDismiss=manageTopics;
    if(entry) {
      $('delete-topic').onclick=()=>{
        if(!confirm('Удалить тему «'+entry.topic+'» из списка?')) return;
        Game.editTopic(id,null);
        if(draft) draft.topics=draft.topics.filter(t=>t!==id);
        done();
      };
    } else {
      const template=['# Название темы',...values.map(v=>'Вопрос за '+v+' | Ответ')].join('\r\n');
      $('topic-template').href='data:text/plain;charset=utf-8,'+encodeURIComponent('\uFEFF'+template);
      const input=$('topic-file');
      input.onchange=async()=>{
        const file=input.files[0];
        if(!file) return;
        input.disabled=true;
        try {
          const bytes=await file.arrayBuffer();
          if(!form.isConnected) return;
          let text;
          try { text=new TextDecoder('utf-8',{fatal:true}).decode(bytes) }
          catch { text=new TextDecoder('windows-1251').decode(bytes) }
          done(Game.addTopics(parseTopics(text)));
        } catch(error) {
          if(form.isConnected) $('import-error').textContent=error.message;
        } finally {
          input.disabled=false;
          input.value='';
        }
      };
    }
    const fields=[...form.querySelectorAll('fieldset')];
    fields.forEach((field,i)=>{
      const input=field.querySelector('[type=file]'), photo=field.querySelector('img'), remove=field.querySelector('button');
      remove.onclick=()=>{
        items[i].photo=undefined;
        photo.removeAttribute('src');
        photo.hidden=remove.hidden=true;
      };
      input.onchange=async()=>{
        if(!input.files.length) return;
        input.disabled=true;
        $('save-company').disabled=true;
        try {
          const data=await photoData(input.files[0]);
          if(!form.isConnected) return;
          items[i].photo=photo.src=data;
          photo.hidden=remove.hidden=false;
        } catch { if(form.isConnected) $('company-error').textContent='Выберите другое изображение.' }
        finally {
          input.disabled=false;
          input.value='';
          if(form.isConnected) $('save-company').disabled=fields.some(f=>f.querySelector('[type=file]').disabled);
        }
      };
    });
    form.onsubmit=e=>{
      e.preventDefault();
      try {
        const topic=$('topic-name').value;
        const questions=fields.map((field,i)=>({q:field.querySelector('textarea').value,
          a:field.querySelector('input').value, photo:items[i].photo}));
        if(entry) {
          Game.editTopic(id,{topic,items:questions});
          done();
        } else done(Game.addTopics([{topic,items:questions}]));
      } catch(error) { $('company-error').textContent=error.message; return }
    };
  }
  function settings() {
    const state=Game.state;
    const live=audience.connected();
    const {played,total,pack}=state;
    const rules=[
      ['tutorial','Играем впервые','Подсказки на первом вопросе и при первом сюрпризе.'],
      ['readFirst','Сначала прочитать','Нажмите «Можно отвечать», когда прочитаете вопрос или проиграете фрагмент.'],
      ['rotation','По очереди','Первые 10 секунд отвечает один игрок. Пас передаёт ход всем.'],
      ['winnerChooses','Кто угадал, тот выбирает','Первую тему выбирает первый игрок в списке. Дальше выбирает тот, кто ответил верно. После трёх побед подряд выбирает отстающий. Если никто не угадал, ход переходит к тому, кто дольше всех не отвечал.'],
      ['autoCheck','Автопроверка ответов','Если известно, чей ход, этот игрок уже выбран. Переключайтесь между игроками, чтобы записать их ответы и проверить все сразу.'],
      ['penalties','Штрафы за ошибки','За неверный ответ вычитается стоимость вопроса. Счёт может стать отрицательным.'],
      ['powers','Суперспособности','У каждого аватара своя подсказка или иммунитет. Три применения за партию.'],
      ['phones','Игровые кнопки на телефонах','Игрок называет тему и стоимость вслух. Ведущий открывает вопрос на компьютере и может засчитать ответ без нажатия «Я знаю!».'],
      ['grandFinal','Большой новогодний финал','Общий вопрос с тайными ставками.'],
      ['awards','Номинации и дипломы','Награды и сохранение рейтинга в PNG.'],
      ['effects','Праздничные эффекты','Анимации очков, гирлянда, смена лидера и салют.'],
      ['ordered','Вопросы по порядку','В каждой теме сначала сыграйте дешёвые вопросы, чтобы открыть дорогие.'],
      ['alternate','Смена темы','После каждого хода выбирайте другую тему, пока есть выбор.'],
      ['singleAttempt','Одна попытка на всех','Если кто-то ошибся, другие уже не могут ответить на этот вопрос.'],
      ['blitz','Блиц','На ответ даётся 10 секунд без паузы и перезапуска. Для длинного вопроса нажмите «Старт» после чтения. Ответ открывает ведущий.']
    ].filter(([key])=>!(key==='autoCheck' && (live || Phones.enabled())) &&
      !(key==='winnerChooses' && (live || Phones.enabled())));
    const test=Game.practicing;
    openPanel('options rules',`
      <h2 id="heading">${test?'Тест '+(pack+1)+' из 2':'Настройки'}</h2>
      <p class="preset-note">Оба режима сохраняют подсказки, чтение и очередь. Беспредел включает подарки, способности, финал, дипломы и эффекты. Классическая игра выключает их и кнопки телефонов, убирает свои темы из выбора.</p>
      <div class="presets">
        <button id="chaos" class="primary">🎉 Новогодний беспредел</button>
        <button id="classic" class="secondary">Классическая игра</button>
      </div>
      <div class="links">
        <button id="manage" class="secondary">${icon('people')}Игроки</button>
        ${!test?'<button id="edit-company" class="secondary">'+icon('gear')+'Мои темы</button>':''}
        ${state.phones && !test?'<button id="phone-setup" class="secondary">📱 Подключить телефоны</button>':''}
        <button id="timing" class="secondary">${icon('time')}Таймер</button>
        <button id="gift-settings" class="secondary">${icon('present')}Сюрпризы
          <span>${state.surprises?'Вкл. · '+state.frequency+'%':'Выкл.'}</span>${icon('down')}</button>
        <button id="tv-settings" class="secondary">${icon('tv')}${live?'Экран игроков подключён':'Два экрана'}</button>
        <button id="configure" class="secondary">${test?icon('back')+'Выйти из теста':gift(draft?.pack??pack)+'Выбор наборов и тем'}</button>
        ${Game.state.started?'<button id="leaders" class="secondary">'+icon('star')+'Результаты · '+played.length+' из '+total+'</button>':''}
      </div>
      ${[
        ['Ход и время',['tutorial','readFirst','rotation','winnerChooses','ordered','alternate','blitz']],
        ['Проверка и штрафы',['autoCheck','penalties','singleAttempt','grandFinal']],
        ['Подарки и способности',['powers','awards']],
        ['Экраны и звук',['phones','effects']]
      ].map(([heading,keys])=>'<h3>'+heading+'</h3>'+keys.map(key=>{
        const rule=rules.find(row=>row[0]===key);
        if(!rule) return '';
        return `<label class="rule"><span>${rule[1]}<small>${rule[2]}</small></span>
          <input type="checkbox" role="switch" id="${key}" ${state[key]?'checked':''}></label>`;
      }).join('')).join('')}
      <label class="rule"><span>Анимация<small>Для этого компьютера и экрана игроков</small></span>
        <select id="quality">
          <option value="balanced">Обычная</option><option value="full">Все эффекты</option>
          <option value="light">Облегчённая</option><option value="reduced">Без движения</option>
        </select></label>
      <label class="rule"><span>Новогодняя музыка</span>
        <input type="checkbox" role="switch" id="music-setting" ${state.music?'checked':''}></label>
      ${!test?`<details class="instructions"><summary>Вопросы и заметки</summary>
        <div class="question-tools">
          <button id="bank-settings" class="secondary">Банк вопросов</button>
          <button id="disputes-settings" class="secondary">Спорные моменты${Game.disputes.length?' · '+Game.disputes.length:''}</button>
        </div>
      </details>`:''}
      <details class="instructions"><summary>Как играть</summary>
        <p>${test?'Голубая лампочка переключает два теста. Их счёт хранится отдельно до обновления страницы. Основная игра сохранится.':'Выберите подарок и число наборов или откройте «Все наборы», чтобы задать свой порядок. После последнего набора можно добавить ещё или сыграть финал с тайными ставками на бумаге.'}</p>
        <p>Нажмите на сумму или на тему для самого дешёвого вопроса. Игроки отвечают вслух. Отметьте тех, кто ошибся, и дайте остальным ответить.</p>
        ${live?`<p>Нажмите «Ошибка» рядом с именем игрока или «Снять ошибку», чтобы снять отметку. «Верно» начислит очки и откроет ответ на телевизоре. Если никто не ответил, нажмите «Никто не угадал».</p>`:`
        <p>После показа ответа можно добавить или снять отметки об ошибках. Выберите победителя или «Никто не угадал», чтобы засчитать ход и списать штрафы, если они включены.</p>
        <p>С автопроверкой нажмите «Проверить» или Enter в поле ответа. Если совпадения нет, можно передать ход на 15 секунд. В блице время общее, при отключённом таймере ограничений нет.</p>
        `}
        <p class="keys">${live?'':'В ручном режиме пробел открывает ответ. '}Вне поля ввода P переключает паузу. Esc закрывает окно.</p>
      </details>
      ${!draft?'<button class="secondary" id="journal">История и исправление хода</button>':''}
      ${state.grandFinal && !test && !draft && !state.finale && (played.length||state.round>1)?'<button class="secondary" id="early">Перейти к финалу сейчас</button>':''}
      ${!test?`<div class="summary-list">${state.started || Game.customTopics.length?'<button id="backup" class="ghost">Скачать копию</button>':''}<button id="restore" class="ghost">Загрузить партию</button></div>`:''}
      ${!test && window.quizDesktop?.openBackups?'<button id="backup-dir" class="ghost">Открыть папку резервных копий</button>':''}
      ${draft?'':'<button id="new"   class="ghost">'+icon('restart')+'Повторить эту партию</button>'}
      ${!test?'<button id="new-company" class="secondary">Новая компания · сбросить всё</button>':''}
      <small id="build-version">version ${escape(document.querySelector('meta[name="application-version"]').content)}</small>`);
    $('quality').value=quality;
    $('quality').onchange=e=>{
      quality=e.target.value;
      document.body.dataset.quality=quality;
      try { localStorage.setItem('quiz-quality',quality) } catch {}
      syncTV();
    };
    if(!test) $('new-company').onclick=()=>{
      openPanel('options',`
        <h2 id="heading">Сбросить всё для новой компании?</h2>
        <p>Удалятся имена, очки, история всех игр, спорные моменты и личные темы с вопросами, ответами и фотографиями. Все наборы и финальные вопросы снова станут несыгранными. Настройки вернутся к исходным.</p>
        <p>Отменить сброс нельзя. Скачанные копии останутся у вас.</p>
        ${Game.customTopics.length?'<button id="save-before-reset" class="primary">Скачать копию с личными темами</button>':''}
        <button id="cancel" class="secondary">Отмена</button>
        <button id="reset-all" class="ghost">Да, сбросить всё</button>`);
      $('cancel').onclick=settings;
      if($('save-before-reset')) $('save-before-reset').onclick=saveCopy;
      $('reset-all').onclick=()=>{
        try { Game.resetAll() } catch(error) { return alert(error.message) }
        audience.stop();
        location.reload();
      };
    };
    if($('journal')) $('journal').onclick=journal;
    if($('early')) $('early').onclick=()=>startEarly();
    const saveCopy=()=>downloadSave(Game.exportSave(),'Ёлки-квиз');
    if($('backup')) $('backup').onclick=saveCopy;
    if($('backup-dir')) $('backup-dir').onclick=async()=>{
      const error=await window.quizDesktop.openBackups();
      if(error) alert(error);
    };
    const restore=$('restore');
    let importFile;
    if(restore) restore.onclick=()=>{
      const file=document.createElement('input');
      importFile=file;
      file.type='file'; file.accept='.json';
      const isActive=()=>modal.open && $('restore')===restore && importFile===file;
      file.onchange=async()=>{
        if(!file.files.length) return;
        try {
          const text=await file.files[0].text();
          if(!isActive() || ((Game.state.started || Game.customTopics.length) && !confirm('Заменить текущую партию и личные темы данными из файла?'))) return;
          Game.importSave(text);
          Phones.reset();
          close();
          if(!Game.state.started) return showSetup();
          showBoard();
          if(Game.state.finale || Game.state.played.length===Game.state.total) results(false);
        } catch(e) { if(isActive()) alert(e.message) }
      };
      file.click();
    };
    const preset=enabled=>{
      Game.settings({powers:enabled,surprises:enabled,grandFinal:enabled,awards:enabled,effects:enabled,
        ...(!enabled && {phones:false})});
      if(!enabled) Phones.show('wait');
      if(!enabled && draft) draft.topics=draft.topics.filter(t=>t<Game.companyId);
      draw();
      settings();
    };
    $('chaos').onclick=()=>preset(true);
    $('classic').onclick=()=>preset(false);
    if($('edit-company')) $('edit-company').onclick=manageTopics;
    if($('bank-settings')) {
      $('bank-settings').onclick=questionBank;
      $('disputes-settings').onclick=()=>bookmarks(true);
    }
    if($('phone-setup')) $('phone-setup').onclick=phoneSetup;
    $('manage').onclick=()=>editPlayers();
    $('tv-settings').onclick=tvSettings;
    $('music-setting').onchange=toggleMusic;
    $('timing').onclick=timerSettings;
    $('gift-settings').onclick=()=>surpriseSettings(true);
    for(const [key] of rules) $(key).onchange=async e=>{
      if(key==='phones' && e.target.checked && window.quizDesktop && !await Phones.connect()) {
        e.target.checked=false;
        return;
      }
      if(e.target.checked && (key==='blitz' && Game.state.rotation || key==='rotation' && Game.state.blitz)) {
        const keepBlitz=confirm('Выберите режим. «ОК» — блиц, 10 секунд для всех. «Отмена» — по очереди, первые 10 секунд для одного игрока.');
        Game.settings({blitz:keepBlitz,rotation:!keepBlitz});
        draw();
        return settings();
      }
      Game.settings({[key]:e.target.checked});
      draw();
      if(key==='phones') {
        Phones.show('wait');
        if(e.target.checked) phoneSetup();
        else settings();
      }
    };
    if($('leaders')) $('leaders').onclick=()=>results();
    $('configure').onclick=()=>{close(); if(test) exitTest(); else if(!draft) showSetup()};
    if(!draft) $('new').onclick=confirmReset;
  }
  function confirmReset() {
    openPanel('options',`
      <h2 id="heading">Начать заново?</h2>
      <p>Счёт обнулится, и все вопросы снова откроются. Имена игроков и настройки сохранятся.</p>
      <button id="reset" class="primary">Начать новую игру</button>
      <button id="cancel" class="ghost">Отмена</button>`);
    $('reset').onclick=()=>withNames(()=>{Game.reset(); Phones.reset(true);close();draw();chime([523,659,784])});
    $('cancel').onclick=close;
  }
  function topicNote({favorite,leastFavorite}) {
    function describe({topics,count},positive) {
      const title=positive?'Больше верных':'Больше ошибок';
      const unit=positive?{one:'ответ',few:'ответа',many:'ответов'}:{one:'ошибка',few:'ошибки',many:'ошибок'};
      const names=topics.map(i=>escape(currentTopic(i).topic)).join(', ');
      const detail=count?(topics.length>1?'по ':'')+count+' '+unit[plural.select(count)]:positive?'Нет верных ответов':'Нет ошибок';
      return `<td class="topic-note"><b>${title}</b>${names?names+' · ':''}${detail}</td>`;
    }
    return describe(favorite,true)+describe(leastFavorite,false);
  }
  function showFinale(previous) {
    clearInterval(timerId);
    const {finale:f,players}=Game.state;
    Phones.show('wait');
    const playerAt=i=>players.find(p=>p.id===f.order[i]);
    const topic=f.topic;
    if(f.phase==='topics') return finalTopics(f,players,playerAt);
    const meta=`<div class="meta">${topicIcon(topic)}${escape(QUESTIONS[topic].topic)}</div>`;
    if(f.phase==='bets') return finalBets(f,players,playerAt,meta);
    const item=Game.finalItem;
    if(f.phase==='question') return finalQuestion(f,item,meta);
    const judging=f.phase==='judge';
    const index=f.entries.length-(judging?0:1);
    const player=playerAt(index);
    const progress=`Ответ ${index+1} из ${players.length}`;
    const identity=`<div class="final-player">${face(player)+name(player)}</div>`;
    if(judging) return finalJudgement(f,item,index,player,identity,progress,previous);
    finalSettlement(f,item,index,player,identity,progress,players.length);
  }

  function finalTopics(f,players,playerAt) {
    const turn=f.excluded.length;
    const player=playerAt(turn%players.length);
    openPanel('finale veto',`
      <h2 id="heading">Большой новогодний финал</h2>
      <p>Начинают отстающие, затем по возрастанию счёта. Если тем меньше, чем игроков, ход получат не все.</p>
      <div class="final-player">${face(player)}<span>${escape(player.name)}, исключите тему</span></div>
      <div class="final-topics">${f.topics.map(t=>`
        <button data-exclude="${t}" ${f.excluded.includes(t)?'disabled':''}>
          ${topicIcon(t)}<span>${escape(QUESTIONS[t].topic)}</span>${icon('close')}
        </button>`).join('')}</div>
      <p>Выбор ${turn+1} из ${f.topics.length-1} · ${turn===f.topics.length-2?'Дальше — тайные ставки':'Следом выбирает '+escape(playerAt((turn+1)%players.length).name)}</p>`);
    for(const b of modal.querySelectorAll('[data-exclude]')) b.onclick=()=>{
      Game.excludeTopic(Number(b.dataset.exclude));
      chime([784,659]);
      showFinale();
    };
  }

  function finalPhones(f,phase) {
    const bets=phase==='bets';
    const players=Game.state.players;
    const ready=new Set();
    const rows=$('paper-players');
    let result;
    function refresh() {
      const ids=result?.[bets?'betIds':'answerIds']??[];
      const count=players.filter(p=>ids.includes(p.id) || ready.has(p.id)).length;
      const text='Готовы · '+count+' из '+players.length;
      if($('received').textContent!==text) {
        $('received').textContent=text;
        audience.clock();
      }
      if(bets) $('open-final-question').disabled=count!==players.length;
      const waiting=players.filter(p=>!ids.includes(p.id) && !ready.has(p.id)).map(p=>p.name);
      $('waiting-players').textContent=waiting.length?'Ждём · '+waiting.join(', '):'Все готовы';
      players.forEach((p,i)=>{
        const button=rows.children[i].querySelector('button');
        const paper=f.paper.includes(p.id);
        const done=ids.includes(p.id) || ready.has(p.id);
        const status=done?'✓ Готово':paper?'Записано на бумаге':'На бумагу';
        if(button.textContent!==status) button.textContent=status;
        button.disabled=done;
      });
    }
    function send() {
      Phones.show(phase,{details:{bonus:!!$('bonus')?.checked},paper:f.paper,endsAt:f.endsAt,onUpdate:next=>{
        if(!rows.isConnected) return;
        result=next;
        refresh();
      }});
    }
    rows.innerHTML=players.map(p=>`<div>${name(p)}<button class="secondary"></button></div>`).join('');
    players.forEach((p,i)=>{
      rows.children[i].querySelector('button').onclick=()=>{
        if(f.paper.includes(p.id)) ready.add(p.id);
        else {
          Game.usePaper(p.id);
          f.paper.push(p.id);
          Phones.usePaper(f.paper);
        }
        refresh();
      };
    });
    refresh();
    send();
  }
  const paperControls=()=>`<p id="received" role="status"></p>
    <p id="waiting-players"></p>
    <details class="instructions"><summary>Ведущему · Перевести игрока на бумагу</summary>
      <p>Попросите игрока записать ставку и ответ. Подтвердите готовность после записи.</p>
      <div id="paper-players"></div>
    </details>`;

  function finalBets(f,players,playerAt,meta) {
    openPanel('finale bets'+(Phones.enabled()?' phone-final':''),`
      ${meta}
      <h2 id="heading">Тайные ставки</h2>
      ${Phones.enabled()?'<p>При перезапуске сервера несохранённые ставки и ответы с телефонов потеряются. Попросите игроков продублировать их на бумаге.</p>':''}
      ${Phones.enabled()?paperControls():'<p>Каждый тайно пишет на листке имя и ставку от 0 до своего счёта в целых очках. Если счёт нулевой или отрицательный, ставка только 0.</p>'}
      ${Phones.enabled()?'':`<div class="limits">${players.map(p=>`<div>${face(p)+name(p)}<strong>${p.score>0?'до '+p.score.toLocaleString('ru-RU'):'только 0'}</strong></div>`).join('')}</div>`}
      <p>Верный ответ прибавит ставку, ошибка или пропуск её отнимет. Защита не действует.</p>
      ${players.some(p=>p.score<=0)?'<label class="rule"><span>+100 за верный ответ при счёте ≤ 0</span><input type="checkbox" id="bonus"></label>':''}
      ${audience.connected() && !Phones.enabled()?`<button id="bet-reconnect" hidden class="secondary">Вернуть экран игроков и ставки</button><details id="private-bets" class="instructions"><summary>Внести ставки тайно до вопроса</summary>
        <p>Оставьте все поля пустыми для игры на бумаге или заполните каждую ставку.</p>
        ${f.order.map((id,i)=>`<label class="entry">${name(playerAt(i))}<input type="number" min="0" max="${Math.max(0,playerAt(i).score)}" class="prebet" placeholder="0"></label>`).join('')}</details>`:''}
      <button id="open-final-question" class="primary">Ставки записаны · Открыть вопрос</button>
      <p class="keys">Все отвечают ${Phones.enabled()?'с телефонов или на бумаге':'на бумаге'} одновременно. На ответ — ${Game.finalSeconds} секунд.</p>`);
    if(Phones.enabled()) {
      finalPhones(f,'bets');
      if($('bonus')) $('bonus').onchange=()=>Phones.update({bonus:$('bonus').checked});
    }
    if($('bet-reconnect')) $('bet-reconnect').onclick=()=>{
      if(!connectTV()) toast(tvHelp);
    };
    $('open-final-question').onclick=()=>{
      if($('private-bets') && !audience.connected()) return setTVStatus();
      const inputs=[...modal.querySelectorAll('.prebet')];
      const locked=inputs.some(el=>el.value || el.validity.badInput);
      if(locked && inputs.some(el=>!el.value || !el.validity.valid)) return alert('Заполните все ставки в пределах счёта. Для пропуска поставьте 0.');
      Game.openFinalQuestion(locked?inputs.map(el=>el.valueAsNumber):undefined,!!$('bonus')?.checked);
      showFinale();
      chime([392,523,659,784,1046]);
    };
  }

  function finalQuestion(f,item,meta) {
    openPanel('round finale final-question',`
      ${meta}
      <h2 id="heading">${escape(questionHeading(item))}</h2>
      <div id="question-media">${media(item)}</div>
      <div id="final-clock" role="timer"><span></span></div>
      ${f.bonus?'<p>При счёте 0 или ниже верный ответ даёт 100 очков.</p>':''}
      <p id="final-prompt" role="status">${Phones.enabled()?'Отправьте ответ с телефона или запишите на бумаге':'Запишите ответ рядом со ставкой'}</p>
      ${Phones.enabled()?paperControls():''}
      ${privateAnswer(item)}
      <button id="final-answer" class="primary">Все ответили · Показать ответ</button>`);
    setupMedia(item);
    enableReconnect(item);
    if(Phones.enabled()) finalPhones(f,'answer');
    let last;
    function countdown() {
      const remaining=Math.max(0,f.endsAt-Date.now());
      const sec=Math.ceil(remaining/1000);
      const clock=$('final-clock');
      clock.style.setProperty('--left',Math.min(1,remaining/(Game.finalSeconds*1000))*360+'deg');
      if(last===sec) return audience.clock();
      clock.firstElementChild.textContent=sec;
      clock.classList.toggle('urgent',sec<=5);
      if(!sec) {
        clearInterval(timerId);
        $('final-prompt').textContent=Phones.enabled()?'Время вышло!':'Время вышло! Отложите ручки.';
        $('final-answer').textContent='Показать ответ';
        if(last!==undefined) chime([784,659,523,1046]);
      } else if(sec<=5) chime([920],.07);
      last=sec;
      audience.clock();
    }
    freezeFinal=()=>{
      clearInterval(timerId);
      const left=Math.max(0,f.endsAt-Date.now());
      return ()=>{
        f.endsAt=Date.now()+left;
        Game.resumeFinalClock(f.endsAt);
        Phones.setDeadline(f.endsAt);
        timerId=setInterval(countdown,100);
        countdown();
      };
    };
    timerId=setInterval(countdown,100);
    countdown();
    $('final-answer').onclick=()=>{
      if(!allowReveal()) return;
      stopClip();
      Game.revealFinalAnswer();
      showFinale();
      chime([660,784,988]);
    };
  }

  function finalJudgement(f,item,index,player,identity,progress,previous) {
    const limit=Math.max(0,player.score);
    const fixed=f.stakes?.[index];
    openPanel('finale judging',`
      <div class="solution">Правильный ответ</div>
      <h2 id="heading">${escape(item.a)}</h2>
      ${media(item,true)}
      <p>${escape(item.fact)}</p>
      ${identity}
      <p>${progress} · До финала ${player.score.toLocaleString('ru-RU')}</p>
      <form id="final-form">
        <label>${Phones.enabled() && !f.paper.includes(player.id)?'Ответ игрока':'Ответ на листке'}<input id="final-guess" autocomplete="off" maxlength="200" placeholder="Пусто, если ответа нет" value="${escape(previous?.answer??'')}"></label>
        <label>Ставка${limit?' от 0 до '+limit:' зафиксирована'}<input id="final-stake" type="number" inputmode="numeric" min="0" max="${limit}" required value="${fixed??(limit?previous?.stake??'':0)}" ${limit && fixed===undefined?'':'readonly'}></label>
        <div class="verdict">
          <button type="submit" class="secondary" value="miss">Ошибка</button>
          <button type="submit" class="secondary" value="hit">${check} Верно</button>
        </div>
        <p role="alert" id="final-error"></p>
      </form>`);
    addQuestionButton(item);
    if(Phones.enabled() && !previous) {
      const form=$('final-form');
      form.querySelectorAll('button').forEach(button=>button.disabled=true);
      Phones.show('judge',{reveal:player.id,onUpdate:result=>{
        if(!form.isConnected || form.dataset.received || !result) return;
        const {stake,answer}=result.entry;
        form.dataset.received='true';
        $('final-guess').value=answer??'';
        if(stake!==undefined) {
          $('final-stake').value=stake;
          $('final-stake').readOnly=true;
        }
        form.querySelectorAll('button').forEach(button=>button.disabled=false);
      }});
    }
    // Enter в текстовом поле не должен выбирать первую оценку за ведущего.
    $('final-form').onkeydown=e=>{
      if(e.key==='Enter' && e.target.matches('input') && !e.isComposing) {
        e.preventDefault();
        if(e.target.id==='final-guess' && limit) $('final-stake').focus();
      }
    };
    $('final-form').onsubmit=e=>{
      e.preventDefault();
      if(!e.submitter) return;
      const correct=e.submitter.value==='hit';
      const previous=leader(Game.state.players);
      try {
        Game.judgeFinal(player.id,$('final-guess').value.trim(),$('final-stake').valueAsNumber,correct);
      } catch(err) {
        $('final-error').textContent=err.message;
        return;
      }
      draw();
      showFinale();
      flash(correct);
      const change=leaderChange(previous);
      if(change) announceLeader(change);
      chime(correct?[659,784,988,1319]:[523,392]);
    };
  }

  function finalSettlement(f,item,index,player,identity,progress,count) {
    const entry=f.entries.at(-1);
    const delta=player.finalDelta;
    openPanel('finale settlement',`
      <p>${progress}</p>
      ${identity}
      <h2 id="heading">${entry.answer?'«'+escape(entry.answer)+'»':'Нет ответа'}</h2>
      <p>Правильный ответ — ${escape(item.a)}</p>
      <p>Ставка · ${entry.stake.toLocaleString('ru-RU')}</p>
      <strong class="difference ${entry.correct?'hit':'miss'}">${entry.correct?'Верно':'Ошибка'} · ${signed(delta)}</strong>
      <div class="new-score">${(player.score-delta).toLocaleString('ru-RU')} → ${score(player)}</div>
      <button id="next-final" class="primary">${index+1===count?'Итоги финала':'Следующий ответ'}</button>
      <button id="revise-final" class="ghost">${icon('undo')} Исправить</button>`);
    addQuestionButton(item);
    $('revise-final').onclick=()=>{
      Game.reviseFinal();
      draw();
      showFinale(entry);
    };
    $('next-final').onclick=()=>{
      Game.nextFinal();
      results();
    };
  }

  function signed(n) {
    return (n>0?'+':'')+n.toLocaleString('ru-RU');
  }

  function ranking(players,stats,settled) {
    let place=0;
    return `<table class="ranking${stats?' with-topics':''}" aria-label="Рейтинг игроков">
      <thead><tr><th>№</th><th>Игрок</th><th>${settled?'Финал':'За набор'}</th><th>Всего</th>
        ${stats?'<th class="favorite">Больше верных</th><th class="least">Больше ошибок</th>':''}</tr></thead>
      <tbody>${players.map((p,i)=>{
        if(p.score!==players[i-1]?.score) place=i+1;
        const change=signed(settled?p.finalDelta:p.roundScore);
        return `<tr data-color="${p.avatar}">
          <td>${place}</td><th scope="row"><div>${face(p)+name(p)}</div></th>
          <td class="delta">${change}</td><td>${score(p)}</td>
          ${stats?topicNote(stats.get(p.id)):''}
        </tr>`;
      }).join('')}</tbody></table>`;
  }
  function continuePlaying(extra) {
    Game.continueGame(extra);
    const {round,rounds}=Game.state;
    boardPage=0;
    showTotal=false;
    $('round-note').hidden=false;
    $('round-note').textContent='Раунд '+round+' из '+rounds+'. Очки за раунд начинаются с нуля, общий счёт сохранён.';
    clearTimeout(roundNoteTimer);
    roundNoteTimer=setTimeout(()=>{
      $('round-note').hidden=true;
      if(!active && !draft) draw();
    },9000);
    close();
    showBoard();
    chime([523,659,784]);
  }
  function reviewFinal() {
    const {players,finale:f}=Game.state;
    openPanel('options',`<h2 id="heading">Проверка финала</h2>
      <p>Сверьте ответы и ставки с листками. Исправление пересчитает места и сбросит результат решающего вопроса.</p>
      <div class="log">${f.entries.map(e=>{
        const p=players.find(p=>p.id===e.id);
        return `<form class="correction">
          <b>${name(p)} · до финала ${p.score-p.finalDelta}</b>
          <label class="entry">Ответ<input maxlength="200" value="${escape(e.answer)}"></label>
          <label class="entry">Ставка<input type="number" min="0" max="${Math.max(0,p.score-p.finalDelta)}" required value="${e.stake}"></label>
          <label>Верно <input type="checkbox" ${e.correct?'checked':''}></label>
          <button class="secondary">Сохранить</button></form>`;
      }).join('')}</div><button class="primary" id="review-back">К результатам</button>`);
    modal.querySelectorAll('form').forEach((form,i)=>form.onsubmit=e=>{
      e.preventDefault();
      const [answer,stake,correct]=form.querySelectorAll('input');
      try { Game.correctFinal(f.entries[i].id,answer.value.trim(),stake.valueAsNumber,correct.checked);draw();results(false) }
      catch(err) { alert(err.message) }
    });
    $('review-back').onclick=()=>results(false);
  }
  function duel(top) {
    const {topic,duel:d}=Game.state.finale;
    const item=QUESTIONS[topic].finale[d.index];
    openPanel('finale',`<p>Решающий вопрос · ${top.map(p=>escape(p.name)).join(', ')}</p>
      <h2 id="heading">${escape(d.revealed?item.a:item.q)}</h2>
      <div id="question-media">${media(item,d.revealed)}</div>
      ${d.revealed?`<p>${escape(item.fact)}</p><div class="summary-list">${top.map(p=>`<button class="secondary">${name(p)}</button>`).join('')}</div><button id="again" class="ghost">Никто · ещё вопрос</button>`:'<button class="primary" id="solve">Показать ответ</button>'}`);
    if(d.revealed) addQuestionButton(item);
    if($('solve')) {
      setupMedia(item);
      $('solve').onclick=()=>{stopClip();Game.settleDuel();duel(top)};
    }
    if($('again')) $('again').onclick=()=>{Game.startDuel();duel(top)};
    modal.querySelectorAll('.summary-list button').forEach((b,i)=>b.onclick=()=>{Game.settleDuel(top[i].id);results()});
    onDismiss=()=>results(false);
  }
  function podium(winners) {
    return `<div class="podium" aria-label="Первое место">
      <div class="champions">${winners.map(p=>`<div>${face(p)}${name(p)}</div>`).join('')}</div>
      <div class="step">${image('trophy',0)}<strong>1</strong></div>
    </div>`;
  }
  function showDiploma(diplomas,index) {
    const {p,title,result}=diplomas[index];
    const last=index===diplomas.length-1;
    openPanel('diploma',`
      <div class="certificate" data-color="${p.avatar}">
        <p>Ёлки-квиз · Диплом</p>
        ${face(p)}
        <h2 id="heading">${escape(p.name)}</h2>
        <h3>${title}</h3>
        <strong>${result}</strong>
      </div>
      <p>${index+1} из ${diplomas.length}</p>
      <div class="award-actions">
        <button id="previous-diploma" class="ghost" ${index?'':'disabled'}>Назад</button>
        <button id="next-diploma" class="primary">${last?'К итогам':'Следующий диплом'}</button>
      </div>`);
    onDismiss=()=>results(false);
    $('previous-diploma').onclick=()=>showDiploma(diplomas,index-1);
    $('next-diploma').onclick=()=>last?onDismiss():showDiploma(diplomas,index+1);
  }
  async function saveRanking(players,retired,awards,champion) {
    const button=$('save-ranking');
    button.disabled=true;
    try {
      const all=[...players,...retired];
      // Electron разрешает экспорт с локальными картинками. В обычном браузере
      // при открытии index.html с диска оставляем текстовый вариант.
      const withImages=!!window.quizDesktop || location.protocol!=='file:' || !!window.QUIZ_ASSETS;
      const portraits=withImages ? all.map(p=>{
        const img=new Image();
        img.src=window.QUIZ_ASSETS?.['assets/player-'+p.avatar+'.webp'] || 'assets/player-'+p.avatar+'.webp';
        return img;
      }) : [];
      const logo=document.querySelector('h1 img');
      if(withImages) await Promise.all([logo,...portraits].map(img=>img.decode()));
      await document.fonts.ready;
      const canvas=document.createElement('canvas');
      const ctx=canvas.getContext('2d');
      const heights=all.map(p=>Math.max(124,76+44*awards.get(p.id).awards.length));
      canvas.width=1200;
      canvas.height=250+heights.reduce((sum,h)=>sum+h+16,0);
      const gradient=ctx.createLinearGradient(0,0,0,canvas.height);
      gradient.addColorStop(0,'#274c9d');
      gradient.addColorStop(1,'#051342');
      ctx.fillStyle=gradient;
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.textBaseline='middle';
      function write(text,x,y,size,color,align='left',width=850) {
        ctx.fillStyle=color;
        ctx.font='600 '+size+'px Rubik, sans-serif';
        ctx.textAlign=align;
        ctx.fillText(text,x,y,width);
      }
      if(withImages) ctx.drawImage(logo,370,15,460,145);
      else write('Ёлки-квиз',600,90,64,'#ffda66','center');
      write('Итоги игры',600,193,40,'#fff','center');
      let y=235, place=0;
      all.forEach((p,i)=>{
        const h=heights[i];
        const finished=i<players.length;
        if(p.score!==all[i-1]?.score) place=i+1;
        const winner=finished && (champion?champion.id===p.id:place===1);
        ctx.fillStyle=winner?'#3155a2':'#152f6b';
        ctx.beginPath();
        ctx.roundRect(35,y,1130,h,24);
        ctx.fill();
        if(withImages) ctx.drawImage(portraits[i],112,y+14,96,96);
        else write([...p.name][0].toUpperCase(),160,y+62,58,'#c4dbff','center',96);
        if(finished) write(place+'.',75,y+52,34,'#ffda66','center');
        write(p.name,230,y+44,36,'#fff','left',520);
        const status=!finished?'Завершил раньше':winner && champion?'Победа в дуэли':'';
        if(status) write(status,910,y+44,23,'#c4dbff','right',240);
        write(p.score.toLocaleString('ru-RU'),1120,y+44,36,'#ffda66','right',180);
        awards.get(p.id).awards.forEach(({title,result},j)=>{
          write(title,230,y+88+j*44,28,'#c4dbff','left',580);
          write(result,1120,y+88+j*44,27,'#fff','right',320);
        });
        y+=h+16;
      });
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(!blob) throw Error('Не удалось создать PNG');
      const link=document.createElement('a');
      link.download='Ёлки-квиз · Итоги игры.png';
      link.href=URL.createObjectURL(blob);
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    } catch {
      button.textContent='Не удалось сохранить · Повторить';
    } finally {
      button.disabled=false;
    }
  }

  function announceLeader(text) {
    const note=document.createElement('div');
    note.className='leader-note';
    note.setAttribute('role','status');
    note.textContent=text;
    modal.prepend(note);
    setTimeout(()=>{note.remove(); syncTV()},2200);
  }
  function results(celebrate=true,announcement='') {
    const {players,played,total,pack,round,rounds,upcoming,finale}=Game.state;
    if(finale && finale.phase!=='done') return showFinale();
    const available=Game.extraPacks;
    players.sort((a,b)=>b.score-a.score);
    const complete=!!finale || played.length===total;
    const final=complete && !upcoming.length;
    const offer=final && !Game.practicing && !finale && Game.state.grandFinal;
    const top=players.filter(p=>p.score===players[0].score);
    const champion=top.find(p=>p.id===finale?.duel?.winner);
    const retired=Game.state.retired;
    const stats=Game.topicStats;
    const title=champion?'Победа в дуэли · '+escape(champion.name):!complete?'Результаты':!final?'Итоги раунда '+round:
      !finale && players.every(p=>p.score===0)?'Игра окончена':top.length>1?'Ничья!':'Первое место — '+escape(top[0].name)+'!';
    const next=upcoming[0];
    const canExtend=available.length>0;
    openPanel('options results'+(players.length>4?' large':''),`
      ${final && Game.state.effects && (finale || players.some(p=>p.score))?podium(champion?[champion]:top):final?image('trophy',0):''}
      <h2 id="heading">${title}</h2>
      <p>${Game.practicing?'Тест':'Набор'} ${packLabel(pack)} · ${rounds>1?'Раунд '+round+' из '+rounds+' · ':''}Вопросов ${(round-1)*total+played.length} из ${rounds*total}${finale?' · Финал — '+escape(QUESTIONS[finale.topic].topic):''}</p>
      ${ranking(players,final?stats:null,!!finale)}
      ${retired.length?'<h3>Завершили раньше</h3>'+ranking(retired,stats,false):''}
      ${final && Game.state.awards?`<div class="award-actions">
        <button id="diplomas" class="secondary">${icon('star')}Дипломы</button>
        <button id="save-ranking" class="secondary">Сохранить рейтинг · PNG</button>
      </div>`:''}
      <details class="instructions"><summary>Сложность по стоимости</summary>${difficulty()||"Пока нет ходов"}</details>
      <details class="instructions"><summary>Точность по темам</summary><div class="log">${[...players,...retired].map(p=>`<h3>${name(p)}</h3>${stats.get(p.id).breakdown.filter(t=>t.correct+t.errors).map(t=>`<p>${escape(currentTopic(t.topic).topic)} · ${t.correct}/${t.correct+t.errors} (${Math.round(100*t.correct/(t.correct+t.errors))}%) · штрафов ${t.penalties}</p>`).join('')||'Нет ответов'}`).join('')}</div></details>
      ${finale?'<button class="secondary" id="review-final">Проверить и исправить финал</button>':''}
      ${finale && top.length>1 && !champion?'<button class="primary" id="duel">Решающий вопрос</button>':''}
      ${!finale && !Game.practicing?'<button class="ghost" id="round-roster">Изменить состав</button>':''}
      ${offer?`<div class="final-offer">
        <button id="start-final" class="primary">Большой новогодний финал</button>
        <p>Темы из этой партии. Один вопрос с тайными ставками. После старта финала добавить набор уже нельзя.</p>
      </div>`:''}
      <div class="result-actions">
        ${canExtend?'<button id="choose-extra" class="secondary">'+icon('grid')+'Выбрать наборы для продолжения</button>':''}
        ${complete && !Game.practicing && !finale?(final && !canExtend?'<p>Для этих тем не осталось несыгранных наборов.</p>':
          `<button id="continue-pack" class="${offer?'secondary':'primary'}">${final?'Добавить набор '+packLabel(available[0]):'Дальше · Набор '+packLabel(next)}</button>`):''}
        ${final || !complete?`<button id="back" class="${canExtend?'ghost':'primary'}">${final?(Game.practicing?'Другой тест':'Новая игра'):'Продолжить игру'}</button>`:''}
        ${complete?'<button id="return" class="ghost">К полю</button>':''}
      </div>`);
    if(complete) bookmarks();
    if(final && Game.state.awards) {
      const awards=Game.achievements;
      const all=[...players,...retired];
      const diplomas=all.flatMap(p=>awards.get(p.id).awards.map(award=>({p,...award})));
      $('diplomas').disabled=!diplomas.length;
      $('diplomas').onclick=()=>showDiploma(diplomas,0);
      $('save-ranking').onclick=()=>saveRanking(players,retired,awards,champion);
    }
    if(announcement) announceLeader(announcement);
    if($('round-roster')) $('round-roster').onclick=()=>editPlayers(undefined,()=>{draw();results(false)},true);
    if($('review-final')) $('review-final').onclick=reviewFinal;
    if($('duel')) $('duel').onclick=()=>{if(!finale.duel) Game.startDuel();duel(top)};
    if(offer) $('start-final').onclick=()=>{
      Game.startFinale();
      showBoard();
      showFinale();
      chime([523,659,784,1046]);
    };
    if(canExtend) $('choose-extra').onclick=()=>choosePacks(available);
    if($('continue-pack')) $('continue-pack').onclick=()=>continuePlaying();
    if($('back')) $('back').onclick=()=>{
      close();
      if(complete && Game.practicing) switchTest();
      else if(complete && !draft) showSetup();
      else if(!complete && draft) showBoard();
    };
    if(complete) {
      $('return').onclick=()=>{close();showBoard()};
      if(!celebrate) return;
      if(!final) return chime([523,659,784]);
      if(Game.state.effects && !minimalMotion()) {
        const fireworks=document.createElement('div');
        fireworks.className='fireworks';
        fireworks.setAttribute('aria-hidden','true');
        const bursts=quality==='light'?2:4;
        for(let i=0;i<bursts;i++) {
          const burst=document.createElement('i');
          burst.style.setProperty('--delay',i*.36+'s');
          fireworks.append(burst);
        }
        modal.prepend(fireworks);
        const shower=document.createElement('div');
        shower.className='confetti';
        shower.setAttribute('aria-hidden','true');
        const count=quality==='full'?42:quality==='light'?8:22;
        for(let i=0;i<count;i++) {
          const bit=document.createElement('i');
          bit.style.left=Math.random()*100+'%';
          bit.style.animationDelay=Math.random()*.7+'s';
          bit.style.background=['#ffe374','#75fff1','#fb7886','#b999ff','#fff'][i%5];
          shower.append(bit);
        }
        modal.prepend(shower);
        setTimeout(()=>{fireworks.remove();shower.remove()},2700);
      }
      chime([523,659,784,1046,784,1046]);
    }
  }
  function checkRoster(roster,setup,state,practicing) {
    const invalid=roster.findIndex(p=>!p.name.trim() || (!practicing && Game.defaultName(p.name)));
    const removed=setup || !state.started?[]:state.players.filter(p=>!roster.some(d=>d.id===p.id));
    return {invalid,removed};
  }
  function editPlayers(focus,proceed,between=false) {
    const setup=between?null:draft;
    if(Game.state.finale && !setup) {
      close();
      return toast('Состав финала закреплён. Измените игроков в новой игре.');
    }
    const roster=(setup?.players??Game.state.players).map(p=>({...p}));
    if(setup && Phones.enabled() && !phonePlayers().length) roster.splice(1);
    const canChangeAvatar=!!setup || Game.canChangeAvatar;
    if(!Game.practicing) roster.forEach(p=>{if(Game.defaultName(p.name)) p.name=''});
    const animals=['Лисёнок','Белый медведь','Зайка','Олень','Пингвин','Котёнок','Медвежонок','Волчонок','Снеговик','Выдра','Совёнок'];
    const victories=setup?Game.victories:Game.state.wins;
    const available=8+Game.unlocks.filter(n=>n<=victories).length;
    openPanel('options editor',`
      <h2 id="heading">${proceed && !between?'Кто играет?':'Игроки'}</h2>
      <p>${proceed && !between?'Введите имена или названия команд перед началом игры. Лишних игроков можно убрать крестиком.':'Впишите имена или названия команд.'}</p>
      <p class="power-intro">${canChangeAvatar?'Нажмите на аватар, чтобы сменить персонажа и его способность.':'Аватар и способность закреплены до конца набора.'}</p>
      <form id="roster">
        <div id="rows"></div><div id="returning"></div>
        <button class="ghost" type="button" id="add">${icon('plus')}Добавить игрока</button>
        <p id="error" role="alert"></p>
        <button class="primary" type="submit">${proceed && !between?'Начать игру':'Сохранить'}</button>
      </form>`);
    function abilityLabel(avatar) {
      const [icon,title]=abilities[Game.powerSet(avatar)[0]];
      return icon+' '+title;
    }
    function describePower(avatar) {
      const [icon,title,effect]=abilities[Game.powerSet(avatar)[0]];
      return `${icon} <b>${title}</b> · ${effect}`;
    }
    function avatarPreview(avatar) {
      const status=Game.state.powers?'':' · Способности выключены';
      return animals[avatar]+' · '+describePower(avatar)+status;
    }
    function renderRows(focus, picker) {
      syncTV();
      $('rows').innerHTML=roster.map((p,i)=>`
        <div class="edit-row" data-color="${p.avatar}">
          <button type="button" class="avatar" data-ability="${abilityLabel(p.avatar)}" ${canChangeAvatar?'':'disabled'} aria-label="${canChangeAvatar?'Сменить аватар, сейчас ':''}${animals[p.avatar]}">${face(p)}</button>
          <input required maxlength="18" aria-label="Имя игрока ${i+1}" placeholder="Имя или команда" autocomplete="off" value="${escape(p.name)}">
          <button type="button" class="ghost remove" aria-label="Убрать игрока ${i+1}" ${roster.length===1?'disabled':''}>${icon('close')}</button>
        </div>
        ${Game.state.powers?`<small class="roster-powers">${describePower(p.avatar)}</small>`:''}
        ${i===picker?`<div class="picker">${animals.map((a,j)=>{
          const locked=j>=available;
          const title=locked?a+' · побед для открытия — '+Game.unlocks[j-8]:a;
          const description=title+' · '+abilities[Game.powerSet(j)[0]].slice(1).join(' · ');
          return `<button type="button" data-ability="${abilityLabel(j)}" aria-label="${description}" aria-pressed="${j===p.avatar}" ${locked?'disabled':''}>${image('player',j)}${locked?icon('lock'):''}</button>`;
        }).join('')}</div>
        <div class="avatar-preview" role="status">${avatarPreview(p.avatar)}</div>
        <small class="victories">Побед у компании — ${victories}${available<animals.length?' · '+animals[available]+' за '+Game.unlocks[available-8]+(available===10?' побед':' победы'):''}</small>`:''}`).join('');
      const absent=setup?[]:Game.state.retired.filter(p=>!roster.some(r=>r.id===p.id));
      $('returning').innerHTML=absent.map(p=>`<button type="button" class="ghost" ${roster.length>=8?'disabled':''}>Вернуть · ${escape(p.name)} · ${p.score}</button>`).join('');
      [...$('returning').children].forEach((el,i)=>el.onclick=()=>{roster.push({...absent[i]}); renderRows()});
      $('add').hidden=roster.length>=8;
      $('error').textContent='';
      [...$('rows').querySelectorAll('.edit-row')].forEach((el,i)=>{
        const input=el.querySelector('input');
        input.oninput=()=>{ roster[i].name=input.value; $('error').textContent=''; syncTV() };
        el.querySelector('.avatar').setAttribute('aria-expanded',String(i===picker));
        if(canChangeAvatar) el.querySelector('.avatar').onclick=()=>renderRows(undefined,i===picker?undefined:i);
        el.querySelector('.remove').onclick=()=>{
          roster.splice(i,1);
          renderRows();
        };
        if(i===focus) { input.focus(); input.select() }
      });
      const preview=modal.querySelector('.avatar-preview');
      const showPower=j=>{
        preview.innerHTML=avatarPreview(j);
      };
      const choices=modal.querySelector('.picker');
      if(choices) {
        choices.onpointerleave=()=>showPower(roster[picker].avatar);
        [...choices.children].forEach((button,j)=>{
          button.onpointerenter=button.onfocus=()=>showPower(j);
          button.onclick=()=>{
            roster[picker].avatar=j;
            renderRows();
          };
        });
      }
    }
    renderRows(focus);
    $('add').onclick=()=>{
      const avatar=animals.slice(0,available).findIndex((a,j)=>!roster.some(p=>p.avatar===j));
      roster.push({name:'',avatar});
      renderRows(roster.length-1);
    };
    $('roster').onsubmit=e=>{
      e.preventDefault();
      const {invalid,removed}=checkRoster(roster,setup,Game.state,Game.practicing);
      if(invalid>=0) {
        const input=$('rows').querySelectorAll('input')[invalid];
        input.focus();
        input.select();
        $('error').textContent='Укажите имя или название команды вместо номера игрока.';
        return;
      }
      if(removed.length && !window.confirm('Убрать из активной игры? Очки и статистика сохранятся. '+removed.map(p=>p.name).join(', ')+'?')) return;
      try {
        saveRoster(roster,setup);
        close();
        if(proceed) proceed();
        else draw();
      } catch(err) { $('error').textContent=err.message }
    };
  }
})();
