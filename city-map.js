'use strict';

// The Canvas scene projects every layer through the same local coordinate system.
const cityBounds = [[29.40, 60.26], [30.76, 59.64]];
const mercatorX = (lon, n) => (lon + 180) / 360 * n;
const mercatorY = (lat, n) => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n;
const tileLon = (x, n) => x / n * 360 - 180;
const tileLat = (y, n) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI;
const cityTiles = new Map();

function viewTiles(z, bounds) {
  const n = 2 ** z;
  const [[west, north], [east, south]] = bounds;
  const limitLat = lat => clamp(lat, -85.0511, 85.0511);
  const left = Math.max(0, Math.floor(mercatorX(west, n)));
  const right = Math.min(n - 1, Math.floor(mercatorX(east, n)));
  const top = Math.max(0, Math.floor(mercatorY(limitLat(north), n)));
  const bottom = Math.min(n - 1, Math.floor(mercatorY(limitLat(south), n)));
  const tiles = [];
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      tiles.push({ x, y, z, n, key: z + '/' + x + '/' + y });
    }
  }
  return tiles;
}

function boundedSet(cache, key, value, maxSize) {
  cache.set(key, value);
  if (cache.size > maxSize) cache.delete(cache.keys().next().value);
}

function mapImage(key) {
  if (cityTiles.has(key)) return cityTiles.get(key);
  const image = new Image();
  image.onload = draw;
  image.src = 'https://tile.openstreetmap.org/' + key + '.png';
  boundedSet(cityTiles, key, image, 160);
  return image;
}

function paintCityMap(bounds) {
  const z = clamp(Math.round(Math.log2(s * 20037508 / 256)), 5, 16);
  const tiles = viewTiles(z, bounds);
  let covered = false;
  for (const { x, y, n, key } of tiles) {
    const image = mapImage(key);
    let source = image, sx = 0, sy = 0, size = 256;
    if (!image.naturalWidth && z > 5) {
      for (let shift = 1; shift <= z - 5; shift++) {
        const div = 2 ** shift;
        const parent = cityTiles.get((z - shift) + '/' + Math.floor(x / div) + '/' + Math.floor(y / div));
        if (!parent?.naturalWidth) continue;
        source = parent;
        size = 256 / div;
        sx = (x % div) * size;
        sy = (y % div) * size;
        break;
      }
    }
    if (!source.naturalWidth) continue;
    const nw = at(...xy([tileLon(x, n), tileLat(y, n)]));
    const ne = at(...xy([tileLon(x + 1, n), tileLat(y, n)]));
    const sw = at(...xy([tileLon(x, n), tileLat(y + 1, n)]));
    ctx.save();
    ctx.transform(ne[0] - nw[0], ne[1] - nw[1], sw[0] - nw[0], sw[1] - nw[1], ...nw);
    ctx.filter = 'invert(1) hue-rotate(180deg) saturate(.65) brightness(.82)';
    ctx.drawImage(source, sx, sy, size, size, 0, 0, 1.001, 1.001);
    ctx.restore();
    covered = true;
  }
  return covered;
}

const buildingTiles = new Map();
let buildingSource;

function loadBuildingSource() {
  if (!buildingSource) {
    buildingSource = Promise.all([
      fetch('https://tiles.openfreemap.org/planet').then(response => {
        if (!response.ok) throw new Error('OpenFreeMap TileJSON unavailable');
        return response.json();
      }),
      import('https://esm.sh/@mapbox/vector-tile@2.0.4'),
      import('https://esm.sh/pbf@4.0.1')
    ]);
  }
  return buildingSource;
}

function requestBuildings(tile) {
  const { x, y, z, key } = tile;
  boundedSet(buildingTiles, key, [], 72);
  loadBuildingSource().then(async ([config, { VectorTile }, { default: Pbf }]) => {
    const url = config.tiles[0].replace('{z}', z).replace('{x}', x).replace('{y}', y);
    const response = await fetch(url);
    if (!response.ok) throw new Error('OpenFreeMap tile unavailable');
    const layer = new VectorTile(new Pbf(await response.arrayBuffer())).layers.building;
    const buildings = [];
    for (let i = 0; i < (layer?.length || 0); i++) {
      const feature = layer.feature(i);
      const { geometry } = feature.toGeoJSON(x, y, z);
      const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
      for (const [points] of polygons) {
        if (points?.length > 3) buildings.push(prep({ points, h: feature.properties.render_height }));
      }
    }
    if (buildingTiles.has(key)) buildingTiles.set(key, buildings);
    draw();
  }).catch(() => {
    // The raster basemap and the original offline geometry stay available.
  });
}

function cityBuildings(bounds) {
  if (s < .12) return [];
  const tiles = viewTiles(14, bounds);
  if (tiles.length > 30) return [];
  const result = [];
  for (const tile of tiles) {
    if (!buildingTiles.has(tile.key)) requestBuildings(tile);
    for (const building of buildingTiles.get(tile.key)) {
      if (visible(building)) result.push(building);
    }
  }
  return result;
}

function buildingKey(x, y) {
  return '14/' + Math.floor(mercatorX(origin[0] + x / 55790, 16384)) +
    '/' + Math.floor(mercatorY(origin[1] - y / 111320, 16384));
}
