import React, { useState, useEffect } from 'react';
import { ACCENTS } from '../App';

// ── Helpers ──────────────────────────────────────────────────────────────────
function fmtUptime(s) {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

// ── KPI Card ─────────────────────────────────────────────────────────────────
function KpiCard({ label, value, unit, accent, icon }) {
  return (
    <div style={{
      background: 'var(--bgcard)', borderRadius: 8,
      border: `1px solid ${accent}2e`, padding: '14px 18px',
      transition: 'border-color 0.2s',
    }}>
      <div style={{
        fontFamily: 'var(--mono)', fontSize: 10,
        letterSpacing: '0.1em', color: 'var(--text2)',
        textTransform: 'uppercase', marginBottom: 8,
      }}>
        {icon}  {label}
      </div>
      <div style={{
        fontFamily: 'var(--mono)', fontSize: 26,
        fontWeight: 700, color: accent, lineHeight: 1,
      }}>
        {value ?? '—'}
        {unit && (
          <span style={{ fontSize: 11, fontWeight: 400, marginLeft: 5, color: 'var(--text1)' }}>
            {unit}
          </span>
        )}
      </div>
    </div>
  );
}

// ── Sensor Box ───────────────────────────────────────────────────────────────
function SensorBox({ type, reading, accent }) {
  const icon =
    type === 'temperature' && reading
      ? reading.value >= 28 ? '☀️' : reading.value >= 18 ? '⛅' : '🌙'
      : type === 'pressure' ? '🌡' : '—';

  return (
    <div style={{
      background: 'var(--bgcard)', borderRadius: 8,
      border: `1px solid ${accent}38`, padding: '18px 22px',
      display: 'flex', flexDirection: 'column', gap: 6,
    }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
        <span style={{
          fontFamily: 'var(--mono)', fontSize: 10,
          letterSpacing: '0.1em', color: 'var(--text2)',
          textTransform: 'uppercase',
        }}>
          {type}
        </span>
        <span style={{ fontSize: 24 }}>{icon}</span>
      </div>

      <div style={{
        fontFamily: 'var(--mono)', fontSize: 36,
        fontWeight: 700, lineHeight: 1,
        color: reading ? accent : 'var(--text2)',
      }}>
        {reading?.value ?? '—'}
        <span style={{ fontSize: 13, fontWeight: 400, marginLeft: 5, color: 'var(--text1)' }}>
          {reading?.unit ?? ''}
        </span>
      </div>

      {reading?.timestamp && (
        <span style={{ fontFamily:'var(--mono)', fontSize: 10, color:'var(--text2)' }}>
          {new Date(reading.timestamp).toLocaleTimeString()}
        </span>
      )}
    </div>
  );
}

// ── Peer Tile ─────────────────────────────────────────────────────────────────
function PeerTile({ peer }) {
  const [data, setData]   = useState(null);
  const [error, setError] = useState(false);
  const pa      = ACCENTS[peer.name] || '#888';
  const peerNum = parseInt(peer.name.replace('sensor', '')) || 1;
  const port    = 3000 + peerNum;

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch(`/api/peer/${peer.name}/status`, { signal: AbortSignal.timeout(4000) })
        .then(r => r.json())
        .then(d => { if (alive) { setData(d); setError(false); } })
        .catch(() => { if (alive) { setData(null); setError(true); } });

    load();
    const id = setInterval(load, 10_000);
    return () => { alive = false; clearInterval(id); };
  }, [peer.name]);

  const online = data && !error && !data.error;

  return (
    <div style={{
      background: 'var(--bgcard)', borderRadius: 8,
      border: `1px solid ${online ? pa + '44' : 'var(--borderfaint)'}`,
      padding: '14px 18px', transition: 'border-color 0.3s',
    }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom: 8 }}>
        <div style={{ display:'flex', alignItems:'center', gap: 8 }}>
          <span style={{
            width: 7, height: 7, borderRadius: '50%',
            background: online ? pa : '#333',
            boxShadow:  online ? `0 0 8px ${pa}` : 'none',
            display: 'inline-block',
          }} />
          <span style={{
            fontFamily: 'var(--mono)', fontSize: 12, fontWeight: 600,
            color: online ? pa : 'var(--text2)',
          }}>
            {peer.name}
          </span>
        </div>
        <a
          href={`http://${window.location.hostname}:${port}`}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            fontFamily: 'var(--mono)', fontSize: 10,
            color: pa, textDecoration: 'none', opacity: 0.75,
          }}
        >
          ↗ Panel
        </a>
      </div>

      <div style={{ fontFamily:'var(--mono)', fontSize: 10, color:'var(--text2)' }}>
        {peer.ip}
        {online && ` · up ${fmtUptime(data.uptime)}`}
        {!online && ' · offline'}
      </div>

      {online && data.sensors && (
        <div style={{
          marginTop: 8, display: 'flex', gap: 12,
          fontFamily: 'var(--mono)', fontSize: 11,
        }}>
          {data.sensors.temperature && (
            <span style={{ color: pa }}>
              {data.sensors.temperature.value} °C
            </span>
          )}
          {data.sensors.pressure && (
            <span style={{ color: 'var(--text1)' }}>
              {data.sensors.pressure.value} hPa
            </span>
          )}
        </div>
      )}
    </div>
  );
}

// ── Sección header ────────────────────────────────────────────────────────────
function SecHeader({ label }) {
  return (
    <div style={{
      fontFamily: 'var(--mono)', fontSize: 10,
      letterSpacing: '0.12em', color: 'var(--text2)',
      textTransform: 'uppercase', marginBottom: 10, marginTop: 6,
    }}>
      {label}
    </div>
  );
}

// ── Componente principal ──────────────────────────────────────────────────────
export default function Overview({ info, sensors, sysData, accent, peers }) {
  const up  = info?.uptime != null ? fmtUptime(info.uptime) : '—';
  const cpu = sysData?.cpu?.currentLoad != null
    ? `${sysData.cpu.currentLoad.toFixed(1)}` : '—';
  const ram = sysData?.mem?.percent != null
    ? `${sysData.mem.percent.toFixed(1)}` : '—';

  return (
    <div className="fade-up">
      {/* KPIs */}
      <SecHeader label="MÉTRICAS RÁPIDAS" />
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
        gap: 10, marginBottom: 22,
      }}>
        <KpiCard label="Uptime"    value={up}              accent={accent} icon="⏱" />
        <KpiCard label="CPU"       value={cpu}   unit="%"  accent={accent} icon="⚙" />
        <KpiCard label="RAM"       value={ram}   unit="%"  accent={accent} icon="▤" />
        <KpiCard label="Peers"     value={peers.length}    accent={accent} icon="◎" />
        <KpiCard label="WS"        value={info?.ws_clients ?? 0} unit="cli" accent={accent} icon="⚡" />
      </div>

      {/* Sensores en vivo */}
      <SecHeader label="SENSORES EN VIVO" />
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: 10, marginBottom: 22,
      }}>
        <SensorBox type="temperature" reading={sensors.temperature} accent={accent} />
        <SensorBox type="pressure"    reading={sensors.pressure}    accent={accent} />
      </div>

      {/* Peers */}
      {peers.length > 0 && (
        <>
          <SecHeader label="NODOS PEERS" />
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: 10,
          }}>
            {peers.map(p => <PeerTile key={p.name} peer={p} />)}
          </div>
        </>
      )}
    </div>
  );
}
