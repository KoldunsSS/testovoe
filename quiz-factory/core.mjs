import { randomUUID } from 'node:crypto';

export const initialAdaptation = () => ({ target:2, correct:0, total:0, recent:[] });
export const mechanics = { clue:'По описанию', image:'По изображению', truth:'Правда или миф', fact:'Выбор факта' };
export const supportedMedia = m => Boolean(m?.src && /^(Public domain|CC0|CC BY(?:-SA)? [\d.]+)$/i.test(m.license ?? ''));

function shuffled(items, seed) {
  const a=[...items]; let n=seed+17;
  for(let i=a.length-1;i>0;i--) { n=(n*1664525+1013904223)>>>0; const j=n%(i+1); [a[i],a[j]]=[a[j],a[i]]; }
  return a;
}

export function generateQuizzes(topic, adaptation=initialAdaptation()) {
  if(topic.entries.length<4) throw new Error('Для генерации нужны минимум четыре проверенных объекта.');
  const entries=topic.entries;
  const mediaEntries=entries.filter(e=>supportedMedia(e.media));
  if(mediaEntries.length<4) throw new Error('Для игры с изображениями нужны минимум четыре изображения с подходящей лицензией.');
  const plans=[
    {title:'Узнай по описанию', subtitle:'Четыре загадки о теме', mode:'clue'},
    {title:'Визуальная викторина', subtitle:'Узнай объект на изображении', mode:'image'},
    {title:'Правда или миф', subtitle:'Проверь утверждения', mode:'truth'},
    {title:'Смешанный раунд', subtitle:'Описание, изображение и проверка фактов', mode:'mixed'},
    {title:'Факт на выбор', subtitle:'Найди верное описание объекта', mode:'fact'}
  ];
  const make=(entry, mode, seed) => {
    const others=entries.filter(e=>e.title!==entry.title);
    let prompt, options, correct, media=null;
    if(mode==='image') {
      prompt='Какой объект изображён?'; media=entry.media;
      options=shuffled([entry.title,...shuffled(others,seed).slice(0,3).map(e=>e.title)],seed+1); correct=entry.title;
    } else if(mode==='truth') {
      const truth=seed%2===0;
      const statement=truth?entry.clue:others[seed%others.length].clue;
      prompt=`Проверьте утверждение об объекте «${entry.title}». ${statement}`;
      options=['Правда','Миф']; correct=truth?'Правда':'Миф';
    } else if(mode==='fact') {
      prompt=`Какое описание относится к объекту «${entry.title}»?`;
      options=shuffled([entry.clue,...shuffled(others,seed).slice(0,3).map(e=>e.clue)],seed+2); correct=entry.clue;
    } else {
      prompt=`О каком объекте речь? ${entry.clue}`;
      options=shuffled([entry.title,...shuffled(others,seed).slice(0,3).map(e=>e.title)],seed+3); correct=entry.title;
    }
    const related=[entry.source];
    if(mode==='truth' && seed%2!==0) related.push(others[seed%others.length].source);
    if(mode==='fact') for(const e of others.filter(e=>options.includes(e.clue))) related.push(e.source);
    return {id:randomUUID(),mode,prompt,options,correctIndex:options.indexOf(correct),difficulty:mode==='image'?1:mode==='fact'?3:2,media,sources:related,reviewed:false};
  };
  return plans.map((p,i)=>{
    const pool=p.mode==='image'?mediaEntries:entries;
    const picked=Array.from({length:4},(_,j)=>pool[(i*2+j)%pool.length]);
    const questions=picked.map((e,j)=>{
      const mode=p.mode==='mixed'?['clue','image','truth','fact'][j]:p.mode;
      return make(mode==='image' && !supportedMedia(e.media)?mediaEntries[j%mediaEntries.length]:e,mode,i*11+j);
    });
    // Учитываем текущую сложность при начальном порядке, сохраняя все вопросы.
    questions.sort((a,b)=>Math.abs(a.difficulty-adaptation.target)-Math.abs(b.difficulty-adaptation.target));
    return {id:randomUUID(),topicId:topic.id,title:p.title,subtitle:p.subtitle,status:'draft',createdAt:new Date().toISOString(),questions};
  });
}

export function updateAdaptation(previous, correct) {
  const next=structuredClone(previous);
  next.total++; if(correct) next.correct++;
  next.recent=[...next.recent,Boolean(correct)].slice(-4);
  const rate=next.recent.filter(Boolean).length/next.recent.length;
  next.target=rate>=0.75?3:rate<=0.4?1:2;
  return next;
}
export function chooseQuestion(questions, answeredIds, target) {
  return questions.filter(q=>!answeredIds.includes(q.id)).sort((a,b)=>Math.abs(a.difficulty-target)-Math.abs(b.difficulty-target))[0] ?? null;
}
export function validateEdit(body, question) {
  if(typeof body.prompt!=='string' || body.prompt.trim().length<8 || body.prompt.length>500) throw new Error('Текст вопроса должен содержать от 8 до 500 символов.');
  if(!Array.isArray(body.options) || body.options.length!==question.options.length || body.options.some(x=>typeof x!=='string'||!x.trim()||x.length>250)) throw new Error('Заполните все варианты ответа.');
  if(new Set(body.options.map(x=>x.trim().toLowerCase())).size!==body.options.length) throw new Error('Варианты ответа должны различаться.');
  if(!Number.isInteger(body.correctIndex)||body.correctIndex<0||body.correctIndex>=body.options.length) throw new Error('Выберите правильный ответ.');
  return {prompt:body.prompt.trim(),options:body.options.map(x=>x.trim()),correctIndex:body.correctIndex};
}
