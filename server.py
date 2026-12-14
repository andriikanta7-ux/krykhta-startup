"""Локальний сервер сайту Крихта: товари, замовлення, SQLite та Monobank."""

from __future__ import annotations

import base64
import json
import os
import sqlite3
import subprocess
import tempfile
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote, unquote, urlparse
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parent
DB_PATH = ROOT / "krykhta.sqlite3"
PUBLIC_KEY_PATH = ROOT / "storage" / "monobank_public_key.pem"

MONO_API = "https://api.monobank.ua"
MONO_TOKEN = ""
PUBLIC_BASE_URL = "http://localhost:8000"
PORT = 8000
MONO_MODE = "test"
HOST = "127.0.0.1"


def load_env_file() -> None:
    """Зчитує прості налаштування з файлу .env."""
    env_path = ROOT / ".env"
    if not env_path.exists():
        return

    for line in env_path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip("\"'"))


def load_settings() -> None:
    global MONO_API, MONO_TOKEN, PUBLIC_BASE_URL, PORT, MONO_MODE, HOST

    load_env_file()
    MONO_API = os.getenv("MONOBANK_API_BASE", "https://api.monobank.ua").rstrip("/")
    MONO_TOKEN = os.getenv("MONOBANK_TOKEN", "")
    PUBLIC_BASE_URL = os.getenv("PUBLIC_BASE_URL", "http://localhost:8000").rstrip("/")
    PORT = int(os.getenv("PORT", "8000"))
    MONO_MODE = os.getenv("MONOBANK_MODE", "test").lower()
    HOST = os.getenv("HOST", "127.0.0.1")


SEED_PRODUCTS = [
    (1, "Гранола «Ранок»", "Добра каша", 8900, "З журавлиною · 250 г", "snacks", "🥣", "#e9ddc5", "Хіт продажу", 18),
    (2, "Матча-лимонад", "Крапка", 7500, "Освіжає і бадьорить · 330 мл", "drinks", "🍵", "#dce5d1", "Новинка", 11),
    (3, "Круасан мигдалевий", "Пекарня 14", 6800, "Свіжий сьогодні · 95 г", "snacks", "🥐", "#f1d5bb", "Щойно спечений", 3),
    (4, "Боул із фалафелем", "Зелена миска", 14900, "Обід без компромісів · 320 г", "meals", "🥗", "#d5e2cf", "Веганське", 5),
    (5, "Комбуча малина", "Бульбашка", 8200, "Ферментований чай · 330 мл", "drinks", "🧃", "#ead3d2", "Локальний бренд", 4),
    (6, "Печиво з тахіні", "Трохи тіста", 5400, "Без зайвого цукру · 2 шт.", "snacks", "🍪", "#e9dfc7", "Улюблене", 22),
    (7, "Паста песто", "Обід вдома", 13500, "Готовий обід · 280 г", "meals", "🍝", "#d7dfcd", "Готовий обід", 13),
    (8, "Какао з вівсяним", "Теплий день", 6900, "Вівсяне молоко · 250 мл", "drinks", "☕", "#e9d4bf", "Зігріває", 9),
]


@contextmanager
def connect_db():
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")

    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def initialize_database() -> None:
    with connect_db() as db:
        db.executescript("""
            CREATE TABLE IF NOT EXISTS products (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                brand TEXT NOT NULL DEFAULT '',
                price_minor INTEGER NOT NULL CHECK (price_minor > 0),
                detail TEXT NOT NULL DEFAULT '',
                category TEXT NOT NULL,
                emoji TEXT NOT NULL DEFAULT '🍴',
                color TEXT NOT NULL DEFAULT '#e4e5d7',
                badge TEXT NOT NULL DEFAULT 'Новинка',
                stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
                active INTEGER NOT NULL DEFAULT 1
            );

            CREATE TABLE IF NOT EXISTS orders (
                id TEXT PRIMARY KEY,
                amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
                currency TEXT NOT NULL DEFAULT 'UAH',
                status TEXT NOT NULL DEFAULT 'pending',
                provider TEXT NOT NULL DEFAULT 'monobank',
                provider_invoice_id TEXT UNIQUE,
                provider_modified_at TEXT,
                created_at TEXT NOT NULL,
                paid_at TEXT
            );

            CREATE TABLE IF NOT EXISTS order_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_id TEXT NOT NULL REFERENCES orders(id),
                product_id INTEGER REFERENCES products(id),
                name_snapshot TEXT NOT NULL,
                unit_price_minor INTEGER NOT NULL,
                quantity INTEGER NOT NULL CHECK (quantity > 0)
            );

            CREATE TABLE IF NOT EXISTS payments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_id TEXT NOT NULL REFERENCES orders(id),
                provider TEXT NOT NULL,
                provider_invoice_id TEXT UNIQUE,
                status TEXT NOT NULL,
                amount_minor INTEGER NOT NULL,
                updated_at TEXT NOT NULL
            );
        """)

        count = db.execute("SELECT COUNT(*) FROM products").fetchone()[0]
        if count == 0:
            db.executemany("""
                INSERT INTO products
                    (id, name, brand, price_minor, detail, category, emoji, color, badge, stock)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, SEED_PRODUCTS)


def product_dict(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "brand": row["brand"],
        "price": row["price_minor"] / 100,
        "detail": row["detail"],
        "category": row["category"],
        "emoji": row["emoji"],
        "color": row["color"],
        "badge": row["badge"],
        "stock": row["stock"],
    }


def json_bytes(data: object) -> bytes:
    return json.dumps(data, ensure_ascii=False).encode("utf-8")


def mono_request(path: str, method: str = "GET", payload: dict | None = None) -> dict:
    if not MONO_TOKEN:
        raise RuntimeError("MONOBANK_TOKEN не налаштований у файлі .env")

    body = json_bytes(payload) if payload is not None else None
    request = Request(
        f"{MONO_API}{path}",
        data=body,
        method=method,
        headers={
            "X-Token": MONO_TOKEN,
            "Content-Type": "application/json",
        },
    )

    try:
        with urlopen(request, timeout=20) as response:
            response_body = response.read()
    except HTTPError as error:
        details = error.read().decode("utf-8", errors="replace")
        raise RuntimeError(
            f"Monobank API повернув помилку {error.code}: {details[:400]}"
        ) from error
    except (URLError, TimeoutError) as error:
        raise RuntimeError(f"Не вдалося зв’язатися з Monobank: {error}") from error

    return json.loads(response_body.decode("utf-8")) if response_body else {}


def get_monobank_public_key() -> bytes:
    if PUBLIC_KEY_PATH.exists():
        return PUBLIC_KEY_PATH.read_bytes()

    response = mono_request("/api/merchant/pubkey")
    key_pem = base64.b64decode(response["key"])
    PUBLIC_KEY_PATH.parent.mkdir(parents=True, exist_ok=True)
    PUBLIC_KEY_PATH.write_bytes(key_pem)
    return key_pem


def verify_monobank_signature(raw_body: bytes, signature_b64: str) -> bool:
    if not signature_b64:
        return False

    public_key = get_monobank_public_key()
    signature = base64.b64decode(signature_b64, validate=True)

    with tempfile.TemporaryDirectory() as temp_dir:
        temp = Path(temp_dir)
        key_path = temp / "pubkey.pem"
        signature_path = temp / "signature.der"
        key_path.write_bytes(public_key)
        signature_path.write_bytes(signature)

        result = subprocess.run(
            [
                "openssl", "dgst", "-sha256", "-verify", str(key_path),
                "-signature", str(signature_path),
            ],
            input=raw_body,
            capture_output=True,
            check=False,
        )

    return result.returncode == 0


def update_payment_status(
    invoice_id: str,
    status: str,
    modified_at: str | None
) -> None:
    now = datetime.now(timezone.utc).isoformat()

    with connect_db() as db:
        order = db.execute(
            "SELECT * FROM orders WHERE provider_invoice_id = ?",
            (invoice_id,),
        ).fetchone()

        if not order:
            return

        # Ігноруємо стару подію, якщо Monobank надіслав новішу раніше.
        if (
            modified_at
            and order["provider_modified_at"]
            and modified_at < order["provider_modified_at"]
        ):
            return

        normalized = {
            "success": "paid",
            "failure": "failed",
            "expired": "expired",
            "reversed": "refunded",
            "processing": "processing",
            "created": "pending",
        }.get(status, "pending")

        # Старі повідомлення не мають скасовувати підтверджену оплату.
        if order["status"] == "paid" and normalized != "refunded":
            return

        db.execute("""
            UPDATE orders
            SET status = ?,
                provider_modified_at = ?,
                paid_at = CASE
                    WHEN ? = 'paid' THEN COALESCE(paid_at, ?)
                    ELSE paid_at
                END
            WHERE id = ?
        """, (normalized, modified_at, normalized, now, order["id"]))

        db.execute("""
            INSERT INTO payments
                (order_id, provider, provider_invoice_id, status, amount_minor, updated_at)
            VALUES (?, 'monobank', ?, ?, ?, ?)
            ON CONFLICT(provider_invoice_id)
            DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at
        """, (order["id"], invoice_id, normalized, order["amount_minor"], now))

        # Зменшуємо залишок лише після підтвердженої оплати.
        if normalized == "paid" and order["status"] != "paid":
            items = db.execute(
                "SELECT product_id, quantity FROM order_items WHERE order_id = ?",
                (order["id"],),
            ).fetchall()

            for item in items:
                if item["product_id"] is not None:
                    db.execute(
                        "UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?",
                        (item["quantity"], item["product_id"]),
                    )


class AppHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, format: str, *args) -> None:
        super().log_message(format, *args)

    def send_json(self, status: int, data: object) -> None:
        body = json_bytes(data)
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def read_json(self) -> dict:
        size = int(self.headers.get("Content-Length", "0"))
        if size > 100_000:
            raise ValueError("Запит завеликий")
        return json.loads(self.rfile.read(size).decode("utf-8"))

    def do_GET(self) -> None:
        path = urlparse(self.path).path

        if path == "/api/health":
            return self.send_json(200, {
                "ok": True,
                "database": "sqlite",
                "payment_mode": MONO_MODE,
            })

        if path == "/api/products":
            with connect_db() as db:
                rows = db.execute(
                    "SELECT * FROM products WHERE active = 1 ORDER BY id"
                ).fetchall()
            return self.send_json(200, [product_dict(row) for row in rows])

        if path == "/api/admin/transactions":
            with connect_db() as db:
                rows = db.execute("""
                    SELECT o.id, o.amount_minor, o.status, o.created_at,
                           GROUP_CONCAT(oi.name_snapshot, ', ') AS items
                    FROM orders o
                    LEFT JOIN order_items oi ON oi.order_id = o.id
                    GROUP BY o.id
                    ORDER BY o.created_at DESC
                    LIMIT 100
                """).fetchall()

            return self.send_json(200, [
                {
                    "id": row["id"],
                    "description": f"Замовлення · {row['items'] or 'товари'}",
                    "date": row["created_at"],
                    "type": "sale",
                    "amount": row["amount_minor"] / 100,
                    "status": row["status"],
                }
                for row in rows
            ])

        if path == "/api/admin/summary":
            since = (
                datetime.now(timezone.utc) - timedelta(days=7)
            ).isoformat(timespec="seconds")

            with connect_db() as db:
                totals = db.execute("""
                    SELECT COUNT(*) AS count,
                           COALESCE(SUM(amount_minor), 0) AS revenue
                    FROM orders
                    WHERE status = 'paid' AND paid_at >= ?
                """, (since,)).fetchone()

                latest = db.execute("""
                    SELECT id, amount_minor, paid_at
                    FROM orders
                    WHERE status = 'paid'
                    ORDER BY paid_at DESC
                    LIMIT 3
                """).fetchall()

            count = totals["count"]

            return self.send_json(200, {
                "period_days": 7,
                "revenue": totals["revenue"] / 100,
                "transactions": count,
                "average": totals["revenue"] / count / 100 if count else 0,
                "recent": [
                    {
                        "id": row["id"],
                        "amount": row["amount_minor"] / 100,
                        "date": row["paid_at"],
                    }
                    for row in latest
                ],
            })

        if path.startswith("/api/orders/"):
            order_id = unquote(path.rsplit("/", 1)[-1])

            with connect_db() as db:
                order = db.execute(
                    "SELECT * FROM orders WHERE id = ?",
                    (order_id,),
                ).fetchone()

            if not order:
                return self.send_json(404, {"error": "Замовлення не знайдено"})

            if (
                order["status"] in {"pending", "processing"}
                and order["provider_invoice_id"]
                and MONO_TOKEN
            ):
                try:
                    query = quote(order["provider_invoice_id"], safe="")
                    current = mono_request(
                        f"/api/merchant/invoice/status?invoiceId={query}"
                    )
                    update_payment_status(
                        current.get("invoiceId", order["provider_invoice_id"]),
                        current.get("status", "processing"),
                        current.get("modifiedDate"),
                    )

                    with connect_db() as db:
                        order = db.execute(
                            "SELECT * FROM orders WHERE id = ?",
                            (order_id,),
                        ).fetchone()
                except RuntimeError:
                    pass

            return self.send_json(200, {
                "id": order["id"],
                "status": order["status"],
                "amount": order["amount_minor"] / 100,
                "currency": order["currency"],
            })

        return super().do_GET()

    def do_POST(self) -> None:
        path = urlparse(self.path).path

        if path == "/api/monobank/webhook":
            return self.handle_monobank_webhook()

        try:
            data = self.read_json()

            if path == "/api/products":
                return self.create_product(data)

            if path.startswith("/api/products/") and path.endswith("/restock"):
                return self.restock_product(path, data)

            if path == "/api/checkout":
                return self.create_checkout(data)

        except ValueError as error:
            return self.send_json(400, {"error": str(error)})
        except RuntimeError as error:
            return self.send_json(502, {"error": str(error)})

        self.send_json(404, {"error": "Маршрут не знайдено"})

    def create_product(self, data: dict) -> None:
        name = str(data.get("name", "")).strip()
        category = str(data.get("category", "")).strip()

        try:
            price_minor = round(float(data.get("price")) * 100)
            stock = int(data.get("stock", 0))
        except (TypeError, ValueError):
            return self.send_json(400, {"error": "Перевір ціну та залишок"})

        if (
            not name
            or category not in {"snacks", "drinks", "meals"}
            or price_minor < 1
            or stock < 0
        ):
            return self.send_json(400, {"error": "Некоректні дані товару"})

        with connect_db() as db:
            cursor = db.execute("""
                INSERT INTO products
                    (name, brand, price_minor, detail, category, emoji, color, badge, stock)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                name,
                str(data.get("brand", "Наша крамниця")),
                price_minor,
                str(data.get("detail", f"Залишок · {stock} шт.")),
                category,
                str(data.get("emoji", "🍴")),
                str(data.get("color", "#e4e5d7")),
                str(data.get("badge", "Нова позиція")),
                stock,
            ))

            row = db.execute(
                "SELECT * FROM products WHERE id = ?",
                (cursor.lastrowid,),
            ).fetchone()

        self.send_json(201, product_dict(row))

    def restock_product(self, path: str, data: dict) -> None:
        parts = path.strip("/").split("/")
        try:
            product_id = int(parts[2])
            quantity = int(data.get("quantity", 0))
        except (ValueError, TypeError, IndexError):
            return self.send_json(400, {"error": "Перевір товар і кількість"})

        if quantity < 1 or quantity > 10000:
            return self.send_json(400, {"error": "Кількість має бути від 1 до 10 000"})

        with connect_db() as db:
            db.execute(
                "UPDATE products SET stock = stock + ? WHERE id = ? AND active = 1",
                (quantity, product_id),
            )
            row = db.execute(
                "SELECT * FROM products WHERE id = ? AND active = 1",
                (product_id,),
            ).fetchone()

        if not row:
            return self.send_json(404, {"error": "Товар не знайдено"})

        self.send_json(200, product_dict(row))

    def create_checkout(self, data: dict) -> None:
        if MONO_MODE not in {"test", "live"}:
            return self.send_json(503, {
                "error": "MONOBANK_MODE має бути test або live"
            })

        if not MONO_TOKEN:
            return self.send_json(503, {
                "error": "Додай MONOBANK_TOKEN у файл .env"
            })

        if MONO_MODE == "live" and not PUBLIC_BASE_URL.startswith("https://"):
            return self.send_json(503, {
                "error": "Для live-оплат потрібна публічна HTTPS-адреса сайту"
            })

        raw_items = data.get("items")
        if not isinstance(raw_items, list) or not raw_items:
            return self.send_json(400, {"error": "Кошик порожній"})

        requested = {}

        for item in raw_items:
            try:
                product_id = int(item.get("id"))
                quantity = int(item.get("quantity"))
            except (TypeError, ValueError, AttributeError):
                return self.send_json(400, {
                    "error": "Некоректний товар у кошику"
                })

            if quantity < 1 or quantity > 30:
                return self.send_json(400, {
                    "error": "Некоректна кількість товару"
                })

            requested[product_id] = requested.get(product_id, 0) + quantity

        order_id = f"KR-{uuid.uuid4().hex[:12].upper()}"
        now = datetime.now(timezone.utc).isoformat()

        with connect_db() as db:
            items = []
            amount_minor = 0

            for product_id, quantity in requested.items():
                product = db.execute(
                    "SELECT * FROM products WHERE id = ? AND active = 1",
                    (product_id,),
                ).fetchone()

                if not product:
                    return self.send_json(400, {
                        "error": "Один із товарів уже недоступний"
                    })

                if product["stock"] < quantity:
                    return self.send_json(409, {
                        "error": f"Недостатньо товару «{product['name']}» у залишку"
                    })

                line_total = product["price_minor"] * quantity
                amount_minor += line_total
                items.append((product, quantity, line_total))

            db.execute(
                """
                INSERT INTO orders (id, amount_minor, status, created_at)
                VALUES (?, ?, 'pending', ?)
                """,
                (order_id, amount_minor, now),
            )

            db.executemany("""
                INSERT INTO order_items
                    (order_id, product_id, name_snapshot, unit_price_minor, quantity)
                VALUES (?, ?, ?, ?, ?)
            """, [
                (
                    order_id,
                    product["id"],
                    product["name"],
                    product["price_minor"],
                    quantity,
                )
                for product, quantity, _ in items
            ])

        basket = [
            {
                "name": product["name"][:64],
                "qty": quantity,
                "sum": product["price_minor"],
                "total": line_total,
                "unit": "шт.",
            }
            for product, quantity, line_total in items
        ]

        payload = {
            "amount": amount_minor,
            "ccy": 980,
            "merchantPaymInfo": {
                "reference": order_id,
                "destination": f"Крихта · замовлення {order_id}",
                "basketOrder": basket,
            },
            "redirectUrl": (
                f"{PUBLIC_BASE_URL}/payment-result.html?order_id={order_id}"
            ),
            "webHookUrl": f"{PUBLIC_BASE_URL}/api/monobank/webhook",
            "validity": 3600,
            "paymentType": "debit",
        }

        try:
            result = mono_request(
                "/api/merchant/invoice/create",
                "POST",
                payload,
            )
        except RuntimeError as error:
            with connect_db() as db:
                db.execute(
                    "UPDATE orders SET status = 'payment_error' WHERE id = ?",
                    (order_id,),
                )
            return self.send_json(502, {"error": str(error)})

        invoice_id = result.get("invoiceId")
        page_url = result.get("pageUrl")

        if not invoice_id or not page_url:
            return self.send_json(502, {
                "error": "Monobank не повернув посилання на оплату"
            })

        with connect_db() as db:
            db.execute(
                "UPDATE orders SET provider_invoice_id = ? WHERE id = ?",
                (invoice_id, order_id),
            )
            db.execute("""
                INSERT INTO payments
                    (order_id, provider, provider_invoice_id, status, amount_minor, updated_at)
                VALUES (?, 'monobank', ?, 'created', ?, ?)
            """, (order_id, invoice_id, amount_minor, now))

        self.send_json(201, {
            "orderId": order_id,
            "pageUrl": page_url,
        })

    def handle_monobank_webhook(self) -> None:
        size = int(self.headers.get("Content-Length", "0"))

        if size < 1 or size > 100_000:
            return self.send_json(400, {
                "error": "Некоректний розмір webhook"
            })

        raw_body = self.rfile.read(size)
        signature = self.headers.get("X-Sign", "")

        try:
            if not verify_monobank_signature(raw_body, signature):
                return self.send_json(403, {
                    "error": "Підпис webhook не пройшов перевірку"
                })

            event = json.loads(raw_body.decode("utf-8"))

        except (
            ValueError,
            KeyError,
            OSError,
            subprocess.SubprocessError,
            RuntimeError,
        ) as error:
            return self.send_json(400, {
                "error": f"Не вдалося перевірити webhook: {error}"
            })

        invoice_id = event.get("invoiceId")
        status = event.get("status")

        if not invoice_id or not status:
            return self.send_json(400, {
                "error": "У webhook бракує invoiceId або status"
            })

        update_payment_status(
            invoice_id,
            status,
            event.get("modifiedDate"),
        )
        self.send_json(200, {"ok": True})


def main() -> None:
    load_settings()
    initialize_database()

    server = ThreadingHTTPServer((HOST, PORT), AppHandler)
    display_host = "127.0.0.1" if HOST == "0.0.0.0" else HOST

    print(f"Крихта запущена: http://{display_host}:{PORT}")
    print(f"Режим платежів Monobank: {MONO_MODE}")
    print(f"База SQLite: {DB_PATH.name}")

    server.serve_forever()


if __name__ == "__main__":
    main()
