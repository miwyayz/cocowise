// Fungsi format & util kecil yang dipakai di banyak halaman.

export const cx = (...classes) => classes.filter(Boolean).join(" ");

export const formatNumber = (value, digits = 2) =>
  Number(value || 0).toLocaleString("id-ID", { maximumFractionDigits: digits });

export const formatRupiah = (value) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0
  }).format(Number(value || 0));

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

// Tanggal "YYYY-MM-DD" dibaca sebagai tanggal lokal (menghindari geser sehari akibat zona waktu).
export function parseDate(value) {
  if (!value) return null;
  const date = DATE_ONLY.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export const formatDate = (value) => {
  const date = parseDate(value);
  if (!date) return value ? String(value) : "-";
  return date.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
};

export const formatDateTime = (value) => {
  const date = parseDate(value);
  if (!date) return value ? String(value) : "-";
  return date.toLocaleString("id-ID", {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit"
  });
};

const pad = (n) => String(n).padStart(2, "0");

// Tanggal hari ini menurut zona waktu pengguna (toISOString memakai UTC dan bisa mundur sehari).
export function todayLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Nilai awal untuk <input type="datetime-local">.
export function nowLocalInput() {
  const d = new Date();
  return `${todayLocal()}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const statusTone = (status = "") => {
  const text = String(status).toLowerCase();
  if (/(complete|selesai|done|berhasil|online)/.test(text)) return "success";
  if (/(running|process|proses|progress|berjalan|pending)/.test(text)) return "warning";
  if (/(fail|gagal|error|offline|stopped|dihentikan)/.test(text)) return "danger";
  return "neutral";
};

export const SESSION_STATUS_LABEL = {
  running: "Berjalan",
  completed: "Selesai",
  stopped: "Dihentikan"
};
