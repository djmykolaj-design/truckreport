import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { loadTripsFromCloud } from "../services/cloudTrips";
import { getMyPlan, can } from "../services/plan";
import { calculateFuel } from "../utils/fuelCalculator";

const card = {
  background: "#111827",
  border: "1px solid #1f2937",
  borderRadius: 16,
  padding: 16,
  marginBottom: 14,
  boxSizing: "border-box",
};

const muted = { color: "#94a3b8", fontSize: 13 };

const backButton = {
  width: "100%",
  padding: 12,
  marginBottom: 16,
  borderRadius: 12,
  border: "1px solid #334155",
  background: "#1e293b",
  color: "#e2e8f0",
  cursor: "pointer",
  fontWeight: 500,
  fontSize: 15,
};

const selectStyle = {
  width: "100%",
  padding: 12,
  borderRadius: 10,
  border: "1px solid #374151",
  background: "#1F2937",
  color: "white",
  boxSizing: "border-box",
  fontSize: 15,
};

const PLATE_LOOKALIKES = {
  А: "A", В: "B", Е: "E", К: "K", М: "M", Н: "H",
  О: "O", Р: "P", С: "C", Т: "T", Х: "X", І: "I",
};

function plateNorm(value) {
  return String(value || "")
    .replace(/\s+/g, "")
    .toUpperCase()
    .split("")
    .map((ch) => PLATE_LOOKALIKES[ch] || ch)
    .join("");
}

function tripKm(trip) {
  const start = Number(trip.startMileage);
  const end = Number(trip.endMileage);
  if (!(start > 0) || !(end >= start)) return 0;
  return end - start;
}

function tripStat(trip) {
  const km = tripKm(trip);
  const hasEndFuel =
    trip.endFuel !== "" && trip.endFuel !== undefined && trip.endFuel !== null;

  if (trip.status === "active" || !(km > 0) || !hasEndFuel) return null;

  const calc = calculateFuel(trip);
  if (!(calc.engineFuel > 0)) return null;

  return { trip, km, fuel: calc.engineFuel, avg: (calc.engineFuel / km) * 100 };
}

function weightedAvg(list) {
  const km = list.reduce((s, r) => s + r.km, 0);
  const fuel = list.reduce((s, r) => s + r.fuel, 0);
  return km > 0 ? (fuel / km) * 100 : null;
}

function monthKeyOf(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function statMonth(stat) {
  return String(stat.trip.endDate || stat.trip.startDate || "").slice(0, 7);
}

function fmtAvg(value) {
  return value === null || value === undefined ? "—" : `${value.toFixed(1)} л/100 км`;
}

function Delta({ value, base }) {
  if (value === null || value === undefined || base === null || base === undefined) {
    return null;
  }

  const diff = value - base;
  const color = diff > 0.3 ? "#ef4444" : diff < -0.3 ? "#22c55e" : "#94a3b8";

  return (
    <span style={{ color, fontWeight: 700 }}>
      {diff > 0 ? "+" : ""}
      {diff.toFixed(1)}
    </span>
  );
}

function Bars({ items, average }) {
  const W = 600;
  const H = 170;
  const padB = 28;
  const padT = 16;
  const values = [...items.map((i) => i.avg), ...(average ? [average] : [])];
  const hi = Math.max(...values);
  const lo = Math.min(...values);
  const span = Math.max(hi - lo, 1);
  const max = hi + span * 0.25;
  const min = Math.max(0, lo - span * 0.9);
  const bw = W / items.length;
  const y = (v) => padT + (H - padT - padB) * (1 - (v - min) / (max - min));

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      style={{ width: "100%", height: "auto" }}
      role="img"
      aria-label="Витрата пального по рейсах"
    >
      {average ? (
        <line
          x1="0"
          x2={W}
          y1={y(average)}
          y2={y(average)}
          stroke="#94a3b8"
          strokeDasharray="4 4"
        />
      ) : null}

      {items.map((item, index) => {
        const x = index * bw + bw * 0.18;
        const w = bw * 0.64;
        const top = y(item.avg);
        const over = average && item.avg > average * 1.05;

        return (
          <g key={item.trip.id}>
            <rect
              x={x}
              y={top}
              width={w}
              height={H - padB - top}
              rx="4"
              fill={over ? "#f59e0b" : "#22c55e"}
            />
            <text x={x + w / 2} y={top - 4} textAnchor="middle" fontSize="11" fill="#e2e8f0">
              {item.avg.toFixed(1)}
            </text>
            <text x={x + w / 2} y={H - 10} textAnchor="middle" fontSize="11" fill="#94a3b8">
              №{item.trip.tripNumber || "—"}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function Locked({ onUpgrade }) {
  return (
    <div style={card}>
      <h2 style={{ margin: "0 0 8px", fontSize: 18 }}>Аналітика пального: Pro</h2>
      <p style={{ ...muted, margin: "0 0 12px", lineHeight: 1.5 }}>
        На плані Pro ви побачите витрату пального по кожній машині: останній
        рейс проти попереднього, цей місяць проти минулого, графік по рейсах і
        відхилення від вашої середньої витрати.
      </p>
      <button
        type="button"
        onClick={onUpgrade}
        style={{
          width: "100%",
          padding: 14,
          borderRadius: 12,
          border: "1px solid #22c55e",
          background: "transparent",
          color: "#22c55e",
          fontWeight: 700,
          fontSize: 15,
          cursor: "pointer",
        }}
      >
        Дивитись тарифи
      </button>
    </div>
  );
}

export default function FuelAnalytics() {
  const navigate = useNavigate();
  const [trips, setTrips] = useState([]);
  const [planInfo, setPlanInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function init() {
      const [plan, cloud] = await Promise.all([getMyPlan(), loadTripsFromCloud()]);
      if (cancelled) return;
      setPlanInfo(plan);
      setTrips(cloud || []);
      setLoading(false);
    }

    init();
    return () => {
      cancelled = true;
    };
  }, []);

  const back = (
    <button type="button" onClick={() => navigate("/trips")} style={backButton}>
      ← До списку рейсів
    </button>
  );

  const wrap = (content) => (
    <div style={{ padding: 12, paddingBottom: 90, color: "white", maxWidth: 900 }}>
      {back}
      <h1 style={{ margin: "0 0 14px", fontSize: 24 }}>Аналітика пального</h1>
      {content}
    </div>
  );

  if (loading) return wrap(<p style={muted}>Завантаження…</p>);

  if (!can(planInfo?.plan, "analytics")) {
    return wrap(<Locked onUpgrade={() => navigate("/pricing")} />);
  }

  // Тягачі беремо з рейсів водія: найновіші зверху
  const sortedAll = [...trips].sort((a, b) =>
    String(b.startDate || "").localeCompare(String(a.startDate || ""))
  );

  const plates = [];
  const seen = new Set();
  sortedAll.forEach((t) => {
    const key = plateNorm(t.truck);
    if (key && !seen.has(key)) {
      seen.add(key);
      plates.push({ key, label: String(t.truck).trim() });
    }
  });

  if (plates.length === 0) {
    return wrap(
      <div style={card}>
        <p style={{ ...muted, margin: 0 }}>
          Рейсів ще немає. Після першого завершеного рейсу тут з'явиться аналітика.
        </p>
      </div>
    );
  }

  const withData = plates.find((p) =>
    trips.some((t) => plateNorm(t.truck) === p.key && tripStat(t))
  );
  const current = selected || withData?.key || plates[0].key;

  const stats = trips
    .filter((t) => plateNorm(t.truck) === current)
    .map(tripStat)
    .filter(Boolean)
    .sort((a, b) => {
      const da = String(a.trip.startDate || "");
      const db = String(b.trip.startDate || "");
      if (da !== db) return da.localeCompare(db);
      return Number(a.trip.id) - Number(b.trip.id);
    });

  const last = stats[stats.length - 1] || null;
  const prev = stats[stats.length - 2] || null;
  const overall = weightedAvg(stats);

  const now = new Date();
  const thisMonth = monthKeyOf(now);
  const prevMonth = monthKeyOf(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const thisMonthAvg = weightedAvg(stats.filter((s) => statMonth(s) === thisMonth));
  const prevMonthAvg = weightedAvg(stats.filter((s) => statMonth(s) === prevMonth));

  const tile = (title, value, extra) => (
    <div style={{ ...card, marginBottom: 0 }}>
      <div style={muted}>{title}</div>
      <div style={{ fontSize: 18, fontWeight: 800, marginTop: 4 }}>{value}</div>
      {extra ? <div style={{ fontSize: 12, marginTop: 4, color: "#94a3b8" }}>{extra}</div> : null}
    </div>
  );

  return wrap(
    <>
      <label style={{ display: "block", marginBottom: 14 }}>
        <div style={{ ...muted, marginBottom: 6 }}>Машина</div>
        <select
          value={current}
          onChange={(e) => setSelected(e.target.value)}
          style={selectStyle}
        >
          {plates.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </select>
      </label>

      {stats.length === 0 ? (
        <div style={card}>
          <p style={{ ...muted, margin: 0 }}>
            Для цієї машини ще немає даних. Потрібні завершені рейси з кінцевим
            пробігом і залишком пального.
          </p>
        </div>
      ) : (
        <>
          <div
            style={{
              display: "grid",
             gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              gap: 12,
              marginBottom: 14,
            }}
          >
            {tile(
              `Останній рейс (№ ${last.trip.tripNumber || "—"})`,
              fmtAvg(last.avg),
              prev ? (
                <>
                  проти попереднього: <Delta value={last.avg} base={prev.avg} />
                </>
              ) : (
                "попереднього рейсу ще немає"
              )
            )}
            {tile(
              prev ? `Попередній рейс (№ ${prev.trip.tripNumber || "—"})` : "Попередній рейс",
              fmtAvg(prev?.avg)
            )}
            {tile(
              "Цей місяць",
              fmtAvg(thisMonthAvg),
              thisMonthAvg !== null && overall !== null ? (
                <>
                  проти середнього: <Delta value={thisMonthAvg} base={overall} />
                </>
              ) : null
            )}
            {tile(
              "Минулий місяць",
              fmtAvg(prevMonthAvg),
              prevMonthAvg !== null && overall !== null ? (
                <>
                  проти середнього: <Delta value={prevMonthAvg} base={overall} />
                </>
              ) : null
            )}
            {tile("Середнє за весь час", fmtAvg(overall), `рейсів: ${stats.length}`)}
          </div>

          <div style={card}>
            <h2 style={{ fontSize: 17, margin: "0 0 8px" }}>Витрата по останніх рейсах</h2>
            <Bars items={stats.slice(-12)} average={overall} />
            <div style={{ ...muted, fontSize: 12, marginTop: 6 }}>
              Пунктир: ваше середнє. Жовті стовпчики: витрата більша за середню
              більш ніж на 5%. Показано л/100 км.
            </div>
          </div>

          <div style={card}>
            <h2 style={{ fontSize: 17, margin: "0 0 4px" }}>Рейси</h2>
            {[...stats].reverse().map((item) => (
              <div
                key={item.trip.id}
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  justifyContent: "space-between",
                  gap: 8,
                  padding: "10px 0",
                  borderTop: "1px solid #1f2937",
                  fontSize: 13,
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>
                    № {item.trip.tripNumber || "—"} • {item.trip.fromCity || "?"} →{" "}
                    {item.trip.toCity || "?"}
                  </div>
                  <div style={{ ...muted, marginTop: 2 }}>
                    {item.trip.startDate || ""} • {item.km.toLocaleString("uk-UA")} км •{" "}
                    {Math.round(item.fuel)} л
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontWeight: 800 }}>{fmtAvg(item.avg)}</div>
                  <div style={{ ...muted, fontSize: 12 }}>
                    до середнього: <Delta value={item.avg} base={overall} />
                  </div>
                </div>
              </div>
            ))}

            <div style={{ ...muted, fontSize: 12, marginTop: 8 }}>
              Рахується витрата двигуна: паливо основного рефа не входить. Зелене
              число означає економію, червоне означає перевитрату.
            </div>
          </div>
        </>
      )}
    </>
  );
}