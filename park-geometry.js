import * as THREE from 'three';

const tau = 2 * Math.PI;
const radians = degrees => degrees * Math.PI / 180;
const point = (x, y, z) => new THREE.Vector3(x, y, z);

function solid(geometry, material) {
  const part = new THREE.Mesh(geometry, material);
  part.castShadow = true;
  part.receiveShadow = true;
  return part;
}

function box(width, height, depth, material, x = 0, y = 0, z = 0) {
  const part = solid(new THREE.BoxGeometry(width, height, depth), material);
  part.position.set(x, y, z);
  return part;
}

function bar(a, b, radius, material) {
  const delta = b.clone().sub(a);
  const part = solid(new THREE.CylinderGeometry(radius, radius, delta.length(), 8), material);
  part.position.copy(a).lerp(b, .5);
  part.quaternion.setFromUnitVectors(point(0, 1, 0), delta.normalize());
  return part;
}

function tube(points, radius, material, closed = false) {
  const path = new THREE.CatmullRomCurve3(points, closed);
  return solid(new THREE.TubeGeometry(path, Math.min(144, points.length * 2), radius, 6, closed), material);
}

function surfaceGrid(columns, rows, sample, material) {
  const positions = [], uv = [], indices = [];
  for (let i = 0; i <= columns; i++) {
    for (let j = 0; j <= rows; j++) {
      positions.push(...sample(i / columns, j / rows));
      uv.push(i / columns, j / rows);
      if (i && j) {
        const v = i * (rows + 1) + j;
        indices.push(v, v - 1, v - rows - 1, v - 1, v - rows - 2, v - rows - 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const surface = solid(geometry, material);
  surface.receiveShadow = false;
  return surface;
}

function footprint(width, depth, corner = 1) {
  const x = width / 2, z = depth / 2;
  const c = Math.min(corner, x / 2, z / 2);
  return [[-x+c,-z], [x-c,-z], [x,-z+c], [x,z-c], [x-c,z], [-x+c,z], [-x,z-c], [-x,-z+c]];
}

function slab(outline, holes, thickness, surface) {
  const toPoints = list => list.map(([x, z]) => new THREE.Vector2(x, -z));
  const shape = new THREE.Shape(toPoints(outline));
  shape.holes = holes.map(hole => new THREE.Path(toPoints(hole)));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, -thickness, 0);
  const positions = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  geometry.computeBoundingBox();
  const {min,max} = geometry.boundingBox;
  for(let i=0;i<uv.count;i++){
    uv.setXY(i, (positions.getX(i)-min.x)/(max.x-min.x), (positions.getZ(i)-min.z)/(max.z-min.z));
  }
  const result = solid(geometry, surface);
  result.castShadow = false;
  return result;
}

const transition = t => 1 - Math.sqrt(Math.max(0, 1 - t * t));
const profiles = {
  quarter: t => transition(Math.min(1, t / .82)),
  bank: t => Math.min(1, t / .82),
  mini: t => transition(Math.min(1, Math.max(0, (Math.abs(2*t-1) - .28) / .58))),
  spine: t => transition(1 - Math.abs(2*t-1)),
  wave: t => Math.sin(Math.PI*t) ** 2,
  funbox: t => Math.min(1, 3.25 * Math.min(t, 1-t)),
  hip: t => Math.min(1, 3 * Math.min(t, 1-t))
};

function ramp(type, w, d, h, colors, guard) {
  const group = new THREE.Group(), height = profiles[type];
  const surface = (u, v) => [
    (u - .5) * w,
    h * height(v) * (type === 'hip' ? Math.min(1, 5 * Math.min(u, 1-u)) : 1),
    (v - .5) * d
  ];
  group.add(surfaceGrid(type === 'hip' ? 20 : 10, 52, surface, colors.ride));
  for (const u of [0, 1]) {
    group.add(surfaceGrid(1, 52, (t, v) => {
      const [x,y,z] = surface(u,v);
      return [x, t*y, z];
    }, colors.side));
  }
  for (const v of [0, 1]) {
    const [,y,z] = surface(.5, v);
    if (y > .04) group.add(box(w, y, .055, colors.side, 0, y/2, z));
  }

  const lips = type === 'mini' ? [.07,.93] : type === 'quarter' ? [.82] : type === 'spine' ? [.5] : [];
  for (const v of lips) {
    const [,y,z] = surface(.5,v);
    group.add(bar(point(-w/2,y+.026,z), point(w/2,y+.026,z), .032, colors.steel));
  }
  if (guard && ['quarter', 'bank', 'mini'].includes(type)) {
    for (const v of type === 'mini' ? [0,1] : [1]) {
      const [,y,z] = surface(.5,v);
      group.add(railing([[-w/2,y,z],[w/2,y,z]], .87, colors.trim));
    }
  }

  if (colors.seams) {
    const seams = Math.ceil(w / 1.6);
    for (let i = 1; i < seams; i++) {
      const coords = Array.from({ length: 41 }, (_, j) => {
        const [x,y,z] = surface(i/seams,j/40);
        return point(x,y+.007,z);
      });
      group.add(tube(coords, .009, colors.side));
    }
  }
  return group;
}

function railing(coords, height, material) {
  const group = new THREE.Group();
  for (let i = 1; i < coords.length; i++) {
    const a = point(...coords[i-1]), b = point(...coords[i]);
    const segments = Math.max(1, Math.ceil(a.distanceTo(b) / 1.55));
    const rise = point(0, height, 0);
    group.add(bar(a.clone().add(rise), b.clone().add(rise), .028, material));
    for (let j = i === 1 ? 0 : 1; j <= segments; j++) {
      const p = a.clone().lerp(b,j/segments);
      group.add(bar(p,p.clone().add(rise), .027, material));
    }
  }
  return group;
}

function streetFigure(type, w, d, h, colors) {
  const group = new THREE.Group();
  if (type === 'stairs') {
    const steps = Math.max(3, Math.round(h/.17));
    for (let i = 0; i < steps; i++) {
      const rise = h * (i+1)/steps;
      group.add(box(w,rise,d/steps,colors.ride,0,rise/2,(i+.5)*d/steps-d/2));
    }
    return group;
  }
  if (type === 'rail' || type === 'downrail') {
    const a = point(-w/2,.015,0);
    const b = point(w/2,type === 'downrail' ? d : .015,0);
    return railing([a.toArray(),b.toArray()],h,colors.trim);
  }
  const top = type === 'hubba' ? box(w,.12,d,colors.trim,0,h,0) : box(w,.075,d,colors.trim,0,h-.037,0);
  if (type === 'hubba') {
    const wedge = ramp('bank', d,w,h-.04,colors,false);
    wedge.rotation.y = Math.PI/2;
    group.add(wedge);
    top.rotation.z = Math.atan2(h,w);
    top.position.y = h*.57;
  } else {
    group.add(box(w-.055,h-.045,Math.max(.06,d-.055),colors.ride,0,(h-.045)/2,0));
  }
  group.add(top);
  return group;
}

function basinOutline(width, depth, contour) {
  const anchors = contour || [[-1,0],[-.83,-.76],[-.1,-1],[.71,-.77],[1,-.05],[.84,.78],[.09,.92],[-.76,.79]];
  const path = new THREE.CatmullRomCurve3(anchors.map(([x,z])=>point(x*width/2,0,z*depth/2)),true,'centripetal');
  return Array.from({length:100},(_,i)=>path.getPoint(i/100));
}

function bowl(figure, colors) {
  const [,x,z,w,d,h,angle=0,options={}] = figure;
  const group = new THREE.Group();
  const contour = basinOutline(w,d,options.contour);
  group.add(surfaceGrid(100,32,(u,v)=>{
    const p = contour[Math.round(u*100)%100];
    // v=0 at the lip, v=1 at the center of the bowl.
    const r = 1-v;
    const depth = h * (1 + (options.deepEnd || .12) * p.x*r/(w/2));
    const y = -depth * (1-transition(Math.max(0,(r-.45)/.55)));
    return [p.x*r,y,p.z*r];
  },colors.ride));
  group.add(tube(contour.map(p=>point(p.x,.016,p.z)),.038,colors.trim,true));
  group.position.set(x,0,z);
  group.rotation.y=radians(angle);
  const cos=Math.cos(group.rotation.y), sin=Math.sin(group.rotation.y);
  const hole=contour.map(p=>[x+p.x*cos+p.z*sin,z-p.x*sin+p.z*cos]);
  return {group,hole};
}

function pump(figure, colors) {
  const [,x,z,w,d,h,angle=0,options={}] = figure;
  const path = options.path || [[-.92,.1],[-.82,-.68],[-.19,-.85],[.36,-.7],[.92,-.48],[.84,.31],[.48,.83],[-.24,.47],[-.72,.68]];
  const curve = new THREE.CatmullRomCurve3(path.map(([x,z])=>point(x*w/2,0,z*d/2)),true,'centripetal');
  const track = new THREE.Group();
  const segments = 180, width = options.trackWidth || Math.min(3, d*.18);
  const samples = Array.from({length:segments+1},(_,i)=>{
    const t = i/segments;
    const center=curve.getPointAt(t), direction=curve.getTangentAt(t);
    const before=curve.getTangentAt((t+.997)%1), after=curve.getTangentAt((t+.003)%1);
    const bank=Math.max(-.8,Math.min(.8,(before.x*after.z-before.z*after.x)*5));
    const roll=Math.sin(t*tau*(options.rollers || 9))*.5+.5;
    return {center,direction,bank,roll};
  });
  const profile = (u,v,edge=false) => {
    const {center,direction,bank,roll}=samples[Math.round(u*segments)];
    const across=(v-.5)*2;
    const offset=across*(width/2+(edge?.42:0));
    const lift=h*(.12+.41*roll+.59*bank*across);
    return [center.x-direction.z*offset, edge ? .005 : .05+Math.max(.01,lift),
      center.z+direction.x*offset];
  };
  track.add(surfaceGrid(segments,8,(u,v)=>profile(u,v),colors.asphalt));
  for(const edge of [0,1]){
    track.add(surfaceGrid(segments,2,(u,v)=>{
      const low=profile(u,edge,true), high=profile(u,edge);
      return low.map((val,i)=>val+(high[i]-val)*v);
    },colors.asphalt));
    if(options.line){
      track.add(surfaceGrid(segments,1,(u,v)=>{
        const p=profile(u, edge ? .94+v*.022 : .038+v*.022);
        p[1]+=.014;
        return p;
      },colors.trackLine));
    }
  }
  track.position.set(x,.016,z);
  track.rotation.y=radians(angle);
  return track;
}

function decorate(group, model, colors) {
  const [w,d] = model.deck;
  const {fence, bridge, wall, grass=[]} = model.site;
  if(fence){
    const runs={
      back:[[-w/2,0,-d/2],[w/2,0,-d/2]],
      left:[[-w/2,0,d/2],[-w/2,0,-d/2]],
      right:[[w/2,0,-d/2],[w/2,0,d/2]]
    };
    for (const edge of fence) group.add(railing(runs[edge],1.08,colors.trim));
  }
  if(bridge){
    const depth = -d/2 - .7;
    for(const fraction of [-.38,.19,.47]){
      const x=w*fraction;
      group.add(box(1.1,4.7,1.2,colors.side,x,2.35,depth));
      group.add(bar(point(x,3.1,depth),point(x-1.4,5,depth),.33,colors.side));
      group.add(bar(point(x,3.1,depth),point(x+1.4,5,depth),.33,colors.side));
    }
    group.add(box(w+3,.48,1.08,colors.side,0,4.95,depth));
    group.add(box(w+3,.16,1.12,colors.trim,0,5.27,depth));
  }
  if(wall){
    group.add(box(w,2.45,.22,colors.wall,0,1.2,-d/2));
    group.add(box(w,.09,.25,colors.trim,0,.2,-d/2+.018));
  }
  for(const [x,z,w,d] of grass){
    const bed=slab(footprint(w,d,Math.min(w,d)*.3),[],.055,colors.ground);
    bed.position.set(x,.028,z);
    group.add(bed);
  }
}

export function buildPark(model, colors) {
  const group = new THREE.Group();
  const [width,depth] = model.deck;
  const {floor=true,pads=[],corner=1.2} = model.site;
  const holes=[];
  for (const figure of model.figures) {
    const [type,x,z,w,d,h,angle=0,options={}] = figure;
    if(type==='bowl'){
      const result=bowl(figure,colors);
      group.add(result.group);
      holes.push({x,z,outline:result.hole});
      continue;
    }
    if(type==='pump'){
      group.add(pump(figure,colors));
      continue;
    }
    const palette=options.color ? {...colors,trim:colors.accents[options.color]} : colors;
    const feature=profiles[type]
      ? ramp(type,w,d,h,palette,options.guard ?? model.site.guard)
      : streetFigure(type,w,d,h,palette);
    feature.position.set(x,.014,z);
    feature.rotation.y=radians(angle);
    group.add(feature);
  }
  const margin=Math.max(2,Math.min(width,depth)*.12);
  const holeOutlines=holes.map(h=>h.outline);
  const pitDepth=Math.max(.5,...model.figures.filter(f=>f[0]==='bowl').map(f=>f[5]*1.2));
  const support=slab(footprint(width+margin*2,depth+margin*2,margin),holeOutlines,pitDepth,colors.ground);
  support.position.y=floor ? -.145 : 0;
  group.add(support);
  if(floor) group.add(slab(footprint(width,depth,corner),holeOutlines,.15,colors.floor));
  for(const [x,z,w,d,color] of pads){
    const interior=holes.filter(h=>Math.abs(x-h.x)<w/2&&Math.abs(z-h.z)<d/2);
    const pad=slab(footprint(w,d,corner),interior.map(h=>h.outline.map(([i,j])=>[i-x,j-z])),.15,colors.accents[color] || colors.floor);
    pad.position.set(x,.026,z);
    group.add(pad);
  }
  decorate(group,model,colors);
  return group;
}
