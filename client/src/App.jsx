import { useEffect, useState, useCallback } from 'react';
import { ResponsiveContainer, ComposedChart, Area, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';

const today = () => new Date().toLocaleDateString('sv'); // локальная дата YYYY-MM-DD
const api = async (url, opts) => {
  const r = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opts });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Ошибка запроса');
  return r.status === 204 ? null : r.json();
};
const shortDate = (iso) => new Date(iso + 'T00:00').toLocaleDateString('ru', { day: 'numeric', month: 'short' });

export default function App() {
  const [habits, setHabits] = useState([]);
  const [stats, setStats] = useState([]);
  const [days, setDays] = useState(30);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const t = today();

  const load = useCallback(async () => {
    try {
      const [h, s] = await Promise.all([
        api(`/api/habits?today=${t}`),
        api(`/api/stats?today=${t}&days=${days}`),
      ]);
      setHabits(h);
      setStats(s.map((d) => ({ ...d, label: shortDate(d.date) })));
      setError('');
    } catch (e) { setError('Сервер недоступен. Запустите проект командой npm run dev.'); }
  }, [t, days]);

  useEffect(() => { load(); }, [load]);

  const act = (fn) => async (...a) => { try { await fn(...a); await load(); } catch (e) { setError(e.message); } };
  const add = act(async (e) => {
    e.preventDefault();
    await api('/api/habits', { method: 'POST', body: JSON.stringify({ name }) });
    setName('');
  });
  const mark = act((id, minutes) => api(`/api/habits/${id}/logs/${t}`, { method: 'PUT', body: JSON.stringify({ minutes }) }));
  const unmark = act((id) => api(`/api/habits/${id}/logs/${t}`, { method: 'DELETE' }));
  const remove = act((id) => api(`/api/habits/${id}`, { method: 'DELETE' }));

  const doneToday = habits.filter((h) => h.doneToday).length;
  const totalMin = stats.reduce((s, d) => s + d.minutes, 0);
  const chart = stats.map((d) => ({ ...d, percent: habits.length ? Math.round((d.done / habits.length) * 100) : 0 }));

  return (
    <main>
      <header>
        <h1>{doneToday} из {habits.length}</h1>
        <p>{habits.length === 0 ? 'Добавьте первую привычку, например «Английский, 30 минут».' :
          doneToday === habits.length ? 'Сегодня всё сделано.' : `Осталось на сегодня: ${habits.length - doneToday}.`}</p>
      </header>

      {error && <div className="error" role="alert">{error}</div>}

      <form onSubmit={add} className="add">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Новая привычка или предмет" aria-label="Название" />
        <button disabled={!name.trim()}>Добавить</button>
      </form>

      <ul className="habits">
        {habits.map((h) => (
          <HabitRow key={h.id} h={h} onMark={mark} onUnmark={unmark} onRemove={remove} />
        ))}
      </ul>

      <section className="chart">
        <div className="chart-head">
          <h2>Прогресс</h2>
          <div className="seg" role="group" aria-label="Период">
            {[7, 30, 90].map((n) => (
              <button key={n} aria-pressed={days === n} onClick={() => setDays(n)}>{n} дн.</button>
            ))}
          </div>
        </div>
        <p className="sub">Доля выполненных привычек по дням (линия) и минуты занятий (столбцы). Всего за период: {totalMin} мин.</p>
        <div className="plot">
          <ResponsiveContainer width="100%" height={280}>
            <ComposedChart data={chart} margin={{ top: 8, right: 0, left: -12, bottom: 0 }}>
              <CartesianGrid stroke="var(--line)" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 12 }} tickLine={false} axisLine={false} minTickGap={24} />
              <YAxis yAxisId="p" domain={[0, 100]} tick={{ fontSize: 12 }} tickLine={false} axisLine={false} unit="%" />
              <YAxis yAxisId="m" orientation="right" hide />
              <Tooltip formatter={(v, k) => (k === 'percent' ? [`${v}%`, 'Выполнено'] : [`${v} мин`, 'Время'])} />
              <Bar yAxisId="m" dataKey="minutes" fill="#c98a1b" opacity={0.35} radius={[3, 3, 0, 0]} />
              <Area yAxisId="p" dataKey="percent" type="monotone" stroke="#0f766e" strokeWidth={2.5} fill="#0f766e" fillOpacity={0.12} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>
    </main>
  );
}

function HabitRow({ h, onMark, onUnmark, onRemove }) {
  const [minutes, setMinutes] = useState(h.minutesToday || '');
  return (
    <li className={h.doneToday ? 'done' : ''}>
      <div className="main">
        <strong>{h.name}</strong>
        <span className="meta">серия {h.streak} дн. · всего {h.total}</span>
        <div className="dots" aria-label="Последние 14 дней">
          {h.recent.map((d) => <i key={d.date} className={d.done ? 'on' : ''} title={d.date} />)}
        </div>
      </div>
      <input type="number" min="0" inputMode="numeric" value={minutes} placeholder="мин"
        onChange={(e) => setMinutes(e.target.value)} aria-label={`Минуты: ${h.name}`} />
      {h.doneToday ? (
        <>
          <button onClick={() => onMark(h.id, minutes)}>Сохранить</button>
          <button className="ghost" onClick={() => onUnmark(h.id)}>Отменить</button>
        </>
      ) : (
        <button className="primary" onClick={() => onMark(h.id, minutes)}>Готово</button>
      )}
      <button className="ghost x" onClick={() => confirm(`Удалить «${h.name}» и всю историю?`) && onRemove(h.id)} aria-label={`Удалить ${h.name}`}>×</button>
    </li>
  );
}
