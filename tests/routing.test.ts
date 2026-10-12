import { describe, it, expect } from 'vitest';
import { RoutingService } from '../src/services/routing';
import { CHENNAI_LOCATIONS } from '../src/utils/mock_data';

describe('Routing & Navigation Engine', () => {
  it('should calculate driving ETA and distance between T. Nagar and Saidapet', () => {
    const origin = CHENNAI_LOCATIONS.TNAGAR.coordinates;
    const dest = CHENNAI_LOCATIONS.SAIDAPET.coordinates;

    const route = RoutingService.getRouteEstimate(origin, dest);

    expect(route.distanceKm).toBeGreaterThan(1.5);
    expect(route.distanceKm).toBeLessThan(4.0);
    expect(route.estimatedMinutes).toBeGreaterThanOrEqual(5);
    expect(route.googleMapsUrl).toContain('maps/dir/');
    expect(route.googleMapsUrl).toContain(`${origin.latitude}`);
    expect(route.osmDirectionsUrl).toContain('openstreetmap.org/directions');
  });

  it('should generate valid Google Maps search URLs', () => {
    const coord = CHENNAI_LOCATIONS.KOYAMBEDU.coordinates;
    const link = RoutingService.getMapLink(coord, 'Koyambedu Wholesale Market');

    expect(link).toContain('maps/search/');
    expect(link).toContain(`${coord.latitude},${coord.longitude}`);
    expect(link).toContain('Koyambedu');
  });
});
