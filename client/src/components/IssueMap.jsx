import { useEffect, useRef } from 'react';
import L from 'leaflet';

const PRIORITY_COLORS = {
  CRITICAL: '#e11d48',
  HIGH: '#ea580c',
  MEDIUM: '#d97706',
  LOW: '#0d9488',
};

export function IssueMap({
  issues = [],
  center = [12.9716, 77.5946],
  zoom = 12,
  height = '380px',
  selectable = false,
  selectedPosition = null,
  onSelectLocation = null,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const selectMarkerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current).setView(center, zoom);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    if (selectable && onSelectLocation) {
      map.on('click', (e) => {
        onSelectLocation({
          latitude: Number(e.latlng.lat.toFixed(6)),
          longitude: Number(e.latlng.lng.toFixed(6)),
        });
      });
    }

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      selectMarkerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    for (const issue of issues) {
      const coords = issue.location?.coordinates;
      if (!Array.isArray(coords) || coords.length !== 2) continue;
      const [lng, lat] = coords;
      const color = PRIORITY_COLORS[issue.priority] || '#0d9488';

      const marker = L.circleMarker([lat, lng], {
        radius: 8,
        fillColor: color,
        color: '#ffffff',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.9,
      });

      const popupHtml = `
        <div style="min-width:180px;font-family:sans-serif;">
          <div style="font-size:11px;font-weight:700;color:#0f172a;">${issue.issueCode || ''}</div>
          <div style="font-size:13px;font-weight:600;margin:2px 0;">${issue.title || ''}</div>
          <div style="font-size:11px;color:#475569;">${issue.category || ''} &bull; ${issue.priority || ''}</div>
          <div style="font-size:11px;color:#0d9488;margin-top:4px;">Status: ${String(issue.status || '').replace(/_/g, ' ')}</div>
        </div>
      `;
      marker.bindPopup(popupHtml);
      marker.addTo(group);
    }
  }, [issues]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedPosition) return;
    const { latitude, longitude } = selectedPosition;
    if (latitude === undefined || longitude === undefined) return;

    if (selectMarkerRef.current) {
      selectMarkerRef.current.setLatLng([latitude, longitude]);
    } else {
      const pinIcon = L.divIcon({
        className: 'fixnear-pin',
        html: `<div style="width:22px;height:22px;border-radius:9999px;background:#0d9488;border:3px solid #102a43;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>`,
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      });
      selectMarkerRef.current = L.marker([latitude, longitude], { icon: pinIcon }).addTo(map);
    }
    map.setView([latitude, longitude], Math.max(map.getZoom(), 14));
  }, [selectedPosition]);

  return (
    <div
      ref={containerRef}
      style={{ height, width: '100%' }}
      className="rounded-xl border border-slate-200 overflow-hidden bg-slate-100"
    />
  );
}
