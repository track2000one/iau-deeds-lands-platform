import React from 'react';
import './DigitalTwinSelection.css';
export function DigitalTwinSelectionPulse({x,y}:{x:number;y:number}){
 return <g className="twin-selected-halo" data-testid="twin-svg-selection-pulse" aria-hidden="true" pointerEvents="none">
   <circle cx={x} cy={y} r="18" fill="none" stroke="#ef4444" strokeWidth="3" className="twin-selection-ring"/>
   <circle cx={x} cy={y} r="8" fill="#ef4444" stroke="white" strokeWidth="2" className="twin-selected-core"/>
 </g>;
}
