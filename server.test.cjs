const {test}=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const WebSocket=require('ws');
const {startServer}=require('./server.cjs');

async function player(server) {
  const origin=new URL(server.link).origin;
  const ws=new WebSocket(origin.replace('http:','ws:')+'/events/phone',{origin});
  await once(ws,'open');
  let seq=0,token;
  function send(data) {
    const id=++seq;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Нет подтверждения')),2500);
      function receive(raw) {
        const view=JSON.parse(raw);
        if(view.ack!==id) return;
        ws.off('message',receive);
        clearTimeout(timer);
        token=view.token;
        resolve(view);
      }
      ws.on('message',receive);
      ws.send(JSON.stringify({...data,token:data.token??token,seq:id}));
    });
  }
  return {send,ws};
}

test('WebSocket — один победитель, приватная подсказка, повторное подключение и финал',async t=>{
  const server=await startServer({embedded:true,address:'127.0.0.1'});
  t.after(()=>server.stop());
  const base={game:'one',page:'page',players:[{id:'a',name:'Аня',limit:500},{id:'b',name:'Олег',limit:400}],eligible:['a','b']};
  const host=(phase,round,extra)=>server.sendHost({...base,phase,round,...extra});
  host('buzz','r1');
  const [a,b]=await Promise.all([player(server),player(server)]);
  const one=await a.send({join:'Аня'});
  await b.send({join:'Олег'});
  const press={action:'buzz',round:'r1'};
  const views=await Promise.all([a.send(press),b.send(press)]);
  assert.equal(views.filter(v=>v.won).length,1);
  const first=host('buzz','r1',{clue:'Секрет'}).first;
  assert.equal((await a.send({})).clue,first==='a'?'Секрет':undefined);
  assert.equal((await b.send({})).clue,first==='b'?'Секрет':undefined);
  host('buzz','r2');
  await a.send(press);
  assert.equal(host('buzz','r2').first,null);
  host('bets','r3');
  await a.send({round:'r3',action:'bet',value:100});
  a.ws.terminate();
  const back=await player(server);
  assert.equal((await back.send({token:one.token})).submitted,true);
  await back.send({round:'r3',action:'bet',value:300});
  host('answer','r4',{endsAt:Date.now()+10000});
  await back.send({round:'r4',action:'answer',value:'Ёлка'});
  await back.send({round:'r4',action:'answer',value:'Снег'});
  assert.deepEqual(host('judge','r5',{reveal:'a'}).entry,{stake:100,answer:'Ёлка'});
  assert.equal((await b.send({})).entry,undefined);
});
