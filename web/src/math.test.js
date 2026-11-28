import {test} from 'node:test';
import assert from 'node:assert/strict';
import {motion,depthMeters,depthIndex,inPlacementRange,sampledDepthState} from './math.js';
test('same path and heading as Android, in meters',()=>{
  assert.deepEqual(motion(0),{x:0,y:0,heading:Math.PI/2});
  for(let i=0;i<100;i++){const p=motion(i/3);assert.ok(Math.abs(p.x)<=.35 && p.y>=0 && p.y<=.015);}
  assert.equal(motion(Math.PI/.7).heading,-Math.PI/2);
});
test('unsigned depth, missing samples and format mismatch',()=>{
  const out=new Float32Array(3);
  assert.ok(depthMeters(new Uint16Array([1250,0,2500]).buffer,3,1,'luminance-alpha',.001,out));
  assert.deepEqual([...out],[1.25,0,2.5]);
  assert.equal(depthMeters(new ArrayBuffer(4),3,1,'float32',1,out),false);
});
test('float depth rejects invalid values',()=>{
  const out=new Float32Array(4);
  assert.ok(depthMeters(new Float32Array([.5,Infinity,-1,NaN]).buffer,2,2,'float32',2,out));
  assert.deepEqual([...out],[1,0,0,0]);
});

test('normalized depth lookup is top-left and rejects samples outside the image',()=>{
  assert.equal(depthIndex(0,0,4,3),0);
  assert.equal(depthIndex(.99,.99,4,3),11);
  assert.equal(depthIndex(.1,.5,4,3),4);
  assert.equal(depthIndex(1,.5,4,3),-1);
  assert.equal(depthIndex(NaN,.5,4,3),-1);
});

test('room-scale placement rejects the far hit shown on device',()=>{
  assert.equal(inPlacementRange(1.2),true);
  assert.equal(inPlacementRange(4),true);
  assert.equal(inPlacementRange(6.8),false);
  assert.equal(inPlacementRange(NaN),false);
});
test('far readings cannot hide the critter; nearby foreground still can',()=>{
  assert.equal(sampledDepthState(5.96,6.77),'out of range');
  assert.equal(sampledDepthState(12.92,6.78),'out of range');
  assert.equal(sampledDepthState(1.1,1.35),'foreground');
  assert.equal(sampledDepthState(1.33,1.35),'behind');
  assert.equal(sampledDepthState(0,1.35),'missing');
});
