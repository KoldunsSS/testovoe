import { artwork } from './art.js';

const root=document.querySelector('#app');
const icons={
  grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5 9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  sliders:'<path d="M4 6h9m4 0h3M4 12h3m4 0h9M4 18h11m4 0h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  spark:'<path d="m12 2 2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2L12 2zM20 17l.8 2.2L23 20l-2.2.8L20 23l-.8-2.2L17 20l2.2-.8z"/>',
  eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  book:'<path d="M4 4h6a3 3 0 0 1 3 3v13a4 4 0 0 0-4-3H4zM13 7a3 3 0 0 1 3-3h4v13h-4a3 3 0 0 0-3 3"/>',
  refresh:'<path d="M20 8a8 8 0 0 0-14-2L3 9m0-5v5h5m-4 7a8 8 0 0 0 14 2l3-3m0 5v-5h-5"/>',
  arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
  back:'<path d="M20 12H5m6-6-6 6 6 6"/>',
  link:'<path d="M13 5h6v6m0-6-9 9M9 5H5v14h14v-4"/>',
  check:'<path d="m4 12 5 5L20 6"/>',
  edit:'<path d="m4 20 4-1 12-12-3-3L5 16l-1 4zM15 6l3 3"/>',
  play:'<path d="m7 4 13 8-13 8z"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  image:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="2"/><path d="m4 18 5-6 4 4 3-4 5 6"/>',
  target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'
};
const icon=(name,size=20)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]??''}</svg>`;
const mark=`<svg class="brand-mark" viewBox="0 0 42 42" aria-hidden="true"><rect x="3" y="3" width="36" height="36" rx="11" fill="#a99aff"/><path d="M12 12h8v8h-8zm10 0h8v8h-8zM12 22h8v8h-8z" fill="#25203f"/><path d="m26 21 5 5-5 5-5-5z" fill="#ffbc78"/></svg>`;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=n=>new Intl.NumberFormat('ru-RU').format(n??0);
const date=s=>s?new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',year:'numeric'}).format(new Date(s)):'';
const modes={clue:'По описанию',image:'По изображению',truth:'Правда или миф',fact:'Выбор факта',mixed:'Смешанный'};
const navs=[['overview','grid','Обзор тем'],['quizzes','layers','Опросники'],['adaptation','sliders','Адаптация']];
let data=null, view='overview', topicId=null, quizId=null, editing=null, editDraft=null, modal=null, busy=false, busyAction=null, error=null, toastTimer, player=null, feedback=null, finished=false, pendingTrend=null;
const topic=()=>data?.topics.find(t=>t.id===topicId);
const quiz=()=>data?.quizzes.find(q=>q.id===quizId);
async function api(path,body) {
  const res=await fetch('/api/'+path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const out=await res.json(); if(!res.ok) throw new Error(out.error??'Не удалось выполнить действие.'); return out;
}
function assign(out) { data=out; if(!topicId) topicId=[...data.topics].sort((a,b)=>b.popularity.views-a.popularity.views)[0]?.id; }
function toast(message) {
  document.querySelector('.toast')?.remove();
  const el=document.createElement('div'); el.className='toast'; el.setAttribute('role','status'); el.innerHTML=icon('check',18)+esc(message); document.body.append(el);
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.remove(),3200);
}
async function run(action,fn) {
  if(busy) return; busy=true; busyAction=action; error=null; render();
  try { await fn(); } catch(e) { error={message:e.message,action}; }
  finally { busy=false; busyAction=null; render(); }
}
function go(next) { view=next; editing=null; modal=null; error=null; window.scrollTo(0,0); render(); }
function btn(label,action,ico,cls='btn secondary',extra='') { return `<button type="button" class="${cls}" data-action="${action}" ${busy?'disabled':''} ${extra}>${ico?icon(ico,18):''}${esc(label)}</button>`; }
function link(url,label='Открыть источник') { return `<a class="text-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ${icon('link',14)}</a>`; }
function shell(content) {
  const current=navs.find(n=>n[0]===view)?.[2]??'Прохождение';
  return `<div class="shell"><aside class="sidebar"><div class="brand">${mark}<span>Квизофабрика<small>Редакционная студия</small></span></div>
    <div class="nav-caption">РАБОЧЕЕ ПРОСТРАНСТВО</div><nav>${navs.map(([id,ico,label])=>`<button data-nav="${id}" class="nav-item ${view===id?'active':''}" ${view===id?'aria-current="page"':''}>${icon(ico)}<span>${label}</span>${id==='quizzes'&&data.quizzes.length?`<b>${data.quizzes.length}</b>`:''}</button>`).join('')}</nav>
    <div class="sidebar-bottom"><div class="side-card"><div class="side-card-icon">${icon('book',19)}</div><div><strong>Wikimedia</strong><small>Открытые источники</small></div><i class="dot"></i></div></div></aside>
    <div class="workspace"><header class="topbar"><div class="crumb">Студия <span>/</span> <strong>${current}</strong></div><div class="top-meta"><span class="saved-dot"></span> Локальная студия <span class="avatar">Р</span></div></header>
    <main class="main">${errorBanner()}${content}</main></div></div>`;
}
function errorBanner() {
  const stages={refresh:'Обновление материалов',generate:'Создание опросников',start:'Запуск прохождения',answer:'Сохранение ответа',edit:'Сохранение правки',prepare:'Подготовка темы'};
  return error?`<div class="error-banner" role="alert"><div><strong>${esc(stages[error.action]??'Действие не завершено')}</strong><p>${esc(error.message)}</p></div><div>${['refresh','generate','start','prepare'].includes(error.action)?btn('Повторить',error.action,'refresh','btn small'):''}<button class="icon-btn" data-action="dismiss" aria-label="Закрыть">×</button></div></div>`:'';
}
function overview() {
  const t=topic(); if(!t) return '';
  const sorted=[...data.topics].sort((a,b)=>b.popularity.views-a.popularity.views);
  return `<div class="page-heading"><div><div class="eyebrow">РЕДАКЦИОННЫЙ ОБЗОР</div><h1>Обзор тем</h1><p>Выберите тему, изучите материалы и создайте серию викторин.</p></div>
    ${btn(busy?'Обновляем…':'Обновить данные','refresh','refresh')}</div>
    <section class="hero"><div class="hero-art">${artwork(t.art,true)}</div><div class="hero-content"><div class="hero-kicker"><span class="pulse"></span> ВЫБРАННАЯ ТЕМА</div>
    <h2>${esc(t.title)}</h2><p>${esc(t.description)}</p><div class="hero-stats"><span>${icon('eye',17)} ${num(t.popularity.views)} просмотров</span><span>${icon('book',17)} ${t.entries.length} материалов</span></div>
    <div class="hero-actions">${btn(busy?'Создаём…':'Создать 5 опросников','generate','spark','btn primary')}${btn('Материалы','sources','arrow','btn ghost')}</div></div></section>
    <section class="topic-section"><div class="section-heading"><div><div class="eyebrow">КАТАЛОГ</div><h2>Популярные темы</h2></div><span class="muted metric-note">Просмотры за ${date(data.dataStatus.date)} · ${data.dataStatus.mode==='live'?'обновлено':'снимок'}</span></div>
    <div class="topic-grid">${sorted.map(x=>`<button class="topic-card ${x.id===topicId?'selected':''}" data-topic="${esc(x.id)}" aria-pressed="${x.id===topicId}">
      <div class="topic-art">${artwork(x.art)}${x.id===topicId?`<span class="selected-badge">${icon('check',13)}</span>`:''}</div>
      <div class="topic-info"><strong>${esc(x.title)}</strong><span>${icon('eye',15)} ${num(x.popularity.views)} просмотров</span></div></button>`).join('')}</div>
    <p class="footnote">Темы ранжируются по просмотрам статей русской Википедии за один день. ${link(t.popularity.url,'Метрика выбранной темы')}</p></section>
    ${data.trends.length?`<section class="trends-section"><div class="section-heading"><div><div class="eyebrow">ДНЕВНОЙ РЕЙТИНГ</div><h2>Темы из Wikimedia</h2></div>${link(data.trends[0].metricUrl,'Рейтинг просмотров')}</div>
      <p class="trend-intro">Популярные статьи за ${date(data.trends[0].date)}. Подготовьте тему, чтобы собрать связанные материалы.</p>
      <div class="trend-list">${data.trends.map(t=>{const exists=data.topics.find(x=>x.title===t.title);return `<div class="trend-row"><span class="source-index">${t.rank}</span><div><strong>${link(t.url,t.title)}</strong><small>${num(t.views)} просмотров</small></div><button type="button" class="btn small" ${busy?'disabled':''} ${exists?`data-topic="${esc(exists.id)}" data-action="show-topic"`:`data-trend="${esc(t.title)}"`}>${exists?'Выбрать':'Подготовить'}</button></div>`;}).join('')}</div></section>`:''}
    <section id="sources" class="sources-section"><div class="section-heading"><div><div class="eyebrow">ПРОВЕРКА ФАКТОВ</div><h2>Материалы темы</h2></div><span class="pill neutral">${t.entries.length} источников</span></div>
    <div class="source-list">${t.entries.map((e,i)=>`<details class="source-row"><summary><span class="source-index">${String(i+1).padStart(2,'0')}</span><span class="source-name"><strong>${esc(e.title)}</strong><small>Википедия · статья</small></span><span class="expand">+</span></summary>
      <div class="source-body"><p class="source-clue">${esc(e.clue)}</p><p>${esc(e.source.extract)}</p>${link(e.source.url)} ${e.source.via?link(e.source.via,'Связь с темой'):''} ${e.source.descriptionUrl?link(e.source.descriptionUrl,'Описание в Wikidata'):''} ${e.source.changed?'<span class="pill warning">Статья изменилась · проверьте факт</span>':''}
      ${e.media?`<div class="credit">Изображение · ${esc(e.media.license)} · ${esc(e.media.author)} · ${link(e.media.url,'Лицензия и файл')}</div>`:''}</div></details>`).join('')}</div></section>`;
}
function quizzes() {
  const q=quiz();
  return `<div class="page-heading"><div><div class="eyebrow">РЕДАКТОР</div><h1>Опросники</h1><p>Проверьте вопросы, внесите правки и отметьте готовность.</p></div>${btn('К темам','overview','back')}</div>
    ${!data.quizzes.length?`<div class="empty-state">${icon('layers',34)}<h2>Пока нет опросников</h2><p>Выберите тему и создайте первую серию из пяти игр.</p>${btn('Выбрать тему','overview','arrow','btn primary')}</div>`:
    `<div class="editor-layout"><div class="quiz-list"><div class="list-label">ВСЕ ОПРОСНИКИ <span>${data.quizzes.length}</span></div>
      ${data.quizzes.map(x=>`<button class="quiz-item ${x.id===quizId?'chosen':''}" data-quiz="${x.id}"><span class="quiz-icon">${icon('layers',18)}</span><span><strong>${esc(x.title)}</strong><small>${esc(data.topics.find(t=>t.id===x.topicId)?.title)} · ${x.questions.length} вопроса</small><em class="pill ${x.status==='ready'?'success':'neutral'}">${x.status==='ready'?'Готов':'Черновик'}</em></span></button>`).join('')}</div>
    ${q?`<div class="editor-panel"><div class="editor-title"><div><span class="pill ${q.status==='ready'?'success':'neutral'}">${q.status==='ready'?'Готов к публикации':'Черновик'}</span><h2>${esc(q.title)}</h2><p>${esc(q.subtitle)} · ${esc(data.topics.find(t=>t.id===q.topicId)?.title)}</p></div></div>
      <div class="editor-actions">${btn('Пройти','start','play','btn primary')}${q.status==='ready'?btn('Вернуть в черновики','draft','edit'):btn('Отметить готовым','ready','check')}</div>
      <div class="question-list">${q.questions.map((item,i)=>questionCard(item,i)).join('')}</div></div>`:''}</div>`}`;
}
function questionCard(q,i) {
  const draft=editDraft??q;
  if(editing===q.id) return `<form class="question-card edit-form" data-edit-form="${q.id}"><div class="question-meta"><span>ВОПРОС ${i+1}</span><span>${esc(modes[q.mode])}</span></div>
    <label>Текст вопроса<textarea name="prompt" required minlength="8" maxlength="500">${esc(draft.prompt)}</textarea></label>
    <fieldset><legend>Варианты ответа · отметьте правильный</legend>${draft.options.map((o,j)=>`<div class="edit-option"><input type="radio" name="correct" value="${j}" ${j===draft.correctIndex?'checked':''} aria-label="Правильный вариант ${j+1}"><input type="text" name="option" value="${esc(o)}" required maxlength="250" aria-label="Вариант ${j+1}"></div>`).join('')}</fieldset>
    <div class="inline-actions"><button class="btn primary" type="submit" ${busy?'disabled':''}>${icon('check',18)} Сохранить</button>${btn('Отмена','cancel-edit',null)}</div></form>`;
  return `<article class="question-card"><div class="question-meta"><span>ВОПРОС ${i+1}</span><span>${esc(modes[q.mode])} · уровень ${q.difficulty}</span></div>
    <h3>${esc(q.prompt)}</h3>${q.media?media(q.media):''}<div class="answer-list">${q.options.map((o,j)=>`<div class="answer ${j===q.correctIndex?'correct':''}"><span>${String.fromCharCode(65+j)}</span>${esc(o)} ${j===q.correctIndex?icon('check',16):''}</div>`).join('')}</div>
    <div class="question-footer"><details><summary>${icon('book',16)} Источники · ${q.sources.length}</summary><div>${q.sources.map(s=>link(s.url,s.title)+(s.via?link(s.via,'Связь с темой'):'')+(s.descriptionUrl?link(s.descriptionUrl,'Wikidata'):'')).join(' ')}</div></details>
    ${btn('Изменить','edit','edit','btn small',`data-id="${q.id}"`)}</div></article>`;
}
function media(m) {
  return `<div class="media-wrap"><img class="quiz-media" src="${esc(m.src)}" alt="Иллюстрация к вопросу"><div class="media-fallback" hidden>Изображение не загрузилось. <button type="button" data-action="retry-media" class="inline-link">Повторить</button></div></div><div class="credit media-credit">${esc(m.author)} · ${esc(m.license)} · ${link(m.url,'Файл и лицензия')}</div>`;
}
function adaptation() {
  const a=data.adaptation, events=data.events.filter(e=>['answer','reset'].includes(e.type));
  const names={1:'Базовый',2:'Средний',3:'Сложный'};
  return `<div class="page-heading"><div><div class="eyebrow">ОБРАТНАЯ СВЯЗЬ</div><h1>Адаптация</h1><p>Посмотрите, как ответы игроков влияют на порядок вопросов.</p></div>${btn('Сбросить параметры','reset','refresh')}</div>
    <div class="adapt-grid"><div class="metric-card"><span class="metric-icon">${icon('target',22)}</span><small>Целевая сложность</small><strong>${names[a.target]}</strong><div class="level-track">${[1,2,3].map(n=>`<i class="${n<=a.target?'filled':''}"></i>`).join('')}</div></div>
    <div class="metric-card"><span class="metric-icon">${icon('check',22)}</span><small>Верных ответов</small><strong>${num(a.correct)} <span>/ ${num(a.total)}</span></strong></div>
    <div class="metric-card"><span class="metric-icon">${icon('sliders',22)}</span><small>Точность</small><strong>${a.total?Math.round(a.correct/a.total*100)+'%':'—'}</strong></div></div>
    <div class="explain-card"><h2>Как меняется сложность</h2><p>Учитываются последние четыре ответа. При точности от 75% система выбирает более сложные вопросы, при 40% и ниже — более простые. В остальных случаях используется средний уровень. Уже заданные вопросы не повторяются.</p><div class="level-chips"><span>1 · Базовый</span><span>2 · Средний</span><span>3 · Сложный</span></div></div>
    <section class="journal"><div class="section-heading"><div><div class="eyebrow">ИСТОРИЯ</div><h2>Журнал адаптации</h2></div></div>
    ${events.length?`<div class="event-list">${events.map(e=>`<div class="event"><span class="event-icon">${icon(e.type==='reset'?'refresh':'sliders',18)}</span><div><strong>${esc(e.message)}</strong><small>${date(e.at)}${e.mode?' · '+esc(modes[e.mode]):''}${e.nextMode?' · Далее: '+esc(modes[e.nextMode])+' / уровень '+e.nextDifficulty:''}${e.changedOrder?' · Порядок изменён':''}</small></div><span class="pill neutral">${e.before?names[e.before]+' → ':''}${names[e.after]}</span></div>`).join('')}</div>`:`<div class="empty-state compact">${icon('sliders',28)}<h3>Сигналов пока нет</h3><p>Пройдите любой опросник, чтобы увидеть изменения.</p>${btn('Открыть опросники','quizzes','arrow')}</div>`}</section>`;
}
function playerPage() {
  const q=player?.question;
  return `<div class="player-shell"><header class="player-header"><div class="brand">${mark}<span>Квизофабрика<small>Режим игрока</small></span></div>${btn('В редактор','quizzes','back')}</header><main class="player-main">${errorBanner()}
    ${finished?`<div class="result-card"><div class="result-icon">${icon('check',38)}</div><div class="eyebrow">РАУНД ЗАВЕРШЁН</div><h1>Ваш результат</h1><div class="score">${player.score} <span>/ ${player.total}</span></div><p>Верных ответов · ${esc(player.title)}</p><div class="inline-actions">${btn('Сыграть снова','start','refresh','btn primary')}${btn('В редактор','quizzes','back')}</div></div>`:
    q?`<div class="play-heading"><div class="eyebrow">${esc(player.title)}</div><span>Вопрос ${player.answered+1} из ${player.total}</span></div>
    <div class="progress"><i style="width:${(player.answered+(feedback?1:0))/player.total*100}%"></i></div>
    <div class="play-card"><span class="pill neutral">${esc(modes[q.mode])} · уровень ${q.difficulty}</span><h1>${esc(q.prompt)}</h1>${q.media?media(q.media):''}
    <div class="play-options">${q.options.map((o,j)=>`<button data-answer="${j}" class="play-option ${feedback?(j===feedback.correctIndex?'right':j===feedback.selected?'wrong':''):''}" ${feedback||busy?'disabled':''}><b>${String.fromCharCode(65+j)}</b>${esc(o)}</button>`).join('')}</div>
    ${feedback?`<div class="feedback ${feedback.correct?'good':'bad'}"><strong>${feedback.correct?'Верно!':'Есть над чем подумать'}</strong><div>${feedback.sources.map(s=>link(s.url,s.title)).join(' ')}</div></div>
    ${btn(feedback.done?'Посмотреть результат':'Следующий вопрос','next','arrow','btn primary')}`:''}</div>`:''}</main></div>`;
}
function dialog() {
  if(!modal) return '';
  if(modal==='ready') return `<div class="overlay"><div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title"><h2 id="dialog-title">Отметить готовым?</h2><p>Проверьте формулировки, правильные ответы и ссылки на источники во всех вопросах.</p><label class="confirm"><input type="checkbox" id="confirmed"> Я проверил(а) факты и ответы</label><div class="inline-actions">${btn('Подтвердить','confirm-ready','check','btn primary','id="confirm-ready" disabled')}${btn('Отмена','close-modal',null)}</div></div></div>`;
  return `<div class="overlay"><div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title"><h2 id="dialog-title">Сбросить адаптацию?</h2><p>Счётчики ответов и целевая сложность вернутся к начальным значениям. Журнал сохранится.</p><div class="inline-actions">${btn('Сбросить','confirm-reset','refresh','btn primary')}${btn('Отмена','close-modal',null)}</div></div></div>`;
}
function render() {
  if(!data) { root.innerHTML=`<div class="boot">${error?errorBanner()+'<button class="btn primary" data-action="boot">Повторить загрузку</button>':'Загружаем студию…'}</div>`; return; }
  const activity={prepare:'Собираем связанные статьи и изображения…',refresh:'Обновляем материалы Wikimedia…',generate:'Создаём опросники…'};
  root.innerHTML=(view==='player'?playerPage():shell(view==='overview'?overview():view==='quizzes'?quizzes():adaptation()))+dialog()+(busy&&activity[busyAction]?`<div class="activity" role="status"><i></i>${activity[busyAction]}</div>`:'');
  if(modal) root.querySelector('.dialog button')?.focus();
}
async function boot() { try { assign(await api('bootstrap')); error=null; render(); } catch(e) {error={message:e.message,action:'boot'};render();} }
async function generate() { await run('generate',async()=>{const out=await api('generate',{topicId});assign(out);quizId=out.created[0];go('quizzes');toast('Создано 5 опросников');}); }
async function start() { await run('start',async()=>{if(!quizId) return; player=await api('play/start',{quizId});feedback=null;finished=false;go('player');}); }
async function prepare() { await run('prepare',async()=>{const out=await api('discover/prepare',{title:pendingTrend});assign(out);topicId=out.prepared;go('overview');toast('Тема подготовлена');}); }
root.addEventListener('click',async e=>{
  const el=e.target.closest('button'); if(!el||el.disabled) return;
  if(el.dataset.nav) { if(el.dataset.nav==='quizzes'&&!quizId) quizId=data.quizzes[0]?.id; go(el.dataset.nav); return; }
  if(el.dataset.topic) {topicId=el.dataset.topic;error=null;render();if(el.dataset.action==='show-topic')window.scrollTo(0,0);return;}
  if(el.dataset.trend) {pendingTrend=el.dataset.trend;await prepare();return;}
  if(el.dataset.quiz) {quizId=el.dataset.quiz;editing=null;editDraft=null;render();return;}
  if(el.dataset.answer!==undefined) {
    const selected=Number(el.dataset.answer); await run('answer',async()=>{const f=await api(`play/${player.id}/answer`,{questionId:player.question.id,optionIndex:selected});
      data.adaptation=f.adaptation;data.events=f.events;data.results=f.results;feedback={...f,selected,media:player.question.media};});return;
  }
  switch(el.dataset.action) {
    case 'boot': await boot(); break;
    case 'dismiss': error=null;render();break;
    case 'overview': go('overview');break;
    case 'quizzes': go('quizzes');break;
    case 'sources': document.querySelector('#sources')?.scrollIntoView({behavior:'smooth'});break;
    case 'refresh': await run('refresh',async()=>{assign(await api('refresh',{}));toast('Данные Wikimedia обновлены');});break;
    case 'generate': await generate();break;
    case 'prepare': await prepare();break;
    case 'start': await start();break;
    case 'edit': editing=el.dataset.id;editDraft=null;render();break;
    case 'cancel-edit': editing=null;editDraft=null;render();break;
    case 'ready': modal='ready';render();break;
    case 'reset': modal='reset';render();break;
    case 'close-modal': modal=null;render();break;
    case 'confirm-ready': await run('ready',async()=>{assign(await api(`quizzes/${quizId}/ready`,{confirmed:true}));modal=null;toast('Опросник готов к публикации');});break;
    case 'draft': await run('draft',async()=>{assign(await api(`quizzes/${quizId}/draft`,{}));toast('Возвращено в черновики');});break;
    case 'confirm-reset': await run('reset',async()=>{assign(await api('adaptation/reset',{}));modal=null;toast('Адаптация сброшена');});break;
    case 'next': if(feedback){player=feedback.view;finished=feedback.done;feedback=null;render();window.scrollTo(0,0);}break;
    case 'retry-media': {const img=el.closest('.media-wrap').querySelector('img');img.hidden=false;el.parentElement.hidden=true;img.src=img.src.split('?')[0]+'?retry='+Date.now();break;}
  }
});
root.addEventListener('change',e=>{if(e.target.id==='confirmed') document.querySelector('#confirm-ready').disabled=!e.target.checked;});
root.addEventListener('submit',async e=>{
  const form=e.target.closest('[data-edit-form]'); if(!form) return; e.preventDefault();
  const f=new FormData(form); const payload={questionId:form.dataset.editForm,prompt:f.get('prompt'),options:f.getAll('option'),correctIndex:Number(f.get('correct'))};
  editDraft=payload;
  await run('edit',async()=>{assign(await api(`quizzes/${quizId}/edit`,payload));editing=null;editDraft=null;toast('Правка сохранена');});
});
root.addEventListener('error',e=>{if(e.target.matches?.('.quiz-media')) {e.target.hidden=true;e.target.nextElementSibling.hidden=false;}},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&modal){modal=null;render();}});
boot();
