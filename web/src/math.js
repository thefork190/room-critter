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

// Bound this tabletop/room-scale trial to where depth estimates are useful.
export const MAX_PLACEMENT_METERS=4;
export const MAX_MASK_METERS=5;
export const DEPTH_BIAS_METERS=.035;
export function inPlacementRange(distance){
  return Number.isFinite(distance)&&distance>0&&distance<=MAX_PLACEMENT_METERS;
}
export function sampledDepthState(real,virtual){
  if(!Number.isFinite(real)||real<=0)return 'missing';
  if(real>MAX_MASK_METERS)return 'out of range';
  return virtual>real+DEPTH_BIAS_METERS?'foreground':'behind';
}
