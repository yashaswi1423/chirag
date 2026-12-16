/**
 * Geo-checking service.
 *
 * Checks:
 *  1. Point-in-polygon against approved collection zones (@turf)
 *  2. Low GPS accuracy (> 100m)
 *  3. Mock location flag
 *  4. Impossible travel (> 900 km/h between consecutive events for same actor)
 *  5. Repeated identical coordinates across batches for same actor
 */
import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import distance from '@turf/distance';
import centroid from '@turf/centroid';
import { point } from '@turf/helpers';
import type { GeoCheckResult } from '@ayuverify/schemas';
import { sqlite } from '../db/client';
import type { CollectionZone, Event } from '../db/schema';

const MAX_TRAVEL_SPEED_KMH = 900;
const MIN_ACCURACY_M = 100;

export interface GeoInput {
  lat: number;
  lng: number;
  accuracy_m: number;
  device_mock_location_flag: boolean;
  speciesName: string;
  actorId: string;
  capturedAt: string;
}

export interface GeoCheckResultExtended extends GeoCheckResult {
  nearestZoneId?: string;
}

export function checkGeo(input: GeoInput): GeoCheckResultExtended {
  const flags: GeoCheckResult['flags'] = [];
  let riskBoost = 0;
  let zoneValid = false;
  let nearestZoneId: string | undefined;
  let distanceFromZoneM: number | undefined;

  // 1. Load all collection zones
  const zones = sqlite.prepare('SELECT * FROM collection_zones').all() as CollectionZone[];
  const pt = point([input.lng, input.lat]);

  let minDist = Infinity;
  for (const zone of zones) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let geoFeature: any;
    try {
      geoFeature = JSON.parse(zone.geojson);
    } catch {
      continue;
    }

    try {
      const inside = booleanPointInPolygon(pt, geoFeature);
      if (inside) {
        zoneValid = true;
        nearestZoneId = zone.id;
        distanceFromZoneM = 0;
        break;
      }

      const c = centroid(geoFeature);
      const dist = distance(pt, c, { units: 'meters' });
      if (dist < minDist) {
        minDist = dist;
        nearestZoneId = zone.id;
        distanceFromZoneM = dist;
      }
    } catch {
      // skip malformed geometry
    }
  }

  if (!zoneValid) {
    flags.push('GEO_VIOLATION');
    riskBoost += 0.25;
  }

  // 2. Low GPS accuracy
  if (input.accuracy_m > MIN_ACCURACY_M) {
    flags.push('LOW_ACCURACY');
    riskBoost += 0.1;
  }

  // 3. Mock location
  if (input.device_mock_location_flag) {
    flags.push('MOCK_LOCATION');
    riskBoost += 0.2;
  }

  // 4. Impossible travel
  const lastEvents = sqlite
    .prepare("SELECT * FROM events WHERE actor_id = ? AND stage = 'COLLECTION' ORDER BY timestamp DESC LIMIT 10")
    .all(input.actorId) as Event[];

  const withCoords = lastEvents.filter((e) => e.lat !== null && e.lng !== null);

  if (withCoords.length > 0) {
    const last = withCoords[0]!;
    const lastPt = point([last.lng as number, last.lat as number]);
    const distKm = distance(pt, lastPt, { units: 'kilometers' });
    const timeDiffH =
      (new Date(input.capturedAt).getTime() - new Date(last.timestamp).getTime()) / 3_600_000;

    if (timeDiffH > 0 && distKm / timeDiffH > MAX_TRAVEL_SPEED_KMH) {
      flags.push('IMPOSSIBLE_TRAVEL');
      riskBoost += 0.3;
    }

    // 5. Repeated identical coordinates
    const identicalCoords = withCoords.filter(
      (e) => e.lat === input.lat && e.lng === input.lng,
    );
    if (identicalCoords.length > 0) {
      flags.push('REPEATED_COORDINATES');
      riskBoost += 0.15;
    }
  }

  return {
    zone_valid: zoneValid,
    flags,
    risk_boost: Math.min(riskBoost, 1),
    nearest_zone_id: nearestZoneId,
    distance_from_zone_m: distanceFromZoneM,
    nearestZoneId,
  };
}
