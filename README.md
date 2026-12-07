# Трекер привычек и учёбы

React (Vite) + Node.js (Express) + SQL (SQLite) + график прогресса (Recharts).

## Запуск
Нужен Node.js 18+.

    npm install
    npm run install:all
    npm run dev

Откройте http://localhost:5173. Данные хранятся в `server/tracker.db`.

## API
- GET    /api/habits?today=YYYY-MM-DD
- POST   /api/habits                    {name}
- DELETE /api/habits/:id
- PUT    /api/habits/:id/logs/:date     {minutes}
- DELETE /api/habits/:id/logs/:date
- GET    /api/stats?today=YYYY-MM-DD&days=30
