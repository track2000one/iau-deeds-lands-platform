import {useEffect,useRef,useState} from 'react';
export const limitZoom=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));
export const wheelScale=(delta:number,mode:number)=>Math.exp(-limitZoom(delta*(mode===1?16:mode===2?160:1),-300,300)*.002);
export const touchDistance=(a:{clientX:number;clientY:number},b:{clientX:number;clientY:number})=>Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
export function useControlledZoom(element:HTMLElement|null,onScale:(factor:number,x:number,y:number)=>void,pinch=true){
 const callback=useRef(onScale);callback.current=onScale;
 const [hint,setHint]=useState(false);
 const suppressClick=useRef(false);
 useEffect(()=>{
  if(!element)return;
  let timer:ReturnType<typeof setTimeout>|undefined,clickTimer:ReturnType<typeof setTimeout>|undefined,lastDistance=0;
  const wheel=(e:WheelEvent)=>{
   if(!e.ctrlKey){setHint(true);clearTimeout(timer);timer=setTimeout(()=>setHint(false),1300);return;}
   e.preventDefault();e.stopPropagation();setHint(false);
   if(e.deltaY)callback.current(wheelScale(e.deltaY,e.deltaMode),e.clientX,e.clientY);
  };
  const touch=(e:TouchEvent)=>{
   if(!pinch||e.touches.length!==2){lastDistance=0;return;}
   e.preventDefault();suppressClick.current=true;clearTimeout(clickTimer);
   const [a,b]=[e.touches[0],e.touches[1]],distance=touchDistance(a,b);
   if(lastDistance>0&&distance>0)callback.current(distance/lastDistance,(a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2);
   lastDistance=distance;
  };
  const end=(e:TouchEvent)=>{lastDistance=0;if(e.touches.length===0&&suppressClick.current){clearTimeout(clickTimer);clickTimer=setTimeout(()=>{suppressClick.current=false;},350);}};
  const click=(e:MouseEvent)=>{if(suppressClick.current){e.preventDefault();e.stopImmediatePropagation();}};
  element.addEventListener('wheel',wheel,{passive:false});
  if(pinch){element.addEventListener('touchstart',touch,{passive:false});element.addEventListener('touchmove',touch,{passive:false});element.addEventListener('touchend',end);element.addEventListener('touchcancel',end);element.addEventListener('click',click,true);}
  return()=>{clearTimeout(timer);clearTimeout(clickTimer);suppressClick.current=false;setHint(false);element.removeEventListener('wheel',wheel);element.removeEventListener('touchstart',touch);element.removeEventListener('touchmove',touch);element.removeEventListener('touchend',end);element.removeEventListener('touchcancel',end);element.removeEventListener('click',click,true);};
 },[element,pinch]);
 return hint;
}
