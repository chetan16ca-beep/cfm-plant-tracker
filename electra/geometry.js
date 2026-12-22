const font={
 A:'0,0 2,7 4,0|1,3 3,3',B:'0,0 0,7 3,7 4,6 4,4 3,3.5 0,3.5|3,3.5 4,3 4,1 3,0 0,0',C:'4,6 3,7 1,7 0,6 0,1 1,0 3,0 4,1',D:'0,0 0,7 2.5,7 4,5.5 4,1.5 2.5,0 0,0',E:'4,7 0,7 0,0 4,0|0,3.5 3,3.5',F:'0,0 0,7 4,7|0,3.5 3,3.5',G:'4,6 3,7 1,7 0,6 0,1 1,0 3,0 4,1 4,3.5 2,3.5',H:'0,0 0,7|4,0 4,7|0,3.5 4,3.5',I:'0,7 4,7|2,7 2,0|0,0 4,0',J:'0,1 1,0 3,0 4,1 4,7',K:'0,0 0,7|4,7 0,3.5 4,0',L:'0,7 0,0 4,0',M:'0,0 0,7 2,4 4,7 4,0',N:'0,0 0,7 4,0 4,7',O:'1,0 0,1 0,6 1,7 3,7 4,6 4,1 3,0 1,0',P:'0,0 0,7 3,7 4,6 4,4.5 3,3.5 0,3.5',Q:'1,0 0,1 0,6 1,7 3,7 4,6 4,1 3,0 1,0|2.5,2 4.5,-.5',R:'0,0 0,7 3,7 4,6 4,4.5 3,3.5 0,3.5|2,3.5 4,0',S:'4,6 3,7 1,7 0,6 0,4.5 1,3.5 3,3.5 4,2.5 4,1 3,0 1,0 0,1',T:'0,7 4,7|2,7 2,0',U:'0,7 0,1 1,0 3,0 4,1 4,7',V:'0,7 2,0 4,7',W:'0,7 1,0 2,3 3,0 4,7',X:'0,7 4,0|0,0 4,7',Y:'0,7 2,3.5 4,7|2,3.5 2,0',Z:'0,7 4,7 0,0 4,0',
 '0':'1,0 0,1 0,6 1,7 3,7 4,6 4,1 3,0 1,0','1':'0,5.5 2,7 2,0|0,0 4,0','2':'0,6 1,7 3,7 4,6 4,4.5 0,0 4,0','3':'0,7 3,7 4,6 4,4.5 3,3.5 1,3.5|3,3.5 4,2.5 4,1 3,0 0,0','4':'3,0 3,7 0,2.5 4,2.5','5':'4,7 0,7 0,3.5 3,3.5 4,2.5 4,1 3,0 0,0','6':'4,6 3,7 1,7 0,6 0,1 1,0 3,0 4,1 4,2.5 3,3.5 0,3.5','7':'0,7 4,7 1,0','8':'1,3.5 0,4.5 0,6 1,7 3,7 4,6 4,4.5 3,3.5 1,3.5 0,2.5 0,1 1,0 3,0 4,1 4,2.5 3,3.5','9':'4,3.5 1,3.5 0,4.5 0,6 1,7 3,7 4,6 4,1 3,0 1,0','-':'0,3.5 4,3.5','|':'2,0 2,7','.':'2,0 2.4,0',',':'2,0 1.5,-1','/':'0,0 4,7','+':'0,3.5 4,3.5|2,1.5 2,5.5',' ':''
};
font['"']='1,7 1,5|3,7 3,5';font["'"]='2,7 2,5';font['_']='0,0 4,0';font['(']='3,7 1,5 1,2 3,0';font[')']='1,7 3,5 3,2 1,0';font[':']='2,5 2.4,5|2,1 2.4,1';font['&']='4,0 0,5 0,6 1,7 2,7 3,6 3,5 0,2 0,1 1,0 3,0 4,2';
const cleanMark=s=>String(s??'').trim().toUpperCase().replace(/[“”″]/g,'"').replace(/[‘’′]/g,"'").replace(/×/g,'X').replace(/µ/g,'U').replace(/Μ/g,'U');
const MM=25.4, round=n=>Math.round(n*1000000)/1000000;
function coneGeometry(D,d,H,N){
 if(!(D>d&&d>0&&H>0&&Number.isFinite(D+d+H)))throw Error('Cone: large diameter must be greater than small diameter; height and both diameters must be positive.');
 if(!Number.isInteger(N)||N<1||N>12)throw Error('Cone: panels per cone must be 1–12.');
 let S=Math.hypot(H,(D-d)/2),R=S*D/(D-d),r=S*d/(D-d),theta=180*D/R/N;
 if(!Number.isFinite(R)||R>1e7||!(theta>0&&theta<360))throw Error('Cone: dimensions are too close to a cylinder. Check diameters.');
 let a=270-theta/2,b=270+theta/2,rad=t=>t*Math.PI/180;
 let angles=[a,b];for(let k=-1;k<=5;k++){let t=k*90;if(t>a&&t<b)angles.push(t)}
 let points=angles.flatMap(t=>[R,r].map(rr=>({x:rr*Math.cos(rad(t)),y:rr*Math.sin(rad(t))})));
 let minX=Math.min(...points.map(p=>p.x)),maxX=Math.max(...points.map(p=>p.x)),minY=Math.min(...points.map(p=>p.y)),maxY=Math.max(...points.map(p=>p.y));
 return {D,d,H,N,S,R,r,theta,a,b,minX,minY,w:maxX-minX,h:maxY-minY};
}
function plan(job){
 let width=Number(job.width),gap=Number(job.gap),margin=Number(job.margin);
 if(!Number.isFinite(width)||width<=0||width>100000||!Number.isFinite(gap)||gap<0||gap>1000||!Number.isFinite(margin)||margin<0||margin*2>=width)throw Error('Check roll width, gap and margins.');
 let items=[],ents=[],x=margin,y=margin,rowH=0,totalArea=0;let count=0;
 if(!Array.isArray(job.rows)||!job.rows.length)throw Error('Add at least one part.');
 for(const [i,r] of job.rows.entries()){
  const mult=r.unit==='in'?MM:1;let w=Number(r.w)*mult,bottom=w,top=Number(r.top)*mult,h=['disc','ring'].includes(r.type)?w:Number(r.h)*mult, q=Number(r.qty),hole=Number(r.hole||0)*mult;
  let cone=null;if(r.type==='cone'){try{cone=coneGeometry(w,hole,h,Number(r.panels||1));w=cone.w;h=cone.h}catch(e){throw Error('Row '+(i+1)+': '+e.message)}}
  if(r.type==='trapezoid'){if(!(bottom>0&&top>0&&Number.isFinite(bottom+top)))throw Error('Row '+(i+1)+': enter bottom and top widths.');w=Math.max(bottom,top)}
  if(!(w>0&&h>0&&w<=100000&&h<=100000&&Number.isFinite(w+h)))throw Error('Row '+(i+1)+': enter positive dimensions.');
  if(!Number.isInteger(q)||q<1||q>500||count+q>1000)throw Error('Row '+(i+1)+': 1–500 pcs per row; maximum 1000 total.');
  if(w>width-2*margin+1e-7){let fmt=z=>Number(z.toFixed(2));throw Error((r.name||('Row '+(i+1)))+': part width '+fmt(w)+' mm ('+fmt(w/25.4)+'″) exceeds usable roll '+fmt(width-2*margin)+' mm. Required roll width at least '+fmt(w+2*margin)+' mm ('+fmt((w+2*margin)/25.4)+'″). Check roll width / units; do not reduce actual part dimensions.')}
  if(r.type==='ring'&&!(hole>0&&hole<w))throw Error('Row '+(i+1)+': inner dia must be smaller than outer dia.');
  let label=cleanMark(r.label), woTable=r.type==='label'&&r.labelMode==='wo', tableRows=null;
  if(woTable){let wo=cleanMark(r.workNo).replace(/^CFM[- ]?/,'');tableRows=[['WO NO.',wo],['ITEM CODE',cleanMark(r.itemCode)],['PRODUCT',cleanMark(r.product)],['MICRON',cleanMark(r.micron)]];if(tableRows.some(t=>!t[1]))throw Error('Row '+(i+1)+': enter Work order, Item Code, Product and Micron.');if(tableRows.some(t=>t[1].length>100||[...t[1]].some(c=>!(c in font))))throw Error('Row '+(i+1)+': unsupported character or long WO label text.');label='WO '+wo;}
  if(r.type==='label'&&!woTable&&(!label||label.length>100||[...label].some(c=>!(c in font))))throw Error('Row '+(i+1)+': enter label using A–Z, 0–9, spaces, | - . , / +.');
  for(let k=0;k<q;k++){
   let entStart=ents.length;
   if(x+w>width-margin+1e-7){x=margin;y+=rowH+gap;rowH=0}
   const line=(layer,a,b,c,d)=>ents.push({type:'LINE',layer,x1:round(a),y1:round(b),x2:round(c),y2:round(d)});
   const circle=(layer,rad)=>ents.push({type:'CIRCLE',layer,x:round(x+w/2),y:round(y+h/2),r:round(rad)});
   if(r.type==='disc'||r.type==='ring'){circle('CUT_OUTER',w/2);if(r.type==='ring')circle('CUT_INNER',hole/2);totalArea+=Math.PI*(w*w-(r.type==='ring'?hole*hole:0))/4}
   else if(r.type==='cone'){
    let cx=x-cone.minX,cy=y-cone.minY,rad=t=>t*Math.PI/180,point=(rr,t)=>[cx+rr*Math.cos(rad(t)),cy+rr*Math.sin(rad(t))],norm=t=>((t%360)+360)%360;
    for(let rr of [cone.R,cone.r])ents.push({type:'ARC',layer:'CUT_OUTER',x:round(cx),y:round(cy),r:round(rr),start:round(norm(cone.a)),end:round(norm(cone.b)),sweep:cone.theta});
    for(let t of [cone.a,cone.b])line('CUT_OUTER',...point(cone.r,t),...point(cone.R,t));
    totalArea+=Math.PI*(cone.R*cone.R-cone.r*cone.r)*cone.theta/360
   }else if(r.type==='trapezoid'){let bx=x+(w-bottom)/2,tx=x+(w-top)/2;line('CUT_OUTER',bx,y,bx+bottom,y);line('CUT_OUTER',bx+bottom,y,tx+top,y+h);line('CUT_OUTER',tx+top,y+h,tx,y+h);line('CUT_OUTER',tx,y+h,bx,y);totalArea+=(bottom+top)*h/2}
   else {if(r.type!=='label'||r.cut!==false){line('CUT_OUTER',x,y,x+w,y);line('CUT_OUTER',x+w,y,x+w,y+h);line('CUT_OUTER',x+w,y+h,x,y+h);line('CUT_OUTER',x,y+h,x,y)}totalArea+=w*h}
   if(woTable){
    let inset=Math.min(2.5,w*.033,h*.06),left=x+inset,right=x+w-inset,bot=y+inset,top=y+h-inset,rh=(top-bot)/4,split=left+(right-left)*.30625;
    for(let m=0;m<=4;m++)line('MARK_TEXT',left,bot+m*rh,right,bot+m*rh);
    for(let gx of [left,split,right])line('MARK_TEXT',gx,bot,gx,top);
    const cell=(str,L,R,B)=>{let pad=Math.min(1.8,(R-L)/12,rh/8),scale=Math.min((R-L-2*pad)/(5*str.length-1),(rh-2*pad)/9,1.5);if(scale*7<1.4)throw Error('Row '+(i+1)+': label text too long for its size.');let sx=L+pad,sy=B+(rh-7*scale)/2;for(let j=0;j<str.length;j++)for(let path of font[str[j]].split('|')){if(!path)continue;let ps=path.split(' ').map(v=>v.split(',').map(Number));for(let z=1;z<ps.length;z++)line('MARK_TEXT',sx+(j*5+ps[z-1][0])*scale,sy+ps[z-1][1]*scale,sx+(j*5+ps[z][0])*scale,sy+ps[z][1]*scale)}};
    tableRows.forEach(([a,b],m)=>{let bottom=top-(m+1)*rh;cell(a,left,split,bottom);cell(b,split,right,bottom)});
   }else if(r.type==='label'){
    let pad=Math.min(3,w/10,h/10),scale=Math.min((w-2*pad)/(label.length*5-1),(h-2*pad)/9,1.5);
    if(scale<=0)throw Error('Label too small.');
    let sx=x+(w-(label.length*5-1)*scale)/2,sy=y+(h-7*scale)/2;
    for(let j=0;j<label.length;j++)for(let path of font[label[j]].split('|')){
     if(!path)continue;let pts=path.split(' ').map(v=>v.split(',').map(Number));
     for(let p=1;p<pts.length;p++)line('MARK_TEXT',sx+(j*5+pts[p-1][0])*scale,sy+pts[p-1][1]*scale,sx+(j*5+pts[p][0])*scale,sy+pts[p][1]*scale);
    }
   }
   items.push({x,y,w,h,label:r.type==='label'?label:r.name||r.type,type:r.type,rowIndex:i,cone,entStart,entEnd:ents.length});count++;x+=w+gap;rowH=Math.max(rowH,h);
  }
 }
 let length=round(y+rowH+margin);return {width,length,count,totalArea,ents,items};
}
function dxf(p){
 let v=[],put=(...x)=>v.push(...x.map(String));put(0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,9,'$MEASUREMENT',70,1,0,'ENDSEC',0,'SECTION',2,'TABLES',0,'TABLE',2,'LTYPE',70,1,0,'LTYPE',2,'CONTINUOUS',70,0,3,'Solid line',72,65,73,0,40,0,0,'ENDTAB',0,'TABLE',2,'LAYER',70,4);
 for(let [layer,color] of [['0',7],['CUT_OUTER',1],['CUT_INNER',3],['MARK_TEXT',7]])put(0,'LAYER',2,layer,70,0,62,color,6,'CONTINUOUS');
 put(0,'ENDTAB',0,'ENDSEC',0,'SECTION',2,'ENTITIES');
 for(let e of p.ents){put(0,e.type,8,e.layer);if(e.type==='LINE')put(10,e.x1,20,e.y1,30,0,11,e.x2,21,e.y2,31,0);else {put(10,e.x,20,e.y,30,0,40,e.r);if(e.type==='ARC')put(50,e.start,51,e.end)}}
 put(0,'ENDSEC',0,'EOF');return v.join('\n')+'\n';
}
if(typeof module!=='undefined')module.exports={plan,dxf,coneGeometry};
