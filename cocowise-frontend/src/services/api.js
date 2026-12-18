// Semua komunikasi dengan backend FastAPI ada di file ini.

export const API_BASE_URL = import.meta.env?.VITE_API_URL || "http://127.0.0.1:8000";

/* --------------------------------------------------
   ERROR
-------------------------------------------------- */

export class ApiError extends Error {
  constructor(message, { status = 0, fields = {} } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fields = fields; // { nama_field: "pesan" } dari validasi backend (422)
  }
}

// Terjemahan pesan validasi Pydantic ke bahasa yang mudah dipahami.
function translateValidation(item) {
  const { type, msg, ctx = {} } = item;
  switch (type) {
    case "missing": return "Wajib diisi.";
    case "string_too_short": return "Wajib diisi.";
    case "string_too_long": return `Maksimal ${ctx.max_length} karakter.`;
    case "greater_than": return `Harus lebih dari ${ctx.gt}.`;
    case "greater_than_equal": return `Tidak boleh kurang dari ${ctx.ge}.`;
    case "less_than_equal": return `Tidak boleh lebih dari ${ctx.le}.`;
    case "less_than": return `Harus kurang dari ${ctx.lt}.`;
    case "decimal_max_places": return `Maksimal ${ctx.decimal_places} angka di belakang koma.`;
    case "decimal_max_digits":
    case "decimal_whole_digits": return "Angka terlalu besar.";
    case "decimal_parsing":
    case "decimal_type":
    case "int_parsing":
    case "int_type":
    case "float_parsing": return "Harus berupa angka.";
    case "date_from_datetime_parsing":
    case "date_parsing":
    case "date_type":
    case "datetime_parsing":
    case "datetime_from_date_parsing": return "Format tanggal tidak valid.";
    case "literal_error": return "Pilihan tidak valid.";
    case "bool_parsing": return "Nilai tidak valid.";
    default: return msg || "Data tidak valid.";
  }
}

function parseError(status, body) {
  const detail = body?.detail;

  if (Array.isArray(detail)) {
    const fields = {};
    for (const item of detail) {
      const name = item.loc?.[item.loc.length - 1];
      if (typeof name === "string" && !fields[name]) fields[name] = translateValidation(item);
    }
    const first = Object.values(fields)[0];
    return new ApiError(first ? `Data belum valid: ${first}` : "Data yang dikirim tidak valid.", { status, fields });
  }

  if (typeof detail === "string") return new ApiError(detail, { status });

  if (status >= 500) return new ApiError("Terjadi kesalahan pada server. Coba lagi beberapa saat.", { status });
  return new ApiError(`Permintaan gagal (kode ${status}).`, { status });
}

/* --------------------------------------------------
   REQUEST UTAMA
-------------------------------------------------- */

async function request(path, { method = "GET", body, formData, signal } = {}) {
  const options = { method, signal };

  if (formData) {
    options.body = formData; // browser mengatur Content-Type multipart sendiri
  } else if (body !== undefined) {
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, options);
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new ApiError("Tidak dapat terhubung ke server. Pastikan backend FastAPI sedang berjalan.");
  }

  if (response.status === 204) return null;

  let data = null;
  try {
    data = await response.json();
  } catch {
    // body kosong / bukan JSON
  }

  if (!response.ok) throw parseError(response.status, data);
  return data;
}

// Pembuat endpoint CRUD standar: list, create, update (PUT), remove (DELETE).
const crud = (path) => ({
  list: (signal) => request(path, { signal }),
  create: (payload) => request(path, { method: "POST", body: payload }),
  update: (id, payload) => request(`${path}/${id}`, { method: "PUT", body: payload }),
  remove: (id) => request(`${path}/${id}`, { method: "DELETE" })
});

/* --------------------------------------------------
   CIRCULAR ECONOMY
-------------------------------------------------- */

export const waste = crud("/circular-economy/waste");
export const processing = crud("/circular-economy/processing");
export const products = crud("/circular-economy/products");
export const getDashboard = (signal) => request("/circular-economy/dashboard", { signal });

/* --------------------------------------------------
   SHARIA FINANCE
-------------------------------------------------- */

export const transactions = crud("/finance/transactions");
export const allocations = crud("/finance/allocations");
export const getFinanceSummary = (signal) => request("/finance/summary", { signal });

/* --------------------------------------------------
   IOT MONITORING
-------------------------------------------------- */

export const devices = crud("/iot/devices");

export const sessions = {
  ...crud("/iot/sessions"),
  // Mengubah status sesi (running → completed / stopped).
  setStatus: (id, status) => request(`/iot/sessions/${id}`, { method: "PATCH", body: { status } })
};

export const getIoTDashboard = (signal) => request("/iot/dashboard", { signal });

export const getIoTReadings = (sessionId = null, limit = 60, signal) => {
  const params = new URLSearchParams({ limit });
  if (sessionId !== null && sessionId !== undefined) params.set("session_id", sessionId);
  return request(`/iot/readings?${params}`, { signal });
};

/* --------------------------------------------------
   AI QUALITY SCANNER
-------------------------------------------------- */

export function predictQuality(file) {
  const formData = new FormData();
  formData.append("file", file);
  return request("/ai-quality/predict", { method: "POST", formData });
}
