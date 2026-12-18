"""COCOWISE IoT Sensor Simulator (v2).

Mekanisme asli dipertahankan: simulator mengirim pembacaan lewat
POST /iot/readings setiap INTERVAL detik, sama seperti perangkat sungguhan.

Perbaikan dibanding versi lama:
- Tidak mati saat backend belum/tidak aktif: mencoba lagi (exponential backoff).
- Menunggu sesi "running" alih-alih langsung berhenti.
- Kadar air awal & target diambil dari sesi (bukan angka 55 / 7,5 hardcoded).
- Pemanas memakai histeresis (sebelumnya `suhu < 60` hampir selalu True).
- Kelembapan udara bergerak berlawanan dengan suhu (lebih realistis).
- Saat kadar air mencapai target, sesi ditandai selesai (PATCH, best-effort).
- Opsi --speed untuk demo (mempercepat penurunan kadar air).
"""
import argparse
import json
import os
import random
import sys
import time
from datetime import datetime
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

DEFAULT_API_URL = os.getenv("COCOWISE_API_URL", "http://127.0.0.1:8000")
DEFAULT_INTERVAL = 10.0  # detik

TEMP_MIN, TEMP_MAX = 38.0, 60.0
HUM_MIN, HUM_MAX = 35.0, 80.0
HEATER_ON_BELOW = 48.0
HEATER_OFF_ABOVE = 55.0
FALLBACK_INITIAL_MOISTURE = 55.0
FALLBACK_TARGET_MOISTURE = 7.5
MAX_BACKOFF = 60.0


class ApiUnavailable(Exception):
    """Backend tidak dapat dijangkau (koneksi terputus / timeout)."""


class ApiError(Exception):
    """Backend menjawab dengan status error (4xx/5xx)."""

    def __init__(self, status, detail):
        super().__init__(f"HTTP {status}: {detail}")
        self.status = status
        self.detail = detail


def log(message):
    print(f"[{datetime.now().strftime('%H:%M:%S')}] {message}", flush=True)


def api_request(base_url, endpoint, method="GET", payload=None, timeout=10):
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    request = Request(
        f"{base_url}{endpoint}",
        data=data,
        headers={"Content-Type": "application/json"},
        method=method,
    )
    try:
        with urlopen(request, timeout=timeout) as response:
            return json.loads(response.read().decode("utf-8"))
    except HTTPError as error:  # harus sebelum URLError (subclass)
        try:
            detail = json.loads(error.read().decode("utf-8")).get("detail", error.reason)
        except Exception:
            detail = error.reason
        raise ApiError(error.code, detail) from error
    except (URLError, TimeoutError, ConnectionError, OSError) as error:
        raise ApiUnavailable(str(error)) from error


def with_retry(func, retry_base=1.0):
    """Ulangi `func` selama backend tidak terjangkau."""
    delay = retry_base
    while True:
        try:
            return func()
        except ApiUnavailable as error:
            log(f"Backend tidak terjangkau ({error}). Coba lagi dalam {delay:.0f} dtk...")
            time.sleep(delay)
            delay = min(delay * 2, MAX_BACKOFF)


def wait_for_session(base_url, session_id=None, poll=5.0):
    announced = False
    while True:
        sessions = with_retry(lambda: api_request(base_url, "/iot/sessions"))
        running = [
            s for s in sessions
            if s.get("status") == "running"
            and (session_id is None or s["id"] == session_id)
        ]
        if running:
            return running[0]
        if not announced:
            log("Belum ada sesi pengeringan berstatus 'running'. Menunggu...")
            announced = True
        time.sleep(poll)


def simulate_next(previous, session, speed=1.0, rng=random):
    """Hitung pembacaan sensor berikutnya dari pembacaan sebelumnya."""
    initial = session.get("initial_moisture")
    target = session.get("target_moisture")
    initial = float(initial) if initial is not None else FALLBACK_INITIAL_MOISTURE
    target = float(target) if target is not None else FALLBACK_TARGET_MOISTURE

    if previous:
        temperature = float(previous["temperature_c"])
        humidity = float(previous["humidity_percent"])
        m = previous.get("moisture_percent")
        moisture = float(m) if m is not None else initial
        heater = bool(previous.get("heater_on"))
    else:
        temperature, humidity, moisture, heater = 45.0, 65.0, initial, True

    # Histeresis pemanas
    if temperature < HEATER_ON_BELOW:
        heater = True
    elif temperature > HEATER_OFF_ABOVE:
        heater = False

    temperature += (0.6 if heater else -0.5) + rng.uniform(-0.4, 0.4)
    temperature = max(TEMP_MIN, min(TEMP_MAX, temperature))

    # Udara lebih panas -> lebih kering
    humidity_target = 95.0 - 0.9 * temperature
    humidity += 0.25 * (humidity_target - humidity) + rng.uniform(-1.0, 1.0)
    humidity = max(HUM_MIN, min(HUM_MAX, humidity))

    moisture -= rng.uniform(0.02, 0.05) * speed
    moisture = max(target, moisture)

    return {
        "temperature_c": round(temperature, 2),
        "humidity_percent": round(humidity, 2),
        "moisture_percent": round(moisture, 2),
        "fan_on": True,
        "heater_on": heater,
    }, target


def complete_session(base_url, session_id):
    try:
        api_request(base_url, f"/iot/sessions/{session_id}", "PATCH", {"status": "completed"})
        log("Sesi ditandai selesai.")
    except ApiError as error:
        log(f"Sesi belum bisa ditandai selesai ({error}). Tambahkan endpoint PATCH /iot/sessions/{{id}}.")


def run_session(base_url, session, interval, speed):
    session_id = session["id"]
    log(f"Batch {session.get('batch_code')} (sesi #{session_id}) - simulasi berjalan.")

    readings = with_retry(
        lambda: api_request(base_url, f"/iot/readings?session_id={session_id}&limit=1")
    )
    previous = readings[0] if readings else None

    while True:
        started = time.monotonic()
        sensor, target = simulate_next(previous, session, speed)
        payload = {
            "session_id": session_id,
            "measured_at": datetime.now().isoformat(timespec="milliseconds"),
            **sensor,
        }
        try:
            previous = with_retry(
                lambda: api_request(base_url, "/iot/readings", "POST", payload)
            )
        except ApiError as error:
            if error.status == 409:
                # Server sudah menyimpan pembacaan ini (mis. request diulang setelah timeout)
                previous = payload
            else:
                log(f"Pembacaan ditolak server: {error}")
                return "stopped"  # sesi dihentikan/dihapus dari luar

        log(
            f"Suhu {sensor['temperature_c']} C | RH {sensor['humidity_percent']}% | "
            f"Kadar air {sensor['moisture_percent']}% | "
            f"Pemanas {'ON' if sensor['heater_on'] else 'OFF'}"
        )

        if sensor["moisture_percent"] <= target:
            log(f"Kadar air mencapai target {target}%.")
            complete_session(base_url, session_id)
            return "completed"

        time.sleep(max(0.0, interval - (time.monotonic() - started)))


def main():
    parser = argparse.ArgumentParser(description="COCOWISE IoT sensor simulator")
    parser.add_argument("--api-url", default=DEFAULT_API_URL)
    parser.add_argument("--interval", type=float, default=DEFAULT_INTERVAL)
    parser.add_argument("--speed", type=float, default=1.0,
                        help="pengali laju penurunan kadar air (untuk demo)")
    parser.add_argument("--session-id", type=int, default=None)
    args = parser.parse_args()

    print("================================\n COCOWISE IoT SENSOR SIMULATOR\n================================")
    print(f"API: {args.api_url} | interval: {args.interval}s | speed: x{args.speed}")
    print("Tekan CTRL+C untuk menghentikan.\n--------------------------------")

    while True:
        session = wait_for_session(args.api_url, args.session_id)
        outcome = run_session(args.api_url, session, args.interval, args.speed)
        if outcome == "completed":
            return


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nSimulasi sensor dihentikan.")
        sys.exit(0)