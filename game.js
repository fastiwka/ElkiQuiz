(() => {
  'use strict';

  const STORE = 'novogodnyaya-igra.v1';
  const values = Object.freeze([100, 200, 400, 600, 800, 1000]);
  const timers = [0, 15, 30, 45, 60, 90];
  const defaultTopics = [0,1,2,3,4,5,6];
  const packCount = window.QUESTIONS[0].packs.length;
  const companyId = window.QUESTIONS.length, mediaId = companyId+1;
  // Оставляем пропуск в нумерации, чтобы не сдвигать личные темы из сохранений.
  const customId = index => index === 0 ? companyId : mediaId + index;
  const customIndex = id => id === companyId ? 0 : id - mediaId;
  const isCustom = id => id === companyId || id > mediaId;
  const powers = ['hint','last','anagram','edges','vowels','initials','immune','middle','ends','consonants','pair'];
  // Старые ходы сохраняют свои очки и номера вопросов после загрузки.
  const savedPowers = [...powers,'length','firstVowel','time','retry','double','swap'];
  const defaultOn = ['winnerChooses','surprises','effects','awards','grandFinal'];
  function companyTopic(items) {
    if (!Array.isArray(items) || items.length!==values.length) throw Error('Заполните шесть вопросов.');
    return items.map(({q,a,photo})=>{
      if (typeof q!=='string' || !q.trim() || q.length>300 || typeof a!=='string' || !a.trim() || a.length>150)
        throw Error('Укажите вопрос и ответ в каждой ячейке.');
      if (photo!==undefined && (typeof photo!=='string' || photo.length>450000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(photo)))
        throw Error('Проверьте размер и формат фотографии.');
      return {q:q.trim(),a:a.trim(),photo,fact:''};
    });
  }
  function customTopic({topic,items}) {
    if (typeof topic !== 'string' || !topic.trim() || topic.length > 40)
      throw Error('Введите название темы до 40 символов.');
    return {topic:topic.trim(),items:companyTopic(items)};
  }
  function restoreTopics(list,legacy) {
    if (list === undefined) return legacy ? [customTopic({topic:'Своя компания',items:legacy})] : [];
    return list.map(entry=>entry===null ? null : customTopic(entry));
  }
  const validKey = (key, topics) => typeof key === 'string' && /^(?:0|[1-9][0-9]*)-[0-5]$/.test(key)
    && topics.includes(Number(key.split('-')[0]));
  const points = key => values[Number(key.split('-')[1])];
  const validId = id => typeof id === 'string' && id.trim().length > 0;
  const defaultName = name => /^игрок\s*№?\s*\d+$/i.test(name.trim());
  const unlocks = [2,3,5];
  const unlockedCount = wins=>unlocks.filter(n=>n<=wins).length;

  function checkNames(players) {
    if (players.some(p => defaultName(p.name))) throw Error('Замените «Игрок 1», «Игрок 2» и другие номера именами или названиями команд.');
  }

  function supports(pack,topic) {
    if (topic===mediaId) return false;
    if (topic>=companyId) return pack>=0 && pack<packCount;
    const row=window.QUESTIONS[topic];
    return !!row?.packs[pack-((row.firstPack ?? 1)-1)];
  }
  function selection(pack, topics, custom=[]) {
    if (!Number.isInteger(pack) || pack < 0 || pack >= packCount) throw Error('Выберите доступный набор.');
    if (!Array.isArray(topics) || !topics.length ||
        new Set(topics).size !== topics.length ||
        !topics.every(t => Number.isInteger(t) && t >= 0 && supports(pack,t) &&
          (!isCustom(t) || custom[customIndex(t)]))) {
      throw Error('Выберите доступные для этого набора темы.');
    }
    return {pack, topics: [...topics]};
  }

  // В предыдущие партии входят только зачтённые ходы. Текущую историю ещё можно отменять.
  function archive(saved, custom=[]) {
    const topics = window.QUESTIONS.map((_,i)=>i).concat(custom.map((_,i)=>customId(i)));
    return Array.from({length:packCount}, (_,i) => {
      const keys = saved?.[i];
      return Array.isArray(keys) ? [...new Set(keys.filter(key => validKey(key,topics)))] : [];
    });
  }

  function roster(players, reserved = [], unlocked = 0) {
    if (!Array.isArray(players) || !players.length || players.length > 8) {
      throw Error('В игре может быть от 1 до 8 игроков.');
    }
    const ids = new Set();
    const names = new Set();
    const taken = new Set([...reserved, ...players.map(p => p?.id)]);
    let next = 1;
    return Array.from(players, player => {
      const name = typeof player?.name === 'string' ? player.name.trim() : '';
      if (!name || name.length > 18) throw Error('Введите имя длиной от 1 до 18 символов.');
      const lower = name.toLowerCase();
      if (names.has(lower)) throw Error('Имена игроков должны отличаться.');
      names.add(lower);
      const { avatar } = player;
      if (!Number.isInteger(avatar) || avatar < 0 || avatar >= 8+unlocked) throw Error('Выберите доступный аватар игрока.');
      let { id } = player;
      if (id == null) {
        while (taken.has('p' + next)) next++;
        id = 'p' + next++;
      }
      if (!validId(id) || ids.has(id)) throw Error('Проверьте список игроков.');
      ids.add(id);
      return { id, name, avatar };
    });
  }

  // Сохраняем границы слов, знаки чисел и десятичные разделители.
  function answerKey(text) {
    return text.normalize('NFC').toLowerCase().replaceAll('ё','е')
      .replace(/[«»„“”"]/g,'').replace(/[’‘]/g,"'").replace(/[−–—]/g,'-')
      .replace(/(\d),(?=\d)/g,'$1.').replace(/\s*\+\s*/g,'+')
      .replace(/[!?…]+|[.,:](?!\d)/g,' ').replace(/\s+/g,' ').trim();
  }

  const rules = ['winnerChooses', 'penalties', 'ordered', 'blitz', 'singleAttempt', 'alternate', 'autoCheck', 'surprises','powers','phones','effects','awards','grandFinal','tutorial','readFirst','rotation','largeBoard','tvPreferred'];
  const frequencies = [10, 25, 50, 100];
  const soloGifts = ['double', 'risk', 'shield'];
  const gifts = [...soloGifts, 'cat', 'freeze', 'auction', 'union'];
  const pairGifts = gifts.filter(type=>type!=='union');
  const availableGifts = players => players.length === 1 ? soloGifts : players.length === 2 ? pairGifts : gifts;
  function options(config) {
    const {seconds, sound, music=true} = config;
    if (!timers.includes(seconds)) throw Error('Выберите время из списка.');
    if (typeof sound !== 'boolean') throw Error('Проверьте настройку звука.');
    const {frequency = 25} = config;
    if (!frequencies.includes(frequency)) throw Error('Выберите частоту сюрпризов.');
    if (typeof music !== 'boolean') throw Error('Проверьте настройку музыки.');
    const result = {seconds, sound, music, frequency};
    for (const key of rules) {
      if (config[key] !== undefined && typeof config[key] !== 'boolean') throw Error('Проверьте правила игры.');
      result[key] = config[key] ?? defaultOn.includes(key);
    }
    return result;
  }

  // Сыгранные вопросы удалённой темы остаются в журнале и счёте.
  const retiredQuestion = key => key.startsWith(mediaId+'-');
  const playedKeys = game => game.history.map(turn=>turn.key).filter(key=>!retiredQuestion(key));
  const boardComplete = game => playedKeys(game).length === game.topics.length * values.length;

  function blockedTopic() {
    if (!state.alternate || !state.history.length) return null;
    const played=playedKeys(state);
    if (!played.length) return null;
    const last = Number(played.at(-1).split('-')[0]);
    const otherPlayed = played.filter(key => !key.startsWith(last+'-')).length;
    return otherPlayed < (state.topics.length-1)*values.length ? last : null;
  }

  function validMisses(misses, playerId) {
    return Array.isArray(misses) && misses.length <= 8 && misses.every(validId)
      && new Set(misses).size === misses.length && !misses.includes(playerId);
  }

  // Решение фиксируется до показа текста вопроса. Из ставок выводим победителя сами.
  function giftRules(key, type, choice, players, penalties) {
    const base = points(key);
    let value = base, responders = players.map(p => p.id), forced = false;
    const {ownerId, targetId, risk, bids} = choice;
    if (['shield','risk','cat','freeze','union'].includes(type) && !responders.includes(ownerId))
      throw Error('Укажите, кто выбрал вопрос.');
    if (['cat','freeze','union'].includes(type) && (!responders.includes(targetId) || targetId === ownerId))
      throw Error('Выберите другого игрока.');
    if (type === 'double') value *= 2;
    if (type === 'cat') responders = [targetId];
    if (type === 'freeze') responders = responders.filter(id => id !== targetId);
    if (type === 'union') responders = [ownerId, targetId];
    if (type === 'risk') {
      if (typeof risk !== 'boolean') throw Error('Решите, будете ли рисковать.');
      if (risk) {
        value *= 3;
        responders = [ownerId];
        forced = true;
      }
    }
    if (type === 'auction') {
      if (!Array.isArray(bids) || bids.length !== players.length ||
          !bids.every(n => Number.isSafeInteger(n) && n >= 0 && n%100 === 0))
        throw Error('Ставки с шагом 100. Пустое поле — пас.');
      value = Math.max(...bids);
      if (!value) return giftRules(key,null,{},players,penalties);
      if (bids.indexOf(value) !== bids.lastIndexOf(value)) throw Error('Ставки совпали. Определите одного лидера торгов.');
      responders = [players[bids.indexOf(value)].id];
      forced = true;
    }
    const penalty = forced ? (type === 'risk' ? base*2 : value) : penalties ? value : 0;
    return {type, value, penalty, responders, forced, ownerId, targetId, risk};
  }

  function restoreGifts(saved, topics, players) {
    const entries = {};
    for (const [key, event] of Object.entries(saved ?? {})) {
      if (!validKey(key,topics)) continue;
      if (event === null) entries[key] = null;
      else if (availableGifts(players).includes(event?.type)) {
        entries[key] = {type:event.type};
        if (event.choice) {
          try {
            giftRules(key,event.type,event.choice,players,false);
            entries[key].choice = event.choice;
          } catch { /* Состав изменился. Для того же подарка нужно выбрать заново. */ }
        }
      }
    }
    return entries;
  }

  // После раскрытия зачёт относится к тем, кто играл на момент вопроса.
  // Очередь восстанавливается по истории, в том числе после отмены и смены набора.
  function firstSeat(game,key) {
    if (!game.rotation || game.blitz || game.players.length<2) return;
    const event=game.surprises && game.events[key];
    if (event?.choice && giftRules(key,event.type,event.choice,game.players,game.penalties).responders.length===1) return;
    const previous=[...game.completed,game].flatMap(round=>round.history).findLast(t=>t.firstSeat);
    const index=game.players.findIndex(p=>p.id===previous?.firstSeat);
    return game.players[(index+1)%game.players.length].id;
  }

  function captureTurn(game,key,enabled=game.surprises) {
    const event=enabled && game.events[key];
    return {firstSeat:firstSeat(game,key),ids:game.players.map(p=>p.id),chooserId:currentChooser(game),penalties:game.penalties,singleAttempt:game.singleAttempt,
      surprises:game.surprises,event:event?.choice ? event : null};
  }

  function turnRules(key,context) {
    const {ids,event,penalties}=context;
    return giftRules(key,event?.type??null,event?.choice??{},ids.map(id=>({id})),penalties);
  }

  function validateContext(key,context,all) {
    const {ids,event,penalties,singleAttempt,surprises,chooserId}=context;
    if (!Array.isArray(ids) || !ids.length || ids.length>8 || new Set(ids).size!==ids.length ||
        (context.firstSeat!==undefined && !ids.includes(context.firstSeat)) || !ids.every(id=>all.some(p=>p.id===id)) || (chooserId!=null && !ids.includes(chooserId)) ||
        ![penalties,singleAttempt,surprises].every(v=>typeof v==='boolean') ||
        (event && (!gifts.includes(event.type) || !event.choice))) throw Error('Некорректные данные хода.');
    turnRules(key,context);
  }

  function publicTurn({attempts,chooserId,previousChooserId,mistakes,context,review,...turn}) {
    if (turn.actions) turn.actions=turn.actions.map(a=>({...a}));
    if (turn.immune) turn.immune=[...turn.immune];
    if (turn.penalized) turn.penalized = [...turn.penalized];
    if (turn.protectedIds) turn.protectedIds = [...turn.protectedIds];
    return turn;
  }

  function errorsIn({mistakes=[],penalized=[],protectedIds=[]}) {
    return new Set([...mistakes,...penalized,...protectedIds]);
  }

  function validActions(actions, key) {
    return Array.isArray(actions) && actions.length<=8 && new Set(actions.map(a=>a.id)).size===actions.length &&
      actions.every(({id,power,pack})=>validId(id) && savedPowers.includes(power) &&
        (power==='swap' ? Number.isInteger(pack) && Number(key.split('-')[0])<companyId && supports(pack,Number(key.split('-')[0])) : pack===undefined));
  }
  function powerUses(id) {
    return [...state.completed,state].flatMap(round=>round.history).concat(Object.values(state.pending))
      .flatMap(turn=>turn.actions??[]).filter(a=>a.id===id).map(a=>a.power);
  }
  function validHistory(history, topics, all) {
    const seen = new Set();
    const scores = new Map();
    for (const { key, playerId, firstSeat, context, type, penalized = [], attempts = [], chooserId, previousChooserId, bonusId, mistakes,
                 value, penalty, shieldId, protectedIds = [], immune=[], actions=[], bonusValue, price, review, bookmark } of history) {
      if (bookmark!==undefined && (typeof bookmark!=='string' || bookmark.length>200)) return false;
      if (!validKey(key, topics) || seen.has(key) || (playerId !== null && !validId(playerId))) return false;
      if (context && firstSeat!==context.firstSeat) return false;
      if (firstSeat!==undefined && !all.some(p=>p.id===firstSeat)) return false;
      if (!validActions(actions,key) || (bonusValue!==undefined && (!bonusId || !Number.isInteger(bonusValue) || bonusValue<100 || bonusValue>points(key) || bonusValue%100))) return false;
      if (chooserId !== undefined && !validId(chooserId)) return false;
      if (previousChooserId!=null && !validId(previousChooserId)) return false;
      if (!validMisses(mistakes === undefined ? [] : mistakes,playerId) || !validMisses(penalized, playerId) || !validMisses(attempts, playerId) ||
          !validMisses(immune,playerId) || immune.some(id=>!actions.some(a=>a.id===id && a.power==='immune') ||
            penalized.includes(id) || protectedIds.includes(id))) return false;
      if ([bonusId,shieldId].some(id => id !== undefined && !validId(id)) ||
          (bonusId && (!playerId || playerId === bonusId || penalized.includes(bonusId))) ||
          !validMisses(protectedIds,playerId) || protectedIds.some(id => penalized.includes(id))) return false;
      if (type!==undefined && !gifts.includes(type)) return false;
      const base=points(key);
      const doubled=actions.some(a=>a.id===playerId && a.power==='double');
      const gain=value===undefined ? base : value;
      const cost=gain/(doubled?2:1);
      const loss=penalty===undefined ? gain : penalty;
      if (!Number.isSafeInteger(gain) || !Number.isSafeInteger(loss) || !Number.isSafeInteger(cost) ||
          cost<100 || cost%100 || (price!==undefined && price!==cost)) return false;
      if (type==='union' && playerId && !bonusId) return false;
      if (context!==undefined) {
        validateContext(key,context,all);
        const rules=turnRules(key,context);
        if (review!==undefined && (typeof review.auto!=='boolean' || !Array.isArray(review.guesses) ||
            !review.guesses.every(pair=>Array.isArray(pair) && pair.length===2 && rules.responders.includes(pair[0]) &&
              typeof pair[1]==='string'))) return false;
        const involved=[playerId,bonusId,...penalized,...attempts,...(mistakes??[]),...protectedIds,...immune,...actions.map(a=>a.id)];
        if (involved.some(id=>id!=null && !rules.responders.includes(id)) ||
            (type??null)!==rules.type || cost!==rules.value || (penalized.length && loss!==rules.penalty) ||
            (bonusId && bonusId!==rules.responders.find(id=>id!==playerId)) ||
            (shieldId!==undefined && (type!=='shield' || shieldId!==rules.ownerId)) ||
            (chooserId!==undefined && chooserId!==context.chooserId)) return false;
      } else {
        if (review!==undefined) return false;
        // Старые ходы и завершённые наборы хранят только итог подарка.
        const allowed=type==='double' ? [base*2] : type==='risk' ? [base,base*3] : [base];
        if (type!=='auction' && !allowed.includes(cost)) return false;
        if (loss!==(type==='risk' && cost===base*3 ? base*2 : cost) && (penalized.length || penalty!==undefined)) return false;
      }
      if (penalty!==undefined && !penalized.length) return false;
      if (bonusId && (type!=='union' || (bonusValue??gain)!==cost)) return false;
      if (type==='auction') {
        const bidder=playerId??penalized[0]??protectedIds[0]??immune[0]??mistakes?.[0];
        if (!bidder || cost>Math.max(100,scores.get(bidder)??0)) return false;
      }
      if (playerId) scores.set(playerId,(scores.get(playerId)??0)+gain);
      if (bonusId) scores.set(bonusId,(scores.get(bonusId)??0)+cost);
      for (const id of penalized) scores.set(id,(scores.get(id)??0)-loss);
      seen.add(key);
    }
    return true;
  }

  function roundPlayers(game, rosterList = game.players) {
    const scores = new Map(), roundScores = new Map();
    const shields = new Map();
    for (const round of [...game.completed, game]) {
      roundScores.clear();
      for (const { key, playerId, bonusId, penalized = [], value = points(key), bonusValue = value, penalty = value,
                   shieldId, protectedIds = [] } of round.history) {
        if (playerId !== null) roundScores.set(playerId, (roundScores.get(playerId) || 0) + value);
        if (bonusId) roundScores.set(bonusId, (roundScores.get(bonusId) || 0) + bonusValue);
        for (const id of penalized) roundScores.set(id, (roundScores.get(id) || 0) - penalty);
        if (shieldId) shields.set(shieldId, Math.min(2,(shields.get(shieldId) || 0) + 1));
        for (const id of protectedIds) shields.set(id, Math.max(0,(shields.get(id) || 0) - 1));
      }
      for (const [id, delta] of roundScores) scores.set(id, (scores.get(id) || 0) + delta);
    }
    return rosterList.map(p => ({ ...p, shields: shields.get(p.id) || 0,
      score: scores.get(p.id) || 0, roundScore: roundScores.get(p.id) || 0 }));
  }

  // Одни и те же правила для текущего счёта на экране и записи хода в историю.
  function deductions(misses, shieldId, enabled=state.surprises) {
    const shields = enabled ? roundPlayers(state,[...state.players,...state.retired]) : [];
    const protectedIds = misses.filter(id => id === shieldId || shields.some(p => p.id === id && p.shields));
    return {protectedIds, penalized:misses.filter(id => !protectedIds.includes(id))};
  }

  // Сортируем по итогам обычных раундов. При равенстве сохраняем порядок списка.
  const finalOrder = players => [...players].sort((a,b) => a.score-b.score).map(p => p.id);
  const lastRoundOver = game => !game.upcoming.length && (game.early || boardComplete(game));
  const finalTopic = f => f.topics.find(t => !f.excluded.includes(t));
  const finalSeconds = 60;
  const validMinutes=n=>Number.isInteger(n) && n>=1 && n<=1440;
  const finalReserve=game=>game.grandFinal ? 5 : 0;
  const secondsPerTurn=game=>game.blitz ? 40 : (game.seconds || 30)+30;

  function checkEntry({id, stake, answer, correct}, player) {
    if (id !== player.id) throw Error('Сейчас отвечает другой игрок.');
    if (!Number.isSafeInteger(stake) || stake < 0 || stake > Math.max(0,player.score))
      throw Error('Ставка — целое число от 0 до ' + Math.max(0,player.score) + '.');
    if (typeof answer !== 'string' || answer.length > 200 || typeof correct !== 'boolean' || (correct && !answer.trim()))
      throw Error('Укажите верный ответ игрока или отметьте ошибку.');
  }

  function restoreFinale(f, game) {
    if (!f || !lastRoundOver(game)) return;
    try {
      const {phase,topics,excluded,entries,pack,col,index,endsAt} = f;
      const paper=f.paper??[];
      if (!Array.isArray(paper) || new Set(paper).size!==paper.length ||
          !paper.every(id=>game.players.some(p=>p.id===id))) return;
      if (!Array.isArray(topics) || !topics.length || topics.length > 5 || new Set(topics).size !== topics.length ||
          !topics.every(t => Number.isInteger(t) && t >= 0 && t < companyId) ||
          !Array.isArray(excluded) || new Set(excluded).size !== excluded.length || excluded.length >= topics.length ||
          !excluded.every(t => topics.includes(t)) || !Array.isArray(entries)) return;
      if (phase === 'topics' || phase === 'bets') {
        if ((phase === 'bets') !== (excluded.length === topics.length-1) || entries.length) return;
        return {phase,topics,excluded,entries,paper};
      }
      if (excluded.length !== topics.length-1 || !Number.isSafeInteger(endsAt)) return;
      // Уже открытые финалы старой версии хранят ссылку на обычную ячейку.
      if (index === undefined) {
        if (!Number.isInteger(pack) || !supports(pack,finalTopic(f)) ||
            !Number.isInteger(col) || col < 0 || col >= values.length) return;
      } else if (!Number.isInteger(index) || !window.QUESTIONS[finalTopic(f)].finale[index]) return;
      const players = roundPlayers(game).sort((a,b) => a.score-b.score);
      const n = entries.length;
      if (!(phase === 'question' && !n || phase === 'judge' && n < players.length ||
            phase === 'reveal' && n > 0 && n <= players.length || phase === 'done' && n === players.length)) return;
      entries.forEach((entry,i) => checkEntry(entry,players[i]));
      if (f.stakes && (!Array.isArray(f.stakes) || f.stakes.length!==players.length ||
          players.some((p,i)=>!Number.isSafeInteger(f.stakes[i]) || f.stakes[i]<0 || f.stakes[i]>Math.max(0,p.score)))) return;
      // В старых копиях исправленная ставка могла остаться только в записи ответа.
      const stakes=f.stakes?.map((value,i)=>entries[i]?.stake ?? value);
      const duel = f.duel;
      if (duel && (phase!=='done' || !Number.isInteger(duel.index) || !window.QUESTIONS[finalTopic(f)].finale[duel.index] ||
          (duel.winner && !players.some(p=>p.id===duel.winner)))) return;
      return {phase,topics,excluded,entries,stakes,duel,paper,bonus:f.bonus===true,...(index === undefined ? {pack,col} : {index}),endsAt};
    } catch { /* При ошибке в финале оставляем все обычные раунды. */ }
  }

  let stored, unreadable = false, warning = '';
  // До появления «Фильма по смайликам» личные темы начинались с номера 18.
  function migrateTopicIds(saved) {
    const previousSize = saved.bankSize ?? 18;
    if (previousSize === companyId) return;
    const shift = id => id >= previousSize ? id + companyId - previousSize : id;
    const key = value => value.replace(/^\d+(?=-)/, id => shift(Number(id)));
    if (saved.topics) saved.topics = saved.topics.map(shift);
    for (const turn of saved.history) turn.key = key(turn.key);
    if (saved.archive) saved.archive = saved.archive.map(keys => keys.map(key));
    for (const field of ['events','pending']) {
      if (saved[field]) saved[field] = Object.fromEntries(
        Object.entries(saved[field]).map(([id,record]) => [key(id),record]));
    }
  }
  // Адрес обычного задания задают набор, тема и стоимость. В финале важен индекс.
  const layout=window.QUESTIONS.map(({topic,firstPack=1})=>[topic,firstPack]);
  function bankMap(game) {
    const finals={};
    function record(topic,index) {
      const item=window.QUESTIONS[topic]?.finale[index];
      if(item) finals[topic+'-'+index]=[item.q,item.picture,item.audio,item.tile];
    }
    game.finalHistory?.forEach((used,i)=>used?.forEach(index=>record(i,index)));
    const f=game.finale;
    if(f?.index!==undefined) record(finalTopic(f),f.index);
    if(f?.duel) record(finalTopic(f),f.duel.index);
    return {layout,values,finals};
  }
  function compatible(map) {
    return JSON.stringify(map.values)===JSON.stringify(values) &&
      map.layout.every((row,i)=>JSON.stringify(row)===JSON.stringify(layout[i])) &&
      Object.entries(map.finals).every(([key,identity])=>{
        const [topic,index]=key.split('-').map(Number);
        const item=window.QUESTIONS[topic]?.finale[index];
        return item && JSON.stringify(identity)===JSON.stringify([item.q,item.picture,item.audio,item.tile]);
      });
  }
  function backup(text) {
    if(text!=null && window.quizDesktop?.backup && !window.quizDesktop.backup(text))
      throw Error('Не удалось создать резервную копию. Проверьте свободное место.');
  }
  const encodeSave = game => JSON.stringify({...game,chooserDefault:true,bankSize:companyId,format:2,bankMap:bankMap(game)});
  function decodeSave(text,strict=false) {
    const saved = JSON.parse(text);
    if (!saved || !Array.isArray(saved.history)) return;
    if(saved.format!==undefined && (saved.format!==2 || !compatible(saved.bankMap))) return;
    // Старые версии сохраняли false даже без действий игрока.
    if(saved.chooserDefault===undefined && saved.winnerChooses===false) saved.winnerChooses=true;
    migrateTopicIds(saved);
    const customTopics = restoreTopics(saved.customTopics,saved.library);
    const activeTopics = restoreTopics(saved.activeTopics,saved.company);
    const topics=(saved.topics ?? defaultTopics).filter(id=>id!==mediaId);
    const config = selection(saved.pack ?? 0, topics.length ? topics : defaultTopics,activeTopics);
    if (saved.history.some(t=>retiredQuestion(t.key)) && (saved.upcoming?.length || saved.completed?.length)) return;
    if (config.topics.some(t=>t>=companyId) && (saved.upcoming?.length || saved.completed?.length)) return;
    if (!saved.players.every(p => validId(p.id))) return;
    const completed = saved.completed ?? [];
    const past = archive(saved.archive,customTopics);
    const used = new Set([config.pack]);
    if (!Array.isArray(completed) || completed.length >= packCount) return;
    for (const {pack,history} of completed) {
      if (!Number.isInteger(pack) || !past[pack] || !config.topics.every(t=>supports(pack,t)) || used.has(pack) || !Array.isArray(history) ||
          history.length !== config.topics.length * values.length) return;
      used.add(pack);
      past[pack] = [...new Set([...past[pack], ...history.map(turn => turn.key)])];
    }
    const upcoming = saved.upcoming ?? [];
    if (!Array.isArray(upcoming) || new Set(upcoming).size !== upcoming.length ||
        upcoming.some(i => !Number.isInteger(i) || !past[i] || !config.topics.every(t=>supports(i,t)) || used.has(i))) return;
    const wins = saved.wins ?? 0;
    if (!Number.isSafeInteger(wins) || wins<0) return;
    const unlocked = unlockedCount(wins);
    const game = { ...options(saved), ...config, upcoming, wins,
      customTopics, activeTopics, players: roster(saved.players,[],unlocked), history: saved.history,
      events: restoreGifts(saved.events,config.topics,saved.players),
      manualChooser: saved.players.find(p => p.id === saved.manualChooser)?.id,
      started: saved.started === true || saved.history.length > 0, archive: past, completed };
    game.finalHistory = window.QUESTIONS.map(({finale},i) => {
      const ids = saved.finalHistory?.[i];
      return Array.isArray(ids) ? [...new Set(ids.filter(id => Number.isInteger(id) && finale[id]))] : [];
    });
    game.finishedFinalCycles = window.QUESTIONS.map(({finale},i) =>
      Math.min(finale.length, Math.max(0,Number.isSafeInteger(saved.finishedFinalCycles?.[i]) ? saved.finishedFinalCycles[i] : 0)));
    game.retired = (saved.retired ?? []).map(p => roster([p],[],unlocked)[0]);
    const all = [...game.players,...game.retired];
    if (new Set(all.map(p=>p.id)).size !== all.length) return;
    game.deck = [...new Set((saved.deck ?? []).filter(t=>availableGifts(game.players).includes(t)))];
    if (!validHistory(game.history,[...config.topics,mediaId],all) ||
        completed.some(round=>!validHistory(round.history,config.topics,all))) return;
    game.pending = {};
    for (const [key,record] of Object.entries(saved.pending ?? {})) {
      if (!validKey(key,game.topics) || game.history.some(t=>t.key===key)) continue;
      const context=record.context??captureTurn(game,key,record.gift);
      validateContext(key,context,all);
      if (context.chooserId===undefined) {
        const chooser=currentChooser(game);
        context.chooserId=context.ids.includes(chooser) ? chooser : null;
      }
      const known = id => context.ids.includes(id);
      const rules=turnRules(key,context);
      if (!validActions(record.actions??[],key) || record.actions?.some(a=>!rules.responders.includes(a.id))) return;
      if (record.price!==undefined && record.price!==rules.value) return;
      game.pending[key] = {context,actions:record.actions,price:record.price,auto:!!record.auto, misses:[...new Set(record.misses.filter(known))],
        guesses:record.guesses.filter(([id,text])=>known(id) && typeof text==='string')};
      if (typeof record.bookmark==='string') game.pending[key].bookmark=record.bookmark.slice(0,200);
      if (record.clues!==undefined) {
        if (!Array.isArray(record.clues) || !record.actions?.length || record.clues.length!==record.actions.length ||
            !record.clues.every(([id,text])=>typeof text==='string' && record.actions.some(a=>a.id===id)) ||
            new Set(record.clues.map(([id])=>id)).size!==record.clues.length) return;
        game.pending[key].clues=record.clues;
      }
    }
    const oldFinal=!!saved.finale && saved.topics?.includes(mediaId);
    game.early = (saved.early === true || oldFinal) && game.started && !upcoming.length;
    if (saved.skippedPacks!==undefined) {
      if (!game.early || !Array.isArray(saved.skippedPacks) || new Set(saved.skippedPacks).size!==saved.skippedPacks.length ||
          saved.skippedPacks.some(i=>!Number.isInteger(i) || !past[i] || used.has(i) || !config.topics.every(t=>supports(i,t)))) return;
      game.skippedPacks=saved.skippedPacks;
    }
    game.finale = restoreFinale(saved.finale,game);
    if (validMinutes(saved.minutes)) game.minutes=saved.minutes;
    if (Array.isArray(saved.disputes)) game.disputes=saved.disputes.filter(entry=>
      Number.isInteger(entry?.pack) && values.includes(entry.price) &&
      ['topic','question','answer','source','reason','points'].every(key=>typeof entry[key]==='string'));
    if (game.early && !game.finale) return;
    if (strict && saved.finale && !game.finale) return;
    return game;
  }

  function readSave() {
    try {
      stored=window.localStorage.getItem(STORE);
      if (stored==null) return;
      const game=decodeSave(stored);
      if (game) {
        const previous=JSON.parse(stored);
        if(previous.format!==2 || previous.bankSize!==companyId) backup(stored);
        return game;
      }
    } catch {
      if (stored==null) {
        warning = 'Не удалось прочитать сохранение. Проверьте доступ к хранилищу браузера.';
        return;
      }
    }
    unreadable=true;
    warning='Сохранение не читается. Новые ходы остаются в памяти вкладки до замены сохранения.';
  }

  let mainState = null;
  let state = readSave() || initialState();
  function initialState() {
    return { early:false, retired:[], pending:{}, deck:[], wins:0, customTopics:[], activeTopics:[],
      players: [0, 1, 2].map(avatar => ({
        id: 'p' + (avatar + 1), name: 'Игрок ' + (avatar + 1), avatar
      })),
      history: [], completed: [], upcoming: [], events: {},
      ...selection(0, defaultTopics),
      started: false,
      archive: archive(), finalHistory: [],
      ...options({seconds: 30, sound: true})
    };
  }

  // Тестовые партии существуют в памяти страницы и никогда не попадают в обычное сохранение.

  const practiceGames = [null, null];
  let nextPractice = 0;

  function currentChooser(game=state) {
    const phones=game.phones && !!window.PHONE_SERVER && !mainState;
    if (!phones && !game.winnerChooses && !window.Game?.twoScreens) return null;
    const {players, manualChooser, completed, history} = game;
    const last = history.at(-1) ?? completed.at(-1)?.history.at(-1);
    if (players.some(p => p.id === manualChooser)) return manualChooser;
    if (!last || players.length === 1) return players[0].id;
    if (players.some(p => p.id === last.playerId)) {
      if (phones) return last.playerId;
      let streak=0;
      rounds: for (let i=completed.length;i>=0;i--) {
        const turns=i===completed.length ? history : completed[i].history;
        for (let j=turns.length-1;j>=0;j--) {
          if (turns[j].playerId!==last.playerId) break rounds;
          streak++;
        }
      }
      if (streak%3) return last.playerId;
      return roundPlayers(game).filter(p=>p.id!==last.playerId).sort((a,b)=>a.roundScore-b.roundScore)[0].id;
    }

    // При равенстве сначала даём ход тому, кто дольше не выбирал тему.
    const answered = new Map(), chose = new Map();
    let number = 0;
    for (const round of [...completed, game]) {
      for (const turn of round.history) {
        number++;
        if (turn.chooserId) chose.set(turn.chooserId, number);
        if (turn.playerId) answered.set(turn.playerId, number);
        for (const id of turn.attempts ?? turn.penalized ?? []) answered.set(id, number);
      }
    }
    const candidates = players.filter(p => p.id !== last.chooserId);
    candidates.sort((a,b) => (answered.get(a.id) ?? 0) - (answered.get(b.id) ?? 0)
      || (chose.get(a.id) ?? 0) - (chose.get(b.id) ?? 0));
    return candidates[0].id;
  }

  function update(changes) {
    state = { ...state, ...changes };
    if (mainState) {
      if (changes.music!==undefined && changes.music!==mainState.music) {
        mainState={...mainState,music:changes.music};
        persist(mainState);
      }
      practiceGames[state.pack] = state;
      return;
    }
    persist(state);
  }

  function persist(game,replace=false) {
    if (unreadable && !replace) return;
    try {
      if (window.localStorage.getItem(STORE) !== stored) {
        warning = 'Другая вкладка изменила партию. Здесь сохранение остановлено. Скачайте копию перед обновлением.';
      } else {
        const next = encodeSave(game);
        window.localStorage.setItem(STORE, next);
        stored = next;
        unreadable = false;
        warning = '';
      }
    } catch {
      warning = 'Игра только в памяти вкладки. Скачайте копию в настройках до закрытия страницы.';
    }
    window.onQuizStorage?.(warning);
  }

  function finalPhase(phase) {
    if (state.finale?.phase !== phase) throw Error('Этот этап финала недоступен.');
    return state.finale;
  }

  function drawFinal(f) {
      const topic = finalTopic(f);
      const ids = window.QUESTIONS[topic].finale.map((_,i) => i);
      const finalHistory = [...state.finalHistory];
      let used = finalHistory[topic] ?? [];
      const last = used.at(-1);
      const finishedFinalCycles = [...(state.finishedFinalCycles ?? [])];
      if (used.length === ids.length) {
        finishedFinalCycles[topic] = used.length;
        used = [];
      }
      const pool = ids.filter(i => !used.includes(i) && i !== last);
      const index = pool[Math.floor(Math.random()*pool.length)];
      finalHistory[topic] = [...used,index];
      update({finalHistory,finishedFinalCycles,finale:f.phase==='done'?{...f,duel:{index}}:{...f,index}});
  }

  window.Game = {
    twoScreens: false,
    values,
    storageKey:STORE,
    finalSeconds,
    get warning() { return warning },
    get unreadableSave() { return unreadable ? stored : null },
    replaceUnreadableSave() {
      if (unreadable) { backup(stored); persist(mainState ?? state,true) }
    },
    eligibleWinners({players,misses,singleAttempt,autoCheck}) {
      if (autoCheck) return players.filter(p=>!singleAttempt || !misses.size || misses.has(p.id));
      if (singleAttempt && misses.size) return [];
      return players.filter(p=>!misses.has(p.id));
    },
    exportSave() { return encodeSave(mainState ?? state) },
    importSave(text) {
      if (mainState) throw Error('Сначала выйдите из теста.');
      let next;
      try { next=typeof text==='string' && decodeSave(text,true) }
      catch { throw Error('Повреждённая копия партии.') }
      if (!next?.started && !next?.customTopics.some(Boolean)) throw Error('Не удалось проверить сохранение партии.');
      if (next.started) checkNames(next.players);
      backup(stored);
      state = next;
      update({});
    },
    companyId, mediaId,
    get customTopics() {
      return state.customTopics.map((entry,i)=>entry && {id:customId(i),topic:entry.topic}).filter(Boolean);
    },
    customTopic(id,active=false) {
      if (!isCustom(id)) return;
      const entry = (active ? state.activeTopics : state.customTopics)[customIndex(id)];
      if (entry) return {topic:entry.topic,items:entry.items.map(item=>({...item}))};
    },
    readTopics(text) {
      let data;
      try { data=JSON.parse(text) }
      catch { throw Error('Не удалось прочитать файл тем.') }
      if (data?.format!=='quiz-topics-v1' || !Array.isArray(data.topics) || !data.topics.length)
        throw Error('Выберите файл, скачанный в разделе «Мои темы».');
      if (data.topics.some(t=>!t || !Array.isArray(t.items) || t.items.some(item=>!item)))
        throw Error('Проверьте карточки в файле тем.');
      return data.topics.map(customTopic);
    },
    addTopics(entries) {
      const added = entries.map(customTopic);
      const start = state.customTopics.length;
      update({customTopics:[...state.customTopics,...added]});
      return added.map((_,i)=>customId(start+i));
    },
    editTopic(id,entry) {
      const index = customIndex(id);
      if (!isCustom(id) || !state.customTopics[index]) throw Error('Тема не найдена.');
      const customTopics = [...state.customTopics];
      customTopics[index] = entry===null ? null : customTopic(entry);
      update({customTopics});
    },
    setCompany(items) {
      const entry = {topic:state.customTopics[0]?.topic ?? 'Своя компания',items};
      update({customTopics:[customTopic(entry),...state.customTopics.slice(1)]});
    },
    get library() { return this.customTopic(companyId)?.items },
    get company() { return this.customTopic(companyId,true)?.items },
    powerCount(id) {
      return Math.max(0,3-powerUses(id).length);
    },
    powerSet(avatar) {
      return [powers[avatar]];
    },
    remaining(id) {
      const player=state.players.find(p=>p.id===id);
      return player && this.powerCount(id) ? this.powerSet(player.avatar) : [];
    },
    bookmark(key,reason) {
      if (reason!==undefined && (typeof reason!=='string' || reason.length>200)) throw Error('Сократите причину спора.');
      const card=state.pending[key];
      if (card && !card.clues) return update({pending:{...state.pending,[key]:{...card,bookmark:reason}}});
      if (!state.history.some(t=>t.key===key)) throw Error('Сначала откройте ответ.');
      update({history:state.history.map(t=>t.key===key?{...t,bookmark:reason}:t)});
    },
    remember(key,misses,guesses,auto,actions,price,clues) {
      const context=state.pending[key]?.context ?? captureTurn(state,key);
      const card={actions,price,misses:[...misses],guesses:[...guesses],auto,context,bookmark:state.pending[key]?.bookmark};
      if (clues) card.clues=[...clues];
      update({pending:{...state.pending,[key]:card}});
    },
    pending(key) {
      const data = state.pending[key];
      return data && {firstSeat:data.context.firstSeat,bookmark:data.bookmark,actions:data.actions?.map(a=>({...a})),price:data.price,chooserId:data.context.chooserId,
        singleAttempt:data.context.singleAttempt,ids:[...data.context.ids],auto:data.auto,misses:[...data.misses],
        guesses:data.guesses.map(x=>[...x]),clues:data.clues?.map(x=>[...x])};
    },
    firstSeat(key) {
      return state.pending[key] ? state.pending[key].context.firstSeat : firstSeat(state,key);
    },
    get chooserReason() {
      const last=state.history.at(-1) ?? state.completed.at(-1)?.history.at(-1);
      const next=currentChooser();
      if (!next || !last) return '';
      if (state.manualChooser===next) return 'Выбор ведущего';
      if (!last.playerId) return 'Никто не угадал';
      if (next===last.playerId) return 'Верный ответ';
      return state.players.some(p=>p.id===last.playerId) ? 'Три победы подряд · ход отстающему' : 'Смена состава';
    },
    get journal() {
      return [...state.completed,state].flatMap(round=>round.history.map(t=>({...publicTurn(t),pack:round.pack,
        value:t.value ?? points(t.key), penalty:t.penalty ?? t.value ?? points(t.key)})));
    },
    bidLimit(player) {
      return Math.max(100,player.roundScore);
    },

    startFinale({early=false,selected=true,skipPending=false}={}) {
      if (mainState || state.finale || !state.grandFinal || !state.started || !(lastRoundOver(state) || (early && (state.history.length || state.completed.length))))
        throw Error('Сначала сыграйте хотя бы один вопрос.');
      if (early && !skipPending && this.state.revealed.length) throw Error('Завершите или пропустите отложенные вопросы.');
      const available=window.QUESTIONS.map((_,i)=>i).filter(i=>supports(state.pack,i));
      const chosen=state.topics.filter(t=>t<companyId);
      const pool = selected && chosen.length ? chosen : available;
      const topics = Array.from({length:Math.min(5,pool.length)}, () => pool.splice(Math.floor(Math.random()*pool.length),1)[0]);
      update({early,pending:skipPending?{}:state.pending,skippedPacks:early?state.upcoming:undefined,upcoming:[],finale:{phase:topics.length===1?'bets':'topics',topics,excluded:[],entries:[],paper:[]}});
    },

    excludeTopic(topic) {
      const f = finalPhase('topics');
      if (!f.topics.includes(topic) || f.excluded.includes(topic)) throw Error('Выберите оставшуюся тему.');
      const excluded = [...f.excluded,topic];
      update({finale:{...f,excluded,phase:excluded.length === f.topics.length-1 ? 'bets' : 'topics'}});
    },

    usePaper(id) {
      const f=state.finale;
      if (!f || !['bets','question'].includes(f.phase) || !state.players.some(p=>p.id===id))
        throw Error('Выберите участника финала.');
      if (!f.paper.includes(id)) update({finale:{...f,paper:[...f.paper,id]}});
    },

    resumeFinalClock(endsAt) {
      update({finale:{...finalPhase('question'),endsAt}});
    },
    openFinalQuestion(stakes,bonus=false) {
      const f = finalPhase('bets');
      const players=roundPlayers(state).sort((a,b)=>a.score-b.score);
      if (stakes && (stakes.length!==players.length || players.some((p,i)=>!Number.isSafeInteger(stakes[i]) || stakes[i]<0 || stakes[i]>Math.max(0,p.score))))
        throw Error('Проверьте ставки.');
      drawFinal({...f,stakes:stakes && [...stakes],bonus,endsAt:Date.now()+finalSeconds*1000,phase:'question'});
    },
    startDuel() {
      const f=finalPhase('done');
      const players=this.state.players;
      if (players.filter(p=>p.score===Math.max(...players.map(o=>o.score))).length<2) throw Error('Нет ничьей.');
      drawFinal(f);
    },
    settleDuel(winner) {
      const f=finalPhase('done');
      const players=this.state.players;
      if (!f.duel || (winner && !players.some(p=>p.id===winner && p.score===Math.max(...players.map(o=>o.score))))) throw Error('Проверьте победителя.');
      update({finale:{...f,duel:{...f.duel,revealed:true,winner}}});
    },
    correctFinal(id,answer,stake,correct) {
      const f=state.finale;
      if (!f?.entries.some(e=>e.id===id)) throw Error('Ответ ещё не внесён.');
      const entry={id,answer,stake,correct};
      checkEntry(entry,roundPlayers(state).find(p=>p.id===id));
      const entries=f.entries.map(e=>e.id===id?entry:e);
      const stakes=f.stakes?.map((value,i)=>entries[i]?.stake ?? value);
      update({finale:{...f,entries,stakes,duel:undefined}});
    },

    get finalItem() {
      const f = state.finale;
      if (!f?.endsAt) return null;
      const row = window.QUESTIONS[finalTopic(f)];
      return f.index === undefined ? row.packs[f.pack-((row.firstPack ?? 1)-1)][f.col] : row.finale[f.index];
    },

    revealFinalAnswer() {
      update({finale:{...finalPhase('question'),phase:'judge'}});
    },

    judgeFinal(id, answer, stake, correct) {
      const f = finalPhase('judge');
      const players = roundPlayers(state);
      const next = finalOrder(players)[f.entries.length];
      const entry = {id,answer,stake,correct};
      checkEntry(entry,players.find(p => p.id === next));
      if (f.stakes && stake!==f.stakes[f.entries.length]) throw Error('Ставка уже записана.');
      update({finale:{...f,entries:[...f.entries,entry],phase:'reveal'}});
    },

    reviseFinal() {
      const f = finalPhase('reveal');
      update({finale:{...f,entries:f.entries.slice(0,-1),phase:'judge'}});
    },

    nextFinal() {
      const f = finalPhase('reveal');
      update({finale:{...f,phase:f.entries.length === state.players.length ? 'done' : 'judge'}});
    },

    defaultName,
    frequencies: [...frequencies],

    get disputes() {
      const players=[...state.players,...state.retired];
      const who=id=>players.find(p=>p.id===id)?.name??'Бывший игрок';
      const turns=this.journal;
      for (const [key,card] of Object.entries(state.pending)) {
        if (card.bookmark!==undefined) turns.push({...card,key,pack:state.pack,pending:true});
      }
      const entries=turns.filter(t=>t.bookmark!==undefined).map(t=>{
        const [row,col]=t.key.split('-').map(Number);
        const pack=t.actions?.find(a=>a.power==='swap')?.pack??t.pack;
        const topic=isCustom(row)?state.activeTopics[customIndex(row)]:(mainState?window.PRACTICE:window.QUESTIONS)[row];
        const item=topic.items?.[col]??topic.packs[pack-(topic.firstPack??1)+1][col];
        const changes=[];
        if (t.playerId) changes.push(who(t.playerId)+' +'+t.value);
        if (t.bonusId) changes.push(who(t.bonusId)+' +'+(t.bonusValue??t.value));
        for (const id of t.penalized??[]) changes.push(who(id)+' −'+t.penalty);
        return {pack:pack+1,topic:topic.topic,price:values[col],question:item.q,answer:item.a,
          source:item.source??'',reason:t.bookmark,points:t.pending?'Ожидает оценки':changes.join(' · ')||'Без очков'};
      });
      return [...(state.disputes??[]),...entries];
    },

    // Распределяем подарки по мере открытия, включая запоминание обычных ячеек.
    openCell(key) {
      if (!validKey(key,state.topics) || state.history.some(turn => turn.key === key)) throw Error('Вопрос недоступен.');
      if (!state.surprises) return null;
      if (!(key in state.events)) {
        let deck = [...state.deck];
        let event = null;
        if (Math.random()*100 < state.frequency) {
          if (!deck.length) deck = [...availableGifts(state.players)];
          const index = Math.floor(Math.random()*deck.length);
          event = {type:deck.splice(index,1)[0]};
        }
        update({deck,events:{...state.events,[key]:event}});
      }
      const event = state.events[key];
      return event && {type:event.type, decided:!!event.choice};
    },

    questionRules(key, decision) {
      if (!validKey(key,state.topics)) throw Error('Такого вопроса нет.');
      if (state.pending[key]) return turnRules(key,state.pending[key].context);
      const event = state.surprises && state.events[key];
      if (!event) return giftRules(key,null,{},state.players,state.penalties);
      if (event.choice) return giftRules(key,event.type,event.choice,state.players,state.penalties);
      if (!decision) throw Error('Сначала разыграйте подарок.');
      const {ownerId,targetId,risk,bids} = decision;
      const choice = {ownerId,targetId,risk,bids:bids && [...bids]};
      const rules = giftRules(key,event.type,choice,state.players,state.penalties);
      if (event.type === 'auction' && roundPlayers(state).some((p,i)=>bids[i]>this.bidLimit(p)))
        throw Error('Ставка выше доступного лимита.');
      if (event.type === 'union') {
        const others=roundPlayers(state).filter(p=>p.id!==ownerId);
        if (!others.some(p=>p.id===targetId && p.roundScore===Math.min(...others.map(o=>o.roundScore)))) throw Error('Выберите напарника с наименьшим счётом.');
      }
      if (currentChooser() && ownerId && ownerId !== currentChooser()) throw Error('Проверьте, чей ход.');
      update({events:{...state.events,[key]:{type:event.type,choice}}});
      return rules;
    },

    matchesAnswer({a, aliases = []}, guess) {
      const key = answerKey(guess);
      return key !== '' && [a,...aliases].some(answer => answerKey(answer) === key);
    },

    get blockedTopic() {
      return blockedTopic();
    },

    // Текущую победу засчитываем при старте новой партии. Продолжение, отмена
    // и исправления финала меняют только результат текущей партии.
    get victories() {
      if (mainState || !lastRoundOver(state) || (state.finale && state.finale.phase!=='done')) return state.wins;
      const won=state.finale || this.state.players.some(p=>p.score!==0);
      return state.wins + (won?1:0);
    },
    get unlocked() {
      return unlockedCount(this.victories);
    },
    unlocks: Object.freeze(unlocks),

    // Учитываем только отмеченные попытки. Пропущенные ходы и чужие ответы не прерывают серию.
    get streaks() {
      const streaks=new Map();
      for (const round of [...state.completed,state]) {
        for (const turn of round.history) {
          if (turn.playerId) streaks.set(turn.playerId,(streaks.get(turn.playerId)??0)+1);
          for (const id of errorsIn(turn)) streaks.set(id,0);
        }
      }
      for (const {id,correct} of state.finale?.entries ?? []) {
        streaks.set(id,correct?(streaks.get(id)??0)+1:0);
      }
      return streaks;
    },

    get achievements() {
      const rows = new Map([...state.players,...state.retired].map(p=>[p.id,{
        correct:0, errors:0, streak:0, longest:0, losses:0, expensive:0, holiday:0, score:0, worst:1, climb:0, awards:[]
      }]));
      const current = state.players.map(p=>rows.get(p.id));
      function attempt(id,correct,delta,holiday,expensive=false) {
        const row=rows.get(id);
        if (!row) return;
        if (correct) {
          row.correct++;
          row.longest=Math.max(row.longest,++row.streak);
        } else {
          row.errors++;
          row.streak=0;
        }
        credit(id,delta,holiday,expensive);
      }
      function credit(id,delta,holiday,expensive) {
        const row=rows.get(id);
        if (!row) return;
        row.score+=delta;
        if (delta<0) row.losses-=delta;
        if (expensive && delta>0) row.expensive+=delta;
        if (holiday) row.holiday+=delta;
      }
      function rank() {
        for (const row of current) {
          const place=1+current.filter(other=>other.score>row.score).length;
          row.worst=Math.max(row.worst,place);
          row.climb=Math.max(row.climb,row.worst-place);
        }
      }
      for (const round of [...state.completed,state]) {
        for (const turn of round.history) {
          const {key,playerId,bonusId,penalized=[]}=turn;
          const topic=Number(key.split('-')[0]);
          const holiday=!mainState && window.QUESTIONS[topic]?.topic==='Новый год';
          const value=turn.value ?? points(key);
          const expensive=points(key)===1000;
          if (playerId) attempt(playerId,true,value,holiday,expensive);
          if (bonusId) credit(bonusId,turn.bonusValue??value,holiday,expensive);
          for (const id of errorsIn(turn)) {
            attempt(id,false,penalized.includes(id)?-(turn.penalty??value):0,holiday);
          }
          rank();
        }
      }
      if (state.finale?.entries.length) {
        const {players,finale}=this.state;
        const holiday=window.QUESTIONS[finale.topic].topic==='Новый год';
        for (const entry of finale.entries) {
          attempt(entry.id,entry.correct,players.find(p=>p.id===entry.id).finalDelta,holiday);
        }
        rank();
      }
      function award(title,measure,format,minimum=1) {
        const best=Math.max(...Array.from(rows.values(),measure));
        if (!Number.isFinite(best) || best<minimum) return;
        for (const row of rows.values()) {
          if (measure(row)===best) row.awards.push({title,result:format(row)});
        }
      }
      const total=r=>r.correct+r.errors;
      const active=r=>total(r)>=3;
      const pointsText=n=>n.toLocaleString('ru-RU')+' б.';
      award('Энциклопедия на ножках',r=>r.correct,r=>r.correct+' из '+total(r));
      award('В ударе',r=>r.longest,r=>r.longest+' подряд');
      award('Спонсор вечера',r=>r.losses,r=>'−'+pointsText(r.losses));
      award('Снайпер',r=>active(r) && r.correct?r.correct/total(r):-Infinity,r=>r.correct+' из '+total(r)+' · '+(100*r.correct/total(r)).toLocaleString('ru-RU',{maximumFractionDigits:2})+'%',0);
      award('Восставший из пепла',r=>r.climb,r=>'↑ '+r.climb+' поз.');
      award('Акула бизнеса',r=>r.expensive,r=>pointsText(r.expensive));
      const plural=new Intl.PluralRules('ru');
      const errorCount=n=>n+' '+({one:'ошибка',few:'ошибки',many:'ошибок'})[plural.select(n)];
      award('Тише едешь — дальше будешь',r=>active(r)?-r.errors:-Infinity,r=>errorCount(r.errors)+' из '+total(r),-Infinity);
      award('Настоящий Дед Мороз',r=>r.holiday,r=>pointsText(r.holiday));
      return rows;
    },

    get topicStats() {
      const byPlayer = new Map([...state.players,...state.retired].map(({id}) => [id, {correct:new Map(), penalties:new Map(), errors:new Map()}]));
      function add(counts, topic) {
        if (counts) counts.set(topic, (counts.get(topic) || 0) + 1);
      }
      for (const round of [...state.completed, state]) {
        for (const {key, playerId, penalized = [], mistakes, protectedIds=[]} of round.history) {
          const topic = Number(key.split('-')[0]);
          add(byPlayer.get(playerId)?.correct, topic);
          // Очки за союз получает и напарник, но верный ответ записываем автору.
          for (const id of mistakes ?? [...penalized,...protectedIds]) add(byPlayer.get(id)?.errors, topic);
          for (const id of penalized) add(byPlayer.get(id)?.penalties, topic);
        }
      }
      function best(counts) {
        const count = Math.max(0, ...counts.values());
        return {count, topics:state.topics.filter(topic => counts.get(topic) === count)};
      }
      return new Map([...byPlayer].map(([id, stats]) => [id, {
        favorite:best(stats.correct), leastFavorite:best(stats.errors), penalties:best(stats.penalties),
        breakdown:state.topics.map(topic=>({topic, correct:stats.correct.get(topic)||0, errors:stats.errors.get(topic)||0, penalties:stats.penalties.get(topic)||0}))
      }]));
    },

    get practicing() {
      return mainState !== null;
    },

    switchPractice() {
      mainState ??= state;
      const pack = nextPractice;
      nextPractice = (pack + 1) % practiceGames.length;
      const previous = practiceGames[pack];
      if (previous && previous.history.length < previous.topics.length * values.length) {
        state = {...previous,music:mainState.music};
        return;
      }
      state = {
        ...options(state), wins:mainState.wins, players: roster(state.players,[],unlockedCount(mainState.wins)), retired:[], pending:{}, deck:[], pack, started: true, customTopics:[], activeTopics:[],
        topics: [0,1,2,3,4,5], history: [], completed: [], upcoming: [], events: {}, archive: archive()
      };
      practiceGames[pack] = state;
    },

    exitPractice() {
      if (!mainState) return;
      state = mainState;
      mainState = null;
    },

    get state() {
      // Счёт и сыгранные клетки всегда восстанавливаются из одной истории ходов.
      const {completed,manualChooser,events,finale,finalHistory,finishedFinalCycles,retired,pending,deck,customTopics,activeTopics,skippedPacks,minutes,disputes,...current} = state;
      const players = roundPlayers(state);
      const order = finale && finalOrder(players);
      for (const entry of finale?.entries ?? []) {
        const player = players.find(p => p.id === entry.id);
        player.finalDelta = entry.correct ? (finale.bonus && player.score<=0 ? 100 : entry.stake) : -entry.stake || 0;
        player.score += player.finalDelta;
      }
      return {
        ...current, minutes, retired:retired.length?roundPlayers(state,retired):[],
        revealed:Object.keys(pending).filter(key=>!pending[key].clues), round: completed.length + 1,
        chooserId: currentChooser(),
        upcoming: [...state.upcoming], rounds: completed.length + 1 + state.upcoming.length,
        topics: [...state.topics],
        total: state.topics.length * values.length,
        archive: state.archive.map(keys => [...keys]),
        players,
        finale: finale && {...finale, paper:[...finale.paper], stakes:finale.stakes && [...finale.stakes],duel:finale.duel && {...finale.duel}, order, topic:finale.excluded.length === finale.topics.length-1 ? finalTopic(finale) : undefined,
          topics:[...finale.topics], excluded:[...finale.excluded],
          entries:finale.entries.map(entry => ({...entry}))},
        played: playedKeys(state),
        history: state.history.map(publicTurn)
      };
    },

    // Учитываем архив, текущий раунд и замены, не меняя сохранение.
    bankStats() {
      const saved = mainState ?? state;
      const played = saved.archive.map(keys=>new Set(keys));
      for (const turn of saved.history) {
        played[saved.pack].add(turn.key);
        for (const action of turn.actions ?? []) {
          if (action.power==='swap') played[action.pack].add(turn.key);
        }
      }
      return window.QUESTIONS.map(({topic,packs,firstPack=1,finale,reserve=[]},id)=>{
        const finals = new Set(saved.finalHistory[id]);
        for (let i=0; i<(saved.finishedFinalCycles?.[id] ?? 0); i++) finals.add(i);
        let used = finals.size;
        for (let i=0; i<packs.length; i++) {
          const keys = played[firstPack-1+i];
          for (let col=0; col<values.length; col++) {
            if (keys.has(id+'-'+col)) used++;
          }
        }
        const total = packs.length*values.length + finale.length;
        return {topic,total,used,unused:total-used,reserve:reserve.length};
      });
    },

    // Возвращает число уже сыгранных вопросов из выбранных тем в каждом наборе.
    seenCounts(topics) {
      const saved = mainState ?? state;
      return saved.archive.map((past, i) => {
        const keys = new Set(past);
        if (i === saved.pack) saved.history.forEach(turn => keys.add(turn.key));
        return [...keys].filter(key => topics.includes(Number(key.split('-')[0]))).length;
      });
    },

    familiarFragments(topics) {
      const saved=mainState??state;
      const counts=Array(packCount).fill(0);
      const fragment=item=>item?.cropSide && item.picture+'|'+item.cropSide;
      for (const id of topics) {
        const row=window.QUESTIONS[id];
        if (!row?.packs.some(pack=>pack.some(item=>item.cropSide))) continue;
        const seen=new Set();
        const offset=(row.firstPack??1)-1;
        const mark=(pack,key)=>{
          const [topic,col]=key.split('-').map(Number);
          if (topic===id) seen.add(fragment(row.packs[pack-offset]?.[col]));
        };
        saved.archive.forEach((keys,pack)=>keys.forEach(key=>mark(pack,key)));
        for (const turn of [...saved.history,...Object.entries(saved.pending).map(([key,t])=>({...t,key}))]) {
          mark(turn.actions?.find(a=>a.power==='swap')?.pack??saved.pack,turn.key);
        }
        for (const index of saved.finalHistory[id]??[]) seen.add(fragment(row.finale[index]));
        row.packs.forEach((pack,i)=>{
          counts[i+offset]+=pack.filter(item=>item.cropSide && seen.has(fragment(item))).length;
        });
      }
      return counts;
    },

    // Первый набор можно намеренно повторить. Для остальных нужны только новые вопросы.
    supports,
    packOrder(first, topics) {
      if (topics.some(t=>t>=companyId)) return [first];
      const counts = this.seenCounts(topics);
      for (const turn of [...state.history,...Object.values(state.pending)])
        for (const action of turn.actions??[]) if (action.power==='swap') counts[action.pack]++;
      return Array.from({length:packCount}, (_,i) => (first+i)%packCount)
        .filter(i => (i === first || counts[i] === 0) && topics.every(t=>supports(i,t)));
    },

    get extraPacks() {
      if (mainState || state.finale || !lastRoundOver(state) || state.history.some(t=>retiredQuestion(t.key))) return [];
      return this.packOrder(state.pack, state.topics).slice(1);
    },

    get nextPack() {
      if (!boardComplete(state)) return null;
      return state.upcoming[0] ?? this.extraPacks[0] ?? null;
    },

    continueGame(extra) {
      if (this.nextPack === null) throw Error('Нет доступного набора для продолжения.');
      let queue = state.upcoming;
      if (extra !== undefined) {
        const available = this.extraPacks;
        if (!Array.isArray(extra) || !extra.length || new Set(extra).size !== extra.length ||
            !extra.every(i => available.includes(i))) throw Error('Выберите несыгранные наборы.');
        queue = extra;
      } else if (!queue.length) queue = [this.nextPack];
      const [pack,...upcoming] = queue;
      const completed = [...state.completed, {pack:state.pack, history:state.history.map(({context,review,...turn})=>turn)}];
      begin(pack, state.topics, completed, upcoming);
    },

    newRoster(players) {
      const next = roster(players,[],this.unlocked);
      checkNames(next);
      return next;
    },

    timePlan(minutes,available) {
      if (!validMinutes(minutes)) throw Error('Укажите от 1 до 1440 минут.');
      const reserve=finalReserve(state);
      const perTurn=secondsPerTurn(state);
      const count=Math.max(0,Math.min(available,Math.floor((minutes-reserve)*60/(perTurn*values.length))));
      const questions=count*values.length;
      return {count,questions,reserve,perTurn,estimate:Math.ceil(questions*perTurn/60)+reserve};
    },
    get forecast() {
      if (!state.minutes || state.finale) return;
      const turns=[...state.completed,state].flatMap(round=>round.history);
      const durations=turns.map(t=>t.duration).filter(n=>Number.isFinite(n) && n>=0);
      const elapsed=durations.reduce((sum,n)=>sum+n,0);
      const measured=durations.length>=5;
      const average=measured?elapsed/durations.length:secondsPerTurn(state);
      const total=state.topics.length*values.length*(state.completed.length+1+state.upcoming.length);
      const remaining=(total-turns.length)*average+finalReserve(state)*60;
      return {measured,minutes:state.minutes,remaining:Math.ceil(remaining/60),estimate:Math.ceil((elapsed+remaining)/60)};
    },
    start(pack, topics, countOrQueue = 1, players = state.players, minutes) {
      if (minutes!==undefined && !validMinutes(minutes)) throw Error('Проверьте время игры.');
      if (mainState) throw Error('Сначала выйдите из теста.');
      players = this.newRoster(players);
      selection(pack, topics,state.customTopics);
      const order = this.packOrder(pack, topics);
      if (Array.isArray(countOrQueue)) {
        const upcoming = [...countOrQueue];
        if (new Set(upcoming).size !== upcoming.length || upcoming.some(i => i === pack || !order.includes(i))) {
          throw Error('Для следующих раундов выберите разные несыгранные наборы.');
        }
        return begin(pack, topics, [], upcoming, players,state.customTopics,minutes);
      }
      const count = countOrQueue;
      if (!Number.isInteger(count) || count < 1 || count > order.length) throw Error('Проверьте количество наборов.');
      begin(pack, topics, [], order.slice(1, count), players,state.customTopics,minutes);
    },

    get canChangeAvatar() {
      return !state.finale && (!state.started || boardComplete(state));
    },

    setPlayers(players) {
      if (state.finale) throw Error('Состав финала уже определён.');
      const previous = [...state.players,...state.retired];
      const reserved = previous.map(p => p.id);
      for (const round of [...state.completed,state]) {
        for (const {firstSeat,playerId, penalized = [], attempts = [], chooserId, bonusId, shieldId, protectedIds = []} of round.history) {
          reserved.push(firstSeat,playerId, chooserId, bonusId, shieldId, ...penalized, ...attempts, ...protectedIds);
        }
      }
      const next = roster(players, reserved,unlockedCount(state.wins));
      if (!mainState) checkNames(next);
      if (!this.canChangeAvatar && previous.some(old => next.some(p => p.id===old.id && p.avatar!==old.avatar))) {
        throw Error('Сменить аватар и способность можно перед началом игры или между наборами.');
      }
      const source={...state.events};
      // Ставки привязаны к участникам, даже если изменился порядок списка.
      for (const [key,event] of Object.entries(source)) {
        if (event?.type!=='auction' || !event.choice) continue;
        const {bids}=event.choice;
        const high=Math.max(...bids);
        const mapped=next.map(p=>bids[state.players.findIndex(old=>old.id===p.id)] ?? 0);
        source[key]={type:'auction',choice:Math.max(...mapped)===high?{bids:mapped}:undefined};
      }
      const events=restoreGifts(source,state.topics,next);
      const retired = state.started ? [...state.retired,...state.players].filter(p=>!next.some(n=>n.id===p.id)) : [];
      if (retired.some(p=>next.some(n=>n.name.toLowerCase()===p.name.toLowerCase())))
        throw Error('Это имя уже есть в статистике. Верните участника из списка выбывших.');
      const deck = availableGifts(next).length===availableGifts(state.players).length ? state.deck : [];
      update({ players: next, retired, deck, events, manualChooser: next.find(p => p.id === state.manualChooser)?.id });
    },

    setChooser(id) {
      if (!currentChooser() || !state.started || boardComplete(state)) {
        throw Error('Сменить игрока можно во время выбора темы.');
      }
      if (!state.players.some(p => p.id === id)) throw Error('Выберите игрока из списка.');
      update({manualChooser: id});
    },

    previewMisses({type, ownerId, penalty}, misses, actions=[]) {
      const shieldId = type === 'shield' ? ownerId : undefined;
      const immune=actions.filter(a=>a.power==='immune').map(a=>a.id);
      const {protectedIds, penalized} = deductions(penalty ? [...misses].filter(id=>!immune.includes(id)) : [], shieldId);
      return roundPlayers(state).map(p => ({
        ...p, score:p.score - (penalized.includes(p.id) ? penalty : 0),
        roundScore:p.roundScore - (penalized.includes(p.id) ? penalty : 0),
        shields:Math.min(2,p.shields + Number(p.id === shieldId)) - Number(protectedIds.includes(p.id)),
        protected:protectedIds.includes(p.id)
      }));
    },

    finish(key, playerId, misses = [], guesses = [], actions, price, duration) {
      if (state.finale) throw Error('Финал уже начался.');
      if (!validKey(key, state.topics)) throw Error('Такого вопроса нет.');
      if (state.history.some(turn => turn.key === key)) throw Error('Этот вопрос уже сыгран.');
      const pending=state.pending[key];
      const context=pending?.context ?? captureTurn(state,key);
      if (playerId !== null && !context.ids.includes(playerId)) {
        throw Error('Выберите игрока из списка.');
      }
      if (!validMisses(misses, playerId) || !misses.every(id => context.ids.includes(id))) {
        throw Error('Проверьте, кто ответил неверно.');
      }
      const [row,col] = key.split('-');
      if (!pending && Number(row) === blockedTopic()) throw Error('Смените тему на один ход.');
      if (context.singleAttempt && (misses.length > 1 || (misses.length && playerId !== null))) {
        throw Error('На этот вопрос есть только одна попытка.');
      }
      if (!pending && state.ordered && values.slice(0,Number(col)).some((_,i) =>
        !state.history.some(turn => turn.key === row+'-'+i))) throw Error('Сначала сыграйте более дешёвые вопросы темы.');
      const rules=this.questionRules(key);
      const {type,responders,forced,ownerId}=rules;
      actions ??= pending?.actions ?? [];
      price ??= pending?.price ?? rules.value;
      if (!validActions(actions,key) || actions.some(a=>!responders.includes(a.id)) ||
          price!==rules.value) throw Error('Проверьте способности и стоимость.');
      if (pending && JSON.stringify(actions)!==JSON.stringify(pending.actions??[])) throw Error('Способности уже выбраны.');
      if (!pending && actions.some(a=>!state.powers || !this.remaining(a.id).includes(a.power) ||
          (a.power==='immune' && !rules.penalty))) throw Error('Способность недоступна.');
      const value=price*(actions.some(a=>a.id===playerId && a.power==='double')?2:1);
      const penalty=rules.penalty===rules.value ? price : rules.penalty;
      guesses = [...guesses];
      if ([playerId,...misses,...guesses].some(id => id !== null && !responders.includes(id)))
        throw Error('Этот игрок не отвечает на вопрос.');
      const turn = {key, playerId, context};
      if (context.firstSeat) turn.firstSeat=context.firstSeat;
      if (pending?.bookmark!==undefined) turn.bookmark=pending.bookmark;
      if (state.minutes && Number.isFinite(duration) && duration>=0) turn.duration=duration;
      if (pending) turn.review={auto:pending.auto,guesses:pending.guesses};
      if (actions.length) turn.actions=actions.map(a=>({...a}));
      if (price!==rules.value) turn.price=price;
      const previousChooserId=currentChooser();
      if (context.chooserId) turn.chooserId=context.chooserId;
      if (context.chooserId!==previousChooserId) turn.previousChooserId=previousChooserId;
      if (type) turn.type = type;
      if (value !== points(key)) turn.value = value;
      if (type === 'union' && playerId) turn.bonusId = responders.find(id => id !== playerId);
      if (turn.bonusId && price!==value) turn.bonusValue=price;
      if (type === 'shield') turn.shieldId = ownerId;
      if (forced && !playerId) misses = responders;
      if (misses.length) turn.mistakes = [...misses];
      if (penalty && misses.length && !turn.bonusId) {
        const immune=misses.filter(id=>actions.some(a=>a.id===id && a.power==='immune'));
        if (immune.length) turn.immune=immune;
        const {protectedIds, penalized} = deductions(misses.filter(id=>!immune.includes(id)), turn.shieldId,context.surprises);
        if (protectedIds.length) turn.protectedIds = protectedIds;
        if (penalized.length) {
          turn.penalized = penalized;
          if (penalty !== value) turn.penalty = penalty;
        }
      }
      // Попытки без штрафа тоже учитываются при выборе следующего игрока.
      const attempts = [...new Set([...misses, ...guesses])].filter(id => id !== playerId);
      if (!attempts.every(id => context.ids.includes(id))) throw Error('Выберите игрока из списка.');
      if (attempts.length > (turn.penalized?.length ?? 0)) turn.attempts = attempts;
      const remaining = {...state.pending};
      delete remaining[key];
      const history=[...state.history];
      if (history.at(-1)?.review) {
        const {review,...previous}=history.pop();
        history.push(previous);
      }
      update({ pending:remaining, started: true, history: [...history, turn], manualChooser: undefined });
      return publicTurn(turn);
    },

    undo(correct=false) {
      if (state.finale) throw Error('Финал уже начался.');
      if (!state.history.length) throw Error('Пока нет ходов для отмены.');
      const last = state.history.at(-1);
      const events = {...state.events};
      if (!correct && events[last.key]) events[last.key] = {type:events[last.key].type};
      const pending={...state.pending};
      if (correct && !retiredQuestion(last.key)) {
        const context=last.context??captureTurn(state,last.key,!!last.type);
        pending[last.key]={bookmark:last.bookmark,actions:last.actions,price:last.price,context:{...context,chooserId:last.chooserId??null},
          misses:last.mistakes??last.penalized??[],auto:last.review?.auto??false,guesses:last.review?.guesses??[]};
      }
      const manualChooser=last.previousChooserId===undefined ? last.chooserId : last.previousChooserId;
      update({ history: state.history.slice(0, -1), manualChooser, events, pending });
    },

    settings(changes) {
      if (!changes || typeof changes !== 'object' || Array.isArray(changes) ||
          Object.keys(changes).some(key => !['seconds','sound','music','frequency',...rules].includes(key) || changes[key] === undefined)) {
        throw Error('Проверьте настройки игры.');
      }
      update(options({ ...state, ...changes }));
    },

    resetAll() {
      if (unreadable) throw Error('Сначала подтвердите замену нечитаемого сохранения.');
      try {
        if (window.localStorage.getItem(STORE) !== stored) {
          throw Error('Другая вкладка изменила игру. Обновите страницу и повторите сброс.');
        }
        window.localStorage.removeItem(STORE);
        stored = null;
        warning = '';
      } catch (error) {
        if (error.name === 'Error') throw error;
        throw Error('Сброс не выполнен. Проверьте доступ к хранилищу браузера.');
      }
      mainState = null;
      practiceGames.fill(null);
      nextPractice = 0;
      state = initialState();
      window.onQuizStorage?.(warning);
    },

    reset() {
      if (mainState) return update({history: [], events: {}, pending:{}, deck:[], retired:[], manualChooser: undefined});
      checkNames(state.players);
      const [first,...rest] = [...state.completed.map(r => r.pack),state.pack,...(state.skippedPacks??state.upcoming)];
      begin(first, state.topics, [], rest, state.players, state.activeTopics, state.minutes);
    }
  };

  function begin(pack, topics, completed, upcoming, players = state.players, customTopics = state.customTopics, minutes=completed.length?state.minutes:undefined) {
    const config = selection(pack, topics,customTopics);
    const activeTopics = customTopics.map((entry,i)=>topics.includes(customId(i)) ? entry : null);
    while (activeTopics.length && !activeTopics.at(-1)) activeTopics.pop();
    const past = [...state.archive];
    past[state.pack] = [...new Set([...past[state.pack], ...state.history.map(turn => turn.key)])];
    for (const turn of [...state.history,...Object.entries(state.pending).map(([key,t])=>({...t,key}))]) {
      for (const action of turn.actions??[]) if (action.power==='swap')
        past[action.pack]=[...new Set([...past[action.pack],turn.key])];
    }
    const wins = completed.length ? state.wins : window.Game.victories;
    const disputes=completed.length?state.disputes:window.Game.disputes;
    update({ ...config, activeTopics, players, wins, minutes, disputes, early:false, skippedPacks:undefined, pending:{}, retired:completed.length?state.retired:[], deck:completed.length?state.deck:[], finale: undefined, history: [], events: {}, completed, upcoming, started: true, archive: past, manualChooser: undefined });
  }
})();
