# 🟢 Panahijo — Live FPL Dashboard

Dashboard FPL lengkap: live points, mini-league tracker, dan transfer tips.

---

## 🚀 Deploy ke Vercel (Gratis, 5 Menit)

### Langkah 1 — Install tools
```bash
# Install Node.js dari https://nodejs.org (versi 18+)
# Setelah install, buka Terminal/Command Prompt:
npm install -g vercel
```

### Langkah 2 — Upload project
```bash
# Extract folder panahijo, lalu buka terminal di dalamnya:
cd panahijo

# Install dependencies
npm install

# Login ke Vercel (buka browser otomatis)
vercel login
```

### Langkah 3 — Deploy
```bash
# Deploy dengan satu command:
vercel

# Ikuti promptnya:
# ? Set up and deploy "panahijo"? → Y
# ? Which scope? → pilih akun kamu
# ? Link to existing project? → N
# ? What's your project's name? → panahijo
# ? In which directory is your code located? → ./
# → Selesai! Kamu dapat URL seperti: https://panahijo.vercel.app
```

### Langkah 4 — Custom domain (opsional)
```bash
# Kalau mau pakai domain sendiri (panahijo.com):
vercel domains add panahijo.com
# Ikuti instruksi DNS dari Vercel
```

---

## 📁 Struktur Project

```
panahijo/
├── api/
│   └── fpl.js          ← Backend proxy ke FPL API (serverless)
├── public/
│   └── index.html      ← Frontend (HTML + CSS + JS)
├── vercel.json         ← Konfigurasi Vercel
├── package.json        ← Dependencies
└── README.md           ← Ini
```

---

## 🔧 Development Lokal

```bash
npm install
vercel dev
# Buka http://localhost:3000
```

---

## ✨ Fitur

| Fitur | Status |
|-------|--------|
| Live points by Team ID | ✅ |
| Squad view (formasi pitch) | ✅ |
| Mini-league standings | ✅ |
| Transfer recommendations | ✅ |
| Season history per GW | ✅ |
| GW switcher | ✅ |
| Mobile responsive | ✅ |

---

## 📡 API Endpoints

Backend tersedia di `/api/fpl?path=<fpl-path>`:

| Path | Keterangan |
|------|-----------|
| `bootstrap-static/` | Data semua pemain & tim |
| `entry/{id}/` | Info tim |
| `entry/{id}/history/` | History per GW |
| `entry/{id}/event/{gw}/picks/` | Squad pilihan per GW |
| `event/{gw}/live/` | Poin live GW berjalan |
| `leagues-classic/{id}/standings/` | Klasemen mini-league |

---

## 📬 Kontak

Dibuat dengan data dari [Fantasy Premier League](https://fantasy.premierleague.com) official API.
Bukan afiliasi resmi Premier League.
