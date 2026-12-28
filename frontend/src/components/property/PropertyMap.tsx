import React from 'react';
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Link } from 'react-router-dom';
import type { Property } from '@/types';
import { formatINR } from '@/utils';

// Fix default Leaflet marker icons in Vite bundles
const customIcon = L.divIcon({
  className: 'estatehub-map-pin',
  html: `<div style="width:28px;height:28px;border-radius:9999px;background:#059669;border:3px solid #FFFFFF;box-shadow:0 4px 10px rgba(15,23,42,0.35);"></div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

export const PropertyMap: React.FC<{
  properties: Property[];
  heightClass?: string;
  center?: [number, number];
  zoom?: number;
}> = ({ properties, heightClass = 'h-[420px]', center, zoom = 6 }) => {
  const defaultCenter: [number, number] =
    center ??
    (properties.length > 0 ? [properties[0].lat, properties[0].lng] : [16.5062, 80.648]);

  return (
    <div className={`overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 ${heightClass}`}>
      <MapContainer center={defaultCenter} zoom={zoom} className="h-full w-full" scrollWheelZoom={false}>
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {properties.map((p) => (
          <Marker key={p.id} position={[p.lat, p.lng]} icon={customIcon}>
            <Popup>
              <div className="min-w-[180px] space-y-1">
                <p className="text-xs font-bold text-slate-900">{p.title}</p>
                <p className="text-xs font-semibold text-[#059669]">
                  {formatINR(p.price, p.intent)}
                </p>
                <p className="text-[11px] text-slate-500">
                  {p.locality}, {p.city}
                </p>
                <Link
                  to={`/properties/${p.id}`}
                  className="inline-block pt-1 text-xs font-semibold text-blue-600 underline"
                >
                  View Property
                </Link>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
};
