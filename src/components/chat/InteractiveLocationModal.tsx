import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { LocateFixed, MapPin, Navigation, RefreshCw, Send, X } from "lucide-react";
import type { LocationPayload } from "../../types.ts";

interface InteractiveLocationModalProps {
  open: boolean;
  onClose: () => void;
  onSendLocation: (location: LocationPayload) => void;
}

const LIVE_DURATIONS: Array<{ value: 15 | 60 | 480; label: string }> = [
  { value: 15, label: "15 minuta" },
  { value: 60, label: "1 orë" },
  { value: 480, label: "8 orë" },
];

export const InteractiveLocationModal: React.FC<InteractiveLocationModalProps> = ({
  open,
  onClose,
  onSendLocation,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const circleRef = useRef<L.Circle | null>(null);

  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy?: number } | null>(null);
  const [loadingGps, setLoadingGps] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [mode, setMode] = useState<"current" | "live">("current");
  const [durationMinutes, setDurationMinutes] = useState<15 | 60 | 480>(60);

  const fetchGpsPosition = () => {
    if (!("geolocation" in navigator)) {
      setGpsError("Pajisja nuk e mbështet GPS / gjeolokacionin.");
      return;
    }
    setLoadingGps(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        });
        setLoadingGps(false);
      },
      (err) => {
        setLoadingGps(false);
        if (err.code === 1) {
          setGpsError("Leja e vendndodhjes u refuzua. Aktivizo GPS-in në shfletues ose cilësimet e telefonit.");
        } else if (err.code === 3) {
          setGpsError("Kërkesa e GPS vonoi shumë. Provo përsëri në një vend me sinjal më të mirë.");
        } else {
          setGpsError("Nuk u mor dot vendndodhja nga GPS. Provo përsëri.");
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    );
  };

  useEffect(() => {
    if (!open) {
      setGpsError(null);
      setLabel("");
      setMode("current");
      return;
    }
    fetchGpsPosition();
  }, [open]);

  useEffect(() => {
    if (!open || !coords || !mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [coords.lat, coords.lng],
        zoom: 16,
        zoomControl: true,
        attributionControl: false,
      });
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
      }).addTo(map);

      const pinIcon = L.divIcon({
        className: "",
        html: `<div style="width:20px;height:20px;border-radius:9999px;background:#00a884;border:3px solid #ffffff;box-shadow:0 2px 10px rgba(0,0,0,0.38);"></div>`,
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      });

      const marker = L.marker([coords.lat, coords.lng], {
        icon: pinIcon,
        draggable: mode === "current",
      }).addTo(map);

      marker.on("dragend", () => {
        const ll = marker.getLatLng();
        setCoords((prev) => ({
          lat: ll.lat,
          lng: ll.lng,
          accuracy: prev?.accuracy,
        }));
      });

      const circle = L.circle([coords.lat, coords.lng], {
        radius: Math.min(Math.max(coords.accuracy || 25, 10), 400),
        color: "#00a884",
        fillColor: "#00a884",
        fillOpacity: 0.14,
        weight: 1.5,
      }).addTo(map);

      mapInstanceRef.current = map;
      markerRef.current = marker;
      circleRef.current = circle;

      setTimeout(() => {
        map.invalidateSize();
      }, 80);
    } else {
      markerRef.current?.setLatLng([coords.lat, coords.lng]);
      markerRef.current?.dragging?.[mode === "current" ? "enable" : "disable"]();
      circleRef.current?.setLatLng([coords.lat, coords.lng]);
      if (coords.accuracy) {
        circleRef.current?.setRadius(Math.min(Math.max(coords.accuracy, 10), 400));
      }
      mapInstanceRef.current.panTo([coords.lat, coords.lng], { animate: true });
    }
  }, [open, coords, mode]);

  useEffect(() => {
    if (!open && mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    }
  }, [open]);

  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markerRef.current = null;
        circleRef.current = null;
      }
    };
  }, []);

  if (!open) return null;

  const handleConfirmSend = () => {
    if (!coords) return;
    const now = Date.now();
    const trimmedLabel = label.trim();
    if (mode === "live") {
      const liveId = `live_${now}_${Math.random().toString(36).slice(2, 8)}`;
      onSendLocation({
        lat: coords.lat,
        lng: coords.lng,
        accuracy: coords.accuracy,
        label: trimmedLabel || "Live Location GPS",
        isLive: true,
        liveSessionId: liveId,
        durationMinutes,
        expiresAt: now + durationMinutes * 60_000,
        updatedAt: now,
        stopped: false,
      });
    } else {
      onSendLocation({
        lat: coords.lat,
        lng: coords.lng,
        accuracy: coords.accuracy,
        label: trimmedLabel || "Vendndodhja aktuale",
        isLive: false,
        updatedAt: now,
      });
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--bg-panel)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-color)] px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent-teal)]/15 text-[var(--accent-teal)]">
              <MapPin className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                Ndaj Vendndodhjen
              </h3>
              <p className="text-[11px] text-[var(--text-muted)]">
                Hartë interaktive & GPS e kriptuar E2EE
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Mbyll"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {/* Interactive Map Area */}
          <div className="relative h-52 w-full overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)]">
            <div ref={mapContainerRef} className="h-full w-full z-0" />

            {loadingGps && !coords && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[var(--bg-panel)]/90 px-4 text-center">
                <RefreshCw className="h-6 w-6 animate-spin text-[var(--accent-teal)]" />
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  Duke gjetur vendndodhjen me GPS...
                </span>
              </div>
            )}

            {gpsError && !coords && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 bg-[var(--bg-panel)]/95 px-5 text-center">
                <p className="text-xs font-semibold text-red-600 dark:text-red-400">{gpsError}</p>
                <button
                  type="button"
                  onClick={fetchGpsPosition}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--accent-teal)] px-3.5 text-xs font-bold text-white cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Provo përsëri
                </button>
              </div>
            )}

            {coords && (
              <button
                type="button"
                onClick={fetchGpsPosition}
                title="Rifresko GPS"
                className="absolute bottom-2.5 right-2.5 z-[450] flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-color)] bg-[var(--bg-panel)] text-[var(--accent-teal)] shadow-md hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <LocateFixed className={`h-4 w-4 ${loadingGps ? "animate-spin" : ""}`} />
              </button>
            )}
          </div>

          {coords && (
            <div className="flex items-center justify-between rounded-lg bg-[var(--bg-input-muted)] px-3 py-1.5 text-[11px] text-[var(--text-muted)] font-mono-tabular">
              <span>
                {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
              </span>
              {typeof coords.accuracy === "number" && (
                <span>Saktësia ±{Math.round(coords.accuracy)}m</span>
              )}
            </div>
          )}

          {/* Mode Toggle: Current vs Live */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMode("current")}
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                mode === "current"
                  ? "border-[var(--accent-teal)] bg-[var(--accent-teal)]/12 text-[var(--accent-teal)]"
                  : "border-[var(--border-color)] bg-[var(--bg-input-muted)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              }`}
            >
              <MapPin className="h-3.5 w-3.5" /> Vendndodhja Aktuale
            </button>
            <button
              type="button"
              onClick={() => setMode("live")}
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                mode === "live"
                  ? "border-emerald-600 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                  : "border-[var(--border-color)] bg-[var(--bg-input-muted)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              }`}
            >
              <Navigation className="h-3.5 w-3.5" /> Live Location
            </button>
          </div>

          {mode === "live" && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-2.5 space-y-2">
              <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                Kohëzgjatja e gjurmimit live me GPS:
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {LIVE_DURATIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDurationMinutes(opt.value)}
                    className={`min-h-[38px] rounded-lg border px-2 text-xs font-bold cursor-pointer ${
                      durationMinutes === opt.value
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-[var(--border-color)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            maxLength={60}
            placeholder="Shënim opsional (p.sh. Sheshi Skënderbej)..."
            className="h-11 w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent-teal)]"
          />

          <button
            type="button"
            disabled={!coords}
            onClick={handleConfirmSend}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-green)] px-4 text-xs font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-45 cursor-pointer"
          >
            <Send className="h-4 w-4" />
            {mode === "live"
              ? `Dërgo Live Location (${LIVE_DURATIONS.find((d) => d.value === durationMinutes)?.label})`
              : "Dërgo Vendndodhjen Aktuale"}
          </button>
        </div>
      </div>
    </div>
  );
};
