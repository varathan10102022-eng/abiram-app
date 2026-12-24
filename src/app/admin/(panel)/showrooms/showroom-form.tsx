"use client";

import { useState, useTransition } from "react";
import type { Showroom } from "@/lib/shop";
import { directionsHref } from "@/lib/showrooms";
import { saveShowroom } from "./actions";
import { limitMobile, tenDigits } from "@/lib/mobile-input";

export type AttendanceSettings = { latitude: number | null; longitude: number | null; attendanceRadius: number; workStart: string | null };

export function ShowroomForm({ showroom: s, attendance: a, invoiceCode }: { showroom: Showroom; attendance: AttendanceSettings; invoiceCode: string }) {
  const [code, setCode] = useState(invoiceCode);
  const [opened, setOpened] = useState(s.opened);
  const [location, setLocation] = useState(a.latitude !== null && a.longitude !== null ? `${a.latitude}, ${a.longitude}` : "");
  const [locating, setLocating] = useState("");
  const [pending, start] = useTransition();
  const [fields, setFields] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const box = (k: string) => `mt-1 w-full rounded-lg border bg-surface px-3 py-2 text-sm ${fields[k] ? "border-red-500" : "border-border"}`;
  const err = (k: string) => fields[k] && <span className="text-xs text-red-700">{fields[k]}</span>;

  return (
    <form
      noValidate
      onChange={() => setSaved(false)}
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const get = (k: string) => String(f.get(k) ?? "");
        start(async () => {
          const res = await saveShowroom({ id: s.id, address: get("address"), phone: get("phone"), hours: get("hours"), mapUrl: get("mapUrl"),
            location, attendanceRadius: get("attendanceRadius"), workStart: get("workStart"), invoiceCode: code, opened });
          setFields(res.ok ? {} : res.fields);
          setSaved(res.ok);
        });
      }}
      className="space-y-3 rounded-xl border border-border bg-surface p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{s.name}</h2>
        {!opened && <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">Opening soon</span>}
      </div>
      <label className={`flex items-start gap-3 rounded-lg border p-3 ${opened ? "border-border" : "border-amber-300 bg-amber-50"}`}>
        <input type="checkbox" checked={opened} onChange={(e) => setOpened(e.target.checked)} className="mt-0.5 h-5 w-5 accent-[var(--color-brand)]" />
        <span className="text-sm">
          <span className="font-medium">Open to customers</span>
          <span className="block text-xs text-muted">
            {opened
              ? "Shown on the website, the stock sheet, transfers and attendance."
              : "Opening soon: hidden from the website, the stock sheet, transfers and attendance. Purchase bills and the overview already include it. Tick and Save on opening day."}
          </span>
        </span>
      </label>
      <label className="block">
        <span className="text-sm font-medium">Street address</span>
        <input name="address" defaultValue={s.address} placeholder="Door no., street, landmark" className={box("address")} />
        {err("address")}
      </label>
      <label className="block">
        <span className="text-sm font-medium">Showroom phone <span className="font-normal text-muted">(also used for WhatsApp)</span></span>
        <input name="phone" defaultValue={tenDigits(s.phone ?? "")} inputMode="numeric" onInput={limitMobile} placeholder="10-digit mobile" className={box("phone")} />
        {err("phone")}
      </label>
      <label className="block">
        <span className="text-sm font-medium">Opening hours</span>
        <input name="hours" defaultValue={s.hours ?? ""} placeholder="Mon–Sat 9:30 am – 8:30 pm · Sunday 10 am – 2 pm" className={box("hours")} />
        {err("hours")}
      </label>
      <label className="block">
        <span className="text-sm font-medium">Google Maps link</span>
        <input name="mapUrl" defaultValue={s.mapUrl ?? ""} inputMode="url" placeholder="https://maps.app.goo.gl/…" className={box("mapUrl")} />
        <span className="text-xs text-muted">
          In Google Maps, open the shop → Share → Copy link. Empty = search by address (
          <a href={directionsHref(s)} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">test</a>).
        </span>
        {err("mapUrl")}
      </label>
      <label className="block">
        <span className="text-sm font-medium">Invoice code</span>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 5))}
          placeholder="ONG"
          className={`${box("invoiceCode")} max-w-32 font-mono uppercase`}
        />
        <span className="block text-xs text-muted">
          This showroom&apos;s invoices are numbered on their own: <span className="font-mono">{code || "…"}-{new Date().getFullYear()}-00001</span>, 00002…
          {code !== invoiceCode && " Changing it starts a new series from 00001."}
        </span>
        {err("invoiceCode")}
      </label>
      <fieldset className="space-y-3 rounded-lg border border-border p-3">
        <legend className="px-1 text-sm font-semibold">Staff attendance</legend>
        <label className="block">
          <span className="text-sm font-medium">Showroom location</span>
          <div className="mt-1 flex gap-2">
            <input
              name="location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="10.3797, 79.0271"
              className={`${box("location")} mt-0 flex-1`}
            />
            <button
              type="button"
              onClick={() => {
                if (!("geolocation" in navigator)) return setLocating("This browser can't read location.");
                setLocating("Finding…");
                navigator.geolocation.getCurrentPosition(
                  (p) => {
                    setLocation(`${p.coords.latitude.toFixed(6)}, ${p.coords.longitude.toFixed(6)}`);
                    setLocating(`Got it (±${Math.round(p.coords.accuracy)} m). Press Save.`);
                    setSaved(false);
                  },
                  () => setLocating("Couldn't get your location. Allow location and turn on GPS."),
                  { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
                );
              }}
              className="shrink-0 rounded-lg border border-brand px-3 py-2 text-sm font-medium text-brand hover:bg-brand-soft"
            >
              📍 Use my location
            </button>
          </div>
          <span className="text-xs text-muted">
            {locating || "Stand inside the showroom and tap “Use my location”, or in Google Maps long-press the shop and paste the numbers."}
          </span>
          {err("location")}
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-sm font-medium">Allowed distance (m)</span>
            <input name="attendanceRadius" type="number" min={30} max={2000} defaultValue={a.attendanceRadius} className={box("attendanceRadius")} />
            {err("attendanceRadius")}
          </label>
          <label className="block">
            <span className="text-sm font-medium">Work starts at</span>
            <input name="workStart" type="time" defaultValue={a.workStart ?? ""} className={box("workStart")} />
            {err("workStart")}
          </label>
        </div>
        <span className="block text-xs text-muted">Staff can mark present only within this distance. Check-ins after the start time show as Late.</span>
      </fieldset>
      <div className="flex items-center gap-3">
        <button disabled={pending} className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-strong disabled:opacity-60">
          {pending ? "Saving…" : "Save"}
        </button>
        {saved && <span className="text-sm text-emerald-700">✓ Saved</span>}
      </div>
    </form>
  );
}
