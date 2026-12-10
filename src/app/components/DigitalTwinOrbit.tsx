import React,{useEffect,useMemo,useRef,useState} from 'react';
import type { DigitalTwinFeature } from '../api/digitalTwin';
import { displayHeight,simplePlanRings } from '../utils/digitalTwinProjection';
import { cameraMatrix,clamp,orbitAngle,meshFootprint,pickColor,decodePick,type Point2 } from '../utils/digitalTwin3D';
import { useControlledZoom, touchDistance } from '../utils/digitalTwinZoom';
import { selectedColor,selectionAnchor } from '../utils/digitalTwinSelection';
import './DigitalTwinSelection.css';
import { Button } from './ui/button';

type Props={url:string;size:{width:number;height:number};features:DigitalTwinFeature[];selectedId?:string;featureColor:(f:DigitalTwinFeature)=>string;buildingVisual?:(f:DigitalTwinFeature)=>{floors?:number|null;notExisting:boolean};onSelect:(id:string)=>void;onEmpty:()=>void;onFallback:()=>void};
type Scene={triangles:Float32Array;lines:Float32Array;points:Float32Array;ids:string[];raised:number;symbolic:number;flat:number;selectedAnchor:number[]|null};
const rgb=(hex:string)=>{const n=/^#[0-9a-f]{6}$/i.test(hex)?parseInt(hex.slice(1),16):0x94a3b8;return [(n>>16&255)/255,(n>>8&255)/255,(n&255)/255];};
const vertex=(out:number[],p:number[],color:number[],pick:number[],uv=[0,0],texture=0)=>out.push(...p,...color,...pick.slice(0,3),...uv,texture);
function buildScene({size,features,selectedId,featureColor,buildingVisual}:Props):Scene{
 const triangles:number[]=[],lines:number[]=[],points:number[]=[],ids:string[]=[];
 const w=size.width/1600,h=size.height/1600;
 const world=(x:number,y:number):Point2=>[x*w-w/2,y*h-h/2];
 const ground=[[-w/2,0,-h/2],[w/2,0,-h/2],[w/2,0,h/2],[-w/2,0,h/2]];
 const uv=[[0,0],[1,0],[1,1],[0,1]];
 [0,1,2,0,2,3].forEach(i=>vertex(triangles,ground[i],[1,1,1],[0,0,0],uv[i],1));
 let raised=0,symbolic=0,flat=0;let selectedAnchor:number[]|null=null;
 for(const f of features){
  ids.push(f.id);const pick=[...pickColor(ids.length)],selected=f.id===selectedId,c=selected?rgb(selectedColor):rgb(featureColor(f));
  const meta=buildingVisual?.(f),height=f.kind==='building'?displayHeight(meta?.floors,meta?.notExisting):{depth:0,source:'flat'};
  const y=height.depth/1600;
  const rings=simplePlanRings(f.geometry.type,f.geometry.coordinates,size).filter(r=>r.length<=200);
  let solid=false;
  for(const ring of rings){
   const footprint=ring.map(([x,z])=>world(x/size.width,z/size.height));
   const mesh=meshFootprint(footprint,y);
   if(!mesh)continue;
   solid=true;
   for(let i=0;i<mesh.roof.length;i+=3){const p=mesh.roof.slice(i,i+3);p[1]+=.001;vertex(triangles,p,c,pick);}
   for(const wall of mesh.walls)for(let i=0;i<wall.positions.length;i+=3)vertex(triangles,wall.positions.slice(i,i+3),c.map(v=>v*wall.shade),pick);
   footprint.forEach((a,i)=>{const b=footprint[(i+1)%footprint.length];for(const p of [a,b])vertex(lines,[p[0],y+.002,p[1]],selected?[1,1,1]:c.map(v=>v*.65),pick);});
  }
  if(selected){const a=selectionAnchor(f.geometry.type,f.geometry.coordinates);if(a&&a.every(v=>v>=0&&v<=1)){const [x,z]=world(...a);selectedAnchor=[x,solid?y+.003:.004,z];}}
  if(solid&&y>0){raised++;if(height.source==='symbolic')symbolic++;}
  else {
   flat++;
   if(!solid){
    const coords=f.geometry.coordinates;
    if(f.geometry.type==='Point'&&Array.isArray(coords)&&coords.length===2&&coords.every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1)){const [x,z]=world(coords[0],coords[1]);vertex(points,[x,.004,z],c,pick);}
    else{
     const polygons=f.geometry.type==='Polygon'?[coords]:f.geometry.type==='MultiPolygon'&&Array.isArray(coords)?coords:[];
     for(const polygon of polygons){if(!Array.isArray(polygon))continue;for(const ring of polygon){if(!Array.isArray(ring)||ring.length<4||!ring.every(p=>Array.isArray(p)&&p.length===2&&p.every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1)))continue;
      for(let i=1;i<ring.length;i++)for(const p of [ring[i-1],ring[i]]){const [x,z]=world(p[0],p[1]);vertex(lines,[x,.003,z],c,pick);}
     }}
    }
   }
  }
 }
 return {triangles:new Float32Array(triangles),lines:new Float32Array(lines),points:new Float32Array(points),ids,raised,symbolic,flat,selectedAnchor};
}
const VS=`attribute vec3 aPosition;attribute vec3 aColor;attribute vec3 aPick;attribute vec2 aUV;attribute float aTexture;uniform mat4 uCamera;varying vec3 vColor;varying vec3 vPick;varying vec2 vUV;varying float vTexture;void main(){gl_Position=uCamera*vec4(aPosition,1.);gl_PointSize=10.;vColor=aColor;vPick=aPick;vUV=aUV;vTexture=aTexture;}`;
const FS=`precision mediump float;uniform sampler2D uImage;uniform bool uPicking;varying vec3 vColor;varying vec3 vPick;varying vec2 vUV;varying float vTexture;void main(){if(uPicking){gl_FragColor=vec4(vPick,1.);return;}gl_FragColor=vec4(vTexture>.5?texture2D(uImage,vUV).rgb*.82:vColor,1.);}`;
export function DigitalTwinOrbit(props:Props){
 const canvas=useRef<HTMLCanvasElement|null>(null);
 const pulse=useRef<HTMLDivElement|null>(null);
 const [zoomSurface,setZoomSurface]=useState<HTMLCanvasElement|null>(null);
 const attachCanvas=React.useCallback((node:HTMLCanvasElement|null)=>{canvas.current=node;setZoomSurface(node);},[]);
 const fingers=useRef(new Map<number,{clientX:number;clientY:number}>());
 const pinchDistance=useRef(0);
 const gesture=useRef(false);
 const drawRef=useRef<((pick?:boolean)=>void)|null>(null);
 const pickRef=useRef<((x:number,y:number)=>number)|null>(null);
 const scene=useMemo(()=>buildScene(props),[props.features,props.size.width,props.size.height,props.selectedId,props.featureColor,props.buildingVisual]);
 const [yaw,setYaw]=useState(0),[pitch,setPitch]=useState(55),[zoom,setZoom]=useState(1);
 const zoomHint=useControlledZoom(zoomSurface,factor=>setZoom(v=>clamp(v*factor,.65,3)),false);
 const [error,setError]=useState(''),[ready,setReady]=useState(false),[retry,setRetry]=useState(0);
 const camera=useRef({yaw,pitch,zoom});camera.current={yaw,pitch,zoom};
 const drag=useRef<{x:number;y:number;lastX:number;lastY:number;moved:boolean}|null>(null);
 useEffect(()=>{
  const el=canvas.current;if(!el)return;
  const gl=el.getContext('webgl',{alpha:false,antialias:false,depth:true,preserveDrawingBuffer:false});
  if(!gl){setError('العرض ثلاثي الأبعاد غير مدعوم على هذا الجهاز');return;}
  let disposed=false,program:WebGLProgram|null=null,texture:WebGLTexture|null=null;
  const buffers:WebGLBuffer[]=[],shaders:WebGLShader[]=[];
  const cleanup=()=>{drawRef.current=null;pickRef.current=null;buffers.forEach(b=>gl.deleteBuffer(b));shaders.forEach(s=>gl.deleteShader(s));if(program)gl.deleteProgram(program);if(texture)gl.deleteTexture(texture);};
  const fail=()=>{if(!disposed){setReady(false);setError('تعذر تشغيل المشهد ثلاثي الأبعاد. يمكنك العودة إلى العرض المسطح.');}};
  setReady(false);setError('');
  let observer:ResizeObserver|undefined;
  const lost=(e:Event)=>{e.preventDefault();fail();};
  el.addEventListener('webglcontextlost',lost);
  try{
   const compile=(type:number,source:string)=>{const s=gl.createShader(type);if(!s)throw Error('shader');shaders.push(s);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error('compile');return s;};
   program=gl.createProgram();if(!program)throw Error('program');
   gl.attachShader(program,compile(gl.VERTEX_SHADER,VS));gl.attachShader(program,compile(gl.FRAGMENT_SHADER,FS));gl.linkProgram(program);
   if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('link');
   gl.useProgram(program);
   const attrs=[['aPosition',3,0],['aColor',3,3],['aPick',3,6],['aUV',2,9],['aTexture',1,11]] as const;
   const locs=attrs.map(([name,count,offset])=>({loc:gl.getAttribLocation(program!,name),count,offset}));
   const cameraLoc=gl.getUniformLocation(program,'uCamera'),pickLoc=gl.getUniformLocation(program,'uPicking');
   const imageLoc=gl.getUniformLocation(program,'uImage');
   const batches=([[scene.triangles,gl.TRIANGLES],[scene.lines,gl.LINES],[scene.points,gl.POINTS]] as const).map(([data,mode])=>{
    const buffer=gl.createBuffer();if(!buffer)throw Error('buffer');buffers.push(buffer);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);return {buffer,mode,count:data.length/12};
   });
   texture=gl.createTexture();if(!texture)throw Error('texture');
   gl.bindTexture(gl.TEXTURE_2D,texture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   const draw=(picking=false)=>{
    if(disposed||gl.isContextLost())return;
    const ratio=Math.min(window.devicePixelRatio||1,2),w=Math.max(1,Math.round(el.clientWidth*ratio)),h=Math.max(1,Math.round(el.clientHeight*ratio));
    if(el.width!==w||el.height!==h){el.width=w;el.height=h;}
    gl.viewport(0,0,w,h);gl.clearColor(picking?0:.035,picking?0:.07,picking?0:.12,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.BLEND);gl.disable(gl.DITHER);gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(imageLoc,0);
    const c=camera.current,matrix=cameraMatrix(c.yaw,c.pitch,c.zoom,w/h,.78);gl.uniformMatrix4fv(cameraLoc,false,matrix);gl.uniform1i(pickLoc,picking?1:0);
    if(!picking&&pulse.current&&scene.selectedAnchor){
      const [x,y,z]=scene.selectedAnchor;
      const px=matrix[0]*x+matrix[4]*y+matrix[8]*z+matrix[12],py=matrix[1]*x+matrix[5]*y+matrix[9]*z+matrix[13];
      pulse.current.style.left=((px+1)*50)+'%';pulse.current.style.top=((1-py)*50)+'%';
      pulse.current.style.visibility=Math.abs(px)<=1&&Math.abs(py)<=1?'visible':'hidden';
    }
    for(const batch of batches){gl.bindBuffer(gl.ARRAY_BUFFER,batch.buffer);for(const a of locs){if(a.loc>=0){gl.enableVertexAttribArray(a.loc);gl.vertexAttribPointer(a.loc,a.count,gl.FLOAT,false,48,a.offset*4);}}gl.drawArrays(batch.mode,0,batch.count);}
   };
   const img=new Image();img.onload=()=>{
    if(disposed)return;
    try{
     // Bound GPU texture size without modifying the stored source.
     const max=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),4096),factor=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));
     let source:TexImageSource=img;
     if(factor<1){const temp=document.createElement('canvas');temp.width=Math.max(1,Math.round(img.naturalWidth*factor));temp.height=Math.max(1,Math.round(img.naturalHeight*factor));const ctx=temp.getContext('2d');if(!ctx)throw Error('texture resize');ctx.drawImage(img,0,0,temp.width,temp.height);source=temp;}
     gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);if(gl.getError()!==gl.NO_ERROR)throw Error('texture');
     drawRef.current=draw;pickRef.current=(x,y)=>{draw(true);const r=el.getBoundingClientRect(),pixel=new Uint8Array(4);const px=clamp(Math.floor((x-r.left)*el.width/r.width),0,el.width-1),py=clamp(el.height-1-Math.floor((y-r.top)*el.height/r.height),0,el.height-1);gl.readPixels(px,py,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);draw();return decodePick(pixel);};
     observer=new ResizeObserver(()=>draw());observer.observe(el);draw();setReady(true);
    }catch{fail();}
   };img.onerror=fail;img.src=props.url;
  }catch{fail();}
  return()=>{disposed=true;observer?.disconnect();el.removeEventListener('webglcontextlost',lost);cleanup();};
 },[scene,props.url,retry]);
 useEffect(()=>{drawRef.current?.();},[yaw,pitch,zoom]);
 return <div dir="rtl" className="flex h-full min-h-0 flex-col bg-slate-950">
  <div className="flex flex-wrap items-center gap-3 p-2 text-xs">
   <label className="flex items-center gap-1">الدوران <input aria-label="دوران الكاميرا" type="range" min={0} max={359} value={yaw} onChange={e=>setYaw(Number(e.target.value))}/>{Math.round(yaw)}°</label>
   <label className="flex items-center gap-1">الارتفاع <input aria-label="ارتفاع الكاميرا" type="range" min={20} max={85} value={pitch} onChange={e=>setPitch(Number(e.target.value))}/>{Math.round(pitch)}°</label>
   <label className="flex items-center gap-1">التكبير <input aria-label="تكبير المشهد" type="range" min={.65} max={3} step={.05} value={zoom} onChange={e=>setZoom(Number(e.target.value))}/>{Math.round(zoom*100)}%</label>
   <Button size="sm" variant="outline" className="bg-slate-800 text-white" onClick={()=>{setYaw(0);setPitch(55);setZoom(1);}}>إعادة ضبط الكاميرا</Button>
  </div>
  <p className="px-3 py-1 text-xs text-amber-200">مجسمات توضيحية غير مساحية · {scene.raised} مبنى بارز ({scene.symbolic} ارتفاع رمزي) · {scene.flat} شكل مسطح/نقطة/حدود. الأشكال ذات الفراغات أو غير القابلة للتثليث تعرض كحدود فقط.</p>
  {error&&<div role="alert" className="p-3 text-sm text-amber-200">{error}<Button size="sm" onClick={props.onFallback}>العودة إلى 2D</Button><Button size="sm" variant="outline" onClick={()=>setRetry(v=>v+1)}>إعادة المحاولة</Button></div>}
  {!ready&&!error&&<p className="p-2 text-xs">جارٍ تجهيز المشهد...</p>}
  <div className="relative min-h-0 flex flex-1 overflow-hidden">
  {zoomHint&&<div className="pointer-events-none absolute inset-x-2 top-2 z-10 flex justify-center"><span className="rounded-lg bg-slate-950/90 px-3 py-2 text-sm text-white">اضغط Ctrl مع عجلة الفأرة لتكبير المشهد</span></div>}
  {scene.selectedAnchor&&!error&&<div ref={pulse} key={props.selectedId} data-testid="twin-3d-selection-pulse" aria-hidden="true" className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2" style={{visibility:'hidden'}}><div className="twin-selection-badge"/></div>}
  <canvas ref={attachCanvas} aria-label="مشهد ثلاثي الأبعاد للمخطط؛ استخدم أشرطة الكاميرا أو قائمة المباني للتحديد" className="min-h-0 w-full flex-1 cursor-grab bg-slate-950 active:cursor-grabbing" style={{touchAction:'none',visibility:error?'hidden':'visible'}}
    onPointerDown={e=>{
      if(!ready)return;
      e.currentTarget.setPointerCapture(e.pointerId);
      fingers.current.set(e.pointerId,{clientX:e.clientX,clientY:e.clientY});
      if(fingers.current.size===1){gesture.current=false;drag.current={x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,moved:false};}
      else{gesture.current=true;drag.current=null;const [a,b]=[...fingers.current.values()];pinchDistance.current=touchDistance(a,b);}
    }}
    onPointerMove={e=>{
      if(!fingers.current.has(e.pointerId))return;
      fingers.current.set(e.pointerId,{clientX:e.clientX,clientY:e.clientY});
      if(fingers.current.size>=2){const [a,b]=[...fingers.current.values()],distance=touchDistance(a,b);if(distance>0&&pinchDistance.current>0){const factor=distance/pinchDistance.current;setZoom(v=>clamp(v*factor,.65,3));}pinchDistance.current=distance;return;}
      if(gesture.current)return;
      const d=drag.current;if(!d)return;const dx=e.clientX-d.lastX,dy=e.clientY-d.lastY;
      if(Math.hypot(e.clientX-d.x,e.clientY-d.y)>5)d.moved=true;
      if(d.moved){setYaw(v=>orbitAngle(v+dx*.35));setPitch(v=>clamp(v-dy*.25,20,85));}d.lastX=e.clientX;d.lastY=e.clientY;
    }}
    onPointerUp={e=>{if(!fingers.current.delete(e.pointerId))return;pinchDistance.current=0;const d=drag.current;drag.current=null;if(gesture.current||!d||d.moved)return;const id=pickRef.current?.(e.clientX,e.clientY)||0;const feature=scene.ids[id-1];if(feature)props.onSelect(feature);else props.onEmpty();}}
    onPointerCancel={e=>{fingers.current.delete(e.pointerId);pinchDistance.current=0;drag.current=null;gesture.current=true;}}
    onLostPointerCapture={e=>{if(fingers.current.delete(e.pointerId)){pinchDistance.current=0;drag.current=null;gesture.current=true;}}}/>
  </div>
  <p className="p-2 text-xs text-slate-400">اسحب لتدوير المشهد، واضغط على المجسم لفتح بياناته. للتكبير Ctrl + عجلة الفأرة أو إصبعان على الجوال. ألوان الطبقات من الفلاتر الحالية.</p>
 </div>;
}
