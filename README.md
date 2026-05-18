# Sensor Grid — Guía de Uso

<p align="center">
  <img src="https://img.shields.io/badge/status-active-success" alt="Status">
  <img src="https://img.shields.io/badge/license-MIT-blue" alt="License">
  <img src="https://img.shields.io/badge/docker-compose-2496ED?logo=docker" alt="Docker">
  <img src="https://img.shields.io/badge/node-20-green?logo=node.js" alt="Node">
  <img src="https://img.shields.io/badge/react-18-61DAFB?logo=react" alt="React">
  <img src="https://img.shields.io/badge/python-3-yellow?logo=python" alt="Python">
  <img src="https://img.shields.io/badge/grafana-11-F46800?logo=grafana" alt="Grafana">
</p>

Stack de monitoreo IoT con 4 nodos sensor, panel React, base de datos SQLite,
WebSocket en tiempo real y observabilidad completa con Prometheus + Grafana.

---

## Tabla de contenidos

1. [Requisitos previos](#1-requisitos-previos)
2. [Levantar el proyecto](#2-levantar-el-proyecto)
3. [Mapa de URLs y puertos](#3-mapa-de-urls-y-puertos)
4. [Paneles React — Nodos Sensor](#4-paneles-react--nodos-sensor)
5. [Grafana — Por qué pide login y cómo usarlo](#5-grafana--por-qué-pide-login-y-cómo-usarlo)
6. [Prometheus — Qué es y cómo consultarlo](#6-prometheus--qué-es-y-cómo-consultarlo)
7. [Endpoints de la API REST](#7-endpoints-de-la-api-rest)
8. [Agente Python — Sensores simulados](#8-agente-python--sensores-simulados)
9. [Monitoreo adicional (cAdvisor, node-exporter)](#9-monitoreo-adicional-cadvisor-node-exporter)
10. [GPU NVIDIA (opcional)](#10-gpu-nvidia-opcional)
11. [Detener y limpiar el proyecto](#11-detener-y-limpiar-el-proyecto)
12. [Arquitectura técnica](#12-arquitectura-técnica)

---

## 1. Requisitos previos

| Requisito | Versión mínima | Verificar |
|---|---|---|
| Docker Desktop | 24.x | `docker --version` |
| Docker Compose | v2.x | `docker compose version` |
| RAM libre | 4 GB | — |
| Puertos libres | 3000–3004, 8090, 9090, 9100 | — |

> **Windows:** asegúrate de que Docker Desktop esté corriendo antes de ejecutar
> cualquier comando.

---

## 2. Levantar el proyecto

### Primera vez (build + start)

```bash
cd sensor-grid
docker compose up --build -d
```

Este comando:
- Compila la imagen multi-stage (Vite build React → Node.js + Python)
- Descarga las imágenes de Grafana, Prometheus, cAdvisor y node-exporter
- Crea la red bridge `172.20.0.0/24`
- Levanta los 8 contenedores en segundo plano

> La primera ejecución tarda 3–5 minutos por las descargas.

### Inicios posteriores (sin rebuild)

```bash
docker compose up -d
```

### Ver estado de todos los contenedores

```bash
docker compose ps
```

Salida esperada:

```
NAME            PORTS                    STATUS
sensor1         0.0.0.0:3001->3000/tcp   Up
sensor2         0.0.0.0:3002->3000/tcp   Up
sensor3         0.0.0.0:3003->3000/tcp   Up
sensor4         0.0.0.0:3004->3000/tcp   Up
grafana         0.0.0.0:3000->3000/tcp   Up
prometheus      0.0.0.0:9090->9090/tcp   Up
cadvisor        0.0.0.0:8090->8080/tcp   Up (healthy)
node-exporter   0.0.0.0:9100->9100/tcp   Up
```

### Ver logs en tiempo real

```bash
# Todos los servicios
docker compose logs -f

# Solo un nodo sensor
docker compose logs -f sensor1


# Solo el agente Python dentro de sensor1
docker logs sensor1 2>&1 | grep AGENT
```

---

## 3. Mapa de URLs y puertos

> **Importante:** `0.0.0.0` es la dirección de binding interna del servidor
> (significa "escucha en todas las interfaces"). **Nunca se escribe en el
> navegador.** Usa siempre `localhost` desde tu equipo.

```
┌─────────────────────────────────────────────────────────────────────┐
│  SERVICIO          URL EN EL NAVEGADOR            CREDENCIALES       │
├─────────────────────────────────────────────────────────────────────┤
│  sensor1 panel     http://localhost:3001          (ninguna)          │
│  sensor2 panel     http://localhost:3002          (ninguna)          │
│  sensor3 panel     http://localhost:3003          (ninguna)          │
│  sensor4 panel     http://localhost:3004          (ninguna)          │
├─────────────────────────────────────────────────────────────────────┤
│  Grafana           http://localhost:3000          admin / admin      │
│  Prometheus        http://localhost:9090          (ninguna)          │
│  cAdvisor          http://localhost:8090          (ninguna)          │
│  node-exporter     http://localhost:9100/metrics  (ninguna)          │
├─────────────────────────────────────────────────────────────────────┤
│  Métricas Prom.    http://localhost:3001/metrics  (ninguna)          │
│                    http://localhost:3002/metrics                     │
│                    http://localhost:3003/metrics                     │
│                    http://localhost:3004/metrics                     │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 4. Paneles React — Nodos Sensor

Cada nodo tiene su propio panel web accesible directamente. No requieren
ningún login.

### Acceder a un panel

Abre en tu navegador:

```
http://localhost:3001   ← sensor1 (acento cyan)
http://localhost:3002   ← sensor2 (acento verde)
http://localhost:3003   ← sensor3 (acento amber)
http://localhost:3004   ← sensor4 (acento purple)
```

### Tabs disponibles en cada panel

#### Tab 1 — Vista general
Muestra en tiempo real:
- **KPIs rápidos:** uptime del nodo, carga CPU, uso de RAM, peers conectados
- **Sensores en vivo:** temperatura actual (con ícono ☀️/⛅/🌙) y presión
  atmosférica. Los valores se actualizan cada 5 segundos vía WebSocket.
- **Tarjetas de peers:** estado online/offline de los otros 3 nodos, con link
  directo a sus paneles.

#### Tab 2 — Sensores
Muestra gráficos históricos de las últimas 24 horas:
- Gráfico de **temperatura** (curva diurna solar, pico ~14:00)
- Gráfico de **presión atmosférica** (oscilación semidiurna, picos ~10:00 y ~22:00)
- Estadísticas de cada sensor: **mínimo, promedio y máximo**
- Línea de referencia del promedio en cada gráfico
- Ícono animado sol/luna según la hora del día

#### Tab 3 — Sistema
Métricas del sistema operativo del contenedor en tiempo real:
- **CPU:** carga total y por núcleo (barras de progreso)
- **RAM:** uso, total, libre y caché
- **Disco:** uso por punto de montaje
- **Red I/O:** bytes enviados/recibidos por segundo
- **GPU NVIDIA** (si disponible): utilización, VRAM, temperatura

#### Tab 4 — Red
- **Tabla de ping en vivo:** latencia HTTP a los otros 3 nodos, actualizada
  cada 5 segundos. Muestra el estado ONLINE/OFFLINE con semáforo de color.
- **Links directos:** acceso rápido al panel de cada peer desde cualquier nodo.

### Indicador WebSocket (esquina superior derecha)

```
● LIVE     → conectado, datos en tiempo real
● OFFLINE  → reconectando (backoff exponencial automático: 1s, 2s, 4s... máx 30s)
```

---

## 5. Grafana — Por qué pide login y cómo usarlo

### ¿Por qué pide contraseña?

Grafana es una plataforma de dashboards profesional que **siempre requiere
autenticación** para proteger el acceso a los datos. Es el comportamiento
estándar de la herramienta, no una configuración especial de este proyecto.

### Credenciales

```
URL:       http://localhost:3000
Usuario:   admin
Password:  admin
```

Al entrar por primera vez Grafana puede sugerir cambiar la contraseña.
Puedes omitirlo con **"Skip"**.

### Cómo usar Grafana paso a paso

#### Paso 1 — Entrar al dashboard provisionado

Al hacer login, en el menú lateral izquierdo haz clic en:

```
☰ Menú  →  Dashboards  →  Browse  →  carpeta "Sensor Grid"
```

Verás el dashboard **"Sensor Grid — Overview"** que se provisiona
automáticamente. Ábrelo.

#### Paso 2 — Entender el dashboard

El dashboard contiene 8 paneles:

| Panel | Qué muestra |
|---|---|
| Temperatura — todos los nodos | Serie temporal de °C de los 4 sensores |
| Presión — todos los nodos | Serie temporal de hPa de los 4 sensores |
| CPU por contenedor (cAdvisor) | % CPU de cada contenedor Docker |
| Memoria por contenedor | Bytes de RAM por contenedor |
| CPU Host (node-exporter) | % CPU total del host físico |
| Memoria Host | % RAM usada del host físico |
| Total lecturas ingestadas | Contador de lecturas por nodo (prom-client) |
| Clientes WS activos | WebSocket clients conectados por nodo |

#### Paso 3 — Cambiar el rango de tiempo

En la esquina superior derecha del dashboard hay un selector de tiempo:

```
Last 1 hour  ▼    [Zoom out]  [Refresh: 10s]
```

- Haz clic en `Last 1 hour` para cambiar el rango (ej. Last 6 hours)
- El refresh automático está en **10 segundos**

#### Paso 4 — Explorar una métrica personalizada

1. Haz clic en **Explore** (ícono de brújula en el menú lateral)
2. Selecciona datasource `Prometheus`
3. En el campo de query escribe, por ejemplo:

```promql
sensor_grid_temperature_celsius
```

4. Haz clic en **Run query**

Otras métricas disponibles:

```promql
sensor_grid_pressure_hpa                        ← presión de todos los nodos
sensor_grid_readings_total                      ← lecturas acumuladas
sensor_grid_ws_clients                          ← clientes WebSocket activos
container_cpu_usage_seconds_total               ← CPU de contenedores (cAdvisor)
container_memory_usage_bytes                    ← RAM de contenedores (cAdvisor)
node_cpu_seconds_total                          ← CPU del host (node-exporter)
node_memory_MemAvailable_bytes                  ← RAM disponible del host
```

#### Paso 5 — Crear un panel nuevo

1. Haz clic en **Dashboards → New → New dashboard**
2. Haz clic en **Add visualization**
3. Selecciona el datasource `Prometheus`
4. Escribe tu query PromQL
5. Haz clic en **Save** (ícono de disco)

---

## 6. Prometheus — Qué es y cómo consultarlo

### ¿Qué es Prometheus?

Prometheus es una base de datos de series temporales especializada en
métricas de infraestructura. **No es un panel visual** — es el motor que
recolecta y almacena los datos numéricos que luego Grafana grafica.

Funciona haciendo "scraping": cada 15 segundos visita los endpoints
`/metrics` de cada servicio y guarda los valores.

### Acceder a la interfaz de Prometheus

```
http://localhost:9090
```

No requiere login. La interfaz es funcional pero austera — está diseñada
para consultas técnicas, no para uso diario.

### Cómo hacer una consulta básica

1. Abre `http://localhost:9090`
2. En el campo de búsqueda escribe una métrica, por ejemplo:

```
sensor_grid_temperature_celsius
```

3. Haz clic en **Execute**
4. Verás una tabla con el último valor de cada nodo sensor

#### Cambiar entre tabla y gráfico

Debajo del botón Execute hay dos tabs:
- **Table** → valores instantáneos actuales
- **Graph** → evolución temporal (útil para ver tendencias)

### Consultas PromQL útiles

```promql
# Temperatura actual de sensor1
sensor_grid_temperature_celsius{server_id="sensor1"}

# Comparar temperatura de los 4 nodos
sensor_grid_temperature_celsius

# Promedio de temperatura de todos los nodos
avg(sensor_grid_temperature_celsius)

# Nodos con temperatura mayor a 28°C (zona ☀️)
sensor_grid_temperature_celsius > 28

# Tasa de lecturas ingestadas por minuto
rate(sensor_grid_readings_total[1m])

# Uso de CPU de los contenedores sensor (cAdvisor)
rate(container_cpu_usage_seconds_total{name=~"sensor[1-4]"}[1m])

# RAM usada por cada contenedor sensor
container_memory_usage_bytes{name=~"sensor[1-4]"}

# CPU del host en porcentaje
100 - (avg(rate(node_cpu_seconds_total{mode="idle"}[1m])) * 100)
```

### Ver los targets que Prometheus scrapeó

1. Ve a `http://localhost:9090`
2. Haz clic en el menú **Status → Targets**
3. Verás todos los endpoints configurados con su estado:
   - `UP` (verde) → scraping exitoso
   - `DOWN` (rojo) → no se pudo conectar

Los targets configurados son:

```
prometheus       localhost:9090
cadvisor         cadvisor:8080
node-exporter    node-exporter:9100
sensor-grid-nodes  sensor1:3000, sensor2:3000, sensor3:3000, sensor4:3000
```

### ¿Qué diferencia hay entre Prometheus y Grafana?

```
Prometheus  →  recolecta y almacena métricas (base de datos)
Grafana     →  visualiza las métricas de Prometheus (dashboard)
```

Grafana **consulta** a Prometheus para obtener los datos. Sin Prometheus,
Grafana no tendría datos que mostrar.

---

## 7. Endpoints de la API REST

Cada nodo sensor expone una API REST completa. Reemplaza el puerto según
el nodo que quieras consultar (3001 = sensor1, 3002 = sensor2, etc.).

### Endpoints principales

#### `GET /api/status`
Estado general del nodo.

```bash
curl http://localhost:3001/api/status
```

```json
{
  "server_id": "sensor1",
  "server_ip": "172.20.0.2",
  "accent": "#00bfff",
  "peers": [
    {"name": "sensor2", "ip": "172.20.0.3"},
    {"name": "sensor3", "ip": "172.20.0.4"},
    {"name": "sensor4", "ip": "172.20.0.5"}
  ],
  "uptime": 342.5,
  "ws_clients": 1,
  "timestamp": "2026-05-12T07:00:00.000Z"
}
```

#### `GET /api/sensors`
Última lectura de cada sensor.

```bash
curl http://localhost:3001/api/sensors
```

```json
{
  "server_id": "sensor1",
  "readings": {
    "temperature": {
      "sensor_type": "temperature",
      "value": 29.71,
      "unit": "°C",
      "timestamp": "2026-05-12T07:00:07.474920",
      "date": "2026-05-12",
      "hour": 7
    },
    "pressure": {
      "sensor_type": "pressure",
      "value": 1012.00,
      "unit": "hPa",
      "timestamp": "2026-05-12T07:00:07.478400",
      "date": "2026-05-12",
      "hour": 7
    }
  }
}
```

#### `GET /api/sensors/history`
Histórico de las últimas 24 horas.

```bash
# Todos los sensores (máx 500 lecturas)
curl http://localhost:3001/api/sensors/history

# Solo temperatura
curl http://localhost:3001/api/sensors/history?type=temperature

# Últimas 6 horas, máximo 200 lecturas
curl "http://localhost:3001/api/sensors/history?hours=6&limit=200"
```

#### `GET /api/sensors/stats`
Estadísticas (mín, máx, promedio) de las últimas 24 horas.

```bash
curl http://localhost:3001/api/sensors/stats
```

```json
[
  {
    "sensor_type": "temperature",
    "min": 14.23,
    "max": 30.12,
    "avg": 22.45,
    "count": 1440,
    "unit": "°C"
  },
  {
    "sensor_type": "pressure",
    "min": 1011.80,
    "max": 1014.70,
    "avg": 1013.25,
    "count": 1440,
    "unit": "hPa"
  }
]
```

#### `GET /api/system`
Métricas del sistema operativo del contenedor.

```bash
curl http://localhost:3001/api/system
```

Devuelve: CPU (carga total y por núcleo), RAM, disco, red I/O, temperatura
CPU y GPUs NVIDIA detectadas.

#### `GET /api/network/ping`
Latencia HTTP a los 3 peers del nodo.

```bash
curl http://localhost:3001/api/network/ping
```

```json
[
  {"name": "sensor2", "ip": "172.20.0.3", "alive": true, "latency": 11},
  {"name": "sensor3", "ip": "172.20.0.4", "alive": true, "latency":  5},
  {"name": "sensor4", "ip": "172.20.0.5", "alive": true, "latency":  5}
]
```

#### `GET /api/peer/:nombre/...`
Proxy transparente hacia un peer. Permite consultar datos de otro nodo
desde cualquier nodo.

```bash
# Últimas lecturas de sensor3, consultadas desde sensor1
curl http://localhost:3001/api/peer/sensor3/sensors

# Historial de sensor2, consultado desde sensor4
curl http://localhost:3004/api/peer/sensor2/sensors/history

# Estado de sensor2, consultado desde sensor1
curl http://localhost:3001/api/peer/sensor2/status
```

#### `GET /metrics`
Endpoint Prometheus (prom-client). Consumido automáticamente por Prometheus
cada 15 segundos.

```bash
curl http://localhost:3001/metrics
```

---

## 8. Agente Python — Sensores simulados

El agente Python corre dentro de cada contenedor y simula dos sensores físicos.

### Temperatura — Curva diurna solar

```
T(t) = 22 + 8 · sin(π · (t − 2) / 12)

Mínimo:  ~06:00  →  14 °C  🌙
Máximo:  ~14:00  →  30 °C  ☀️
Ruido:   gaussiano σ = 0.10 °C
```

Los iconos del panel cambian automáticamente según el valor:
- ☀️ temperatura ≥ 28 °C
- ⛅ temperatura ≥ 18 °C
- 🌙 temperatura < 18 °C

### Presión atmosférica — Oscilación semidiurna

```
P(t) = 1013.25 + 1.2·sin(2π·t/12) + 0.8·cos(2π·t/12)

Período:     12 horas (dos ciclos por día)
Picos:       ~10:00 y ~22:00
Base:        1013.25 hPa
Ruido:       gaussiano σ = 0.06 hPa
```

### Frecuencia de envío

Cada **5 segundos** el agente envía dos lecturas (temperatura y presión)
mediante `POST /api/sensors/ingest` al servidor Node.js local.

### Ver logs del agente en tiempo real

```bash
docker logs -f sensor1 2>&1 | grep AGENT
```

Salida esperada:

```
07:00:07 [sensor1][AGENT] [00007]  temp =  29.71 °C  ☀️
07:00:07 [sensor1][AGENT] [00007]  pres =  1012.00 hPa
07:00:12 [sensor1][AGENT] [00008]  temp =  29.83 °C  ☀️
07:00:12 [sensor1][AGENT] [00008]  pres =  1011.94 hPa
```

---

## 9. Monitoreo adicional (cAdvisor, node-exporter)

### cAdvisor — Métricas de contenedores Docker

```
http://localhost:8090
```

No requiere login. cAdvisor recolecta métricas en tiempo real de todos los
contenedores Docker: CPU, memoria, red y disco de cada contenedor.

La interfaz web propia de cAdvisor muestra gráficos básicos. La información
más útil está en Prometheus/Grafana (cAdvisor expone sus métricas en
`cadvisor:8080/metrics`, que Prometheus scrapeó automáticamente).

### node-exporter — Métricas del host

```
http://localhost:9100/metrics
```

No tiene interfaz gráfica propia. Expone más de 800 métricas del sistema
operativo host en formato texto Prometheus. Solo es útil verlo directamente
para depuración; su uso normal es a través de Grafana.

Algunas métricas importantes que expone:

```
node_cpu_seconds_total          ← CPU total del host
node_memory_MemAvailable_bytes  ← RAM disponible
node_disk_io_time_seconds_total ← I/O de disco
node_network_receive_bytes_total← tráfico de red entrante
node_load1                      ← load average 1 minuto
node_filesystem_avail_bytes     ← espacio disponible en disco
```

---

## 10. GPU NVIDIA (opcional)

El perfil `gpu` incluye el exportador DCGM de NVIDIA. Solo funciona si el
host tiene GPU NVIDIA con drivers instalados.

### Activar el perfil GPU

```bash
docker compose --profile gpu up -d
```

Esto levanta el contenedor `dcgm-exporter` adicional en:
- Puerto: `9400`
- IP interna: `172.20.0.14`

Prometheus lo scrapeará automáticamente. Las métricas GPU aparecerán en
Grafana bajo el target `dcgm-exporter`.

Sin GPU NVIDIA, omite `--profile gpu` y el resto del stack funciona normal.

---

## 11. Detener y limpiar el proyecto

> **Nota:** Los datos de SQLite se almacenan en volúmenes Docker persistentes.
> Usa `docker compose down -v` para eliminarlos junto con los contenedores.

### Solo detener (conserva datos)

```bash
docker compose down
```

### Detener y eliminar volúmenes (borra histórico SQLite y datos Grafana)

```bash
docker compose down -v
```

### Reconstruir la imagen desde cero

```bash
docker compose down
docker compose up --build -d
```

### Eliminar imagen local

```bash
docker rmi sensor-grid:latest
```

---

## 12. Arquitectura técnica

### Red Docker

```
172.20.0.0/24  (bridge personalizada, NAT hacia internet)

sensor1        172.20.0.2
sensor2        172.20.0.3
sensor3        172.20.0.4
sensor4        172.20.0.5
prometheus     172.20.0.10
grafana        172.20.0.11
cadvisor       172.20.0.12
node-exporter  172.20.0.13
dcgm-exporter  172.20.0.14  (solo perfil gpu)
```

### Cada nodo sensor contiene 3 procesos (supervisord)

```
supervisord
  ├── node  index.js          → API REST + WebSocket + archivos React estáticos
  └── python3  agent/agent.py → Simulación de sensores (envía cada 5s)
```

### Dockerfile multi-stage

```
Stage 1 (node:20-alpine)     Stage 2 (node:20-alpine)
─────────────────────────    ───────────────────────────────────────
npm install (Vite)           apk: python3, supervisor, build-base
vite build                   npm install (Express, SQLite, ws...)
→ /build/build/              COPY build/ → /app/public/
                             COPY agent/ → /app/agent/
                             CMD: supervisord
```

### Flujo de datos

```
Python agent  ──POST /api/sensors/ingest──►  Node.js server
                                                 │
                                         SQLite (24h history)
                                                 │
                                         WebSocket broadcast
                                                 │
                                         React panel (tiempo real)

Prometheus  ──scrape /metrics──►  Node.js (prom-client)
Prometheus  ──scrape :8080──────►  cAdvisor
Prometheus  ──scrape :9100──────►  node-exporter
Grafana     ──PromQL query──────►  Prometheus  ──►  Dashboard
```

### Variables de entorno por contenedor

| Variable | Ejemplo | Descripción |
|---|---|---|
| `SERVER_ID` | `sensor1` | Identificador único del nodo |
| `SERVER_IP` | `172.20.0.2` | IP estática en la red Docker |
| `PEERS` | `sensor2:172.20.0.3,...` | Lista de peers (nombre:ip) |

Los 4 contenedores usan la **misma imagen** `sensor-grid:latest`.
Solo las variables de entorno los diferencian.

---


