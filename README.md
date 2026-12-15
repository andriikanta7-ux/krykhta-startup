# Крихта (Krykhta) — Smart Food Locker Prototype (`proto` branch)

Web storefront and smart-locker pickup flow built with vanilla HTML, CSS, JavaScript, and **Supabase** (Auth, Postgres, Realtime, and RPC functions).

> **Branch note:** On `proto`, the local Python server (`server.py`), SQLite database (`krykhta.sqlite3`), and Monobank redirect have been replaced with direct **Supabase** integration and a simulated demo checkout so the team can host on **Vercel** and test the end-to-end **Web → Supabase → ESP32 Locker** loop immediately. The original Python/Monobank implementation remains preserved on `main`.

---

## Project Structure

```text
krykhta-startup/
├── index.html            # Main storefront ("Для покупців") & live team dashboard ("Для команди")
├── app.js                # Auth modal, Supabase product catalog, cart, demo checkout, live locker view
├── payment-result.html   # Order confirmation screen with Locker #1 assignment, 4-digit PIN & unlock button
├── supabase-client.js    # Shared browser Supabase client (window.sb)
├── admin.html            # Staff dashboard view
├── admin.js              # Staff dashboard logic
└── styles.css            # Global styles
```
