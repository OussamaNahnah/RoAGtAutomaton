const radius=1, colors=Object.fromEntries([["F",255],["L",16711680],["R",32768],["O",16753920],["T",8421504],["W",0]]);
const ids = [...new Set(paths.flatMap(p => p[3]))];
const joins = new Set();
for (const [goal,,,seq] of paths) {
  const end = seq.at(-1);
  if (paths.some(([other,,rules,start]) => goal !== other && end === start[0] && rules.length))
    joins.add(end);
}

const el = id => document.getElementById(id);
const label = i => 'G'+paths[i][0]+' · T'+paths[i][1];
document.body.innerHTML = `<style>
*{box-sizing:border-box}body{margin:0;padding:2vw;background:#f3f6fa;color:#172e47;font:14px/1.5 system-ui}
header,.bar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
h1,h2,p{margin:0}h1{font-size:23px}h2{font-size:17px}p,small{color:#53687d}
main{display:grid;grid-template-columns:minmax(0,1fr) clamp(340px,26vw,450px);gap:16px;margin-top:16px}
section,aside{background:white;border:1px solid #d9e2ec;border-radius:14px;overflow:hidden}
aside{padding:18px;max-height:calc(100vh - 128px);overflow:auto}
.bar{padding:12px 16px;border-bottom:1px solid #e6ecf1}
button,select{font:inherit;color:inherit;background:white;border:1px solid #cdd9e4;border-radius:7px;cursor:pointer;padding:6px 10px}
button:hover,select:hover{background:#eef6fa}button:disabled{opacity:.5}
#save{background:#116963;color:white;border:0}#graph{height:clamp(490px,calc(100vh - 204px),1100px);overflow:auto;background:radial-gradient(#e7eef4 .8px,transparent 1px) 0 0/16px 16px}
#graph svg{display:block}g[data-id]{cursor:pointer}g[data-id]:hover .node,g[data-id]:focus .node{stroke:#e08b26;stroke-width:4}
#views svg{display:block;width:100%;max-width:290px;margin:12px auto;border:1px solid #ddd;border-radius:4px}
aside h2{margin:14px 0 6px}aside h2:first-child{margin:0}
#routes button{display:block;width:100%;text-align:left;margin:6px 0;font-size:13px}
#graph .on-route .node{stroke:#2456d6;stroke-width:4}
#graph path.on-route{stroke:#2456d6;stroke-width:3;marker-end:url(#route-arrow)}
#graph tspan.on-route{fill:#1741ba;text-decoration:underline}
#routes button.active{border-color:#16857e;background:#e8f7f4}
#routes small{display:block;margin-top:4px}strong{color:#116963}
@media(max-width:900px){main{grid-template-columns:1fr}aside{max-height:none}#graph{height:64vh}}
</style>
<header><div><h1></h1><p>${ids.length} states · ${paths.length} executions · ${joins.size} shared endpoints</p></div>
<div><label>Execution <select id="path"><option value="-1">None</option></select></label></div></header>
${candidate?'<p>Origins unavailable. These paths are candidates based on rule membership.</p>':''}
<main><section><div class="bar"><strong>◎ &nbsp; Goal match</strong>
<label><input type="checkbox" id="inline"> Show views in states</label>
<div><button id="minus" aria-label="Zoom out">−</button> <button id="fit">Fit</button> <button id="plus" aria-label="Zoom in">+</button></div></div>
<div id="graph"></div></section>
<aside><header><h2 id="heading"></h2><button id="save">Save SVG</button></header>
<div id="views"></div>
<h2>Executions</h2><div id="routes"><button data-index="-1">None</button></div></aside></main>`;
document.querySelector('h1').textContent = document.title;
let selected=ids[0], zoom=1;
// Match the rule's ordered destinations against the recorded next frame.
// Robot array order can change between frames, including during a translation.
function arrows(i,k){
  const [,frames,moves]=diagrams[i], move=moves[k];
  if(!move) return [];
  const [offset,rules]=move, next=frames[k+1], current=frames[k];
  if(!rules.length) return [];
  const solutions=new Map();
  for(const rotate of [(x,y)=>[x,y],(x,y)=>[y,-x],(x,y)=>[-x,-y],(x,y)=>[-y,x]]){
    const [,u,v]=next[offset], [a,b]=rotate(rules[0][3],rules[0][4]);
    const remaining=current.slice(), result=[];
    let valid=true;
    for(let n=0;n<rules.length;n++){
      const [,x,y,X,Y]=rules[n], [dx,dy]=rotate(X-x,Y-y), [p,q]=rotate(X,Y);
      const [nextColor,tx,ty]=next[offset+n];
      const index=remaining.findIndex(([,sx,sy])=>sx+dx===tx&&sy+dy===ty);
      if(index<0||tx!==u+p-a||ty!==v+q-b){valid=false;break;}
      const [robot]=remaining.splice(index,1);
      if(dx||dy) result.push([robot,dx,dy,nextColor]);
    }
    const stationary=next.filter((_,n)=>n<offset||n>=offset+rules.length);
    if(valid && JSON.stringify(remaining.sort())===JSON.stringify(stationary.sort()))
      solutions.set(JSON.stringify(result.sort()),result);
  }
  return solutions.size===1?[...solutions.values()][0]:null;
}

function occurrences(id){
  const options=[];
  paths.forEach(([, , rules, seq],i)=>{
    seq.forEach((s,k)=>{
      if(s===id) options.push({i,k,rule:rules[k]});
    });
  });
  return options.sort((a,b)=>Number(a.rule===undefined)-Number(b.rule===undefined));
}

function grid({i,k},showMoves=true){
  const [[wx,wy],frames]=diagrams[i], points=frames[k];
  const xs=points.map(p=>p[1]),ys=points.map(p=>p[2]);
  const span=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys));
  const half=Math.max(2,Math.ceil(span/2)+Math.max(1,radius));
  const cx=Math.round((Math.min(...xs)+Math.max(...xs))/2);
  const cy=Math.floor((Math.min(...ys)+Math.max(...ys))/2);
  const unit=180/(2*half+1), X=x=>90+(x-cx)*unit,Y=y=>90-(y-cy)*unit;
  const wallX=wx!==null&&xs.some(x=>Math.abs(x-wx)<=radius);
  const wallY=wy!==null&&ys.some(y=>Math.abs(y-wy)<=radius);
  let out='<rect width="180" height="180" fill="white"/>';
  for(let n=-half;n<=half;n++){
    const a=90+n*unit;
    out+=`<path d="M${a} ${unit/2}v${180-unit} M${unit/2} ${a}h${180-unit}" stroke="#ddd" stroke-width=".7"/>`;
  }
  for(let x=cx-half;x<=cx+half;x++) for(let y=cy-half;y<=cy+half;y++){
    const wall=(wallX&&x===wx)||(wallY&&y===wy);
    out+=`<circle cx="${X(x)}" cy="${Y(y)}" r="${unit*(wall?.21:.055)}" fill="black" stroke="${wall?'#555':'none'}"/>`;
  }
  const color=c=>'#'+(colors[c]??0x70849a).toString(16).padStart(6,'0');
  if(showMoves) for(const [[,x,y],dx,dy,nextColor] of arrows(i,k)||[]){
    out+=`<g transform="translate(${X(x)} ${Y(y)}) rotate(${Math.atan2(-dy,dx)*180/Math.PI}) scale(${unit})">
    <path d="M.23 0H.61" stroke="${color(nextColor)}" stroke-width=".055"/>
    <path d="M.72 0L.43 -.16V.16Z" fill="${color(nextColor)}"/></g>`;
  }
  for(const [c,x,y] of points){
    const fill=colors[c]??0x70849a;
    const light=((fill>>16)*299+((fill>>8)&255)*587+(fill&255)*114)>145000;
    const symbol=c.replaceAll('&','&amp;').replaceAll('<','&lt;');
    out+=`<circle cx="${X(x)}" cy="${Y(y)}" r="${unit*.21}" fill="${color(c)}" stroke="#444"/>
    <text x="${X(x)}" y="${Y(y)}" dy=".35em" text-anchor="middle" font-family="sans-serif" font-size="${unit*.33}" fill="${light?'black':'white'}">${symbol}</text>`;
  }
  return out;
}
let current;
function inspect(id){
  selected=id;
  el('heading').textContent='S'+id+' · Configuration';
  const options=occurrences(id);
  current=options.find(o=>o.i===+el('path').value) ?? options[0];
  el('views').innerHTML=`<svg viewBox="0 0 180 180">${grid(current)}</svg>`;
  document.querySelectorAll('[data-id]').forEach(g=>{
    const active=+g.dataset.id===id;
    g.querySelector('.node').setAttribute('fill',active?'#ffedbf':'white');
    g.setAttribute('aria-pressed',active);
  });
}
el('save').onclick=()=>{
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="360" height="360" viewBox="0 0 180 180">${grid(current)}</svg>`;
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
  link.download=document.title+'-S'+selected+'-path'+(current.i+1)+'-step'+current.k+'.svg';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
};
function draw(){
  const active=ids;
  if(!active.length) return;
  const edges=new Map();
  for(const [,,rules,seq] of paths) rules.forEach((rule,k)=>{
    const key=seq[k]+','+seq[k+1];
    if(!edges.has(key)) edges.set(key,new Set());
    edges.get(key).add('P'+rule);
  });
  const inline=el('inline').checked;
  const size=inline?49:24;
  const rx=active.length===1?0:Math.max(125,active.length*(size+48)/Math.PI);
  const ry=rx*.77, w=rx+size+103,h=ry+size+103;
  const coords=new Map(active.map((id,i)=>{
    const a=2*Math.PI*i/active.length;
    return [id,[w-rx*Math.cos(a),h-ry*Math.sin(a),a]];
  }));
  let lines='',labels='',nodes='';
  for(const [key,rules] of edges){
    const [a,b]=key.split(',').map(Number);
    const [x,y,t]=coords.get(a),[u,v]=coords.get(b);
    const d=Math.hypot(u-x,v-y)||1,dx=(u-x)/d,dy=(v-y)/d;
    const bend=edges.has(b+','+a)?34:0;
    let line=`M${x+size*dx} ${y+size*dy} Q${(x+u)/2-bend*dy} ${(y+v)/2+bend*dx} ${u-(size+2)*dx} ${v-(size+2)*dy}`;
    let lx=(x+u)/2-dy*(bend/2+12),ly=(y+v)/2+dx*(bend/2+12);
    if(a===b){
      const offset=distance=>[x-distance*Math.cos(t),y-distance*Math.sin(t)];
      const p=offset(size-4), q=offset(size+66);
      const side=(point,n)=>[point[0]-n*Math.sin(t),point[1]+n*Math.cos(t)].join(' ');
      line=`M${side(p,-15)} C${side(q,-48)} ${side(q,48)} ${side(p,15)}`;
      [lx,ly]=offset(size+65);
    }
    lines+=`<path data-edge="${key}" d="${line}" stroke="#637d96" stroke-width="1.8" fill="none" marker-end="url(#arrow)"/>`;
    labels+=`<text x="${lx}" y="${ly+5}" stroke="white" stroke-width="5" paint-order="stroke">${[...rules].map(r=>`<tspan data-transition="${key},${r}">${r}</tspan>`).join(', ')}</text>`;
  }
  for(const [id,[x,y]] of coords){
    const match=joins.has(id);
    nodes+=`<g transform="translate(${x} ${y})" data-id="${id}" role="button" tabindex="0" aria-label="State ${id}${match?', goal match':''}">
    <circle class="node" r="${size}" stroke="${match?'#00756f':'#708da5'}" stroke-width="2" fill="white"/>
    ${match?`<circle r="${size-5}" fill="none" stroke="#00756f" stroke-width="2"/>`:''}
    <text y="${inline?-26:5}" font-weight="bold">S${id}</text>
    ${inline?`<svg x="-27" y="-22" width="54" height="54" viewBox="0 0 180 180">${grid(occurrences(id)[0],false)}</svg>`:''}</g>`;
  }
  el('graph').innerHTML=`<svg viewBox="0 0 ${2*w} ${2*h}" text-anchor="middle" font-family="monospace" font-size="15" fill="#162e49">
  <defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path fill="#637d96" d="M0 0L8 4L0 8Z"/></marker>
  <marker id="route-arrow" markerWidth="15" markerHeight="15" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse" viewBox="0 0 8 8"><path fill="#2456d6" d="M0 0L8 4L0 8Z"/></marker></defs>
  ${lines+labels+nodes}</svg>`;
  el('graph').querySelectorAll('[data-id]').forEach(g=>{
    g.onclick=()=>inspect(+g.dataset.id);
    g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();g.onclick();}};
  });
  inspect(selected);
  choose(+el('path').value);
  scale(1);
}
function scale(factor){
  const graph=el('graph'),svg=graph.firstChild;
  if(!svg) return;
  const old=zoom;
  zoom=Math.min(6,Math.max(1,zoom*factor));
  svg.style.width=svg.style.height=zoom*100+'%';
  for(const [scroll,dim] of [['scrollLeft','clientWidth'],['scrollTop','clientHeight']])
    graph[scroll]=(graph[scroll]+graph[dim]/2)*zoom/old-graph[dim]/2;
  el('minus').disabled=zoom===1;
  el('plus').disabled=zoom===6;
}
function choose(index){
  el('path').value=index;
  el('routes').querySelectorAll('button').forEach(button=>{
    const active=+button.dataset.index===index;
    button.classList.toggle('active',active);
    button.setAttribute('aria-pressed',active);
  });
  // Style existing SVG elements so the graph, zoom and inspector stay in place.
  const [,,rules,seq]=paths[index] || [null,null,[],[]];
  const nodes=new Set(seq);
  const pairs=rules.map((_,k)=>seq[k]+','+seq[k+1]);
  const edges=new Set(pairs);
  const transitions=new Set(rules.map((r,k)=>pairs[k]+',P'+r));
  const graph=el('graph');
  for(const [attr,keys] of [['id',nodes],['edge',edges],['transition',transitions]]){
    graph.querySelectorAll('[data-'+attr+']').forEach(item=>{
      const key=item.dataset[attr];
      item.classList.toggle('on-route',keys.has(attr==='id'?Number(key):key));
    });
  }
}
el('routes').firstElementChild.onclick=()=>choose(-1);
paths.forEach(([, , rules, seq],i)=>{
  el('path').add(new Option(label(i)+' / '+(i+1),i));
  const button=document.createElement('button');
  button.dataset.index=i;
  button.innerHTML=`<b>${label(i)}</b><small>S${seq[0]}${rules.map((r,k)=>' → P'+r+' → S'+seq[k+1]).join('')}</small>`;
  button.onclick=()=>choose(i);
  el('routes').append(button);
});
el('path').onchange=()=>choose(+el('path').value);
el('inline').onchange=draw;
el('plus').onclick=()=>scale(1.3);
el('minus').onclick=()=>scale(1/1.3);
el('fit').onclick=()=>scale(0);
if(ids.length) draw();
else el('save').disabled=true;
