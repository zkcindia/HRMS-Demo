import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { GatePassLocationPoint } from '../../types/hrms';
import { MapPin } from 'lucide-react';

interface GatePassLiveMapProps {
  gatePassId: string;
  employeeName: string;
  branchLabel: string;
  isTrackingActive: boolean;
  currentLatitude?: number;
  currentLongitude?: number;
  currentAccuracy?: number;
  lastUpdatedDisplay: string;
  locationHistory: GatePassLocationPoint[];
  formatTimeDisplay: (isoOrTime?: string) => string;
}

export const GatePassLiveMap: React.FC<GatePassLiveMapProps> = ({
  gatePassId,
  employeeName,
  branchLabel,
  isTrackingActive,
  currentLatitude,
  currentLongitude,
  currentAccuracy,
  lastUpdatedDisplay,
  locationHistory,
  formatTimeDisplay,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const validPoints = locationHistory.filter(
    (pt) => Number.isFinite(pt.latitude) && Number.isFinite(pt.longitude)
  );

  const hasCurrentLocation =
    typeof currentLatitude === 'number' &&
    typeof currentLongitude === 'number' &&
    Number.isFinite(currentLatitude) &&
    Number.isFinite(currentLongitude);

  const effectiveLat = hasCurrentLocation
    ? currentLatitude!
    : validPoints.length > 0
    ? validPoints[validPoints.length - 1].latitude
    : undefined;

  const effectiveLng = hasCurrentLocation
    ? currentLongitude!
    : validPoints.length > 0
    ? validPoints[validPoints.length - 1].longitude
    : undefined;

  const effectiveAcc =
    typeof currentAccuracy === 'number' && Number.isFinite(currentAccuracy)
      ? currentAccuracy
      : validPoints.length > 0
      ? validPoints[validPoints.length - 1].accuracy
      : undefined;

  const hasAnyRealCoordinates =
    effectiveLat !== undefined &&
    effectiveLng !== undefined &&
    Number.isFinite(effectiveLat) &&
    Number.isFinite(effectiveLng);

  useEffect(() => {
    if (!hasAnyRealCoordinates || !mapContainerRef.current) {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        layerGroupRef.current = null;
      }
      return;
    }

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [effectiveLat!, effectiveLng!],
        zoom: 16,
        zoomControl: true,
        attributionControl: true,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors',
      }).addTo(map);

      const group = L.layerGroup().addTo(map);
      mapInstanceRef.current = map;
      layerGroupRef.current = group;
    }

    const map = mapInstanceRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    // Draw movement route polyline only when 2 or more real recorded points exist
    if (validPoints.length >= 2) {
      const latLngs: L.LatLngExpression[] = validPoints.map((pt) => [
        pt.latitude,
        pt.longitude,
      ]);

      L.polyline(latLngs, {
        color: isTrackingActive ? '#059669' : '#2563eb',
        weight: 3.5,
        opacity: 0.85,
        dashArray: isTrackingActive ? undefined : '6, 6',
      }).addTo(group);
    }

    // Subtle visual radius around the current position (without displaying raw numbers)
    if (effectiveLat !== undefined && effectiveLng !== undefined) {
      if (effectiveAcc && effectiveAcc > 0) {
        L.circle([effectiveLat, effectiveLng], {
          radius: Math.max(effectiveAcc, 12),
          color: isTrackingActive ? '#10b981' : '#3b82f6',
          weight: 1.5,
          fillColor: isTrackingActive ? '#10b981' : '#3b82f6',
          fillOpacity: 0.12,
        }).addTo(group);
      }

      // Start marker if there is a multi-point route
      if (validPoints.length >= 2) {
        const startPt = validPoints[0];
        const startMarker = L.circleMarker([startPt.latitude, startPt.longitude], {
          radius: 6,
          color: '#ffffff',
          weight: 2,
          fillColor: '#2563eb',
          fillOpacity: 1,
        });
        startMarker.bindPopup(
          `<div style="font-size:12px;line-height:1.4;">
            <strong>Out Location</strong><br/>
            <span>${employeeName} · ${branchLabel}</span><br/>
            <span style="color:#64748b;">${formatTimeDisplay(startPt.timestamp)}</span>
          </div>`
        );
        startMarker.addTo(group);
      }

      // Primary current / final location marker
      const currentMarker = L.circleMarker([effectiveLat, effectiveLng], {
        radius: 8,
        color: '#ffffff',
        weight: 2.5,
        fillColor: isTrackingActive ? '#059669' : '#2563eb',
        fillOpacity: 1,
      });

      currentMarker.bindPopup(
        `<div style="font-size:12px;line-height:1.4;">
          <strong>${isTrackingActive ? 'Current Location' : 'Last Recorded Location'}</strong><br/>
          <span>${employeeName} · ${branchLabel}</span><br/>
          <span style="color:#64748b;">Updated ${lastUpdatedDisplay}</span>
        </div>`
      );
      currentMarker.addTo(group);

      if (validPoints.length >= 2) {
        const bounds = L.latLngBounds(
          validPoints.map((pt) => [pt.latitude, pt.longitude] as [number, number])
        );
        map.fitBounds(bounds.pad(0.25), { maxZoom: 17 });
      } else {
        map.setView([effectiveLat, effectiveLng], 16);
      }
    }

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 120);

    return () => {
      window.clearTimeout(resizeTimer);
    };
  }, [
    gatePassId,
    employeeName,
    branchLabel,
    isTrackingActive,
    effectiveLat,
    effectiveLng,
    effectiveAcc,
    lastUpdatedDisplay,
    validPoints.length,
    hasAnyRealCoordinates,
    formatTimeDisplay,
  ]);

  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        layerGroupRef.current = null;
      }
    };
  }, []);

  if (!hasAnyRealCoordinates) {
    return (
      <div
        data-testid="gp-live-map-awaiting"
        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400 flex flex-col items-center justify-center gap-2"
      >
        <MapPin className="w-5 h-5 text-slate-400" />
        <span>Location will appear on the map once the employee marks Out.</span>
      </div>
    );
  }

  return (
    <div
      data-testid="gp-live-map-container"
      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden"
    >
      <div
        ref={mapContainerRef}
        data-testid="gp-leaflet-map-canvas"
        className="w-full h-60 bg-slate-100 dark:bg-slate-800 relative z-0"
      />
    </div>
  );
};
