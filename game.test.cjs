const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const questionKey = x=>[x.q.trim().toLowerCase(),x.picture,x.audio,x.tile,x.cropSide,x.zoom].join('|');
const source = fs.readFileSync(require.resolve('./game.js'), 'utf8');

const bank = Array.from({length:29}, (_,i)=>require('./bank/'+String(i).padStart(2,'0')+'.json'));
for(const [i,row] of bank.entries()) row.finale=require('./finale/'+String(i).padStart(2,'0')+'.json').questions;
const count = bank[0].packs.length;
const counts = (...first)=>[...first,...Array(count-first.length).fill(0)];

function load(localStorage) {
  const window = { localStorage, QUESTIONS:bank };
  vm.runInNewContext(source, { window });
  return window.Game;
}

function namedGame(storage) {
  const game=load(storage);
  game.setPlayers(game.state.players.map((p,i)=>({...p,name:['Аня','Вера','Костя'][i]})));
  return game;
}

test('Отдельный файл тем с фото и проверка целого файла до добавления',()=>{
  const game=namedGame();
  const photo='data:image/jpeg;base64,/9j/2Q==';
  const topic={topic:'Наши фото',items:game.values.map(value=>({q:'Вопрос '+value,a:'Ответ',photo}))};
  const file=topics=>JSON.stringify({format:'quiz-topics-v1',topics});
  game.start(0,[0]);
  game.finish('0-0','p1');
  const before=structuredClone(game.state);
  assert.throws(()=>game.readTopics(file([topic,{topic:'Пустая',items:[]}])));
  assert.throws(()=>game.readTopics(game.exportSave()));
  game.addTopics(game.readTopics(file([topic])));
  assert.equal(game.customTopic(game.companyId).items[0].photo,photo);
  assert.deepEqual(structuredClone(game.state),before);
});

test('Прогноз учитывает финал и меняется после пяти ходов, в том числе после загрузки',()=>{
  const game=namedGame();
  const plan=game.timePlan(30,26);
  assert.equal(plan.count,4);
  assert.equal(plan.questions,24);
  assert.equal(plan.reserve,5);
  game.start(0,[0,1,2,3],1,undefined,30);
  for(let i=0;i<5;i++) game.finish('0-'+i,'p1',[],[],undefined,undefined,30);
  assert.equal(game.forecast.measured,true);
  assert.equal(game.forecast.estimate,17);
  const restored=load();
  restored.importSave(game.exportSave());
  assert.equal(restored.forecast.estimate,17);
  restored.undo();
  assert.equal(restored.forecast.measured,false);
  restored.settings({grandFinal:false});
  assert.equal(restored.timePlan(30,26).count,5);
});

test('Спорные вопросы сохраняются при исправлении, смене раунда и новой партии',()=>{
  const game=namedGame();
  game.start(0,[22],2);
  game.remember('22-0',[],[],false);
  game.bookmark('22-0','Есть другой ответ');
  game.finish('22-0','p1');
  game.undo(true);
  game.finish('22-0','p2');
  for(let i=1;i<6;i++) game.finish('22-'+i,null);
  game.continueGame();
  game.start(2,[1]);
  const restored=load();
  restored.importSave(game.exportSave());
  assert.equal(restored.disputes.length,1);
  const entry=restored.disputes[0];
  assert.equal(entry.reason,'Есть другой ответ');
  assert.equal(entry.points,'Вера +100');
  assert.equal(entry.source,bank[22].packs[0][0].source);
});

test('Знакомые фрагменты учитывают видимую сторону мема и историю других наборов',()=>{
  const game=namedGame();
  const packs=bank[22].packs;
  const first=packs[0][0];
  game.start(0,[22]);
  game.finish('22-0','p1');
  const counts=game.familiarFragments([22]);
  assert.deepEqual([...counts],packs.map(pack=>pack.filter(item=>
    item.picture===first.picture && item.cropSide===first.cropSide).length));
  const opposite=packs.findIndex(pack=>pack.some(item=>
    item.picture===first.picture && item.cropSide!==first.cropSide));
  assert.ok(opposite>0);
  assert.equal(counts[opposite],0);
  assert.equal(counts[0],1);
  game.start(1,[22]);
  assert.deepEqual([...game.familiarFragments([22])],[...counts]);
  assert(!game.familiarFragments([0]).some(Boolean));
});

test('Бумажный участник финала сохраняется при перезагрузке, остальные ставки зафиксированы',()=>{
  const game=namedGame();
  game.start(0,[0]);
  game.finish('0-0','p1');
  game.startFinale({early:true});
  game.openFinalQuestion([0,0,50]);
  game.usePaper('p1');
  assert.throws(()=>game.usePaper('p9'));
  const restored=load();
  restored.importSave(game.exportSave());
  assert.deepEqual([...restored.state.finale.paper],['p1']);
  assert.deepEqual([...restored.state.finale.stakes],[0,0,50]);
});

test('Начало игры, начисление очков, пропуск и отмена', () => {
  const game = load();
  const { players, seconds, sound } = game.state;
  assert.deepEqual(Array.from(players, p => [p.name, p.avatar, p.score]), [
    ['Игрок 1', 0, 0], ['Игрок 2', 1, 0], ['Игрок 3', 2, 0]
  ]);
  assert.equal(seconds, 30);
  assert.equal(sound, true);

  const id = players[1].id;
  game.finish('3-2', id);
  assert.throws(() => game.finish('3-2', players[0].id), /[а-я]/i);
  game.finish('0-0', null);
  assert.deepEqual(Array.from(game.state.players, p => p.score), [0, 400, 0]);
  assert.deepEqual(structuredClone(game.state.history), [
    { key: '3-2', playerId: id }, { key: '0-0', playerId: null }
  ]);
  game.undo();
  assert.deepEqual([...game.state.played], ['3-2']);
  assert.equal(game.state.players[1].score, 400);
  game.undo();
  assert.equal(game.state.players[1].score, 0);
  assert.equal(game.state.played.length, 0);
  game.finish('3-2', players[0].id);
  assert.equal(game.state.players[0].score, 400);
});

test('Все 42 вопроса дают 21 700 очков', () => {
  const game = load();
  const id = game.state.players[0].id;
  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 6; col++) game.finish(`${row}-${col}`, id);
  }
  assert.equal(new Set(game.state.played).size, 42);
  assert.equal(game.state.players[0].score, 21700);
});

test('Изменение состава, сохранение партии, перезапуск с теми же настройками', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  const game = load(storage);
  const [a, b] = game.state.players;
  game.finish('6-5', a.id);
  game.finish('0-0', b.id);
  game.setPlayers([{ name: 'Ира', avatar: 7 }, { ...b, name: 'Глеб', score: 9000 }]);
  assert.deepEqual(Array.from(game.state.players, p => p.score), [0, 100]);
  game.settings({ seconds: 0 });
  game.settings({ sound: false });
  const restored = load(storage);
  assert.deepEqual(structuredClone(restored.state), structuredClone(game.state));
  restored.undo();
  restored.undo();
  assert.equal(restored.state.played.length, 0);
  restored.finish('3-0', b.id);
  restored.reset();
  const fresh = load(storage).state;
  assert.deepEqual(Array.from(fresh.players, p => [p.name, p.score]), [['Ира', 0], ['Глеб', 0]]);
  assert.equal(fresh.seconds, 0);
  assert.equal(fresh.sound, false);
  assert.equal(fresh.history.length, 0);
  assert.equal(fresh.played.length, 0);
});

test('От одного до восьми игроков, все режимы таймера', () => {
  const game = load();
  const players = Array.from({ length: 8 }, (_, avatar) => ({ name: 'Команда ' + avatar, avatar }));
  game.setPlayers(players);
  assert.equal(new Set(game.state.players.map(p => p.id)).size, 8);
  game.setPlayers([{ name: 'Я'.repeat(18), avatar: 0 }]);
  assert.equal(game.state.players.length, 1);
  for (const seconds of [0, 15, 30, 45, 60, 90]) {
    game.settings({ seconds });
    assert.equal(game.state.seconds, seconds);
    assert.equal(game.state.sound, true);
  }
});

test('Неверные данные не изменяют партию', () => {
  const game = load();
  const initial = structuredClone(game.state);
  const player = initial.players[0];
  for (const action of [
    () => game.undo(),
    () => game.finish('7-0', player.id),
    () => game.finish('1-6', null),
    () => game.finish('1-1', 'unknown'),
    () => game.setPlayers([]),
    () => game.setPlayers(Array.from({ length: 9 }, (_, i) => ({ name: String(i), avatar: 0 }))),
    () => game.setPlayers([{ name: '  ', avatar: 0 }]),
    () => game.setPlayers([{ name: 'Я'.repeat(19), avatar: 0 }]),
    () => game.setPlayers([player, { name: ' игрок 1 ', avatar: 1 }]),
    () => game.setPlayers([{ name: 'Толя', avatar: 8 }]),
    () => game.setPlayers([player, { ...player, name: 'Толя' }]),
    () => game.settings({ seconds: 10, sound: false }),
    () => game.settings({ sound: 'false' })
  ]) {
    assert.throws(action, /[а-я]/i);
    assert.deepEqual(structuredClone(game.state), initial);
  }
});

test('Испорченное или недоступное хранилище не мешает играть', () => {
  for (const value of ['{', '{}', '{"players":[]}', '{"history":[null]}']) {
    const game = load({ getItem: () => value, setItem() { throw Error('quota'); } });
    game.finish('0-1', game.state.players[0].id);
    assert.equal(game.state.players[0].score, 200);
  }
});

test('Полные наборы по 156 вопросов без повторов', () => {
  const window = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('./questions.js'), 'utf8'), {window});
  assert.equal(window.QUESTIONS.length, 29);
  assert.equal(new Set(window.QUESTIONS.map(t=>t.topic)).size, 29);
  const seen = new Set();
  for (const [index, topic] of window.QUESTIONS.entries()) {
    const source = require('./bank/'+String(index).padStart(2,'0')+'.json');
    assert.deepEqual(structuredClone(topic), source, 'Обновите сборку командой node pack.cjs');
    assert.equal(topic.packs.length, topic.firstPack?10:count);
    if(!topic.variants) assert.equal(new Set(topic.packs.flat().map(item=>item.a)).size, topic.packs.length*6, topic.topic);
    for (const pack of topic.packs) {
      assert.equal(pack.length, 6);
      assert.equal(new Set(pack.map(item=>item.a)).size,6,topic.topic);
      for (const item of pack) {
        const {q,a,fact}=item;
        assert(q.trim() && a.trim() && fact.trim());
        seen.add(questionKey(item));
      }
    }
  }
  assert.equal(seen.size, count*156+180);
});

test('У одного героя разные требования, а в финале новые подсказки', () => {
  for (const topic of [bank[21], bank[23], bank[25], bank[27]]) {
    const seen = new Set();
    for (const item of [...topic.packs.flat(), ...topic.finale]) {
      const clues = item.q.replace(/^.*?[?.] /, '')
        .replace(/^(?:Нужен специалист\. |Из требований к кандидату\. |Ищем кандидата на должность .+?\. Задача — |Работа — |Должность — .*?\. Главное требование — |Вакансия «.*?»\. )/, '')
        .replace('Условия — ', '').replaceAll(/[«»]/g, '').toLowerCase()
        .split(/(?<=[.?!])\s+/).sort().join('|');
      const key = item.a + '|' + clues;
      assert(!seen.has(key), item.q);
      seen.add(key);
    }
  }
});

test('В «Спорте» и «Играх» ребусы из эмодзи не повторяются', () => {
  for (const topic of [bank[8], bank[13]]) {
    const clues = topic.packs.flat().map(item => item.emoji).filter(Boolean);
    assert.equal(new Set(clues).size, clues.length, topic.topic);
  }
});

test('Одинаковые фотографии в разных темах дают разные задания', () => {
  const photos=bank[24].packs.flat();
  const game = load();
  for (const topic of [bank[9], bank[10], bank[11]]) {
    for (const item of topic.packs.flat().filter(x => x.picture)) {
      const photo = photos.find(x => x.picture === item.picture || x.source && x.source === item.source);
      // В этих вопросах о еде угадывают похожее блюдо, способ приготовления или растение.
      if (!photo || ['Гёдза', 'Дзадзики', 'Темпура', 'Ваниль'].includes(item.a)) continue;
      assert.ok(!game.matchesAnswer(item, photo.a), item.q);
    }
  }
  for(const [topic,pack,slot] of [
    [0,37,1],
    [1,10,1],[1,15,1],[1,25,1],[1,26,1],[1,38,1],[1,44,1],[1,49,1],
    [8,1,3],[8,2,1],[8,5,1],
    [15,1,2],[15,1,6],[15,3,3],[15,4,3],[15,5,2],[15,5,3],[15,6,1],[15,7,1],[15,7,3],[15,8,2],
    [17,2,1],[17,4,1],[17,7,1],[17,9,2]
  ]) {
    const item=bank[topic].packs[pack-1][slot-1];
    const photo=photos.find(x=>x.picture===item.picture || x.source && x.source===item.source);
    assert.ok(photo,item.picture);
    assert.ok(!game.matchesAnswer(item,photo.a),item.q);
  }
});

test('В «Меме без подписи» все 426 заданий различаются по картинке или открытой половине', () => {
  const rows=bank[22].packs.flat();
  assert.equal(rows.length,426);
  const {createHash}=require('node:crypto');
  const keys=rows.map(({picture,cropSide})=>{
    assert.ok(['left','right','top','bottom'].includes(cropSide),picture);
    const bytes=fs.readFileSync(require('node:path').join(__dirname,'assets',picture));
    return createHash('sha256').update(bytes).digest('hex')+'|'+cropSide;
  });
  assert.equal(new Set(keys).size,rows.length);
});

test('В «Угадай по звуку» уникальны вопросы, ответы и записи, включая финал', () => {
  const {createHash}=require('node:crypto');
  const {packs,finale}=bank[26];
  assert.equal(packs.length,71);
  assert.equal(finale.length,20);
  const rows=[...packs.flat(),...finale];
  const normalized=text=>text.normalize('NFC').toLowerCase().replaceAll('ё','е').replace(/[^\p{L}\p{N}]/gu,'');
  const questions=new Set(), answers=new Set(), recordings=new Set();
  for(const item of rows) {
    const question=normalized(item.q), answer=normalized(item.a);
    assert(!questions.has(question),'Повтор вопроса — '+item.q);
    assert(!answers.has(answer),'Повтор ответа — '+item.a);
    questions.add(question);
    answers.add(answer);
    const bytes=fs.readFileSync(require('node:path').join(__dirname,'assets',item.audio));
    const hash=createHash('sha256').update(bytes).digest('hex');
    assert(bytes.length && !recordings.has(hash),'Пустая или повторная запись — '+item.audio);
    recordings.add(hash);
    for(const url of [item.source,...(item.additionalSources??[])]) assert.match(url,/^https:\/\//);
  }
});

test('В «Маскировке ИИ» уникальны вопросы, рисунки, оригиналы и ответы, включая финал', () => {
  const mask=bank[28];
  const rows=[...mask.packs.flat(),...mask.finale];
  const normalized=text=>text.normalize('NFC').toLowerCase().replaceAll('ё','е').replace(/[^\p{L}\p{N}]/gu,'');
  const names=item=>[item.a,...(item.aliases||[])].map(normalized);
  const {createHash}=require('node:crypto');
  const digests=new Map();
  const readAsset=file=>fs.readFileSync(require('node:path').join(__dirname,'assets',file));
  function photoHash(file) {
    if(!digests.has(file)) digests.set(file,createHash('sha256').update(readAsset(file)).digest('hex'));
    return digests.get(file);
  }
  assert.equal(mask.packs.length,71);
  assert.equal(mask.finale.length,20);
  assert.equal(rows.length,446);
  const [punch,jack]=mask.packs[13].slice(3,5);
  assert.deepEqual([punch.a,jack.a],['Дырокол','Автомобильный ромбический домкрат']);
  assert.deepEqual([punch.tile,jack.tile],[0,1]);
  assert.equal(punch.picture,jack.picture);
  assert.equal(mask.packs[13][2].a,'Пресс для чеснока');
  assert.equal(mask.packs[13][5].a,'Тёрка');
  assert.match(mask.packs[13][5].q,/Вулкан/);
  assert.equal(mask.packs[14][3].a,'Молния');
  assert.match(mask.packs[14][3].q,/Два косяка/);
  assert.equal(mask.packs[1][4].a,'Ремень');
  assert.equal(mask.packs[1][5].a,'Кисти');
  assert(load().matchesAnswer(punch,'канцелярский дырокол'));
  assert(load().matchesAnswer(jack,'Домкрат'));
  const batch02=[[13, 0, "Счёты", 0, "2.2", "Барабан"], [13, 1, "Ручная мясорубка", 1, "2.3", "Круассан"], [14, 0, "Садовая лейка", 2, "3.2", "Виолончель"], [14, 1, "Степлер", 3, "3.3", "Пельмени"], [15, 0, "Метроном", 4, "4.2", "Балалайка"], [15, 1, "Яйцерезка", 5, "4.3", "Вафли"], [16, 1, "Швейная машинка", 6, "5.3", "Макарон"], [17, 1, "Консервный нож", 7, "6.3", "Пицца"]];
  for(const [pack,col,answer,tile,earliest,oldAnswer] of batch02) {
    const item=mask.packs[pack][col];
    assert.equal(item.a,answer);
    assert.equal(item.tile,tile);
    assert.equal(item.picture,'quiz-mask-b02-v1.png');
    const [oldPack,oldCol]=earliest.split('.').map(Number);
    assert.equal(mask.packs[oldPack-1][oldCol-1].a,oldAnswer);
    assert(load().matchesAnswer(item,item.aliases?.[0]??answer));
  }
  const checkedSheets=new Set();
  assert.equal(new Set(rows.map(item=>normalized(item.q))).size, rows.length);
  assert.equal(new Set(rows.map(item=>normalized(item.a))).size, rows.length);
  for(const item of rows) {
    assert(Number.isInteger(item.tile) && item.tile>=0 && item.tile<12 && item.after);
    if(!checkedSheets.has(item.picture)) {
      const png=readAsset(item.picture);
      assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1448,1086]);
      checkedSheets.add(item.picture);
    }
    for(const other of rows.filter(row=>row!==item)) {
      assert(!(other.picture===item.picture && other.tile===item.tile),item.a);
      assert.notEqual(other.after,item.after,item.a);
      if(item.source) assert.notEqual(other.source,item.source,item.a);
      if(other.after) assert.notEqual(photoHash(other.after),photoHash(item.after),item.a);
      assert(!names(other).some(name=>names(item).includes(name)),item.a);
    }
  }
  assert.equal(new Set(rows.map(item=>[item.picture,item.tile,item.after].join('|'))).size,446);
});

test('Во всех наборах есть медиа даже при выборе семи стартовых тем', () => {
  for(let pack=0;pack<count;pack++) {
    const questions=bank.slice(0,7).flatMap(topic=>topic.packs[pack]);
    assert(questions.some(item=>item.picture || item.audio || item.video),'Набор № '+(pack+1));
  }
});

test('Банк учитывает сыгранные карточки, отмену, архив и отдельный резерв', () => {
  const game=namedGame();
  const rows=game.bankStats();
  assert.equal(rows.length,29);
  assert.equal(rows[15].unused,80);
  assert.equal(rows[4].reserve,bank[4].reserve.length);
  assert.equal(rows[4].total,bank[4].packs.length*6+bank[4].finale.length);
  game.start(61,[15]);
  game.finish('15-0',null);
  assert.equal(game.bankStats()[15].unused,79);
  game.undo();
  assert.equal(game.bankStats()[15].unused,80);
  game.finish('15-0',null);
  game.start(62,[15]);
  assert.equal(game.bankStats()[15].used,1);
  game.start(61,[15]);
  game.finish('15-0',null);
  assert.equal(game.bankStats()[15].used,1);
});

test('Каждый набор работает со всеми 26 темами, в том числе с двузначными номерами', () => {
  const game = namedGame();
  const topics = bank.flatMap((row,i)=>row.firstPack?[]:[i]);
  const id = game.state.players[0].id;
  for(let pack=0;pack<count;pack++) {
    game.start(pack,topics);
    assert.equal(game.state.total,156);
    assert.equal(game.state.players[0].score,0);
    for(const row of topics) for(let c=0;c<6;c++) game.finish(row+'-'+c,id);
    assert.equal(game.state.players[0].score,80600);
    assert.equal(game.state.played.length,156);
    assert.throws(()=>game.finish('28-5',id));
    game.undo();
    assert.equal(game.state.players[0].score,79600);
    assert.equal(game.seenCounts([28])[pack],5);
    game.finish('28-5',null);
  }
  assert.deepEqual(Array.from(game.seenCounts(topics)),Array(count).fill(156));
  assert.deepEqual(Array.from(game.seenCounts([0,5,14])),Array(count).fill(18));
});

test('Настройка новой игры и отмена хода не повреждают старую историю', () => {
  const data = new Map();
  const storage = { getItem:key=>data.get(key), setItem:(key,v)=>data.set(key,v) };
  const game = namedGame(storage);
  const topics = [2,10,14];
  game.start(4,topics);
  topics[0]=5;
  assert.equal(game.state.total,18);
  assert.throws(()=>game.finish('5-0',null));
  game.finish('2-4','p1');
  game.finish('14-1','p2');
  const saved = structuredClone(game.state);
  for(const [pack,rows] of [[count,[0]],[-1,[0]],[1,[]],[0,[2,2]],[3,['0']],[0,[15]]]) {
    assert.throws(()=>game.start(pack,rows));
    assert.deepEqual(structuredClone(game.state),saved);
  }
  const restored = load(storage);
  assert.deepEqual(structuredClone(restored.state),saved);
  restored.undo();
  restored.start(1,[14]);
  assert.equal(restored.state.total,6);
  assert.deepEqual(Array.from(restored.seenCounts([2,10,14])),counts(0,0,0,0,1));
  restored.finish('14-5','p1');
  restored.reset();
  assert.equal(load(storage).state.pack,1);
  assert.deepEqual(Array.from(load(storage).seenCounts([14])),counts(0,1));
});

test('Сохранение прежней версии открывается на семи исходных темах первого набора', () => {
  const old={players:[{id:'p1',name:'Аня',avatar:0}],history:[{key:'6-5',playerId:'p1'}],seconds:45,sound:false};
  const game=load({getItem:()=>JSON.stringify(old)});
  assert.equal(game.state.started,true);
  assert.equal(game.state.pack,0);
  assert.equal(game.state.total,42);
  assert.deepEqual(Array.from(game.state.topics),[0,1,2,3,4,5,6]);
  assert.equal(game.state.players[0].score,1000);
  assert.equal(game.state.seconds,45);
  assert.equal(game.state.sound,false);
  assert.deepEqual(Array.from(game.seenCounts([6])),counts(1));
});

test('Два теста по шесть тем дополняют основной банк без повторов', () => {
  const window = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('./questions.js'), 'utf8'), {window});
  assert.equal(window.PRACTICE.length,6);
  const all=[...window.QUESTIONS,...window.PRACTICE];
  assert.equal(new Set(all.map(({topic})=>topic)).size,35);
  const texts = all.flatMap(({packs})=>packs.flat().map(questionKey));
  assert.equal(new Set(texts).size,count*156+180+72);
  for (const [i,group] of window.PRACTICE.entries()) {
    assert.deepEqual(structuredClone(group),require('./practice/0'+i+'.json'));
    assert.equal(group.packs.length,2);
    for(const pack of group.packs) {
      assert.equal(pack.length,6);
      assert(pack.every(({q,a,fact})=>q.trim() && a.trim() && fact.trim()));
    }
  }
});

test('Переключение тестов, их сброс и выход не записывают ничего в основную игру', () => {
  const data = new Map(), writes=[];
  const storage = { getItem:key=>data.get(key), setItem:(key,v)=>{writes.push(key);data.set(key,v)} };
  const game = namedGame(storage);
  game.start(4,[12,13,14]);
  game.finish('13-4','p2');
  const main=structuredClone(game.state);
  const count=writes.length;
  game.switchPractice();
  assert(game.practicing);
  assert.equal(game.state.total,36);
  assert.equal(game.state.pack,0);
  assert.equal(game.state.players[1].score,0);
  game.finish('0-4','p2');
  game.setPlayers([{name:'Маша',avatar:2}]);
  game.settings({seconds:0,sound:false});
  assert.deepEqual(Array.from(game.seenCounts([0,13])),counts(0,0,0,0,1));
  assert.throws(()=>game.start(4,[1]));
  game.switchPractice();
  assert.equal(game.state.pack,1);
  assert.equal(game.state.played.length,0);
  game.finish('3-1',null);
  game.switchPractice();
  assert.deepEqual(Array.from(game.state.played),['0-4']);
  game.reset();
  assert.equal(game.state.played.length,0);
  assert.deepEqual(structuredClone(load(storage).state),main);
  game.exitPractice();
  assert(!game.practicing);
  assert.deepEqual(structuredClone(game.state),main);
  assert.equal(writes.length,count);
});

test('Вопросы уникальны во всей игре, названия фильмов по смайликам — внутри темы', () => {
  assert(count>=71);
  const practice=Array.from({length:6},(_,i)=>require('./practice/0'+i+'.json'));
  const normalize=s=>s.normalize('NFC').toLowerCase().replaceAll('ё','е').replace(/[^\p{L}\p{N}]/gu,'');
  const films=bank[18];
  const answers=new Set([...bank,...practice].filter(t=>t!==films && !t.variants && t!==bank[19])
    .flatMap(t=>t.packs.slice(0,t.firstPack?0:5).flat().map(x=>normalize(x.a))));
  const questions=new Set();
  for(const topic of [...bank,...practice]) {
    for(const [index,pack] of topic.packs.entries()) for(const item of pack) {
      const {q,a}=item;
      const key=questionKey(item);
      assert(!questions.has(key),q);
      questions.add(key);
      if(topic===films || topic.variants || topic===bank[19] || (!topic.firstPack && index<5)) continue;
      assert(!answers.has(normalize(a)),a);
      answers.add(normalize(a));
    }
  }
  const cards=films.packs.flat();
  assert(cards.every(item=>item.emoji?.trim()));
  assert.equal(new Set(cards.map(item=>item.emoji)).size,count*6);
  assert.equal(new Set([...cards,...films.finale].map(item=>normalize(item.a))).size,count*6+20);
});

test('Общий счёт сохраняется между наборами, частично сыгранные пропускаются, повтора после последнего нет', () => {
  let saved;
  const storage={getItem:()=>saved,setItem:(_,value)=>{saved=value}};
  const game=namedGame(storage);
  game.start(0,[14]);
  game.finish('14-1',null);
  game.start(1,[2]);
  game.finish('2-2','p2');
  game.start(count-1,[14]);
  assert.throws(()=>game.continueGame());
  const finishRound=g=>{for(let i=0;i<6;i++)g.finish('14-'+i,'p1')};
  finishRound(game);
  assert.equal(game.nextPack,1);
  game.continueGame();
  assert.equal(game.state.pack,1);
  assert.equal(game.state.players[0].score,3100);
  assert.equal(game.state.players[1].score,0);
  assert.equal(game.state.round,2);
  assert.equal(game.state.played.length,0);
  assert.throws(()=>game.undo());
  game.finish('14-5','p1');
  const restored=load(storage);
  assert.equal(restored.state.players[0].score,4100);
  restored.undo();
  assert.equal(restored.state.players[0].score,3100);
  for(let i=1;i<count-1;i++){
    assert.equal(restored.state.pack,i);
    finishRound(restored);
    assert.equal(restored.state.players[0].score,3100*(i+1));
    if(i<count-2) restored.continueGame();
  }
  assert.equal(restored.nextPack,null);
  assert.throws(()=>restored.continueGame());
  restored.reset();
  assert.equal(restored.state.players[0].score,0);
  assert.equal(restored.state.round,1);
});

test('Переход из старого сохранения пяти наборов в шестой не стирает историю', () => {
  const saved={...load().state,archive:Array.from({length:5},()=>['0-0']),pack:4,topics:[0],
    history:Array.from({length:6},(_,i)=>({key:'0-'+i,playerId:'p1'}))};
  const game=load({getItem:()=>JSON.stringify(saved)});
  assert.equal(game.nextPack,5);
  game.continueGame();
  assert.deepEqual(Array.from(game.seenCounts([0])),counts(1,1,1,1,6));
  game.switchPractice();
  assert.equal(game.nextPack,null);
  assert.throws(()=>game.continueGame());
  game.exitPractice();
  assert.equal(game.state.players[0].score,3100);
});

test('План партии проходит по кругу, переживает перезагрузку и дополняется только свежими наборами', () => {
  let saved;
  const storage={getItem:()=>saved,setItem:(_,value)=>{saved=value}};
  const game=namedGame(storage);
  game.start(0,[0]);
  game.finish('0-0',null);
  for(const n of [0,1.5,count,'2']) assert.throws(()=>game.start(count-1,[0],n));
  game.start(count-1,[0],2);
  assert.deepEqual([...game.state.upcoming],[1]);
  assert.equal(game.state.rounds,2);
  const finish=g=>{for(let i=0;i<6;i++) g.finish('0-'+i,'p1',['p2'])};
  game.settings({penalties:true});
  finish(game);
  assert.deepEqual([...game.extraPacks],[]);
  assert.throws(()=>game.continueGame([2]));
  const resumed=load(storage);
  resumed.continueGame();
  assert.equal(resumed.state.pack,1);
  assert.deepEqual(Array.from(resumed.state.players,p=>[p.score,p.roundScore]),[[3100,0],[-3100,0],[0,0]]);
  finish(resumed);
  assert.deepEqual(Array.from(resumed.state.players,p=>[p.score,p.roundScore]),[[6200,3100],[-6200,-3100],[0,0]]);
  for(const extra of [[],[0],[1],[count-1],[count],[2,2],[2,0]]) assert.throws(()=>resumed.continueGame(extra));
  resumed.continueGame([4,2]);
  const extended=load(storage);
  assert.equal(extended.state.round,3);
  assert.equal(extended.state.rounds,4);
  assert.equal(extended.state.pack,4);
  assert.deepEqual([...extended.state.upcoming],[2]);
  finish(extended);
  extended.continueGame();
  assert.equal(extended.state.pack,2);
  assert.equal(extended.state.players[1].score,-9300);
  extended.reset();
  assert.equal(extended.state.pack,count-1);
  assert.deepEqual([...extended.state.upcoming],[1,4,2]);
  assert.equal(extended.state.players[1].score,0);
});

test('Штрафы сохраняются вместе с ходом, не пересчитываются при смене правил и отменяются с наградой', () => {
  let saved;
  const storage={getItem:()=>saved,setItem:(_,value)=>{saved=value}};
  const game=namedGame(storage);
  const scores=g=>Array.from(g.state.players,p=>p.score);
  assert.equal(game.state.penalties,false);
  game.finish('0-1','p1',['p2']);
  assert.deepEqual(scores(game),[200,0,0]);
  game.settings({penalties:true});
  for(const misses of [['p1'],['p2','p2'],['nobody'],null]) assert.throws(()=>game.finish('0-5','p1',misses));
  const misses=['p2','p3'];
  game.finish('0-5','p1',misses);
  misses.pop();
  game.state.history.at(-1).penalized.pop();
  assert.deepEqual(scores(game),[1200,-1000,-1000]);
  game.settings({penalties:false});
  const restored=load(storage);
  assert.deepEqual(scores(restored),[1200,-1000,-1000]);
  restored.undo();
  assert.deepEqual(scores(restored),[200,0,0]);
  restored.settings({penalties:true});
  restored.finish('0-5',null,['p1','p2','p3']);
  assert.deepEqual(scores(restored),[-800,-1000,-1000]);
  const [a,b]=restored.state.players;
  restored.setPlayers([a,b]);
  restored.setPlayers([a,b,{name:'Новый',avatar:2}]);
  assert.deepEqual(scores(restored),[-800,-1000,0]);
});

test('Игра по порядку учитывает сыгранные до включения правила вопросы и отмену',()=>{
  const game=load();
  game.finish('1-1','p2');
  game.settings({ordered:true});
  assert.throws(()=>game.finish('1-2',null));
  game.finish('1-0',null);
  game.finish('1-2','p3');
  game.undo();
  assert.throws(()=>game.finish('1-3',null));
  assert.throws(()=>game.finish('2-1',null));
  game.settings({ordered:false});
  game.finish('1-3',null);
  assert.throws(()=>game.settings({penalties:1}));
  assert.throws(()=>game.settings({ordered:'yes'}));
});

test('Перед новой игрой нужны имена, прежние сохранения с номерами открываются',()=>{
  const game=load();
  assert.throws(()=>game.start(1,[2]),/Замените/);
  assert.throws(()=>game.reset(),/Замените/);
  for(const name of ['Игрок 1','  иГРоК   8  ','Игрок2','   ']) {
    assert.throws(()=>game.setPlayers([{name,avatar:1}]));
  }
  assert.equal(game.state.started,false);
  const old={...game.state,started:true,history:[{key:'0-0',playerId:'p1'}]};
  const restored=load({getItem:()=>JSON.stringify(old)});
  assert.equal(restored.state.players[0].score,100);
  restored.setPlayers([{id:'p1',name:'Аня',avatar:0}]);
  restored.start(1,[2]);
  assert.equal(restored.state.pack,1);
});

test('Можно выбрать произвольный порядок свежих наборов и повторить первый',()=>{
  const game=namedGame();
  game.start(3,[0]);
  game.finish('0-0','p1');
  for(const queue of [[3],[2,2],[5],[count],['1']]) assert.throws(()=>game.start(5,[0],queue));
  const queue=[4,2,7];
  game.start(3,[0],queue);
  queue.pop();
  assert.deepEqual([...game.state.upcoming],[4,2,7]);
  for(let i=0;i<6;i++) game.finish('0-'+i,null);
  game.continueGame();
  assert.equal(game.state.pack,4);
  assert.deepEqual([...game.state.upcoming],[2,7]);
});

test('Смена темы, порядок и одна попытка совместимы и сохраняются вместе с блицем',()=>{
  let saved;
  const storage={getItem:()=>saved,setItem:(_,s)=>saved=s};
  const game=namedGame(storage);
  game.start(1,[1,11]);
  for(const key of ['alternate','blitz','singleAttempt']) {
    assert.equal(game.state[key],false);
    assert.throws(()=>game.settings({[key]:1}));
  }
  game.settings({alternate:true,blitz:true,singleAttempt:true,ordered:true,penalties:true});
  assert.throws(()=>game.finish('1-0','p1',['p2']));
  assert.throws(()=>game.finish('1-0',null,['p1','p2']));
  game.finish('1-0',null,['p1']);
  assert.equal(game.state.players[0].score,-100);
  const restored=load(storage);
  assert.equal(restored.state.blitz,true);
  assert.equal(restored.state.singleAttempt,true);
  assert.equal(restored.blockedTopic,1);
  assert.throws(()=>restored.finish('1-1',null));
  assert.throws(()=>restored.finish('11-1',null));
  restored.undo();
  assert.equal(restored.blockedTopic,null);
  for(let i=0;i<5;i++){
    restored.finish('1-'+i,'p1');
    restored.finish('11-'+i,null);
  }
  restored.finish('1-5',null);
  restored.finish('11-5','p1');
  assert.equal(restored.blockedTopic,null);
  restored.start(0,[11]);
  restored.finish('11-0',null);
  restored.finish('11-1','p1');
});

test('Темы считаются по числу ответов и ошибок за все раунды с учётом отмены',()=>{
  let saved;
  const storage={getItem:()=>saved,setItem:(_,s)=>saved=s};
  const game=namedGame(storage);
  game.start(2,[1,10],2);
  game.settings({penalties:true});
  game.finish('10-5','p1',['p2']);
  game.finish('1-0','p1',['p2']);
  game.finish('1-1','p1',['p2']);
  game.settings({penalties:false});
  for(const row of [1,10]) for(let i=0;i<6;i++){
    const key=row+'-'+i;
    if(!game.state.played.includes(key)) game.finish(key,null,['p2','p3']);
  }
  const stats=(g,id)=>structuredClone(g.topicStats.get(id));
  assert.deepEqual(stats(game,'p1').favorite,{count:2,topics:[1]});
  assert.deepEqual(stats(game,'p2').leastFavorite,{count:6,topics:[1,10]});
  assert.deepEqual(stats(game,'p3').leastFavorite,{count:5,topics:[10]});
  game.continueGame();
  game.settings({penalties:true});
  game.finish('10-0','p1',['p2']);
  const loaded=load(storage);
  assert.deepEqual(stats(loaded,'p1').favorite,{count:2,topics:[1,10]});
  assert.deepEqual(stats(loaded,'p2').leastFavorite,{count:7,topics:[10]});
  loaded.undo();
  assert.deepEqual(stats(loaded,'p2').leastFavorite,{count:6,topics:[1,10]});
  loaded.reset();
  assert.deepEqual(stats(loaded,'p1').favorite,{count:0,topics:[]});
});

test('Автопроверка сохраняется, для старых партий остаётся ручной режим', () => {
  let data;
  const storage = { getItem:()=>data, setItem:(_,s)=>{data=s} };
  const game=namedGame(storage);
  assert.equal(game.state.autoCheck,false);
  assert.throws(()=>game.settings({autoCheck:1}));
  game.settings({autoCheck:true});
  assert.equal(load(storage).state.autoCheck,true);
  const old=JSON.parse(data);
  delete old.autoCheck;
  data=JSON.stringify(old);
  assert.equal(load(storage).state.autoCheck,false);
  assert.equal(load(storage).state.players[0].name,'Аня');
});

test('Сверка принимает полные варианты, сохраняя значимые различия и границы слов', () => {
  const match=load().matchesAnswer;
  const composer=bank[0].packs[0][3];
  for(const answer of ['  «ПЕТР   чайковский»! ', 'Чайковский','Пётр Ильич Чайковский']) {
    assert.ok(match(composer,answer));
  }
  for(const answer of ['','...','Чай','Пётр','ПетрЧайковский','Не Чайковский','Чайковскии']) {
    assert.ok(!match(composer,answer));
  }
  assert.ok(match(bank[5].packs[0][1],'аська'));
  assert.ok(match(bank[5].packs[0][1],'icq'));
  assert.ok(!match(bank[0].packs[0][4],'2'));
  assert.ok(match({a:'−39,1 °C'},'-39.1 °C'));
  assert.ok(!match({a:'−39,1 °C'},'39,1 °C'));
  assert.ok(!match({a:'7,5 градуса'},'75 градуса'));
  assert.ok(!match({a:'В 7:15'},'В 715'));
  assert.ok(!match({a:'Соль и перец'},'Соль'));
  assert.ok(!match({a:'Кто-то или что-то'},'Кто-то'));
});

test('Автопроверка принимает короткие ответы и различает буквы в белорусской подписи', () => {
  const match=load().matchesAnswer;
  const kay=bank[0].packs[53][4];
  for(const answer of ['после первого','первого','1']) assert.ok(match(kay,answer));
  assert.ok(!match(kay,'Два раза'));
  const caption=bank[3].packs[29][4];
  assert.ok(match(caption,'о'));
  for(const letter of ['И','І']) assert.ok(!match(caption,letter));
  assert.ok(match(bank[1].packs[38][5],'Покупательная способность'));
  assert.ok(match(bank[8].packs[69][2],'Ноль-ноль'));
  assert.ok(match(bank[22].packs[0][2],'2000'));
});

test('Для каждого вопроса подходят его основной ответ и все добавленные варианты', () => {
  const match=load().matchesAnswer;
  const practice=Array.from({length:6},(_,i)=>require('./practice/0'+i+'.json'));
  for(const topic of [...bank,...practice]) for(const item of topic.packs.flat()) {
    for(const answer of [item.a,...(item.aliases||[])]) assert.ok(match(item,answer),item.q);
  }
});

test('Право выбора темы переходит победителю, сохраняется и возвращается при отмене',()=>{
  let saved;
  const storage={getItem:()=>saved,setItem:(_,s)=>saved=s};
  const game=namedGame(storage);
  game.start(0,[0],2);
  assert.equal(game.state.winnerChooses,true);
  assert.equal(game.state.chooserId,'p1');
  const legacy=JSON.parse(saved);
  delete legacy.chooserDefault;
  legacy.winnerChooses=false;
  assert.equal(load({getItem:()=>JSON.stringify(legacy)}).state.chooserId,'p1');
  game.settings({winnerChooses:false});
  assert.equal(load(storage).state.chooserId,null);
  assert.throws(()=>game.setChooser('p2'));
  assert.throws(()=>game.settings({winnerChooses:1}));
  game.settings({winnerChooses:true});
  assert.equal(game.state.chooserId,'p1');
  assert.throws(()=>game.setChooser('missing'));
  game.setChooser('p3');
  assert.equal(load(storage).state.chooserId,'p3');
  game.finish('0-0','p2');
  const restored=load(storage);
  assert.equal(restored.state.chooserId,'p2');
  restored.undo();
  assert.equal(restored.state.chooserId,'p3');
  assert.equal(restored.state.played.length,0);
  for(let i=0;i<6;i++) restored.finish('0-'+i,'p2');
  assert.throws(()=>restored.setChooser('p3'));
  restored.continueGame();
  assert.equal(restored.state.chooserId,'p1');
  restored.switchPractice();
  assert.equal(restored.state.chooserId,'p1');
  restored.setChooser('p3');
  restored.exitPractice();
  assert.equal(restored.state.chooserId,'p1');
  restored.reset();
  assert.equal(restored.state.chooserId,'p1');
  restored.setChooser('p3');
  restored.setPlayers(restored.state.players.slice(0,2));
  assert.equal(restored.state.chooserId,'p1');
  restored.setPlayers([restored.state.players[1]]);
  restored.finish('0-0',null);
  assert.equal(restored.state.chooserId,'p2');
});

test('Если никто не угадал, учитываются ответы и ошибки без штрафов за все раунды',()=>{
  let saved;
  const storage={getItem:()=>saved,setItem:(_,s)=>saved=s};
  const game=namedGame(storage);
  game.start(0,[0],2);
  for(const [i,id] of ['p2','p3','p1'].entries()) {
    game.finish('0-'+i,null);
    assert.equal(game.state.chooserId,id);
  }
  game.finish('0-3','p2');
  game.finish('0-4','p1');
  game.finish('0-5',null,['p3']);
  assert.equal(game.state.chooserId,'p2');
  assert.deepEqual(Array.from(game.state.players,p=>p.score),[800,600,0]);
  const restored=load(storage);
  restored.continueGame();
  assert.equal(restored.state.chooserId,'p2');
  restored.finish('0-0',null);
  assert.equal(restored.state.chooserId,'p1');
  restored.undo();
  restored.finish('0-0',null,[],['p1']);
  assert.equal(restored.state.chooserId,'p3');
  restored.settings({penalties:true});
  restored.finish('0-1',null,['p2']);
  assert.equal(restored.state.chooserId,'p1');
  assert.equal(restored.state.players[1].score,400);
  restored.undo();
  assert.equal(restored.state.chooserId,'p3');
});

// Управляем только жребием в отдельном контексте игры.
function giftGame(firstAvatar=0) {
  let saved, random=0;
  const storage={getItem:()=>saved,setItem:(_,data)=>{saved=data}};
  function restore() {
    const window={localStorage:storage,QUESTIONS:bank};
    vm.runInNewContext(source,{window,Math:Object.assign(Object.create(Math),{random:()=>random})});
    return window.Game;
  }
  const game=restore();
  game.setPlayers(game.state.players.map((p,i)=>({...p,name:['Аня','Вера','Костя'][i],avatar:i?p.avatar:firstAvatar})));
  game.start(0,[0],2);
  return {game,restore,roll:n=>{random=n}};
}
const scoresOf=game=>Array.from(game.state.players,p=>p.score);

test('По умолчанию шанс 25%, жребий сохраняется для подарков и обычных вопросов',()=>{
  const {game,restore,roll}=giftGame();
  assert.equal(game.state.surprises,true);
  assert.equal(game.state.frequency,25);
  assert.throws(()=>game.settings({frequency:35}));
  assert.throws(()=>game.settings({surprises:0}));
  roll(.25);
  assert.equal(game.openCell('0-0'),null);
  roll(.01);
  assert.equal(game.openCell('0-1').type,'double');
  game.settings({frequency:100,penalties:true});
  assert.equal(game.openCell('0-0'),null);
  assert.throws(()=>game.finish('0-1','p1'));
  game.questionRules('0-1',{});
  game.finish('0-1','p2',['p1']);
  const next=restore();
  assert.deepEqual(scoresOf(next),[-400,400,0]);
  next.undo();
  assert.deepEqual(scoresOf(next),[0,0,0]);
  roll(.99);
  assert.equal(next.openCell('0-1').type,'double');
  next.settings({surprises:false});
  assert.equal(next.openCell('0-1'),null);
  next.finish('0-1','p2');
  assert.equal(restore().state.surprises,false);
  assert.deepEqual(scoresOf(restore()),[0,200,0]);
});

test('Кот и заморозка ограничивают победителей, ошибки и записанные версии',()=>{
  const {game,restore,roll}=giftGame();
  game.settings({frequency:100});
  roll(3.5/7);
  assert.equal(game.openCell('0-0').type,'cat');
  assert.throws(()=>game.questionRules('0-0',{ownerId:'p1',targetId:'p1'}));
  assert.throws(()=>game.questionRules('0-0',{ownerId:'p2',targetId:'p1'}));
  game.questionRules('0-0',{ownerId:'p1',targetId:'p3'});
  const next=restore();
  assert.deepEqual([...next.questionRules('0-0').responders],['p3']);
  assert.throws(()=>next.finish('0-0','p2'));
  assert.throws(()=>next.finish('0-0','p3',['p2']));
  next.finish('0-0','p3');
  roll(4.5/7);
  assert.equal(next.openCell('0-1').type,'freeze');
  next.questionRules('0-1',{ownerId:'p3',targetId:'p2'});
  assert.throws(()=>next.finish('0-1',null,[],['p2']));
  next.finish('0-1','p1');
  assert.deepEqual(scoresOf(next),[200,0,100]);
});

test('Аукцион проверяет ставки и не меняет победителя после показа вопроса',()=>{
  const {game,restore,roll}=giftGame();
  game.settings({frequency:100});
  roll(5.5/7);
  assert.equal(game.openCell('0-2').type,'auction');
  for(const bids of [[0,0,800],[100,100,0],[1300,200,0],[150,0,0],[-100,0,0],[100]]) {
    assert.throws(()=>game.questionRules('0-2',{bids}));
  }
  game.questionRules('0-2',{bids:[0,0,100]});
  const next=restore();
  const rules=next.questionRules('0-2',{bids:[1000,0,0]});
  assert.deepEqual([...rules.responders],['p3']);
  assert.equal(rules.value,100);
  next.finish('0-2',null);
  assert.deepEqual(scoresOf(next),[0,0,-100]);
  next.undo();
  next.questionRules('0-2',{bids:[0,100,0]});
  next.finish('0-2','p2');
  assert.deepEqual(scoresOf(restore()),[0,100,0]);
});

test('На аукционе можно поставить весь счёт на вопрос за 100 и сохранить результат',()=>{
  const {game,restore,roll}=giftGame();
  game.settings({penalties:true,surprises:false});
  game.finish('0-5','p1',['p3']);
  game.finish('0-4','p1');
  game.finish('0-3','p2');
  game.settings({surprises:true,frequency:100});
  roll(5.5/7);
  assert.equal(game.openCell('0-0').type,'auction');
  assert.deepEqual(Array.from(game.state.players,p=>game.bidLimit(p)),[1800,600,100]);
  assert.throws(()=>game.questionRules('0-0',{bids:[1900,0,0]}));
  assert.throws(()=>game.questionRules('0-0',{bids:[0,0,200]}));
  game.questionRules('0-0',{bids:[1800,600,100]});
  const next=restore();
  assert.equal(next.questionRules('0-0').value,1800);
  next.finish('0-0','p1');
  assert.deepEqual(scoresOf(restore()),[3600,600,-1000]);
  next.undo();
  assert.deepEqual(scoresOf(next),[1800,600,-1000]);
  next.questionRules('0-0',{bids:[1800,600,100]});
  next.finish('0-0','p1');
  next.finish('0-1',null);
  next.finish('0-2',null);
  next.continueGame();
  const continued=restore();
  assert.equal(continued.state.round,2);
  assert.deepEqual(scoresOf(continued),[3600,600,-1000]);
  const copy=load();
  copy.importSave(next.exportSave());
  assert.deepEqual(scoresOf(copy),scoresOf(continued));
});

test('Союз начисляет обоим, учитывает тему, отменяется целиком и не удваивает штрафы',()=>{
  const {game,restore,roll}=giftGame();
  game.settings({frequency:100,penalties:true});
  roll(.99);
  game.openCell('0-3');
  game.setChooser('p2');
  game.questionRules('0-3',{ownerId:'p2',targetId:'p1'});
  assert.throws(()=>game.finish('0-3','p3'));
  game.finish('0-3','p1',['p2']);
  const next=restore();
  assert.deepEqual(scoresOf(next),[600,600,0]);
  assert.equal(next.topicStats.get('p2').favorite.count,0);
  next.undo();
  assert.deepEqual(scoresOf(next),[0,0,0]);
  next.setPlayers([next.state.players[0]]);
  assert.ok(['double','shield','risk'].includes(next.openCell('0-3').type));
});

test('Всё или ничего даёт выбор, утраивает выигрыш и списывает двойной номинал даже без общих штрафов',()=>{
  const {game,restore,roll}=giftGame();
  game.settings({frequency:100});
  roll(1.5/7);
  for(const col of [0,1,2]) {
    const key='0-'+col;
    const seed=JSON.parse(game.exportSave());
    seed.events[key]={type:'risk'};
    game.importSave(JSON.stringify(seed));
    game.questionRules(key,{ownerId:'p1',risk:col!==0});
  }
  game.finish('0-0','p2');
  game.finish('0-1','p1');
  game.finish('0-2',null);
  assert.deepEqual(scoresOf(restore()),[-200,100,0]);
  game.undo();
  assert.deepEqual(scoresOf(game),[600,100,0]);
});

test('Снеговик переносится между раундами, гасит один штраф и возвращается при отмене',()=>{
  const {game,restore,roll}=giftGame();
  game.settings({frequency:100,penalties:true});
  roll(2.5/7);
  game.openCell('0-0');
  game.questionRules('0-0',{ownerId:'p1'});
  game.finish('0-0',null);
  for(let i=1;i<6;i++) game.finish('0-'+i,null);
  game.continueGame();
  const next=restore();
  assert.equal(next.state.players[0].shields,1);
  const preview=next.previewMisses(next.questionRules('0-0'),new Set(['p1','p2']));
  assert.deepEqual(Array.from(preview,p=>[p.score,p.shields,p.protected]),[[0,0,true],[-100,0,false],[0,0,false]]);
  assert.deepEqual(scoresOf(next),[0,0,0]);
  assert.equal(next.state.players[0].shields,1);
  next.finish('0-0',null,['p1','p2']);
  assert.deepEqual(scoresOf(next),[0,-100,0]);
  assert.equal(next.state.players[0].shields,0);
  assert.equal(next.topicStats.get('p1').leastFavorite.count,1);
  next.finish('0-1',null,['p1']);
  assert.deepEqual(scoresOf(restore()),[-200,-100,0]);
  next.undo();
  next.undo();
  assert.equal(restore().state.players[0].shields,1);
  next.reset();
  assert.equal(next.state.players[0].shields,0);
});

test('В одиночку выпадают только три доступных события, тест не меняет основную игру',()=>{
  const {game,restore,roll}=giftGame();
  game.setPlayers([game.state.players[0]]);
  game.settings({frequency:100});
  const seen=new Set();
  for(let i=0;i<6;i++) {
    roll((i+.5)/6);
    seen.add(game.openCell('0-'+i).type);
  }
  assert.deepEqual([...seen],['double','risk','shield']);
  game.switchPractice();
  game.settings({surprises:false});
  game.exitPractice();
  assert.equal(game.state.surprises,true);
  assert.equal(restore().openCell('0-0').type,'double');
});

function finalGame() {
  let saved;
  const storage={getItem:()=>saved,setItem:(_,value)=>{saved=value}};
  const game=namedGame(storage);
  game.settings({penalties:true});
  game.start(0,[0]);
  game.finish('0-0',null,['p1']);
  game.finish('0-1','p3');
  game.finish('0-2','p2');
  for(let i=3;i<6;i++) game.finish('0-'+i,null);
  return {game,restore:()=>load(storage),saved:()=>JSON.parse(saved)};
}

function toFinalQuestion(game) {
  game.startFinale();
  for(const t of game.state.finale.topics.slice(0,-1)) game.excludeTopic(t);
  game.openFinalQuestion();
}

test('Финал можно начать один раз, только в основной игре после всех наборов, включая добавленные',()=>{
  const {game}=finalGame();
  game.continueGame([2,4]);
  const finish=()=>{for(let i=0;i<6;i++)game.finish('0-'+i,null)};
  assert.throws(()=>game.startFinale());
  finish();
  assert.throws(()=>game.startFinale());
  game.continueGame();
  finish();
  assert(game.extraPacks.length);
  game.switchPractice();
  for(const row of game.state.topics) for(let i=0;i<6;i++)game.finish(row+'-'+i,null);
  assert.throws(()=>game.startFinale());
  game.exitPractice();
  game.startFinale();
  assert.equal(game.nextPack,null);
  assert.throws(()=>game.continueGame());
  assert.throws(()=>game.setPlayers(game.state.players));
  assert.throws(()=>game.undo());
  assert.throws(()=>game.startFinale());
  game.reset();
  assert.equal(game.state.finale,undefined);
  assert.deepEqual([...game.state.upcoming],[2,4]);
  assert.deepEqual(scoresOf(game),[0,0,0]);
});

test('Пять разных тем, четыре исключения, бумажные ставки и неизменный вопрос при перезагрузке',()=>{
  const {game,restore,roll}=giftGame();
  roll(0);
  for(let r=0;r<2;r++) {
    if(r) game.continueGame();
    for(let i=0;i<6;i++) game.finish('0-'+i,null);
  }
  game.startFinale({selected:false});
  const topics=[...game.state.finale.topics];
  assert.equal(topics.length,5);
  assert.equal(new Set(topics).size,5);
  assert.throws(()=>game.excludeTopic(-1));
  assert.throws(()=>game.openFinalQuestion());
  game.excludeTopic(topics[1]);
  assert.throws(()=>game.excludeTopic(topics[1]));
  const next=restore();
  assert.deepEqual([...next.state.finale.excluded],[topics[1]]);
  for(const t of topics.slice(2)) next.excludeTopic(t);
  assert.throws(()=>next.excludeTopic(topics[0]));
  const bets=restore();
  assert.equal(bets.state.finale.phase,'bets');
  assert.equal(bets.state.finale.topic,0);
  assert.equal(bets.state.finale.pack,undefined);
  assert.throws(()=>bets.revealFinalAnswer());
  const before=Date.now();
  bets.openFinalQuestion();
  const f=bets.state.finale;
  assert.equal(f.index,0);
  assert.equal(bets.finalItem,bank[0].finale[0]);
  assert(f.endsAt>=before+60000 && f.endsAt<=Date.now()+60000);
  assert.equal(bets.seenCounts([0])[2],0);
  assert.throws(()=>bets.openFinalQuestion());
  assert.throws(()=>bets.judgeFinal('p1','Да',0,true));
  assert.deepEqual(structuredClone(restore().state.finale),structuredClone(f));
  bets.start(4,[0]);
  assert.equal(bets.state.finale,undefined);
  assert.equal(restore().seenCounts([0])[2],0);
});

test('Открываем с последнего места, проверяем границы ставок и пересчитываем ничью только один раз',()=>{
  const {game,restore}=finalGame();
  toFinalQuestion(game);
  game.revealFinalAnswer();
  assert.deepEqual(scoresOf(game),[-100,400,200]);
  assert.deepEqual([...game.state.finale.order],['p1','p3','p2']);
  assert.throws(()=>game.judgeFinal('p3','Нет',0,false));
  assert.throws(()=>game.judgeFinal('p1','Да',1,true));
  assert.throws(()=>game.judgeFinal('p1',' ',0,true));
  game.judgeFinal('p1','',0,false);
  assert.throws(()=>game.judgeFinal('p1','',0,false));
  game.nextFinal();
  const next=restore();
  for(const stake of [-1,0.5,NaN,'100',201]) assert.throws(()=>next.judgeFinal('p3','Да',stake,true));
  next.judgeFinal('p3','Нет',200,false);
  assert.deepEqual(scoresOf(next),[-100,400,0]);
  next.reviseFinal();
  assert.deepEqual(scoresOf(next),[-100,400,200]);
  next.judgeFinal('p3','Да',200,true);
  next.state.finale.entries[1].stake=50;
  assert.deepEqual(scoresOf(next),[-100,400,400]);
  const reveal=restore();
  assert.equal(reveal.state.finale.phase,'reveal');
  assert.deepEqual([...reveal.state.finale.order],['p1','p3','p2']);
  reveal.nextFinal();
  reveal.judgeFinal('p2','Нет',0,false);
  reveal.nextFinal();
  assert.throws(()=>reveal.nextFinal());
  assert.throws(()=>reveal.reviseFinal());
  for(const g of [reveal,restore(),restore()]) {
    assert.equal(g.state.finale.phase,'done');
    assert.deepEqual(scoresOf(g),[-100,400,400]);
    assert.deepEqual(Array.from(g.state.players,p=>p.roundScore),[-100,400,200]);
    assert.deepEqual(Array.from(g.state.players,p=>p.finalDelta),[0,0,200]);
    assert.equal(g.state.history.length,6);
    assert.throws(()=>g.startFinale());
  }
});

test('Один игрок с нулём может отвечать, ставка за пропуск списывается и без общих штрафов',()=>{
  for(const earned of [0,100]) {
    const game=namedGame();
    game.setPlayers([game.state.players[0]]);
    game.start(0,[0]);
    for(let i=0;i<6;i++) game.finish('0-'+i,i===0 && earned?'p1':null);
    toFinalQuestion(game);
    game.revealFinalAnswer();
    assert.throws(()=>game.judgeFinal('p1','Да',earned+1,true));
    game.judgeFinal('p1','',earned,false);
    game.nextFinal();
    assert.deepEqual(scoresOf(game),[0]);
    assert.equal(game.state.finale.phase,'done');
  }
});

test('Испорченная ставка или чужой ответ в сохранении не меняют счёт обычной партии',()=>{
  const {game,saved}=finalGame();
  toFinalQuestion(game);
  game.revealFinalAnswer();
  game.judgeFinal('p1','Нет',0,false);
  for(const patch of [{stake:1},{id:'p3'},{correct:'да'}]) {
    const data=saved();
    Object.assign(data.finale.entries[0],patch);
    const restored=load({getItem:()=>JSON.stringify(data)});
    assert.equal(restored.state.finale,undefined);
    assert.deepEqual(scoresOf(restored),[-100,400,200]);
  }
});

test('Каждая тема финала проходит весь свой банк без повторов и не меняет статистику поля',()=>{
  const {game,restore,roll}=giftGame();
  let current=game;
  const seen=new Set();
  for(const [topic,row] of bank.entries()) {
    assert(row.finale.length>=20);
    const cycle=new Set();
    let last;
    for(let i=0;i<=row.finale.length;i++) {
      current.start(61,[0]);
      for(let col=0;col<6;col++) current.finish('0-'+col,null);
      roll((topic+.5)/bank.length);
      current.startFinale({selected:false});
      for(const t of current.state.finale.topics.slice(1)) current.excludeTopic(t);
      assert.equal(current.state.finale.topic,topic);
      assert.equal(current.finalItem,null);
      const before=[...current.seenCounts([topic])];
      current.openFinalQuestion();
      const item=current.finalItem;
      assert(row.finale.includes(item));
      assert.notEqual(item,last);
      if(i<row.finale.length) {
        assert(!seen.has(questionKey(item)));
        seen.add(questionKey(item));
        cycle.add(item);
      } else assert(cycle.has(item));
      last=item;
      current=restore();
      assert.equal(current.finalItem,item);
      assert.equal(current.bankStats()[topic].used,Math.min(i+1,row.finale.length)+(topic===0?6:0));
      assert.deepEqual([...current.seenCounts([topic])],before);
    }
    assert.equal(cycle.size,row.finale.length);
  }
  assert.equal(seen.size,bank.reduce((n,row)=>n+row.finale.length,0));
});

test('Старое сохранение с открытым финалом сохраняет прежний вопрос и отсчёт',()=>{
  const {game,saved}=finalGame();
  toFinalQuestion(game);
  const old=saved();
  delete old.finalHistory;
  delete old.finale.index;
  Object.assign(old.finale,{pack:2,col:4});
  const restored=load({getItem:()=>JSON.stringify(old)});
  const f=restored.state.finale;
  assert.equal(restored.finalItem,bank[f.topic].packs[2][4]);
  assert.equal(f.endsAt,old.finale.endsAt);
  restored.revealFinalAnswer();
  assert.equal(restored.state.finale.phase,'judge');
  restored.reset();
  assert.equal(restored.finalItem,null);
});

test('Ушедший сохраняет баллы до возвращения, новый участник получает отдельный номер',()=>{
  let raw;
  const storage={getItem:()=>raw,setItem:(_,s)=>raw=s};
  const game=namedGame(storage);
  game.start(0,[0],2);
  for(let i=0;i<6;i++) game.finish('0-'+i,'p1');
  game.setPlayers([...game.state.players.slice(1),{name:'Дима',avatar:4}]);
  game.continueGame();
  const g=load(storage);
  assert.equal(g.state.retired[0].score,3100);
  assert.equal(g.topicStats.get('p1').favorite.count,6);
  assert.deepEqual(scoresOf(g),[0,0,0]);
  assert.throws(()=>g.finish('0-0','p1'));
  g.setPlayers([...g.state.players,...g.state.retired]);
  assert.equal(g.state.retired.length,0);
  assert.deepEqual(scoresOf(g),[0,0,0,3100]);
  g.start(0,[0]);
  assert.deepEqual(scoresOf(g),[0,0,0,0]);
});

test('Сохранение раскрытой карточки, отметок и версий до решения',()=>{
  const {game,restore}=giftGame();
  game.remember('0-0',['p1'],[['p1','11'],['p2','12']],true);
  const next=restore();
  assert.deepEqual([...next.pending('0-0').misses],['p1']);
  assert.equal(next.pending('0-0').guesses[1][1],'12');
  next.finish('0-0',null,['p1']);
  assert.equal(restore().pending('0-0'),undefined);
  next.undo(true);
  assert(next.pending('0-0'));
  next.finish('0-0','p2');
  assert.deepEqual(scoresOf(restore()),[0,100,0]);
});

test('Колода не повторяется между наборами, при двух игроках нет союза',()=>{
  const {game,restore}=giftGame();
  game.settings({frequency:100});
  game.setPlayers(game.state.players.slice(0,2));
  const types=new Set();
  for(let i=0;i<6;i++) types.add(game.openCell('0-'+i).type);
  assert.equal(types.size,6);
  assert(!types.has('union'));
  assert.equal(restore().openCell('0-5').type,'auction');
  const g=giftGame().game;
  g.settings({frequency:100});
  for(let i=0;i<6;i++) {g.openCell('0-'+i);g.settings({surprises:false});g.finish('0-'+i,null);g.settings({surprises:true})}
  g.continueGame();
  assert.equal(g.openCell('0-0').type,'union');
});

test('Аукцион при всех пасах обычный, запас Снеговиков ограничен двумя',()=>{
  const {game,restore,roll}=giftGame();
  game.settings({frequency:100});
  roll(5.5/7);
  game.openCell('0-0');
  assert.equal(game.questionRules('0-0',{bids:[0,0,0]}).type,null);
  game.finish('0-0','p3');
  for(let i=1;i<=3;i++) {
    const key='0-'+i;
    const seed=JSON.parse(game.exportSave());
    seed.events[key]={type:'shield'};
    game.importSave(JSON.stringify(seed));
    game.setChooser('p1');
    game.questionRules(key,{ownerId:'p1'});
    game.finish(key,null);
  }
  assert.equal(restore().state.players[0].shields,2);
});

test('Досрочный финал из выбранной темы, тайная ставка, пересмотр и дуэль',()=>{
  const {game,restore}=giftGame();
  game.finish('0-0','p1');
  game.startFinale({early:true});
  assert.equal(game.state.finale.topic,0);
  game.openFinalQuestion([0,0,100],true);
  const g=restore();
  assert.throws(()=>g.finish('0-1','p1'));
  g.revealFinalAnswer();
  for(const id of ['p2','p3','p1']){
    if(id==='p1') assert.throws(()=>g.judgeFinal(id,'да',0,true));
    g.judgeFinal(id,'да',id==='p1'?100:0,id!=='p1');
    g.nextFinal();
  }
  assert.deepEqual(scoresOf(g),[0,100,100]);
  g.startDuel();
  g.settleDuel('p3');
  assert.equal(restore().state.finale.duel.winner,'p3');
  g.correctFinal('p2','',0,false);
  assert.deepEqual(scoresOf(restore()),[0,0,100]);
  assert(!g.state.finale.duel);
  g.correctFinal('p1','да',50,true);
  assert.deepEqual(Array.from(restore().state.finale.stakes),[0,0,50]);
  const old=JSON.parse(g.exportSave());
  old.finale.stakes[2]=100;
  const restored=load({getItem:()=>JSON.stringify(old)});
  assert.deepEqual(Array.from(restored.state.finale.stakes),[0,0,50]);
  assert.deepEqual(scoresOf(restored),[150,0,100]);
});

test('Нечитаемое сохранение защищено до явной замены, включая импорт и сброс',()=>{
  for(const original of ['{broken', ' {"version":42,"data":[]}\n', '']) {
    let raw=original;
    const storage={getItem:()=>raw,setItem:(_,s)=>raw=s,removeItem:()=>raw=null};
    const game=namedGame(storage);
    game.settings({sound:false});
    game.start(0,[0]);
    game.finish('0-0','p2');
    game.importSave(game.exportSave());
    assert.throws(()=>game.resetAll(),/подтвердите/);
    assert.equal(raw,original);
    assert.equal(game.unreadableSave,original);
    assert.match(game.warning,/не читается/);
    game.replaceUnreadableSave();
    assert.equal(game.warning,'');
    assert.equal(game.unreadableSave,null);
    assert.deepEqual(scoresOf(load(storage)),[0,100,0]);
  }
});

test('При замене нечитаемой копии учитываются изменения в другой вкладке',()=>{
  let raw='{';
  const game=load({getItem:()=>raw,setItem:(_,s)=>raw=s});
  raw='новая копия';
  game.replaceUnreadableSave();
  assert.equal(raw,'новая копия');
  assert.equal(game.unreadableSave,'{');
  assert.match(game.warning,/вкладка/);
});

test('Отложенная карточка сохраняет автора выбора, отмена возвращает ход перед зачётом',()=>{
  let raw;
  const storage={getItem:()=>raw,setItem:(_,s)=>raw=s};
  const game=namedGame(storage);
  game.settings({surprises:false});
  game.start(0,[0]);
  game.remember('0-0',[],[],false);
  game.finish('0-1','p2');
  const restored=load(storage);
  assert.equal(restored.state.chooserId,'p2');
  assert.equal(restored.pending('0-0').chooserId,'p1');
  restored.remember('0-0',[],[],false);
  restored.finish('0-0','p3');
  assert.equal(JSON.parse(raw).history.at(-1).chooserId,'p1');
  const next=load(storage);
  next.undo(true);
  assert.equal(next.state.chooserId,'p2');
  assert.equal(next.pending('0-0').chooserId,'p1');
  next.finish('0-0','p3');
  next.undo();
  assert.equal(next.state.chooserId,'p2');
});

test('Одна попытка допускает пересмотр отклонённой версии при автопроверке',()=>{
  const game=load();
  const {players}=game.state;
  const misses=new Set(['p2']);
  const eligible=(autoCheck,singleAttempt)=>Array.from(game.eligibleWinners({players,misses,autoCheck,singleAttempt}),p=>p.id);
  assert.deepEqual(eligible(false,true),[]);
  assert.deepEqual(eligible(true,true),['p2']);
  assert.deepEqual(eligible(false,false),['p1','p3']);
  assert.deepEqual(eligible(true,false),['p1','p2','p3']);
  assert.deepEqual([...misses],['p2']);
  assert.equal(Object.isFrozen(game.values),true);
});

test('Конфликт вкладок, перенос копии и отказ записи не теряют текущую партию',()=>{
  let raw;
  const storage={getItem:()=>raw,setItem:(_,s)=>raw=s};
  const a=namedGame(storage);
  a.start(0,[0]);
  const b=load(storage);
  a.finish('0-0','p2');
  b.finish('0-0','p1');
  assert.match(b.warning,/вкладка/);
  assert.deepEqual(scoresOf(load(storage)),[0,100,0]);
  assert.throws(()=>a.importSave('{}'));
  a.importSave(b.exportSave());
  assert.deepEqual(scoresOf(load(storage)),[100,0,0]);
  storage.setItem=()=>{throw Error()};
  a.finish('0-1','p1');
  assert.match(a.warning,/памяти/);
  assert.deepEqual(scoresOf(a),[300,0,0]);
});

test('Раскрытый риск сохраняет владельца и двойной штраф после ухода и перезагрузки',()=>{
  const {game,restore,roll}=giftGame();
  game.settings({frequency:100});
  roll(1.5/7);
  game.openCell('0-2');
  game.questionRules('0-2',{ownerId:'p1',risk:true});
  game.remember('0-2',[],[],false);
  game.setPlayers([...game.state.players.slice(1),{name:'Лида',avatar:5}]);
  game.settings({surprises:false,ordered:true});
  const g=restore();
  assert.deepEqual([...g.questionRules('0-2').responders],['p1']);
  assert.throws(()=>g.finish('0-2','p4'));
  g.finish('0-2',null);
  assert.equal(restore().state.retired[0].score,-800);
  g.undo(true);
  g.finish('0-2','p1');
  assert.equal(restore().state.retired[0].score,1200);
});

test('Исправление идёт по правилам и составу того хода',()=>{
  const {game,restore}=giftGame();
  game.settings({surprises:false,penalties:true});
  game.finish('0-4','p1',['p2']);
  game.settings({penalties:false,ordered:true,singleAttempt:true});
  game.setPlayers(game.state.players.slice(1));
  const g=restore();
  g.undo(true);
  assert.equal(g.questionRules('0-4').penalty,800);
  g.finish('0-4','p3',['p2']);
  assert.deepEqual(scoresOf(g),[-800,800]);
  assert.equal(g.state.retired[0].score,0);
  assert.equal(g.drawFinal,undefined);
});

test('Повреждённая история не заменяет игру в памяти и в хранилище',()=>{
  let raw;
  const storage={getItem:()=>raw,setItem:(_,s)=>raw=s};
  const game=namedGame(storage);
  game.start(0,[0]);
  game.settings({penalties:true});
  game.finish('0-0','p1',['p2']);
  const original=raw;
  for(const change of [{immune:true},{playerId:'p4'},{value:600},{penalty:600},{penalized:['p4']},
                        {attempts:['p4']},{actions:[{id:'p4',power:'hint'}]}]) {
    const copy=JSON.parse(original);
    Object.assign(copy.history[0],change);
    const text=JSON.stringify(copy);
    assert.throws(()=>game.importSave(text));
    assert.equal(raw,original);
    assert.equal(game.exportSave(),original);
    assert.equal(load({getItem:()=>text}).unreadableSave,text);
  }
  assert.deepEqual(scoresOf(load(storage)),[100,-100,0]);
});

test('Старая отложенная карточка без выбора ведущего восстанавливается обоими способами',()=>{
  const game=namedGame();
  game.start(0,[0]);
  game.settings({penalties:true});
  game.finish('0-0','p1');
  game.remember('0-1',['p2'],[['p1','Версия'],['p2','Ошибка']],true);
  for(const missing of ['chooserId','context']) {
    const copy=JSON.parse(game.exportSave());
    copy.winnerChooses=false;
    const record=copy.pending['0-1'];
    if(missing==='context') delete record.context;
    else delete record.context.chooserId;
    const text=JSON.stringify(copy);
    const imported=load({getItem:()=>null,setItem(){}});
    imported.importSave(text);
    for(const restored of [load({getItem:()=>text}),imported]) {
      assert.equal(restored.warning,'');
      const card=restored.pending('0-1');
      assert.deepEqual(structuredClone(card.guesses),record.guesses);
      assert.deepEqual([...card.misses],record.misses);
      assert.equal(card.chooserId,null);
      assert.equal(card.auto,true);
      restored.finish('0-1','p1',card.misses);
      assert.deepEqual(scoresOf(restored),[300,-200,0]);
    }
  }
});

test('Копия личных тем с фото загружается до первой партии',()=>{
  const game=load();
  const items=Array.from({length:6},(_,i)=>({q:'Вопрос '+i,a:'Ответ '+i,photo:'data:image/jpeg;base64,AA=='}));
  const [id]=game.addTopics([{topic:'Семья',items}]);
  const restored=load();
  restored.importSave(game.exportSave());
  assert.equal(restored.state.started,false);
  assert.deepEqual(structuredClone(restored.customTopic(id)),structuredClone(game.customTopic(id)));
});

test('Импорт отклоняет неправильный состав раскрытой карточки без потери игры',()=>{
  const {game}=giftGame();
  game.remember('0-0',[],[],false);
  const old=game.exportSave(), bad=JSON.parse(old);
  bad.pending['0-0'].context={ids:['чужой']};
  assert.throws(()=>game.importSave(JSON.stringify(bad)));
  assert.equal(game.exportSave(),old);
});

for (const id of [15,16,17]) test(bank[id].topic+' — наборы 62–71, перезагрузка и финал',()=>{
  let saved;
  const storage={getItem:()=>saved,setItem:(_,s)=>saved=s};
  const game=namedGame(storage);
  assert.throws(()=>game.start(60,[id]));
  assert.throws(()=>game.start(61,[id],[0]));
  assert.deepEqual([...game.packOrder(61,[id])],Array.from({length:10},(_,i)=>61+i));
  game.start(61,Array.from({length:29},(_,i)=>i));
  assert.equal(game.state.total,174);
  game.start(61,[id],10);
  game.finish(id+'-0','p1');
  const next=load(storage);
  assert.deepEqual([...next.state.played],[id+'-0']);
  for(let i=61;i<=70;i++){
    assert.equal(next.state.pack,i);
    for(let col=i===61?1:0;col<6;col++) next.finish(id+'-'+col,null);
    if(i<70) next.continueGame();
  }
  assert.equal(next.extraPacks.length,0);
  next.startFinale({selected:true});
  next.openFinalQuestion();
  assert.ok(bank[id].finale.includes(next.finalItem));
});

test('Новая компания получает чистую игру и после перезагрузки', () => {
  const data = new Map([['other', 'keep']]);
  const storage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key,value) => data.set(key,value),
    removeItem: key => data.delete(key)
  };
  const clean = load(storage).exportSave();
  const game = namedGame(storage);
  game.settings({sound:false});
  game.finish('0-0', game.state.players[0].id);
  game.reset();
  assert.equal(game.seenCounts(game.state.topics)[0], 1);
  game.resetAll();
  assert.equal(game.exportSave(), clean);
  assert.equal(load(storage).exportSave(), clean);
  assert.deepEqual([...data], [['other','keep']]);
});

test('Две верные версии сохраняют серию и доступны при исправлении после загрузки',()=>{
  const {game,restore}=giftGame();
  game.settings({surprises:false,penalties:true,autoCheck:true});
  game.finish('0-0','p2');
  game.finish('0-1','p2');
  const guesses=[['p1','Виноград'],['p2','Виноград']];
  game.remember('0-2',[],guesses,true);
  game.finish('0-2','p1',[],['p1','p2']);
  const next=restore();
  assert.deepEqual(scoresOf(next),[400,300,0]);
  assert.equal(next.streaks.get('p2'),2);
  assert.equal(next.achievements.get('p2').errors,0);
  assert.equal(next.topicStats.get('p2').leastFavorite.count,0);
  assert.deepEqual(JSON.parse(next.exportSave()).history.at(-1).attempts,['p2']);
  next.undo(true);
  const pending=next.pending('0-2');
  assert.equal(pending.auto,true);
  assert.deepEqual(structuredClone(pending.guesses),guesses);
  next.finish('0-2','p2',[],['p1','p2']);
  next.finish('0-3',null);
  assert.equal(JSON.parse(next.exportSave()).history[2].review,undefined);
});

test('Подсказка до раскрытия тратит одно применение и сохраняет текст при загрузке',()=>{
  const {game,restore}=giftGame();
  game.settings({powers:true,surprises:false});
  const actions=[{id:'p1',power:'hint'}];
  game.remember('0-0',[],[],false,actions,100,[['p1','Н••••']]);
  const next=restore();
  assert.equal(next.powerCount('p1'),2);
  assert.equal(next.state.revealed.length,0);
  assert.equal(next.pending('0-0').clues[0][1],'Н••••');
  next.remember('0-0',[],[],false,actions,100);
  assert.deepEqual([...next.state.revealed],['0-0']);
  next.finish('0-0','p1');
  assert.equal(restore().powerCount('p1'),2);
  next.undo();
  assert.equal(restore().powerCount('p1'),3);
});

test('Повтор после досрочного финала возвращает пропущенные наборы в исходном порядке',()=>{
  const {game,restore}=giftGame();
  game.start(0,[0],[2,1]);
  game.finish('0-0','p1');
  game.startFinale({early:true});
  const next=restore();
  assert.equal(next.state.rounds,1);
  next.reset();
  assert.deepEqual([...next.state.upcoming],[2,1]);
  assert.equal(next.state.rounds,3);
  assert.equal(restore().state.rounds,3);
});

test('Номинации учитывают все раунды, пропуски, ошибки без штрафа и отмену',()=>{
  const game=namedGame();
  game.settings({surprises:false,penalties:true});
  game.start(0,[0],2);
  game.finish('0-0','p2',['p1']);
  game.finish('0-1','p1');
  game.finish('0-2',null);
  game.finish('0-3','p1');
  game.finish('0-4',null);
  game.finish('0-5','p1');
  game.continueGame();
  game.settings({penalties:false});
  game.finish('0-0','p1',['p3']);
  game.finish('0-1','p2',[],['p3']);
  game.finish('0-2','p2');
  const rows=game.achievements;
  const first=rows.get('p1');
  assert.equal(first.longest,4);
  assert.equal(first.losses,100);
  assert.equal(first.holiday,1800);
  assert.equal(first.expensive,1000);
  assert.equal(first.climb,2);
  assert.equal(rows.get('p3').errors,1);
  assert.equal(rows.get('p3').awards.length,0);
  assert.deepEqual(Array.from(rows.get('p2').awards,a=>a.title),['Снайпер','Тише едешь — дальше будешь']);
  game.finish('0-3',null,['p1']);
  assert.equal(game.achievements.get('p1').streak,0);
  game.undo();
  assert.equal(game.achievements.get('p1').streak,4);
});

test('Общая победа засчитывается один раз, продолжение и отмена пересчитывают доступ к аватарам',()=>{
  const game=namedGame();
  game.settings({music:false,surprises:false});
  const play=()=>{
    for(let i=0;i<6;i++) game.finish('0-'+i,i===3?'p1':i===1 || i===2?'p2':null);
  };
  game.start(0,[0]);
  play();
  assert.equal(game.victories,1);
  assert.equal(game.unlocked,0);
  game.start(1,[0]);
  play();
  assert.equal(game.unlocked,1);
  game.undo();
  assert.equal(game.unlocked,0);
  game.finish('0-5',null);
  const copy=load();
  copy.importSave(game.exportSave());
  assert.equal(copy.unlocked,1);
  assert.equal(copy.state.music,false);
  copy.continueGame();
  assert.equal(copy.unlocked,0);
  const players=game.state.players;
  players[0].avatar=8;
  game.start(2,[0],1,players);
  assert.equal(game.state.wins,2);
  assert.equal(game.state.players[0].avatar,8);
  game.switchPractice();
  assert.equal(game.victories,2);
  game.exitPractice();
  assert.equal(game.victories,2);
});

test('Подсказка в союзе сохраняет стоимость вопроса, отмена возвращает применение',()=>{
  const {game,restore,roll}=giftGame();
  game.settings({powers:true,frequency:100});
  roll(6.5/7);
  assert.equal(game.openCell('0-3').type,'union');
  game.questionRules('0-3',{ownerId:'p1',targetId:'p2'});
  const play=power=>game.finish('0-3','p1',[],[],[{id:'p1',power}]);
  for(const power of ['double','swap','time','retry','immune']) assert.throws(()=>play(power));
  play('hint');
  const restored=restore();
  assert.deepEqual(scoresOf(restored),[600,600,0]);
  assert.equal(restored.powerCount('p1'),2);
  assert.deepEqual(Array.from(restored.remaining('p1')),['hint']);
  restored.undo();
  assert.deepEqual(scoresOf(restored),[0,0,0]);
  assert.equal(restored.powerCount('p1'),3);
});

test('Иммунитет сохраняет Снеговика, три применения расходуются на всю партию',()=>{
  const {game,restore,roll}=giftGame(6);
  game.settings({powers:true,penalties:true,frequency:100});
  roll(2.5/7);
  game.openCell('0-0');
  game.questionRules('0-0',{ownerId:'p1'});
  const miss=key=>game.finish(key,null,['p1'],[],[{id:'p1',power:'immune'}]);
  miss('0-0');
  assert.equal(game.state.players[0].shields,1);
  assert.deepEqual(scoresOf(game),[0,0,0]);
  miss('0-1');
  miss('0-2');
  assert.throws(()=>miss('0-3'));
  for(let col=3;col<6;col++) game.finish('0-'+col,null);
  game.continueGame();
  const next=restore();
  assert.equal(next.powerCount('p1'),0);
  assert.equal(next.remaining('p1').length,0);
});

test('Аватар и способность закреплены на весь набор, включая возврат выбывшего игрока',()=>{
  const {game,restore}=giftGame();
  game.settings({powers:true,surprises:false});
  const [first,...others]=game.state.players;
  const changed={...first,avatar:6};
  assert.throws(()=>game.setPlayers([changed,...others]),/аватар/);
  game.finish('0-0',first.id,[],[],[{id:first.id,power:'hint'}]);
  game.setPlayers(others);
  const saved=restore();
  assert.throws(()=>saved.setPlayers([changed,...others]),/аватар/);
  saved.setPlayers([{...first,name:'Алина'},...others]);
  for(let col=1;col<6;col++) saved.finish('0-'+col,null);
  saved.setPlayers([{...changed,name:'Алина'},...others]);
  saved.continueGame();
  assert.deepEqual([...saved.remaining(first.id)],['immune']);
  assert.equal(saved.powerCount(first.id),2);
  assert.throws(()=>saved.setPlayers([first,...others]),/аватар/);
});

test('С телефонами победитель выбирает после трёх побед и после перезагрузки',()=>{
  let saved;
  const storage={getItem:()=>saved,setItem:(_,data)=>{saved=data}};
  const open=()=>{
    const window={localStorage:storage,QUESTIONS:bank,PHONE_SERVER:{}};
    vm.runInNewContext(source,{window});
    return window.Game;
  };
  const game=open();
  game.settings({phones:true,winnerChooses:false,surprises:false});
  assert.equal(game.state.chooserId,'p1');
  for(let col=0;col<3;col++) game.finish('0-'+col,'p2');
  assert.equal(open().state.chooserId,'p2');
  game.finish('0-3','p3');
  assert.equal(game.state.chooserId,'p3');
  game.undo();
  assert.equal(game.state.chooserId,'p2');
  game.settings({phones:false});
  assert.equal(game.state.chooserId,null);
});

test('У каждого аватара своя способность, удалённая тема недоступна',()=>{
  const game=namedGame();
  assert.equal(new Set(Array.from({length:11},(_,i)=>game.powerSet(i)[0])).size,11);
  assert.throws(()=>game.start(0,[game.mediaId]));
});

test('Старое сохранение сохраняет очки удалённой темы, но убирает её с поля',()=>{
  const game=namedGame();
  game.start(0,[0]);
  game.finish('0-0','p1');
  const old=JSON.parse(game.exportSave());
  old.topics.push(game.mediaId);
  old.history.push({key:game.mediaId+'-1',playerId:'p2'});
  game.importSave(JSON.stringify(old));
  assert.deepEqual(Array.from(game.state.topics),[0]);
  assert.deepEqual(Array.from(game.state.played),['0-0']);
  assert.deepEqual(scoresOf(game),[100,200,0]);
  game.importSave(game.exportSave());
  assert.deepEqual(scoresOf(game),[100,200,0]);
  game.undo();
  assert.deepEqual(scoresOf(game),[100,0,0]);
});

test('Старая партия с личными темами сохраняет ходы и архив после расширения банка',()=>{
  const game=namedGame();
  const items=game.values.map(value=>({q:'Гость '+value,a:'Аня'}));
  game.addTopics([{topic:'Друзья',items},{topic:'Семья',items}]);
  game.start(0,[0]);
  const old=JSON.parse(game.exportSave());
  delete old.bankSize;
  old.topics=[18,20];
  old.activeTopics=old.customTopics;
  old.history=[{key:'18-0',playerId:'p1'},{key:'20-1',playerId:'p2'}];
  old.archive[1]=['18-2','20-3'];
  game.importSave(JSON.stringify(old));
  assert.deepEqual([...game.state.topics],[29,31]);
  assert.deepEqual([...game.state.played],['29-0','31-1']);
  assert.deepEqual([...game.seenCounts([18])],Array(count).fill(0));
  assert.equal(game.seenCounts([29,31])[1],2);
  assert.deepEqual(scoresOf(game),[100,200,0]);
  game.importSave(game.exportSave());
  assert.deepEqual([...game.state.played],['29-0','31-1']);
});

test('Личная тема сохраняется отдельно от вопросов текущей партии',()=>{
  const game=namedGame();
  const items=game.values.map(value=>({q:'Гость '+value,a:'Аня'}));
  game.setCompany(items);
  game.start(0,[0,game.companyId]);
  game.setCompany(items.map(item=>({...item,a:'Костя'})));
  game.finish(game.companyId+'-0','p1');
  const next=namedGame();
  next.importSave(game.exportSave());
  assert.equal(next.company[0].a,'Аня');
  assert.equal(next.library[0].a,'Костя');
  assert.equal(next.state.total,12);
  assert.deepEqual(Array.from(next.packOrder(0,next.state.topics)),[0]);
});

test('Свои темы добавляются целиком, сохраняют номера и отдельные копии для текущей партии',()=>{
  const game=namedGame();
  const items=game.values.map(value=>({q:'Гость '+value,a:'Аня'}));
  const first={topic:'Наши друзья',items};
  const second={topic:'Путешествия',items};
  assert.throws(()=>game.addTopics([first,{topic:'Ошибка',items:items.slice(1)}]));
  assert.equal(game.customTopics.length,0);
  const [a,b]=game.addTopics([first,second]);
  assert.equal(a,game.companyId);
  assert.notEqual(b,game.mediaId);
  game.start(0,[a,b]);
  game.editTopic(a,null);
  game.editTopic(b,{topic:'Поездки',items});
  game.finish(b+'-0','p1');
  const next=namedGame();
  next.importSave(game.exportSave());
  assert.equal(next.customTopic(a,true).topic,first.topic);
  assert.equal(next.customTopic(b,true).topic,second.topic);
  assert.equal(next.customTopic(b).topic,'Поездки');
  assert.equal(next.customTopic(a),undefined);
  assert.throws(()=>next.start(0,[a]));
  next.reset();
  assert.equal(next.state.played.length,0);
  assert.equal(next.customTopic(a,true).topic,first.topic);
  assert.equal(next.customTopic(b,true).topic,second.topic);
  assert.equal(next.customTopic(a),undefined);
  next.start(0,[b]);
  assert.equal(next.customTopic(b,true).topic,'Поездки');
});

test('Право первой попытки переживает отмену, подарок с назначением и смену раунда',()=>{
  const {game,restore,roll}=giftGame();
  game.settings({rotation:true,readFirst:true,tutorial:true,surprises:false,winnerChooses:false});
  assert.equal(game.firstSeat('0-0'),'p1');
  game.finish('0-0','p3');
  assert.equal(restore().firstSeat('0-1'),'p2');
  game.settings({surprises:true,frequency:100});
  roll(.5);
  assert.equal(game.openCell('0-1').type,'cat');
  game.questionRules('0-1',{ownerId:'p1',targetId:'p3'});
  assert.equal(game.firstSeat('0-1'),undefined);
  game.finish('0-1','p3');
  game.settings({surprises:false});
  assert.equal(game.firstSeat('0-2'),'p2');
  game.finish('0-2',null);
  game.undo();
  assert.equal(game.firstSeat('0-2'),'p2');
  for(let i=2;i<6;i++) game.finish('0-'+i,'p1');
  game.continueGame();
  const next=restore();
  assert.equal(next.firstSeat('0-0'),'p3');
  assert.equal(next.state.readFirst,true);
  assert.equal(next.state.tutorial,true);
  next.settings({blitz:true});
  assert.equal(next.firstSeat('0-0'),undefined);
});

test('Перед досрочным финалом требуется явное решение по отложенным вопросам',()=>{
  const {game,restore}=giftGame();
  game.settings({surprises:false,rotation:true});
  game.finish('0-0','p1');
  game.remember('0-1',['p2'],[],false,[],200);
  assert.throws(()=>game.startFinale({early:true}),/отложенные/);
  assert.equal(restore().pending('0-1').firstSeat,'p2');
  game.startFinale({early:true,skipPending:true});
  assert.equal(restore().state.revealed.length,0);
  assert.equal(restore().state.finale.phase,'bets');
  assert.deepEqual(scoresOf(game),[100,0,0]);
});

test('Несовместимый порядок тем, цен и финала не заменяет игру',()=>{
  const game=namedGame();
  game.start(0,[0]);
  const original=game.exportSave();
  for(const edit of [
    m=>m.values.reverse(),
    m=>m.layout.reverse(),
    m=>m.layout[0][1]++,
    m=>m.finals['0-0']=['Другое задание']
  ]) {
    const data=JSON.parse(original);
    edit(data.bankMap);
    assert.throws(()=>game.importSave(JSON.stringify(data)));
    assert.equal(game.exportSave(),original);
  }
});

test('В фильмах по смайликам до ответа видны только жанр и эмодзи', () => {
  const genres=new Set(['Комедия','Мультфильм','Мелодрама','Драма','Фантастика','Боевик',
    'Триллер','Приключения','Ужасы','Вестерн','Историческая драма','Спортивная драма',
    'Детектив','Фэнтези','Криминальная драма','Мюзикл','Документальное кино','Военная драма','Биографическая драма']);
  for(const item of [...bank[18].packs.flat(),...bank[18].finale]) {
    const [genre,emoji,...extra]=item.q.split(' · ');
    assert(genres.has(genre) && emoji && !extra.length,item.q);
    assert(!/\p{L}/u.test(emoji),item.q);
    if(item.emoji) assert.equal(emoji,item.emoji);
  }
});

test('В каждом наборе ребусов есть составные задания и выражение', () => {
  for(const pack of bank[19].packs) {
    assert(pack.every(x=>!x.q.includes('«»') && x.fact.trim()));
    assert(pack.some(x=>x.a.includes(' ')));
    assert.equal(pack[4].q.match(/\(/g)?.length,3);
    assert.equal(pack[5].q.match(/\[[\d,]+\]/g)?.length,3);
  }
  for(const item of [...bank[19].packs.flat(),...bank[19].finale]) {
    if(item.a.includes(' ')) assert(item.q.endsWith(item.a.split(' ').map(w=>w.length).join('–')),item.q);
  }
});
