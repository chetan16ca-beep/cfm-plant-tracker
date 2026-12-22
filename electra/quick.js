const $=id=>document.getElementById(id),product=new URLSearchParams(location.search).get('product')==='fbd'?'fbd':'cf';let result=null,activeId=null,demo=false;
const defs=product==='cf'?[{id:'COL',title:'COL / Collar',type:'ring',on:true,p:1},{id:'BOT',title:'BOT / Bottom',type:'ring',on:true,p:1},{id:'FIL',title:'FIL / Filter body',type:'rect',on:true,p:1},{id:'CONICAL',title:'CONICAL / Bottom cone',type:'cone',on:false,p:3},{id:'PATTA',title:'PATTA / Strip',type:'rect',on:false,p:1}]:[{id:'FINGER',title:'FINGER',type:'rect',on:true,p:''},{id:'DIA',title:'DIA / Plate',type:'ring',on:false,p:1},{id:'TOPLA',title:'TOPLA',type:'rect',on:false,p:1},{id:'PATTA',title:'PATTA',type:'rect',on:false,p:1}];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
$('screenTitle').textContent=product==='cf'?'CF Bag Cutting':'FBD Finger Bag Cutting';
$('size').placeholder=product==='cf'?'24 / 36 / 48 / 60 Ordinary / Top LT':'12 / 19 / 24 / 31 / 37 Finger';
function field(k,caption,id,placeholder='') {return '<div><label for="'+id+'-'+k+'">'+caption+'</label><input id="'+id+'-'+k+'" type="number" min="0" step="any" placeholder="'+placeholder+'"></div>'}
$('partForm').innerHTML=defs.map(d=>'<div class="quick-card" id="'+d.id+'-card"><h3><label class="check"><input id="'+d.id+'-on" type="checkbox" '+(d.on?'checked':'')+'>'+d.title+'</label><span class="qcount" id="'+d.id+'-count">—</span></h3><div class="partfields" id="'+d.id+'-fields"><div class="partqty"><label for="'+d.id+'-p">'+(d.type==='cone'?'Panels per bag':d.id==='FINGER'?'Fingers per bag':'Pcs per bag')+'</label>'+(d.type==='cone'?'<select id="CONICAL-p" aria-label="Panels per bag">'+[3,4,1,2,5,6,7,8,9,10,11,12].map(n=>'<option value="'+n+'" '+(n===3?'selected':'')+'>'+n+' panels</option>').join('')+'</select>':'<input id="'+d.id+'-p" type="number" value="'+d.p+'" min="1" step="1" placeholder="19">')+'</div>'+((d.id==='FINGER')?'<label for="FINGER-shape">Finger type</label><select id="FINGER-shape"><option value="rect">Straight</option><option value="trapezoid">Tapered</option></select>':d.id==='DIA'?'<label for="DIA-shape">Dia type</label><select id="DIA-shape"><option value="ring">Round OD + ID</option><option value="disc">Solid round</option></select>':'')+'<div class="fields" style="margin-top:8px">'+(d.type==='ring'?field('w','OD (Outer dia)',d.id)+field('hole','ID (Inner dia)',d.id):d.type==='cone'?'<div class="span"><label class="check" style="font-size:14px"><input type="checkbox" id="CONICAL-link" checked>Use BOT ID as lower dia</label></div>'+field('w','Lower opening dia',d.id)+field('hole','Upper opening dia',d.id)+field('h','Centre height (vertical)',d.id):field('w',d.id==='FINGER'?'Width / bottom width':'Width / length',d.id)+field('h','Height / length',d.id)+(d.id==='FINGER'?'<div id="fingerTop" hidden>'+field('top','Top width',d.id)+'</div>':''))+'</div>'+(d.type==='cone'?'<p class="hint">The lower dia comes from BOT ID. Enter the upper opening dia and centre height, measured straight vertically (not along the slanted side). No extra sewing allowance.</p><div id="coneCalc" class="cone-calc" aria-live="polite"></div>':'')+'</div></div>').join('');
const rollWidths=[38,50,51,52,60,80,81,82,88];
function rollMM(){return Number($('width').value)*($('rollUnit').value==='in'?25.4:1)}
function updateFields(){
 const rw=rollMM(), margin=Number($('margin').value),isInch=$('rollUnit').value==='in';
 $('width').placeholder=isInch?'e.g. 50':'e.g. 1270';
 $('rollSizes').innerHTML=rollWidths.map(n=>'<option value="'+(isInch?n:Number((n*25.4).toFixed(2)))+'"></option>').join('');
 $('partUnitBadge').textContent=$('unit').value==='in'?'inch':'mm';
 $('rollConverted').textContent=rw>0&&Number.isFinite(rw)?rw.toFixed(1)+' mm ('+(rw/25.4).toFixed(2)+'″) · usable '+Math.max(0,rw-2*margin).toFixed(1)+' mm':'Enter roll width';
 let q=Number($('qty').value);
 for(let d of defs){let on=$(d.id+'-on').checked,p=Number($(d.id+'-p').value);$(d.id+'-fields').hidden=!on;$(d.id+'-card').classList.toggle('qcard-disabled',!on);$(d.id+'-count').textContent=on&&q>0&&p>0&&Number.isInteger(q)&&Number.isInteger(p)?q*p+' pcs':'—'}
 if(product==='cf'){let link=$('CONICAL-link').checked;let i=$('CONICAL-w');i.readOnly=link;if(link)i.value=$('BOT-on').checked?$('BOT-hole').value:'';showConeCalc()}
 if(product==='fbd'){$('fingerTop').hidden=$('FINGER-shape').value!=='trapezoid';$('DIA-hole').parentElement.hidden=$('DIA-shape').value!=='ring'}
}
function showConeCalc(){
 let el=$('coneCalc');if(!el||!$('CONICAL-on').checked)return;
 const f=$('unit').value==='in'?25.4:1, D=Number($('CONICAL-w').value)*f,d=Number($('CONICAL-hole').value)*f,H=Number($('CONICAL-h').value)*f,n=Number($('CONICAL-p').value);
 try{let c=coneGeometry(D,d,H,n),low=Math.PI*D/n,up=Math.PI*d/n;
  const dim=v=>v.toFixed(2)+' mm ('+(v/25.4).toFixed(2)+'″)';
  el.innerHTML='<strong>Per panel cutting calculation</strong><div class="calc-grid"><span>Lower curved arc</span><b>'+dim(low)+'</b><span>Upper curved arc</span><b>'+dim(up)+'</b><span>Slant height</span><b>'+dim(c.S)+'</b><span>Flat panel width × height</span><b>'+c.w.toFixed(2)+' × '+c.h.toFixed(2)+' mm</b><span>Sector angle</span><b>'+c.theta.toFixed(3)+'°</b></div><p class="hint">1 bag = '+n+' panels. No sewing allowance included.</p>';
 }catch(e){el.innerHTML='<p class="hint">Enter lower dia, upper dia and centre height to calculate the arcs.</p>'}
}
function getJob(){
 const qty=Number($('qty').value),unit=$('unit').value;
 if(!Number.isInteger(qty)||qty<1)throw Error('Enter order quantity in bags.');
 if(!$('width').value.trim())throw Error('Enter actual roll width.');
 let rows=[];
 for(let d of defs){if(!$(d.id+'-on').checked)continue;
  let n=Number($(d.id+'-p').value),type=d.id==='FINGER'?$('FINGER-shape').value:d.id==='DIA'?$('DIA-shape').value:d.type;
  if(!Number.isInteger(n)||n<1)throw Error(d.title+': enter pieces per bag.');
  const read=k=>$(d.id+'-'+k)?.value??'';
  const w=read('w'),h=read('h'),hole=read('hole'),top=read('top');
  if(!(Number(w)>0))throw Error(d.title+': enter '+(type==='ring'||type==='disc'?'OD':type==='cone'?'lower dia':'width')+'.');
  if((type==='rect'||type==='trapezoid'||type==='cone')&&!(Number(h)>0))throw Error(d.title+': enter height / length.');
  if((type==='ring'||type==='cone')&&!(Number(hole)>0&&Number(hole)<Number(w)))throw Error(d.title+': enter valid '+(type==='cone'?'upper opening dia':'ID')+'.');
  if(type==='trapezoid'&&!(Number(top)>0))throw Error(d.title+': enter top width.');
  rows.push({type,unit,name:d.id,customer:$('customer').value,workNo:$('wo').value,w,h,hole,top,panels:type==='cone'?n:1,qty:qty*n,cut:true});
 }
 if(!rows.length)throw Error('Select at least one cutting part.');
 return {wo:$('wo').value,customer:$('customer').value,width:rollMM(),gap:$('gap').value,margin:$('margin').value,rows};
}
function svg(p){
 let colors={CUT_OUTER:'#be2633',CUT_INNER:'#17824d',MARK_TEXT:'#17283a'},pad=Math.max(p.width,p.length)*.024,sw=Math.max(.2,Math.max(p.width,p.length)/850);
 let geom=p.ents.map(e=>{let color=colors[e.layer];if(e.type==='LINE')return '<line x1="'+e.x1+'" y1="'+e.y1+'" x2="'+e.x2+'" y2="'+e.y2+'" stroke="'+color+'"/>';if(e.type==='CIRCLE')return '<circle cx="'+e.x+'" cy="'+e.y+'" r="'+e.r+'" stroke="'+color+'"/>';let a=e.start*Math.PI/180,b=e.end*Math.PI/180;return '<path d="M '+(e.x+e.r*Math.cos(a))+' '+(e.y+e.r*Math.sin(a))+' A '+e.r+' '+e.r+' 0 '+(e.sweep>180?1:0)+' 1 '+(e.x+e.r*Math.cos(b))+' '+(e.y+e.r*Math.sin(b))+'" stroke="'+color+'"/>'}).join('');
 let names=p.items.map(i=>{let n=String(i.label||i.type),size=Math.min(i.w/(n.length*.75),i.h*.2,Math.max(p.width,p.length)*.025);return '<text x="'+(i.x+i.w/2)+'" y="'+(p.length-i.y-i.h/2+size*.33)+'" font-size="'+size+'" text-anchor="middle" fill="#0b2545">'+esc(n)+'</text>'}).join('');
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+[-pad,-pad,p.width+2*pad,p.length+2*pad].join(' ')+'" aria-label="Cutting layout"><rect width="'+p.width+'" height="'+p.length+'" fill="white" stroke="#aebfcb" stroke-width="'+sw+'"/><g transform="translate(0 '+p.length+') scale(1 -1)" stroke-width="'+sw+'" fill="none">'+geom+'</g><g font-family="Arial">'+names+'</g></svg>';
}
function refresh(){
 updateFields();$('fixWidth').hidden=true;try{let job=getJob();result={p:plan(job),job};let p=result.p;$('total').textContent=p.count;$('length').textContent=(p.length/1000).toFixed(3);$('fill').textContent=(100*p.totalArea/(p.width*p.length)).toFixed(1);$('canvas').innerHTML=svg(p);$('counts').innerHTML=job.rows.map(r=>'<div class="countrow"><strong>'+esc(r.name)+'</strong><span>'+r.qty+' pcs</span></div>').join('');$('message').className='muted';$('message').textContent='DXF layout: '+p.width+' × '+Number(p.length.toFixed(2))+' mm. Check before cutting.';for(let id of ['save','download','previewFile'])$(id).disabled=false}catch(e){result=null;$('total').textContent=$('length').textContent=$('fill').textContent='—';$('counts').textContent='';$('canvas').innerHTML='<p class="empty">Enter measurements to see drawing.</p>';$('message').className='muted error';$('message').textContent=e.message;if(e.message.includes('roll width')||e.message.includes('usable roll'))$('fixWidth').hidden=false;for(let id of ['save','download','previewFile'])$(id).disabled=true}
}
document.querySelectorAll('main input, main select').forEach(e=>e.addEventListener('input',()=>{refresh();persistDraft()}));
function download(name,data,mime){let a=document.createElement('a'),u=URL.createObjectURL(new Blob([data],{type:mime}));a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function fname(){return ($('wo').value.trim()||product.toUpperCase()+'-cutting').replace(/[^a-zA-Z0-9_-]+/g,'-').slice(0,60)}
$('download').onclick=()=>{if(result)download(fname()+'.dxf',dxf(result.p),'application/dxf')};$('previewFile').onclick=()=>{if(result)download(fname()+'.svg',svg(result.p),'image/svg+xml')};
function snapshot(){let values={};document.querySelectorAll('#partForm input,#partForm select,.card input,.card select').forEach(el=>{if(el.id)values[el.id]=el.type==='checkbox'?el.checked:el.value});return {product,values,demo}}
function apply(q){if(!q.values.rollUnit) $('rollUnit').value='mm';for(let [id,v] of Object.entries(q.values)){let e=$(id);if(e){if(e.type==='checkbox')e.checked=!!v;else e.value=v}}demo=!!q.demo;$('demoNotice').hidden=!demo;refresh()}
const draftKey='electra-quick-draft-v2-'+product;
const initial=snapshot();
function persistDraft(){try{localStorage.setItem(draftKey,JSON.stringify({...snapshot(),activeId}))}catch(e){}}
$('clearDraft').onclick=()=>{if(confirm('Start a new job? Unsaved form will be cleared. Saved jobs stay available.')){activeId=null;apply(initial);persistDraft()}};
function allJobs(){try{let j=JSON.parse(localStorage.getItem('electra-dxf-jobs-v1')||'[]');return Array.isArray(j)?j:[]}catch(e){return []}}
function history(){let cont=$('quickHistory');cont.replaceChildren();let entries=allJobs().filter(j=>j.quick?.product===product);if(!entries.length){cont.textContent='No saved quick jobs.';return}for(let j of entries){let div=document.createElement('div');div.className='entry';let n=document.createElement('span');n.textContent=j.wo||'Untitled';let b=document.createElement('button');b.textContent='Open';b.onclick=()=>{activeId=j.id;apply(j.quick);persistDraft();window.scrollTo(0,0)};div.append(n,b);cont.append(div)}}
$('save').onclick=()=>{if(!result)return;if(!$('wo').value.trim()){$('wo').focus();alert('Enter work order or job name.');return}try{let j={...result.job,id:activeId||crypto.randomUUID(),quick:snapshot()},jobs=allJobs();localStorage.setItem('electra-dxf-jobs-v1',JSON.stringify([j,...jobs.filter(x=>x.id!==j.id)]));activeId=j.id;persistDraft();history();$('message').textContent='Job saved.'}catch(e){alert('Cannot save in this browser. Export DXF now.')}};
$('demo').onclick=()=>{if(!confirm('Load sample dimensions? Unsaved entries will be cleared.'))return;let q=snapshot();q.demo=true;q.values={...q.values,wo:'DEMO-'+product.toUpperCase(),customer:'',size:'SAMPLE ONLY',qty:product==='cf'?2:6,unit:'mm',rollUnit:'mm',width:1500,gap:10,margin:10};for(let d of defs){q.values[d.id+'-on']=d.on;q.values[d.id+'-p']=d.p;q.values[d.id+'-w']='';q.values[d.id+'-h']='';q.values[d.id+'-hole']='';q.values[d.id+'-top']=''}
 if(product==='cf')Object.assign(q.values,{'COL-w':450,'COL-hole':350,'BOT-w':800,'BOT-hole':600,'FIL-w':900,'FIL-h':400,'CONICAL-on':true,'CONICAL-link':true,'CONICAL-hole':300,'CONICAL-h':250,'CONICAL-p':3});
 else Object.assign(q.values,{'FINGER-p':19,'FINGER-w':200,'FINGER-h':370,'FINGER-shape':'rect'});
 activeId=null;apply(q);persistDraft()};
try{let d=JSON.parse(localStorage.getItem(draftKey)||'null');if(d&&d.values){activeId=d.activeId||null;apply(d)}else refresh()}catch(e){refresh()}history();
