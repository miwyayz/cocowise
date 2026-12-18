// Tabel + form tambah/ubah + konfirmasi hapus yang dipakai di seluruh halaman.
// Satu komponen untuk semua entitas supaya perilaku validasi, notifikasi, dan
// proteksi kirim-ganda (double submit) konsisten dan tidak diduplikasi.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ApiError } from "../services/api";
import { cx } from "../lib/format";
import { Panel } from "./common";
import Icon from "./Icon";
import { useToast } from "./Toast";

const PAGE_SIZE = 10;

/* --------------------------------------------------
   VALIDASI FORM (sisi frontend, mirror aturan backend)
-------------------------------------------------- */

function validateField(field, values) {
  const raw = values[field.name];
  const text = typeof raw === "string" ? raw.trim() : raw;
  const isEmpty = text === "" || text === null || text === undefined;

  if (isEmpty) return field.required ? `${field.label} wajib diisi.` : "";

  if (field.type === "number") {
    const str = String(text).replace(",", ".");
    const num = Number(str);
    if (!Number.isFinite(num)) return `${field.label} harus berupa angka.`;
    if (field.gt !== undefined && num <= field.gt) {
      return field.gt === 0 ? `${field.label} harus lebih dari 0.` : `${field.label} harus lebih dari ${field.gt}.`;
    }
    if (field.min !== undefined && num < field.min) return `${field.label} tidak boleh kurang dari ${field.min}.`;
    if (field.max !== undefined && num > field.max) {
      return `${field.label} tidak boleh lebih dari ${field.max.toLocaleString("id-ID")}.`;
    }
    const decimals = (str.split(".")[1] || "").length;
    if (decimals > (field.decimals ?? 2)) return `${field.label} maksimal ${field.decimals ?? 2} angka di belakang koma.`;
  }

  if (field.type === "date" || field.type === "datetime-local") {
    if (Number.isNaN(new Date(text).getTime())) return `${field.label} tidak valid.`;
  }

  if (field.type === "select") {
    const options = typeof field.options === "function" ? field.options(values) : field.options;
    if (!options.some((o) => String(o.value) === String(text))) return `Pilih salah satu ${field.label.toLowerCase()}.`;
  }

  if (field.maxLength && String(text).length > field.maxLength) {
    return `${field.label} maksimal ${field.maxLength} karakter.`;
  }

  return "";
}

function validateValues(fields, values, mode, extra) {
  const errors = {};
  for (const field of fields) {
    if (field.only && field.only !== mode) continue;
    const message = validateField(field, values);
    if (message) errors[field.name] = message;
  }
  if (extra && Object.keys(errors).length === 0) Object.assign(errors, extra(values) || {});
  return errors;
}

/* --------------------------------------------------
   DIALOG
-------------------------------------------------- */

function Dialog({ title, onClose, busy, children, narrow = false }) {
  const titleId = useId();
  const ref = useRef(null);
  // Disimpan di ref agar efek di bawah hanya berjalan sekali saat dialog dibuka
  // (jika tidak, fokus akan kembali ke kolom pertama setiap kali pengguna mengetik).
  const closeRef = useRef(onClose);
  const busyRef = useRef(busy);
  useEffect(() => {
    closeRef.current = onClose;
    busyRef.current = busy;
  });

  useEffect(() => {
    const previous = document.activeElement;
    ref.current?.querySelector("input, select, textarea, button.primary-button, button")?.focus();

    const onKey = (event) => {
      if (event.key === "Escape" && !busyRef.current) closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      previous?.focus?.();
    };
  }, []);

  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div
        className={cx("dialog", narrow && "dialog-narrow")}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        ref={ref}
      >
        <div className="dialog-head">
          <h3 id={titleId}>{title}</h3>
          <button type="button" className="icon-button" aria-label="Tutup" onClick={onClose} disabled={busy}>
            <Icon name="close" size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function ConfirmDialog({ title, message, confirmLabel = "Hapus", busy, onConfirm, onCancel }) {
  return (
    <Dialog title={title} onClose={onCancel} busy={busy} narrow>
      <p className="dialog-text">{message}</p>
      <div className="dialog-actions">
        <button type="button" className="secondary-button" onClick={onCancel} disabled={busy}>
          Batal
        </button>
        <button type="button" className="danger-button" onClick={onConfirm} disabled={busy}>
          {busy ? "Memproses…" : confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}

/* --------------------------------------------------
   FORM
-------------------------------------------------- */

function FormField({ field, values, error, onChange, disabled }) {
  const id = useId();
  const options = field.type === "select"
    ? (typeof field.options === "function" ? field.options(values) : field.options)
    : null;
  const common = {
    id,
    name: field.name,
    value: values[field.name] ?? "",
    disabled,
    "aria-invalid": error ? "true" : undefined,
    "aria-describedby": error ? `${id}-err` : field.hint ? `${id}-hint` : undefined,
    onChange: (e) => onChange(field.name, e.target.value)
  };

  let input;
  if (field.type === "select") {
    input = (
      <select {...common}>
        {options.length === 0 && <option value="">{field.emptyText || "Belum ada pilihan"}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    );
  } else if (field.type === "textarea") {
    input = <textarea rows={3} maxLength={field.maxLength} placeholder={field.placeholder} {...common} />;
  } else if (field.type === "number") {
    input = (
      <input
        type="number"
        inputMode="decimal"
        step={field.step ?? "0.01"}
        min={field.gt !== undefined ? undefined : field.min}
        max={field.max}
        placeholder={field.placeholder}
        {...common}
      />
    );
  } else {
    input = <input type={field.type || "text"} maxLength={field.maxLength} placeholder={field.placeholder} {...common} />;
  }

  return (
    <div className={cx("field", field.wide && "field-wide", error && "has-error")}>
      <label htmlFor={id}>
        {field.label}
        {field.required && <span className="req" aria-hidden="true"> *</span>}
      </label>
      {input}
      {error ? (
        <p className="field-error" id={`${id}-err`} role="alert">{error}</p>
      ) : (
        field.hint && <p className="field-hint" id={`${id}-hint`}>{field.hint}</p>
      )}
    </div>
  );
}

function FormDialog({ title, fields, initialValues, mode, validate, onFormChange, onSubmit, onClose, submitLabel }) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false); // mencegah klik ganda sebelum state sempat berubah

  const visibleFields = fields.filter((f) => !f.only || f.only === mode);

  function handleChange(name, value) {
    setValues((current) => {
      const next = { ...current, [name]: value };
      return onFormChange ? onFormChange(next, name) : next;
    });
    if (errors[name]) setErrors((current) => ({ ...current, [name]: "" }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting.current) return;

    const found = validateValues(fields, values, mode, validate);
    setErrors(found);
    setFormError("");

    if (Object.keys(found).length > 0) {
      setFormError("Periksa kembali isian yang ditandai merah.");
      document.querySelector(".dialog .has-error input, .dialog .has-error select, .dialog .has-error textarea")?.focus();
      return;
    }

    submitting.current = true;
    setSaving(true);
    try {
      await onSubmit(values);
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fields).length > 0) {
        setErrors(error.fields);
      }
      setFormError(error.message || "Data gagal disimpan.");
      submitting.current = false;
      setSaving(false);
    }
  }

  return (
    <Dialog title={title} onClose={onClose} busy={saving}>
      <form onSubmit={handleSubmit} noValidate>
        {formError && (
          <div className="inline-error" role="alert">
            <Icon name="alert" size={18} />
            <span>{formError}</span>
          </div>
        )}

        <div className="form-grid">
          {visibleFields.map((field) => (
            <FormField
              key={field.name}
              field={field}
              values={values}
              error={errors[field.name]}
              onChange={handleChange}
              disabled={saving}
            />
          ))}
        </div>

        <div className="dialog-actions">
          <button type="button" className="secondary-button" onClick={onClose} disabled={saving}>
            Batal
          </button>
          <button type="submit" className="primary-button" disabled={saving}>
            {saving ? "Menyimpan…" : submitLabel}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/* --------------------------------------------------
   TABEL DENGAN PENCARIAN + PAGINASI
-------------------------------------------------- */

export function DataTable({
  columns,
  rows,
  rowKey = (row) => row.id,
  searchable = true,
  searchPlaceholder = "Cari data…",
  renderActions,
  emptyText = "Belum ada data.",
  pageSize = PAGE_SIZE
}) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((row) =>
      columns.some((c) => String(c.value(row) ?? "").toLowerCase().includes(needle))
    );
  }, [rows, columns, query]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pageCount);
  const visible = filtered.slice((current - 1) * pageSize, current * pageSize);

  return (
    <>
      {searchable && rows.length > 0 && (
        <div className="table-toolbar">
          <label className="search-box">
            <Icon name="search" size={16} />
            <input
              type="search"
              value={query}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              onChange={(e) => { setQuery(e.target.value); setPage(1); }}
            />
          </label>
          <span className="table-count">{filtered.length} dari {rows.length} data</span>
        </div>
      )}

      <div className="table-wrapper">
        <table className="responsive-table">
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.label} scope="col" className={c.align === "right" ? "num" : undefined}>{c.label}</th>
              ))}
              {renderActions && <th scope="col" className="actions-col">Aksi</th>}
            </tr>
          </thead>
          <tbody>
            {visible.length > 0 ? (
              visible.map((row) => (
                <tr key={rowKey(row)}>
                  {columns.map((c) => (
                    <td key={c.label} data-label={c.label} className={c.align === "right" ? "num" : undefined}>
                      {c.render ? c.render(row) : c.value(row)}
                    </td>
                  ))}
                  {renderActions && (
                    <td data-label="Aksi" className="actions-col">
                      <div className="row-actions">{renderActions(row)}</div>
                    </td>
                  )}
                </tr>
              ))
            ) : (
              <tr>
                <td className="table-empty" colSpan={columns.length + (renderActions ? 1 : 0)}>
                  {rows.length === 0 ? emptyText : "Tidak ada data yang cocok dengan pencarian."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {filtered.length > pageSize && (
        <nav className="pagination" aria-label="Halaman tabel">
          <button type="button" className="secondary-button" onClick={() => setPage(current - 1)} disabled={current <= 1}>
            Sebelumnya
          </button>
          <span>Halaman {current} dari {pageCount}</span>
          <button type="button" className="secondary-button" onClick={() => setPage(current + 1)} disabled={current >= pageCount}>
            Berikutnya
          </button>
        </nav>
      )}
    </>
  );
}

/* --------------------------------------------------
   CRUD SECTION
-------------------------------------------------- */

/**
 * props:
 *  title, noun            judul panel & kata benda untuk notifikasi ("limbah")
 *  rows, columns          data + definisi kolom { label, value(row), render?(row), align? }
 *  fields                 definisi field form (lihat validateField); `only: "create"|"edit"` membatasi mode
 *  initialValues()        nilai awal form tambah
 *  toValues(row)          baris → nilai form (mode ubah); jika tidak ada, tombol ubah disembunyikan
 *  toPayload(values)      nilai form → payload API
 *  onCreate / onUpdate / onDelete   fungsi API
 *  onChanged()            dipanggil setelah berhasil (muat ulang data)
 *  describe(row)          nama baris di dialog hapus
 *  deleteWarning          teks tambahan pada dialog hapus
 *  extraActions           [{ label, icon, show(row), confirm:{title,message,confirmLabel}, run(row), success }]
 *  validate(values)       validasi lintas-field → { field: pesan }
 *  onFormChange(values, changedName) → values (mis. reset kategori saat jenis berubah)
 *  addDisabledReason      bila diisi, tombol Tambah nonaktif dengan alasan ini
 */
export default function CrudSection({
  title,
  noun,
  subtitle,
  rows,
  columns,
  fields,
  initialValues,
  toValues,
  toPayload,
  onCreate,
  onUpdate,
  onDelete,
  onChanged,
  describe,
  deleteWarning,
  extraActions = [],
  validate,
  onFormChange,
  addLabel = "Tambah data",
  addDisabledReason,
  emptyText
}) {
  const toast = useToast();
  const [dialog, setDialog] = useState(null); // { type: "create" | "edit" | "delete" | "action", row?, action? }
  const [busy, setBusy] = useState(false);

  const close = () => setDialog(null);

  async function submitForm(values) {
    const payload = toPayload(values);

    if (dialog.type === "edit") {
      await onUpdate(dialog.row.id, payload);
      toast.success(`Data ${noun} berhasil diperbarui.`);
    } else {
      await onCreate(payload);
      toast.success(`Data ${noun} berhasil ditambahkan.`);
    }

    close();
    await onChanged();
  }

  async function runRowAction(fn, successMessage) {
    setBusy(true);
    try {
      await fn();
      toast.success(successMessage);
      close();
      await onChanged();
    } catch (error) {
      toast.error(error.message || "Aksi gagal dijalankan.");
      close();
    } finally {
      setBusy(false);
    }
  }

  const canEdit = Boolean(toValues && onUpdate);

  return (
    <Panel
      title={title}
      subtitle={subtitle}
      action={
        onCreate && (
          <button
            type="button"
            className="primary-button with-icon"
            onClick={() => setDialog({ type: "create" })}
            disabled={Boolean(addDisabledReason)}
            title={addDisabledReason}
          >
            <Icon name="plus" size={16} /> {addLabel}
          </button>
        )
      }
    >
      {addDisabledReason && <p className="muted hint-line">{addDisabledReason}</p>}

      <DataTable
        columns={columns}
        rows={rows}
        emptyText={emptyText || `Belum ada data ${noun}. Klik “${addLabel}” untuk mulai mencatat.`}
        searchPlaceholder={`Cari ${noun}…`}
        renderActions={(row) => (
          <>
            {extraActions.filter((a) => !a.show || a.show(row)).map((action) => (
              <button
                key={action.label}
                type="button"
                className="icon-button"
                title={action.label}
                aria-label={`${action.label}: ${describe(row)}`}
                onClick={() => setDialog({ type: "action", row, action })}
              >
                <Icon name={action.icon} size={16} />
              </button>
            ))}
            {canEdit && (
              <button
                type="button"
                className="icon-button"
                title="Ubah"
                aria-label={`Ubah ${describe(row)}`}
                onClick={() => setDialog({ type: "edit", row })}
              >
                <Icon name="edit" size={16} />
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                className="icon-button danger"
                title="Hapus"
                aria-label={`Hapus ${describe(row)}`}
                onClick={() => setDialog({ type: "delete", row })}
              >
                <Icon name="trash" size={16} />
              </button>
            )}
          </>
        )}
      />

      {(dialog?.type === "create" || dialog?.type === "edit") && (
        <FormDialog
          title={dialog.type === "edit" ? `Ubah data ${noun}` : `Tambah data ${noun}`}
          mode={dialog.type}
          fields={fields}
          initialValues={dialog.type === "edit" ? toValues(dialog.row) : initialValues()}
          validate={validate}
          onFormChange={onFormChange}
          onSubmit={submitForm}
          onClose={close}
          submitLabel={dialog.type === "edit" ? "Simpan perubahan" : "Simpan"}
        />
      )}

      {dialog?.type === "delete" && (
        <ConfirmDialog
          title={`Hapus data ${noun}?`}
          message={
            <>
              Data <strong>{describe(dialog.row)}</strong> akan dihapus permanen dan tidak dapat dikembalikan.
              {deleteWarning && <> {deleteWarning}</>}
            </>
          }
          busy={busy}
          onCancel={close}
          onConfirm={() => runRowAction(() => onDelete(dialog.row.id), `Data ${noun} berhasil dihapus.`)}
        />
      )}

      {dialog?.type === "action" && (
        <ConfirmDialog
          title={dialog.action.confirm.title}
          message={dialog.action.confirm.message(dialog.row)}
          confirmLabel={dialog.action.confirm.confirmLabel}
          busy={busy}
          onCancel={close}
          onConfirm={() => runRowAction(() => dialog.action.run(dialog.row), dialog.action.success)}
        />
      )}
    </Panel>
  );
}
