'use strict';

const $ = id => document.getElementById(id);
const locations = (window.PLACES || []).map((place, id) => ({ ...place, id }));
const mobile = () => innerWidth <= 760;
let filter = 'all';
let selected = null;
const cats={arch:['Архитектура','#c3a7ff'],skate:['Скейтпарки','#ffad79'],park:['Парки','#85e3c1']};
const glyphs={arch:'<path d="M6 19h13M9 18l3-15 3 15m-3-11v11"/>',skate:'<path d="M2 12q1 3 4 3h10q3 0 5-4M7 18h1m7 0h1"/>',park:'<path d="m12 3-5 7h3l-5 6h14l-5-6h3zM12 16v4"/>'};
const icon=k=>'<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+glyphs[k]+'</svg>';

const tabs=[['all','Все'],['arch','Архитектура'],['skate','Скейтпарки'],['park','Парки']];
const normalizeSearch = value => value.toLocaleLowerCase('ru').replaceAll('ё','е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const searchText = new Map(locations.map(p => [p, normalizeSearch([p.name,p.address,p.desc].join(' '))]));
function matchingPlaces(){
 const words=normalizeSearch($('search').value).split(' ');
 return locations.filter(p=>(filter==='all'||p.cat===filter)&&words.every(word=>searchText.get(p).includes(word)));
}
function list(){
 const arr=matchingPlaces(), scroll=$('list').scrollTop;
 $('count').textContent=arr.length;
 if(!$('tabs').childElementCount){
   for(const [value,label] of tabs){
     const button=document.createElement('button');
     button.textContent=label;
     button.dataset.filter=value;
     button.onclick=()=>{filter=value;closeCard();list();draw()};
     $('tabs').append(button);
   }
 }
 for(const button of $('tabs').children){
   const active=button.dataset.filter===filter;
   button.classList.toggle('active',active);
   button.setAttribute('aria-pressed',String(active));
 }
 $('list').replaceChildren(...arr.map(p=>{
   const button=document.createElement('button');
   button.className='row'+(selected===p?' sel':'');
   button.innerHTML='<span class="glyph" style="--c:'+cats[p.cat][1]+'">'+icon(p.cat)+'</span><span><strong></strong><small></small></span>';
   button.querySelector('strong').textContent=p.name;
   button.querySelector('small').textContent=p.address||cats[p.cat][0];
   button.onclick=()=>choose(p);
   return button;
 }));
 if(!arr.length){
   const empty=document.createElement('p');
   empty.className='empty';
   empty.textContent='По вашему запросу ничего не найдено.';
   $('list').append(empty);
 }
 $('list').scrollTop=scroll;
}
function closeCard(){selected=null;$('detail').hidden=true}
function choose(p){
 selected=p;
 if(p.id===0) moveTo(lakhtaView);
 else moveTo({center:[p.lon,p.lat],zoom:15.5,pitch:map?.getPitch()||0,bearing:map?.getBearing()||0});
 if(mobile())fold(true);
 const d=$('detail');
 d.hidden=false;
 d.innerHTML='<button aria-label="Закрыть">×</button><small></small><h2></h2><p></p><div class="links"></div>';
 d.querySelector('button').onclick=()=>{closeCard();list();draw()};
 d.querySelector('small').textContent=p.address||cats[p.cat][0];
 d.querySelector('h2').textContent=p.name;
 d.querySelector('p').textContent=p.desc;
 const links=d.querySelector('.links');
 for(const [url,label] of [[p.source,'Подробнее о месте'],[p.yandex,'Яндекс Карты']]){
   if(!url)continue;
   const link=document.createElement('a');
   link.href=url;link.target='_blank';link.rel='noopener';link.textContent=label;
   links.append(link);
 }
 if(p.cat==='skate'){
   const model=window.PARK_MODELS[p.yandex?.match(/org\/(\d+)/)?.[1]];
   if(model){
     const button=document.createElement('button');
     button.type='button';
     button.className='openModel';
     button.textContent=model.historic?'Открыть архивную 3D-модель':'Открыть 3D-модель';
     button.onclick=()=>openParkModel(p,model);
     d.append(button);
   }else{
     const unavailable=document.createElement('p');
     unavailable.className='modelUnavailable';
     unavailable.textContent='Для 3D-модели пока не найдено достаточно снимков.';
     d.append(unavailable);
   }
 }
 list();draw();
}
$('search').addEventListener('input',()=>{closeCard();list();draw()});
function fold(closed){let box=document.querySelector('aside');box.classList.toggle('closed',closed);$('fold').setAttribute('aria-expanded',String(!closed))}
$('fold').onclick=()=>fold(!document.querySelector('aside').classList.contains('closed'));fold(mobile());

const map = createCityMap(
 readyMap => addCityLayers(readyMap, matchingPlaces(), selected),
 id => { if(locations[id]) choose(locations[id]); }
);
const padding = () => mobile()
 ? { left: 0, top: 0, right: 0, bottom: 0 }
 : { left: 290, top: 0, right: 24, bottom: 0 };
const motion = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1150;

function draw(){
 map?.getSource('places')?.setData(placeFeatures(matchingPlaces(), selected));
}
function moveTo(view){
 map?.flyTo({...view, padding:padding(), duration:motion()});
}
function clearSelection(){
 closeCard();
 list();
 draw();
}
$('zin').onclick=()=>map?.zoomIn();
$('zout').onclick=()=>map?.zoomOut();
$('compass').onclick=()=>map?.resetNorth();
$('center').onclick=()=>{clearSelection();moveTo(centerView)};
$('home').onclick=()=>{clearSelection();moveTo(lakhtaView)};
$('extent').onclick=()=>{
 clearSelection();
 map?.fitBounds(cityBounds,{
   padding: mobile() ? 28 : {left:310,right:65,top:55,bottom:55},
   pitch:0,bearing:0,duration:motion()
 });
};
$('mode').onclick=()=>map?.easeTo({pitch:map.getPitch()>5?0:61,duration:motion()});
$('info').onclick=()=>$('about').showModal();
if(map){
 map.jumpTo({padding:padding()});
 map.on('move',()=>{
   const in3D=map.getPitch()>5;
   $('mode').querySelector('span').textContent=in3D?'3D':'2D';
   $('mode').setAttribute('aria-pressed',String(in3D));
   $('compass').lastElementChild.style.transform='rotate('+(-map.getBearing())+'deg)';
 });
 window.addEventListener('resize',()=>map.jumpTo({padding:padding()}));
}
list();

const modelDialog=$('parkModel');
let modelSession=0;
let modelViewer;
modelDialog.addEventListener('close',()=>{
 modelSession++;
 modelViewer?.dispose();
 modelViewer=null;
});
$('parkModelControls').addEventListener('click',event=>{
 const button=event.target.closest('button');
 const view=button?.dataset.view;
 const direction=Number(button?.dataset.rotate);
 if(view) modelViewer?.view(view);
 if(direction) modelViewer?.rotate(direction);
});
async function openParkModel(place,model){
 const session=++modelSession;
 const stage=$('parkModelStage');
 const status=stage.querySelector('[role=status]');
 $('parkModelTitle').textContent=place.name;
 const note=$('parkModelNote');
 if(model.historic) note.textContent='Архивная реконструкция по фотографиям двора. Текущее расположение фигур не подтверждено.';
 else if(model.aerial) note.textContent='Схема по спутниковому снимку. Формы и высоты фигур оценены приблизительно.';
 else note.textContent='Приблизительная реконструкция по фотографиям. Размеры и расположение фигур оценены визуально.';
 $('parkModelSource').href=model.source||place.yandex.replace(/\/$/,'/gallery/');
 $('parkModelSource').textContent=model.aerial?'Источник спутникового снимка':model.historic?'Архивные фото':'Фото площадки';
 status.hidden=false;
 status.textContent='Загружаем 3D-модель…';
 modelDialog.showModal();
 try{
   const {showParkModel}=await import('./park-viewer.js?v=6');
   if(session!==modelSession) return;
   modelViewer=showParkModel(stage,model);
   status.hidden=true;
 }catch{
   if(session===modelSession) status.textContent='Не удалось открыть 3D-модель. Фотографии доступны по ссылке ниже.';
 }
}
