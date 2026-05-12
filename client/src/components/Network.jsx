import React, { useState, useEffect, useCallback } from 'react';
import { ACCENTS } from '../App';

// Número de puerto externo del panel de cada nodo
const panelPort = name => 3000 + (parseInt(name.replace('sensor', '')) || 1);

// ── Badge de estado ───────────────────────────────────────────────────────────
function StatusPill({ alive }) {
  return (
    <span style={{
      fontFamily:'var(--mono)', fontSize: 10,
      color:      alive ? 'var(--green)'    : 'var(--red)',
      background: alive ? '#00ff8818'       : '#ff446618',
      padding: '2px 8px', borderRadius: 4,
    }}>
      {alive ? 'ONLINE' : 'OFFLINE'}
    </span>
  );
}

// ── Latencia con color semáforo ───────────────────────────────────────────────
function Latency({ ms }) {
  if (ms == null) {
    return <span style={{ fontFamily:'var(--mono)', fontSize: 12, color:'var(--text2)' }}>—</span>;
  }
  const color = ms < 5 ? 'var(--green)' : ms < 30 ? 'var(--amber)' : 'var(--red)';
  return (
    <span style={{ fontFamily:'var(--mono)', fontSize: 12, color, fontWeight: 600 }}>
      {ms.toFixed(1)} ms
    </span>
  );
}

// ── Componente principal ──────────────────────────────────────────────────────
export default function Network({ accent, peers }) {
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [lastUp,  setLastUp]  = useState(null);
  const host = window.location.hostname;

  const doPing = useCallback(async () => {
    try {
      const data = await fetch('/api/network/ping').then(r => r.json());
      setResults(Array.isArray(data) ? data : []);
      setLastUp(new Date());
      setLoading(false);
    } catch (_) {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    doPing();
    const id = setInterval(doPing, 5000);
    return () => clearInterval(id);
  }, [doPing]);

  // Estilos de celdas de tabla
  const TH = {
    padding: '9px 16px', textAlign: 'left',
    fontFamily:'var(--mono)', fontSize: 9,
    letterSpacing:'0.1em', color:'var(--text2)',
    textTransform:'uppercase', fontWeight: 600,
    borderBottom: '1px solid var(--border)',
    background: 'var(--bg2)',
  };
  const TD = { padding: '12px 16px', borderBottom: '1px solid var(--borderfaint)' };

  return (
    <div className="fade-up">

      {/* ── Tabla de ping en vivo ─────────────────────────────────────── */}
      <div style={{
        background: 'var(--bgcard)', borderRadius: 10,
        border: '1px solid var(--border)', marginBottom: 16, overflow: 'hidden',
      }}>
        {/* Cabecera de sección */}
        <div style={{
          padding: '14px 18px', borderBottom: '1px solid var(--border)',
          display:'flex', justifyContent:'space-between', alignItems:'center',
        }}>
          <span style={{
            fontFamily:'var(--mono)', fontSize: 10,
            letterSpacing:'0.1em', color: accent, textTransform:'uppercase',
          }}>
            PING EN VIVO — NODOS PEERS
          </span>
          {lastUp && (
            <span style={{ fontFamily:'var(--mono)', fontSize: 9, color:'var(--text2)' }}>
              actualizado {lastUp.toLocaleTimeString()}
            </span>
          )}
        </div>

        <table style={{ width:'100%', borderCollapse:'collapse' }}>
          <thead>
            <tr>
              {['Nodo', 'IP', 'Estado', 'Latencia', 'Panel'].map(h => (
                <th key={h} style={TH}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} style={{
                  ...TD, textAlign:'center',
                  fontFamily:'var(--mono)', fontSize: 11,
                  color:'var(--text2)', padding: 28,
                }}>
                  Pinging peers…
                </td>
              </tr>
            ) : results.length === 0 ? (
              <tr>
                <td colSpan={5} style={{
                  ...TD, textAlign:'center',
                  fontFamily:'var(--mono)', fontSize: 11,
                  color:'var(--text2)', padding: 28,
                }}>
                  Sin peers configurados
                </td>
              </tr>
            ) : (
              results.map(r => {
                const pa   = ACCENTS[r.name] || '#888';
                const port = panelPort(r.name);
                return (
                  <tr key={r.name} style={{ transition:'background 0.15s' }}>
                    {/* Nodo */}
                    <td style={TD}>
                      <div style={{ display:'flex', alignItems:'center', gap: 8 }}>
                        <span style={{
                          width: 7, height: 7, borderRadius:'50%',
                          background: r.alive ? pa : '#333',
                          boxShadow:  r.alive ? `0 0 7px ${pa}` : 'none',
                          display: 'inline-block',
                          flexShrink: 0,
                        }} />
                        <span style={{
                          fontFamily:'var(--mono)', fontSize: 12,
                          fontWeight: 600, color: r.alive ? pa : 'var(--text2)',
                        }}>
                          {r.name}
                        </span>
                      </div>
                    </td>

                    {/* IP */}
                    <td style={TD}>
                      <span style={{ fontFamily:'var(--mono)', fontSize: 11, color:'var(--text1)' }}>
                        {r.ip}
                      </span>
                    </td>

                    {/* Estado */}
                    <td style={TD}><StatusPill alive={r.alive} /></td>

                    {/* Latencia */}
                    <td style={TD}><Latency ms={r.latency} /></td>

                    {/* Panel */}
                    <td style={TD}>
                      <a
                        href={`http://${host}:${port}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          fontFamily:'var(--mono)', fontSize: 10,
                          color: pa, textDecoration:'none',
                          display:'inline-flex', alignItems:'center', gap: 4,
                        }}
                      >
                        ↗ :{port}
                      </a>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* ── Tarjetas de acceso rápido ─────────────────────────────────── */}
      {peers.length > 0 && (
        <div style={{
          display:'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
          gap: 10,
        }}>
          {peers.map(p => {
            const pa   = ACCENTS[p.name] || '#888';
            const port = panelPort(p.name);
            const r    = results.find(x => x.name === p.name);
            return (
              <a
                key={p.name}
                href={`http://${host}:${port}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display:'block', background:'var(--bgcard)', borderRadius: 8,
                  border: `1px solid ${pa}33`, padding:'14px 18px',
                  textDecoration:'none', transition:'border-color 0.2s',
                }}
              >
                <div style={{
                  display:'flex', justifyContent:'space-between',
                  alignItems:'center', marginBottom: 6,
                }}>
                  <span style={{
                    fontFamily:'var(--mono)', fontSize: 12,
                    fontWeight: 700, color: pa,
                  }}>
                    {p.name}
                  </span>
                  <span style={{ fontFamily:'var(--mono)', fontSize: 12, color: pa }}>↗</span>
                </div>
                <div style={{
                  fontFamily:'var(--mono)', fontSize: 10,
                  color:'var(--text2)', marginBottom: 6,
                }}>
                  {p.ip} · :{port}
                </div>
                {r && (
                  <div style={{ display:'flex', alignItems:'center', gap: 8 }}>
                    <StatusPill alive={r.alive} />
                    <Latency ms={r.latency} />
                  </div>
                )}
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}
