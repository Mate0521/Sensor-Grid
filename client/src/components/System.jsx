import React, { useState, useEffect } from 'react';

// ── Utilidades ────────────────────────────────────────────────────────────────
function fmtBytes(b, d = 1) {
  if (!b || b === 0) return '0 B';
  const k = 1024;
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(b) / Math.log(k));
  return `${(b / Math.pow(k, i)).toFixed(d)} ${u[i]}`;
}

// ── Barra de progreso ─────────────────────────────────────────────────────────
function Bar({ label, pct, color }) {
  const safeP = Math.min(Math.max(pct || 0, 0), 100);
  const c = safeP > 90 ? 'var(--red)' : safeP > 70 ? 'var(--amber)' : color;
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{
        display:'flex', justifyContent:'space-between',
        fontFamily:'var(--mono)', fontSize: 10, marginBottom: 3,
      }}>
        <span style={{ color:'var(--text1)' }}>{label}</span>
        <span style={{ color: c }}>{pct != null ? pct.toFixed(1) : '—'}%</span>
      </div>
      <div style={{ height: 3, background:'var(--bg2)', borderRadius: 2, overflow:'hidden' }}>
        <div style={{
          height: '100%', width: `${safeP}%`,
          background: c, borderRadius: 2,
          transition: 'width 0.5s ease',
          boxShadow: `0 0 6px ${c}88`,
        }} />
      </div>
    </div>
  );
}

// ── Key-value ─────────────────────────────────────────────────────────────────
function KV({ k, v, color }) {
  return (
    <div style={{
      display:'flex', justifyContent:'space-between',
      fontFamily:'var(--mono)', fontSize: 11, marginBottom: 5,
    }}>
      <span style={{ color:'var(--text2)' }}>{k}</span>
      <span style={{ color: color || 'var(--text0)', fontWeight: 500 }}>{v ?? '—'}</span>
    </div>
  );
}

// ── Tarjeta de sección ────────────────────────────────────────────────────────
function Card({ title, accent, children }) {
  return (
    <div style={{
      background: 'var(--bgcard)', borderRadius: 10,
      border: '1px solid var(--border)', padding: '16px 18px',
    }}>
      <div style={{
        fontFamily:'var(--mono)', fontSize: 10, letterSpacing:'0.1em',
        color: accent, textTransform:'uppercase', marginBottom: 14,
      }}>
        {title}
      </div>
      {children}
    </div>
  );
}

// ── Componente principal ──────────────────────────────────────────────────────
export default function System({ accent }) {
  const [data,    setData]    = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = () =>
      fetch('/api/system')
        .then(r => r.json())
        .then(d => { setData(d); setLoading(false); })
        .catch(() => setLoading(false));

    load();
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, []);

  if (loading) {
    return (
      <div style={{
        display:'flex', justifyContent:'center', alignItems:'center',
        height: 200, fontFamily:'var(--mono)', fontSize: 12, color:'var(--text2)',
      }}>
        Cargando métricas del sistema…
      </div>
    );
  }

  if (!data) return null;

  const { cpu, mem, disk, net, cpuTemp, gpu } = data;
  const cores = cpu?.cpus || [];

  return (
    <div className="fade-up">
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
        gap: 14,
      }}>

        {/* ── CPU ─────────────────────────────────────────────────────── */}
        <Card title="CPU" accent={accent}>
          <Bar label="Carga total" pct={cpu?.currentLoad} color={accent} />
          {cores.slice(0, 8).map((c, i) => (
            <Bar key={i} label={`Core ${i}`} pct={c.load} color={accent} />
          ))}
          {cpu?.avgLoad != null && (
            <KV k="Load avg" v={cpu.avgLoad.toFixed(2)} />
          )}
          {cpuTemp?.main != null && (
            <KV k="Temperatura" v={`${cpuTemp.main.toFixed(1)} °C`} color={accent} />
          )}
          {Array.isArray(cpuTemp?.cores) && cpuTemp.cores.length > 0 && (
            <div style={{
              display:'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(70px, 1fr))',
              gap: 6, marginTop: 8,
            }}>
              {cpuTemp.cores.map((t, i) => (
                <div key={i} style={{
                  fontFamily:'var(--mono)', fontSize: 10,
                  background:'var(--bg2)', borderRadius: 4,
                  padding: '4px 6px', textAlign:'center',
                }}>
                  <div style={{ color:'var(--text2)', fontSize: 9 }}>C{i}</div>
                  <div style={{ color: accent }}>{t?.toFixed(0) ?? '—'}°</div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* ── RAM ─────────────────────────────────────────────────────── */}
        <Card title="Memoria RAM" accent={accent}>
          <Bar label="Uso RAM" pct={mem?.percent} color={accent} />
          <div style={{
            display:'grid', gridTemplateColumns:'1fr 1fr',
            gap: 8, marginTop: 12,
          }}>
            {[
              ['Total',  fmtBytes(mem?.total)],
              ['Usada',  fmtBytes(mem?.used)],
              ['Libre',  fmtBytes(mem?.free)],
              ['Caché',  fmtBytes(mem?.cached)],
            ].map(([k, v]) => (
              <div key={k} style={{ fontFamily:'var(--mono)', fontSize: 11 }}>
                <div style={{ color:'var(--text2)', fontSize: 9, marginBottom: 2 }}>{k}</div>
                <div style={{ color:'var(--text0)', fontWeight: 500 }}>{v}</div>
              </div>
            ))}
          </div>
        </Card>

        {/* ── Disco ───────────────────────────────────────────────────── */}
        <Card title="Disco" accent={accent}>
          {Array.isArray(disk) && disk.slice(0, 4).map((d, i) => (
            <div key={i} style={{ marginBottom: 14 }}>
              <div style={{
                fontFamily:'var(--mono)', fontSize: 9,
                color:'var(--text2)', marginBottom: 4,
              }}>
                {d.mount || d.fs}
              </div>
              <Bar
                label={`${fmtBytes(d.used)} / ${fmtBytes(d.size)}`}
                pct={d.use}
                color={accent}
              />
            </div>
          ))}
        </Card>

        {/* ── Red I/O ─────────────────────────────────────────────────── */}
        <Card title="Red I/O" accent={accent}>
          {Array.isArray(net)
            ? net.filter(n => n.iface !== 'lo').slice(0, 4).map((n, i) => (
                <div key={i} style={{ marginBottom: 14 }}>
                  <div style={{
                    fontFamily:'var(--mono)', fontSize: 10,
                    color: accent, marginBottom: 6,
                  }}>
                    {n.iface}
                  </div>
                  <KV k="↑ TX/s"   v={`${fmtBytes(n.tx_sec)}/s`}  color="var(--green)" />
                  <KV k="↓ RX/s"   v={`${fmtBytes(n.rx_sec)}/s`}  color="#4a9eff"      />
                  <KV k="TX total" v={fmtBytes(n.tx_bytes)} />
                  <KV k="RX total" v={fmtBytes(n.rx_bytes)} />
                </div>
              ))
            : <div style={{ fontFamily:'var(--mono)', fontSize: 11, color:'var(--text2)' }}>
                Sin datos de red
              </div>
          }
        </Card>
      </div>

      {/* ── GPU NVIDIA ──────────────────────────────────────────────────── */}
      {Array.isArray(gpu) && gpu.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <Card title="GPU NVIDIA — via systeminformation" accent={accent}>
            <div style={{
              display:'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: 14,
            }}>
              {gpu.map((g, i) => (
                <div key={i}>
                  <div style={{
                    fontFamily:'var(--mono)', fontSize: 11,
                    color: accent, marginBottom: 10, fontWeight: 600,
                  }}>
                    {g.model || `GPU ${i}`}
                    {g.vendor && (
                      <span style={{ fontSize: 9, fontWeight:400, marginLeft: 6, color:'var(--text2)' }}>
                        {g.vendor}
                      </span>
                    )}
                  </div>
                  {g.utilizationGpu != null && (
                    <Bar label="GPU Utilización" pct={g.utilizationGpu} color={accent} />
                  )}
                  {g.utilizationMem != null && (
                    <Bar label="Mem Utilización" pct={g.utilizationMem} color={accent} />
                  )}
                  {g.memoryUsed != null && g.memoryTotal > 0 && (
                    <Bar
                      label={`VRAM ${g.memoryUsed}/${g.memoryTotal} MB`}
                      pct={(g.memoryUsed / g.memoryTotal) * 100}
                      color={accent}
                    />
                  )}
                  {g.temperatureGpu != null && (
                    <KV k="Temperatura" v={`${g.temperatureGpu} °C`} color={accent} />
                  )}
                  {g.vram > 0 && <KV k="VRAM total" v={`${g.vram} MB`} />}
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
