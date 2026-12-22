function eaglePlan(width,gap,margin,qty,cut){
 const p=plan({width,gap,margin,rows:[{type:'rect',name:'Eagle Logo Label',unit:'mm',w:100,h:25,qty}]});
 const mark=p.items.flatMap(({x,y})=>eagleMarkLines.map(([x1,y1,x2,y2])=>({type:'LINE',layer:'MARK_TEXT',x1:round(x+x1),y1:round(y+y1),x2:round(x+x2),y2:round(y+y2)})));
 p.ents=mark.concat(cut?p.ents:[]);return p;
}
if(typeof module!=='undefined')module.exports={eaglePlan};
if(typeof document!=='undefined'){
 const $=s=>document.getElementById(s);let current;
 function refresh(){
  const num=id=>Number($(id).value);
  try{
   current=eaglePlan(num('roll')*($('unit').value==='in'?25.4:1),num('gap'),num('margin'),num('qty'),$('cut').checked);
   $('single').innerHTML='<svg viewBox="-3 -3 106 31" role="img" aria-label="Eagle logo and company name label"><g transform="translate(0 25) scale(1 -1)" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width=".18">'+($('cut').checked?'<rect width="100" height="25" stroke="#be2633"/>':'<rect width="100" height="25" stroke="#9daeba" stroke-dasharray="1 1"/>')+eagleMarkLines.map(([a,b,c,d])=>'<line x1="'+a+'" y1="'+b+'" x2="'+c+'" y2="'+d+'" stroke="#17283a"/>').join('')+'</g></svg>';
   let p=current,sw=Math.max(.3,Math.max(p.width,p.length)/600);
   $('batch').innerHTML='<svg viewBox="0 0 '+p.width+' '+p.length+'" role="img" aria-label="Label roll layout"><rect width="'+p.width+'" height="'+p.length+'" fill="white" stroke="#bfcdd9" stroke-width="'+sw+'"/>'+p.items.map(i=>'<rect x="'+i.x+'" y="'+(p.length-i.y-i.h)+'" width="100" height="25" fill="#eaf4fd" stroke="'+($('cut').checked?'#be2633':'#60768b')+'" stroke-width="'+sw+'"/>').join('')+'</svg>';
   $('metrics').textContent=p.count+' pcs · '+(p.length/1000).toFixed(3)+' m roll length';
   $('msg').textContent='DXF ready (mm).';$('msg').className='';$('download').disabled=false;
  }catch(e){current=null;$('msg').textContent=e.message;$('msg').className='error';$('metrics').textContent='—';$('batch').textContent='Check measurements and quantity.';$('download').disabled=true;}
 }
 for(const id of ['qty','roll','unit','gap','margin','cut'])$(id).addEventListener('input',refresh);
 $('download').onclick=()=>{if(!current)return;const url=URL.createObjectURL(new Blob([dxf(current)],{type:'application/dxf'}));const a=document.createElement('a');a.href=url;a.download='Eagle_Logo_Label_100x25_'+current.count+'pcs.dxf';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};refresh();
}
