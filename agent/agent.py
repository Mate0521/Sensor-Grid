#!/usr/bin/env python3
"""
Sensor Grid — Agente Python
===========================
Simula dos sensores físicos y envía lecturas JSON al servidor Node.js local
cada SENSOR_INTERVAL segundos (default: 5).

Sensores simulados
------------------
1. Temperatura (°C)
   Curva diurna solar:  T(t) = 22 + 8·sin(π·(t − 2) / 12)
   Mínimo ~06:00  →  Máximo ~14:00
   Iconos: ☀️ ≥28 °C  ·  ⛅ ≥18 °C  ·  🌙 <18 °C

2. Presión atmosférica (hPa)
   Oscilación semidiurna (período 12 h):
   P(t) = 1013.25 + 1.2·sin(2π·t/12) + 0.8·cos(2π·t/12)
   Picos aproximados: ~10:00 y ~22:00

Payload JSON enviado a POST /api/sensors/ingest
------------------------------------------------
{
  "sensor_type": "temperature" | "pressure",
  "value": float,
  "unit": "°C" | "hPa",
  "timestamp": "2026-05-11T14:32:05.123456",
  "date": "2026-05-11",
  "hour": 14
}
"""

import os
import sys
import time
import math
import random
import logging
import datetime

# py3-requests viene preinstalado en la imagen Alpine; fallback con pip
try:
    import requests
except ImportError:
    import subprocess
    subprocess.check_call(
        [sys.executable, '-m', 'pip', 'install',
         '--break-system-packages', '--quiet', 'requests']
    )
    import requests

# ─── Configuración ────────────────────────────────────────────────────────────
SERVER_ID  = os.environ.get('SERVER_ID',  'sensor1')
SERVER_URL = os.environ.get('SERVER_URL', 'http://localhost:3000')
INTERVAL   = float(os.environ.get('SENSOR_INTERVAL', '5'))

# ─── Logger ───────────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format=f'%(asctime)s [{SERVER_ID}][AGENT] %(message)s',
    datefmt='%H:%M:%S',
    stream=sys.stdout,
    force=True,
)
log = logging.getLogger(__name__)


# ─── Física de sensores ───────────────────────────────────────────────────────

def decimal_hour() -> float:
    """Hora actual como fracción decimal (0.0–24.0)."""
    n = datetime.datetime.now()
    return n.hour + n.minute / 60.0 + n.second / 3600.0


def temperature(t: float) -> float:
    """
    Curva diurna solar.
    Fórmula: T = T_base + A · sin(π · (t − t_offset) / half_period)
      T_base     = 22 °C  (temperatura media)
      A          = 8 °C   (semirango diurno)
      t_offset   = 2      (desplaza el mínimo a ~06:00)
      half_period = 12 h  (de mínimo a máximo)
    Rango: ~14 °C (06:00) … ~30 °C (14:00)
    """
    T = 22.0 + 8.0 * math.sin(math.pi * (t - 2.0) / 12.0)
    return round(T + random.gauss(0, 0.10), 2)


def temp_icon(v: float) -> str:
    if v >= 28.0: return '☀️'
    if v >= 18.0: return '⛅'
    return '🌙'


def pressure(t: float) -> float:
    """
    Oscilación semidiurna (período = 12 h).
    P = 1013.25 + 1.2·sin(2π·t/12) + 0.8·cos(2π·t/12)
    Picos en t ≈ 9.8 h y t ≈ 21.8 h  (~10:00 y ~22:00).
    """
    w = 2.0 * math.pi / 12.0
    P = 1013.25 + 1.2 * math.sin(w * t) + 0.8 * math.cos(w * t)
    return round(P + random.gauss(0, 0.06), 2)


# ─── Comunicación con el servidor ─────────────────────────────────────────────

def post_reading(sensor_type: str, value: float, unit: str) -> bool:
    now = datetime.datetime.now()
    payload = {
        'sensor_type': sensor_type,
        'value':       value,
        'unit':        unit,
        'timestamp':   now.isoformat(),
        'date':        now.strftime('%Y-%m-%d'),
        'hour':        now.hour,
    }
    try:
        r = requests.post(
            f'{SERVER_URL}/api/sensors/ingest',
            json=payload,
            timeout=4.0,
            headers={'Content-Type': 'application/json'},
        )
        r.raise_for_status()
        return True
    except requests.ConnectionError:
        log.warning(f'Servidor no disponible en {SERVER_URL}')
        return False
    except requests.Timeout:
        log.warning(f'Timeout enviando {sensor_type}')
        return False
    except Exception as exc:
        log.error(f'Error ingestando {sensor_type}: {exc}')
        return False


def wait_for_server(max_retries: int = 40, delay: float = 3.0) -> bool:
    """Espera hasta que el servidor Node.js responda en /api/status."""
    log.info(f'Esperando servidor en {SERVER_URL} ...')
    for i in range(max_retries):
        try:
            r = requests.get(f'{SERVER_URL}/api/status', timeout=3.0)
            if r.status_code == 200:
                log.info(f'Servidor listo tras {i + 1} intento(s)')
                return True
        except Exception:
            pass
        time.sleep(delay)
    log.error('El servidor no respondió a tiempo — saliendo')
    return False


# ─── Loop principal ───────────────────────────────────────────────────────────

def main() -> None:
    log.info(f'Agente iniciado  |  nodo={SERVER_ID}  |  intervalo={INTERVAL}s')

    if not wait_for_server():
        sys.exit(1)

    cycle = 0
    while True:
        cycle += 1
        t = decimal_hour()

        # ── Temperatura ─────────────────────────────────────────────────────
        temp_val = temperature(t)
        if post_reading('temperature', temp_val, '°C'):
            log.info(f'[{cycle:05d}]  temp = {temp_val:6.2f} °C  {temp_icon(temp_val)}')

        # ── Presión ─────────────────────────────────────────────────────────
        pres_val = pressure(t)
        if post_reading('pressure', pres_val, 'hPa'):
            log.info(f'[{cycle:05d}]  pres = {pres_val:9.2f} hPa')

        time.sleep(INTERVAL)


if __name__ == '__main__':
    main()
