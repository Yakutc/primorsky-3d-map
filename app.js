'use strict';
const $=x=>document.getElementById(x), cv=$('scene'), ctx=cv.getContext('2d'), places=window.PLACES||[];
const cats={arch:['Архитектура','#c3a7ff'],skate:['Скейтпарки','#ffad79'],park:['Парки','#85e3c1']};
const glyphs={arch:'<path d="M6 19h13M9 18l3-15 3 15m-3-11v11"/>',skate:'<path d="M2 12q1 3 4 3h10q3 0 5-4M7 18h1m7 0h1"/>',park:'<path d="m12 3-5 7h3l-5 6h14l-5-6h3zM12 16v4"/>'};
const icon=k=>'<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+glyphs[k]+'</svg>';
const origin=[30.1779,59.9871],xy=p=>[(p[0]-origin[0])*55790,(origin[1]-p[1])*111320];
const locations=places.map(p=>({...p,pos:xy([p.lon,p.lat])}));
let tower=locations.find(p=>/лахта.?центр/i.test(p.name))||{pos:[0,0]}, geo, w,h,s,a=-.37,tilt=.60,zoom=1,cx=600,cy=-80,filter='all',selected=null,pins=[],queued=false;
const mobile=()=>innerWidth<=760,clamp=(n,l,r)=>Math.min(r,Math.max(l,n));
const at=(x,y,z=0)=>{let dx=x-cx,dy=y-cy;return [(mobile()?w*.50:w*.60)+(dx*Math.cos(a)-dy*Math.sin(a))*s,h*.54+(dx*Math.sin(a)+dy*Math.cos(a))*s*tilt-z*s*Math.sqrt(1-tilt*tilt)]};
function poly(points,fill,stroke,width=1,close=true){if(!points.length)return;ctx.beginPath();ctx.moveTo(...points[0]);for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);if(close)ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke()}}
function prep(obj){let points=(obj.points||[]).map(xy),xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);let bx=(Math.min(...xs)+Math.max(...xs))/2,by=(Math.min(...ys)+Math.max(...ys))/2;return {...obj,points,bx,by,r:Math.max(...xs)-Math.min(...xs)+Math.max(...ys)-Math.min(...ys)}}
function visible(f){const [x,y]=at(f.bx,f.by),r=f.r*s+80;return x+r>0&&x-r<w&&y+r>0&&y-r<h}
function surface(f,fill,st,lw,close=true){if(visible(f))poly(f.points.map(p=>at(...p)),fill,st,lw,close)}
function towerModel(){let [x,y]=tower.pos;
 const levels=[[0,76],[65,78],[220,66],[335,44],[408,19],[462,.9]];
 let rings=levels.map(([z,r],k)=>Array.from({length:10},(_,i)=>{let ang=i*Math.PI/5+k*.125;return [x+r*Math.cos(ang),y+r*Math.sin(ang),z*2.55]}));
 for(let k=0;k<rings.length-1;k++){let faces=[];for(let i=0;i<10;i++){let j=(i+1)%10;let raw=[rings[k][i],rings[k][j],rings[k+1][j],rings[k+1][i]];faces.push({i,d:at((raw[0][0]+raw[1][0])/2,(raw[0][1]+raw[1][1])/2)[1],ps:raw.map(p=>at(...p))})}
 faces.sort((u,v)=>u.d-v.d).forEach(({i,ps})=>{poly(ps,['#7673a6','#aba4d9','#d7d1f5','#9993c6','#817db5','#52557b','#696996','#4b4b70','#a6a1d4','#d9d0ff'][i], '#cac0f0',.48);if(k<4){for(let j=1;j<8;j++){let t=j/8;poly([[ps[0][0]*(1-t)+ps[3][0]*t,ps[0][1]*(1-t)+ps[3][1]*t],[ps[1][0]*(1-t)+ps[2][0]*t,ps[1][1]*(1-t)+ps[2][1]*t]],null,'#3e406c60',.6,false)}}})}}
function frame(){queued=false;w=cv.clientWidth;h=cv.clientHeight;const ratio=Math.min(devicePixelRatio||1,2);if(cv.width!==Math.round(w*ratio)||cv.height!==Math.round(h*ratio)){cv.width=Math.round(w*ratio);cv.height=Math.round(h*ratio)}ctx.setTransform(ratio,0,0,ratio,0,0);s=zoom*(mobile()?w/3100:w/6650);ctx.fillStyle='#172b3d';ctx.fillRect(0,0,w,h);
 if(!geo)return;
 const grid=500;const rad=Math.hypot(w,h)/s/tilt*1.5;for(let k=Math.floor((cx-rad)/grid)*grid;k<cx+rad;k+=grid)poly([at(k,cy-rad),at(k,cy+rad)],null,'#30485b65',.65,false);for(let k=Math.floor((cy-rad)/grid)*grid;k<cy+rad;k+=grid)poly([at(cx-rad,k),at(cx+rad,k)],null,'#30485b65',.65,false);
 poly(geo.boundary.map(p=>at(...p)),'#333746','#9289ac',1.2);
 for(let f of geo.water)surface(f,'#20384c','#456073',.75);for(let f of geo.parks)surface(f,'#29423f','#3d5c53',.7);
 for(let f of geo.roads){let main=/motorway|trunk|primary|secondary|major/.test(f.kind);surface(f,null,main?'#837c91':'#545564',main?clamp(s*12,1,5):clamp(s*4,.5,2.3),false)}
 const buildings=geo.buildings.filter(visible).sort((u,v)=>(u.bx-v.bx)*Math.sin(a)+(u.by-v.by)*Math.cos(a));let towerDrawn=false;
 for(let b of buildings){if(!towerDrawn&&at(b.bx,b.by)[1]>at(...tower.pos)[1]){towerModel();towerDrawn=true}
 if(Math.hypot(b.bx-tower.pos[0],b.by-tower.pos[1])<85)continue;
 let ht=clamp(Number(b.h)||10,3,130)*1.55;let base=b.points.map(p=>at(...p)),top=b.points.map(p=>at(...p,ht));if(tilt<.98)for(let i=0,j=base.length-1;i<base.length;j=i++){if(top[j][0]>top[i][0])poly([base[j],base[i],top[i],top[j]],'#494858',null);else poly([base[j],base[i],top[i],top[j]],'#363744',null)}poly(top,'#666575','#888496',.55)}
 if(!towerDrawn)towerModel();
 const sea=at(...xy([30.172,59.979]));ctx.textAlign='center';ctx.font='italic 17px Georgia';ctx.fillStyle='#a0baca';ctx.fillText('Невская губа',...sea);ctx.textAlign='left';
 pins=[];let occupied=[];const order=locations.filter(p=>filter==='all'||p.cat===filter).sort((u,v)=>Number(v===selected||v===tower)-Number(u===selected||u===tower));
 for(const p of order){let [x,y]=at(...p.pos,p===tower?462*2.55:0);if(x<0||x>w||y<0||y>h)continue;let c=cats[p.cat][1];ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,4,0,7);ctx.fill();let tx=x+12,ty=y-25;ctx.font='600 13px Inter,Arial,sans-serif';let label=p.name,tw=ctx.measureText(label).width+19;if(tx+tw>w-6)tx=x-tw-10;let box=[tx,ty-11,tw,25],show=occupied.every(b=>box[0]+tw<b[0]||b[0]+b[2]<tx||box[1]+25<b[1]||b[1]+b[3]<box[1]);if(show){occupied.push(box);poly([[x,y],[x,ty+3],[tx+(tx<x?tw:0),ty+3]],null,c,1,false);ctx.beginPath();ctx.roundRect(...box,7);ctx.fillStyle='#202330f5';ctx.fill();ctx.strokeStyle=c;ctx.lineWidth=.85;ctx.stroke();ctx.fillStyle='#f5f2fa';ctx.fillText(label,tx+9,ty+6);pins.push({p,box})}pins.push({p,box:[x-9,y-9,18,18]})}
 $('compass').lastElementChild.style.transform='rotate('+a+'rad)';let n=[50,100,200,500,1000,2000,5000].find(v=>v*s>=42)||5000;$('scale').style.width=n*s+'px';$('scale').textContent=n<1000?n+' м':n/1000+' км'}
function draw(){if(!queued){queued=true;requestAnimationFrame(frame)}}
const tabs=[['all','Все'],['arch','Архитектура'],['skate','Скейтпарки'],['park','Парки']];
function list(){let arr=locations.filter(p=>filter==='all'||p.cat===filter);$('count').textContent=arr.length;$('tabs').replaceChildren(...tabs.map(([v,label])=>{let b=document.createElement('button');b.textContent=label;b.className=v===filter?'active':'';b.onclick=()=>{filter=v;closeCard();list();draw()};return b}));$('list').replaceChildren(...arr.map(p=>{let b=document.createElement('button');b.className='row'+(selected===p?' sel':'');b.innerHTML='<span class="glyph" style="--c:'+cats[p.cat][1]+'">'+icon(p.cat)+'</span><span><strong></strong><small>'+cats[p.cat][0]+'</small></span>';b.querySelector('strong').textContent=p.name;b.onclick=()=>choose(p);return b}))}
function closeCard(){selected=null;$('detail').hidden=true}
function choose(p){selected=p;cx=p.pos[0];cy=p.pos[1];zoom=p===tower?1.12:1.35;if(mobile())fold(true);const d=$('detail');d.hidden=false;d.innerHTML='<button aria-label="Закрыть">×</button><small></small><h2></h2><p></p><a target="_blank" rel="noopener">Подробнее о месте</a>';d.querySelector('button').onclick=()=>{closeCard();list();draw()};d.querySelector('small').textContent=cats[p.cat][0];d.querySelector('h2').textContent=p.name;d.querySelector('p').textContent=p.desc;d.querySelector('a').href=p.source;list();draw()}
function fold(closed){let box=document.querySelector('aside');box.classList.toggle('closed',closed);$('fold').setAttribute('aria-expanded',String(!closed))}
$('fold').onclick=()=>fold(!document.querySelector('aside').classList.contains('closed'));fold(mobile());
function scale(v){zoom=clamp(zoom*v,.055,6);draw()}
function pan(dx,dy){let ux=dx/s,uy=dy/(s*tilt);cx-=ux*Math.cos(a)+uy*Math.sin(a);cy-= -ux*Math.sin(a)+uy*Math.cos(a)}
let pts=new Map(),start,dragged=false;
cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);pts.set(e.pointerId,[e.clientX,e.clientY]);if(pts.size===1){start=[e.clientX,e.clientY];dragged=false}else dragged=true};
cv.onpointermove=e=>{if(!pts.has(e.pointerId))return;let old=pts.get(e.pointerId),next=[e.clientX,e.clientY],dx=next[0]-old[0],dy=next[1]-old[1];if(Math.hypot(next[0]-start[0],next[1]-start[1])>3)dragged=true;if(pts.size===2){let other=[...pts.entries()].find(([id])=>id!==e.pointerId)[1],d1=Math.hypot(old[0]-other[0],old[1]-other[1]),d2=Math.hypot(next[0]-other[0],next[1]-other[1]);if(d1>3)scale(d2/d1);pan(dx/2,dy/2)}else if(e.shiftKey||e.buttons===2||tilt===1)pan(dx,dy);else{a+=dx*.006;tilt=clamp(tilt+dy*.002,.28,.94)}pts.set(e.pointerId,next);draw()};
cv.onpointerup=e=>{pts.delete(e.pointerId);if(!dragged){let r=cv.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,pin=pins.find(({box:[l,t,w,h]})=>x>=l&&x<=l+w&&y>=t&&y<=t+h);if(pin)choose(pin.p)}};cv.onpointercancel=e=>pts.delete(e.pointerId);cv.oncontextmenu=e=>e.preventDefault();cv.addEventListener('wheel',e=>{e.preventDefault();scale(Math.exp(-clamp(e.deltaY,-160,160)*.002))},{passive:false});
$('zin').onclick=()=>scale(1.4);$('zout').onclick=()=>scale(1/1.4);$('compass').onclick=()=>{a=0;draw()};$('home').onclick=()=>{cx=mobile()?0:600;cy=-80;zoom=1;a=-.37;tilt=.6;$('mode').querySelector('span').textContent='3D';filter='all';closeCard();list();draw()};$('mode').onclick=()=>{tilt=tilt===1?.6:1;$('mode').querySelector('span').textContent=tilt===1?'2D':'3D';draw()};
cv.onkeydown=e=>{let k=e.key.toLowerCase();if(!['q','e','+','=','-','arrowleft','arrowup','arrowright','arrowdown'].includes(k))return;e.preventDefault();if(k==='q')a-=.15;else if(k==='e')a+=.15;else if(k==='-'||k==='+'||k==='=')scale(k==='-'?.8:1.25);else pan(k==='arrowleft'?65:k==='arrowright'?-65:0,k==='arrowup'?65:k==='arrowdown'?-65:0);draw()};
$('info').onclick=()=>$('about').showModal();if(mobile())cx=0;
list();window.addEventListener('resize',draw);fetch('geo.json').then(r=>r.json()).then(data=>{geo={boundary:data.boundary.map(xy)};for(let key of ['parks','roads','buildings','water'])geo[key]=(data[key]||[]).map(prep);$('attrib').textContent=data.source;draw()}).catch(()=>{$('attrib').textContent='Не удалось загрузить геоданные. Обновите страницу.';$('about').showModal()});draw();

$('extent').onclick=()=>{if(!geo)return;let xs=geo.boundary.map(p=>p[0]),ys=geo.boundary.map(p=>p[1]);let xmin=Math.min(...xs),xmax=Math.max(...xs),ymin=Math.min(...ys),ymax=Math.max(...ys);a=0;tilt=.78;cx=(xmin+xmax)/2;cy=(ymin+ymax)/2;let usable=mobile()?w*.9:Math.max(200,w*.71-40);zoom=Math.min(usable/(xmax-xmin),h*.78/((ymax-ymin)*tilt))/(mobile()?w/3100:w/6650);$('mode').querySelector('span').textContent='3D';closeCard();list();draw()};
