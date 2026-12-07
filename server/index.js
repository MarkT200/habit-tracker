import express from 'express';
import cors from 'cors';
import Database from 'better-sqlite3';

const db = new Database('tracker.db');
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(`
CREATE TABLE IF NOT EXISTS habits (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS logs (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  date     TEXT NOT NULL,              -- YYYY-MM-DD
  minutes  INTEGER NOT NULL DEFAULT 0,
  UNIQUE (habit_id, date)
);
`);

const app = express();
app.use(cors(), express.json());

const addDays = (iso, n) => {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// Серия: подряд идущие дни, заканчивая сегодня (или вчера, если сегодня ещё не отмечено)
function streak(dates, today) {
  const set = new Set(dates);
  let day = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(day)) { n++; day = addDays(day, -1); }
  return n;
}

// Список привычек: статус за сегодня, серия, последние 14 дней
app.get('/api/habits', (req, res) => {
  const today = req.query.today;
  const habits = db.prepare('SELECT * FROM habits ORDER BY id').all();
  const logsOf = db.prepare('SELECT date, minutes FROM logs WHERE habit_id = ? ORDER BY date DESC');
  res.json(habits.map(h => {
    const logs = logsOf.all(h.id);
    const byDate = Object.fromEntries(logs.map(l => [l.date, l.minutes]));
    return {
      ...h,
      doneToday: today in byDate,
      minutesToday: byDate[today] ?? 0,
      streak: streak(logs.map(l => l.date), today),
      total: logs.length,
      recent: Array.from({ length: 14 }, (_, i) => addDays(today, i - 13)).map(d => ({ date: d, done: d in byDate })),
    };
  }));
});

app.post('/api/habits', (req, res) => {
  const name = String(req.body.name ?? '').trim();
  if (!name) return res.status(400).json({ error: 'Введите название' });
  const { lastInsertRowid } = db.prepare('INSERT INTO habits (name) VALUES (?)').run(name);
  res.status(201).json({ id: lastInsertRowid, name });
});

app.delete('/api/habits/:id', (req, res) => {
  db.prepare('DELETE FROM habits WHERE id = ?').run(req.params.id);
  res.status(204).end();
});

// Отметить день (или обновить минуты)
app.put('/api/habits/:id/logs/:date', (req, res) => {
  const minutes = Math.max(0, parseInt(req.body.minutes) || 0);
  db.prepare(`INSERT INTO logs (habit_id, date, minutes) VALUES (?, ?, ?)
              ON CONFLICT(habit_id, date) DO UPDATE SET minutes = excluded.minutes`)
    .run(req.params.id, req.params.date, minutes);
  res.status(204).end();
});

// Снять отметку
app.delete('/api/habits/:id/logs/:date', (req, res) => {
  db.prepare('DELETE FROM logs WHERE habit_id = ? AND date = ?').run(req.params.id, req.params.date);
  res.status(204).end();
});

// Статистика по дням для графика (рекурсивный CTE даёт и дни без записей)
app.get('/api/stats', (req, res) => {
  const days = Math.min(parseInt(req.query.days) || 30, 365);
  const rows = db.prepare(`
    WITH RECURSIVE d(date) AS (
      SELECT date(@today, '-' || (@days - 1) || ' day')
      UNION ALL SELECT date(date, '+1 day') FROM d WHERE date < @today
    )
    SELECT d.date, COUNT(l.id) AS done, COALESCE(SUM(l.minutes), 0) AS minutes
    FROM d LEFT JOIN logs l ON l.date = d.date
    GROUP BY d.date ORDER BY d.date
  `).all({ today: req.query.today, days });
  res.json(rows);
});

app.listen(3001, () => console.log('API: http://localhost:3001'));
