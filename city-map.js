'use strict';

const centerView = { center: [30.310, 59.942], zoom: 14.45, pitch: 61, bearing: -26 };
const lakhtaView = { center: [30.17889, 59.988], zoom: 14.65, pitch: 61, bearing: 25 };
const cityBounds = [[29.49, 59.665], [30.73, 60.235]];
const styleUrl = 'https://tiles.openfreemap.org/styles/dark';
const lakhtaLocation = { type: 'Point', coordinates: [30.17889, 59.98667] };
const mapColors = { arch: '#d7bdff', park: '#91e4b2', skate: '#ffad78' };

function towerGeometry() {
  const [lon, lat] = lakhtaLocation.coordinates;
  const profile = [[0, 33], [75, 39], [224, 32], [340, 19], [412, 9], [462, .35]];
  const features = [];
  for (let section = 1; section < profile.length; section++) {
    const [low, bottom] = profile[section - 1];
    const [high, top] = profile[section];
    const tiers = Math.ceil((high - low) / 8);
    for (let i = 0; i < tiers; i++) {
      const height = low + (high - low) * (i + 1) / tiers;
      const base = low + (high - low) * i / tiers;
      const radius = bottom + (top - bottom) * (i + .5) / tiers;
      const ring = Array.from({ length: 10 }, (_, side) => {
        const angle = side * Math.PI / 5 + base / 462 * .75;
        const extent = radius * (side % 2 ? .84 : 1);
        return [lon + Math.cos(angle) * extent / 55790, lat + Math.sin(angle) * extent / 111320];
      });
      ring.push(ring[0]);
      features.push({
        type: 'Feature',
        properties: { base, height },
        geometry: { type: 'Polygon', coordinates: [ring] }
      });
    }
  }
  return { type: 'FeatureCollection', features };
}

function placeFeatures(places, selected) {
  return {
    type: 'FeatureCollection',
    features: places.map(place => ({
      type: 'Feature',
      properties: { id: place.id, cat: place.cat, selected: place === selected },
      geometry: { type: 'Point', coordinates: [place.lon, place.lat] }
    }))
  };
}

function addCityLayers(map, places, selected) {
  const height = ['to-number', ['get', 'render_height'], 10];
  const base = ['to-number', ['get', 'render_min_height'], 0];
  map.setPaintProperty('background', 'background-color', '#161925');
  map.setPaintProperty('water', 'fill-color', '#1b344b');
  map.setPaintProperty('waterway', 'line-color', '#254761');
  map.setPaintProperty('landuse_park', 'fill-color', '#263c37');
  map.setPaintProperty('landcover_wood', 'fill-color', '#22352f');
  map.addLayer({
    id: 'city-buildings',
    type: 'fill-extrusion',
    source: 'openmaptiles',
    'source-layer': 'building',
    minzoom: 13.4,
    filter: ['any', ['<', height, 100], ['>=', ['distance', lakhtaLocation], 180]],
    paint: {
      'fill-extrusion-color': ['interpolate', ['linear'], height, 0, '#555d75', 28, '#8189a3', 100, '#aba5c6'],
      'fill-extrusion-base': base,
      'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13.4, base, 14.45, height]
    }
  });
  map.addSource('lakhta', { type: 'geojson', data: towerGeometry() });
  map.addLayer({
    id: 'lakhta-tower',
    type: 'fill-extrusion',
    source: 'lakhta',
    minzoom: 12.5,
    paint: {
      'fill-extrusion-base': ['get', 'base'],
      'fill-extrusion-height': ['get', 'height'],
      'fill-extrusion-color': ['interpolate', ['linear'], ['get', 'height'], 0, '#666caa', 200, '#8c99d5', 462, '#dfd6ff']
    }
  });
  map.addSource('places', { type: 'geojson', data: placeFeatures(places, selected) });
  map.addLayer({
    id: 'place-pins',
    type: 'circle',
    source: 'places',
    layout: { 'circle-sort-key': ['case', ['get', 'selected'], 2, ['==', ['get', 'cat'], 'skate'], 1, 0] },
    paint: {
      'circle-color': ['match', ['get', 'cat'], 'skate', mapColors.skate, 'park', mapColors.park, mapColors.arch],
      'circle-radius': ['case', ['get', 'selected'], 11, ['==', ['get', 'cat'], 'skate'], 8, 5],
      'circle-pitch-scale': 'viewport',
      'circle-stroke-color': '#191b2a',
      'circle-stroke-width': 2,
      'circle-pitch-alignment': 'viewport'
    }
  });
}

function createCityMap(onReady, onPick) {
  const status = document.getElementById('mapStatus');
  let map;
  try {
    map = new maplibregl.Map({
      container: 'scene',
      style: styleUrl,
      ...centerView,
      minZoom: 8,
      maxZoom: 19,
      maxPitch: 75,
      renderWorldCopies: false,
      attributionControl: false
    });
  } catch {
    status.textContent = 'Для 3D-карты нужен браузер с поддержкой WebGL.';
    return null;
  }
  map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-right');
  map.on('load', () => {
    onReady(map);
    status.hidden = true;
    const nearbyPin = point => {
      const radius = 24;
      const box = [[point.x - radius, point.y - radius], [point.x + radius, point.y + radius]];
      let closest, distance = radius;
      for (const feature of map.queryRenderedFeatures(box, { layers: ['place-pins'] })) {
        const projected = map.project(feature.geometry.coordinates);
        const offset = projected.dist(point);
        if (offset <= distance) {
          closest = feature;
          distance = offset;
        }
      }
      return closest;
    };
    map.on('click', event => {
      const feature = nearbyPin(event.point);
      if (feature) onPick(Number(feature.properties.id));
      else if (map.queryRenderedFeatures(event.point, { layers: ['lakhta-tower'] }).length) onPick(0);
    });
    map.on('mousemove', event => {
      const active = nearbyPin(event.point) || map.queryRenderedFeatures(event.point, { layers: ['lakhta-tower'] }).length;
      map.getCanvas().style.cursor = active ? 'pointer' : '';
    });
  });
  map.on('error', () => {
    if (!status.hidden) status.textContent = 'Загружаем геоданные. Если карта не появится, обновите страницу.';
  });
  return map;
}
