/**
 * GPS location hook using expo-location.
 * Requests foreground permission, returns current position.
 */
import { useState, useCallback } from 'react';
import * as Location from 'expo-location';

export interface LocationResult {
  lat: number;
  lng: number;
  accuracy_m: number;
  captured_at: string;
  device_mock_location_flag: boolean;
}

export interface UseLocationReturn {
  location: LocationResult | null;
  loading: boolean;
  error: string | null;
  capture: () => Promise<LocationResult | null>;
}

export function useLocation(): UseLocationReturn {
  const [location, setLocation] = useState<LocationResult | null>(null);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState<string | null>(null);

  const capture = useCallback(async (): Promise<LocationResult | null> => {
    setLoading(true);
    setError(null);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setError('Location permission denied');
        return null;
      }

      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      const result: LocationResult = {
        lat:                       pos.coords.latitude,
        lng:                       pos.coords.longitude,
        accuracy_m:                pos.coords.accuracy ?? 999,
        captured_at:               new Date(pos.timestamp).toISOString(),
        device_mock_location_flag: pos.mocked ?? false,
      };
      setLocation(result);
      return result;
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'GPS capture failed';
      setError(msg);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  return { location, loading, error, capture };
}
