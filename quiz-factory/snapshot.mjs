import { catalog } from './data/catalog.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const root = new URL('./', import.meta.url);
const headers = { 'User-Agent': 'QuizFactoryPrototype/1.0 (educational prototype)' };
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
export async function getJSON(url) {
  for (let attempt = 0; attempt < 5; attempt++) {
    await wait(350);
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
    if (r.ok) return r.json();
    if (r.status !== 429 && r.status < 500) throw new Error(`HTTP ${r.status}: ${url}`);
    if(attempt<4) await wait(2000 * 2**attempt);
  }
  throw new Error('Wikimedia временно ограничила запросы. Попробуйте позже.');
}
export async function getImage(url) {
  for(let attempt=0;attempt<4;attempt++) {
    const r=await fetch(url,{headers,signal:AbortSignal.timeout(20000)});
    if(r.ok) return r;
    if(r.status!==429 && r.status<500) throw new Error('HTTP '+r.status);
    await wait(1200*(attempt+1));
  }
  throw new Error('Изображение временно недоступно');
}
export function wikiURL(titles) {
  const u = new URL('https://ru.wikipedia.org/w/api.php');
  u.search = new URLSearchParams({action:'query', prop:'extracts|pageimages|info', titles:titles.join('|'), redirects:'1', explaintext:'1', exintro:'1', piprop:'thumbnail|name', pithumbsize:'800', inprop:'url', format:'json', formatversion:'2'});
  return u.href;
}
export function dateKey(date) { return date.toISOString().slice(0,10).replaceAll('-','/'); }
export async function getTrending(date) {
  const url=`https://wikimedia.org/api/rest_v1/metrics/pageviews/top/ru.wikipedia.org/all-access/${dateKey(date)}`;
  const d=await getJSON(url);
  return (d.items?.[0]?.articles??[]).filter(a=>/^[А-ЯЁA-Z]/.test(a.article)&&!a.article.includes(':')&&!/^(Заглавная_страница|Список_|\d)/.test(a.article))
    .slice(0,6).map(a=>({title:a.article.replaceAll('_',' '),views:a.views,rank:a.rank,date:date.toISOString().slice(0,10),
      url:'https://ru.wikipedia.org/wiki/'+encodeURIComponent(a.article),metricUrl:url}));
}
export async function popularity(pages, date) {
  const day = date.toISOString().slice(0,10).replaceAll('-','');
  const result = {};
  for (const page of pages) {
    const url=`https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/ru.wikipedia.org/all-access/all-agents/${encodeURIComponent(page.replaceAll(' ','_'))}/daily/${day}/${day}`;
    const data=await getJSON(url);
    result[page]={views:data.items?.[0]?.views ?? 0,date:date.toISOString().slice(0,10),url};
  }
  return result;
}
async function main() {
  await mkdir(new URL('public/media/', root), {recursive:true});
  const date = process.env.SNAPSHOT_DATE ? new Date(process.env.SNAPSHOT_DATE+'T00:00:00Z') : new Date(Date.now()-3*86400000);
  const stats = await popularity(catalog.map(t=>t.page), date);
  const result = [];
  for (const topic of catalog) {
    console.log('Тема', topic.title);
    const titles = [topic.page, ...topic.entries.map(e=>e[2] ?? e[0])];
    const data = await getJSON(wikiURL(titles));
    const aliases = new Map([...(data.query?.normalized ?? []), ...(data.query?.redirects ?? [])].map(x=>[x.from,x.to]));
    const find = title => { let t=title; for(let i=0;i<5 && aliases.has(t);i++) t=aliases.get(t); return data.query.pages.find(p=>p.title===t && !p.missing); };
    const primary = find(topic.page);
    const entries = [];
    const files = data.query.pages.filter(p=>p.pageimage).map(p=>'File:'+p.pageimage);
    let mediaInfo = {};
    if (files.length) {
      try {
        const u=new URL('https://commons.wikimedia.org/w/api.php');
        u.search=new URLSearchParams({action:'query',prop:'imageinfo',titles:files.join('|'),iiprop:'url|extmetadata',format:'json',formatversion:'2'});
        const m=await getJSON(u.href);
        for(const p of m.query.pages) if(p.imageinfo?.[0]) mediaInfo[p.title.replaceAll('_',' ')] = p.imageinfo[0];
      } catch(e) { console.log('Commons:',e.message); }
    }
    for (const [title, clue, sourceTitle] of topic.entries) {
      const p=find(sourceTitle ?? title);
      if(!p) { console.log('Нет статьи',title); continue; }
      let media=null;
      const info=mediaInfo[('File:'+p.pageimage).replaceAll('_',' ')];
      const license=info?.extmetadata?.LicenseShortName?.value ?? '';
      if(p.thumbnail?.source && info && /^(Public domain|CC0|CC BY(?:-SA)? [\d.]+)$/i.test(license)) {
        try {
          const r=await getImage(p.thumbnail.source);
          const type=r.headers.get('content-type') ?? '';
          const ext=type.includes('png')?'png':type.includes('webp')?'webp':'jpg';
          const name=topic.id+'-'+entries.length+'.'+ext;
          await writeFile(new URL('public/media/'+name,root),Buffer.from(await r.arrayBuffer()));
          const meta=info.extmetadata ?? {};
          const clean=s=>(s??'').replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&quot;/g,'"').slice(0,400);
          media={src:'/media/'+name, url:info.descriptionurl, license:clean(meta.LicenseShortName?.value), author:clean(meta.Artist?.value)};
        } catch(e) { console.log('Изображение',title,e.message); }
      }
      entries.push({title,clue,source:{title:p.title,url:p.fullurl,extract:p.extract?.slice(0,1600) ?? ''},media});
    }
    result.push({...topic, entries, source:{title:primary?.title,url:primary?.fullurl,extract:primary?.extract?.slice(0,900) ?? ''}, popularity:stats[topic.page] ?? null});
  }
  const trends=await getTrending(date);
  await writeFile(new URL('data/snapshot.json',root),JSON.stringify({capturedAt:new Date().toISOString(),metricDate:date.toISOString().slice(0,10),topics:result,trends},null,2));
  console.log('Снимок сохранён');
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main();
