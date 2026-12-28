import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,unlink,rmdir} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {once} from 'node:events';

test('Полный цикл редактора, игрока и сохранения',async()=>{
  const dir=await mkdtemp(path.join(os.tmpdir(),'quiz-factory-test-'));
  let child;
  try {
    child=spawn(process.execPath,['server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,PORT:'0',QUIZ_DATA_DIR:dir},stdio:['ignore','pipe','pipe']});
    const base=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Сервер не запустился')),10000);
      child.stdout.on('data',d=>{const m=d.toString().match(/http:\/\/127\.0\.0\.1:(\d+)/);if(m){clearTimeout(timer);resolve(m[0]);}});
      child.once('error',reject);child.once('exit',code=>{if(code)reject(Error('Сервер завершился: '+code));});
    });
    const request=async(route,body)=>{
      const r=await fetch(base+'/api/'+route,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      return {status:r.status,data:await r.json()};
    };
    const initial=(await request('bootstrap')).data; assert.equal(initial.quizzes.length,0);
    const generated=(await request('generate',{topicId:'space'})).data; assert.equal(generated.created.length,5);
    const quiz=generated.quizzes[0], q=quiz.questions[0];
    const edit={questionId:q.id,prompt:'Проверенный вопрос редактора о планете',options:q.options,correctIndex:q.correctIndex};
    const edited=await request(`quizzes/${quiz.id}/edit`,edit); assert.equal(edited.status,200); assert.equal(edited.data.quizzes[0].questions[0].prompt,edit.prompt);
    assert.equal((await request(`quizzes/${quiz.id}/ready`,{confirmed:false})).status,400);
    const ready=await request(`quizzes/${quiz.id}/ready`,{confirmed:true});assert.equal(ready.data.quizzes[0].status,'ready');
    const started=(await request('play/start',{quizId:quiz.id})).data;
    assert.equal(started.question.prompt,edit.prompt); assert.equal(started.question.correctIndex,undefined);
    let view=started;
    while(view.question) {
      const original=quiz.questions.find(x=>x.id===view.question.id);
      const response=await request(`play/${view.id}/answer`,{questionId:view.question.id,optionIndex:original.correctIndex});
      assert.equal(response.status,200); assert.equal(response.data.correct,true);view=response.data.view;
    }
    assert.equal(view.score,4);
    const after=(await request('bootstrap')).data;assert.equal(after.adaptation.total,4);assert.equal(after.adaptation.target,3);assert.equal(after.results[0].score,4);
    const reset=(await request('adaptation/reset',{})).data;assert.equal(reset.adaptation.total,0);assert.equal(reset.adaptation.target,2);
    const saved=JSON.parse(await readFile(path.join(dir,'state.json'),'utf8'));assert.equal(saved.quizzes[0].questions[0].prompt,edit.prompt);assert.equal(saved.quizzes[0].status,'ready');
  } finally {
    if(child && child.exitCode===null){child.kill();await once(child,'exit');}
    try {await unlink(path.join(dir,'state.json'));} catch(e){if(e.code!=='ENOENT')throw e;}
    await rmdir(dir);
  }
});
