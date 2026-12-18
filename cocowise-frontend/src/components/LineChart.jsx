import { useId, useMemo, useRef, useState } from "react";
import "../ui.css";

const VIEW_W = 640;
const M = { top: 14, right: 18, bottom: 34, left: 48 };

const fmtNum = (v) => Number(v).toLocaleString("id-ID", { maximumFractionDigits: 1 });
const fmtTime = (ms) =>
  new Date(ms).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

function buildDomain(values) {
  if (!values.length) return [0, 1];
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const pad = (max - min) * 0.1;
  return [min - pad, max + pad];
}

const toNumber = (v) => (v === null || v === undefined || v === "" ? null : Number(v));

/**
 * data   : [{ time: <ms epoch>, <key>: nilai, ... }]  (urutan bebas)
 * series : [{ key, label, color }]
 */
export default function LineChart({
  title,
  unit = "",
  series,
  data,
  height = 260,
  referenceLine = null, // { value, label } garis target putus-putus
  emptyText = "Belum ada data sensor."
}) {
  const [hoverIndex, setHoverIndex] = useState(null);
  const svgRef = useRef(null);
  const titleId = useId();

  const rows = useMemo(
    () => data.filter((r) => Number.isFinite(r.time)).sort((a, b) => a.time - b.time),
    [data]
  );

  if (!rows.length) {
    return (
      <figure className="chart-card">
        <figcaption>{title}</figcaption>
        <div className="chart-empty">{emptyText}</div>
      </figure>
    );
  }

  const innerW = VIEW_W - M.left - M.right;
  const innerH = height - M.top - M.bottom;

  let xMin = rows[0].time;
  let xMax = rows[rows.length - 1].time;
  if (xMin === xMax) {
    xMin -= 30000;
    xMax += 30000;
  }

  const allValues = rows.flatMap((r) =>
    series.map((s) => toNumber(r[s.key])).filter((v) => Number.isFinite(v))
  );
  const refValue = referenceLine ? Number(referenceLine.value) : null;
  const [y0, y1] = buildDomain(Number.isFinite(refValue) ? [...allValues, refValue] : allValues);

  const x = (t) => M.left + ((t - xMin) / (xMax - xMin)) * innerW;
  const y = (v) => M.top + (1 - (v - y0) / (y1 - y0)) * innerH;

  const yTicks = Array.from({ length: 5 }, (_, i) => y0 + ((y1 - y0) * i) / 4);
  const xTicks = Array.from({ length: 4 }, (_, i) => xMin + ((xMax - xMin) * i) / 3);

  const pathFor = (key) => {
    let d = "";
    let pen = false;
    rows.forEach((r) => {
      const v = toNumber(r[key]);
      if (!Number.isFinite(v)) {
        pen = false; // putus garis jika data kosong
        return;
      }
      d += `${pen ? "L" : "M"}${x(r.time).toFixed(1)},${y(v).toFixed(1)} `;
      pen = true;
    });
    return d.trim();
  };

  function handleMove(event) {
    const rect = svgRef.current.getBoundingClientRect();
    if (!rect.width) return;
    const vx = ((event.clientX - rect.left) / rect.width) * VIEW_W;
    let best = 0;
    let bestDist = Infinity;
    rows.forEach((r, i) => {
      const dist = Math.abs(x(r.time) - vx);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    });
    setHoverIndex(best);
  }

  const last = rows[rows.length - 1];
  const hovered = hoverIndex !== null ? rows[Math.min(hoverIndex, rows.length - 1)] : null;
  const summary = series
    .map((s) => {
      const v = toNumber(last[s.key]);
      return `${s.label} ${Number.isFinite(v) ? fmtNum(v) + unit : "tidak ada data"}`;
    })
    .join(", ");

  return (
    <figure className="chart-card">
      <figcaption id={titleId}>{title}</figcaption>

      <ul className="chart-legend">
        {series.map((s) => (
          <li key={s.key}>
            <span className="chart-swatch" style={{ background: s.color }} />
            {s.label}
          </li>
        ))}
      </ul>

      <div className="chart-wrap">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${VIEW_W} ${height}`}
          role="img"
          aria-labelledby={titleId}
          aria-label={`${title}. Terbaru: ${summary}`}
          onPointerMove={handleMove}
          onPointerLeave={() => setHoverIndex(null)}
        >
          {yTicks.map((t) => (
            <g key={t}>
              <line className="chart-grid" x1={M.left} x2={VIEW_W - M.right} y1={y(t)} y2={y(t)} />
              <text className="chart-tick" x={M.left - 8} y={y(t) + 4} textAnchor="end">
                {fmtNum(t)}
              </text>
            </g>
          ))}

          {xTicks.map((t, i) => (
            <text
              key={t}
              className="chart-tick"
              x={x(t)}
              y={height - 10}
              textAnchor={i === 0 ? "start" : i === xTicks.length - 1 ? "end" : "middle"}
            >
              {fmtTime(t)}
            </text>
          ))}

          <text className="chart-unit" x={M.left} y={M.top - 2}>
            {unit}
          </text>

          {Number.isFinite(refValue) && (
            <g>
              <line className="chart-reference" x1={M.left} x2={VIEW_W - M.right} y1={y(refValue)} y2={y(refValue)} />
              <text className="chart-reference-label" x={VIEW_W - M.right} y={y(refValue) - 5} textAnchor="end">
                {referenceLine.label}
              </text>
            </g>
          )}

          {series.map((s) => (
            <path key={s.key} d={pathFor(s.key)} fill="none" stroke={s.color} strokeWidth="2.2"
              strokeLinejoin="round" strokeLinecap="round" />
          ))}

          {series.map((s) => {
            const v = toNumber(last[s.key]);
            return Number.isFinite(v) ? (
              <circle key={s.key} cx={x(last.time)} cy={y(v)} r="3.5" fill={s.color} />
            ) : null;
          })}

          {hovered && (
            <g>
              <line className="chart-cursor" x1={x(hovered.time)} x2={x(hovered.time)}
                y1={M.top} y2={M.top + innerH} />
              {series.map((s) => {
                const v = toNumber(hovered[s.key]);
                return Number.isFinite(v) ? (
                  <circle key={s.key} cx={x(hovered.time)} cy={y(v)} r="4.5" fill="#fff"
                    stroke={s.color} strokeWidth="2" />
                ) : null;
              })}
            </g>
          )}
        </svg>

        {hovered && (
          <div
            className={`chart-tooltip${x(hovered.time) / VIEW_W > 0.6 ? " flip" : ""}`}
            style={{ left: `${(x(hovered.time) / VIEW_W) * 100}%` }}
          >
            <strong>{fmtTime(hovered.time)}</strong>
            {series.map((s) => {
              const v = toNumber(hovered[s.key]);
              return (
                <span key={s.key}>
                  <i style={{ background: s.color }} />
                  {s.label}: {Number.isFinite(v) ? `${fmtNum(v)}${unit}` : "-"}
                </span>
              );
            })}
          </div>
        )}
      </div>
    </figure>
  );
}