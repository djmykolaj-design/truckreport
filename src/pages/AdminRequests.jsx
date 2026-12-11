import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { isOwner, loadPlanRequests } from "../services/adminRequests";

const PLAN_LABELS = {
  free: "Free",
  pro: "Pro",
  business: "Business",
};

const ACTIVATIONS = [
  { plan: "pro", days: 30, label: "Pro на 30 днів" },
  { plan: "pro", days: 365, label: "Pro на 365 днів" },
  { plan: "business", days: 30, label: "Business на 30 днів" },
  { plan: "business", days: 365, label: "Business на 365 днів" },
];

const panel = {
  marginBottom: 12,
  padding: "14px 16px",
  borderRadius: 14,
  border: "1px solid var(--border)",
  background: "var(--surface)",
};

const smallBtn = {
  border: "1px solid var(--border)",
  borderRadius: 10,
  padding: "8px 12px",
  background: "transparent",
  color: "var(--text)",
  fontWeight: 600,
  cursor: "pointer",
  textDecoration: "none",
  fontSize: 14,
};

const primaryBtn = {
  ...smallBtn,
  border: "1px solid var(--primary)",
  color: "var(--primary)",
};

const inputStyle = {
  flex: 1,
  minWidth: 220,
  boxSizing: "border-box",
  padding: "11px 12px",
  border: "1px solid var(--border)",
  borderRadius: 10,
  background: "var(--bg)",
  color: "var(--text)",
  fontSize: 14,
};

function formatDate(value) {
  if (!value) return "";
  return new Date(value).toLocaleString("uk-UA", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDay(value) {
  if (!value) return "";
  return new Date(value).toLocaleDateString("uk-UA", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function planStatus(user) {
  const plan = user?.plan || "free";
  if (plan === "free") return "Free (безкоштовний)";

  const label = PLAN_LABELS[plan] || plan;
  if (!user.plan_until) return `${label}, без строку`;

  const active = new Date(user.plan_until) > new Date();
  return active
    ? `${label}, діє до ${formatDay(user.plan_until)}`
    : `${label}, строк закінчився ${formatDay(user.plan_until)}`;
}

function isActivePlan(user) {
  if (!user?.plan_until) return true;
  return new Date(user.plan_until) > new Date();
}

function daysLeft(value) {
  if (!value) return null;
  return Math.ceil((new Date(value).getTime() - Date.now()) / 86400000);
}

function parseLimit(value) {
  const n = Number(String(value ?? "").trim());
  return Number.isInteger(n) && n >= 1 && n <= 10000 ? n : null;
}

export default function AdminRequests() {
  const [owner, setOwner] = useState(null);
  const [rows, setRows] = useState([]);
  const [paid, setPaid] = useState([]);
  const [paidError, setPaidError] = useState("");
  const [copied, setCopied] = useState("");

  const [email, setEmail] = useState("");
  const [found, setFound] = useState(null);
  const [vehicleLimit, setVehicleLimit] = useState("5");
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadPaid() {
    const { data, error: rpcError } = await supabase.rpc("admin_list_paid_users");

    if (rpcError) {
      console.error(rpcError);
      setPaidError(
        "Не вдалося завантажити список платних користувачів. Перевірте, що SQL-функцію admin_list_paid_users створено."
      );
      setPaid([]);
      return;
    }

    setPaidError("");
    setPaid(data || []);
  }

  useEffect(() => {
    async function init() {
      const ok = await isOwner();
      setOwner(ok);

      if (ok) {
        setRows(await loadPlanRequests());
        await loadPaid();
      }
    }

    init();
  }, []);

  const copyEmail = async (value) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
      setTimeout(() => setCopied(""), 1500);
    } catch {
      window.prompt("Скопіюйте email:", value);
    }
  };

  async function searchUser(emailValue) {
    const value = (emailValue ?? email).trim();

    setMessage("");
    setError("");
    setFound(null);

    if (!value) {
      setError("Введіть email.");
      return null;
    }

    setSearching(true);

    const { data, error: rpcError } = await supabase.rpc("admin_find_user", {
      p_email: value,
    });

    setSearching(false);

    if (rpcError) {
      console.error(rpcError);
      setError("Не вдалося виконати пошук.");
      return null;
    }

    const user = Array.isArray(data) ? data[0] : data;

    if (!user) {
      setError("Користувача з таким email не знайдено.");
      return null;
    }

    // Ліміт: збережений, а якщо ще немає, то з заявки, а якщо і її немає, то 5
    const request = rows.find(
      (r) =>
        r.email &&
        r.email.toLowerCase() === String(user.email || "").toLowerCase() &&
        r.vehicles
    );

    setVehicleLimit(String(user.vehicle_limit ?? request?.vehicles ?? 5));
    setFound(user);
    return user;
  }

  function fromRequest(requestEmail) {
    setEmail(requestEmail);
    searchUser(requestEmail);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveLimit(userId, limit) {
    const { error: rpcError } = await supabase.rpc("admin_set_vehicle_limit", {
      p_user: userId,
      p_limit: limit,
    });

    if (rpcError) {
      console.error(rpcError);
      return false;
    }

    return true;
  }

  async function applyLimitOnly() {
    if (!found) return;

    const limit = parseLimit(vehicleLimit);

    if (limit === null) {
      setError("Кількість машин має бути цілим числом від 1.");
      return;
    }

    setBusy(true);
    setMessage("");
    setError("");

    const ok = await saveLimit(found.id, limit);

    setBusy(false);

    if (!ok) {
      setError("Не вдалося зберегти ліміт.");
      return;
    }

    await searchUser(found.email);
    setMessage(`Ліміт збережено: ${limit} машин.`);
  }

  async function applyPlan(plan, days) {
    if (!found) return;

    let limit = null;

    if (plan === "business") {
      limit = parseLimit(vehicleLimit);

      if (limit === null) {
        setError("Вкажіть кількість машин для Business (ціле число від 1).");
        return;
      }
    }

    const label =
      plan === "free"
        ? "скинути тариф на Free"
        : plan === "business"
          ? `увімкнути Business на ${days} днів для ${limit} машин`
          : `увімкнути ${PLAN_LABELS[plan]} на ${days} днів`;

    if (!window.confirm(`${found.email}: ${label}?`)) return;

    setBusy(true);
    setMessage("");
    setError("");

    if (limit !== null) {
      const limitSaved = await saveLimit(found.id, limit);

      if (!limitSaved) {
        setBusy(false);
        setError("Не вдалося зберегти ліміт машин. Тариф не змінено.");
        return;
      }
    }

    const { error: rpcError } = await supabase.rpc("admin_set_plan", {
      p_user: found.id,
      p_plan: plan,
      p_days: plan === "free" ? null : days,
    });

    setBusy(false);

    if (rpcError) {
      console.error(rpcError);
      setError("Не вдалося змінити тариф.");
      return;
    }

    await searchUser(found.email);
    await loadPaid();
    setMessage("Тариф змінено.");
  }

  if (owner === null) {
    return <p style={{ color: "var(--text-secondary)" }}>Завантаження…</p>;
  }

  if (!owner) {
    return (
      <p style={{ color: "var(--text-secondary)" }}>
        Ця сторінка доступна лише власнику.
      </p>
    );
  }

  const businessVehicles = rows
    .filter((r) => r.plan === "business")
    .reduce((sum, r) => sum + (r.vehicles || 0), 0);

  const activePaid = paid.filter(isActivePlan);
  const activePro = activePaid.filter((u) => u.plan === "pro").length;
  const activeBusiness = activePaid.filter((u) => u.plan === "business").length;
  const paidVehicles = activePaid
    .filter((u) => u.plan === "business")
    .reduce((sum, u) => sum + (u.vehicle_count || 0), 0);

  // Заявки, які ще чекають: прибираємо ті, де платний тариф уже діє
  const activePlanByEmail = new Map(
    activePaid
      .filter((u) => u.email)
      .map((u) => [String(u.email).toLowerCase(), u.plan])
  );

  const pendingRows = rows.filter((r) => {
    const current = activePlanByEmail.get(String(r.email || "").toLowerCase());
    if (!current) return true;
    return !(current === r.plan || current === "business");
  });


  return (
    <div style={{ color: "var(--text)", maxWidth: 900 }}>
      <h1 style={{ margin: "0 0 4px", fontSize: 30, fontWeight: 600 }}>Заявки</h1>
      <p style={{ color: "var(--text-secondary)", margin: "0 0 18px" }}>
        Платні тарифи і заявки на них. Заявок: {pendingRows.length}
        {businessVehicles > 0 ? ` • машин у заявках Business: ${businessVehicles}` : ""}
      </p>

      <section style={{ ...panel, marginBottom: 24 }}>
        <h2 style={{ margin: "0 0 4px", fontSize: 20 }}>Активація тарифу</h2>
        <p
          style={{
            margin: "0 0 12px",
            color: "var(--text-secondary)",
            fontSize: 14,
          }}
        >
          Знайдіть користувача за email і увімкніть оплачений тариф. Для фірми
          активуйте тариф керівнику: водії успадковують його автоматично.
        </p>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            searchUser();
          }}
          style={{ display: "flex", flexWrap: "wrap", gap: 8 }}
        >
          <input
            style={inputStyle}
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="email платника"
            aria-label="Email платника"
          />
          <button type="submit" style={primaryBtn} disabled={searching}>
            {searching ? "Пошук…" : "Знайти"}
          </button>
        </form>

        {error && (
          <div
            role="alert"
            style={{
              marginTop: 12,
              padding: 10,
              borderRadius: 9,
              background: "#451a1a",
              color: "#fecaca",
              fontSize: 14,
            }}
          >
            {error}
          </div>
        )}

        {message && (
          <div
            role="status"
            style={{
              marginTop: 12,
              padding: 10,
              borderRadius: 9,
              background: "#052e16",
              color: "#bbf7d0",
              fontSize: 14,
            }}
          >
            {message}
          </div>
        )}

        {found && (
          <div
            style={{
              marginTop: 14,
              padding: "12px 14px",
              borderRadius: 12,
              border: "1px solid var(--border)",
              background: "var(--bg)",
            }}
          >
            <div style={{ fontWeight: 600, fontSize: 16 }}>
              {found.full_name || "Без імені"}
            </div>
            <div style={{ color: "var(--text-secondary)", fontSize: 14, marginTop: 2 }}>
              {found.email}
            </div>
            <div style={{ marginTop: 8, color: "var(--primary)", fontWeight: 600 }}>
              Зараз: {planStatus(found)}
            </div>
            <div style={{ marginTop: 4, color: "var(--text-secondary)", fontSize: 14 }}>
              Машин зараз: {found.vehicle_count ?? 0}
              {found.vehicle_limit != null
                ? ` · ліміт: ${found.vehicle_limit}`
                : " · ліміт не задано (діє 5)"}
            </div>

            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 8,
                marginTop: 14,
              }}
            >
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  color: "var(--text-secondary)",
                  fontSize: 14,
                }}
              >
                Кількість машин (Business)
                <input
                  type="number"
                  min="1"
                  max="10000"
                  step="1"
                  value={vehicleLimit}
                  onChange={(event) => setVehicleLimit(event.target.value)}
                  style={{ ...inputStyle, flex: "none", minWidth: 0, width: 90 }}
                />
              </label>

              <button
                type="button"
                style={smallBtn}
                disabled={busy}
                onClick={applyLimitOnly}
              >
                Зберегти ліміт
              </button>
            </div>

            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 8,
                marginTop: 12,
              }}
            >
              {ACTIVATIONS.map((item) => (
                <button
                  key={`${item.plan}-${item.days}`}
                  type="button"
                  style={primaryBtn}
                  disabled={busy}
                  onClick={() => applyPlan(item.plan, item.days)}
                >
                  {item.label}
                </button>
              ))}

              <button
                type="button"
                style={smallBtn}
                disabled={busy}
                onClick={() => applyPlan("free", null)}
              >
                Скинути на Free
              </button>
            </div>
          </div>
        )}
      </section>

      <h2 style={{ margin: "0 0 4px", fontSize: 20 }}>Платні користувачі</h2>
      <p style={{ color: "var(--text-secondary)", margin: "0 0 12px", fontSize: 14 }}>
        Активних: Pro {activePro} • Business {activeBusiness}
        {paidVehicles > 0 ? ` • машин у Business: ${paidVehicles}` : ""}
      </p>

      {paidError && (
        <div
          role="alert"
          style={{
            marginBottom: 12,
            padding: 10,
            borderRadius: 9,
            background: "#451a1a",
            color: "#fecaca",
            fontSize: 14,
          }}
        >
          {paidError}
        </div>
      )}

      {!paidError && paid.length === 0 && (
        <p style={{ color: "var(--text-secondary)" }}>
          Платних користувачів поки немає.
        </p>
      )}

      {paid.map((user) => {
        const active = isActivePlan(user);
        const left = daysLeft(user.plan_until);

        return (
          <div
            key={user.user_id}
            style={{ ...panel, opacity: active ? 1 : 0.7 }}
          >
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <div style={{ fontWeight: 600, fontSize: 16 }}>
                {user.full_name || "Без імені"}
              </div>
              <div style={{ color: "var(--text-secondary)", fontSize: 13 }}>
                з {formatDay(user.created_at)}
              </div>
            </div>

            <div
              style={{
                marginTop: 6,
                color: active ? "var(--primary)" : "var(--danger)",
                fontWeight: 600,
              }}
            >
              {PLAN_LABELS[user.plan] || user.plan}
              {" • "}
              {!user.plan_until
                ? "без строку"
                : active
                  ? `діє до ${formatDay(user.plan_until)} (ще ${left} дн.)`
                  : `строк закінчився ${formatDay(user.plan_until)}`}
            </div>

            {user.plan === "business" && (
              <div style={{ marginTop: 4, color: "var(--text)", fontSize: 14 }}>
                Фірма: <b>{user.company_name || "— (фірму ще не створено)"}</b>
                {user.company_name
                  ? ` • машин: ${user.vehicle_count ?? 0}`
                  : ""}
              </div>
            )}

            {user.email && (
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  gap: 8,
                  marginTop: 10,
                }}
              >
                <span style={{ color: "var(--text-secondary)", fontSize: 14 }}>
                  {user.email}
                </span>
                <button
                  type="button"
                  onClick={() => copyEmail(user.email)}
                  style={smallBtn}
                >
                  {copied === user.email ? "Скопійовано" : "Копіювати"}
                </button>
                <a href={`mailto:${user.email}`} style={smallBtn}>
                  Написати
                </a>
                <button
                  type="button"
                  onClick={() => fromRequest(user.email)}
                  style={primaryBtn}
                >
                  Продовжити
                </button>
              </div>
            )}
          </div>
        );
      })}

      <h2 style={{ margin: "24px 0 12px", fontSize: 20 }}>Заявки на платні плани</h2>

      {pendingRows.length === 0 && (
        <p style={{ color: "var(--text-secondary)" }}>Нових заявок немає.</p>
      )}

      {pendingRows.map((row) => (
        <div key={row.id} style={panel}>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              gap: 8,
            }}
          >
            <div style={{ fontWeight: 600, fontSize: 16 }}>
              {row.full_name || "Без імені"}
            </div>
            <div style={{ color: "var(--text-secondary)", fontSize: 13 }}>
              {formatDate(row.created_at)}
            </div>
          </div>

          <div style={{ marginTop: 6, color: "var(--primary)", fontWeight: 600 }}>
            {PLAN_LABELS[row.plan] || row.plan}
            {row.plan === "business" && row.vehicles ? `, ${row.vehicles} машин` : ""}
          </div>

          {row.email && (
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 8,
                marginTop: 10,
              }}
            >
              <span style={{ color: "var(--text-secondary)", fontSize: 14 }}>
                {row.email}
              </span>
              <button type="button" onClick={() => copyEmail(row.email)} style={smallBtn}>
                {copied === row.email ? "Скопійовано" : "Копіювати"}
              </button>
              <a href={`mailto:${row.email}`} style={smallBtn}>
                Написати
              </a>
              <button
                type="button"
                onClick={() => fromRequest(row.email)}
                style={primaryBtn}
              >
                Активувати
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}