const byAhn=new Map(DATA.ancestors.map(t=>[t.ahnentafel,t])),byId=new Map(DATA.ancestors.map(t=>[t.id,t]));
const $=id=>document.getElementById(id), people=DATA.ancestors, stats=DATA.stats;
const tree=$('tree'), canvas=$('canvas'), root=tree.querySelector('.root'), detail=$('detail');
const grade=t=>t.status==='living'?'private':t.confidence;
const levels={high:'High',medium:'Probable',low:'Tentative',private:'Private'};
const titles=Array.from({length:stats.maxGeneration+1},(_,g)=>['','Starting person','Parents','Grandparents','Great-grandparents'][g]??((g-3)+'× great-grandparents'));
const firstSide=t=>t.ahnentafel===1?null:t.ahnentafel.toString(2).slice(0,2)==='10'?'2':'3';
const fold=s=>String(s).toLowerCase().replace(/ł/g,'l').normalize('NFD').replace(/\p{M}/gu,'');
const memo=new Map(people.map(t=>[t.id,fold([t.title,t.dates,t.summary,t.relation,t.aliases,...t.locations,t.places||''].map(s=>s||'').join(' '))]));
const wide=()=>window.innerWidth>1070;
let mode='graph',scale=1, depth=4, closed=new Set(), selected=null, preview=[], ix=0, autoSize=true, rest=[0,0];
const content=(el,html)=>{el.innerHTML=html};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function link(url,label){return '<a href="'+esc(url)+'" target="_blank" rel="noopener">'+esc(label)+'</a>'}
function row(id){return tree.querySelector('[data-id="'+id+'"] > .row')}
function place(el){
 const r=el.getBoundingClientRect(),f=scale*el.offsetWidth/r.width,k=Math.abs(f-1)>.02?f:1;
 return {left:r.left*k,right:r.right*k,top:r.top*k,bottom:r.bottom*k};
}
function center(id,always=false){
 const el=row(id);if(!el)return;
 const a=place(el),b=tree.getBoundingClientRect();
 let right=b.right;
 if(!wide()&&!detail.hidden&&window.innerWidth>640)right=detail.getBoundingClientRect().left;
 if(always||a.left<b.left+10||a.right>right-10||a.top<b.top+8||a.bottom>b.bottom-10){
  tree.scrollBy((a.left+a.right-b.left-right)/2,(a.top+a.bottom-b.top-b.bottom)/2);
 }
}
$('meta').innerHTML=['<b>'+stats.distinctPeople+'</b> people',stats.totalNodes>stats.distinctPeople?'<b>'+stats.totalNodes+'</b> positions':'','<b>'+stats.maxGeneration+'</b> generations',stats.places?'<b>'+stats.places+'</b> places':''].filter(Boolean).map(x=>'<span>'+x+'</span>').join('');
for(let d=2;d<=stats.maxGeneration;d++){
 const opt=document.createElement('option');opt.value=d;opt.textContent=d===stats.maxGeneration?'All '+d+' generations':d+' generations';$('depth').add(opt)
}
$('depth').value=depth;
const pageIcon='<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="1" width="11" height="14" rx="1.5"/><path d="M4 5h7m-7 3h7m-7 3h4"/></svg>';
function buildBranch(n){
 const t=byAhn.get(n);if(!t||n<4&&n>1&&$('side').value&&n!==+$('side').value)return '';
 const has=t.parentIds.length>0, open=has&&!closed.has(n);
 const kids=open?'<ul class="branch" data-parent="'+t.id+'">'+buildBranch(n*2)+buildBranch(n*2+1)+'</ul>':'';
 const num=t.citations?.length||0, klass=grade(t);
 const level=n<4?'Private':klass==='high'?(n<8?t.relation:'High confidence'):levels[klass]+' link';
 const count=num?'<span class="count" title="'+num+' references">'+pageIcon+num+'</span>':'';
 const button=has?'<button class="tog" aria-expanded="'+open+'" title="'+(open?'Hide':'Show')+' parents of '+esc(t.title)+'" aria-label="'+(open?'Hide':'Show')+' parents of '+esc(t.title)+'">'+(open?'−':'+')+'</button>':'';
 const cross=t.also?.length?'<span class="twopaths" title="Also appears at '+t.also.join(', ')+'">'+(t.also.length+1)+' paths</span>':'';
 const year=t.dates||(n===1?'You':t.relation);
 const cls=(t.id===selected?' active':'')+(filtered()?(preview.includes(t.id)?(preview[ix]===t.id?' hit':''):' dim'):'');
 return '<li class="node" data-id="'+t.id+'" data-gen="'+t.generation+'" data-conf="'+klass+'"><div class="row'+cls+'">'+
 '<div class="info" tabindex="0" role="button" aria-label="'+esc(t.title+', '+t.relation+', '+year+', '+levels[klass])+'"><span class="topline"><span class="ahn">'+t.id+'</span>'+esc(level)+cross+'</span>'+
 '<span class="name'+(t.title.length>24?' long':'')+'">'+esc(t.title)+'</span><span class="bottomline">'+esc(year)+count+'</span></div>'+button+'</div>'+kids+'</li>';
}
function repaint(){
 content(root,buildBranch(1));
 const deepest=Math.max(...Array.from(root.querySelectorAll('.node')).map(el=>Number(el.dataset.gen)));
 content($('columns'),Array.from({length:deepest},(_,i)=>'<span><b>'+String(i+1).padStart(2,'0')+'</b>'+titles[i+1]+'</span>').join(''));
}
function setScale(value){
 scale=mode==='graph'?Math.max(.35,Math.min(value,1.75)):1;
 canvas.style.zoom=scale;$('scale').textContent=Math.round(scale*100)+'%';
}
function home(){
 tree.scrollTo(0,0);center('A-1');
 if(selected)center(selected);else if(filtered()&&preview.length)center(preview[ix]);
 rest=[tree.scrollLeft,tree.scrollTop];
}
function fit(all=false){
 if(mode==='outline'){setScale(1);return}
 const width=canvas.offsetWidth;
 const height=canvas.offsetHeight;
 const min=all?.35:window.innerWidth<560?.81:.72;
 const h=height>0?(tree.clientHeight-50)/height:1;
 const w=width>0?(tree.clientWidth-55)/width:1;
 setScale(Math.max(min,Math.min(1,w,all||depth>4?1:h)));
 autoSize=true;home();
}
function zoom(f){autoSize=false;const old=scale,x=tree.scrollLeft+tree.clientWidth/2,y=tree.scrollTop+tree.clientHeight/2;setScale(old*f);tree.scrollTo(x*scale/old-tree.clientWidth/2,y*scale/old-tree.clientHeight/2)}
function trim(d){depth=d;closed=new Set(people.filter(t=>t.generation>=depth).map(t=>t.ahnentafel));$('depth').value=d}
function unveil(t){if(!t)return;for(let i=t.ahnentafel>>1;i>0;i>>=1)closed.delete(i)}
function onRoot(){
 closeDetail(false);$('q').value=$('side').value=$('st').value='';preview=[];ix=0;$('searchinfo').hidden=true;
 trim(4);repaint();fit();
}
function toggle(id){
 const n=byId.get(id).ahnentafel;
 const a=place(row(id));
 if(closed.has(n))closed.delete(n);else closed.add(n);
 repaint();
 const b=place(row(id));tree.scrollBy(b.left-a.left,b.top-a.top);
 if(!row(selected))closeDetail(false);
 row(id).querySelector('.tog')?.focus({preventScroll:true});
}
function findMatches(){
 const st=$('st').value,side=$('side').value,q=fold($('q').value.trim());
 return people.filter(t=>{
  if(side&&t.ahnentafel>1&&firstSide(t)!==side)return false;
  if(st&&st!=='shared'&&(st==='living'||st==='cold'||st==='partial'?t.status!==st:grade(t)!==st))return false;
  if(st==='shared'&&!t.also?.length)return false;
  if(!q)return true;
  if(/^a[- ]?\d+$/i.test(q)||/^\d{1,3}$/.test(q))return +q.replace(/\D/g,'')===t.ahnentafel;
  return q.split(/\s+/).every(token=>memo.get(t.id).includes(token));
 }).sort((a,b)=>Number(fold(b.title).includes(q))-Number(fold(a.title).includes(q))).map(t=>t.id);
}
function filtered(){return Boolean($('q').value.trim()||$('st').value)}
function refresh(step=0){
 if(!step){preview=findMatches();ix=0;trim(depth);closeDetail(false)}
 else if(preview.length)ix=(ix+step+preview.length)%preview.length;
 $('searchinfo').hidden=!filtered();$('matches').textContent=preview.length?(ix+1)+' of '+preview.length+' '+(preview.length===1?'match':'matches'):'No matches';
 for(const id of ['back','next','openmatch'])$(id).hidden=preview.length===0;
 if(filtered())for(const id of preview)unveil(byId.get(id));
 repaint();if(filtered()&&preview.length)center(preview[ix],true);else fit();
}
function relLink(id){
 const t=byId.get(id);
 if(!t)return '';
 const desc=t.id===byId.get(selected)?.childId?'Child':t.ahnentafel%2===0?'Father':'Mother';
 return '<div class="rel"><span>'+desc+'</span><a class="rel-link" href="#'+t.id+'">'+esc(t.title)+'</a><b>'+t.id+'</b></div>';
}
function sec(title,body){return body?'<section class="sec"><h3>'+title+'</h3>'+body+'</section>':''}
function closeDetail(returnFocus=true){
 if(selected&&returnFocus)row(selected)?.querySelector('.info').focus({preventScroll:true});
 if(selected)row(selected)?.classList.remove('active');
 selected=null;detail.hidden=true;detail.innerHTML='';
 if(location.hash)try{history.replaceState(null,'',location.pathname+location.search)}catch{}
}

function show(id,focus=true){
 const t=byId.get(id);if(!t)return;
 if($('side').value&&t.ahnentafel!==1&&firstSide(t)!==$('side').value)$('side').value='';
 selected=id;
 if(filtered()&&preview.includes(id)){
   ix=preview.indexOf(id);$('matches').textContent=(ix+1)+' of '+preview.length+' '+(preview.length===1?'match':'matches');
 }
 unveil(t);repaint();detail.hidden=false;
 const klass=grade(t),has=t.parentIds.length>0;
 const proof=klass==='private'?'Private':klass==='high'?'High confidence':levels[klass]+' link';
 const citations=t.citations.map(s=>'<li><small>'+esc(s.type)+'</small>'+(s.url?link(s.url,s.label+' ↗'):esc(s.label))+'</li>').join('');
 const alternate=(t.also||[]).map(j=>{
  const a=byId.get(j),k=a.path.findIndex((v,i)=>v!==t.path[i]),via=byId.get(a.path[k]||a.childId);
  return '<div class="rel"><span>'+j+'</span><a class="rel-link" href="#'+j+'">Through '+esc(via.title)+'</a></div>';
 }).join('');

 const lineage=t.path.length?'<div class="sec"><h3>Path through the tree</h3><div class="path">'+t.path.map(j=>'<a class="rel-link" href="#'+j+'">'+esc(byId.get(j).title)+'</a>').join(' → ')+'</div></div>':'';
 const parents=[0,1].map(k=>{const p=byAhn.get(2*t.ahnentafel+k);
 return p?relLink(p.id):'<div class="rel"><span>'+(k?'Mother':'Father')+'</span>Unidentified</div>'}).join('');
 const main='<div class="detailtop"><span class="label">'+t.id+' &nbsp; · &nbsp; '+esc(t.relation)+'</span><button id="close" aria-label="Close details">×</button></div>'+
 '<h2>'+esc(t.title)+'</h2><div class="years">'+esc(t.dates||'Private entry')+'<span class="badge '+klass+'">'+proof+'</span></div><p class="prose">'+esc(t.summary)+'</p>'+
 (t.locations.length?'<a class="readprofile" href="map.html?person='+t.id+'">View '+t.locations.length+(t.locations.length===1?' place':' places')+' on the map →</a>':'')+
 (t.status!=='living'?'<a class="readprofile" href="library.html?person='+t.id+'">See references in the library →</a>':'')+
 (t.status!=='living'&&firstSide(t)?'<a class="readprofile" href="'+(firstSide(t)==='2'?'paternal':'maternal')+'.html#'+t.id.toLowerCase()+'">Read the full profile →</a>':'')+
 sec('Other paths to this person',alternate)+sec('Family connections',parents+relLink(t.childId))+
 (t.warmingEvidenceNeeded?sec(!has?'Where this line stops':'What to check next',esc(t.warmingEvidenceNeeded)):'')+
 (citations?sec('Selected references','<ul class="cites">'+citations+'</ul>'):'')+
lineage;
 content(detail,main);detail.scrollTop=0;center(id);
 if(focus)$('close').focus({preventScroll:true});
 try{history.replaceState(null,'','#'+id)}catch{}
}
function handleHash(){const id=location.hash.slice(1);if(byId.has(id))show(id,false)}
function take(el){
 const li=el.closest('.node');if(!li)return;
 if(el.closest('.tog'))toggle(li.dataset.id);else if(el.closest('.row'))show(li.dataset.id);
}
tree.addEventListener('click',e=>take(e.target));
tree.addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)&&e.target.matches('.info')){e.preventDefault();take(e.target)}});
detail.addEventListener('click',e=>{
 if(e.target.closest('#close')){closeDetail();return}
 const link=e.target.closest('.rel-link');
 if(link){e.preventDefault();show(link.hash.slice(1));return}

});
$('side').onchange=$('st').onchange=()=>refresh();
$('q').oninput=()=>refresh();$('q').onkeydown=e=>{if(e.key==='Enter'&&preview.length){e.preventDefault();show(preview[ix])}};
$('back').onclick=()=>refresh(-1);$('next').onclick=()=>refresh(1);$('openmatch').onclick=()=>show(preview[ix]);$('clear').onclick=()=>{$('q').value=$('st').value='';refresh()};
$('depth').onchange=()=>{depth=+$('depth').value;refresh()};
$('view').onclick=e=>{
 const v=e.target.dataset.view;if(!v||v===mode)return;
 mode=v;tree.className=mode;$('zoom').hidden=mode!=='graph';$('howto').textContent=mode==='graph'?'Select a name for records · Use + to trace parents · Drag to move':'Select a name to see the records and the next source to check';
 for(const b of $('view').children)b.setAttribute('aria-pressed',b.dataset.view===mode?'true':'false');
 fit();if(selected)center(selected,true);else if(filtered()&&preview.length)center(preview[ix],true);else home();
};
$('reset').onclick=onRoot;$('minus').onclick=()=>zoom(1/1.15);$('plus').onclick=()=>zoom(1.15);$('scale').onclick=()=>fit(true);
window.addEventListener('hashchange',handleHash);
document.addEventListener('keydown',e=>{

 if(e.key==='Escape'){
  if(!detail.hidden)closeDetail();
  else if(filtered())$('clear').click();
 }
 if(e.key==='/'&&e.target!==$('q')){e.preventDefault();$('q').focus()}
});
function dragToPan(el,enabled){
 let start=null,moved=false;
 el.addEventListener('pointerdown',e=>{
  if(!enabled()||e.button||e.pointerType!=='mouse'||e.target.closest('button,a,input,select'))return;
  start={x:e.clientX,y:e.clientY,left:el.scrollLeft,top:el.scrollTop};moved=false;e.preventDefault();
 });
 window.addEventListener('pointermove',e=>{
  if(!start)return;
  const dx=e.clientX-start.x,dy=e.clientY-start.y;
  if(!moved){if(Math.hypot(dx,dy)<5)return;moved=true;el.setPointerCapture(e.pointerId);el.classList.add('dragging')}
  el.scrollTo(start.left-dx,start.top-dy);
 });
 for(const type of ['pointerup','pointercancel','blur'])window.addEventListener(type,()=>{start=null;el.classList.remove('dragging')});
 el.addEventListener('click',e=>{if(moved){e.stopImmediatePropagation();moved=false}},true);
}
dragToPan(tree,()=>mode==='graph');
window.addEventListener('resize',()=>{
 if(!autoSize)return;
 const old=scale,x=tree.scrollLeft+tree.clientWidth/2,y=tree.scrollTop+tree.clientHeight/2;
 const moved=mode==='graph'&&Math.hypot(tree.scrollLeft-rest[0],tree.scrollTop-rest[1])>2;
 fit();
 if(selected)center(selected,true);
 else if(moved)tree.scrollTo(x*scale/old-tree.clientWidth/2,y*scale/old-tree.clientHeight/2);
});
trim(4);repaint();if(window.innerWidth<570)$('view').querySelector('[data-view=outline]').click();fit();handleHash();

