import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {getJSON,getImage} from './snapshot.mjs';
function api(params) {
  const u=new URL('https://ru.wikipedia.org/w/api.php');
  u.search=new URLSearchParams({action:'query',format:'json',formatversion:'2',...params}); return u.href;
}
const allowed=/^(Public domain|CC0|CC BY(?:-SA)? [\d.]+)$/i;
const clean=s=>(s??'').replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&quot;/g,'"').slice(0,400);

// Новый материал всегда поступает в черновик. Редактор проверяет связи и формулировки.
export async function prepareTopic(item, mediaDir) {
  const main=await getJSON(api({prop:'links|extracts|info',titles:item.title,plnamespace:'0',pllimit:'500',exintro:'1',explaintext:'1',inprop:'url',redirects:'1'}));
  const page=main.query?.pages?.[0];
  if(!page || page.missing) throw new Error('Статья темы недоступна.');
  const candidates=(page.links??[]).map(x=>x.title).filter(t=>t!==page.title && t.length>2 && t.length<75 && !/[:/]/.test(t)).slice(0,150);
  const pages=[];
  for(let i=0;i<candidates.length;i+=25) {
    const d=await getJSON(api({prop:'description|extracts|pageimages|info|pageprops',titles:candidates.slice(i,i+25).join('|'),exintro:'1',explaintext:'1',piprop:'name|thumbnail',pithumbsize:'800',inprop:'url',redirects:'1'}));
    pages.push(...(d.query?.pages??[]));
  }
  const words=page.title.split(' (')[0].toLowerCase().match(/[а-яёa-z]{4,}/g)??[];
  const stems=words.map(w=>w.slice(0,Math.max(4,w.length-2)));
  const related=p=>{const text=(p.title+' '+p.description+' '+p.extract).toLowerCase();return stems.every(w=>text.includes(w));};
  const seen=new Set();
  const usable=pages.filter(p=>{
    if(p.missing || seen.has(p.title) || !p.description || p.description.length<15 || p.description.length>180 || !p.extract ||
      p.description.toLowerCase().includes(p.title.toLowerCase()) || /[\n]/.test(p.description) || !related(p)) return false;
    seen.add(p.title);return true;
  });
  const files=usable.filter(p=>p.pageimage&&p.thumbnail).map(p=>'File:'+p.pageimage);
  const infos=new Map();
  for(let i=0;i<files.length;i+=40) {
    const u=new URL('https://commons.wikimedia.org/w/api.php');
    u.search=new URLSearchParams({action:'query',prop:'imageinfo',titles:files.slice(i,i+40).join('|'),iiprop:'url|extmetadata',format:'json',formatversion:'2'});
    const d=await getJSON(u.href);
    for(const f of d.query?.pages??[]) if(f.imageinfo?.[0]) infos.set(f.title.replaceAll('_',' '),f.imageinfo[0]);
  }
  const id='wiki-'+createHash('sha256').update(item.title).digest('hex').slice(0,12);
  const withMedia=usable.filter(p=>allowed.test(infos.get(('File:'+p.pageimage).replaceAll('_',' '))?.extmetadata?.LicenseShortName?.value??''));
  if(withMedia.length<4) throw new Error('Для этой темы найдено меньше четырёх связанных статей с открытыми изображениями. Выберите другую тему.');
  await mkdir(mediaDir,{recursive:true});
  const entries=[];
  for(const p of withMedia.slice(0,8)) {
    const info=infos.get(('File:'+p.pageimage).replaceAll('_',' ')), meta=info.extmetadata;
    const r=await getImage(p.thumbnail.source);
    const ext=(r.headers.get('content-type')??'').includes('png')?'png':'jpg';
    const name=`${id}-${entries.length}.${ext}`;
    await writeFile(path.join(mediaDir,name),Buffer.from(await r.arrayBuffer()));
    const itemId=p.pageprops?.wikibase_item;
    entries.push({title:p.title,clue:`Краткое описание — «${p.description}».`,source:{title:p.title,url:p.fullurl,via:page.fullurl,description:p.description,
      descriptionUrl:/^Q\d+$/.test(itemId??'')?'https://www.wikidata.org/wiki/'+itemId:null,extract:p.extract.slice(0,1600)},
      media:{src:'/cached-media/'+name,url:info.descriptionurl,license:clean(meta.LicenseShortName?.value),author:clean(meta.Artist?.value)||'Автор указан на странице файла'}});
  }
  return {id,title:item.title,page:page.title,art:'discovery',description:'Материалы связанных статей русской Википедии. Проверьте вопросы перед публикацией.',
    entries,source:{title:page.title,url:page.fullurl,extract:page.extract?.slice(0,900)??''},
    popularity:{views:item.views,date:item.date,url:item.metricUrl},discovered:true};
}
