import * as THREE from 'three';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/controls/OrbitControls.js';
import { buildPark } from './park-geometry.js?v=6';

const surfaces = {
  concrete: ['#a39c8f', '#cec6b6', '#928a7e'],
  wood: ['#8b7e70', '#bd8956', '#4d4038'],
  metal: ['#777975', '#887b70', '#46413d'],
  asphalt: ['#6e706d', '#a8a69f', '#515759'],
  blue: ['#4c7a87', '#d3c2a3', '#3182a0'],
  red: ['#925d52', '#b3a79a', '#69534b']
};
const accents = {
  yellow:'#d9a537', orange:'#d36b32', blue:'#4795b4', red:'#a94c42',
  green:'#6e9879', black:'#383b40', wood:'#ae7e50', slate:'#6d777a', white:'#c3c3b8'
};

function surfaceTexture() {
  const canvas = document.createElement('canvas');
  const size = 128;
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  const image = context.createImageData(size, size);
  let seed = 131;
  for (let i = 0; i < image.data.length; i += 4) {
    seed = (Math.imul(1664525,seed) + 1013904223) >>> 0;
    const value = 241 + (seed >>> 24) % 15;
    image.data.set([value,value,value,255],i);
  }
  context.putImageData(image,0,0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2,2);
  return texture;
}

function palette(model, texture) {
  const [floor, ride, side] = surfaces[model.surface];
  const material = (color, roughness=.89, metalness=0) => new THREE.MeshStandardMaterial({
    color, roughness, metalness, map: roughness > .65 ? texture : null, side: THREE.DoubleSide
  });
  return {
    floor:material(model.site.floorColor || floor),
    ride:material(model.site.rampColor || ride),
    side:material(model.site.sideColor || side),
    ground:material(model.indoor?'#585854':model.site.ground || '#647051'),
    trim:material(model.site.trim || model.trim || '#57616a',.53,.16),
    steel:material('#909b9d',.37,.4),
    asphalt:material('#4c5155'),
    trackLine:material(model.site.lineColor || '#c1b075'),
    wall:material(model.site.wall || '#bbb2a4'),
    accents:Object.fromEntries(Object.entries(accents).map(([k,v])=>[k,material(v)])),
    seams:['wood','metal','blue'].includes(model.surface)
  };
}

export function showParkModel(stage, model) {
  const renderer = new THREE.WebGLRenderer({ antialias:true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.domElement.setAttribute('aria-label','3D-модель. Перетаскивайте для вращения.');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#23303b');
  const texture = surfaceTexture();
  const colors = palette(model,texture);
  const park=buildPark(model,colors);
  scene.add(park);
  const bounds = new THREE.Box3().setFromObject(park);
  const size = bounds.getSize(new THREE.Vector3());
  const focus = bounds.getCenter(new THREE.Vector3());
  focus.y = Math.min(focus.y,.9);
  const span=Math.max(size.x,size.z);
  scene.add(new THREE.HemisphereLight('#e2efff','#81705b',2.1));
  const sun=new THREE.DirectionalLight('#fff0d9',3);
  sun.position.set(-span*.7,span*.94,span*.46);
  sun.castShadow=true;
  sun.shadow.mapSize.set(1536,1536);
  const edge=span*.82;
  Object.assign(sun.shadow.camera,{left:-edge,right:edge,top:edge,bottom:-edge,near:.1,far:span*3});
  sun.shadow.normalBias = .05;
  sun.shadow.bias = -.00018;
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(34,1,span*.012,span*9);
  const controls = new OrbitControls(camera,renderer.domElement);
  controls.enablePan = true;
  controls.maxPolarAngle = Math.PI/2.08;
  controls.minDistance = span*.11;
  controls.maxDistance = span*4.8;
  controls.target.copy(focus);
  let activeView='orbit';
  let hasView=false;
  const render=()=>renderer.render(scene,camera);
  controls.addEventListener('change',render);
  stage.append(renderer.domElement);

  function view(name) {
    activeView=name;
    const direction = name==='top' ? new THREE.Vector3(0,1,.001).normalize() : new THREE.Vector3(.64,.68,.76).normalize();
    const right=new THREE.Vector3(0,1,0).cross(direction).normalize();
    const up=direction.clone().cross(right);
    const halfHeight=Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*.84;
    const halfWidth=halfHeight*camera.aspect;
    let distance=0;
    for(const x of [bounds.min.x,bounds.max.x]){
      for(const y of [bounds.min.y,bounds.max.y]){
        for(const z of [bounds.min.z,bounds.max.z]){
          const corner=new THREE.Vector3(x,y,z).sub(focus);
          const fit=Math.max(Math.abs(corner.dot(right))/halfWidth,Math.abs(corner.dot(up))/halfHeight);
          distance=Math.max(distance,corner.dot(direction)+fit);
        }
      }
    }
    controls.maxDistance=Math.max(span*4.8,distance*1.5);
    camera.far=controls.maxDistance+span*2;
    camera.updateProjectionMatrix();
    controls.target.copy(focus);
    camera.position.copy(focus).addScaledVector(direction,distance);
    hasView=true;
    controls.update();
  }

  function resize() {
    const {clientWidth:w,clientHeight:h}=stage;
    if (!w||!h) return;
    renderer.setSize(w,h);
    const aspect=w/h;
    if (!hasView || Math.abs(aspect-camera.aspect)>.25){
      camera.aspect=aspect;
      camera.updateProjectionMatrix();
      view(activeView);
    } else {
      camera.aspect=aspect;
      camera.updateProjectionMatrix();
    }
    render();
  }

  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  resize();
  return {
    view,
    rotate(direction) {
      camera.position.sub(controls.target)
        .applyAxisAngle(new THREE.Vector3(0,1,0),direction*Math.PI/6)
        .add(controls.target);
      controls.update();
    },
    dispose() {
      observer.disconnect();
      controls.dispose();
      park.traverse(object=>object.geometry?.dispose());
      const {accents,...base}=colors;
      for(const surface of [...Object.values(base),...Object.values(accents)]) surface?.dispose?.();
      texture.dispose();
      sun.shadow.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    }
  };
}
