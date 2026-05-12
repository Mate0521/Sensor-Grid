import React, { useState, useEffect, useRef, useCallback } from 'react';
import './index.css';
import Overview from './components/Overview';
import Sensors  from './components/Sensors';
import System   from './components/System';
import Network  from './components/Network';

// Paleta de acentos — exportada para uso en componentes hijos
export const ACCENTS = {
  sensor1: '#00bfff',
  sensor2: '#00ff88',
  sensor3: '#ffb300',
  sensor4: '#bb86fc',
};

const TABS = [
  { label: 'Vista general', icon: '◈' },
  { label: 'Sensores',      icon: '〜' },
  { label: 'Sistema',       icon: '⬡' },
  { label: 'Red',           icon: '◎' },
];

function fmtUptime(s) {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export default function App() {
  const [tab,       setTab]       = useState(0);
  const [info,      setInfo]      = useState(null);   // /api/status
  const [sensors,   setSensors]   = useState({});     // últimas lecturas
  const [sysData,   setSysData]   = useState(null);   // métricas sistema
  const [connected, setConnected] = useState(false);

  const wsRef        = useRef(null);
  const retryTimeout = useRef(null);
  const attempts     = useRef(0);

  // ── WebSocket con reconexión exponencial ──────────────────────────────────
  const connectWS = useCallback(() => {
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const ws    = new WebSocket(`${proto}://${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      attempts.current = 0;
      console.log('[WS] Conectado');
    };

    ws.onmessage = ({ data }) => {
      try {
        const msg = JSON.parse(data);
        switch (msg.type) {
          case 'init':
            setInfo(msg.data);
            if (msg.data.sensors) setSensors(msg.data.sensors);
            break;
          case 'sensor_update':
            setSensors(prev => ({
              ...prev,
              [msg.data.reading.sensor_type]: msg.data.reading,
            }));
            break;
          case 'system_update':
            setSysData(msg.data);
            break;
          default:
            break;
        }
      } catch (_) {}
    };

    ws.onclose = () => {
      setConnected(false);
      wsRef.current = null;
      // Backoff exponencial: 1s → 2s → 4s → … → 30s
      const delay = Math.min(1000 * Math.pow(2, attempts.current), 30_000);
      attempts.current += 1;
      console.log(`[WS] Reconectando en ${delay}ms (intento ${attempts.current})`);
      retryTimeout.current = setTimeout(connectWS, delay);
    };

    ws.onerror = () => ws.close();
  }, []);

  useEffect(() => {
    // Bootstrap desde REST mientras el WS conecta
    fetch('/api/status')
      .then(r => r.json())
      .then(setInfo)
      .catch(() => {});

    connectWS();

    return () => {
      clearTimeout(retryTimeout.current);
      wsRef.current?.close();
    };
  }, [connectWS]);

  const serverId = info?.server_id || 'sensor1';
  const accent   = ACCENTS[serverId] || '#00bfff';

  // Props compartidas para todos los tabs
  const shared = {
    info, sensors, sysData, accent, serverId, ACCENTS,
    peers: info?.peers || [],
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>

      {/* ── Header ─────────────────────────────────────────────────────── */}
      <header style={{
        background:   'var(--bg1)',
        borderBottom: `1px solid ${accent}44`,
        height:    54,
        display:   'flex',
        alignItems:'center',
        justifyContent: 'space-between',
        padding:   '0 20px',
        position:  'sticky',
        top: 0,
        zIndex: 200,
        flexShrink: 0,
      }}>
        {/* Logo + nodo */}
        <div style={{ display:'flex', alignItems:'center', gap: 10 }}>
          <span style={{
            width: 9, height: 9, borderRadius: '50%',
            background: accent, display: 'inline-block',
            boxShadow: `0 0 10px ${accent}`,
            animation: 'glow-pulse 2.5s ease-in-out infinite',
          }} />
          <span style={{
            fontFamily: 'var(--mono)', fontWeight: 700,
            fontSize: 14, color: accent, letterSpacing: '0.1em',
          }}>
            SENSOR-GRID
          </span>
          <span style={{
            fontFamily: 'var(--mono)', fontSize: 11,
            color: 'var(--text1)', letterSpacing: '0.06em',
          }}>
            // {serverId}
          </span>
          {info?.server_ip && (
            <span style={{
              fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--text2)',
            }}>
              {info.server_ip}
            </span>
          )}
        </div>

        {/* Estado + uptime */}
        <div style={{ display:'flex', alignItems:'center', gap: 16 }}>
          {info?.uptime != null && (
            <span style={{
              fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--text2)',
            }}>
              uptime {fmtUptime(info.uptime)}
            </span>
          )}
          <span style={{
            display:'flex', alignItems:'center', gap: 5,
            fontFamily: 'var(--mono)', fontSize: 11,
            color: connected ? 'var(--green)' : 'var(--red)',
          }}>
            <span style={{
              width: 6, height: 6, borderRadius: '50%',
              background: connected ? 'var(--green)' : 'var(--red)',
              animation: connected ? 'blink 2s ease-in-out infinite' : 'none',
            }} />
            {connected ? 'LIVE' : 'OFFLINE'}
          </span>
        </div>
      </header>

      {/* ── Barra de tabs ───────────────────────────────────────────────── */}
      <nav style={{
        background:   'var(--bg1)',
        borderBottom: '1px solid var(--border)',
        display:'flex', padding: '0 16px', gap: 2,
        flexShrink: 0,
      }}>
        {TABS.map((t, i) => (
          <button
            key={t.label}
            onClick={() => setTab(i)}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              padding: '11px 18px',
              borderBottom: `2px solid ${tab === i ? accent : 'transparent'}`,
              color:      tab === i ? accent : 'var(--text1)',
              fontFamily: 'var(--sans)',
              fontSize:   13,
              fontWeight: tab === i ? 600 : 400,
              transition: 'all 0.15s',
              display: 'flex', alignItems: 'center', gap: 6,
            }}
          >
            <span style={{ fontFamily: 'var(--mono)', fontSize: 12 }}>{t.icon}</span>
            {t.label}
          </button>
        ))}
      </nav>

      {/* ── Contenido ───────────────────────────────────────────────────── */}
      <main style={{
        flex: 1,
        padding: 20,
        maxWidth: 1440,
        width: '100%',
        margin: '0 auto',
        alignSelf: 'stretch',
      }}>
        {tab === 0 && <Overview {...shared} />}
        {tab === 1 && <Sensors  {...shared} />}
        {tab === 2 && <System   {...shared} />}
        {tab === 3 && <Network  {...shared} />}
      </main>
    </div>
  );
}
