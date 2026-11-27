import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { ExternalLink, MapPin, Navigation, Square, X } from "lucide-react";
import type { LocationPayload } from "../../types.ts";

interface LocationMessageCardProps {
  location: LocationPayload;
  isMine?: boolean;
  onStopLive?: () => void;
}

export const LocationMessageCard: React.FC<LocationMessageCardProps> = ({
  location,
  isMine = false,
  onStopLive,
}) => {
  const lat = Number(location.lat);
  const lng = Number(location.lng);
  const validCoords = Number.isFinite(lat) && Number.isFinite(lng);

  const inlineMapElRef = useRef<HTMLDivElement>(null);
  const inlineMapRef = useRef<L.Map | null>(null);
  const inlineMarkerRef = useRef<L.Marker | null>(null);

  const modalMapElRef = useRef<HTMLDivElement>(null);
  const modalMapRef = useRef<L.Map | null>(null);
  const modalMarkerRef = useRef<L.Marker | null>(null);

  const [expanded, setExpanded] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());

  const isLive = Boolean(location.isLive);
  const isExpired = Boolean(location.expiresAt && nowTick >= location.expiresAt);
  const isLiveActive = isLive && !location.stopped && !isExpired;

  useEffect(() => {
    if (!isLive || location.stopped || isExpired) return;
    const id = setInterval(() => setNowTick(Date.now()), 15000);
    return () => clearInterval(id);
  }, [isLive, location.stopped, isExpired]);

  useEffect(() => {
    if (!validCoords || !inlineMapElRef.current) return;
    if (!inlineMapRef.current) {
      const map = L.map(inlineMapElRef.current, {
        center: [lat, lng],
        zoom: 15,
        zoomControl: false,
        attributionControl: false,
        dragging: false,
        scrollWheelZoom: false,
        doubleClickZoom: false,
        boxZoom: false,
      });
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
      }).addTo(map);
      const icon = L.divIcon({
        className: "",
        html: `<div style="width:18px;height:18px;border-radius:9999px;background:${isLiveActive ? "#10b981" : "#00a884"};border:3px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.4);"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });
      const marker = L.marker([lat, lng], { icon }).addTo(map);
      inlineMapRef.current = map;
      inlineMarkerRef.current = marker;
      setTimeout(() => map.invalidateSize(), 60);
    } else {
      inlineMarkerRef.current?.setLatLng([lat, lng]);
      inlineMapRef.current.panTo([lat, lng], { animate: true });
    }
  }, [validCoords, lat, lng, isLiveActive]);

  useEffect(() => {
    return () => {
      if (inlineMapRef.current) {
        inlineMapRef.current.remove();
        inlineMapRef.current = null;
        inlineMarkerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!expanded || !validCoords || !modalMapElRef.current) {
      if (!expanded && modalMapRef.current) {
        modalMapRef.current.remove();
        modalMapRef.current = null;
        modalMarkerRef.current = null;
      }
      return;
    }
    if (!modalMapRef.current) {
      const map = L.map(modalMapElRef.current, {
        center: [lat, lng],
        zoom: 16,
        zoomControl: true,
        attributionControl: false,
      });
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
      }).addTo(map);
      const icon = L.divIcon({
        className: "",
        html: `<div style="width:20px;height:20px;border-radius:9999px;background:${isLiveActive ? "#10b981" : "#00a884"};border:3px solid #ffffff;box-shadow:0 2px 10px rgba(0,0,0,0.45);"></div>`,
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      });
      const marker = L.marker([lat, lng], { icon }).addTo(map);
      modalMapRef.current = map;
      modalMarkerRef.current = marker;
      setTimeout(() => map.invalidateSize(), 80);
    } else {
      modalMarkerRef.current?.setLatLng([lat, lng]);
      modalMapRef.current.panTo([lat, lng], { animate: true });
    }
  }, [expanded, validCoords, lat, lng, isLiveActive]);

  useEffect(() => {
    return () => {
      if (modalMapRef.current) {
        modalMapRef.current.remove();
        modalMapRef.current = null;
        modalMarkerRef.current = null;
      }
    };
  }, []);

  const osmUrl = validCoords
    ? `https://www.openstreetmap.org/?mlat=${encodeURIComponent(lat.toFixed(6))}&mlon=${encodeURIComponent(lng.toFixed(6))}#map=16/${encodeURIComponent(lat.toFixed(6))}/${encodeURIComponent(lng.toFixed(6))}`
    : "#";

  const remainingMin =
    isLiveActive && location.expiresAt
      ? Math.max(1, Math.ceil((location.expiresAt - nowTick) / 60000))
      : 0;

  return (
    <>
      <div
        className="w-[250px] sm:w-[276px] overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-panel)]"
        onClick={(e) => e.stopPropagation()}
      >
        {validCoords && (
          <div
            onClick={() => setExpanded(true)}
            className="relative h-32 w-full cursor-pointer overflow-hidden border-b border-[var(--border-color)] bg-[var(--bg-input-muted)]"
          >
            <div ref={inlineMapElRef} className="h-full w-full z-0" />
            {isLive && (
              <div
                className={`absolute left-2 top-2 z-[450] inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold shadow ${
                  isLiveActive
                    ? "bg-emerald-600 text-white"
                    : "bg-black/65 text-white/90"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isLiveActive ? "bg-white animate-pulse" : "bg-neutral-300"
                  }`}
                />
                {isLiveActive
                  ? `LIVE · ${remainingMin >= 60 ? `${Math.floor(remainingMin / 60)}h ${remainingMin % 60}m` : `${remainingMin}m`}`
                  : location.stopped
                  ? "Live i ndalur"
                  : "Live i skaduar"}
              </div>
            )}
          </div>
        )}

        <div className="flex items-center gap-2.5 bg-[var(--accent-teal)]/10 px-3 py-2">
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white ${
              isLiveActive ? "bg-emerald-600" : "bg-[var(--accent-teal)]"
            }`}
          >
            {isLive ? <Navigation className="h-3.5 w-3.5" /> : <MapPin className="h-3.5 w-3.5" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-bold text-[var(--text-primary)]">
              {location.label || (isLive ? "Live Location" : "Vendndodhja ime")}
            </div>
            {validCoords && (
              <div className="text-[10.5px] text-[var(--text-muted)] font-mono-tabular">
                {lat.toFixed(5)}, {lng.toFixed(5)}
                {typeof location.accuracy === "number" ? ` · ±${Math.round(location.accuracy)}m` : ""}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center divide-x divide-[var(--border-color)] border-t border-[var(--border-color)]">
          {validCoords && (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="flex flex-1 min-h-[38px] items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-bold text-[var(--accent-teal)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <MapPin className="h-3.5 w-3.5" /> Hap në Hartë
            </button>
          )}
          {isMine && isLiveActive && onStopLive && (
            <button
              type="button"
              onClick={onStopLive}
              className="flex flex-1 min-h-[38px] items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-bold text-red-600 hover:bg-red-500/10 dark:text-red-400 cursor-pointer"
            >
              <Square className="h-3 w-3" /> Ndalo Live
            </button>
          )}
        </div>
      </div>

      {expanded && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-xs"
          onClick={() => setExpanded(false)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--bg-panel)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-color)] px-4 py-3">
              <div>
                <h4 className="text-sm font-bold text-[var(--text-primary)]">
                  {location.label || (isLive ? "Live Location GPS" : "Vendndodhja në Hartë")}
                </h4>
                {validCoords && (
                  <p className="text-[11px] text-[var(--text-muted)] font-mono-tabular">
                    {lat.toFixed(6)}, {lng.toFixed(6)}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="h-[340px] w-full bg-[var(--bg-input-muted)]">
              <div ref={modalMapElRef} className="h-full w-full" />
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-[var(--border-color)] px-4 py-3">
              {isMine && isLiveActive && onStopLive ? (
                <button
                  type="button"
                  onClick={() => {
                    onStopLive();
                    setExpanded(false);
                  }}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-red-600 px-3.5 text-xs font-bold text-white hover:bg-red-700 cursor-pointer"
                >
                  <Square className="h-3.5 w-3.5" /> Ndalo Live Location
                </button>
              ) : (
                <span className="text-[11px] text-[var(--text-muted)]">
                  OpenStreetMap Live View
                </span>
              )}
              <a
                href={osmUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--accent-teal)] px-3.5 text-xs font-bold text-white hover:opacity-95"
              >
                <ExternalLink className="h-3.5 w-3.5" /> OpenStreetMap
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

