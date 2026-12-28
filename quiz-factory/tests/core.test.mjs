import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateQuizzes,initialAdaptation,updateAdaptation,chooseQuestion,validateEdit,supportedMedia} from '../core.mjs';

const snapshot=JSON.parse(readFileSync(new URL('../data/snapshot.json',import.meta.url),'utf8'));
test('Каждая тема даёт пять разных игр с проверяемыми источниками',()=>{
  for(const topic of snapshot.topics) {
    assert.ok(topic.popularity.views>0); assert.ok(topic.popularity.url.startsWith('https://'));
    const quizzes=generateQuizzes(topic);
    assert.equal(quizzes.length,5);
    assert.equal(new Set(quizzes.map(q=>q.title)).size,5);
    assert.deepEqual(new Set(quizzes.flatMap(q=>q.questions.map(x=>x.mode))),new Set(['clue','image','truth','fact']));
    for(const quiz of quizzes) for(const q of quiz.questions) {
      assert.equal(q.options.length,q.mode==='truth'?2:4);
      assert.ok(q.correctIndex>=0 && q.correctIndex<q.options.length);
      assert.equal(new Set(q.options).size,q.options.length);
      assert.ok(q.sources.every(s=>s.url.startsWith('https://ru.wikipedia.org/')));
      if(q.mode==='image') assert.ok(supportedMedia(q.media));
    }
  }
});
test('Недостаток изображений приводит к явной ошибке генерации',()=>{
  assert.throws(()=>generateQuizzes({...snapshot.topics[0],entries:snapshot.topics[0].entries.map(e=>({...e,media:null}))}),/изображениями/);
});
test('Адаптация меняет выбор следующего вопроса без повторов',()=>{
  const a=initialAdaptation(); const b=updateAdaptation(a,false); const c=updateAdaptation(b,true);
  assert.equal(a.target,2); assert.equal(b.target,1); assert.equal(c.target,2);
  const d=updateAdaptation(updateAdaptation(c,true),true); assert.equal(d.target,3);
  const qs=[{id:'a',difficulty:1},{id:'b',difficulty:3}];
  assert.equal(chooseQuestion(qs,[],3).id,'b'); assert.equal(chooseQuestion(qs,['b'],3).id,'a');
  assert.equal(chooseQuestion(qs,['a','b'],2),null);
});
test('Редактор отклоняет неоднозначные варианты',()=>{
  const q={options:['a','b']};
  assert.throws(()=>validateEdit({prompt:'Вопрос для проверки',options:['a',' A '],correctIndex:0},q),/различаться/);
  assert.throws(()=>validateEdit({prompt:'Вопрос для проверки',options:['a','b'],correctIndex:2},q),/правильный/);
  assert.equal(validateEdit({prompt:'Вопрос для проверки',options:[' a ','b'],correctIndex:1},q).options[0],'a');
});
