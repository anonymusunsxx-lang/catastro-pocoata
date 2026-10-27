import type { CatastroFeature } from './catastro.types';

export function plainText(value: unknown): string {
  if (typeof value !== 'string') {
    return '';
  }

  return value
    .replace(/\\P/g, ' ')
    .replace(/\\[A-Za-z][^;]*;/g, ' ')
    .replace(/[{}]/g, ' ')
    .replace(/\\[A-Za-z]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function visitCoordinates(coords: unknown, visit: (lng: number, lat: number) => void): void {
  if (!Array.isArray(coords)) {
    return;
  }

  if (coords.length >= 2 && typeof coords[0] === 'number' && typeof coords[1] === 'number') {
    visit(coords[0], coords[1]);
    return;
  }

  for (const coordinate of coords) {
    visitCoordinates(coordinate, visit);
  }
}

export function featureBounds(
  feature: CatastroFeature,
): readonly (readonly [number, number])[] | null {
  if (!feature.geometry) {
    return null;
  }

  let south = Number.POSITIVE_INFINITY;
  let west = Number.POSITIVE_INFINITY;
  let north = Number.NEGATIVE_INFINITY;
  let east = Number.NEGATIVE_INFINITY;

  const collect = (coords: unknown): void => {
    visitCoordinates(coords, (lng, lat) => {
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
        return;
      }
      west = Math.min(west, lng);
      east = Math.max(east, lng);
      south = Math.min(south, lat);
      north = Math.max(north, lat);
    });
  };

  collect(feature.geometry.coordinates);
  if (feature.geometry.geometries) {
    for (const geometry of feature.geometry.geometries) {
      collect(geometry.coordinates);
    }
  }

  if (!Number.isFinite(south) || !Number.isFinite(west)) {
    return null;
  }

  return [
    [south, west],
    [north, east],
  ];
}

export function centerOfBounds(
  bounds: readonly (readonly [number, number])[],
): readonly [number, number] {
  return [(bounds[0][0] + bounds[1][0]) / 2, (bounds[0][1] + bounds[1][1]) / 2];
}

export function featureCenter(feature: CatastroFeature): readonly [number, number] | null {
  const bounds = featureBounds(feature);
  return bounds ? centerOfBounds(bounds) : null;
}
