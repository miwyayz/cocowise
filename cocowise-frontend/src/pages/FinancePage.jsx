import { useCallback, useEffect, useState } from "react";
import * as api from "../services/api";
import CrudSection from "../components/CrudSection";
import { ErrorPanel, ImageBanner, InfoRow, LoadingSkeleton, PageHeading, Panel, StatCard, StatusBadge } from "../components/common";
import Icon from "../components/Icon";
import { formatDate, formatRupiah, todayLocal } from "../lib/format";

// Batas mengikuti kolom database Numeric(15,2).
const MAX_RUPIAH = 9999999999999.99;

const FUNDS = ["Dana Operator", "Perawatan Alat", "Dana Sosial", "Modal Usaha"];
const CATEGORIES = {
  income: ["Penjualan Produk", "Infak Sukarela", "Pemasukan Lain"],
  expense: ["Pengeluaran Operasional", "Perawatan Alat", "Insentif Operator", "Pengemasan", "Distribusi"]
};
const PAYMENT_METHODS = ["Cash", "Transfer", "QRIS"];

const toOptions = (list) => list.map((item) => ({ value: item, label: item }));
const toAmount = (value) => String(value).replace(",", ".");

export default function FinancePage() {
  const [summary, setSummary] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [allocations, setAllocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [s, t, a] = await Promise.all([api.getFinanceSummary(), api.transactions.list(), api.allocations.list()]);
      setSummary(s.data);
      setTransactions(t);
      setAllocations(a);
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

  if (loading) return <LoadingSkeleton label="Memuat data keuangan…" />;

  if (error && !summary) {
    return <ErrorPanel title="Gagal mengambil data keuangan" message={error} onRetry={() => { setLoading(true); load(); }} />;
  }

  const allocatedBy = (fund) =>
    allocations.filter((item) => item.fund_name === fund).reduce((total, item) => total + Number(item.amount), 0);

  const available = Number(summary?.unallocated_balance || 0);

  return (
    <>
      <PageHeading
        title="Sharia Finance"
        description="Pencatatan pemasukan, pengeluaran, dan alokasi dana kelompok tani."
        action={
          <button type="button" className="primary-button with-icon" onClick={load}>
            <Icon name="refresh" size={16} /> Muat ulang
          </button>
        }
      />

      <ImageBanner
        image="petani"
        title="Keuangan yang transparan untuk kelompok tani"
        text="Setiap pemasukan, pengeluaran, dan pembagian dana kelompok dicatat dengan kode referensi sehingga mudah ditelusuri."
      />

      {error && <p className="inline-error" role="alert"><Icon name="alert" size={18} /> {error}. Data di bawah mungkin belum yang terbaru.</p>}

      <section className="stats-grid">
        <StatCard icon="arrowDown" tone="leaf" title="Total Pemasukan" value={formatRupiah(summary?.total_income)} note="Akumulasi seluruh pemasukan" />
        <StatCard icon="arrowUp" tone="cacao" title="Total Pengeluaran" value={formatRupiah(summary?.total_expense)} note="Akumulasi seluruh pengeluaran" />
        <StatCard icon="wallet" tone="neutral" title="Saldo Kas" value={formatRupiah(summary?.balance)} note="Pemasukan dikurangi pengeluaran" />
        <StatCard icon="heart" tone="pod" title="Infak Sukarela" value={formatRupiah(summary?.total_infak)} note="Total infak yang tercatat" />
      </section>

      <Panel title="Alokasi Dana Kelompok">
        {FUNDS.map((fund) => (
          <InfoRow key={fund} label={fund} value={formatRupiah(allocatedBy(fund))} />
        ))}
        <InfoRow label="Total alokasi" value={formatRupiah(summary?.total_allocated)} />
        <InfoRow label="Saldo belum dialokasikan" value={formatRupiah(summary?.unallocated_balance)} />
      </Panel>

      <CrudSection
        title="Riwayat Transaksi Keuangan"
        noun="transaksi"
        addLabel="Tambah transaksi"
        rows={transactions}
        columns={[
          { label: "Tanggal", value: (r) => formatDate(r.transaction_date) },
          { label: "Kode", value: (r) => r.reference_code },
          { label: "Kategori", value: (r) => r.category },
          { label: "Deskripsi", value: (r) => r.description },
          {
            label: "Jenis",
            value: (r) => (r.transaction_type === "income" ? "Pemasukan" : "Pengeluaran"),
            render: (r) => (
              <StatusBadge tone={r.transaction_type === "income" ? "success" : "warning"}>
                {r.transaction_type === "income" ? "Pemasukan" : "Pengeluaran"}
              </StatusBadge>
            )
          },
          { label: "Metode", value: (r) => r.payment_method || "-" },
          { label: "Jumlah", align: "right", value: (r) => formatRupiah(r.amount) }
        ]}
        fields={[
          { name: "transaction_date", label: "Tanggal transaksi", type: "date", required: true },
          { name: "transaction_type", label: "Jenis transaksi", type: "select", required: true, options: () => [{ value: "income", label: "Pemasukan" }, { value: "expense", label: "Pengeluaran" }] },
          { name: "category", label: "Kategori", type: "select", required: true, options: (v) => toOptions(CATEGORIES[v.transaction_type] || []) },
          { name: "amount", label: "Jumlah (Rp)", type: "number", required: true, gt: 0, max: MAX_RUPIAH, step: "1", decimals: 2, placeholder: "Contoh: 250000" },
          { name: "description", label: "Deskripsi", required: true, wide: true, maxLength: 2000, placeholder: "Contoh: Penjualan biji kakao kering" },
          { name: "payment_method", label: "Metode pembayaran", type: "select", required: true, options: () => toOptions(PAYMENT_METHODS) },
          { name: "notes", label: "Catatan (opsional)", type: "textarea", wide: true, maxLength: 2000 }
        ]}
        initialValues={() => ({ transaction_date: todayLocal(), transaction_type: "income", category: CATEGORIES.income[0], description: "", amount: "", payment_method: "Cash", notes: "" })}
        toValues={(r) => ({ transaction_date: r.transaction_date, transaction_type: r.transaction_type, category: r.category, description: r.description, amount: String(r.amount), payment_method: r.payment_method || "Cash", notes: r.notes || "" })}
        toPayload={(v) => ({ ...v, amount: toAmount(v.amount) })}
        // Ganti jenis → kategori ikut menyesuaikan.
        onFormChange={(values, changed) =>
          changed === "transaction_type" ? { ...values, category: CATEGORIES[values.transaction_type][0] } : values
        }
        onCreate={api.transactions.create}
        onUpdate={api.transactions.update}
        onDelete={api.transactions.remove}
        onChanged={load}
        describe={(r) => `${r.reference_code} · ${r.description}`}
        deleteWarning="Penghapusan ditolak bila saldo kas menjadi lebih kecil daripada total alokasi dana."
      />

      <CrudSection
        title="Alokasi Dana"
        noun="alokasi"
        addLabel="Tambah alokasi"
        subtitle={`Saldo yang belum dialokasikan: ${formatRupiah(available)}`}
        addDisabledReason={available <= 0 ? "Belum ada saldo yang dapat dialokasikan." : undefined}
        rows={allocations}
        columns={[
          { label: "Tanggal", value: (r) => formatDate(r.allocation_date) },
          { label: "Tujuan", value: (r) => r.fund_name },
          { label: "Keterangan", value: (r) => r.description || "-" },
          { label: "Jumlah", align: "right", value: (r) => formatRupiah(r.amount) }
        ]}
        fields={[
          { name: "allocation_date", label: "Tanggal alokasi", type: "date", required: true },
          { name: "fund_name", label: "Tujuan alokasi", type: "select", required: true, options: () => toOptions(FUNDS) },
          { name: "amount", label: "Jumlah alokasi (Rp)", type: "number", required: true, gt: 0, max: MAX_RUPIAH, step: "1", hint: "Tidak boleh melebihi saldo yang belum dialokasikan." },
          { name: "description", label: "Keterangan", maxLength: 2000 }
        ]}
        initialValues={() => ({ allocation_date: todayLocal(), fund_name: FUNDS[0], amount: "", description: "" })}
        toValues={(r) => ({ allocation_date: r.allocation_date, fund_name: r.fund_name, amount: String(r.amount), description: r.description || "" })}
        toPayload={(v) => ({ ...v, amount: toAmount(v.amount) })}
        onCreate={api.allocations.create}
        onUpdate={api.allocations.update}
        onDelete={api.allocations.remove}
        onChanged={load}
        describe={(r) => `${r.fund_name} (${formatDate(r.allocation_date)})`}
      />
    </>
  );
}
