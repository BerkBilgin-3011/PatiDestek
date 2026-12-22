import L from "leaflet";
import "leaflet/dist/leaflet.css";
import React, { useEffect } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { DEFAULT_CENTER, PointsMapProps } from "./pointsMapTypes";

const dot = (color: string, size: number, icon = "") =>
  L.divIcon({
    className: "",
    html: `<div style="box-sizing:border-box;width:${size}px;height:${size}px;border-radius:50%;background:${color};border:3px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;font-size:${size * 0.5}px;line-height:1">${icon}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });

function Controller({ markers, selectedId, userLocation, onPick }: PointsMapProps) {
  const map = useMap();
  const key = markers.map((m) => m.id).join();

  useMapEvents({ click: (e) => onPick?.({ latitude: e.latlng.lat, longitude: e.latlng.lng }) });

  useEffect(() => {
    if (markers.length) {
      map.fitBounds(L.latLngBounds(markers.map((m) => [m.latitude, m.longitude] as [number, number])), {
        padding: [40, 40],
        maxZoom: 15,
      });
    }
  }, [map, key]);

  useEffect(() => {
    if (userLocation) map.setView([userLocation.latitude, userLocation.longitude], 14);
  }, [map, userLocation]);

  useEffect(() => {
    const marker = markers.find((m) => m.id === selectedId);
    if (marker) map.setView([marker.latitude, marker.longitude], Math.max(map.getZoom(), 15));
  }, [map, selectedId]);

  return null;
}

export default function PointsMap(props: PointsMapProps) {
  const { markers, selectedId, userLocation, picked, onSelect } = props;
  return (
    <MapContainer
      center={[DEFAULT_CENTER.latitude, DEFAULT_CENTER.longitude]}
      zoom={6}
      scrollWheelZoom
      style={{ width: "100%", height: "100%", zIndex: 0 }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Controller {...props} />
      {userLocation ? <Marker position={[userLocation.latitude, userLocation.longitude]} icon={dot("#2583EB", 18)} /> : null}
      {picked ? <Marker position={[picked.latitude, picked.longitude]} icon={dot("#B3261E", 26)} /> : null}
      {markers.map((m) => (
        <Marker
          key={m.id}
          position={[m.latitude, m.longitude]}
          icon={dot(m.color, (m.icon ? 32 : 26) + (m.id === selectedId ? 8 : 0), m.icon)}
          title={m.title}
          eventHandlers={{ click: () => onSelect?.(m.id) }}
        />
      ))}
    </MapContainer>
  );
}
