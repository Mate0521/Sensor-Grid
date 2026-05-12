import React, { useState, useEffect } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine,
} from 'recharts';

// ── Icono de fase solar/lunar ─────────────────────────────────────────────────
function SkyIcon({ hour }) {
  const s = { fontSize: 34, lineHeight: 1 };
  if (hour >= 20 || hour < 5)  return <span style={s}>🌙</span>;
  if (hour >= 5  && hour < 8)  return <span style={s}>🌅</span>;
  if (hour >= 8  && hour < 18) return <span style={s}>☀️</span>;
  return <span style={s}>⛅</span>;
}

// ── Pastilla de estadística ───────────────────────────────────────────────────
function Stat({ label, value, unit, color }) {
  return (
    <div style={{
      padding: '6px 14px', borderRadius: 6,
      background: 'var(--bg2)', border: `1px solid ${color}33`,
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
    }}>
      <span style={{
        fontFamily: 'var(--mono)', fontSize: 9, color: 'var(--text2)',
        textTransform: 'uppercase', letterSpacing: '0.08em',
      }}>
        {label}
      </span>
      <span style={{ fontFamily:'var(--mono)', fontSize: 16, fontWeight: 600, color }}>
        {value != null ? Number(value).toFixed(2) : '—'}
        <span style={{ fontSize: 9, fontWeight: 400, marginLeft: 2, color:'var(--text1)' }}>
          {unit}
        </span>
      </span>
    </div>
  );
}

// ── Tooltip personalizado ─────────────────────────────────────────────────────
function CustomTip({ active, payload, unit }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  const ts  = row?.timestamp || row?.created_at;
  return (
    <div style={{
      background: 'var(--bgcard)', border: '1px solid var(--border)',
      borderRadius: 6, padding: '8px 12px',
      fontFamily: 'var(--mono)', fontSize: 11,
    }}>
      {ts && (
        <div style={{ color: 'var(--text1)', marginBottom: 3 }}>
          {new Date(ts).toLocaleTimeString()}
        </div>
      )}
      <div style={{ color: payload[0].stroke }}>
        {payload[0].value?.toFixed(3)} {unit}
      </div>
    </div>
  );
}

// ── Gráfico de un sensor ──────────────────────────────────────────────────────
function SensorChart({ title, data, unit, color, stats }) {
  const hour = new Date().getHours();

  const fmtTick = ts => {
    if (!ts) return '';
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div style={{
      background: 'var(--bgcard)', borderRadius: 10,
      border: '1px solid var(--border)', padding: '18px 20px', marginBottom: 16,
    }}>
      {/* Cabecera */}
      <div style={{
        display:'flex', justifyContent:'space-between',
        alignItems:'center', marginBottom: 14, flexWrap: 'wrap', gap: 10,
      }}>
        <div style={{ display:'flex', alignItems:'center', gap: 12 }}>
          <SkyIcon hour={hour} />
          <div>
            <div style={{
              fontFamily: 'var(--mono)', fontSize: 12, fontWeight: 600,
              color, letterSpacing: '0.08em', textTransform: 'uppercase',
            }}>
              {title}
            </div>
            <div style={{ fontFamily:'var(--mono)', fontSize: 10, color:'var(--text2)', marginTop: 2 }}>
              últimas 24 h · {data.length} lecturas
            </div>
          </div>
        </div>

        {/* Min / Avg / Max */}
        {stats && (
          <div style={{ display:'flex', gap: 8 }}>
            <Stat label="Mín"  value={stats.min} unit={unit} color="#4a9eff" />
            <Stat label="Prom" value={stats.avg} unit={unit} color={color}    />
            <Stat label="Máx"  value={stats.max} unit={unit} color="var(--red)" />
          </div>
        )}
      </div>

      {/* Recharts */}
      <ResponsiveContainer width="100%" height={200}>
        <LineChart data={data} margin={{ top: 4, right: 16, left: 0, bottom: 2 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--borderfaint)" />
          <XAxis
            dataKey="timestamp"
            tickFormatter={fmtTick}
            tick={{ fontSize: 9, fill: 'var(--text2)', fontFamily: 'JetBrains Mono' }}
            tickLine={false}
            axisLine={{ stroke: 'var(--border)' }}
            interval="preserveStartEnd"
          />
          <YAxis
            tick={{ fontSize: 9, fill: 'var(--text2)', fontFamily: 'JetBrains Mono' }}
            tickLine={false}
            axisLine={false}
            width={54}
            tickFormatter={v => v.toFixed(1)}
          />
          <Tooltip content={<CustomTip unit={unit} />} />
          {stats?.avg != null && (
            <ReferenceLine
              y={stats.avg}
              stroke={color}
              strokeDasharray="5 4"
              strokeOpacity={0.35}
            />
          )}
          <Line
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={2}
            dot={false}
            isAnimationActive
            animationDuration={400}
            activeDot={{ r: 4, fill: color, stroke: 'var(--bgcard)', strokeWidth: 2 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

// ── Componente principal ──────────────────────────────────────────────────────
export default function Sensors({ accent, sensors }) {
  const [hist,  setHist]  = useState({ temperature: [], pressure: [] });
  const [stats, setStats] = useState({});

  // Carga inicial + refresco cada 15 s
  useEffect(() => {
    const load = async () => {
      try {
        const [hr, sr] = await Promise.all([
          fetch('/api/sensors/history?limit=500').then(r => r.json()),
          fetch('/api/sensors/stats').then(r => r.json()),
        ]);
        const pick = (type) =>
          hr.filter(r => r.sensor_type === type)
            .map(r => ({ timestamp: r.timestamp || r.created_at, value: r.value }));

        setHist({ temperature: pick('temperature'), pressure: pick('pressure') });

        const m = {};
        (Array.isArray(sr) ? sr : []).forEach(s => { m[s.sensor_type] = s; });
        setStats(m);
      } catch (_) {}
    };

    load();
    const id = setInterval(load, 15_000);
    return () => clearInterval(id);
  }, []);

  // Añadir lecturas en tiempo real al historial local
  useEffect(() => {
    if (!sensors.temperature) return;
    const entry = { timestamp: sensors.temperature.timestamp, value: sensors.temperature.value };
    setHist(p => ({ ...p, temperature: [...p.temperature, entry].slice(-500) }));
  }, [sensors.temperature]);

  useEffect(() => {
    if (!sensors.pressure) return;
    const entry = { timestamp: sensors.pressure.timestamp, value: sensors.pressure.value };
    setHist(p => ({ ...p, pressure: [...p.pressure, entry].slice(-500) }));
  }, [sensors.pressure]);

  return (
    <div className="fade-up">
      <SensorChart
        title="Temperatura"
        data={hist.temperature}
        unit="°C"
        color={accent}
        stats={stats.temperature}
      />
      <SensorChart
        title="Presión Atmosférica"
        data={hist.pressure}
        unit="hPa"
        color="#4a9eff"
        stats={stats.pressure}
      />
    </div>
  );
}
