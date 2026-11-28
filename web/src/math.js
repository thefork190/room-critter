// Copyright 2026 Room Critter contributors. SPDX-License-Identifier: Apache-2.0.
export function motion(seconds){
  const phase=seconds*.7;
  return {x:.35*Math.sin(phase),y:.015*Math.abs(Math.sin(seconds*6)),
    heading:Math.cos(phase)>=0?Math.PI/2:-Math.PI/2};
}
export function depthMeters(buffer,width,height,format,scale,target){
  const n=width*height;
  if (!Number.isSafeInteger(n)||n<=0||target.length!==n||!Number.isFinite(scale)||scale<=0) return false;
  let input;
  if(format==='float32'&&buffer.byteLength===n*4) input=new Float32Array(buffer);
  else if((format==='luminance-alpha'||format==='unsigned-short')&&buffer.byteLength===n*2) input=new Uint16Array(buffer);
  else return false;
  for(let i=0;i<n;i++){const value=input[i]*scale;target[i]=Number.isFinite(value)&&value>0?value:0;}
  return true;
}

export function depthIndex(x,y,width,height){
  if(!(x>=0&&x<1&&y>=0&&y<1))return -1;
  return Math.floor(y*height)*width+Math.floor(x*width);
}

// Prefer nearby room-scale placement without suppressing valid distant hits.
export const PREFERRED_PLACEMENT_METERS=4;
export const MAX_MASK_METERS=5;
export const DEPTH_BIAS_METERS=.035;
export function placementRange(distance){
  if(!Number.isFinite(distance)||distance<=0)return 'none';
  return distance<=PREFERRED_PLACEMENT_METERS?'near':'far';
}
export function reticleScale(distance){
  return Math.max(1, Math.min(4,distance/1.6));
}
export function sampledDepthState(real,virtual){
  if(!Number.isFinite(real)||real<=0)return 'missing';
  if(real>MAX_MASK_METERS)return 'out of range';
  return virtual>real+DEPTH_BIAS_METERS?'foreground':'behind';
}
