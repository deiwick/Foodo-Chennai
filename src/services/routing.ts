import { GeoLocation } from '../types';
import { calculateHaversineDistance } from './fssai';

export interface RouteEstimate {
  distanceKm: number;
  estimatedMinutes: number;
  googleMapsUrl: string;
  osmDirectionsUrl: string;
}

export class RoutingService {
  // Average Chennai urban transit speed ~ 22 km/h considering city traffic
  private static readonly CHENNAI_AVERAGE_SPEED_KMH = 22;

  /**
   * Generates travel estimates and navigation deep links
   */
  static getRouteEstimate(from: GeoLocation, to: GeoLocation): RouteEstimate {
    const distanceKm = parseFloat(calculateHaversineDistance(from, to).toFixed(2));
    
    // Estimated time in Chennai traffic + 5 min pickup buffer
    const travelHours = distanceKm / this.CHENNAI_AVERAGE_SPEED_KMH;
    const estimatedMinutes = Math.max(5, Math.round(travelHours * 60) + 5);

    const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${from.latitude},${from.longitude}&destination=${to.latitude},${to.longitude}&travelmode=driving`;
    const osmDirectionsUrl = `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${from.latitude}%2C${from.longitude}%3B${to.latitude}%2C${to.longitude}`;

    return {
      distanceKm,
      estimatedMinutes,
      googleMapsUrl,
      osmDirectionsUrl
    };
  }

  /**
   * Generates a single destination map link
   */
  static getMapLink(location: GeoLocation, label?: string): string {
    const encodedLabel = label ? encodeURIComponent(label) : '';
    return `https://www.google.com/maps/search/?api=1&query=${location.latitude},${location.longitude}${encodedLabel ? `&query_place_id=${encodedLabel}` : ''}`;
  }
}
