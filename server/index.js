'use strict';

const express   = require('express');
const http      = require('http');
const WebSocket = require('ws');
const Database  = require('better-sqlite3');
const si        = require('systeminformation');
const axios     = require('axios');
const path      = require('path');
const cors      = require('cors');
const promClient = require('prom-client');

// ─── Configuración ──────────────────────────────────────────────────────────
const SERVER_ID  = process.env.SERVER_ID  || 'sensor1';
const SERVER_IP  = process.env.SERVER_IP  || '172.20.0.2';
const PEERS_ENV  = process.env.PEERS      || '';
const PORT       = parseInt(process.env.PORT || '3000', 10);

const ACCENT_COLORS = {
  sensor1: '#00bfff',
  sensor2: '#00ff88',
  sensor3: '#ffb300',
  sensor4: '#bb86fc',
};

// "sensor2:172.20.0.3,sensor3:172.20.0.4"  →  [{name, ip}, ...]
const peers = PEERS_ENV
  ? PEERS_ENV.split(',').filter(Boolean).map(p => {
      const [name, ip] = p.split(':');
      return { name: name.trim(), ip: ip.trim() };
    })
  : [];

// ─── Prometheus ─────────────────────────────────────────────────────────────
const register = new promClient.Registry();
promClient.collectDefaultMetrics({ register, prefix: 'sensor_grid_node_' });

const tempGauge = new promClient.Gauge({
  name: 'sensor_grid_temperature_celsius',
  help: 'Última lectura de temperatura (°C)',
  labelNames: ['server_id'],
  registers: [register],
});
const pressGauge = new promClient.Gauge({
  name: 'sensor_grid_pressure_hpa',
  help: 'Última lectura de presión atmosférica (hPa)',
  labelNames: ['server_id'],
  registers: [register],
});
const ingestCounter = new promClient.Counter({
  name: 'sensor_grid_readings_total',
  help: 'Total de lecturas ingestadas',
  labelNames: ['server_id', 'sensor_type'],
  registers: [register],
});
const wsClientsGauge = new promClient.Gauge({
  name: 'sensor_grid_ws_clients',
  help: 'Clientes WebSocket conectados',
  labelNames: ['server_id'],
  registers: [register],
});

// ─── SQLite ──────────────────────────────────────────────────────────────────
const db = new Database('/app/data/sensors.db');
db.pragma('journal_mode = WAL');
db.pragma('synchronous = NORMAL');
db.exec(`
  CREATE TABLE IF NOT EXISTS readings (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    sensor_type TEXT    NOT NULL,
    value       REAL    NOT NULL,
    unit        TEXT    NOT NULL,
    timestamp   TEXT    NOT NULL,
    date        TEXT    NOT NULL,
    hour        INTEGER NOT NULL,
    created_at  DATETIME DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_type_time ON readings (sensor_type, created_at DESC);
`);

// Limpieza horaria: mantener solo últimas 24 h
setInterval(() => {
  db.prepare("DELETE FROM readings WHERE created_at < datetime('now', '-24 hours')").run();
}, 60 * 60 * 1000);

// Prepared statements
const stmtInsert = db.prepare(`
  INSERT INTO readings (sensor_type, value, unit, timestamp, date, hour)
  VALUES (@sensor_type, @value, @unit, @timestamp, @date, @hour)
`);
const stmtHistory = db.prepare(`
  SELECT sensor_type, value, unit, timestamp, created_at
  FROM readings
  WHERE sensor_type = @type
    AND created_at > datetime('now', @ago)
  ORDER BY created_at ASC LIMIT @lim
`);
const stmtHistoryAll = db.prepare(`
  SELECT sensor_type, value, unit, timestamp, created_at
  FROM readings
  WHERE created_at > datetime('now', @ago)
  ORDER BY created_at ASC LIMIT @lim
`);
const stmtStats = db.prepare(`
  SELECT
    sensor_type,
    ROUND(MIN(value), 3) AS min,
    ROUND(MAX(value), 3) AS max,
    ROUND(AVG(value), 3) AS avg,
    COUNT(*)             AS count,
    unit
  FROM readings
  WHERE created_at > datetime('now', '-24 hours')
  GROUP BY sensor_type
`);

// ─── Express ─────────────────────────────────────────────────────────────────
const app = express();
app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '512kb' }));

// ─── HTTP + WebSocket ─────────────────────────────────────────────────────────
const server = http.createServer(app);
const wss    = new WebSocket.Server({ server, path: '/ws' });
const wsClients = new Set();
const latest    = {};   // cache últimas lecturas por tipo

wss.on('connection', (ws, req) => {
  wsClients.add(ws);
  wsClientsGauge.set({ server_id: SERVER_ID }, wsClients.size);
  console.log(`[${SERVER_ID}] WS+ ${req.socket.remoteAddress} (total=${wsClients.size})`);

  ws.send(JSON.stringify({
    type: 'init',
    data: {
      server_id: SERVER_ID,
      server_ip: SERVER_IP,
      accent:    ACCENT_COLORS[SERVER_ID] || '#00bfff',
      peers,
      sensors:   latest,
      uptime:    process.uptime(),
    },
  }));

  ws.on('close', () => {
    wsClients.delete(ws);
    wsClientsGauge.set({ server_id: SERVER_ID }, wsClients.size);
    console.log(`[${SERVER_ID}] WS- (total=${wsClients.size})`);
  });
  ws.on('error', () => { wsClients.delete(ws); });
});

function broadcast(type, data) {
  if (!wsClients.size) return;
  const msg = JSON.stringify({ type, data, ts: Date.now() });
  for (const ws of wsClients) {
    if (ws.readyState === WebSocket.OPEN) {
      try { ws.send(msg); } catch (_) {}
    }
  }
}

// ─── Rutas API ────────────────────────────────────────────────────────────────

// Salud / estado
app.get('/api/status', (req, res) => {
  res.json({
    server_id:  SERVER_ID,
    server_ip:  SERVER_IP,
    accent:     ACCENT_COLORS[SERVER_ID] || '#00bfff',
    peers,
    uptime:     process.uptime(),
    ws_clients: wsClients.size,
    timestamp:  new Date().toISOString(),
  });
});

// Últimas lecturas
app.get('/api/sensors', (req, res) => {
  res.json({ server_id: SERVER_ID, readings: latest });
});

// Histórico (hasta 24 h)
app.get('/api/sensors/history', (req, res) => {
  const hours = Math.min(parseInt(req.query.hours) || 24, 24);
  const lim   = Math.min(parseInt(req.query.limit) || 500, 2000);
  const ago   = `-${hours} hours`;
  const type  = req.query.type;
  const rows  = type
    ? stmtHistory.all({ type, ago, lim })
    : stmtHistoryAll.all({ ago, lim });
  res.json(rows);
});

// Estadísticas min/max/avg
app.get('/api/sensors/stats', (req, res) => {
  res.json(stmtStats.all());
});

// Métricas del sistema (CPU, RAM, disco, red, GPU)
app.get('/api/system', async (req, res) => {
  try {
    const [load, mem, fs, net, temp, gfx] = await Promise.all([
      si.currentLoad(),
      si.mem(),
      si.fsSize(),
      si.networkStats(),
      si.cpuTemperature().catch(() => ({ main: null, cores: [] })),
      si.graphics().catch(() => ({ controllers: [] })),
    ]);
    res.json({
      cpu: {
        currentLoad: load.currentLoad,
        avgLoad:     load.avgLoad,
        cpus:        load.cpus,
      },
      mem: {
        total:   mem.total,
        used:    mem.used,
        free:    mem.free,
        cached:  mem.cached,
        percent: Math.round((mem.used / mem.total) * 1000) / 10,
      },
      disk: fs.map(d => ({
        fs: d.fs, mount: d.mount, size: d.size,
        used: d.used, available: d.available, use: d.use,
      })),
      net: net.map(n => ({
        iface:    n.iface,
        rx_bytes: n.rx_bytes, tx_bytes: n.tx_bytes,
        rx_sec:   n.rx_sec,   tx_sec:   n.tx_sec,
      })),
      cpuTemp: { main: temp.main, cores: temp.cores },
      gpu: (gfx.controllers || []).map(g => ({
        model:         g.model,
        vendor:        g.vendor,
        vram:          g.vram,
        utilizationGpu: g.utilizationGpu,
        utilizationMem: g.utilizationMem,
        temperatureGpu: g.temperatureGpu,
        memoryUsed:    g.memoryUsed,
        memoryTotal:   g.memoryTotal,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Ping HTTP a los peers
app.get('/api/network/ping', async (req, res) => {
  const results = await Promise.all(peers.map(async peer => {
    const t0 = Date.now();
    try {
      await axios.get(`http://${peer.ip}:3000/api/status`, { timeout: 3000 });
      return { name: peer.name, ip: peer.ip, alive: true,  latency: Date.now() - t0 };
    } catch (e) {
      return { name: peer.name, ip: peer.ip, alive: false, latency: null, error: e.message };
    }
  }));
  res.json(results);
});

// Ingestión de lecturas (llamado por el agente Python)
app.post('/api/sensors/ingest', (req, res) => {
  const r = req.body;
  if (!r?.sensor_type || r.value == null) {
    return res.status(400).json({ error: 'Faltan sensor_type o value' });
  }
  try {
    stmtInsert.run(r);
    latest[r.sensor_type] = r;

    if (r.sensor_type === 'temperature') tempGauge.set({ server_id: SERVER_ID }, r.value);
    if (r.sensor_type === 'pressure')    pressGauge.set({ server_id: SERVER_ID }, r.value);
    ingestCounter.inc({ server_id: SERVER_ID, sensor_type: r.sensor_type });

    broadcast('sensor_update', { server_id: SERVER_ID, reading: r });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Proxy transparente hacia un peer
app.get('/api/peer/:peerName/*', async (req, res) => {
  const peer = peers.find(p => p.name === req.params.peerName);
  if (!peer) return res.status(404).json({ error: 'Peer no encontrado' });

  const sub = req.params[0] || '';
  const url = `http://${peer.ip}:3000/api/${sub}`;
  try {
    const resp = await axios.get(url, { timeout: 5000, params: req.query });
    res.json(resp.data);
  } catch (e) {
    res.status(502).json({ error: `Peer inalcanzable: ${e.message}`, peer: peer.name });
  }
});

// Endpoint Prometheus
app.get('/metrics', async (req, res) => {
  res.set('Content-Type', register.contentType);
  res.send(await register.metrics());
});

// Archivos estáticos React (después de las rutas API)
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1h', etag: true }));

// SPA fallback
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ─── Broadcast periódico de métricas del sistema ─────────────────────────────
setInterval(async () => {
  if (!wsClients.size) return;
  try {
    const [load, mem] = await Promise.all([si.currentLoad(), si.mem()]);
    broadcast('system_update', {
      cpu: { currentLoad: load.currentLoad, cpus: load.cpus, avgLoad: load.avgLoad },
      mem: {
        total: mem.total, used: mem.used, free: mem.free,
        percent: Math.round((mem.used / mem.total) * 1000) / 10,
      },
    });
  } catch (_) {}
}, 5000);

// ─── Inicio ──────────────────────────────────────────────────────────────────
server.listen(PORT, '0.0.0.0', () => {
  console.log(`
╔══════════════════════════════════════════════════╗
║  SENSOR-GRID  node : ${SERVER_ID.padEnd(26)}║
║  URL  :  http://0.0.0.0:${PORT}                      ║
║  WS   :  ws://0.0.0.0:${PORT}/ws                    ║
║  Prom :  http://0.0.0.0:${PORT}/metrics              ║
║  IP   :  ${SERVER_IP.padEnd(39)}║
║  Peers:  ${peers.map(p => p.name).join(', ').padEnd(39)}║
╚══════════════════════════════════════════════════╝`);
});

process.on('SIGTERM', () => { db.close(); process.exit(0); });
process.on('SIGINT',  () => { db.close(); process.exit(0); });
