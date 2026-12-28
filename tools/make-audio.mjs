// Записывает арабскую озвучку через ElevenLabs в audio/ и обновляет audio/manifest.json.
// Запуск: NODE_USE_ENV_PROXY=1 node tools/make-audio.mjs [--dry]
// Ключ: переменная ELEVENLABS_API_KEY (в облаке его подставляет прокси). В репозиторий ключ не класть.
// Каждая запись проверяется распознаванием речи: те ли буквы и слышно ли окончание. Из попыток берётся лучшая.
// --check: ничего не писать, заново прослушать все готовые записи и показать сомнительные.
// Громкость выравнивается через ffmpeg, он должен быть установлен.
// Уже записанные фразы пропускаются. Чтобы перезаписать фразу, удалите её файл.
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync,unlinkSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const root=new URL('../',import.meta.url),dir=new URL('audio/',root);
const html=readFileSync(new URL('index.html',root),'utf8');
const src=html.slice(html.indexOf('const L=('),html.indexOf('const all='));
const units=new Function(src+';return units')();
const isAr=s=>/[\u0600-\u06ff]/.test(s)&&!/[а-яё…]/i.test(s);
const texts=new Set();
for(const l of units.flatMap(u=>u.lessons)){
  l.words.forEach(w=>texts.add(w.say||w.ar));
  l.build?.forEach(b=>texts.add(b[1]));
  l.tip?.forEach(t=>{if(!t[0].includes('←'))texts.add(t[0])});
  l.ask?.forEach(a=>{if(isAr(a[2][0]))texts.add(a[2][0])});
}
const file=t=>createHash('sha1').update(t).digest('hex').slice(0,12)+'.mp3';
// Как произносить то, что голос в отдельности читает неверно (ظ как «в», ض как «б»).
const READ={'ظَاء':'حَرْفُ الظَّاءِ','ضَاد':'حَرْفُ الضَّادِ'};
const todo=[...texts].filter(t=>!existsSync(new URL(file(t),dir)));
console.log(`Фраз: ${texts.size}, записать: ${todo.length}, символов: ${todo.join('').length}`);
if(process.argv.includes('--dry'))process.exit();
const api='https://api.elevenlabs.io/v1/',auth={'xi-api-key':process.env.ELEVENLABS_API_KEY||'set-by-proxy'};
const voice=process.env.ELEVENLABS_VOICE||'t8atLZaWuCcW6gENDwwa'; // Ashraf, литературный арабский
const TRIES=[['eleven_v4',1],['eleven_v4',2],['eleven_v4',3],['eleven_v4',4],['eleven_v3',1],['eleven_v3',2],['eleven_multilingual_v2',1],['eleven_multilingual_v2',2],['eleven_multilingual_v2',3]];
async function call(path,init){
  for(let i=0;;i++){
    const r=await fetch(api+path,{...init,headers:{...auth,...init.headers}});
    if(r.ok)return r;
    if((r.status!=429&&r.status<500)||i>6)throw new Error(`${r.status} ${await r.text()}`);
    await new Promise(f=>setTimeout(f,1000*(i+1)));
  }
}
const bare=s=>s.replace(/[\u064b-\u0670\u0640]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[^\u0621-\u064a]/g,'');
const same=(t,h)=>bare(h)==bare(t)||bare(h)==bare(t).replace(/ء$/,'');
// Окончание отдельного слова: распознавание на других языках пишет латиницей то, что слышит («baytun» или «bayt»).
// 1 — окончание слышно, -1 — пропало, 0 — по этой расшифровке не понять.
const END=[[/[\u064b-\u064d]$/,/n$/,/[نًٌٍ]$/],[/\u064e$/,/a[ht]?$/],[/\u064f$/,/[uo]$/,/و$/],[/\u0650$/,/[ie]h?$/]];
function ending(t,h){
  const w=t.replace(/[؟.]/g,''),e=/\s/.test(w)?0:END.find(e=>e[0].test(w.replace(/ًى$/,'ً')));if(!e)return 0;
  const x=h.trim().toLowerCase().replace(/[^\p{L}\p{M}]+$/u,'').normalize('NFC');
  if(/^[\p{Script=Latin}'’\s-]+$/u.test(x))return e[1].test(x)?1:-1;
  return e[2]?.test(x)?1:0;
}
async function hear(mp3,lang){
  const f=new FormData();f.set('file',new Blob([mp3]),'a.mp3');f.set('model_id','scribe_v2');if(lang)f.set('language_code',lang);f.set('tag_audio_events','false');
  return(await(await call('speech-to-text',{method:'POST',body:f})).json()).text;
}
async function listen(t,mp3){
  const heard=await Promise.all(['ar','','it','id','es','tr'].map(l=>hear(mp3,l))),e=heard.map(h=>ending(t,h));
  const good=e.filter(x=>x>0).length,lost=e.filter(x=>x<0).length,letters=same(READ[t]||t,heard[0])||same(READ[t]||t,heard[1])||ending(t,heard[0])>0&&same(t,heard[0].replace(/[ون]+$/,''));
  return{heard,letters,good,lost,score:(letters?10:0)+good-2*lost};
}
async function record(t,best){
  for(const[model_id,seed]of TRIES){
    const mp3=Buffer.from(await(await call(`text-to-speech/${voice}?output_format=mp3_44100_64`,{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({text:READ[t]||t,model_id,seed,...(model_id=='eleven_multilingual_v2'?{}:{language_code:'ar'})})})).arrayBuffer());
    const r={mp3,by:`${model_id}#${seed}`,...await listen(t,mp3)};
    if(!best||r.score>best.score)best=r;
    if(r.letters&&r.good&&!r.lost)break;
    if(r.letters&&!END.some(e=>e[0].test(t.replace(/ًى$/,'ً'))))break;
  }
  return best;
}
const note=(t,r)=>`${t}: ${r.letters?'':'буквы? '}${r.lost>r.good?'окончание? ':''}${r.heard.join(' | ')}`;
if(process.argv.includes('--check')){
  const q=Object.entries(JSON.parse(readFileSync(new URL('manifest.json',dir),'utf8'))),out=[],unsure=[];
  await Promise.all(Array.from({length:3},async()=>{for(let x;x=q.shift();){
    const r=await listen(x[0],readFileSync(new URL(x[1],dir)));
    if(!r.letters||r.lost>r.good)out.push(note(x[0],r));else if(!r.good&&!/\s/.test(x[0])&&END.some(e=>e[0].test(x[0])))unsure.push(x[0]);
  }}));
  console.log(`Сомнительных: ${out.length}\n${out.join('\n')}\nОкончание не определено: ${unsure.length}\n${unsure.join('، ')}`);process.exit();
}
mkdirSync(dir,{recursive:true});
// Одинаковая пиковая громкость, -2 дБ.
function level(url){
  const run=(a,input)=>spawnSync('ffmpeg',['-hide_banner','-i','pipe:0',...a],{input,maxBuffer:1<<26});
  const src=readFileSync(url),peak=+/max_volume: (\S+)/.exec(run(['-af','volumedetect','-f','null','-'],src).stderr)[1];
  const out=run(['-af',`volume=${-2-peak}dB`,'-ac','1','-b:a','64k','-f','mp3','pipe:1'],src);
  if(out.status)throw new Error(String(out.stderr));
  writeFileSync(url,out.stdout);
}
// --retake: пробует перезаписать слова, у которых окончание пропало или не определено; старая запись остаётся, если новая не лучше.
if(process.argv.includes('--retake')){
  const q=[...texts].filter(t=>(READ[t]||!/\s/.test(t))&&existsSync(new URL(file(t),dir))),left=[];
  await Promise.all(Array.from({length:6},async()=>{for(let t;t=q.shift();){
    const u=new URL(file(t),dir),old={...await listen(t,readFileSync(u)),old:true};
    if(READ[t]?old.letters:old.good>old.lost||!END.some(e=>e[0].test(t.replace(/ًى$/,'ً'))))continue;
    const r=await record(t,old);
    if(!r.old){writeFileSync(u,r.mp3);level(u);console.log('перезаписано',t,r.by,r.heard.join(' | '))}
    if(!r.letters||r.good<=r.lost)left.push(note(t,r));
  }}));
  console.log(`Не подтверждено: ${left.length}\n${left.join('\n')}`);process.exit();
}
const queue=[...todo],doubt=[];
await Promise.all(Array.from({length:3},async()=>{
  for(let t;t=queue.shift();){
    const r=await record(t);writeFileSync(new URL(file(t),dir),r.mp3);level(new URL(file(t),dir));
    if(!r.letters||r.lost>r.good)doubt.push(note(t,r));else if(r.by!='eleven_v4#1')console.log(t,r.by);
  }
}));
console.log(doubt.length?'Проверить на слух:\n'+doubt.join('\n'):'Все записи распознаны верно.');
const keep=new Set([...texts].map(file));
for(const f of readdirSync(dir))if(f.endsWith('.mp3')&&!keep.has(f))unlinkSync(new URL(f,dir));
writeFileSync(new URL('manifest.json',dir),JSON.stringify(Object.fromEntries([...texts].map(t=>[t,file(t)])),null,1)+'\n');
