import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as api from "../services/api";
import CrudSection, { DataTable } from "../components/CrudSection";
import { EmptyState, ErrorPanel, InfoRow, LoadingSkeleton, Notice, PageHeading, Panel, StatCard, StatusBadge } from "../components/common";
import Icon from "../components/Icon";
import LineChart from "../components/LineChart";
import { cx, formatDateTime, formatNumber, nowLocalInput, SESSION_STATUS_LABEL, statusTone } from "../lib/format";

// Simulator mengirim data tiap 10 detik; halaman memeriksa server tiap 5 detik
// sehingga nilai terbaru tampil tanpa refresh manual.
const POLL_MS = 5000;
const CHART_POINTS = 60;

const fmtSensor = (value, suffix = "") =>
  value === null || value === undefined ? "--" : `${formatNumber(value, 1)}${suffix}`;

const fmtClock = (value) => (value ? new Date(value).toLocaleTimeString("id-ID") : "-");

const onOff = (value) => (value === true ? "aktif" : value === false ? "mati" : "—");

export default function DashboardPage() {
  const [dashboard, setDashboard] = useState(null);
  const [devices, setDevices] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [readings, setReadings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdate, setLastUpdate] = useState(null);
  const inFlight = useRef(false);

  const load = useCallback(async () => {
    if (inFlight.current) return; // jangan menumpuk request bila server lambat
    inFlight.current = true;

    try {
      const [dash, deviceList, sessionList] = await Promise.all([
        api.getIoTDashboard(),
        api.devices.list(),
        api.sessions.list()
      ]);

      // Fokus pada sesi yang sedang berjalan; bila tidak ada, sesi terbaru.
      const focus = sessionList.find((s) => s.status === "running") ?? sessionList[0] ?? null;
      const readingList = await api.getIoTReadings(focus?.id ?? null, CHART_POINTS);

      setDashboard(dash);
      setDevices(deviceList);
      setSessions(sessionList);
      setReadings(readingList);
      setLastUpdate(new Date());
      setError("");
    } catch (err) {
      // Data terakhir tetap ditampilkan; hanya status koneksi yang berubah.
      setError(err.message || "Gagal mengambil data monitoring IoT.");
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = window.setInterval(() => {
      if (!document.hidden) load(); // hemat request saat tab tidak dilihat
    }, POLL_MS);
    const onVisible = () => !document.hidden && load();
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  const activeSession = sessions.find((s) => s.status === "running") ?? null;
  const focusSession = activeSession ?? sessions[0] ?? null;
  const mainDevice =
    devices.find((d) => d.id === focusSession?.device_id) ?? devices.find((d) => d.is_active) ?? devices[0] ?? null;

  const latest = readings[0] ?? dashboard?.latest_reading ?? null;
  const deviceOnline = mainDevice?.status === "online";
  const waitingFirstData = Boolean(activeSession) && mainDevice?.seconds_since_seen == null;
  const stale = Boolean(activeSession) && !deviceOnline && !waitingFirstData;

  const chartData = useMemo(
    () =>
      [...readings].reverse().map((r) => ({
        time: new Date(r.measured_at).getTime(),
        temperature: r.temperature_c,
        humidity: r.humidity_percent,
        moisture: r.moisture_percent
      })),
    [readings]
  );

  const initial = Number(focusSession?.initial_moisture ?? 0);
  const target = focusSession?.target_moisture != null ? Number(focusSession.target_moisture) : null;
  const scaleMax = Math.max(20, Math.ceil(initial / 5) * 5);
  const moisture = latest?.moisture_percent;
  const gaugeWidth = Math.min(100, Math.max(0, (Number(moisture || 0) / scaleMax) * 100));

  const activeDevices = devices.filter((d) => d.is_active);

  if (loading) return <LoadingSkeleton label="Memuat data monitoring IoT…" />;

  if (error && !dashboard) {
    return <ErrorPanel title="Gagal mengambil data IoT" message={error} onRetry={() => { setLoading(true); load(); }} />;
  }

  const statusText = !activeSession
    ? "Tidak ada sesi pengeringan aktif"
    : waitingFirstData
      ? "Sesi berjalan · menunggu data sensor pertama"
      : deviceOnline
        ? "Sesi berjalan · perangkat online"
        : "Sesi berjalan · perangkat offline";

  return (
    <>
      <PageHeading
        title="Dashboard & IoT Monitoring"
        description="Pantau kondisi pengering dan proses pengeringan biji kakao secara langsung."
        action={
          <button type="button" className="primary-button with-icon" onClick={load}>
            <Icon name="refresh" size={16} /> Muat ulang
          </button>
        }
      />

      {error && (
        <Notice tone="danger">
          Koneksi ke server terputus: {error} Data di bawah adalah data terakhir yang berhasil dimuat
          {lastUpdate ? ` (${fmtClock(lastUpdate)})` : ""}. Aplikasi akan mencoba lagi otomatis.
        </Notice>
      )}

      {stale && !error && (
        <Notice tone="danger">
          Tidak ada data sensor masuk selama {mainDevice.seconds_since_seen} detik. Simulator atau perangkat mungkin
          berhenti. Jalankan kembali <code>python simulate_iot.py</code> di folder backend.
        </Notice>
      )}

      <div className="data-label live-label">
        <span className={cx("live-dot", !error && "on")} />
        {error ? "Tidak terhubung" : "Pembaruan otomatis tiap 5 detik"}
        {lastUpdate && !error ? ` · terakhir ${fmtClock(lastUpdate)}` : ""}
        {" · Sumber data: "}
        {latest?.data_source || "IoT"}
      </div>

      <section className="hero-card">
        <div className="hero-info">
          <div className="hero-status">
            <span className={cx("online-dot", !deviceOnline && "off")} />
            {statusText}
          </div>
          <h3>{mainDevice?.device_name || "Belum ada perangkat"}</h3>
          <p>{mainDevice?.location || (mainDevice ? "Lokasi belum diisi" : "Tambahkan perangkat pengering di bagian bawah halaman.")}</p>

          <div className="hero-chips">
            <span className="chip"><Icon name="fan" size={16} /> Kipas {onOff(latest?.fan_on)}</span>
            <span className="chip"><Icon name="flame" size={16} /> Pemanas {onOff(latest?.heater_on)}</span>
            {focusSession && <span className="chip"><Icon name="package" size={16} /> Batch {focusSession.batch_code}</span>}
          </div>
        </div>

        <div className="hero-gauge">
          <div className="gauge-head">
            <span>Kadar air saat ini</span>
            <strong>{fmtSensor(moisture, "%")}</strong>
          </div>

          <div className="gauge-track">
            <div className="gauge-fill" style={{ width: `${gaugeWidth}%` }} />
            {target !== null && <div className="gauge-target" style={{ left: `${Math.min(99, (target / scaleMax) * 100)}%`, width: "1.2%" }} />}
          </div>

          <div className="gauge-scale">
            <span>0%</span>
            {target !== null && (
              <span className="gauge-target-label" style={{ left: `${(target / scaleMax) * 100}%` }}>
                Target {formatNumber(target)}%
              </span>
            )}
            <span>{scaleMax}%</span>
          </div>
        </div>
      </section>

      <section className="stats-grid">
        <StatCard icon="thermo" tone="pod" title="Suhu Pengering" value={fmtSensor(latest?.temperature_c)} unit={latest ? "°C" : ""} note={latest ? `Diukur ${fmtClock(latest.measured_at)}` : "Belum ada pembacaan"} />
        <StatCard icon="droplet" tone="leaf" title="Kelembapan Udara" value={fmtSensor(latest?.humidity_percent)} unit={latest ? "%" : ""} note={latest ? `Diukur ${fmtClock(latest.measured_at)}` : "Belum ada pembacaan"} />
        <StatCard icon="leaf" tone="cacao" title="Kadar Air Biji" value={fmtSensor(moisture)} unit={moisture != null ? "%" : ""} note={target !== null ? `Target ${formatNumber(target)}%` : "Belum ada target"} />
        <StatCard icon="wifi" tone={deviceOnline ? "leaf" : "danger"} title="Perangkat Online" value={`${dashboard?.online_devices ?? 0}/${dashboard?.total_devices ?? devices.length}`} note={`${dashboard?.active_sessions ?? 0} sesi berjalan`} />
      </section>

      <section className="chart-grid">
        <LineChart
          title={`Suhu pengering${focusSession ? ` · ${focusSession.batch_code}` : ""}`}
          unit="°C"
          series={[{ key: "temperature", label: "Suhu", color: "#c2791a" }]}
          data={chartData}
          emptyText="Grafik muncul setelah simulator mengirim data sensor."
        />
        <LineChart
          title="Kelembapan udara"
          unit="%"
          series={[{ key: "humidity", label: "Kelembapan", color: "#2a7aa8" }]}
          data={chartData}
          emptyText="Grafik muncul setelah simulator mengirim data sensor."
        />
        <div className="chart-wide">
          <LineChart
            title="Kadar air biji (menurun menuju target)"
            unit="%"
            series={[{ key: "moisture", label: "Kadar air", color: "#2f7d57" }]}
            data={chartData}
            referenceLine={target !== null ? { value: target, label: `Target ${formatNumber(target)}%` } : null}
            emptyText="Grafik muncul setelah simulator mengirim data sensor."
          />
        </div>
      </section>

      <section className="content-grid">
        <Panel title="Status Perangkat IoT">
          <InfoRow label="Nama perangkat" value={mainDevice?.device_name || "-"} />
          <InfoRow label="Kode perangkat" value={mainDevice?.device_code || "-"} />
          <InfoRow label="Lokasi" value={mainDevice?.location || "-"} />
          <InfoRow
            label="Koneksi"
            value={
              <StatusBadge tone={deviceOnline ? "success" : "danger"}>
                {deviceOnline ? "Online" : "Offline"}
              </StatusBadge>
            }
          />
          <InfoRow
            label="Data terakhir masuk"
            value={mainDevice?.last_seen ? `${formatDateTime(mainDevice.last_seen)} (${mainDevice.seconds_since_seen} dtk lalu)` : "Belum pernah"}
          />
        </Panel>

        <Panel title="Informasi Sesi Pengeringan">
          <InfoRow label="Kode batch" value={focusSession?.batch_code || "-"} />
          <InfoRow
            label="Status sesi"
            value={
              <StatusBadge tone={statusTone(focusSession?.status)}>
                {focusSession ? SESSION_STATUS_LABEL[focusSession.status] || focusSession.status : "Tidak ada sesi"}
              </StatusBadge>
            }
          />
          <InfoRow label="Kadar air awal" value={focusSession?.initial_moisture != null ? `${formatNumber(focusSession.initial_moisture)}%` : "-"} />
          <InfoRow label="Target kadar air" value={target !== null ? `${formatNumber(target)}%` : "-"} />
          <InfoRow label="Mulai" value={focusSession ? formatDateTime(focusSession.start_time) : "-"} />
        </Panel>
      </section>

      <Panel title="Riwayat Pembacaan Sensor" subtitle={`Menampilkan hingga ${CHART_POINTS} pembacaan terbaru dari sesi yang dipantau.`}>
        {readings.length === 0 ? (
          <EmptyState icon="thermo" text="Belum ada pembacaan sensor. Mulai sesi pengeringan lalu jalankan simulate_iot.py." />
        ) : (
          <DataTable
            searchable={false}
            rows={readings}
            columns={[
              { label: "Waktu", value: (r) => formatDateTime(r.measured_at) },
              { label: "Suhu", align: "right", value: (r) => fmtSensor(r.temperature_c, " °C") },
              { label: "Kelembapan", align: "right", value: (r) => fmtSensor(r.humidity_percent, "%") },
              { label: "Kadar air", align: "right", value: (r) => fmtSensor(r.moisture_percent, "%") },
              { label: "Kipas", value: (r) => (r.fan_on ? "Aktif" : "Mati") },
              { label: "Pemanas", value: (r) => (r.heater_on ? "Aktif" : "Mati") }
            ]}
          />
        )}
      </Panel>

      <CrudSection
        title="Sesi Pengeringan"
        noun="sesi pengeringan"
        addLabel="Mulai sesi"
        addDisabledReason={activeDevices.length === 0 ? "Tambahkan perangkat aktif terlebih dahulu." : undefined}
        rows={sessions}
        columns={[
          { label: "Kode batch", value: (r) => r.batch_code },
          { label: "Perangkat", value: (r) => devices.find((d) => d.id === r.device_id)?.device_name || `#${r.device_id}` },
          { label: "Mulai", value: (r) => formatDateTime(r.start_time) },
          { label: "Selesai", value: (r) => (r.end_time ? formatDateTime(r.end_time) : "-") },
          { label: "Kadar air awal", align: "right", value: (r) => (r.initial_moisture != null ? `${formatNumber(r.initial_moisture)}%` : "-") },
          { label: "Target", align: "right", value: (r) => (r.target_moisture != null ? `${formatNumber(r.target_moisture)}%` : "-") },
          { label: "Status", value: (r) => SESSION_STATUS_LABEL[r.status] || r.status, render: (r) => <StatusBadge tone={statusTone(r.status)}>{SESSION_STATUS_LABEL[r.status] || r.status}</StatusBadge> }
        ]}
        fields={[
          { name: "device_id", label: "Perangkat", type: "select", required: true, wide: true, options: () => activeDevices.map((d) => ({ value: String(d.id), label: `${d.device_name} (${d.device_code})` })) },
          { name: "batch_code", label: "Kode batch", required: true, maxLength: 50, placeholder: "Contoh: BATCH-2026-12-001", hint: "Harus unik." },
          { name: "start_time", label: "Waktu mulai", type: "datetime-local", required: true },
          { name: "initial_moisture", label: "Kadar air awal (%)", type: "number", min: 0, max: 100, hint: "Opsional. Simulator memakai nilai ini sebagai titik awal." },
          { name: "target_moisture", label: "Target kadar air (%)", type: "number", required: true, gt: 0, max: 100, hint: "Standar biji kakao kering ± 7–7,5%." },
          { name: "notes", label: "Catatan", type: "textarea", wide: true, maxLength: 2000 }
        ]}
        initialValues={() => ({ device_id: activeDevices[0] ? String(activeDevices[0].id) : "", batch_code: "", start_time: nowLocalInput(), initial_moisture: "55", target_moisture: "7.5", notes: "" })}
        validate={(v) =>
          v.initial_moisture !== "" && Number(v.target_moisture) >= Number(v.initial_moisture)
            ? { target_moisture: "Target harus lebih rendah daripada kadar air awal." }
            : {}
        }
        toPayload={(v) => ({
          device_id: Number(v.device_id),
          batch_code: v.batch_code,
          start_time: v.start_time.length === 16 ? `${v.start_time}:00` : v.start_time,
          initial_moisture: v.initial_moisture === "" ? null : String(v.initial_moisture).replace(",", "."),
          target_moisture: String(v.target_moisture).replace(",", "."),
          notes: v.notes
        })}
        onCreate={api.sessions.create}
        onDelete={api.sessions.remove}
        onChanged={load}
        describe={(r) => r.batch_code}
        deleteWarning="Seluruh pembacaan sensor milik sesi ini ikut terhapus."
        extraActions={[
          {
            label: "Hentikan sesi",
            icon: "stop",
            show: (r) => r.status === "running",
            confirm: {
              title: "Hentikan sesi pengeringan?",
              message: (r) => <>Sesi <strong>{r.batch_code}</strong> akan ditandai dihentikan dan tidak menerima data sensor lagi.</>,
              confirmLabel: "Hentikan"
            },
            run: (r) => api.sessions.setStatus(r.id, "stopped"),
            success: "Sesi pengeringan dihentikan."
          }
        ]}
      />

      <CrudSection
        title="Perangkat Pengering"
        noun="perangkat"
        addLabel="Tambah perangkat"
        rows={devices}
        columns={[
          { label: "Kode", value: (r) => r.device_code },
          { label: "Nama", value: (r) => r.device_name },
          { label: "Lokasi", value: (r) => r.location || "-" },
          {
            label: "Status",
            value: (r) => (!r.is_active ? "Nonaktif" : r.status === "online" ? "Online" : "Offline"),
            render: (r) => (
              <StatusBadge tone={!r.is_active ? "neutral" : r.status === "online" ? "success" : "danger"}>
                {!r.is_active ? "Nonaktif" : r.status === "online" ? "Online" : "Offline"}
              </StatusBadge>
            )
          },
          { label: "Terakhir terlihat", value: (r) => (r.last_seen ? formatDateTime(r.last_seen) : "Belum pernah") }
        ]}
        fields={[
          { name: "device_code", label: "Kode perangkat", required: true, maxLength: 50, placeholder: "Contoh: DRYER-001", hint: "Harus unik." },
          { name: "device_name", label: "Nama perangkat", required: true, maxLength: 100, placeholder: "Contoh: Solar Dryer COCOWISE" },
          { name: "location", label: "Lokasi", wide: true, maxLength: 150, placeholder: "Contoh: Rumah pengering Desa Sukamaju" },
          { name: "is_active", label: "Status", type: "select", only: "edit", required: true, options: () => [{ value: "true", label: "Aktif" }, { value: "false", label: "Nonaktif" }] }
        ]}
        initialValues={() => ({ device_code: "", device_name: "", location: "", is_active: "true" })}
        toValues={(r) => ({ device_code: r.device_code, device_name: r.device_name, location: r.location || "", is_active: String(r.is_active) })}
        toPayload={(v) => ({ device_code: v.device_code, device_name: v.device_name, location: v.location, is_active: v.is_active !== "false" })}
        onCreate={api.devices.create}
        onUpdate={api.devices.update}
        onDelete={api.devices.remove}
        onChanged={load}
        describe={(r) => `${r.device_name} (${r.device_code})`}
        deleteWarning="Penghapusan ditolak bila perangkat masih memiliki sesi pengeringan."
      />
    </>
  );
}
