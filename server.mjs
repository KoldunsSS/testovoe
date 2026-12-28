import http from 'node:http';
import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { generateQuizzes, initialAdaptation, updateAdaptation, chooseQuestion, validateEdit } from './core.mjs';
import { getJSON, wikiURL, popularity, getTrending } from './snapshot.mjs';
import { prepareTopic } from './discovery.mjs';

const root=path.dirname(fileURLToPath(import.meta.url));
const storeDir=process.env.QUIZ_DATA_DIR || path.join(root,'data','local');
const storeFile=path.join(storeDir,'state.json');
const snapshot=JSON.parse(readFileSync(path.join(root,'data','snapshot.json'),'utf8'));
const fresh=()=>({quizzes:[],adaptation:initialAdaptation(),events:[],results:[],live:null});
let state=existsSync(storeFile)?JSON.parse(readFileSync(storeFile,'utf8')):fresh();
const sessions=new Map();
function save() {
  mkdirSync(storeDir,{recursive:true});
  writeFileSync(storeFile+'.tmp',JSON.stringify(state,null,2));
  renameSync(storeFile+'.tmp',storeFile);
}
function event(type,detail) {
  state.events.unshift({id:randomUUID(),type,at:new Date().toISOString(),...detail});
  state.events=state.events.slice(0,200);
}
function topics() { return [...(state.live?.topics ?? snapshot.topics),...(state.discovered??[])]; }
function bootstrap() {
  return {topics:topics(),quizzes:state.quizzes,adaptation:state.adaptation,events:state.events,results:state.results,
    trends:state.trends??snapshot.trends??[],
    dataStatus:state.live?{mode:'live',date:state.live.date}:{mode:'snapshot',date:snapshot.metricDate}};
}
function publicQuestion(q) {
  if(!q) return null;
  const {id,mode,prompt,options,media,difficulty}=q;
  return {id,mode,prompt,options,difficulty,media:media?{src:media.src,url:media.url,author:media.author,license:media.license}:null};
}
function sessionView(s) {
  const q=chooseQuestion(s.quiz.questions,s.answered,s.target);
  return {id:s.id,title:s.quiz.title,total:s.quiz.questions.length,answered:s.answered.length,score:s.score,question:publicQuestion(q)};
}
async function refresh() {
  const date=new Date(Date.now()-3*86400000);
  const stats=await popularity(snapshot.topics.map(t=>t.page),date);
  const live=structuredClone(snapshot.topics);
  for(const t of live) {
    const titles=[t.page,...t.entries.map(e=>e.source.title)];
    const data=await getJSON(wikiURL(titles));
    if(data.error || !data.query?.pages) throw new Error('Википедия не вернула материалы.');
    const pages=data.query.pages;
    const primary=pages.find(p=>p.title===t.page && !p.missing);
    if(!primary || !stats[t.page]) throw new Error(`Нет свежих данных для темы «${t.title}».`);
    t.source={title:primary.title,url:primary.fullurl,extract:primary.extract?.slice(0,900)??''};
    t.popularity=stats[t.page];
    for(const e of t.entries) {
      const p=pages.find(p=>p.title===e.source.title && !p.missing);
      if(!p) throw new Error(`Не найдена статья «${e.source.title}».`);
      const extract=p.extract?.slice(0,1600)??'';
      e.source={title:p.title,url:p.fullurl,extract,changed:extract!==e.source.extract};
    }
  }
  const trends=await getTrending(date);
  state.live={topics:live,date:date.toISOString().slice(0,10)}; state.trends=trends;
  event('refresh',{message:'Обновлены статистика и материалы Wikimedia. Формулировки вопросов сохранены.'});
  save();
}
async function body(req) {
  let raw='';
  for await(const chunk of req) { raw+=chunk; if(raw.length>100000) throw new Error('Слишком большой запрос.'); }
  return raw?JSON.parse(raw):{};
}
function json(res,status,data) {
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(data));
}
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.ico':'image/x-icon'};
const server=http.createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,'http://localhost'); const route=url.pathname;
    if(route.startsWith('/api/')) {
      if(req.method==='GET' && route==='/api/bootstrap') return json(res,200,bootstrap());
      if(req.method!=='POST') return json(res,405,{error:'Метод не поддерживается.'});
      const b=await body(req);
      if(route==='/api/refresh') {
        try { await refresh(); } catch(e) { return json(res,502,{error:'Не удалось обновить материалы Wikimedia. Проверьте соединение и повторите. Сохранённые данные доступны.'}); }
        return json(res,200,bootstrap());
      }
      if(route==='/api/generate') {
        const topic=topics().find(t=>t.id===b.topicId);
        if(!topic) return json(res,404,{error:'Тема не найдена.'});
        const quizzes=generateQuizzes(topic,state.adaptation);
        state.quizzes.unshift(...quizzes);
        event('generate',{message:`Создано 5 опросников · ${topic.title}`,target:state.adaptation.target});
        save(); return json(res,200,{...bootstrap(),created:quizzes.map(q=>q.id)});
      }
      if(route==='/api/discover/prepare') {
        const item=(state.trends??snapshot.trends??[]).find(t=>t.title===b.title);
        if(!item) return json(res,404,{error:'Тема отсутствует в сохранённом рейтинге.'});
        const existing=topics().find(t=>t.title===item.title);
        if(existing) return json(res,200,{...bootstrap(),prepared:existing.id});
        try {
          const prepared=await prepareTopic(item,path.join(storeDir,'media'));
          state.discovered??=[];state.discovered.push(prepared);
          event('prepare',{message:`Подготовлена тема · ${prepared.title}`});save();
          return json(res,200,{...bootstrap(),prepared:prepared.id});
        } catch(e) { return json(res,502,{error:'Подготовка темы не завершена. '+e.message+' Повторите действие или выберите другую тему.'}); }
      }
      const edit=route.match(/^\/api\/quizzes\/([^/]+)\/(edit|ready|draft)$/);
      if(edit) {
        const quiz=state.quizzes.find(q=>q.id===edit[1]);
        if(!quiz) return json(res,404,{error:'Опросник не найден.'});
        if(edit[2]==='edit') {
          const q=quiz.questions.find(q=>q.id===b.questionId);
          if(!q) return json(res,404,{error:'Вопрос не найден.'});
          Object.assign(q,validateEdit(b,q),{reviewed:true}); quiz.status='draft';
          event('edit',{message:`Сохранена правка · ${quiz.title}`,quizId:quiz.id});
        } else if(edit[2]==='ready') {
          if(b.confirmed!==true) return json(res,400,{error:'Подтвердите проверку фактов и ответов.'});
          quiz.questions.forEach(q=>q.reviewed=true); quiz.status='ready';
          event('ready',{message:`Готов к публикации · ${quiz.title}`,quizId:quiz.id});
        } else { quiz.status='draft'; event('draft',{message:`Возвращён в черновики · ${quiz.title}`}); }
        save(); return json(res,200,bootstrap());
      }
      if(route==='/api/play/start') {
        const quiz=state.quizzes.find(q=>q.id===b.quizId);
        if(!quiz) return json(res,404,{error:'Опросник не найден.'});
        const s={id:randomUUID(),quiz:structuredClone(quiz),answered:[],score:0,target:state.adaptation.target};
        sessions.set(s.id,s); return json(res,200,sessionView(s));
      }
      const answer=route.match(/^\/api\/play\/([^/]+)\/answer$/);
      if(answer) {
        const s=sessions.get(answer[1]);
        if(!s) return json(res,404,{error:'Прохождение завершено или сервер перезапущен.'});
        const q=chooseQuestion(s.quiz.questions,s.answered,s.target);
        if(!q || q.id!==b.questionId || !Number.isInteger(b.optionIndex)||b.optionIndex<0||b.optionIndex>=q.options.length)
          return json(res,400,{error:'Некорректный ответ или вопрос уже обработан.'});
        const correct=b.optionIndex===q.correctIndex;
        const before=s.target;
        state.adaptation=updateAdaptation(state.adaptation,correct); s.target=state.adaptation.target;
        s.answered.push(q.id); if(correct) s.score++;
        const oldNext=chooseQuestion(s.quiz.questions,s.answered,before);
        const next=chooseQuestion(s.quiz.questions,s.answered,s.target);
        event('answer',{message:correct?'Верный ответ игрока':'Ошибка игрока',before,after:s.target,mode:q.mode,
          nextMode:next?.mode??null,nextDifficulty:next?.difficulty??null,changedOrder:Boolean(next && oldNext?.id!==next.id)});
        const done=s.answered.length===s.quiz.questions.length;
        if(done) { state.results.unshift({id:s.id,quizId:s.quiz.id,title:s.quiz.title,score:s.score,total:s.answered.length,at:new Date().toISOString()}); state.results=state.results.slice(0,100); sessions.delete(s.id); }
        save(); return json(res,200,{correct,correctIndex:q.correctIndex,sources:q.sources,view:sessionView(s),done,
          adaptation:state.adaptation,events:state.events,results:state.results});
      }
      if(route==='/api/adaptation/reset') {
        state.adaptation=initialAdaptation(); for(const s of sessions.values()) s.target=2;
        event('reset',{message:'Параметры адаптации сброшены',after:2}); save();
        return json(res,200,bootstrap());
      }
      return json(res,404,{error:'Действие не найдено.'});
    }
    if(req.method!=='GET' && req.method!=='HEAD') { res.writeHead(405); return res.end(); }
    const cached=route.match(/^\/cached-media\/(wiki-[a-f0-9]{12}-[0-7]\.(?:jpg|png))$/);
    if(cached) {
      const file=path.join(storeDir,'media',cached[1]);
      if(!existsSync(file)){res.writeHead(404);return res.end('Not found');}
      res.writeHead(200,{'Content-Type':mime[path.extname(file)],'X-Content-Type-Options':'nosniff'});
      return res.end(req.method==='HEAD'?undefined:readFileSync(file));
    }
    const rel=decodeURIComponent(route==='/'?'/index.html':route);
    const publicRoot=path.join(root,'public');
    const file=path.resolve(publicRoot,'.'+rel);
    if(!file.startsWith(publicRoot+path.sep)||!existsSync(file)) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]??'application/octet-stream','X-Content-Type-Options':'nosniff'});
    res.end(req.method==='HEAD'?undefined:readFileSync(file));
  } catch(e) { json(res,400,{error:e.message || 'Не удалось выполнить действие.'}); }
});
const port=Number(process.env.PORT ?? 4173);
server.listen(port,'127.0.0.1',()=>console.log(`Фабрика опросников http://127.0.0.1:${server.address().port}`));
