// Проверяет тексты уроков: огласовки, артикль, падеж после предлогов, задания, наличие озвучки.
// Запуск: node tools/check-lessons.mjs   (код выхода 1, если есть ошибки)
// Скрипт ловит механические ошибки. Смысл, перевод и подачу проверяет преподаватель: .claude/agents/arabic-teacher.md
import {readFileSync,existsSync} from 'node:fs';
const root=new URL('../',import.meta.url),html=readFileSync(new URL('index.html',root),'utf8');
const units=new Function(html.slice(html.indexOf('const L=('),html.indexOf('const all='))+';return units')();
const clips=JSON.parse(readFileSync(new URL('audio/manifest.json',root),'utf8'));
const bad=[],err=(id,s)=>bad.push(`${id}: ${s}`);
const V='\u064e\u064f\u0650',T='\u064b\u064c\u064d',SH='\u0651',SK='\u0652',DA='\u0670',MARK=V+T+SH+SK+DA;
const isAr=s=>/[\u0621-\u064a]/.test(s)&&!/[а-яё]/i.test(s);
const SUN='تثدذرزسشصضطظلن',PREP=/^(?:وَ)?(?:فِي|عَلَى|مِنْ|مِنَ|إِلَى|أَمَامَ|خَلْفَ|تَحْتَ|بَعْدَ|قَبْلَ)$/;
function word(id,w){
  const u=[...w.matchAll(new RegExp(`([\\u0621-\\u064a\\u0671])([${MARK}]*)`,'g'))].map(m=>[m[1],m[2]]);
  if(/[^\u0621-\u0652\u0670\u0671]/.test(w))err(id,`посторонний знак в «${w}»`);
  if(new RegExp(`^[${MARK}]`).test(w))err(id,`огласовка в начале «${w}»`);
  u.forEach(([c,m],i)=>{
    const p=u[i-1],last=i==u.length-1,x=m.replace(SH,'');
    if([...x].length>1)err(id,`две огласовки на ${c} в «${w}»`);
    if([...T].some(t=>m.includes(t))&&!last&&!(m.includes('\u064b')&&'اى'.includes(u[i+1][0])))err(id,`танвин не в конце «${w}»`);
    if(m)return;
    const long=c=='ا'||c=='ى'||(c=='و'&&p?.[1].includes('\u064f'))||(c=='ي'&&p?.[1].includes('\u0650'))||c=='آ';
    if(!long&&!(c=='ل'&&i==1&&u[0][0]=='ا'))err(id,`нет огласовки на ${c} в «${w}»`);
  });
  if(u[0]?.[0]=='ا'&&u[1]?.[0]=='ل'&&u.length>2&&!/^الَّذ|^الَّت|^الْآن/.test(w)){
    const[l,n]=[u[1][1],u[2]];
    if(SUN.includes(n[0])?l||!n[1].includes(SH):l!=SK)err(id,`артикль написан неверно: «${w}»`);
    if([...T].some(t=>u.at(-1)[1].includes(t)))err(id,`артикль вместе с танвином: «${w}»`);
  }
}
function text(id,s,wrong){
  const ws=s.replace(/ـ|…|←/g,' ').replace(/[؟،.!]/g,' ').split(/\s+/).filter(Boolean);
  if(wrong)return;
  ws.forEach((w,i)=>{
    word(id,w);
    const n=ws[i+1];
    if(PREP.test(w)&&n&&!/[\u0650\u064d\u0649]$|[يا]$/.test(n)&&!/^أَيْنَ$/.test(n))err(id,`после «${w}» нет «-и»: «${n}»`);
  });
}
const runs=s=>s.match(/[\u0600-\u06ff]+(?:[ ،]+[\u0600-\u06ff]+)*/g)||[];
const voiced=(id,t)=>{if(!clips[t]||!existsSync(new URL('audio/'+clips[t],root)))err(id,`нет озвучки: «${t}»`)};
const seen=new Map(),ids=new Set();
for(const l of units.flatMap(u=>u.lessons)){
  if(ids.has(l.id))err(l.id,'повтор id');ids.add(l.id);
  for(const w of l.words){
    voiced(l.id,w.say||w.ar);if(!l.letters)text(l.id,w.ar);
    if(seen.has(w.ar))err(l.id,`слово «${w.ar}» уже было в ${seen.get(w.ar)}`);seen.set(w.ar,l.id);
    if(seen.has(w.ru))err(l.id,`перевод «${w.ru}» уже был в ${seen.get(w.ru)}, задание станет двусмысленным`);seen.set(w.ru,l.id);
  }
  l.tip?.forEach(([a,r])=>{text(l.id,a);if(!a.includes('←'))voiced(l.id,a);runs(r).filter(x=>x.replace(/[^\u0621-\u064a]/g,'').length>1).forEach(x=>text(l.id,x))});
  l.build?.forEach(([,a,extra])=>{text(l.id,a);voiced(l.id,a);if(a.split(' ').includes(extra))err(l.id,`лишнее слово есть в ответе: «${a}»`)});
  l.ask?.forEach(([q,s,o,why])=>{
    if(new Set(o).size!=o.length)err(l.id,`повтор вариантов: «${q}»`);
    if(isAr(o[0])){text(l.id,o[0]);voiced(l.id,o[0]);if(s.includes('…'))text(l.id,s.replace('…',o[0]))}
    else if(isAr(s))text(l.id,s);
    if(!why)err(l.id,`нет пояснения: «${q}»`);
  });
}
console.log(bad.length?bad.join('\n'):`Ошибок нет. Уроков: ${ids.size}, записей: ${Object.keys(clips).length}.`);
process.exit(bad.length?1:0);
