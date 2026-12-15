import { useState } from "react";
import { format } from "date-fns";
import { Users, UserCheck, UserX, Clock3, ChevronDown } from "lucide-react";
import { Person, shift, View, statuses } from "@/data/model";

export function pretty(day: string, pattern = "MMM d, yyyy") {
  return format(new Date(day + "T12:00:00"), pattern);
}
function curve(
  values: number[],
  width: number,
  height: number,
  min: number,
  max: number,
) {
  const points = values.map((v, i) => [
    (i * width) / (values.length - 1),
    height - ((v - min) * height) / (max - min || 1),
  ]);
  const path = points
    .map(([x, y], i) => {
      if (!i) return "M0 " + y;
      const [a, b] = points[i - 1];
      const mid = (a + x) / 2;
      return "C" + mid + " " + b + " " + mid + " " + y + " " + x + " " + y;
    })
    .join(" ");
  return { path, points };
}
const colors = ["#3866f6", "#12b981", "#f35b65", "#f5a524"];
function Area({
  id,
  path,
  width,
  height,
}: {
  id: string;
  path: string;
  width: number;
  height: number;
}) {
  return (
    <svg
      viewBox={"0 -3 " + width + " " + (height + 6)}
      preserveAspectRatio="none"
      aria-hidden
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".22" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".01" />
        </linearGradient>
      </defs>
      <path
        fill={"url(#" + id + ")"}
        d={path + " L" + width + " " + height + " L0 " + height + " Z"}
      />
      <path
        stroke="currentColor"
        strokeWidth={id === "main" ? 3 : 2}
        vectorEffect="non-scaling-stroke"
        fill="none"
        d={path}
      />
    </svg>
  );
}
export default function Charts({
  data,
  people,
  day,
}: {
  data: View;
  people: Person[];
  day: string;
}) {
  const [period, setPeriod] = useState(7);
  const [hover, setHover] = useState(-1);
  const series = Array.from({ length: period }, (_, i) => {
    const date = shift(day, i - period + 1);
    const values = people.map((p) => data.records[date]?.[p.id]?.status);
    const counts = statuses.map((s) => values.filter((v) => v === s).length);
    const total = counts.reduce((a, b) => a + b, 0);
    return {
      date,
      counts,
      total,
      rate: total ? Math.round((100 * (total - counts[1])) / total) : 0,
    };
  });
  const { counts, total, rate } = series[period - 1];
  const marked = series.filter((x) => x.total);
  const minimum =
    marked.length && Math.min(...marked.map((x) => x.rate)) >= 60 ? 60 : 0;
  const { points, path } = curve(
    series.map((x, i) => {
      if (x.total) return x.rate;
      const before = series
        .slice(0, i)
        .reverse()
        .find((p) => p.total);
      const after = series.slice(i + 1).find((p) => p.total);
      if (!before || !after) return before?.rate ?? after?.rate ?? 0;
      return (
        before.rate +
        ((after.rate - before.rate) * (i - series.indexOf(before))) /
          (series.indexOf(after) - series.indexOf(before))
      );
    }),
    600,
    180,
    minimum,
    100,
  );
  let offset = 0;
  return (
    <>
      <section className="metrics">
        {[Users, UserCheck, UserX, Clock3].map((Icon, i) => {
          const values = marked
            .slice(-7)
            .map((x) => (i ? x.counts[i - 1] : x.total));
          if (!values.length) values.push(0);
          if (values.length === 1) values.push(values[0]);
          const spark = curve(
            values,
            90,
            34,
            Math.max(0, Math.min(...values) - 1),
            Math.max(...values) + 1,
          );
          return (
            <article key={i} style={{ color: colors[i] }}>
              <div className="row">
                <span className="icon">
                  <Icon size={21} />
                </span>
                <strong>
                  {i
                    ? statuses[i - 1]
                    : "Total " + (people[0]?.group.toLowerCase() || "people")}
                </strong>
              </div>
              <div className="row spread">
                <b>{i ? counts[i - 1] : people.length}</b>
                <div
                  className="spark"
                  title={
                    i
                      ? "Daily " + statuses[i - 1].toLowerCase() + " count"
                      : "Daily marked count"
                  }
                >
                  <Area
                    path={spark.path}
                    width={90}
                    height={34}
                    id={"spark" + i}
                  />
                </div>
              </div>
            </article>
          );
        })}
      </section>
      <section className="charts">
        <article>
          <div className="row spread">
            <h2>Attendance trend</h2>
            <label className="select">
              Last {period} days <ChevronDown size={15} />
              <select
                aria-label="Trend range"
                value={period}
                onChange={(e) => setPeriod(+e.target.value)}
              >
                {[7, 14, 30].map((x) => (
                  <option value={x} key={x}>
                    Last {x} days
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="plot" onMouseLeave={() => setHover(-1)}>
            {(minimum ? [100, 90, 80, 70, 60] : [100, 75, 50, 25, 0]).map(
              (n, i) => (
                <div className="gridline" key={n} style={{ top: i * 25 + "%" }}>
                  <span>{n}%</span>
                </div>
              ),
            )}
            {marked.length ? (
              <Area path={path} width={600} height={180} id="main" />
            ) : (
              <p className="empty">No marks in this period</p>
            )}
            {points.map(([x, y], i) => (
              <div
                className="point"
                key={i}
                style={{ left: x / 6 + "%", width: 100 / period + "%" }}
                onMouseEnter={() => setHover(i)}
                onClick={() => setHover(i)}
              >
                {series[i].total > 0 && (period === 7 || hover === i) && (
                  <i style={{ top: y / 1.8 + "%" }} />
                )}
                {(i % Math.ceil(period / 7) === 0 || i === period - 1) && (
                  <small>
                    {pretty(series[i].date, period === 7 ? "EEE" : "d")}
                  </small>
                )}
                {hover === i && (
                  <em style={{ top: y / 1.8 + "%" }}>
                    {pretty(series[i].date, "MMM d")} ·{" "}
                    {series[i].total ? series[i].rate + "%" : "No marks"}
                  </em>
                )}
              </div>
            ))}
          </div>
        </article>
        <article>
          <h2>Attendance breakdown</h2>
          <div className="ring">
            <svg viewBox="0 0 120 120">
              {!total && (
                <circle
                  cx="60"
                  cy="60"
                  r="51"
                  fill="none"
                  stroke="#eef1f7"
                  strokeWidth="13"
                />
              )}
              {counts.map((n, i) => {
                const length = (n / (total || 1)) * 100;
                const start = offset;
                offset += length;
                return n ? (
                  <circle
                    key={i}
                    pathLength="100"
                    cx="60"
                    cy="60"
                    r="51"
                    fill="none"
                    stroke={colors[i + 1]}
                    strokeWidth="13"
                    strokeDasharray={
                      (length === 100 ? 100 : Math.max(0.2, length - 0.8)) +
                      " 100"
                    }
                    strokeDashoffset={-start}
                    transform="rotate(-90 60 60)"
                  />
                ) : null;
              })}
            </svg>
            <div title="Present and late as a share of all marked records">
              <b>{total ? rate + "%" : "—"}</b>
              <small>Attendance</small>
            </div>
          </div>
          <div className="legend">
            {counts.map((n, i) => (
              <span key={i}>
                <i style={{ background: colors[i + 1] }} />
                {statuses[i]} <strong>{n}</strong>
              </span>
            ))}
          </div>
        </article>
      </section>
    </>
  );
}
