"use client";

/**
 * Small dependency-free charts for the admin.
 * Single series, so no legend: the panel title says what is plotted.
 * Marks use --color-chart; all text uses text tokens. Every chart can be shown as a table.
 */

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Round an axis maximum up to a clean number (1, 2, 2.5, 5 × 10^n). */
function niceMax(value: number): number {
  if (value <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(value)));
  const f = value / exp;
  const step = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return step * exp;
}

export interface ColumnDatum {
  key: string;
  label: string;
  /** Longer label for the tooltip and table. */
  fullLabel?: string;
  value: number;
  /** Extra lines for the tooltip and table, e.g. order count. */
  details?: { label: string; value: string }[];
}

export function ColumnChart({
  data,
  formatValue,
  formatTick,
  valueLabel,
  height = 240,
}: {
  data: ColumnDatum[];
  formatValue: (v: number) => string;
  formatTick?: (v: number) => string;
  valueLabel: string;
  height?: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);
  const tableId = useId();

  const m = { top: 12, right: 8, bottom: 28, left: 56 };
  const plotW = Math.max(0, width - m.left - m.right);
  const plotH = height - m.top - m.bottom;
  // Four round steps (e.g. 0, 1K, 2K, 3K, 4K) so tick labels stay clean.
  const step = niceMax(Math.max(0, ...data.map((d) => d.value)) / 4);
  const max = step * 4;
  const ticks = [0, 1, 2, 3, 4].map((i) => i * step);
  const band = data.length ? plotW / data.length : 0;
  const barW = Math.max(2, Math.min(24, band * 0.7));
  const y = (v: number) => m.top + plotH - (v / max) * plotH;
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(plotW / 64))));
  const tick = formatTick ?? formatValue;

  const bar = (i: number, v: number) => {
    const h = (v / max) * plotH;
    if (h <= 0) return null;
    const x = m.left + band * i + (band - barW) / 2;
    const top = y(v);
    const r = Math.min(4, barW / 2, h);
    const base = m.top + plotH;
    return `M${x},${base} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${base} Z`;
  };

  const hovered = hover !== null ? data[hover] : null;
  const tipLeft = hover !== null ? Math.min(Math.max(m.left + band * hover + band / 2, 80), width - 80) : 0;

  return (
    <div>
      <div ref={ref} className="relative w-full" style={{ height }}>
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-label={`${valueLabel} chart. Use the table view for exact values.`} onMouseLeave={() => setHover(null)}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={m.left} x2={width - m.right} y1={y(t)} y2={y(t)} stroke="var(--color-chart-grid)" strokeWidth={1} />
                <text x={m.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-on-surface-variant text-[11px] tabular-nums">
                  {tick(t)}
                </text>
              </g>
            ))}
            {data.map((d, i) => {
              const path = bar(i, d.value);
              return (
                <g key={d.key}>
                  {path && <path d={path} fill="var(--color-chart)" opacity={hover === null || hover === i ? 1 : 0.45} />}
                  {i % labelEvery === 0 && (
                    <text x={m.left + band * i + band / 2} y={height - 8} textAnchor="middle" className="fill-on-surface-variant text-[11px]">
                      {d.label}
                    </text>
                  )}
                  {/* Hit target: the whole column band, larger than the mark. */}
                  <rect
                    x={m.left + band * i}
                    y={m.top}
                    width={band}
                    height={plotH}
                    fill="transparent"
                    tabIndex={0}
                    aria-label={`${d.fullLabel ?? d.label}: ${formatValue(d.value)}`}
                    onMouseEnter={() => setHover(i)}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(null)}
                    className="outline-none"
                  />
                </g>
              );
            })}
            {hover !== null && (
              <line x1={m.left + band * hover + band / 2} x2={m.left + band * hover + band / 2} y1={m.top} y2={m.top + plotH} stroke="var(--color-outline)" strokeWidth={1} pointerEvents="none" />
            )}
          </svg>
        )}
        {hovered && (
          <div
            role="status"
            className="pointer-events-none absolute top-0 z-10 min-w-36 -translate-x-1/2 rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-sm shadow-md"
            style={{ left: tipLeft }}
          >
            <p className="text-label-md text-on-surface">{hovered.fullLabel ?? hovered.label}</p>
            <p className="flex items-center justify-between gap-gutter-md">
              <span className="flex items-center gap-1.5 text-on-surface-variant">
                <span aria-hidden className="inline-block size-2 rounded-sm bg-chart" />
                {valueLabel}
              </span>
              <span className="tabular-nums text-on-surface">{formatValue(hovered.value)}</span>
            </p>
            {hovered.details?.map((d) => (
              <p key={d.label} className="flex justify-between gap-gutter-md">
                <span className="text-on-surface-variant">{d.label}</span>
                <span className="tabular-nums text-on-surface">{d.value}</span>
              </p>
            ))}
          </div>
        )}
      </div>
      <TableToggle open={showTable} onToggle={() => setShowTable((s) => !s)} controls={tableId} />
      {showTable && (
        <div id={tableId} className="mt-gutter-sm max-h-64 overflow-auto rounded-sm border border-outline-variant">
          <table className="w-full text-body-sm">
            <thead className="sticky top-0 bg-surface-container-low">
              <tr>
                <th scope="col" className="px-3 py-2 text-left text-label-md">
                  Period
                </th>
                <th scope="col" className="px-3 py-2 text-right text-label-md">
                  {valueLabel}
                </th>
                {data[0]?.details?.map((d) => (
                  <th key={d.label} scope="col" className="px-3 py-2 text-right text-label-md">
                    {d.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.key} className="border-t border-outline-variant">
                  <td className="px-3 py-1.5">{d.fullLabel ?? d.label}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{formatValue(d.value)}</td>
                  {d.details?.map((x) => (
                    <td key={x.label} className="px-3 py-1.5 text-right tabular-nums">
                      {x.value}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function TableToggle({ open, onToggle, controls }: { open: boolean; onToggle: () => void; controls: string }) {
  return (
    <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={controls} className="mt-gutter-sm text-label-md text-secondary underline underline-offset-4 cursor-pointer">
      {open ? "Hide table" : "View as table"}
    </button>
  );
}

/** Horizontal bars with the value at the tip. Good for counts by category. */
export function BarList({
  items,
  formatValue = (v) => v.toLocaleString(),
  emptyLabel = "No data for this period.",
}: {
  items: { key: string; label: ReactNode; value: number; href?: string }[];
  formatValue?: (v: number) => string;
  emptyLabel?: string;
}) {
  const max = Math.max(0, ...items.map((i) => i.value));
  if (max === 0) return <p className="text-body-md text-on-surface-variant">{emptyLabel}</p>;
  return (
    <ul className="flex flex-col gap-gutter-sm">
      {items.map((i) => (
        <li key={i.key} className="grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-gutter-sm">
          <span className="truncate text-body-sm text-on-surface-variant">{i.label}</span>
          <span className="flex items-center gap-gutter-sm">
            <span
              aria-hidden
              className={cn("h-3 rounded-r-[4px] bg-chart", i.value === 0 && "hidden")}
              style={{ width: `${(i.value / max) * 85}%`, minWidth: i.value ? 2 : 0 }}
            />
            <span className="text-body-sm tabular-nums text-on-surface">{formatValue(i.value)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
