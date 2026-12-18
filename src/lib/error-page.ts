export function renderErrorPage(): string {
  return `<!doctype html>
<html lang="fa" dir="rtl">
  <head>
    <meta charset="utf-8" />
    <title>خطا در بارگذاری صفحه — تریدینگ کلاب</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      body { font: 15px/1.7 system-ui, -apple-system, sans-serif; background: #14171f; color: #f5f2ea; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 1.5rem; }
      .card { max-width: 28rem; width: 100%; text-align: center; padding: 2rem; border: 1px solid rgba(212, 175, 55, 0.25); border-radius: 1rem; background: rgba(24, 28, 38, 0.9); }
      h1 { font-size: 1.25rem; margin: 0 0 0.5rem; color: #e5c158; }
      p { color: #9ca3af; margin: 0 0 1.5rem; font-size: 0.9rem; }
      .actions { display: flex; gap: 0.6rem; justify-content: center; flex-wrap: wrap; }
      a, button { padding: 0.55rem 1.1rem; border-radius: 0.5rem; font: inherit; cursor: pointer; text-decoration: none; border: 1px solid transparent; }
      .primary { background: #d4af37; color: #14171f; font-weight: 600; }
      .secondary { background: transparent; color: #f5f2ea; border-color: rgba(212, 175, 55, 0.35); }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>بارگذاری این صفحه انجام نشد</h1>
      <p>ارتباط موقتاً با اختلال مواجه شد. صفحه را دوباره بارگذاری کنید یا به داشبورد برگردید.</p>
      <div class="actions">
        <button class="primary" onclick="location.reload()">تلاش دوباره</button>
        <a class="secondary" href="/">صفحه اصلی</a>
      </div>
    </div>
  </body>
</html>`;
}
