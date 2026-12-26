// Записывает арабскую озвучку через ElevenLabs в audio/ и обновляет audio/manifest.json.
// Запуск: NODE_USE_ENV_PROXY=1 ELEVENLABS_VOICE=<voice_id> node tools/make-audio.mjs [--dry]
// Ключ: переменная ELEVENLABS_API_KEY (в облаке его подставляет прокси). В репозиторий ключ не класть.
// Уже записанные фразы пропускаются. Чтобы перезаписать фразу, удалите её файл.
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync,unlinkSync} from 'node:fs';
import {createHash} from 'node:crypto';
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
const todo=[...texts].filter(t=>!existsSync(new URL(file(t),dir)));
console.log(`Фраз: ${texts.size}, записать: ${todo.length}, символов: ${todo.join('').length}`);
if(process.argv.includes('--dry'))process.exit();
const voice=process.env.ELEVENLABS_VOICE,model=process.env.ELEVENLABS_MODEL||'eleven_multilingual_v2';
if(!voice)throw new Error('Укажите ELEVENLABS_VOICE');
mkdirSync(dir,{recursive:true});
for(const t of todo){
  const r=await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_64`,{method:'POST',
    headers:{'xi-api-key':process.env.ELEVENLABS_API_KEY||'set-by-proxy','content-type':'application/json'},
    body:JSON.stringify({text:t,model_id:model})});
  if(!r.ok)throw new Error(`${r.status} ${await r.text()}`);
  writeFileSync(new URL(file(t),dir),Buffer.from(await r.arrayBuffer()));
  console.log('✓',t);
}
const keep=new Set([...texts].map(file));
for(const f of readdirSync(dir))if(f.endsWith('.mp3')&&!keep.has(f))unlinkSync(new URL(f,dir));
writeFileSync(new URL('manifest.json',dir),JSON.stringify(Object.fromEntries([...texts].map(t=>[t,file(t)])),null,1)+'\n');
