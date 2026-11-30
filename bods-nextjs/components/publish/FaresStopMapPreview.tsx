'use client';

/**
 * Publish-side fares stop map: every stop point of a revision as a teal dot, with
 * "Atco: <code>, Name: <name>" on hover, fitted to the stops. Shared by the fares review
 * page and the published fares dataset detail page.
 *
 * Source JS: transit_odp/frontend/assets/js/fares-detail-map.js (initFaresDetailMap)
 * Source markup: transit_odp/publish/templates/publish/snippets/dataset_map.html
 * API: /api/app/fare_stops/?revision={id} (data host)
 *
 * When the map can't be shown (no token, stops failed to load, Mapbox failed to start) a grey
 * placeholder with a short message is rendered instead.
 */

import { useEffect, useRef, useState } from 'react';
import type { Map as MapboxMap } from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import type { StopPoint } from '@/components/data/StopMap';
import { api } from '@/lib/api-client';
import { dataApiPath } from '@/lib/api-paths';

type FareStopsApiResponse = {
  features?: Array<{
    id?: number;
    geometry?: {
      type?: string;
      coordinates?: [number, number];
    };
    properties?: {
      id?: number;
      atco_code?: string;
      common_name?: string;
    };
  }>;
  error?: string;
};

export const parseFareStops = (payload: FareStopsApiResponse): StopPoint[] => {
  const features = Array.isArray(payload.features) ? payload.features : [];

  return features
    .map((feature, index) => {
      const coordinates = feature.geometry?.coordinates;
      const hasValidCoordinates =
        Array.isArray(coordinates) &&
        coordinates.length === 2 &&
        Number.isFinite(coordinates[0]) &&
        Number.isFinite(coordinates[1]);

      if (!hasValidCoordinates) {
        return null;
      }

      const fallbackId = index + 1;

      return {
        id: feature.properties?.id ?? feature.id ?? fallbackId,
        atco_code: feature.properties?.atco_code ?? '',
        common_name: feature.properties?.common_name ?? 'Bus stop',
        location: {
          type: 'Point',
          coordinates: [coordinates[0], coordinates[1]],
        },
      };
    })
    .filter((item): item is StopPoint => item !== null);
};

export type FaresStopMapPreviewProps = {
  revisionId?: number;
  mapboxToken: string;
  /**
   * Space below the map. The review page keeps it; Django's published detail page
   * (`dataset_map.html`) puts the table directly under the map.
   */
  withBottomMargin?: boolean;
};

export function FaresStopMapPreview({
  revisionId,
  mapboxToken,
  withBottomMargin = true,
}: Readonly<FaresStopMapPreviewProps>) {
  const [fareStops, setFareStops] = useState<StopPoint[]>([]);
  const [isMapLoading, setIsMapLoading] = useState(false);
  const [hasLoadedStops, setHasLoadedStops] = useState(false);
  const mapKey = `${revisionId ?? ''}:${mapboxToken}`;
  const [failedMapKey, setFailedMapKey] = useState<string | null>(null);
  const hasMapFailed = failedMapKey === mapKey;
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapboxMap | null>(null);

  const getMapUnavailableMessage = () => {
    if (isMapLoading) {
      return 'Loading map preview...';
    }

    if (mapboxToken) {
      return 'Map preview unavailable';
    }

    return 'Map preview unavailable: Mapbox token is missing';
  };

  useEffect(() => {
    if (!revisionId) {
      setFareStops([]);
      setHasLoadedStops(false);
      setIsMapLoading(false);
      return;
    }

    let isCancelled = false;

    const loadFareStops = async () => {
      setIsMapLoading(true);
      setHasLoadedStops(false);
      try {
        const payload = await api.get<FareStopsApiResponse>(
          `${dataApiPath('/api/app/fare_stops/')}?revision=${revisionId}`,
        );
        if (!isCancelled) {
          setFareStops(parseFareStops(payload));
          setHasLoadedStops(true);
        }
      } catch {
        if (!isCancelled) {
          setFareStops([]);
          setHasLoadedStops(false);
        }
      } finally {
        if (!isCancelled) {
          setIsMapLoading(false);
        }
      }
    };

    loadFareStops();

    return () => {
      isCancelled = true;
    };
  }, [revisionId]);

  useEffect(() => {
    let isCancelled = false;

    const initMap = async () => {
      if (!mapboxToken || !mapContainerRef.current || !hasLoadedStops || hasMapFailed) {
        return;
      }

      mapRef.current?.remove?.();
      mapRef.current = null;

      try {
        const mapboxglModule = await import('mapbox-gl');
        const mapboxgl = mapboxglModule.default;

        if (isCancelled || !mapContainerRef.current) {
          return;
        }

        mapboxgl.accessToken = mapboxToken;

        const map = new mapboxgl.Map({
          container: mapContainerRef.current,
          style: 'mapbox://styles/mapbox/light-v9',
          center: [-1.1743, 52.3555],
          zoom: 5,
          maxZoom: 12,
        });

        map.addControl(new mapboxgl.NavigationControl({ showCompass: false }));

        const stopFeatures = fareStops.map((stop) => ({
          type: 'Feature' as const,
          geometry: stop.location,
          properties: {
            atco_code: stop.atco_code,
            common_name: stop.common_name,
          },
        }));

        let hasMapLoaded = false;

        map.on('load', () => {
          hasMapLoaded = true;

          const geojson = {
            type: 'FeatureCollection' as const,
            features: stopFeatures,
          };

          map.addSource('stop-points', {
            type: 'geojson',
            data: geojson,
          });

          map.addLayer({
            id: 'stop-points',
            type: 'circle',
            source: 'stop-points',
            paint: {
              'circle-color': '#49A39A',
              'circle-radius': 5,
            },
          });

          const bounds = new mapboxgl.LngLatBounds();
          for (const stop of fareStops) {
            bounds.extend(stop.location.coordinates);
          }
          if (!bounds.isEmpty()) {
            map.fitBounds(bounds, { padding: 20 });
          }
        });

        // An error before the style has loaded means Mapbox can't show a map at all
        // (invalid token, blocked request); later errors are only missing tiles.
        map.on('error', () => {
          if (!hasMapLoaded && !isCancelled) {
            setFailedMapKey(mapKey);
          }
        });

        const popup = new mapboxgl.Popup({
          closeButton: false,
          closeOnClick: false,
        });

        map.on('mouseenter', 'stop-points', (event) => {
          map.getCanvas().style.cursor = 'pointer';
          const properties = event.features?.[0]?.properties;
          popup
            .setLngLat(event.lngLat)
            .setText(`Atco: ${properties?.atco_code}, Name: ${properties?.common_name}`)
            .addTo(map);
        });

        map.on('mouseleave', 'stop-points', () => {
          map.getCanvas().style.cursor = '';
          popup.remove();
        });

        mapRef.current = map;
      } catch {
        if (!isCancelled) {
          setFailedMapKey(mapKey);
        }
      }
    };

    initMap();

    return () => {
      isCancelled = true;
      mapRef.current?.remove?.();
      mapRef.current = null;
    };
  }, [fareStops, hasLoadedStops, hasMapFailed, mapKey, mapboxToken]);

  if (mapboxToken && hasLoadedStops && !hasMapFailed) {
    return (
      <section aria-label="Map preview of fare stop points">
        <div
          ref={mapContainerRef}
          id="map"
          className={`disruptions-width${withBottomMargin ? ' govuk-!-margin-bottom-5' : ''}`}
        />
        <style jsx>{`
          .disruptions-width {
            width: 100% !important;
            height: 25rem !important;
          }

          :global(.mapboxgl-popup-content) {
            padding: 12px;
            background: #fff;
            box-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);
          }
        `}</style>
      </section>
    );
  }

  return (
    <div
      className={`review-map-placeholder${withBottomMargin ? ' govuk-!-margin-bottom-5' : ''}`}
      aria-hidden="true"
    >
      <div className="review-map-placeholder__inner">
        {hasMapFailed ? 'Map preview unavailable' : getMapUnavailableMessage()}
      </div>
    </div>
  );
}
