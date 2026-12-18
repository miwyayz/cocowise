import { useCallback, useEffect, useMemo, useState } from "react";
import * as api from "../services/api";
import CrudSection from "../components/CrudSection";
import { ErrorPanel, ImageBanner, LoadingSkeleton, PageHeading, Panel, ProgressBar, StatCard, StatusBadge } from "../components/common";
import Icon from "../components/Icon";
import { formatDate, formatNumber, statusTone, todayLocal } from "../lib/format";

// Batas mengikuti kolom database Numeric(10,2).
const MAX_KG = 99999999.99;

const PROCESS_STATUS = ["Proses", "Selesai", "Gagal"];

const toKg = (value) => String(value).replace(",", ".");

const wasteFields = [
  { name: "recorded_at", label: "Tanggal", type: "date", required: true },
  { name: "waste_type", label: "Jenis limbah", required: true, maxLength: 100, placeholder: "Contoh: Kulit buah kakao" },
  { name: "quantity_kg", label: "Jumlah (kg)", type: "number", required: true, gt: 0, max: MAX_KG },
  { name: "source", label: "Sumber", maxLength: 100, placeholder: "Contoh: Kebun Blok A" },
  { name: "notes", label: "Catatan", type: "textarea", wide: true, maxLength: 2000 }
];

export default function CircularEconomyPage() {
  const [dashboard, setDashboard] = useState(null);
  const [waste, setWaste] = useState([]);
  const [processing, setProcessing] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [d, w, p, pr] = await Promise.all([
        api.getDashboard(),
        api.waste.list(),
        api.processing.list(),
        api.products.list()
      ]);
      setDashboard(d);
      setWaste(w);
      setProcessing(p);
      setProducts(pr);
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Sisa limbah / sisa bahan olahan dihitung agar pengguna tahu batas yang boleh diisi.
  const wasteOptions = useMemo(
    () =>
      waste.map((w) => {
        const used = processing.filter((p) => p.waste_record_id === w.id).reduce((t, p) => t + Number(p.input_kg), 0);
        return {
          value: String(w.id),
          label: `#${w.id} · ${w.waste_type} · ${formatDate(w.recorded_at)} (sisa ${formatNumber(Number(w.quantity_kg) - used)} kg)`
        };
      }),
    [waste, processing]
  );

  const processingOptions = useMemo(
    () =>
      processing.map((p) => {
        const used = products.filter((x) => x.processing_id === p.id).reduce((t, x) => t + Number(x.quantity_kg), 0);
        return {
          value: String(p.id),
          label: `#${p.id} · ${p.method} · ${formatDate(p.process_date)} (sisa ${formatNumber(Number(p.input_kg) - used)} kg)`
        };
      }),
    [processing, products]
  );

  const wasteLabel = (id) => waste.find((w) => w.id === id)?.waste_type || `#${id}`;

  if (loading) return <LoadingSkeleton label="Memuat data Circular Economy…" />;

  if (error && !dashboard) {
    return <ErrorPanel title="Gagal mengambil data Circular Economy" message={error} onRetry={() => { setLoading(true); load(); }} />;
  }

  const utilization = Math.min(Number(dashboard?.utilization_rate_percent || 0), 100);

  return (
    <>
      <PageHeading
        title="Circular Economy"
        description="Catat limbah kakao, proses pengolahannya, dan produk yang dihasilkan."
        action={
          <button type="button" className="primary-button with-icon" onClick={load}>
            <Icon name="refresh" size={16} /> Muat ulang
          </button>
        }
      />

      <ImageBanner
        image="pohon"
        title="Dari kulit buah menjadi produk bernilai"
        text="Kulit buah, pulp, dan sisa panen kakao dicatat di sini, diolah menjadi kompos atau produk lain, lalu dihitung tingkat pemanfaatannya."
      />

      {error && <p className="inline-error" role="alert"><Icon name="alert" size={18} /> {error}. Data di bawah mungkin belum yang terbaru.</p>}

      <div className="data-label">Sumber data: {dashboard?.data_source || "belum ada data"}</div>

      <section className="stats-grid">
        <StatCard icon="trash" tone="cacao" title="Total Limbah" value={formatNumber(dashboard?.total_waste_kg)} unit="kg" note={`${dashboard?.total_waste_records || 0} catatan limbah`} />
        <StatCard icon="recycle" tone="leaf" title="Limbah Diproses" value={formatNumber(dashboard?.total_processed_kg)} unit="kg" note={`${dashboard?.total_processing_records || 0} proses`} />
        <StatCard icon="check" tone="pod" title="Proses Selesai" value={formatNumber(dashboard?.completed_processing)} note="Berstatus Selesai" />
        <StatCard icon="package" tone="neutral" title="Total Produk" value={formatNumber(dashboard?.total_products_kg)} unit="kg" note={`${dashboard?.total_product_records || 0} catatan produk`} />
      </section>

      <Panel title="Pemanfaatan Limbah">
        <div className="progress-info">
          <span>Tingkat pemanfaatan</span>
          <strong>{formatNumber(dashboard?.utilization_rate_percent)}%</strong>
        </div>
        <ProgressBar value={utilization} tone="leaf" large />
        <p className="muted">Persentase limbah yang sudah dialokasikan ke proses pengolahan dibandingkan total limbah.</p>
      </Panel>

      <CrudSection
        title="Data Limbah"
        noun="limbah"
        addLabel="Tambah limbah"
        rows={waste}
        columns={[
          { label: "Tanggal", value: (r) => formatDate(r.recorded_at) },
          { label: "Jenis limbah", value: (r) => r.waste_type },
          { label: "Jumlah", align: "right", value: (r) => `${formatNumber(r.quantity_kg)} kg` },
          { label: "Sumber", value: (r) => r.source || "-" },
          { label: "Catatan", value: (r) => r.notes || "-" }
        ]}
        fields={wasteFields}
        initialValues={() => ({ recorded_at: todayLocal(), waste_type: "", quantity_kg: "", source: "", notes: "" })}
        toValues={(r) => ({ recorded_at: r.recorded_at, waste_type: r.waste_type, quantity_kg: String(r.quantity_kg), source: r.source || "", notes: r.notes || "" })}
        toPayload={(v) => ({ ...v, quantity_kg: toKg(v.quantity_kg) })}
        onCreate={api.waste.create}
        onUpdate={api.waste.update}
        onDelete={api.waste.remove}
        onChanged={load}
        describe={(r) => `${r.waste_type} (${formatDate(r.recorded_at)})`}
      />

      <CrudSection
        title="Data Pengolahan"
        noun="pengolahan"
        addLabel="Tambah pengolahan"
        addDisabledReason={waste.length === 0 ? "Tambahkan data limbah terlebih dahulu sebelum mencatat pengolahan." : undefined}
        rows={processing}
        columns={[
          { label: "Tanggal", value: (r) => formatDate(r.process_date) },
          { label: "Limbah", value: (r) => wasteLabel(r.waste_record_id) },
          { label: "Metode", value: (r) => r.method },
          { label: "Jumlah input", align: "right", value: (r) => `${formatNumber(r.input_kg)} kg` },
          { label: "Operator", value: (r) => r.operator_name || "-" },
          { label: "Status", value: (r) => r.status, render: (r) => <StatusBadge tone={statusTone(r.status)}>{r.status}</StatusBadge> }
        ]}
        fields={[
          { name: "waste_record_id", label: "Limbah yang diolah", type: "select", required: true, wide: true, options: () => wasteOptions, emptyText: "Belum ada data limbah" },
          { name: "process_date", label: "Tanggal proses", type: "date", required: true },
          { name: "method", label: "Metode", required: true, maxLength: 100, placeholder: "Contoh: Pengomposan" },
          { name: "input_kg", label: "Jumlah input (kg)", type: "number", required: true, gt: 0, max: MAX_KG, hint: "Tidak boleh melebihi sisa limbah pada pilihan di atas." },
          {
            name: "status", label: "Status", type: "select", required: true,
            options: (v) => [...PROCESS_STATUS, ...(v.status && !PROCESS_STATUS.includes(v.status) ? [v.status] : [])].map((s) => ({ value: s, label: s }))
          },
          { name: "operator_name", label: "Nama operator", maxLength: 100 }
        ]}
        initialValues={() => ({ waste_record_id: wasteOptions[0]?.value ?? "", process_date: todayLocal(), method: "", input_kg: "", status: "Proses", operator_name: "" })}
        toValues={(r) => ({ waste_record_id: String(r.waste_record_id), process_date: r.process_date, method: r.method, input_kg: String(r.input_kg), status: r.status, operator_name: r.operator_name || "" })}
        toPayload={(v) => ({ ...v, waste_record_id: Number(v.waste_record_id), input_kg: toKg(v.input_kg) })}
        onCreate={api.processing.create}
        onUpdate={api.processing.update}
        onDelete={api.processing.remove}
        onChanged={load}
        describe={(r) => `${r.method} (${formatDate(r.process_date)})`}
        deleteWarning="Penghapusan ditolak bila proses ini sudah memiliki catatan produk."
      />

      <CrudSection
        title="Produk Hasil Pengolahan"
        noun="produk"
        addLabel="Tambah produk"
        addDisabledReason={processing.length === 0 ? "Tambahkan data pengolahan terlebih dahulu sebelum mencatat produk." : undefined}
        rows={products}
        columns={[
          { label: "Tanggal", value: (r) => formatDate(r.created_at) },
          { label: "Nama produk", value: (r) => r.product_name },
          { label: "Jumlah", align: "right", value: (r) => `${formatNumber(r.quantity_kg)} kg` },
          { label: "ID pengolahan", value: (r) => `#${r.processing_id}` }
        ]}
        fields={[
          { name: "processing_id", label: "Berasal dari pengolahan", type: "select", required: true, wide: true, options: () => processingOptions, emptyText: "Belum ada data pengolahan" },
          { name: "created_at", label: "Tanggal", type: "date", required: true },
          { name: "product_name", label: "Nama produk", required: true, maxLength: 100, placeholder: "Contoh: Kompos" },
          { name: "quantity_kg", label: "Jumlah (kg)", type: "number", required: true, gt: 0, max: MAX_KG, hint: "Tidak boleh melebihi sisa bahan olahan." }
        ]}
        initialValues={() => ({ processing_id: processingOptions[0]?.value ?? "", created_at: todayLocal(), product_name: "", quantity_kg: "" })}
        toValues={(r) => ({ processing_id: String(r.processing_id), created_at: r.created_at, product_name: r.product_name, quantity_kg: String(r.quantity_kg) })}
        toPayload={(v) => ({ ...v, processing_id: Number(v.processing_id), quantity_kg: toKg(v.quantity_kg) })}
        onCreate={api.products.create}
        onUpdate={api.products.update}
        onDelete={api.products.remove}
        onChanged={load}
        describe={(r) => `${r.product_name} (${formatDate(r.created_at)})`}
      />
    </>
  );
}
