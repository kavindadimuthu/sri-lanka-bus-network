"use client";
// Bus type picker for fares (normal / semi-luxury / luxury). The choice is a display setting, kept in the browser.
import { SERVICES, serviceLabel, type Service } from "@/lib/data";
import { updateSettings, useSettings } from "@/lib/settings";

export function FareServicePicker({ className = "" }: { className?: string }) {
  const { fareService } = useSettings();
  return (
    <div role="radiogroup" aria-label="Bus type for fares" className={`inline-flex rounded-lg border border-line bg-paper p-0.5 ${className}`}>
      {SERVICES.map((s) => (
        <button key={s.id} role="radio" aria-checked={fareService === s.id} onClick={() => updateSettings({ fareService: s.id })}
          className={`rounded-md px-2.5 py-1 text-[0.7812rem] font-semibold transition ${fareService === s.id ? "bg-white text-blue shadow-sm ring-1 ring-line" : "text-muted hover:text-ink"}`}>
          {s.label}
        </button>
      ))}
    </div>
  );
}

/** Shown when a fare other than normal is selected. With `has` (the route's timetable service types) it can
 *  say whether this route has such buses; otherwise the fare lists alone do not tell. */
export function FareServiceNote({ service, has, className = "" }: { service: Service; has?: Service[] | null; className?: string }) {
  if (service === "normal") return null;
  const label = serviceLabel(service).toLowerCase();
  if (has && has.includes(service))
    return <p className={`text-[0.8125rem] text-muted ${className}`}>This route has {label} buses in its NTC timetable.</p>;
  return (
    <p className={`text-[0.8125rem] text-muted ${className}`}>
      {serviceLabel(service)} fares apply only where a {label} bus runs.{has ? ` This route's NTC timetable lists no ${label} buses.` : " The NTC lists do not say which routes have one."}
    </p>
  );
}
