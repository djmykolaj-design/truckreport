import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { getMyProfile, roleCan, isOfficeRole } from "../services/profile";
import { getMyCompany, leaveCompany } from "../services/company";
import { loadFleetTrips } from "../services/office";
import { calculateFinance } from "../utils/financeCalculator";
import { calculateFuel } from "../utils/fuelCalculator";
import {
  uploadCompanyFile,
  removeCompanyFile,
  useCompanyFileUrl,
} from "../services/companyFiles";

// Типи документів за тим, кому вони належать
const DOC_TYPES_VEHICLE = [
  "Техпаспорт",
  "Страховка (ОСЦПВ)",
  "Зелена карта",
  "Техогляд",
  "Тахограф (калібрування)",
  "ADR",
  "ATP (рефрижератор)",
  "Дозвіл ЄКМТ",
  "Двосторонній дозвіл",
  "Інше",
];

const DOC_TYPES_DRIVER = [
  "Посвідчення водія",
  "Картка водія (тахограф)",
  "Код 95",
  "Медогляд",
  "Закордонний паспорт",
  "Віза / дозвіл",
  "ADR (водій)",
  "Інше",
];

const DOC_TYPES_COMPANY = [
  "Ліцензія перевізника",
  "Страхування перевізника (CMR)",
  "Інше",
];

function docTypesFor(target) {
  if (String(target).startsWith("v:")) return DOC_TYPES_VEHICLE;
  if (String(target).startsWith("d:")) return DOC_TYPES_DRIVER;
  return DOC_TYPES_COMPANY;
}

const CURRENCIES = ["EUR", "USD", "PLN", "UAH"];
const SYMBOL = { EUR: "€", USD: "$", PLN: "zł", UAH: "₴" };

const card = {
  background: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: 14,
  padding: 16,
  marginBottom: 14,
};

const inputStyle = {
  padding: "10px 12px",
  borderRadius: 10,
  border: "1px solid var(--border)",
  background: "var(--surface-light)",
  color: "var(--text)",
  fontSize: 14,
};

const btn = {
  border: "1px solid var(--border)",
  borderRadius: 10,
  padding: "8px 12px",
  background: "transparent",
  color: "var(--text)",
  fontWeight: 600,
  cursor: "pointer",
};

const btnOk = {
  ...btn,
  border: "none",
  background: "var(--primary)",
  color: "#06210f",
};

const btnDanger = {
  ...btn,
  border: "1px solid color-mix(in srgb, var(--danger) 45%, transparent)",
  color: "var(--danger)",
};

function daysLeft(dateStr) {
  if (!dateStr) return null;
  return Math.ceil((new Date(dateStr).getTime() - Date.now()) / 86400000);
}

function fmtDate(dateStr) {
  if (!dateStr) return "";
  const [y, m, d] = String(dateStr).slice(0, 10).split("-");
  return `${d}.${m}.${y}`;
}

function fmtMoney(map) {
  const parts = CURRENCIES.filter((c) => Math.abs(map?.[c] || 0) > 0.004).map(
    (c) => `${Math.round(map[c]).toLocaleString("uk-UA")} ${SYMBOL[c]}`
  );
  return parts.length ? parts.join(" • ") : "—";
}

function tripKm(trip) {
  const start = Number(trip.startMileage);
  const end = Number(trip.endMileage);
  if (!(start > 0) || !(end >= start)) return 0;
  return end - start;
}

function normPlate(value) {
  return String(value || "").replace(/\s+/g, "").toUpperCase();
}

const VEHICLE_TYPE = {
  truck: "Вантажівка",
  van: "Бус",
  car: "Легкова",
  trailer: "Причіп",
};

function tripFuel(trip) {
  return (trip.fuelEntries || []).reduce((s, f) => s + Number(f.liters || 0), 0);
}

/* ───────────── Фірма ───────────── */

function FirmTab({ company, drivers, vehicles, canInvite, canLeave }) {
  const navigate = useNavigate();

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(company.invite_code);
      alert("Код скопійовано");
    } catch {
      alert(company.invite_code);
    }
  };

  const leave = async () => {
    if (!window.confirm("Від'єднатися від фірми? Рейси фірми більше не будуть їй видимі.")) return;
    const ok = await leaveCompany();
    if (!ok) return;
    navigate("/");
    window.location.reload();
  };

    const logout = async () => {
    await supabase.auth.signOut();
    navigate("/login");
  };

  return (
    <>
      <div style={card}>
        <div style={{ color: "var(--text-secondary)", fontSize: 13 }}>Назва фірми</div>
        <div style={{ fontSize: 22, fontWeight: 800, margin: "4px 0 12px" }}>
          {company?.name || "—"}
        </div>
        <div style={{ color: "var(--text-secondary)", fontSize: 13 }}>
          Водіїв: {drivers.length} • Машин: {vehicles.length}
        </div>
      </div>

      {canInvite && (
        <div style={card}>
          <div style={{ color: "var(--text-secondary)", fontSize: 13 }}>Код фірми для працівників</div>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 6 }}>
            <div style={{ fontWeight: 800, fontSize: 20, letterSpacing: 1 }}>
              {company?.invite_code || "—"}
            </div>
            <button type="button" onClick={copyCode} style={btnOk}>
              Копіювати
            </button>
          </div>
          <p style={{ color: "var(--text-secondary)", fontSize: 12, marginBottom: 0 }}>
            Людина вводить цей код у застосунку й подає заявку на вступ. Підтвердіть
            її у розділі «Водії»: там же обираєте роль (водій, логіст, механік,
            заступник).
          </p>
        </div>
      )}

      {canLeave && (
        <button
          type="button"
          onClick={leave}
          style={{ ...btnDanger, padding: "12px 16px", borderRadius: 12 }}
        >
          Від'єднатися від фірми
        </button>
      )}
            <button
        type="button"
        onClick={logout}
        style={{ ...btn, display: "block", padding: "12px 16px", borderRadius: 12, marginTop: 10 }}
      >
        Вийти з акаунта
      </button>
    </>
  );
}

/* ───────────── Документи ───────────── */
function FileViewer({ url, onClose }) {
  const [zoom, setZoom] = useState(false);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000,
        background: "rgba(0,0,0,0.9)",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        style={{
          display: "flex",
          gap: 8,
          padding: 12,
          justifyContent: "flex-end",
          flexWrap: "wrap",
        }}
      >
        <button type="button" onClick={() => setZoom((z) => !z)} style={btn}>
          {zoom ? "Зменшити" : "Збільшити"}
        </button>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          style={{ ...btn, textDecoration: "none" }}
        >
          Відкрити окремо
        </a>
        <button type="button" onClick={onClose} style={btnOk}>
          Закрити
        </button>
      </div>

      <div
        onClick={(event) => event.stopPropagation()}
        style={{
          flex: 1,
          minHeight: 0,
          overflow: "auto",
          WebkitOverflowScrolling: "touch",
          display: "flex",
          alignItems: zoom ? "flex-start" : "center",
          justifyContent: zoom ? "flex-start" : "center",
          padding: 8,
        }}
      >
        <img
          src={url}
          alt="Документ"
          onClick={() => setZoom((z) => !z)}
          style={
            zoom
                ? {
                  width: "220%",
                  maxWidth: "none",
                  height: "auto",
                  flexShrink: 0,
                  cursor: "zoom-out",
                }
              : {
                  maxWidth: "100%",
                  maxHeight: "100%",
                  objectFit: "contain",
                  cursor: "zoom-in",
                }
          }
        />
      </div>
    </div>
  );
}

function DocFile({ doc, canManage, companyId, onChanged }) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const url = useCompanyFileUrl(doc.file_path);
  const [viewing, setViewing] = useState(false);
  const isPdf = String(doc.file_path || "").toLowerCase().endsWith(".pdf");

  const folder = doc.vehicle_id ? "vehicles" : doc.driver_id ? "drivers" : "firm";

  const saveFilePath = async (path) => {
    const { data, error } = await supabase
      .from("company_documents")
      .update({ file_path: path })
      .eq("id", doc.id)
      .select("id");

    return !error && Boolean(data?.length);
  };

  const onFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setBusy(true);

    try {
      const path = await uploadCompanyFile(companyId, folder, file);

      if (await saveFilePath(path)) {
        await removeCompanyFile(doc.file_path);
        if (onChanged) await onChanged();
      } else {
        await removeCompanyFile(path);
        alert("Не вдалося зберегти файл. Спробуйте ще раз.");
      }
    } catch (error) {
      console.error(error);
      alert(error.message || "Не вдалося завантажити файл");
    }

    setBusy(false);
  };

  const onRemove = async () => {
    if (!window.confirm("Прибрати файл документа?")) return;

    setBusy(true);

    if (await saveFilePath(null)) {
      await removeCompanyFile(doc.file_path);
      if (onChanged) await onChanged();
    } else {
      alert("Не вдалося прибрати файл");
    }

    setBusy(false);
  };

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      {doc.file_path &&
        (isPdf ? (
          <a
            href={url || undefined}
            target="_blank"
            rel="noopener noreferrer"
            style={{ ...btn, textDecoration: "none", opacity: url ? 1 : 0.5 }}
          >
            Файл
          </a>
        ) : (
          <button
            type="button"
            disabled={!url}
            onClick={() => setViewing(true)}
            style={{ ...btn, opacity: url ? 1 : 0.5 }}
          >
            Файл
          </button>
        ))}

      {viewing && url && (
        <FileViewer url={url} onClose={() => setViewing(false)} />
      )}

      {canManage && (
        <>
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            style={btn}
          >
            {busy ? "…" : doc.file_path ? "Замінити" : "Додати файл"}
          </button>

          {doc.file_path && !busy && (
            <button type="button" onClick={onRemove} style={btn}>
              ×
            </button>
          )}

          <input
            ref={inputRef}
            type="file"
            accept="image/*,application/pdf"
            onChange={onFile}
            style={{ display: "none" }}
          />
        </>
      )}
    </div>
  );
}

function DocsTab({ companyId, drivers, vehicles, canManage, canSeeDriverDocs }) {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ type: DOC_TYPES_COMPANY[0], target: "company", expires: "", note: "" });
  const [newFile, setNewFile] = useState(null);
  const [fileKey, setFileKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState({ q: "", target: "all", term: "all" });

  async function load() {
    const { data, error } = await supabase
      .from("company_documents")
      .select("*")
      .eq("company_id", companyId)
      .order("expires_on", { ascending: true, nullsFirst: false });

    if (error) {
      console.error("company_documents:", error);
      alert("Не вдалося завантажити документи: " + error.message);
    }
    setDocs(data || []);
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const targetName = (d) => {
    if (d.vehicle_id) {
      const v = vehicles.find((x) => x.id === d.vehicle_id);
      return v ? [v.name, v.plate_number].filter(Boolean).join(" — ") : "Машина";
    }
    if (d.driver_id) {
      return drivers.find((x) => x.id === d.driver_id)?.full_name || "Водій";
    }
    return "Фірма";
  };

  const filteredDocs = docs.filter((d) => {
    const left = daysLeft(d.expires_on);
    const q = filter.q.trim().toLowerCase();

    if (q) {
      const haystack = `${d.doc_type} ${d.note || ""} ${targetName(d)}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    if (filter.target === "company" && (d.vehicle_id || d.driver_id)) return false;
    if (filter.target.startsWith("v:") && d.vehicle_id !== filter.target.slice(2)) return false;
    if (filter.target.startsWith("d:") && d.driver_id !== filter.target.slice(2)) return false;

    if (filter.term === "expired" && !(left !== null && left < 0)) return false;
    if (filter.term === "30" && !(left !== null && left <= 30)) return false;
    if (filter.term === "90" && !(left !== null && left <= 90)) return false;

    return true;
  });

   const add = async () => {
    if (!form.expires) {
      alert("Вкажіть дату закінчення");
      return;
    }

    setSaving(true);

    const row = {
      company_id: companyId,
      doc_type: form.type,
      expires_on: form.expires,
      note: form.note.trim() || null,
      vehicle_id: form.target.startsWith("v:") ? form.target.slice(2) : null,
      driver_id: form.target.startsWith("d:") ? form.target.slice(2) : null,
    };

    const { data: created, error } = await supabase
      .from("company_documents")
      .insert(row)
      .select("id")
      .single();

    if (error) {
      alert("Не вдалося додати: " + error.message);
      setSaving(false);
      return;
    }

    if (newFile && created?.id) {
      try {
        const folder = row.vehicle_id ? "vehicles" : row.driver_id ? "drivers" : "firm";
        const path = await uploadCompanyFile(companyId, folder, newFile);

        const { data: updated, error: updateError } = await supabase
          .from("company_documents")
          .update({ file_path: path })
          .eq("id", created.id)
          .select("id");

        if (updateError || !updated?.length) {
          await removeCompanyFile(path);
          alert("Документ додано, але файл не збережено. Додайте його ще раз у списку нижче.");
        }
      } catch (uploadError) {
        console.error(uploadError);
        alert(
          "Документ додано, але файл не завантажився: " +
            (uploadError.message || "помилка")
        );
      }
    }

    setForm({ ...form, expires: "", note: "" });
    setNewFile(null);
    setFileKey((k) => k + 1);
    setSaving(false);
    load();
  };

  const changeDate = async (doc, value) => {
    if (!value) return;
    const { data, error } = await supabase
      .from("company_documents")
      .update({ expires_on: value })
      .eq("id", doc.id)
      .select("id");
    if (error || !data?.length) {
      alert("Не вдалося зберегти дату");
      return;
    }
    load();
  };

  const remove = async (doc) => {
    if (!window.confirm(`Видалити документ «${doc.doc_type}»?`)) return;
    const { error } = await supabase.from("company_documents").delete().eq("id", doc.id);
    if (error) {
      alert("Не вдалося видалити: " + error.message);
      return;
    }
    await removeCompanyFile(doc.file_path);
    load();
  };

  return (
    <>
      {canManage && (
        <div style={card}>
          <h2 style={{ fontSize: 17, margin: "0 0 10px" }}>Додати документ</h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    <select
              value={form.target}
              onChange={(e) => {
                const target = e.target.value;
                setForm({ ...form, target, type: docTypesFor(target)[0] });
              }}
              style={{ ...inputStyle, flex: 1, minWidth: 180 }}
            >
              <option value="company">Фірма</option>
              <optgroup label="Машини">
                {vehicles.map((v) => (
                  <option key={v.id} value={`v:${v.id}`}>
                    {[v.name, v.plate_number].filter(Boolean).join(" — ")}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Водії">
                {drivers.map((d) => (
                  <option key={d.id} value={`d:${d.id}`}>{d.full_name}</option>
                ))}
              </optgroup>
            </select>

            <select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
              style={{ ...inputStyle, flex: 1, minWidth: 180 }}
            >
              {docTypesFor(form.target).map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>

            <input
              type="date"
              value={form.expires}
              onChange={(e) => setForm({ ...form, expires: e.target.value })}
              style={inputStyle}
            />
            <input
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder="Примітка (номер полісу тощо)"
              style={{ ...inputStyle, flex: 2, minWidth: 200 }}
            />
            <label
              style={{
                ...btn,
                display: "inline-flex",
                alignItems: "center",
                maxWidth: 220,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {newFile ? `Файл: ${newFile.name}` : "Прикріпити файл"}
              <input
                key={fileKey}
                type="file"
                accept="image/*,application/pdf"
                onChange={(e) => setNewFile(e.target.files?.[0] || null)}
                style={{ display: "none" }}
              />
            </label>

            <button type="button" onClick={add} disabled={saving} style={btnOk}>
              {saving ? "Збереження…" : "Додати"}
            </button>
          </div>
        </div>
      )}

      <div style={card}>
        <h2 style={{ fontSize: 17, margin: "0 0 10px" }}>Документи і терміни</h2>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
          <input
            value={filter.q}
            onChange={(e) => setFilter({ ...filter, q: e.target.value })}
            placeholder={
              canSeeDriverDocs
                ? "Пошук: назва, примітка, машина, водій"
                : "Пошук: назва, примітка, машина"
            }
            style={{ ...inputStyle, flex: 2, minWidth: 220 }}
          />

          <select
            value={filter.target}
            onChange={(e) => setFilter({ ...filter, target: e.target.value })}
            style={{ ...inputStyle, flex: 1, minWidth: 170 }}
          >
            <option value="all">
              {canSeeDriverDocs ? "Усі (машини, водії, фірма)" : "Усі машини"}
            </option>
            {canSeeDriverDocs && <option value="company">Тільки фірма</option>}
            <optgroup label="Машини">
              {vehicles.map((v) => (
                <option key={v.id} value={`v:${v.id}`}>
                  {[v.name, v.plate_number].filter(Boolean).join(" — ")}
                </option>
              ))}
            </optgroup>
            {canSeeDriverDocs && (
              <optgroup label="Водії">
                {drivers.map((d) => (
                  <option key={d.id} value={`d:${d.id}`}>{d.full_name}</option>
                ))}
              </optgroup>
            )}
          </select>

          <select
            value={filter.term}
            onChange={(e) => setFilter({ ...filter, term: e.target.value })}
            style={{ ...inputStyle, flex: 1, minWidth: 170 }}
          >
            <option value="all">Будь-який термін</option>
            <option value="expired">Прострочені</option>
            <option value="30">Закінчуються за 30 днів</option>
            <option value="90">Закінчуються за 90 днів</option>
          </select>
        </div>

        <div style={{ color: "var(--text-secondary)", fontSize: 12, marginBottom: 4 }}>
          Показано {filteredDocs.length} з {docs.length}
        </div>

        {loading && <p style={{ color: "var(--text-secondary)" }}>Завантаження…</p>}
        {!loading && docs.length === 0 && (
          <p style={{ color: "var(--text-secondary)" }}>Документів ще немає.</p>
        )}
        {!loading && docs.length > 0 && filteredDocs.length === 0 && (
          <p style={{ color: "var(--text-secondary)" }}>За цими фільтрами нічого не знайдено.</p>
        )}

        {filteredDocs.map((d) => {
          const left = daysLeft(d.expires_on);
          const color =
            left === null ? "var(--text-secondary)" : left < 0 ? "var(--danger)" : left <= 30 ? "var(--warning)" : "var(--primary)";
          const text =
            left === null
              ? "без дати"
              : left < 0
                ? `прострочено ${Math.abs(left)} дн.`
                : `ще ${left} дн.`;

          return (
            <div
              key={d.id}
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 10,
                padding: "10px 0",
                borderTop: "1px solid var(--border)",
              }}
            >
              <div style={{ flex: 1, minWidth: 200 }}>
                <div style={{ fontWeight: 700 }}>{d.doc_type}</div>
                <div style={{ color: "var(--text-secondary)", fontSize: 13 }}>
                  {targetName(d)}
                  {d.note ? ` • ${d.note}` : ""}
                </div>
              </div>
              <div style={{ color, fontWeight: 700, fontSize: 13, minWidth: 110 }}>{text}</div>
              <DocFile doc={d} canManage={canManage} companyId={companyId} onChanged={load} />

              {canManage ? (
                <>
                  <input
                    type="date"
                    defaultValue={d.expires_on || ""}
                    onBlur={(e) => e.target.value !== d.expires_on && changeDate(d, e.target.value)}
                    style={inputStyle}
                    title="Змінити дату (після продовження)"
                  />
                  <button type="button" onClick={() => remove(d)} style={{ ...btn, background: "var(--surface-light)" }}>
                    Видалити
                  </button>
                </>
              ) : (
                <div style={{ color: "var(--text-secondary)", fontSize: 13 }}>
                  до {fmtDate(d.expires_on) || "—"}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

/* ───────────── Фінанси ───────────── */

function FinanceTab({ trips, vehicles, services, drivers }) {
  const [month, setMonth] = useState("all");
  const [vehicleFilter, setVehicleFilter] = useState("all");
  const [driverFilter, setDriverFilter] = useState("all");

  const months = [
    ...new Set(trips.map((t) => String(t.startDate || "").slice(0, 7)).filter(Boolean)),
  ]
    .sort()
    .reverse();

  const normName = (value) =>
    String(value || "").replace(/\./g, "").replace(/\s+/g, " ").trim().toLowerCase();

  const driverNames = [
    ...new Map(
      [...drivers.map((d) => d.full_name), ...trips.map((t) => t.driver)]
        .filter((n) => String(n || "").trim())
        .map((n) => [normName(n), String(n).trim()])
    ).values(),
  ].sort((a, b) => a.localeCompare(b, "uk"));

  const list = trips.filter((t) => {
    if (month !== "all" && String(t.startDate || "").slice(0, 7) !== month) return false;

    if (
      vehicleFilter !== "all" &&
      normPlate(t.truck) !== vehicleFilter &&
      normPlate(t.trailer) !== vehicleFilter
    ) {
      return false;
    }

    if (
      driverFilter !== "all" &&
      normName(t.driver) !== driverFilter &&
      normName(t.codriver) !== driverFilter
    ) {
      return false;
    }

    return true;
  });

  const rows = list.map((t) => {
    const f = calculateFinance(t);
    const issued = {};
    const spent = {};
    CURRENCIES.forEach((c) => {
      issued[c] = f[c].issued;
      spent[c] = f[c].spent;
    });
    return { trip: t, issued, spent, km: tripKm(t), fuel: tripFuel(t) };
  });

  const sum = (key) => {
    const total = {};
    CURRENCIES.forEach((c) => {
      total[c] = rows.reduce((s, r) => s + (r[key][c] || 0), 0);
    });
    return total;
  };

  const totalKm = rows.reduce((s, r) => s + r.km, 0);
  const totalFuel = rows.reduce((s, r) => s + r.fuel, 0);

  // ---- Статистика по машинах ----
  const inPeriod = (dateStr) =>
    month === "all" || String(dateStr || "").slice(0, 7) === month;

  const stats = new Map();

  const ensure = (plate) => {
    const key = normPlate(plate);
    if (!key) return null;
    if (!stats.has(key)) {
      const vehicle = vehicles.find((v) => normPlate(v.plate_number) === key) || null;
      stats.set(key, {
        key,
        vehicle,
        plate: vehicle?.plate_number || plate,
        trips: 0,
        km: 0,
        fuelKm: 0,
        engineFuel: 0,
        totalFuelUsed: 0,
        bought: 0,
        fuelMoney: {},
        expenses: {},
        repair: 0,
      });
    }
    return stats.get(key);
  };

  vehicles.forEach((v) => ensure(v.plate_number));

  list.forEach((trip) => {
    const done = trip.status !== "active";
    const truckRow = ensure(trip.truck);

    if (truckRow) {
      truckRow.trips += 1;
      truckRow.bought += tripFuel(trip);

      (trip.fuelEntries || []).forEach((f) => {
        truckRow.fuelMoney[f.currency] =
          (truckRow.fuelMoney[f.currency] || 0) + Number(f.amount || 0);
      });
      (trip.expenses || []).forEach((e) => {
        truckRow.expenses[e.currency] =
          (truckRow.expenses[e.currency] || 0) + Number(e.amount || 0);
      });

      const km = tripKm(trip);
      if (done && km > 0) {
        truckRow.km += km;

        const hasEndFuel =
          trip.endFuel !== "" && trip.endFuel !== undefined && trip.endFuel !== null;

        if (hasEndFuel) {
          const calc = calculateFuel(trip);
          if (calc.engineFuel > 0) {
            truckRow.fuelKm += km;
            truckRow.engineFuel += calc.engineFuel;
            truckRow.totalFuelUsed += Math.max(0, calc.totalFuelUsed);
          }
        }
      }
    }

    const trailerRow = ensure(trip.trailer);
    if (trailerRow) {
      trailerRow.trips += 1;
      if (done) trailerRow.km += tripKm(trip);
    }
  });

  services
    .filter((s) => driverFilter === "all" && inPeriod(s.service_date))
    .forEach((s) => {
      const v = vehicles.find((x) => x.id === s.vehicle_id);
      const row = v ? ensure(v.plate_number) : null;
      if (row) row.repair += Number(s.cost || 0);
    });

  const vehicleRows = [...stats.values()]
    .filter((r) => vehicleFilter === "all" || r.key === vehicleFilter)
    .filter((r) => r.trips > 0 || r.repair > 0)
    .sort((a, b) => b.km - a.km);

  const byDriver = new Map();
  rows.forEach((r) => {
    const name = r.trip.driver || "—";
    if (!byDriver.has(name)) byDriver.set(name, { name, trips: 0, km: 0, spent: {} });
    const item = byDriver.get(name);
    item.trips += 1;
    item.km += r.km;
    CURRENCIES.forEach((c) => {
      item.spent[c] = (item.spent[c] || 0) + (r.spent[c] || 0);
    });
  });

  const stat = (title, value) => (
    <div style={{ ...card, marginBottom: 0 }}>
      <div style={{ color: "var(--text-secondary)", fontSize: 13 }}>{title}</div>
      <div style={{ fontSize: 17, fontWeight: 800, marginTop: 4 }}>{value}</div>
    </div>
  );

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 14 }}>
        <label style={{ flex: 1, minWidth: 180 }}>
          <div style={{ color: "var(--text-secondary)", fontSize: 13, marginBottom: 6 }}>Період</div>
          <select
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            style={{ ...inputStyle, width: "100%" }}
          >
            <option value="all">Увесь час</option>
            {months.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </label>

        <label style={{ flex: 1, minWidth: 180 }}>
          <div style={{ color: "var(--text-secondary)", fontSize: 13, marginBottom: 6 }}>Машина</div>
          <select
            value={vehicleFilter}
            onChange={(e) => setVehicleFilter(e.target.value)}
            style={{ ...inputStyle, width: "100%" }}
          >
            <option value="all">Усі машини</option>
            {vehicles.map((v) => (
              <option key={v.id} value={normPlate(v.plate_number)}>
                {[v.name, v.plate_number].filter(Boolean).join(" — ")}
              </option>
            ))}
          </select>
        </label>

        <label style={{ flex: 1, minWidth: 180 }}>
          <div style={{ color: "var(--text-secondary)", fontSize: 13, marginBottom: 6 }}>Водій</div>
          <select
            value={driverFilter}
            onChange={(e) => setDriverFilter(e.target.value)}
            style={{ ...inputStyle, width: "100%" }}
          >
            <option value="all">Усі водії</option>
            {driverNames.map((name) => (
              <option key={normName(name)} value={normName(name)}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {(month !== "all" || vehicleFilter !== "all" || driverFilter !== "all") && (
        <button
          type="button"
          onClick={() => {
            setMonth("all");
            setVehicleFilter("all");
            setDriverFilter("all");
          }}
          style={{ ...btn, background: "var(--surface-light)", marginBottom: 14 }}
        >
          Скинути фільтри
        </button>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
          gap: 12,
          marginBottom: 14,
        }}
      >
        {stat("Рейсів", rows.length)}
        {stat("Видано коштів", fmtMoney(sum("issued")))}
        {stat("Витрачено", fmtMoney(sum("spent")))}
        {stat("Пройдено", `${totalKm.toLocaleString("uk-UA")} км`)}
        {stat("Пальне", `${Math.round(totalFuel).toLocaleString("uk-UA")} л`)}
        {stat(
          "Середня витрата",
          totalKm > 0 && totalFuel > 0
            ? `${((totalFuel / totalKm) * 100).toFixed(1)} л/100 км`
            : "—"
        )}
      </div>

      <div style={card}>
        <h2 style={{ fontSize: 17, margin: "0 0 4px" }}>По машинах</h2>
        {vehicleRows.length === 0 && <p style={{ color: "var(--text-secondary)" }}>Даних немає.</p>}

        {vehicleRows.map((r) => {
          const avg = r.fuelKm > 0 ? (r.engineFuel / r.fuelKm) * 100 : null;
          const avgAll = r.fuelKm > 0 ? (r.totalFuelUsed / r.fuelKm) * 100 : null;
          const hasReef = avg !== null && avgAll !== null && avgAll - avg > 0.2;

          return (
            <div
              key={r.key}
              style={{ padding: "12px 0", borderTop: "1px solid var(--border)", fontSize: 13 }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                <div style={{ fontWeight: 700, fontSize: 15 }}>
                  {[r.vehicle?.name, r.plate].filter(Boolean).join(" — ")}
                  <span style={{ color: "var(--text-secondary)", fontWeight: 400, fontSize: 12 }}>
                    {" "}
                    {VEHICLE_TYPE[r.vehicle?.vehicle_type] || ""}
                  </span>
                </div>
                <div style={{ color: "var(--text-secondary)" }}>
                  {r.vehicle?.odometer
                    ? `одометр: ${Number(r.vehicle.odometer).toLocaleString("uk-UA")} км`
                    : ""}
                </div>
              </div>

              <div style={{ color: "var(--text)", marginTop: 4 }}>
                рейсів {r.trips} • {r.km.toLocaleString("uk-UA")} км
              </div>

              {r.vehicle?.vehicle_type !== "trailer" && (
                <>
                  <div style={{ color: "var(--text-secondary)", marginTop: 2 }}>
                    заправлено: {r.bought ? `${Math.round(r.bought)} л` : "—"}
                    {avg !== null && (
                      <>
                        {" "}• витрата: <b style={{ color: "var(--primary)" }}>{avg.toFixed(1)} л/100 км</b>
                        {hasReef && ` (з рефом ${avgAll.toFixed(1)})`}
                      </>
                    )}
                  </div>
                  <div style={{ color: "var(--text-secondary)", marginTop: 2 }}>
                    пальне, гроші: {fmtMoney(r.fuelMoney)}
                  </div>
                </>
              )}

              <div style={{ color: "var(--text-secondary)", marginTop: 2 }}>
                усі витрати рейсів: {fmtMoney(r.expenses)}
              </div>
              <div style={{ color: "var(--text-secondary)", marginTop: 2 }}>
                ремонти і ТО: {r.repair ? r.repair.toLocaleString("uk-UA") : "—"}
              </div>
            </div>
          );
        })}

        <div style={{ color: "var(--text-secondary)", fontSize: 12, marginTop: 8 }}>
          Витрата рахується за завершеними рейсами з кінцевим пробігом і залишком пального.
          Гроші по пальному й витратах рейсів показано в тих валютах, у яких їх вносили.
        </div>
      </div>

      <div style={card}>
        <h2 style={{ fontSize: 17, margin: "0 0 4px" }}>По водіях</h2>
        {byDriver.size === 0 && <p style={{ color: "var(--text-secondary)" }}>Даних немає.</p>}
        {[...byDriver.values()].map((d) => (
          <div
            key={d.name}
            style={{
              display: "flex",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 8,
              padding: "10px 0",
              borderTop: "1px solid var(--border)",
            }}
          >
            <div>
              <div style={{ fontWeight: 700 }}>{d.name}</div>
              <div style={{ color: "var(--text-secondary)", fontSize: 13 }}>
                рейсів {d.trips} • {d.km.toLocaleString("uk-UA")} км
              </div>
            </div>
            <div style={{ fontSize: 13 }}>витрачено: {fmtMoney(d.spent)}</div>
          </div>
        ))}
      </div>

      <div style={card}>
        <h2 style={{ fontSize: 17, margin: "0 0 4px" }}>По рейсах</h2>
        {rows.map(({ trip, issued, spent, km, fuel }) => (
          <div
            key={trip.id}
            style={{ padding: "10px 0", borderTop: "1px solid var(--border)", fontSize: 13 }}
          >
            <div style={{ fontWeight: 700, fontSize: 14 }}>
              № {trip.tripNumber || "—"} • {trip.fromCity || "?"} → {trip.toCity || "?"}{" "}
              <span style={{ color: "var(--text-secondary)", fontWeight: 400 }}>
                ({trip.driver || "—"}, {trip.startDate || ""})
              </span>
            </div>
            <div style={{ color: "var(--text-secondary)", marginTop: 2 }}>
              видано: {fmtMoney(issued)} • витрачено: {fmtMoney(spent)}
            </div>
            <div style={{ color: "var(--text-secondary)" }}>
              {km ? `${km.toLocaleString("uk-UA")} км` : "км невідомо"} •{" "}
              {fuel ? `${Math.round(fuel)} л` : "пальне не внесено"}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

/* ───────────── Сторінка ───────────── */

export default function CompanyOffice() {
  const [tab, setTab] = useState("firm");
  const [data, setData] = useState({ loading: true });

  useEffect(() => {
    async function load() {
      const me = await getMyProfile();
      if (!isOfficeRole(me) || !me.company_id) {
        setData({ loading: false, denied: true });
        return;
      }

      // Фінанси бачать лише керівник і заступник: іншим ці дані не вантажимо
      const canFinance = roleCan(me, "finance.view");

      const [company, trips, driversRes, vehiclesRes, servicesRes] = await Promise.all([
        getMyCompany(),
        canFinance ? loadFleetTrips() : Promise.resolve([]),
        supabase
          .from("company_drivers")
          .select("id, full_name, user_id")
          .eq("company_id", me.company_id)
          .order("full_name"),
        supabase
          .from("fleet_vehicles")
          .select("id, name, plate_number, vehicle_type, odometer")
          .eq("company_id", me.company_id)
          .order("name"),
        canFinance
          ? supabase
              .from("fleet_services")
              .select("vehicle_id, service_date, cost")
              .eq("company_id", me.company_id)
              .eq("status", "done")
          : Promise.resolve({ data: [] }),
      ]);

      setData({
        loading: false,
        me,
        companyId: me.company_id,
        company,
        trips,
        drivers: driversRes.data || [],
        vehicles: vehiclesRes.data || [],
        services: servicesRes.data || [],
      });
    }

    load();
  }, []);

  if (data.loading) return <p style={{ color: "var(--text-secondary)" }}>Завантаження…</p>;
  if (data.denied) {
    return (
      <p style={{ color: "var(--text-secondary)" }}>
        Ця сторінка доступна працівникам фірми.
      </p>
    );
  }

  const me = data.me;

  const tabs = [["firm", "Фірма"]];
  if (roleCan(me, "documents.view")) tabs.push(["docs", "Документи"]);
  if (roleCan(me, "finance.view")) tabs.push(["finance", "Фінанси"]);

  return (
    <div style={{ color: "var(--text)", maxWidth: 900 }}>
      <h1 style={{ margin: "0 0 14px", fontSize: 30, fontWeight: 600 }}>Офіс</h1>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 18 }}>
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            style={{
              ...btn,
              padding: "10px 16px",
              borderRadius: 12,
              background: tab === key ? "var(--primary)" : "transparent",
              color: tab === key ? "#06210f" : "var(--text)",
              border: "1px solid var(--border)",
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "firm" && (
        <FirmTab
          company={data.company}
          drivers={data.drivers}
          vehicles={data.vehicles}
          canInvite={roleCan(me, "team.manage")}
          canLeave={me.role !== "boss"}
        />
      )}
      {tab === "docs" && (
        <DocsTab
          companyId={data.companyId}
          drivers={data.drivers}
          vehicles={data.vehicles}
          canManage={roleCan(me, "documents.manage")}
          canSeeDriverDocs={roleCan(me, "documents.drivers")}
        />
      )}
      {tab === "finance" && (
        <FinanceTab
          trips={data.trips}
          vehicles={data.vehicles}
          services={data.services}
          drivers={data.drivers}
        />
      )}
    </div>
  );
}