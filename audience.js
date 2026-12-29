// Второе окно не запускает игру и не читает её хранилище.
// Передаём только публичные элементы, без формы ведущего и банка вопросов.
function createAudience(onDisconnect) {
  'use strict';
  let screen, doc, stage, watch, lastScores;
  const host = id => document.getElementById(id);
  const copy = node => doc.importNode(node,true);
  function connected() {
    try { return !!screen && !screen.closed && screen.document === doc }
    catch { return false }
  }
  function stop() {
    clearInterval(watch);
    if(connected()) screen.close();
    screen=doc=stage=null;
    lastScores=null;
  }
  function open() {
    if(connected()) return true;
    stop();
    if(window.quizDesktop && !window.quizDesktop.chooseTV()) return false;
    screen=window.open('','_blank','popup,width=1200,height=740');
    if(!screen) return false;
    doc=screen.document;
    doc.documentElement.lang='ru';
    doc.title='Ёлки-квиз · Экран игроков';
    for(const node of document.querySelectorAll('head style, head link[rel="stylesheet"], head link[rel="icon"]')) {
      doc.head.append(copy(node));
    }
    doc.body.className='audience';
    const lights=copy(host('lights'));
    lights.querySelector('button').remove();
    stage=doc.createElement('main');
    doc.body.append(lights,stage);
    if(!window.quizDesktop && doc.fullscreenEnabled) {
      const expand=copy(host('fullscreen'));
      expand.hidden=false;
      expand.title='На весь экран';
      expand.onclick=()=>doc.documentElement.requestFullscreen().catch(()=>{expand.title='Используйте полноэкранный режим браузера'});
      doc.body.append(expand);
    }
    screen.addEventListener('resize',fit);
    doc.fonts.ready.then(fit);
    watch=setInterval(()=>{
      if(connected()) return;
      stop();
      onDisconnect();
    },500);
    return true;
  }
  window.quizDesktop?.onTVLost?.(()=>{
    if(!screen) return;
    stop();
    onDisconnect();
  });
  window.addEventListener('pagehide',stop);

  function fit() {
    if(!connected()) return;
    stage.style.zoom=1;
    const ratio=Math.min(1,screen.innerHeight/stage.scrollHeight,screen.innerWidth/stage.scrollWidth);
    if(ratio<1) stage.style.zoom=ratio;
  }
  function clock() {
    if(!connected()) return;
    for(const id of ['counter','final-prompt','final-clock','break-clock','received','seat-time']) {
      const src=host(id), dest=doc.getElementById(id);
      if(!src || !dest) continue;
      if(id==='final-clock') {
        dest.style.cssText=src.style.cssText;
        dest.className=src.className;
        dest.firstElementChild.textContent=src.textContent;
      } else dest.textContent=src.textContent;
    }
    const fill=doc.getElementById('fill');
    if(fill && host('fill')) {
      fill.style.width=host('fill').style.width;
      fill.closest('.clock').className=host('counter').parentElement.className;
    }
  }

  function showLoss(card,players) {
    // Сравниваем видимые суммы. Защита, отмена и повторная отрисовка не показывают штраф.
    const player=players.find(p=>p.roundScore<lastScores?.get(p.id));
    if(!player) return;
    const loss=doc.createElement('div');
    loss.className='score-loss';
    const amount=doc.createElement('strong');
    amount.textContent='−'+(lastScores.get(player.id)-player.roundScore).toLocaleString('ru-RU');
    const who=doc.createElement('span');
    who.textContent=player.name;
    loss.append(who,amount);
    card.append(loss);
    screen.setTimeout(()=>loss.remove(),1600);
  }
  function showRoster(card,modal) {
    function ability(source) {
      const label=doc.createElement('small');
      label.textContent=source.dataset.ability;
      return label;
    }
    const rows=doc.createElement('div');
    rows.className='choices';
    const picker=modal.querySelector('.picker');
    for(const [i,row] of [...modal.querySelectorAll('.edit-row')].entries()) {
      const avatar=row.querySelector('.avatar');
      const button=doc.createElement('button');
      button.dataset.color=row.dataset.color;
      button.disabled=avatar.disabled;
      button.setAttribute('aria-expanded',avatar.getAttribute('aria-expanded'));
      const name=doc.createElement('span');
      name.className='name';
      name.textContent=row.querySelector('input').value.trim() || 'Игрок '+(i+1);
      const info=doc.createElement('span');
      info.append(name,ability(avatar));
      button.append(copy(avatar.querySelector('img')),info);
      button.onclick=()=>avatar.click();
      rows.append(button);
    }
    card.append(rows);
    if(picker) {
      const choices=copy(picker);
      [...choices.children].forEach((button,i)=>{
        button.append(ability(button));
        button.onclick=()=>picker.children[i].click();
      });
      card.append(choices,copy(modal.querySelector('.avatar-preview')));
    }
  }
  function render(scores,players,topics) {
    if(!connected()) return;
    const modal=host('modal');
    const card=doc.createElement('section');
    const logo=copy(document.querySelector('h1 img'));
    const matches=selector=>modal.open && modal.matches(selector);
    function include(selectors) {
      for(const node of modal.querySelectorAll(selectors)) card.append(copy(node));
    }
    const round=matches('.round:not(.finale)');
    const notice=round && modal.querySelector('.power-announcement');
    const previous=doc.querySelector('.power-announcement');
    if(previous?.textContent!==notice?.textContent) {
      previous?.remove();
      if(notice) doc.body.append(copy(notice));
    }
    if(!round) lastScores=null;
    stage.className='';
    stage.inert=!matches('.editor');
    doc.body.dataset.quality=document.body.dataset.quality;
    doc.body.classList.toggle('quiet',document.body.classList.contains('quiet'));
    if(matches('.editor')) {
      include('#heading,.power-intro');
      showRoster(card,modal);
    } else if(matches('.rehearsal')) {
      include('.test-picture');
    } else if(matches('.intermission')) {
      include('#heading,#break-clock,.break-chooser,.break-scores');
    } else if(matches('.phone-setup')) {
      include('#heading, img, p');
    } else if(round) {
      include(':scope > :is(.meta,.gift-note,h2,.fact,.credited,.deductions,.saved-by-shield,.clue,.emoji-clue,.film-quote,#question-media,.next-chooser), .question-side > :is(.meta,.gift-note,h2,#seat-time,#question-media), .control-side > .clock');
      card.querySelectorAll('button').forEach(button=>button.remove());
      showLoss(card,players);
      lastScores=new Map(players.map(p=>[p.id,p.roundScore]));
    } else if(matches('.event')) {
      include('.parcel, #heading, .gift-price, .unwrapped > p, #gift-action > h3, #gift-action > p, #bids > p:first-child, #bids .bid-info');
    } else if(matches('.bets.phone-final')) {
      include('.meta,#heading,#received');
    } else if(matches('.finale')) {
      include(':scope > :is(h2,p:not(#waiting-players),.meta,.final-player,.final-topics,.limits,#final-clock,.solution,.difference,.new-score,.leader-note,#question-media,.clue)');
      card.querySelectorAll('#question-media button').forEach(button=>button.remove());
    } else if(matches('.diploma')) {
      include('.certificate');
    } else if(matches('.results')) {
      include(':scope > :is(img,h2,h3,p,.ranking,.confetti,.podium,.leader-note,.fireworks)');
    } else if(topics) {
      card.className='tv-card tv-setup';
      card.innerHTML=topics;
      stage.replaceChildren(card);
      fit();
      return;
    } else if(!host('playfield').hidden) {
      const field=copy(host('playfield'));
      field.querySelectorAll('footer,#change-chooser,#board-powers,#break,#forecast,#party-rules,#deferred,#board-size,#board-prev,#board-next,#total-score').forEach(node=>node.remove());
      stage.className='tv-board';
      stage.replaceChildren(logo,field);
      fit();
      return;
    } else {
      stage.className='tv-welcome';
      stage.replaceChildren(logo);
      return;
    }
    card.className='tv-card '+modal.className;
    const video=modal.querySelector('video');
    let mirror=card.querySelector('video');
    const previousVideo=stage.querySelector('video');
    if(mirror && previousVideo && previousVideo.src===mirror.src) {
      mirror.replaceWith(previousVideo);
      mirror=previousVideo;
    }
    if(video && mirror) {
      mirror.muted=true;
      if(Math.abs(mirror.currentTime-video.currentTime)>.12) mirror.currentTime=video.currentTime;
      if(video.paused) mirror.pause();
      if(!video.paused) mirror.play().catch(()=>{});
    }
    stage.replaceChildren(card);
    if(round) {
      const scoreboard=copy(scores);
      const responder=scoreboard.querySelector('.buzzed .name');
      const power=modal.querySelector('#powers-panel .sent span');
      if(responder && power) {
        const label=copy(power);
        label.className='active-power';
        responder.append(label);
      }
      stage.append(scoreboard);
    }
    fit();
  }
  function announce(text) {
    if(!connected()) return;
    doc.querySelector('.leader-note')?.remove();
    const note=doc.createElement('div');
    note.className='leader-note';
    note.textContent=text;
    doc.body.append(note);
    screen.setTimeout(()=>note.remove(),2100);
  }
  function flash(color) {
    if(!connected()) return;
    const lights=doc.getElementById('lights');
    if(color) lights.dataset.flash=color;
    else delete lights.dataset.flash;
  }
  return {open,stop,connected,render,clock,flash,announce,focus:()=>screen.focus()};
}
