// Copyright 2026 Room Critter contributors. SPDX-License-Identifier: Apache-2.0.
import * as T from 'three';
import {WebGPURenderer} from 'three/webgpu';
import {OBJLoader} from 'three/addons/loaders/OBJLoader.js';
import {motion,depthMeters,depthIndex,placementRange,reticleScale,PREFERRED_PLACEMENT_METERS,MAX_MASK_METERS,DEPTH_BIAS_METERS,sampledDepthState} from './math.js';

const $=id=>document.getElementById(id);
const viewport=$('viewport'), enter=$('enter'), overlay=$('overlay');
const cap=$('cap'), preview=$('preview'), status=$('arStatus'), stats=$('stats');
const scene=new T.Scene(), camera=new T.PerspectiveCamera(40,1,.03,30);
camera.position.set(.6,.38,.76); camera.lookAt(0,.08,0);
scene.background=new T.Color(0x183233);
const hemi=new T.HemisphereLight(0xe9fff1,0x5b7955,2.2);
const sun=new T.DirectionalLight(0xffefcf,2.4); sun.position.set(1,2,1);
scene.add(hemi,sun);
const deck=new T.Mesh(new T.CylinderGeometry(.62,.68,.055,64),new T.MeshStandardMaterial({color:0x315f57,roughness:.87}));
deck.position.y=-.029; scene.add(deck);
const origin=new T.Group(); scene.add(origin);
const route=new T.Group(); origin.add(route);

const meterTexture={value:new T.DataTexture(new Float32Array(1),1,1,T.RedFormat,T.FloatType)};
meterTexture.value.needsUpdate=true;
const normMatrix={value:new T.Matrix4()}, useDepth={value:false}, bias={value:DEPTH_BIAS_METERS}, maxMaskDepth={value:MAX_MASK_METERS};
let depthSize='', depthData, depthFrame=null;
const samplePoint=new T.Vector4(), cameraDepthView=new T.Matrix4(), depthProjection=new T.Matrix4();
const arMaterial=new T.MeshStandardMaterial({roughness:.87,side:T.DoubleSide});
arMaterial.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{realDepthTexture:meterTexture,normDepthFromView:normMatrix,useRealDepth:useDepth,depthBias:bias,maxMaskDepth});
  shader.vertexShader='varying vec4 vRoomClip;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvRoomClip = gl_Position;');
  shader.fragmentShader=`
    varying vec4 vRoomClip;
    uniform sampler2D realDepthTexture;
    uniform mat4 normDepthFromView;
    uniform bool useRealDepth;
    uniform float depthBias;
    uniform float maxMaskDepth;
  `+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
    #include <clipping_planes_fragment>
    if (useRealDepth && vRoomClip.w > 0.0) {
      vec2 viewUv = vRoomClip.xy / vRoomClip.w * vec2(0.5,-0.5) + 0.5;
      vec4 mapped = normDepthFromView * vec4(viewUv,0.0,1.0);
      vec2 uv = mapped.xy / mapped.w;
      if (all(greaterThanEqual(uv,vec2(0.0))) && all(lessThan(uv,vec2(1.0)))) {
        float realMeters = texture2D(realDepthTexture,uv).r;
        if (realMeters > 0.0 && realMeters <= maxMaskDepth && vRoomClip.w > realMeters + depthBias) discard;
      }
    }
  `);
};
const previewMaterial=new T.MeshStandardMaterial({roughness:.87,side:T.DoubleSide});
let modelReady=false, supported=false, viewer, ar, session, hitSource, anchor, basePose=null;
let generation=0, mask=true, wantPlace=false, started=performance.now(), lastHud=0, arError='';
const anchorPos=new T.Vector3(), measured=new T.Vector3();
const ring=new T.Mesh(new T.RingGeometry(.032,.044,40),new T.MeshBasicMaterial({color:0xa9ff84,side:T.DoubleSide}));
ring.rotation.x=-Math.PI/2;
const reticle=new T.Group(); reticle.matrixAutoUpdate=false; reticle.visible=false; reticle.add(ring); scene.add(reticle);
const buttons=$('controls');
buttons.addEventListener('beforexrselect',event=>event.preventDefault());

function ui(){
  enter.disabled=!modelReady||!supported||!!session;
  cap.textContent=supported?'Immersive AR available':'AR unavailable here. Try Chrome on Android.';
}
function setMaterial(material){route.traverse(obj=>{if(obj.isMesh)obj.material=material;});}
function animate(time){
  const p=motion(Math.max(0,time-started)/1000);
  route.position.set(p.x,p.y,0); route.rotation.y=p.heading;
}
function sizeViewer(){
  if(!viewer)return;
  const w=viewport.clientWidth,h=viewport.clientHeight;
  if(w&&h){camera.aspect=w/h; camera.updateProjectionMatrix(); viewer.setSize(w,h,false);}
}
new ResizeObserver(sizeViewer).observe(viewport);
async function makeViewer(){
  if(navigator.gpu){
    let candidate;
    try{
      candidate=new WebGPURenderer({antialias:true});
      await candidate.init();
      if(!candidate.backend.isWebGPUBackend)throw Error('No WebGPU backend');
      viewer=candidate; preview.textContent='Viewer: WebGPU';
    }catch{candidate?.dispose();}
  }
  if(!viewer){
    try{viewer=new T.WebGLRenderer({antialias:true});preview.textContent='Viewer: WebGL fallback';}
    catch{preview.textContent='3D preview unavailable in this browser.';return;}
  }
  viewer.setPixelRatio(Math.min(devicePixelRatio,2));
  viewport.replaceChildren(viewer.domElement); sizeViewer();
  viewer.setAnimationLoop(time=>{animate(time);viewer.render(scene,camera);});
}
const arCheck=(async()=>{try{supported=!!(await navigator.xr?.isSessionSupported('immersive-ar'));}catch{} ui();})();
(async()=>{
  try{
    const [model,texture]=await Promise.all([new OBJLoader().loadAsync('./critter.obj'),new T.TextureLoader().loadAsync('./critter.png')]);
    texture.colorSpace=T.SRGBColorSpace; previewMaterial.map=texture; arMaterial.map=texture;
    route.add(model);setMaterial(previewMaterial);await makeViewer();modelReady=true;ui();
  }catch(error){preview.textContent='Could not load the critter: '+error.message;}
})();
void arCheck;
function clearPlacement(){
  generation++;anchor?.delete();anchor=null;basePose=null;wantPlace=false;origin.visible=false;reticle.visible=false;
}
function restore(){
  session=null;hitSource?.cancel();hitSource=null;clearPlacement();
  useDepth.value=false;lastHud=0;overlay.classList.remove('xr');
  ar?.setAnimationLoop(null);
  scene.background=new T.Color(0x183233);deck.visible=true;origin.visible=true;origin.position.set(0,0,0);
  setMaterial(previewMaterial);started=performance.now();sizeViewer();
  viewer?.setAnimationLoop(time=>{animate(time);viewer.render(scene,camera);});ui();
}
function readDepth(frame,view){
  useDepth.value=false;depthFrame=null;
  if(!view)return 'no camera pose';
  if(typeof frame.getDepthInformation!=='function')return 'API unavailable';
  try{
    if(session.depthUsage!=='cpu-optimized')return 'not enabled by browser';
    const info=frame.getDepthInformation(view);
    if(!info)return 'waiting for a depth frame';
    const {width,height}=info;
    if(width<=0||height<=0||width*height>2048*2048)return 'unsupported depth size';
    const key=width+'×'+height;
    if(depthSize!==key){
      depthSize=key;depthData=new Float32Array(width*height);
      meterTexture.value.dispose();
      const tex=new T.DataTexture(depthData,width,height,T.RedFormat,T.FloatType);
      tex.minFilter=tex.magFilter=T.NearestFilter;
      meterTexture.value=tex;
    }
    if(!depthMeters(info.data,width,height,session.depthDataFormat,info.rawValueToMeters,depthData))return 'unsupported depth format';
    normMatrix.value.fromArray(info.normDepthBufferFromNormView.matrix);
    meterTexture.value.needsUpdate=true;useDepth.value=mask;
    depthFrame={width,height,view};
    return key+' / '+session.depthDataFormat;
  }catch(error){return 'unavailable ('+(error?.name??'unknown')+')';}
}
function depthProbe(){
  if(!depthFrame||!origin.visible)return '–';
  const {width,height,view}=depthFrame;
  cameraDepthView.fromArray(view.transform.inverse.matrix);
  depthProjection.fromArray(view.projectionMatrix);
  samplePoint.set(origin.position.x+route.position.x,origin.position.y+route.position.y+.1,origin.position.z,1);
  samplePoint.applyMatrix4(cameraDepthView);
  const virtual=-samplePoint.z;
  samplePoint.applyMatrix4(depthProjection);
  if(virtual<=0||samplePoint.w<=0)return 'offscreen';
  const x=.5+.5*samplePoint.x/samplePoint.w,y=.5-.5*samplePoint.y/samplePoint.w;
  if(x<0||x>=1||y<0||y>=1)return 'offscreen';
  samplePoint.set(x,y,0,1).applyMatrix4(normMatrix.value);
  const i=depthIndex(samplePoint.x/samplePoint.w,samplePoint.y/samplePoint.w,width,height);
  const real=i<0?0:depthData[i];
  const state=sampledDepthState(real,virtual);
  if(state==='missing')return 'no real sample at critter';
  return 'real '+real.toFixed(2)+' m / critter '+virtual.toFixed(2)+' m'+
    (state==='foreground'?' (foreground)':state==='out of range'?' (too far; ignored)':'');
}
function place(hit,pose){
  const p=pose.transform.position;
  origin.position.set(p.x,p.y,p.z);origin.visible=true;
  basePose=origin.position.clone();started=performance.now();arError='';
  const placement=++generation;
  if(typeof hit.createAnchor==='function'){
    try{
      hit.createAnchor().then(a=>{
        if(!session||placement!==generation){a.delete();return;}
        anchor=a;
      }).catch(()=>{if(placement===generation)arError='Anchor rejected; using fixed pose';});
    }catch{arError='Anchor unavailable; using fixed pose';}
  }else{arError='Anchors unavailable; using fixed pose';}
}
function drawAR(time,frame){
  if(!frame||!session)return;
  const space=ar.xr.getReferenceSpace();
  if(!space)return;
  const pose=frame.getViewerPose(space);
  const hit=hitSource&&pose?frame.getHitTestResults(hitSource)[0]:null;
  const hitPose=hit?.getPose(space);
  const h=hitPose?.transform.position,c=pose?.transform.position;
  const hitDistance=h&&c?Math.hypot(h.x-c.x,h.y-c.y,h.z-c.z):NaN;
  const range=placementRange(hitDistance);
  const placeable=range!=='none';
  reticle.visible=placeable&&!basePose;
  if(reticle.visible){
    reticle.matrix.fromArray(hitPose.transform.matrix);reticle.matrixWorldNeedsUpdate=true;
    ring.scale.setScalar(reticleScale(hitDistance));
    ring.material.color.setHex(range==='far'?0xffbd62:0xa9ff84);
  }
  if(wantPlace){wantPlace=false;if(!basePose&&placeable)place(hit,hitPose);}
  let anchorTracked=false;
  if(anchor&&pose){
    const p=frame.getPose(anchor.anchorSpace,space)?.transform.position;
    if(p){anchorTracked=true;anchorPos.set(p.x,p.y,p.z);origin.position.copy(anchorPos);}
  }
  origin.visible=!!basePose&&!!pose&&(!anchor||anchorTracked);
  const depth=readDepth(frame,pose?.views[0]);
  animate(time);
  if(time-lastHud>180){
    lastHud=time;
    status.textContent=!pose?'Tracking lost. Move slowly and look for texture.':basePose?'Placed. Walk sideways and check alignment.':range==='far'?'Far surface. Tap to place, or aim within '+PREFERRED_PLACEMENT_METERS+' m for a clearer test.':placeable?'Tap to place the critter.':'No surface hit yet. Scan a textured surface slowly.';
    measured.copy(origin.position);
    const coords=basePose?[measured.x,measured.y,measured.z].map(n=>n.toFixed(2)).join(', ')+' m':'–';
    const anchorState=anchor?(anchorTracked?'tracked':'temporarily lost'):(basePose?'fixed pose':'not placed');
    stats.textContent='Pose: '+(pose?(pose.emulatedPosition?'emulated':'tracked'):'unavailable')+' | Hit: '+(placeable?hitDistance.toFixed(2)+' m'+(range==='far'?' (far)':''):'none')+'\nAnchor: '+anchorState+' | Position: '+coords+'\nAnchor offset: '+(anchorTracked?((anchorPos.distanceTo(basePose))*100).toFixed(1)+' cm':'–')+'\nDepth: '+depth+' | Mask: '+(useDepth.value?'on':'off')+'\nAt critter: '+depthProbe()+(arError?'\n'+arError:'');
  }
  ar.render(scene,camera);
}
let starting=false;
enter.addEventListener('click',async()=>{
  if(session||starting)return;
  starting=true;enter.disabled=true;cap.textContent='Starting AR…';
  let next;
  try{
    // Request in the user gesture. Depth is optional: placement still works without it.
    next=await navigator.xr.requestSession('immersive-ar',{
      requiredFeatures:['hit-test'],
      optionalFeatures:['anchors','depth-sensing','dom-overlay'],
      domOverlay:{root:overlay},
      depthSensing:{usagePreference:['cpu-optimized'],dataFormatPreference:['luminance-alpha','unsigned-short','float32']}
    });
    session=next;next.addEventListener('end',restore,{once:true});next.addEventListener('select',()=>{wantPlace=true;});
    overlay.classList.add('xr');status.textContent='Starting camera…';stats.textContent='Waiting for first frame';
    if(!ar){ar=new T.WebGLRenderer({alpha:true,antialias:true});ar.xr.enabled=true;ar.xr.setReferenceSpaceType('local');}
    viewer?.setAnimationLoop(null);scene.background=null;deck.visible=false;clearPlacement();setMaterial(arMaterial);
    await ar.xr.setSession(next);
    if(session!==next)return;
    const viewerSpace=await next.requestReferenceSpace('viewer');
    if(session!==next)return;
    const requested=await next.requestHitTestSource({space:viewerSpace});
    if(session!==next){requested.cancel();return;}
    hitSource=requested;ar.setAnimationLoop(drawAR);
  }catch(error){
    if(next){try{await next.end();}catch{if(session===next)restore();}}
    cap.textContent='Could not start AR: '+(error.message||error.name);
  }finally{starting=false;enter.disabled=!modelReady||!supported||!!session;}
});
$('reset').onclick=clearPlacement;
$('exit').onclick=()=>session?.end().catch(()=>{});
$('mask').onclick=()=>{mask=!mask;$('mask').setAttribute('aria-pressed',String(mask));$('mask').textContent='Occlusion '+(mask?'on':'off');};
