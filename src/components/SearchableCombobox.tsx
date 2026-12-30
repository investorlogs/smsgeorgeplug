"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

export type ComboboxOption = {
  slug: string;
  name: string;
  qty?: number;
  priceUsd?: number;
};

export function SearchableCombobox({
  label,
  placeholder,
  options,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  placeholder: string;
  options: ComboboxOption[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const selected = options.find((option) => option.slug === value);

  useEffect(() => {
    function closeOutside(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }

    document.addEventListener("mousedown", closeOutside);
    return () => document.removeEventListener("mousedown", closeOutside);
  }, []);

  useEffect(() => {
    setQuery("");
  }, [value]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return options;

    return options.filter((option) =>
      `${option.name} ${option.slug}`.toLowerCase().includes(normalized),
    );
  }, [options, query]);

  return (
    <div ref={rootRef} className="relative">
      <label htmlFor={id} className="block text-sm font-medium text-zinc-300">
        {label}
        <button
          id={id}
          type="button"
          disabled={disabled}
          onClick={() => setOpen((current) => !current)}
          className="mt-2 flex w-full items-center justify-between rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-left text-zinc-100 outline-none transition focus:border-emerald-500 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <span>{selected?.name ?? placeholder}</span>
          <span className="ml-3 text-zinc-500">▾</span>
        </button>
      </label>

      {open && !disabled && (
        <div className="absolute z-30 mt-2 w-full rounded-xl border border-zinc-700 bg-zinc-950 p-2 shadow-2xl shadow-black/50">
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={`Search ${label.toLowerCase()}…`}
            className="mb-2 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-sm text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-emerald-500"
          />
          <div className="max-h-72 overflow-y-auto">
            {filtered.map((option) => (
              <button
                key={option.slug}
                type="button"
                onClick={() => {
                  onChange(option.slug);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm transition ${
                  option.slug === value
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "text-zinc-300 hover:bg-zinc-900"
                }`}
              >
                <span>{option.name}</span>
                {typeof option.qty === "number" && (
                  <span className="ml-3 text-xs text-zinc-500">{option.qty.toLocaleString()} in stock</span>
                )}
              </button>
            ))}
            {filtered.length === 0 && (
              <p className="px-3 py-6 text-center text-sm text-zinc-500">No matches found</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
