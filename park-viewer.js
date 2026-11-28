import * as THREE from 'three';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/controls/OrbitControls.js';

const surfaces = {
  concrete: ['#a4a19b', '#ded5ca'], wood: ['#aa845f', '#e2ae79'],
  metal: ['#756b66', '#9d8d81'], asphalt: ['#53606a', '#7e8990'],
  blue: ['#488397', '#85b1b1'], red: ['#845349', '#cd8265']
};

function material(color) {
  return new THREE.MeshStandardMaterial({ color, roughness: .83, side: THREE.DoubleSide });
}

function mesh(geometry, surface) {
  return new THREE.Mesh(geometry, surface);
}

function box(w, h, d, surface, x, y, z) {
  const result = mesh(new THREE.BoxGeometry(w, h, d), surface);
  result.position.set(x, y, z);
  return result;
}

function profiledRamp(width, depth, height, curve, surface) {
  const profile = new THREE.Shape();
  profile.moveTo(-depth / 2, 0);
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    profile.lineTo((t - .5) * depth, curve(t) * height);
  }
  profile.lineTo(depth / 2, 0);
  profile.closePath();
  const geometry = new THREE.ExtrudeGeometry(profile, { depth: width, bevelEnabled: false });
  geometry.translate(0, 0, -width / 2);
  geometry.rotateY(-Math.PI / 2);
  return mesh(geometry, surface);
}

function ringSurface(width, depth, height, surface, pump) {
  const positions = [], indices = [], around = 64, across = 12;
  for (let i = 0; i <= around; i++) {
    const a = i / around * Math.PI * 2;
    for (let j = 0; j <= across; j++) {
      const t = j / across;
      const radius = pump ? .66 + .34 * t : .16 + .84 * t;
      const factor = pump ? 1 + .13 * Math.sin(3 * a) : 1 + .075 * Math.sin(3 * a);
      const elevation = pump
        ? (.22 + .45 * Math.sin(5 * a) ** 2 + .32 * t * Math.cos(2 * a) ** 2) * Math.sin(Math.PI * t) ** .65
        : Math.min(1, Math.max(0, (t - .40) / .52)) ** 2;
      positions.push(Math.cos(a) * width / 2 * radius * factor, elevation * height, Math.sin(a) * depth / 2 * radius * factor);
      if (i && j) {
        const v = i * (across + 1) + j;
        indices.push(v, v - 1, v - across - 2, v, v - across - 2, v - across - 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return mesh(geometry, surface);
}

function makeFigure(type, width, depth, height, surface, trim) {
  switch (type) {
    case 'bank': return profiledRamp(width, depth, height, t => Math.min(1, t * 1.3), surface);
    case 'quarter': return profiledRamp(width, depth, height, t => Math.min(1, (t * 1.14) ** 2.7), surface);
    case 'mini': return profiledRamp(width, depth, height, t => Math.min(1, (Math.abs(2 * t - 1) * 1.12) ** 3.6), surface);
    case 'wave': return profiledRamp(width, depth, height, t => Math.sin(Math.PI * t) ** 2, surface);
    case 'spine': return profiledRamp(width, depth, height, t => 1 - (2 * Math.abs(.5 - t)) ** .65, surface);
    case 'funbox': return profiledRamp(width, depth, height, t => Math.min(1, Math.min(t, 1 - t) * 3.5), surface);
    case 'bowl': return ringSurface(width, depth, height, surface, false);
    case 'pump': return ringSurface(width, depth, height, surface, true);
    case 'ledge': return box(width, height, depth, trim, 0, height / 2, 0);
    case 'stairs': {
      const group = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const step = height * (i + 1) / 4;
        group.add(box(width, step, depth / 4, surface, 0, step / 2, (i - 1.5) * depth / 4));
      }
      return group;
    }
    case 'rail': {
      const group = new THREE.Group();
      group.add(box(width, .07, .075, trim, 0, height, 0));
      for (const x of [-.39, .39]) group.add(box(.065, height, .065, trim, width * x, height / 2, 0));
      return group;
    }
  }
}

export function showParkModel(stage, model) {
  const [width, depth] = model.deck;
  const span = Math.max(width, depth);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor('#1b2533');
  renderer.domElement.setAttribute('aria-label', '3D-модель. Перетаскивайте для вращения.');
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#e8efff', '#465263', 2.2));
  const light = new THREE.DirectionalLight('#fff0dc', 2.4);
  light.position.set(-12, 24, 14);
  scene.add(light);

  const [color, accent] = surfaces[model.surface];
  const ground = material(model.indoor ? '#48434b' : '#3f514e');
  const floor = material(color);
  const figures = material(accent);
  const trim = material(model.trim || '#3e495a');
  scene.add(box(width + 4, .55, depth + 4, ground, 0, -.4, 0));
  scene.add(box(width, .16, depth, floor, 0, -.08, 0));
  for (const [type, x, z, w, d, h, angle = 0] of model.figures) {
    const shape = makeFigure(type, w, d, h, figures, trim);
    shape.position.set(x, .015, z);
    shape.rotation.y = angle * Math.PI / 180;
    scene.add(shape);
  }

  const camera = new THREE.PerspectiveCamera(37, 1, .05, span * 10);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.maxPolarAngle = Math.PI / 2.13;
  controls.minDistance = span * .45;
  controls.maxDistance = span * 4;
  const render = () => renderer.render(scene, camera);
  controls.addEventListener('change', render);
  stage.append(renderer.domElement);
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = stage;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    render();
  };
  const aspect = stage.clientWidth / stage.clientHeight;
  const fit = Math.max(1, .95 / aspect);
  camera.position.set(span * .93 * fit, span * .86 * fit, span * 1.01 * fit);
  controls.target.set(0, .2, 0);
  controls.update();
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  resize();
  return {
    rotate(direction) {
      camera.position.sub(controls.target)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), direction * Math.PI / 6)
        .add(controls.target);
      controls.update();
    },
    dispose() {
      observer.disconnect();
      controls.dispose();
      scene.traverse(object => object.geometry?.dispose());
      for (const surface of [ground, floor, figures, trim]) surface.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    }
  };
}
