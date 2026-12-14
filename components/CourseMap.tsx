"use client";
import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import type { Course } from "@/lib/types";

export default function CourseMap({ courses, height = 240 }: { courses: Course[]; height?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const key = courses.map((c) => c.id).join();

  useEffect(() => {
    let map: import("leaflet").Map | undefined;
    let cancelled = false;
    import("leaflet").then(({ default: L }) => {
      if (cancelled || !box.current) return;
      map = L.map(box.current, { scrollWheelZoom: false });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);
      const icon = L.divIcon({ className: "pin", html: "<i></i>", iconSize: [26, 34], iconAnchor: [4, 33], popupAnchor: [8, -30] });
      for (const c of courses) {
        const label = document.createElement("a");
        label.href = `/course/${encodeURIComponent(c.id)}`;
        label.textContent = c.name;
        L.marker([c.latitude, c.longitude], { icon, title: c.name, alt: c.name }).addTo(map).bindPopup(label);
      }
      if (courses.length) map.fitBounds(L.latLngBounds(courses.map((c) => [c.latitude, c.longitude])), { padding: [36, 36], maxZoom: 13 });
      else map.setView([44, -108], 3);
    });
    return () => {
      cancelled = true;
      map?.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return <div ref={box} className="map" style={{ height }} role="region" aria-label="Map of golf courses" />;
}
