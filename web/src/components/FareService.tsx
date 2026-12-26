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

/** Shown when a fare other than normal is selected: the NTC lists do not say which routes run such buses. */
export function FareServiceNote({ service, className = "" }: { service: Service; className?: string }) {
  if (service === "normal") return null;
  return (
    <p className={`text-[0.8125rem] text-muted ${className}`}>
      {serviceLabel(service)} fares apply only where a {serviceLabel(service).toLowerCase()} bus runs. The NTC lists do not say which routes have one.
    </p>
  );
}
