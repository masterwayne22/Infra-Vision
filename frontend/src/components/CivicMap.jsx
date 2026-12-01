import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { CATEGORY_META } from '../api';

const COLOR_HEX = {
  red: '#ef4444',
  orange: '#f97316',
  green: '#10b981',
};

function createPinIcon(mapColor, isSelected, isCriticalPulse) {
  const color = COLOR_HEX[mapColor] || COLOR_HEX.orange;
  const size = isSelected ? 22 : 16;
  const ring = isCriticalPulse
    ? `<span class="pin-pulse" style="position:absolute;inset:-6px;border-radius:9999px;border:2px solid ${color};"></span>`
    : '';
  return L.divIcon({
    className: 'custom-civic-pin',
    html: `
      <div style="position:relative;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;">
        ${ring}
        <div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:2.5px solid #ffffff;box-shadow:0 3px 10px rgba(0,0,0,0.6);"></div>
      </div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function createPickerIcon() {
  return L.divIcon({
    className: 'custom-civic-pin',
    html: `
      <div style="position:relative;width:24px;height:24px;display:flex;align-items:center;justify-content:center;">
        <span class="pin-pulse" style="position:absolute;inset:-7px;border-radius:9999px;border:2px solid #38bdf8;"></span>
        <div style="width:20px;height:20px;border-radius:9999px;background:#0ea5e9;border:3px solid #ffffff;box-shadow:0 4px 12px rgba(14,165,233,0.7);"></div>
      </div>
    `,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
}

export default function CivicMap({
  complaints = [],
  hotspots = [],
  showHotspots = false,
  selectedId = null,
  onSelectComplaint = null,
  pickerMode = false,
  pickerPosition = null,
  onPickLocation = null,
  heightClass = 'h-[520px]',
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const pickerMarkerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter = pickerPosition
      ? [pickerPosition.lat, pickerPosition.lng]
      : [23.2285, 77.425];

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: pickerMode ? 15 : 13,
      zoomControl: true,
    });

    // OpenStreetMap Standard Tiles (per Slide 8: Maps & GIS: OpenStreetMap)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    if (pickerMode && onPickLocation) {
      map.on('click', (e) => {
        onPickLocation(e.latlng.lat, e.latlng.lng);
      });
    }

    setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Update complaints & hotspot circles
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group || pickerMode) return;

    group.clearLayers();

    if (showHotspots && hotspots.length > 0) {
      hotspots.forEach((hs) => {
        L.circle([hs.center_lat, hs.center_lng], {
          radius: 420,
          color: '#ef4444',
          weight: 1.5,
          dashArray: '5, 5',
          fillColor: '#ef4444',
          fillOpacity: 0.16,
        })
          .bindTooltip(
            `Hotspot ${hs.cluster_id}: ${hs.issue_count} issues (${hs.critical_count} high/critical)`,
            { sticky: true }
          )
          .addTo(group);
      });
    }

    complaints.forEach((c) => {
      const isSelected = c.id === selectedId;
      const isCriticalOpen = c.map_color === 'red';
      const marker = L.marker([c.latitude, c.longitude], {
        icon: createPinIcon(c.map_color, isSelected, isCriticalOpen),
      });

      const catLabel = CATEGORY_META[c.category]?.label || c.category;
      const popupHtml = `
        <div style="min-width:210px;padding:2px;">
          <div style="font-size:11px;font-weight:700;color:#60a5fa;margin-bottom:2px;">${c.id}</div>
          <div style="font-size:13px;font-weight:600;color:#f8fafc;margin-bottom:4px;">${c.title}</div>
          <div style="font-size:11px;color:#94a3b8;margin-bottom:6px;">${catLabel} • ${c.severity.toUpperCase()}</div>
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;">
            <span style="padding:2px 6px;border-radius:6px;background:#1e293b;color:#e2e8f0;">${c.status}</span>
            <span style="color:#94a3b8;">${c.department_name.split('(')[0].trim()}</span>
          </div>
        </div>
      `;

      marker.bindPopup(popupHtml, { className: 'infravision-popup' });
      marker.on('click', () => {
        if (onSelectComplaint) onSelectComplaint(c);
      });
      marker.addTo(group);
    });
  }, [complaints, hotspots, showHotspots, selectedId, pickerMode]);

  // Pan to selected complaint
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedId || pickerMode) return;
    const found = complaints.find((c) => c.id === selectedId);
    if (found) {
      map.panTo([found.latitude, found.longitude], { animate: true });
    }
  }, [selectedId]);

  // Update picker marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !pickerMode || !pickerPosition) return;

    if (!pickerMarkerRef.current) {
      pickerMarkerRef.current = L.marker([pickerPosition.lat, pickerPosition.lng], {
        icon: createPickerIcon(),
        draggable: true,
      }).addTo(map);
      pickerMarkerRef.current.on('dragend', (e) => {
        const ll = e.target.getLatLng();
        if (onPickLocation) onPickLocation(ll.lat, ll.lng);
      });
    } else {
      pickerMarkerRef.current.setLatLng([pickerPosition.lat, pickerPosition.lng]);
    }
    map.panTo([pickerPosition.lat, pickerPosition.lng], { animate: true });
  }, [pickerMode, pickerPosition?.lat, pickerPosition?.lng]);

  return (
    <div className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-slate-800 shadow-inner`}>
      <div ref={containerRef} className="w-full h-full z-0" />
    </div>
  );
}
