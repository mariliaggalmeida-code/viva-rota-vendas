from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

import asyncio
import base64
import hmac
import io
import json
import os
import re
import logging
import uuid
import qrcode
from contextlib import suppress
from datetime import datetime, timezone, timedelta
from typing import Annotated, List, Optional
from urllib.parse import urlsplit

import bcrypt
import httpx
import jwt
from bson import ObjectId
from fastapi import FastAPI, APIRouter, HTTPException, Request, Depends, Response
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, field_validator
from pymongo import ASCENDING, DESCENDING, IndexModel, ReturnDocument
from starlette.middleware.cors import CORSMiddleware
from starlette.middleware.gzip import GZipMiddleware

client = AsyncIOMotorClient(os.environ['MONGO_URL'])
db = client[os.environ['DB_NAME']]
logger = logging.getLogger("vivarota")
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')

JWT_ALGORITHM = "HS256"
EXCURSIONS_CACHE_TTL_SECONDS = 30
_excursions_cache: dict = {"expires_at": 0.0, "items": []}


def invalidate_excursions_cache() -> None:
    _excursions_cache["expires_at"] = 0.0
    _excursions_cache["items"] = []

INDEXES: dict[str, list[IndexModel]] = {
    "users": [IndexModel([("email", ASCENDING)], name="email", unique=True)],
    "login_attempts": [IndexModel([("identifier", ASCENDING)], name="identifier")],
    "excursions": [IndexModel([("date", ASCENDING)], name="date"), IndexModel([("active", ASCENDING)], name="active")],
    "coupons": [IndexModel([("code", ASCENDING)], name="code", unique=True)],
    "orders": [
        IndexModel([("created_at", DESCENDING)], name="created_desc"),
        IndexModel([("preference_id", ASCENDING)], name="preference_id", sparse=True),
        IndexModel([("payment_id", ASCENDING)], name="payment_id", sparse=True),
    ],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)


# ---------- Base models ----------
PyObjectId = Annotated[str, BeforeValidator(lambda v: str(v) if isinstance(v, ObjectId) else v)]


class BaseDocument(BaseModel):
    model_config = ConfigDict(populate_by_name=True, extra="ignore")
    id: Optional[PyObjectId] = Field(default=None, alias="_id")

    @classmethod
    def from_mongo(cls, doc: dict):
        return cls.model_validate(doc)

    def to_mongo(self) -> dict:
        data = self.model_dump(by_alias=True, exclude={"id"})
        if self.id:
            data["_id"] = ObjectId(self.id)
        return data


class ItineraryStep(BaseModel):
    time: str = ""
    title: str = ""


class ExcursionIn(BaseModel):
    title: str = Field(min_length=2)
    destination: str = Field(min_length=2)
    tagline: str = ""
    description: str = ""
    image: str = ""
    date: str
    boarding_time: str = ""
    meeting_point: str = ""
    duration: str = ""
    price: float = Field(gt=0)
    total_seats: int = Field(ge=1)
    includes: List[str] = []
    itinerary: List[ItineraryStep] = []
    active: bool = True


class Excursion(BaseDocument, ExcursionIn):
    seats_sold: int = 0
    created_at: str = ""


def excursion_out(doc: dict) -> dict:
    e = Excursion.from_mongo(doc).model_dump()
    e["seats_left"] = max(e["total_seats"] - e["seats_sold"], 0)
    return e


# ---------- Validation helpers ----------
def only_digits(v: str) -> str:
    return re.sub(r"\D", "", v or "")


def valid_cpf(cpf: str) -> bool:
    c = only_digits(cpf)
    if len(c) != 11 or c == c[0] * 11:
        return False
    for i in (9, 10):
        s = sum(int(c[n]) * ((i + 1) - n) for n in range(i))
        d = (s * 10) % 11 % 10
        if d != int(c[i]):
            return False
    return True


def valid_br_mobile(phone: str) -> bool:
    p = only_digits(phone)
    if p.startswith("55") and len(p) == 13:
        p = p[2:]
    return len(p) == 11 and p[2] == "9" and p[:2][0] != "0"


def normalize_phone(phone: str) -> str:
    p = only_digits(phone)
    return p if p.startswith("55") and len(p) == 13 else "55" + p


class Passenger(BaseModel):
    name: str = Field(min_length=3)
    cpf: str
    phone: str
    email: str
    whatsapp: Optional[str] = None

    @field_validator("cpf")
    @classmethod
    def _cpf(cls, v):
        if not valid_cpf(v):
            raise ValueError("CPF inválido")
        return only_digits(v)

    @field_validator("phone")
    @classmethod
    def _phone(cls, v):
        if not valid_br_mobile(v):
            raise ValueError("Telefone inválido (use DDD + 9 dígitos)")
        return normalize_phone(v)

    @field_validator("email")
    @classmethod
    def _email(cls, v):
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", v or ""):
            raise ValueError("E-mail inválido")
        return v.strip().lower()

    @field_validator("whatsapp")
    @classmethod
    def _whatsapp(cls, v):
        if not v:
            return None
        if not valid_br_mobile(v):
            raise ValueError("WhatsApp inválido (use DDD + 9 dígitos)")
        return normalize_phone(v)


class OrderIn(BaseModel):
    excursion_id: str
    quantity: int = Field(ge=1, le=20)
    whatsapp: str
    passengers: List[Passenger]
    coupon: Optional[str] = None
    legal_acceptance: bool = False
    legal_version: str = ""
    legal_accepted_at: str = ""

    @field_validator("whatsapp")
    @classmethod
    def _wa(cls, v):
        if not valid_br_mobile(v):
            raise ValueError("WhatsApp inválido (use DDD + 9 dígitos)")
        return normalize_phone(v)


class Order(BaseDocument):
    code: str
    excursion_id: str
    excursion_title: str
    excursion_date: str
    quantity: int
    unit_price: float
    subtotal: float = 0
    discount: float = 0
    coupon_code: Optional[str] = None
    amount: float
    whatsapp: str
    passengers: List[Passenger]
    status: str = "pending"
    mode: str = "payment_api"
    preference_id: Optional[str] = None
    payment_id: Optional[str] = None
    payment_method: Optional[str] = None
    receipt_url: Optional[str] = None
    transaction_nsu: Optional[str] = None
    slug: Optional[str] = None
    client_reported_status: Optional[str] = None
    status_detail: Optional[str] = None
    seats_counted: bool = False
    method: str = "pix"
    pix_qr_code: Optional[str] = None
    pix_qr_base64: Optional[str] = None
    pix_ticket_url: Optional[str] = None
    pix_expires_at: Optional[str] = None
    created_at: str = ""
    updated_at: str = ""
    legal_acceptance: bool = False
    legal_version: str = ""
    legal_accepted_at: str = ""


# ---------- Auth ----------
def hash_password(p: str) -> str:
    return bcrypt.hashpw(p.encode(), bcrypt.gensalt()).decode()


def verify_password(p: str, h: str) -> bool:
    try:
        return bcrypt.checkpw(p.encode(), h.encode())
    except (AttributeError, TypeError, ValueError):
        return False


def create_token(user_id: str, email: str) -> str:
    payload = {"sub": user_id, "email": email, "type": "access", "exp": datetime.now(timezone.utc) + timedelta(hours=12)}
    return jwt.encode(payload, os.environ["JWT_SECRET"], algorithm=JWT_ALGORITHM)


async def current_admin(request: Request) -> dict:
    token = request.cookies.get("access_token")
    auth = request.headers.get("Authorization", "")
    if auth.startswith("Bearer "):
        token = auth[7:]
    if not token:
        raise HTTPException(401, "Não autenticado")
    try:
        payload = jwt.decode(token, os.environ["JWT_SECRET"], algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Sessão expirada")
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Token inválido")
    user = await db.users.find_one({"_id": ObjectId(payload["sub"])})
    if not user or user.get("role") != "admin":
        raise HTTPException(401, "Usuário não encontrado")
    return {"id": str(user["_id"]), "email": user["email"], "name": user.get("name", "Admin"), "role": user["role"]}


class LoginIn(BaseModel):
    email: str
    password: str


class OrderDeleteIn(BaseModel):
    authorization_code: str = Field(min_length=1, max_length=64)


class SeatUpdateIn(BaseModel):
    delta: Optional[int] = None
    seats_left: Optional[int] = Field(default=None, ge=0)


# ---------- Payment provider configuration ----------
def payment_api_key() -> str:
    return os.environ.get("PAYMENT_API_KEY", "").strip()


def payment_account_handle() -> str:
    return os.environ.get("PAYMENT_ACCOUNT_HANDLE", "").strip().lstrip("$").strip()


def payment_api_auth_headers() -> dict:
    header_name = os.environ.get("PAYMENT_API_KEY_HEADER", "").strip()
    if not re.fullmatch(r"[!#$%&'*+\-.^_`|~0-9A-Za-z]+", header_name):
        raise HTTPException(503, "Pagamento indisponível: configure PAYMENT_API_KEY_HEADER.")
    prefix = os.environ.get("PAYMENT_API_KEY_PREFIX", "").strip()
    credential = f"{prefix} {payment_api_key()}".strip() if prefix else payment_api_key()
    return {header_name: credential, "Accept": "application/json"}


PAYMENT_CHECK_FALLBACK_URL = "https://api.checkout.infinitepay.io/payment_check"


def payment_verification_urls() -> list[str]:
    configured_url = os.environ.get("PAYMENT_VERIFY_PAYMENT_URL", "").strip()
    if configured_url:
        try:
            configured_url = configured_payment_url("PAYMENT_VERIFY_PAYMENT_URL")
        except HTTPException:
            logger.warning("Configured payment verification URL is invalid; using InfinitePay fallback")
            return [PAYMENT_CHECK_FALLBACK_URL]
        if configured_url != PAYMENT_CHECK_FALLBACK_URL:
            return [configured_url, PAYMENT_CHECK_FALLBACK_URL]
        return [configured_url]
    return [PAYMENT_CHECK_FALLBACK_URL]


def configured_payment_url(variable: str, *, local_http: bool = False) -> str:
    value = os.environ.get(variable, "").strip().rstrip("/")
    try:
        parsed = urlsplit(value)
        hostname = parsed.hostname
        parsed.port
    except ValueError as exc:
        raise HTTPException(503, f"Pagamento indisponível: {variable} inválida.") from exc
    allow_local_http = local_http and parsed.scheme == "http" and hostname in {"localhost", "127.0.0.1", "::1"}
    if (
        not parsed.netloc
        or parsed.username
        or parsed.password
        or parsed.query
        or parsed.fragment
        or not (parsed.scheme == "https" or allow_local_http)
    ):
        raise HTTPException(503, f"Pagamento indisponível: configure {variable} com HTTPS.")
    return value


def configured_frontend_url() -> str:
    front = os.environ.get("FRONTEND_URL", "").strip().rstrip("/")
    try:
        parsed = urlsplit(front)
        hostname = parsed.hostname
        parsed.port
    except ValueError as exc:
        raise HTTPException(503, "Pagamento indisponível: FRONTEND_URL inválida.") from exc
    local_http = parsed.scheme == "http" and hostname in {"localhost", "127.0.0.1", "::1"}
    if (
        not parsed.netloc
        or parsed.username
        or parsed.password
        or parsed.query
        or parsed.fragment
        or not (parsed.scheme == "https" or local_http)
    ):
        raise HTTPException(503, "Pagamento indisponível: configure FRONTEND_URL como HTTPS ou localhost.")
    return front


def frontend_origin_for_request(request: Request) -> str:
    origin = request.headers.get("origin", "").strip().rstrip("/")
    if not origin:
        origin = configured_frontend_url()
    try:
        parsed = urlsplit(origin)
        hostname = parsed.hostname
        parsed.port
    except ValueError as exc:
        raise HTTPException(400, "Origem do site inválida para retorno do pagamento.") from exc
    local_http = parsed.scheme == "http" and hostname in {"localhost", "127.0.0.1", "::1"}
    if (
        not parsed.netloc
        or parsed.username
        or parsed.password
        or parsed.path
        or parsed.query
        or parsed.fragment
        or not (parsed.scheme == "https" or local_http)
        or hostname == "vercel.com"
        or (hostname and hostname.endswith(".vercel.com"))
    ):
        raise HTTPException(400, "Use a origem pública do site como destino do pagamento.")
    if origin not in cors_origins and not re.fullmatch(vercel_preview_origin_regex, origin):
        raise HTTPException(400, "Origem do site não autorizada para retorno do pagamento.")
    return origin


def payment_configuration_status() -> dict:
    required = {
        "PAYMENT_API_KEY": payment_api_key(),
        "PAYMENT_ACCOUNT_HANDLE": payment_account_handle(),
        "PAYMENT_API_KEY_HEADER": os.environ.get("PAYMENT_API_KEY_HEADER", "").strip(),
        "PAYMENT_CREATE_CHECKOUT_URL": os.environ.get("PAYMENT_CREATE_CHECKOUT_URL", "").strip(),
        "PAYMENT_VERIFY_PAYMENT_URL": os.environ.get("PAYMENT_VERIFY_PAYMENT_URL", "").strip(),
        "PAYMENT_WEBHOOK_URL": os.environ.get("PAYMENT_WEBHOOK_URL", "").strip(),
        "FRONTEND_URL": os.environ.get("FRONTEND_URL", "").strip(),
    }
    missing = [variable for variable, value in required.items() if not value]
    invalid = []

    for variable, value in (
        ("PAYMENT_API_KEY", payment_api_key()),
        ("PAYMENT_ACCOUNT_HANDLE", payment_account_handle()),
    ):
        if value.lower() in {"replace_with_server_api_key", "replace_with_payment_account_handle"}:
            invalid.append(variable)

    header_name = required["PAYMENT_API_KEY_HEADER"]
    if header_name and not re.fullmatch(r"[!#$%&'*+\-.^_`|~0-9A-Za-z]+", header_name):
        invalid.append("PAYMENT_API_KEY_HEADER")
    if "\r" in os.environ.get("PAYMENT_API_KEY_PREFIX", "") or "\n" in os.environ.get("PAYMENT_API_KEY_PREFIX", ""):
        invalid.append("PAYMENT_API_KEY_PREFIX")

    for variable, local_http in (
        ("PAYMENT_CREATE_CHECKOUT_URL", False),
        ("PAYMENT_VERIFY_PAYMENT_URL", False),
        ("PAYMENT_WEBHOOK_URL", True),
    ):
        if required[variable]:
            try:
                configured_payment_url(variable, local_http=local_http)
            except HTTPException:
                invalid.append(variable)
    if required["FRONTEND_URL"]:
        try:
            configured_frontend_url()
        except HTTPException:
            invalid.append("FRONTEND_URL")

    return {
        "configured": not missing and not invalid,
        "missing": missing,
        "invalid": sorted(set(invalid)),
    }


def payment_is_configured() -> bool:
    return payment_configuration_status()["configured"]


def require_payment_configuration() -> None:
    status = payment_configuration_status()
    if status["configured"]:
        return
    problems = []
    if status["missing"]:
        problems.append("variáveis obrigatórias ausentes: " + ", ".join(status["missing"]))
    if status["invalid"]:
        problems.append("variáveis com formato inválido: " + ", ".join(status["invalid"]))
    raise HTTPException(503, "Pagamento indisponível: " + "; ".join(problems) + ".")


async def set_order_status(order_id: str, status: str, extra: dict) -> None:
    now = datetime.now(timezone.utc).isoformat()
    order = await db.orders.find_one_and_update(
        {"_id": ObjectId(order_id)},
        {"$set": {"status": status, "updated_at": now, **extra}},
        return_document=ReturnDocument.AFTER,
    )
    if order and status == "paid":
        claimed = await db.orders.update_one({"_id": order["_id"], "seats_counted": False}, {"$set": {"seats_counted": True}})
        if claimed.modified_count:
            await db.excursions.update_one({"_id": ObjectId(order["excursion_id"])}, {"$inc": {"seats_sold": order["quantity"]}})
            invalidate_excursions_cache()
            if order.get("coupon_code"):
                await db.coupons.update_one({"code": order["coupon_code"]}, {"$inc": {"used_count": 1}})


# ---------- App ----------
app = FastAPI()
api = APIRouter(prefix="/api")


@api.get("/")
async def root():
    status = payment_configuration_status()
    return {
        "message": "Viva Rota API",
        "payments": "configured" if status["configured"] else "unavailable",
        "payment_configuration": status,
    }


@api.get("/config")
async def config():
    status = payment_configuration_status()
    return {
        "payment_mode": "payment_api" if status["configured"] else "unavailable",
        "payment_configuration": status,
    }


@api.get("/excursions")
async def list_excursions(response: Response):
    now = datetime.now(timezone.utc).timestamp()
    response.headers["Cache-Control"] = "public, max-age=30, stale-while-revalidate=120"
    if _excursions_cache["expires_at"] > now:
        return _excursions_cache["items"]
    docs = await db.excursions.find({"active": True}).sort("date", 1).to_list(200)
    items = [excursion_out(d) for d in docs]
    _excursions_cache["expires_at"] = now + EXCURSIONS_CACHE_TTL_SECONDS
    _excursions_cache["items"] = items
    return items


@api.get("/excursions/{eid}")
async def get_excursion(eid: str):
    if not ObjectId.is_valid(eid):
        raise HTTPException(404, "Excursão não encontrada")
    doc = await db.excursions.find_one({"_id": ObjectId(eid)})
    if not doc:
        raise HTTPException(404, "Excursão não encontrada")
    return excursion_out(doc)


@api.post("/orders")
async def create_order(body: OrderIn, request: Request):
    if not body.legal_acceptance or body.legal_version != "2026-12" or not body.legal_accepted_at:
        raise HTTPException(400, "Aceite obrigatório dos Termos de Uso e da Política de Privacidade.")
    try:
        datetime.fromisoformat(body.legal_accepted_at.replace("Z", "+00:00"))
    except ValueError as exc:
        raise HTTPException(400, "Data e hora do aceite jurídico inválidas.") from exc
    require_payment_configuration()
    front = frontend_origin_for_request(request)
    if len(body.passengers) != body.quantity:
        raise HTTPException(400, "Informe os dados de todos os passageiros")
    if not ObjectId.is_valid(body.excursion_id):
        raise HTTPException(404, "Excursão não encontrada")
    exc = await db.excursions.find_one({"_id": ObjectId(body.excursion_id), "active": True})
    if not exc:
        raise HTTPException(404, "Excursão não encontrada")
    left = exc["total_seats"] - exc.get("seats_sold", 0)
    if body.quantity > left:
        raise HTTPException(409, f"Restam apenas {max(left, 0)} vagas")

    now = datetime.now(timezone.utc)
    subtotal = round(exc["price"] * body.quantity, 2)
    coupon, discount = (await apply_coupon(body.coupon, body.quantity, subtotal)) if body.coupon else (None, 0.0)
    amount = round(subtotal - discount, 2)
    order = Order(
        code="VR" + now.strftime("%y%m%d") + os.urandom(2).hex().upper(),
        excursion_id=str(exc["_id"]), excursion_title=exc["title"], excursion_date=exc["date"],
        quantity=body.quantity, unit_price=exc["price"], subtotal=subtotal, discount=discount,
        coupon_code=coupon["code"] if coupon else None, amount=amount, whatsapp=body.whatsapp,
        passengers=body.passengers, mode="payment_api", method="pix",
        created_at=now.isoformat(), updated_at=now.isoformat(),
        legal_acceptance=True,
        legal_version=body.legal_version,
        legal_accepted_at=body.legal_accepted_at,
    )
    res = await db.orders.insert_one(order.to_mongo())
    oid = str(res.inserted_id)
    buyer = body.passengers[0]

    pay_url = await create_payment_checkout(oid, order, buyer, front)
    return {"order_id": oid, "code": order.code, "mode": "live", "method": "payment_api", "redirect_url": pay_url}


class CouponIn(BaseModel):
    code: str = Field(min_length=3, max_length=20)
    kind: str = Field(default="percent", pattern="^(percent|fixed)$")
    value: float = Field(gt=0)
    min_qty: int = Field(default=1, ge=1)
    max_uses: int = Field(default=0, ge=0)
    expires_at: str = ""
    description: str = ""
    active: bool = True

    @field_validator("code")
    @classmethod
    def _code(cls, v):
        v = v.strip().upper()
        if not re.match(r"^[A-Z0-9_-]+$", v):
            raise ValueError("Código deve ter só letras, números, - ou _")
        return v


class Coupon(BaseDocument, CouponIn):
    used_count: int = 0
    created_at: str = ""


class CouponCheck(BaseModel):
    code: str
    excursion_id: str
    quantity: int = Field(ge=1, le=20)


async def apply_coupon(code: str, qty: int, subtotal: float) -> tuple[dict, float]:
    c = await db.coupons.find_one({"code": code.strip().upper(), "archived": {"$ne": True}})
    today = datetime.now(timezone.utc).date().isoformat()
    if not c or not c.get("active"):
        raise HTTPException(400, "Cupom inválido")
    if c.get("expires_at") and c["expires_at"] < today:
        raise HTTPException(400, "Cupom expirado")
    if c.get("max_uses") and c.get("used_count", 0) >= c["max_uses"]:
        raise HTTPException(400, "Cupom esgotado")
    if qty < c.get("min_qty", 1):
        raise HTTPException(400, f"Cupom válido a partir de {c['min_qty']} passageiros")
    raw = subtotal * min(c["value"], 100) / 100 if c["kind"] == "percent" else c["value"]
    return c, round(max(0.0, min(raw, subtotal - 1)), 2)


@api.post("/coupons/validate")
async def validate_coupon(body: CouponCheck):
    if not ObjectId.is_valid(body.excursion_id):
        raise HTTPException(404, "Excursão não encontrada")
    exc = await db.excursions.find_one({"_id": ObjectId(body.excursion_id), "active": True})
    if not exc:
        raise HTTPException(404, "Excursão não encontrada")
    subtotal = round(exc["price"] * body.quantity, 2)
    c, discount = await apply_coupon(body.code, body.quantity, subtotal)
    return {"code": c["code"], "kind": c["kind"], "value": c["value"], "discount": discount, "total": round(subtotal - discount, 2)}


def qr_base64(text: str) -> str:
    buf = io.BytesIO()
    qrcode.make(text, border=2).save(buf, format="PNG")
    return base64.b64encode(buf.getvalue()).decode()


def _call_payment_api(payload: dict, headers: dict, url: str) -> tuple[int, str]:
    r = httpx.post(
        url,
        json=payload,
        headers=headers,
        timeout=20,
    )
    return r.status_code, r.text


def _call_payment_verification(payload: dict, headers: dict, url: str) -> tuple[int, str]:
    r = httpx.post(
        url,
        json=payload,
        headers=headers,
        timeout=20,
    )
    return r.status_code, r.text


async def create_payment_checkout(oid: str, order: Order, buyer: Passenger, front: str) -> str:
    headers = payment_api_auth_headers()
    endpoint = configured_payment_url("PAYMENT_CREATE_CHECKOUT_URL")
    webhook_url = configured_payment_url("PAYMENT_WEBHOOK_URL", local_http=True)
    cents = max(100, int(round(float(order.amount) * 100)))
    buyer_phone = only_digits(buyer.phone)
    if buyer_phone.startswith("55") and len(buyer_phone) == 13:
        buyer_phone = buyer_phone[2:]
    payload = {
        "items": [{"quantity": 1, "price": cents, "description": f"{order.excursion_title} ({order.quantity}x)"}],
        "handle": payment_account_handle(),
        "order_nsu": oid,
        "customer": {
            "name": buyer.name,
            "email": buyer.email,
            "phone_number": "+55" + buyer_phone,
        },
    }
    payload["redirect_url"] = f"{front}/?order_nsu={oid}"
    payload["webhook_url"] = webhook_url
    try:
        status_code, body_text = await asyncio.to_thread(_call_payment_api, payload, headers, endpoint)
    except httpx.HTTPError as exc:
        logger.exception("Could not reach the configured payment API")
        await db.orders.update_one({"_id": ObjectId(oid)}, {"$set": {"status": "error"}})
        raise HTTPException(502, "Não foi possível conectar à API de pagamento. Tente novamente.") from exc
    if status_code >= 300:
        logger.error("Payment API error (%s): %s", status_code, body_text[:500])
        await db.orders.update_one({"_id": ObjectId(oid)}, {"$set": {"status": "error"}})
        raise HTTPException(502, f"A API de pagamento recusou a solicitação ({status_code}): {body_text[:160]}")
    try:
        data = json.loads(body_text)
    except json.JSONDecodeError as exc:
        logger.error("Payment API returned invalid JSON: %s", body_text[:500])
        await db.orders.update_one({"_id": ObjectId(oid)}, {"$set": {"status": "error"}})
        raise HTTPException(502, "A API de pagamento retornou uma resposta inválida. Tente novamente.") from exc
    if not isinstance(data, dict):
        logger.error("Payment API returned an unexpected response: %s", body_text[:500])
        await db.orders.update_one({"_id": ObjectId(oid)}, {"$set": {"status": "error"}})
        raise HTTPException(502, "A API de pagamento retornou uma resposta inesperada. Tente novamente.")
    pay_url = data.get("url")
    if not isinstance(pay_url, str) or not re.match(r"^https?://", pay_url):
        logger.error("Payment API response missing a valid checkout URL: %s", body_text[:500])
        await db.orders.update_one({"_id": ObjectId(oid)}, {"$set": {"status": "error"}})
        raise HTTPException(502, "A API de pagamento não retornou um link de checkout válido.")
    await db.orders.update_one({"_id": ObjectId(oid)}, {"$set": {
        "payment_id": str(data.get("slug") or ""),
        "slug": str(data.get("slug") or "") or None,
        "receipt_url": data.get("receipt_url"),
        "payment_method": "payment_api",
        "pix_ticket_url": pay_url,
    }})
    return pay_url


def public_order(o: dict) -> dict:
    d = Order.from_mongo(o).model_dump()
    keys = ("id", "code", "excursion_title", "excursion_date", "quantity", "amount", "subtotal", "discount", "coupon_code", "status", "mode", "method", "payment_method", "whatsapp",
            "pix_qr_code", "pix_qr_base64", "pix_ticket_url", "pix_expires_at", "receipt_url")
    return {k: d[k] for k in keys} | {
        "passenger_names": [p["name"] for p in d["passengers"]]}


@api.get("/orders/{oid}/status")
async def order_status(oid: str, payment_id: Optional[str] = None):
    if not ObjectId.is_valid(oid):
        raise HTTPException(404, "Pedido não encontrado")
    try:
        o = await asyncio.wait_for(db.orders.find_one({"_id": ObjectId(oid)}), timeout=10)
    except asyncio.TimeoutError as exc:
        raise HTTPException(504, "A consulta do pedido excedeu o tempo limite. Tente novamente.") from exc
    if not o:
        raise HTTPException(404, "Pedido não encontrado")
    return public_order(o)


@api.post("/orders/{oid}/demo-pay")
async def demo_pay(oid: str):
    if payment_is_configured():
        raise HTTPException(403, "Modo demonstração desativado")
    if not ObjectId.is_valid(oid):
        raise HTTPException(404, "Pedido não encontrado")
    o = await db.orders.find_one({"_id": ObjectId(oid), "mode": "demo"})
    if not o:
        raise HTTPException(404, "Pedido não encontrado")
    await set_order_status(oid, "paid", {"payment_method": "demo"})
    return public_order(await db.orders.find_one({"_id": ObjectId(oid)}))


# ---------- Admin ----------
@api.post("/auth/login")
async def login(body: LoginIn, request: Request, response: Response):
    email = body.email.strip().lower()
    ident = f"{request.client.host if request.client else 'x'}:{email}"
    att = await db.login_attempts.find_one({"identifier": ident})
    if att and att.get("count", 0) >= 5 and att.get("locked_until", "") > datetime.now(timezone.utc).isoformat():
        raise HTTPException(429, "Muitas tentativas. Tente novamente em 15 minutos.")
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(body.password, user["password_hash"]):
        await db.login_attempts.update_one({"identifier": ident}, {"$inc": {"count": 1}, "$set": {
            "locked_until": (datetime.now(timezone.utc) + timedelta(minutes=15)).isoformat()}}, upsert=True)
        raise HTTPException(401, "E-mail ou senha incorretos")
    await db.login_attempts.delete_many({"identifier": ident})
    token = create_token(str(user["_id"]), email)
    forwarded_proto = request.headers.get("x-forwarded-proto", "").lower()
    secure = request.url.scheme == "https" or forwarded_proto == "https"
    response.set_cookie(
        "access_token",
        token,
        httponly=True,
        secure=secure,
        samesite="none" if secure else "lax",
        max_age=43200,
        path="/",
    )
    return {"token": token, "user": {"id": str(user["_id"]), "email": email, "name": user.get("name", "Admin"), "role": user["role"]}}


@api.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    return {"ok": True}


@api.get("/auth/me")
async def me(user: dict = Depends(current_admin)):
    return user


@api.get("/admin/excursions")
async def admin_excursions(_: dict = Depends(current_admin)):
    docs = await db.excursions.find({"archived": {"$ne": True}}).sort("date", 1).to_list(500)
    return [excursion_out(d) for d in docs]


@api.get("/admin/excursions/archived")
async def admin_archived_excursions(_: dict = Depends(current_admin)):
    docs = await db.excursions.find({"archived": True}).sort("date", 1).to_list(500)
    items = [excursion_out(doc) for doc in docs]
    for item, doc in zip(items, docs):
        item["active"] = doc.get("archived_active", True)
    return items


@api.post("/admin/excursions")
async def admin_create_excursion(body: ExcursionIn, _: dict = Depends(current_admin)):
    exc = Excursion(**body.model_dump(), created_at=datetime.now(timezone.utc).isoformat())
    res = await db.excursions.insert_one(exc.to_mongo())
    invalidate_excursions_cache()
    return excursion_out(await db.excursions.find_one({"_id": res.inserted_id}))


@api.put("/admin/excursions/{eid}")
async def admin_update_excursion(eid: str, body: ExcursionIn, _: dict = Depends(current_admin)):
    if not ObjectId.is_valid(eid):
        raise HTTPException(404, "Excursão não encontrada")
    excursion_id = ObjectId(eid)
    existing = await db.excursions.find_one({"_id": excursion_id})
    if not existing:
        raise HTTPException(404, "Excursão não encontrada")
    updates = body.model_dump()
    if existing.get("archived"):
        updates["archived_active"] = body.active
        updates["active"] = False
    doc = await db.excursions.find_one_and_update(
        {"_id": excursion_id},
        {"$set": updates},
        return_document=ReturnDocument.AFTER,
    )
    if not doc:
        raise HTTPException(404, "Excursão não encontrada")
    invalidate_excursions_cache()
    return excursion_out(doc)


@api.patch("/admin/excursions/{eid}/seats")
async def admin_update_seats(eid: str, body: SeatUpdateIn, _: dict = Depends(current_admin)):
    if not ObjectId.is_valid(eid):
        raise HTTPException(404, "Excursão não encontrada")
    doc = await db.excursions.find_one({"_id": ObjectId(eid), "archived": {"$ne": True}})
    if not doc:
        raise HTTPException(404, "Excursão não encontrada")
    total = int(doc["total_seats"])
    sold = int(doc.get("seats_sold", 0))
    current_left = max(total - sold, 0)
    if body.seats_left is not None:
        target_left = body.seats_left
    elif body.delta is not None:
        target_left = current_left + body.delta
    else:
        raise HTTPException(400, "Informe um ajuste ou a quantidade direta de vagas.")
    if target_left < 0:
        raise HTTPException(400, "Não é possível deixar vagas negativas.")
    if target_left > total:
        raise HTTPException(400, "A quantidade de vagas não pode exceder o total da excursão.")
    updated = await db.excursions.find_one_and_update(
        {"_id": ObjectId(eid)},
        {"$set": {"seats_sold": total - target_left}},
        return_document=ReturnDocument.AFTER,
    )
    invalidate_excursions_cache()
    return excursion_out(updated)


@api.delete("/admin/excursions/{eid}")
async def admin_delete_excursion(eid: str, _: dict = Depends(current_admin)):
    if not ObjectId.is_valid(eid):
        raise HTTPException(404, "Excursão não encontrada")
    excursion_id = ObjectId(eid)
    excursion = await db.excursions.find_one({"_id": excursion_id})
    if not excursion:
        raise HTTPException(404, "Excursão não encontrada")
    await db.excursions.update_one(
        {"_id": excursion_id},
        {"$set": {
            "archived": True,
            "archived_active": excursion.get("active", True),
            "active": False,
        }},
    )
    invalidate_excursions_cache()
    return {"ok": True}


@api.patch("/admin/excursions/{eid}/restore")
async def admin_restore_excursion(eid: str, _: dict = Depends(current_admin)):
    if not ObjectId.is_valid(eid):
        raise HTTPException(404, "Excursão não encontrada")
    excursion_id = ObjectId(eid)
    excursion = await db.excursions.find_one({"_id": excursion_id, "archived": True})
    if not excursion:
        raise HTTPException(404, "Excursão arquivada não encontrada")
    restored = await db.excursions.find_one_and_update(
        {"_id": excursion_id, "archived": True},
        {
            "$set": {
                "archived": False,
                "active": excursion.get("archived_active", True),
            },
            "$unset": {"archived_active": ""},
        },
        return_document=ReturnDocument.AFTER,
    )
    if not restored:
        raise HTTPException(404, "Excursão arquivada não encontrada")
    invalidate_excursions_cache()
    return excursion_out(restored)


@api.delete("/admin/excursions/{eid}/permanent")
async def admin_permanently_delete_excursion(eid: str, _: dict = Depends(current_admin)):
    if not ObjectId.is_valid(eid):
        raise HTTPException(404, "Excursão não encontrada")
    result = await db.excursions.delete_one({"_id": ObjectId(eid), "archived": True})
    if result.deleted_count == 0:
        raise HTTPException(404, "Excursão arquivada não encontrada")
    invalidate_excursions_cache()
    return {"ok": True}


@api.get("/admin/coupons")
async def admin_coupons(_: dict = Depends(current_admin)):
    docs = await db.coupons.find({"archived": {"$ne": True}}).sort("created_at", -1).to_list(500)
    return [Coupon.from_mongo(d).model_dump() for d in docs]


@api.post("/admin/coupons")
async def admin_create_coupon(body: CouponIn, _: dict = Depends(current_admin)):
    if body.kind == "percent" and body.value > 100:
        raise HTTPException(400, "Percentual máximo é 100")
    existing = await db.coupons.find_one({"code": body.code})
    if existing and not existing.get("archived"):
        raise HTTPException(409, "Já existe um cupom com esse código")
    if existing:
        await db.coupons.update_one({"_id": existing["_id"]}, {"$set": {**body.model_dump(), "archived": False}})
        return Coupon.from_mongo(await db.coupons.find_one({"_id": existing["_id"]})).model_dump()
    c = Coupon(**body.model_dump(), created_at=datetime.now(timezone.utc).isoformat())
    res = await db.coupons.insert_one(c.to_mongo())
    return Coupon.from_mongo(await db.coupons.find_one({"_id": res.inserted_id})).model_dump()


@api.put("/admin/coupons/{cid}")
async def admin_update_coupon(cid: str, body: CouponIn, _: dict = Depends(current_admin)):
    if not ObjectId.is_valid(cid):
        raise HTTPException(404, "Cupom não encontrado")
    if body.kind == "percent" and body.value > 100:
        raise HTTPException(400, "Percentual máximo é 100")
    clash = await db.coupons.find_one({"code": body.code, "_id": {"$ne": ObjectId(cid)}})
    if clash:
        raise HTTPException(409, "Já existe um cupom com esse código")
    doc = await db.coupons.find_one_and_update({"_id": ObjectId(cid)}, {"$set": body.model_dump()}, return_document=ReturnDocument.AFTER)
    if not doc:
        raise HTTPException(404, "Cupom não encontrado")
    return Coupon.from_mongo(doc).model_dump()


@api.delete("/admin/coupons/{cid}")
async def admin_archive_coupon(cid: str, _: dict = Depends(current_admin)):
    if not ObjectId.is_valid(cid):
        raise HTTPException(404, "Cupom não encontrado")
    await db.coupons.update_one({"_id": ObjectId(cid)}, {"$set": {"archived": True, "active": False}})
    return {"ok": True}


@api.get("/admin/orders")
async def admin_orders(_: dict = Depends(current_admin)):
    docs = await db.orders.find({}).sort("created_at", -1).to_list(1000)
    return [Order.from_mongo(d).model_dump() for d in docs]


@api.post("/admin/orders/{oid}/verify-payment")
async def admin_verify_payment(oid: str, request: Request, _: dict = Depends(current_admin)):
    try:
        raw_body = await request.body()
        body = json.loads(raw_body) if raw_body else {}
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise HTTPException(400, "Dados de verificação inválidos") from exc
    if not isinstance(body, dict):
        raise HTTPException(400, "Dados de verificação inválidos")

    query = request.query_params
    order_nsu = str(body.get("order_nsu") or query.get("order_nsu") or oid)
    if not ObjectId.is_valid(order_nsu):
        raise HTTPException(404, "Pedido não encontrado")
    oid = order_nsu
    if not ObjectId.is_valid(oid):
        raise HTTPException(404, "Pedido não encontrado")
    order = await db.orders.find_one({"_id": ObjectId(oid), "mode": "payment_api"})
    if not order:
        raise HTTPException(404, "Pedido não encontrado")

    transaction_nsu = str(
        body.get("transaction_nsu")
        or query.get("transaction_nsu")
        or order.get("transaction_nsu")
        or ""
    )
    slug = str(
        body.get("slug")
        or body.get("invoice_slug")
        or query.get("slug")
        or query.get("invoice_slug")
        or order.get("slug")
        or order.get("payment_id")
        or ""
    )
    receipt_url = str(
        body.get("receipt_url")
        or query.get("receipt_url")
        or order.get("receipt_url")
        or ""
    )
    return Order.from_mongo(await confirm_payment(
        oid,
        transaction_nsu,
        slug,
        receipt_url,
        handle="vivarotaviagens",
        verification_urls=[PAYMENT_CHECK_FALLBACK_URL],
        require_identifiers=False,
    )).model_dump()


@api.delete("/admin/orders/{oid}")
async def admin_delete_order(
    oid: str,
    body: OrderDeleteIn,
    _: dict = Depends(current_admin),
):
    if not ObjectId.is_valid(oid):
        raise HTTPException(404, "Pedido não encontrado")
    expected_code = os.environ.get("ORDER_DELETE_AUTH_CODE", "").strip()
    if not expected_code:
        logger.error("ORDER_DELETE_AUTH_CODE is not configured")
        raise HTTPException(503, "Exclusão indisponível: configure a senha de autorização no servidor.")
    if not hmac.compare_digest(body.authorization_code.encode(), expected_code.encode()):
        raise HTTPException(403, "Senha de autorização incorreta")
    result = await db.orders.delete_one({"_id": ObjectId(oid)})
    if result.deleted_count == 0:
        raise HTTPException(404, "Pedido não encontrado")
    return {"ok": True}


@api.get("/admin/stats")
async def admin_stats(_: dict = Depends(current_admin)):
    paid = await db.orders.find({"status": "paid"}).to_list(5000)
    today = datetime.now(timezone.utc).date().isoformat()
    nxt = await db.excursions.find_one({"active": True, "date": {"$gte": today}}, sort=[("date", 1)])
    return {
        "revenue": round(sum(o["amount"] for o in paid), 2),
        "seats_sold": sum(o["quantity"] for o in paid),
        "paid_orders": len(paid),
        "pending_orders": await db.orders.count_documents({"status": "pending"}),
        "active_excursions": await db.excursions.count_documents({"active": True}),
        "next_departure": {"title": nxt["title"], "date": nxt["date"]} if nxt else None,
        "payment_mode": "payment_api" if payment_is_configured() else "unavailable",
    }


app.include_router(api)

app.add_middleware(GZipMiddleware, minimum_size=500)

cors_origins = []
for variable in ("FRONTEND_URL", "CORS_ORIGINS"):
    for configured_origin in os.environ.get(variable, "").split(","):
        origin = configured_origin.strip().rstrip("/")
        if origin and origin not in cors_origins:
            cors_origins.append(origin)

if not cors_origins:
    cors_origins = ["http://localhost:3000"]

vercel_origin = "https://viva-rota-vendas.vercel.app"
if vercel_origin not in cors_origins:
    cors_origins.append(vercel_origin)

vercel_preview_origin_regex = r"^https://viva-rota-vendas(?:-[a-z0-9-]+)*\.vercel\.app$"

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=cors_origins,
    allow_origin_regex=vercel_preview_origin_regex,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
    max_age=600,
)

IMG = "https://images.unsplash.com/{}?crop=entropy&cs=srgb&fm=jpg&q=85&w=1600"
SEED = [
    {"title": "Arraial do Cabo", "destination": "Região dos Lagos · RJ", "tagline": "O Caribe brasileiro em um bate-volta",
     "description": "Passeio de barco pelas praias de água cristalina, Prainhas do Pontal do Atalaia e tempo livre para mergulho. (Texto de exemplo — edite no painel.)",
     "image": IMG.format("photo-1587646534144-abd34fe0455f"), "date": "2027-01-16", "boarding_time": "04:30",
     "meeting_point": "[Ponto de embarque]", "duration": "1 dia", "price": 189.0, "total_seats": 46,
     "includes": ["Transporte executivo", "Passeio de barco", "Guia acompanhante", "Seguro viagem"],
     "itinerary": [{"time": "04:30", "title": "Embarque"}, {"time": "09:30", "title": "Chegada e passeio de barco"}, {"time": "14:00", "title": "Tempo livre no Pontal"}, {"time": "17:00", "title": "Retorno"}]},
    {"title": "Ilha Grande de Escuna", "destination": "Angra dos Reis · RJ", "tagline": "Lagoas verdes e azuis a bordo",
     "description": "Navegação de escuna pela Lagoa Azul, Lagoa Verde e praias da baía de Angra. (Texto de exemplo — edite no painel.)",
     "image": IMG.format("photo-1762353853326-20cc0b74e952"), "date": "2027-02-06", "boarding_time": "05:00",
     "meeting_point": "[Ponto de embarque]", "duration": "1 dia", "price": 229.0, "total_seats": 40,
     "includes": ["Transporte executivo", "Passeio de escuna", "Guia acompanhante"],
     "itinerary": [{"time": "05:00", "title": "Embarque"}, {"time": "10:00", "title": "Escuna pelas lagoas"}, {"time": "16:30", "title": "Retorno"}]},
    {"title": "Foz do Iguaçu", "destination": "Paraná", "tagline": "Expedição às Cataratas",
     "description": "Três dias entre as Cataratas, o Parque Nacional e o Marco das Três Fronteiras. (Texto de exemplo — edite no painel.)",
     "image": IMG.format("photo-1566925068640-79b2cdba4491"), "date": "2027-03-12", "boarding_time": "20:00",
     "meeting_point": "[Ponto de embarque]", "duration": "4 dias", "price": 1290.0, "total_seats": 42,
     "includes": ["Transporte executivo", "Hospedagem", "Café da manhã", "Guia acompanhante", "Seguro viagem"],
     "itinerary": [{"time": "Dia 1", "title": "Saída noturna"}, {"time": "Dia 2", "title": "Cataratas lado brasileiro"}, {"time": "Dia 3", "title": "Parque das Aves e Três Fronteiras"}, {"time": "Dia 4", "title": "Retorno"}]},
    {"title": "Trilha do Mirante", "destination": "Costa Verde · RJ", "tagline": "Trilha leve com vista para o mar",
     "description": "Caminhada guiada até um mirante sobre enseadas preservadas, com parada para banho de mar. (Texto de exemplo — edite no painel.)",
     "image": IMG.format("photo-1664834681908-7ee473dfdec4"), "date": "2027-04-03", "boarding_time": "05:30",
     "meeting_point": "[Ponto de embarque]", "duration": "1 dia", "price": 149.0, "total_seats": 30,
     "includes": ["Transporte", "Guia de trilha", "Kit lanche"],
     "itinerary": [{"time": "05:30", "title": "Embarque"}, {"time": "09:00", "title": "Início da trilha"}, {"time": "13:00", "title": "Praia"}, {"time": "17:00", "title": "Retorno"}]},
    {"title": "Búzios ao Pôr do Sol", "destination": "Armação dos Búzios · RJ", "tagline": "Orla Bardot, barco e fim de tarde dourado",
     "description": "Passeio de barco pelas praias de Búzios e tempo livre na Rua das Pedras. (Texto de exemplo — edite no painel.)",
     "image": IMG.format("photo-1544989163-df6cdad98651"), "date": "2027-05-08", "boarding_time": "05:00",
     "meeting_point": "[Ponto de embarque]", "duration": "1 dia", "price": 199.0, "total_seats": 46,
     "includes": ["Transporte executivo", "Passeio de barco", "Guia acompanhante"],
     "itinerary": [{"time": "05:00", "title": "Embarque"}, {"time": "10:00", "title": "Passeio de barco"}, {"time": "15:00", "title": "Rua das Pedras"}, {"time": "18:00", "title": "Retorno"}]},
]


async def seed():
    email = os.environ["ADMIN_EMAIL"].strip().lower()
    configured_password = os.environ["ADMIN_PASSWORD"]
    if not email or not configured_password:
        raise RuntimeError("ADMIN_EMAIL e ADMIN_PASSWORD devem estar configurados.")

    existing = await db.users.find_one({"email": email})
    if not existing:
        existing = await db.users.find_one({
            "email": {"$regex": rf"^\s*{re.escape(email)}\s*$", "$options": "i"}
        })
    if not existing:
        await db.users.insert_one({"email": email, "password_hash": hash_password(configured_password),
                                   "name": "Admin", "role": "admin", "created_at": datetime.now(timezone.utc).isoformat()})
    else:
        updates = {"email": email, "role": "admin"}
        if not verify_password(configured_password, existing.get("password_hash", "")):
            updates["password_hash"] = hash_password(configured_password)
        await db.users.update_one(
            {"_id": existing["_id"]},
            {"$set": updates},
        )
    if False:
        now = datetime.now(timezone.utc).isoformat()
        for s in SEED:
            await db.excursions.insert_one(Excursion(**s, created_at=now).to_mongo())


@app.on_event("startup")
async def startup():
    app.state.index_task = asyncio.create_task(ensure_indexes())
    await seed()


@app.on_event("shutdown")
async def shutdown():
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()




@api.post("/webhooks/payment")
async def payment_webhook(request: Request):
    try:
        body = await request.json()
    except ValueError as exc:
        raise HTTPException(400, "Corpo do webhook inválido") from exc
    if not isinstance(body, dict):
        raise HTTPException(400, "Corpo do webhook inválido")
    oid = str(body.get("order_nsu") or "")
    if not ObjectId.is_valid(oid):
        raise HTTPException(400, "Pedido inválido no webhook")
    await confirm_payment(
        oid,
        str(body.get("transaction_nsu") or ""),
        str(body.get("invoice_slug") or body.get("slug") or ""),
        str(body.get("receipt_url") or ""),
    )
    return {"success": True}


@api.post("/orders/{oid}/confirm-return")
async def confirm_payment_return(oid: str, request: Request):
    if not ObjectId.is_valid(oid):
        raise HTTPException(404, "Pedido não encontrado")
    try:
        body = await request.json()
    except ValueError as exc:
        raise HTTPException(400, "Dados de confirmação inválidos") from exc
    if not isinstance(body, dict) or str(body.get("order_nsu") or "") != oid:
        raise HTTPException(400, "Referência do pedido inválida")
    order = await confirm_payment(
        oid,
        str(body.get("transaction_nsu") or ""),
        str(body.get("slug") or body.get("invoice_slug") or ""),
        str(body.get("receipt_url") or ""),
    )
    return public_order(order)


@api.post("/orders/{order_nsu}/confirm-by-client")
async def confirm_payment_by_client(order_nsu: str, request: Request):
    if not ObjectId.is_valid(order_nsu):
        raise HTTPException(404, "Pedido não encontrado")
    try:
        raw_body = await request.body()
        body = json.loads(raw_body) if raw_body else {}
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise HTTPException(400, "Dados de confirmação inválidos") from exc
    if not isinstance(body, dict):
        raise HTTPException(400, "Dados de confirmação inválidos")

    order_id = ObjectId(order_nsu)
    order = await db.orders.find_one({"_id": order_id, "mode": "payment_api"})
    if not order:
        raise HTTPException(404, "Pedido não encontrado")

    query = request.query_params
    transaction_nsu = str(
        body.get("transaction_nsu")
        or query.get("transaction_nsu")
        or order.get("transaction_nsu")
        or ""
    )
    slug = str(
        body.get("slug")
        or body.get("invoice_slug")
        or query.get("slug")
        or query.get("invoice_slug")
        or order.get("slug")
        or order.get("payment_id")
        or ""
    )
    receipt_url = str(
        body.get("receipt_url")
        or query.get("receipt_url")
        or order.get("receipt_url")
        or ""
    )
    reported_status = body.get("status") or query.get("status")
    if reported_status:
        await db.orders.update_one(
            {"_id": order_id},
            {"$set": {"client_reported_status": str(reported_status)[:100]}},
        )

    confirmed_order = await confirm_payment(
        order_nsu,
        transaction_nsu,
        slug,
        receipt_url,
        require_identifiers=False,
    )
    return public_order(confirmed_order)


async def confirm_payment(
    oid: str,
    transaction_nsu: str,
    slug: str,
    receipt_url: str = "",
    *,
    handle: Optional[str] = None,
    verification_urls: Optional[list[str]] = None,
    require_identifiers: bool = True,
) -> dict:
    if require_identifiers and (not transaction_nsu or not slug):
        raise HTTPException(400, "Dados de pagamento incompletos")
    account_handle = handle or payment_account_handle()
    if not payment_api_key() or not account_handle:
        raise HTTPException(503, "Pagamento indisponível: configure PAYMENT_API_KEY e PAYMENT_ACCOUNT_HANDLE.")
    headers = payment_api_auth_headers()
    try:
        order = await asyncio.wait_for(
            db.orders.find_one({"_id": ObjectId(oid), "mode": "payment_api"}),
            timeout=10,
        )
    except asyncio.TimeoutError as exc:
        raise HTTPException(504, "A consulta do pedido excedeu o tempo limite. Tente novamente.") from exc
    if not order:
        raise HTTPException(404, "Pedido não encontrado")

    transaction_nsu = transaction_nsu or str(order.get("transaction_nsu") or "")
    slug = slug or str(order.get("slug") or order.get("payment_id") or "")
    receipt_url = receipt_url or str(order.get("receipt_url") or "")
    payment_details = {}
    if transaction_nsu:
        payment_details["transaction_nsu"] = transaction_nsu
    if slug:
        payment_details["slug"] = slug
    if receipt_url:
        payment_details["receipt_url"] = receipt_url
    if payment_details:
        await db.orders.update_one({"_id": ObjectId(oid)}, {"$set": payment_details})

    payload = {"handle": account_handle, "order_nsu": oid}
    if transaction_nsu:
        payload["transaction_nsu"] = transaction_nsu
    if slug:
        payload["slug"] = slug
    payment = None
    last_error = None
    for verification_url in verification_urls or payment_verification_urls():
        try:
            status_code, body_text = await asyncio.wait_for(
                asyncio.to_thread(
                    _call_payment_verification, payload, headers, verification_url
                ),
                timeout=25,
            )
        except asyncio.TimeoutError as exc:
            last_error = exc
            logger.warning(
                "Payment verification failed: HTTP unavailable; body=request timed out (%s)",
                verification_url,
            )
            continue
        except httpx.HTTPError as exc:
            last_error = exc
            response = getattr(exc, "response", None)
            response_status = response.status_code if response else "unavailable"
            response_body = response.text[:500] if response else str(exc)[:500]
            logger.warning(
                "Payment verification failed: HTTP %s; body=%s",
                response_status,
                response_body,
            )
            continue
        if status_code >= 300:
            last_error = HTTPException(502, "A API de pagamento não conseguiu confirmar o pagamento.")
            logger.error("Payment verification failed: HTTP %s; body=%s", status_code, body_text[:500])
            continue
        try:
            payment = json.loads(body_text)
            break
        except json.JSONDecodeError as exc:
            last_error = exc
            logger.error("Payment verification failed: HTTP %s; invalid JSON body=%s", status_code, body_text[:500])
    if payment is None:
        if isinstance(last_error, asyncio.TimeoutError):
            raise HTTPException(504, "A verificação do pagamento excedeu o tempo limite. Tente novamente.") from last_error
        logger.error("Could not verify payment with either payment API URL: %s", last_error)
        raise HTTPException(502, "Não foi possível confirmar o pagamento.") from last_error

    payment_sections = []
    pending_sections = [payment] if isinstance(payment, dict) else []
    while pending_sections:
        section = pending_sections.pop(0)
        payment_sections.append(section)
        pending_sections.extend(
            section[key]
            for key in ("data", "payment", "order")
            if isinstance(section.get(key), dict)
        )
    response_receipt = next(
        (section.get("receipt_url") for section in payment_sections if section.get("receipt_url")),
        "",
    )
    provider_receipt_found = bool(response_receipt)
    receipt_url = str(response_receipt or receipt_url or "")
    if receipt_url:
        await db.orders.update_one(
            {"_id": ObjectId(oid)},
            {"$set": {"receipt_url": receipt_url}},
        )
    paid_statuses = {"paid", "succeeded", "success", "completed", "approved"}
    confirmed = any(
        section.get("paid") is True
        or str(section.get("status") or "").strip().lower() in paid_statuses
        for section in payment_sections
    )
    response_transaction_nsu = next(
        (section.get("transaction_nsu") for section in payment_sections if section.get("transaction_nsu")),
        "",
    )
    response_slug = next(
        (section.get("slug") or section.get("invoice_slug") for section in payment_sections if section.get("slug") or section.get("invoice_slug")),
        "",
    )
    transaction_nsu = str(response_transaction_nsu or transaction_nsu or "")
    slug = str(response_slug or slug or "")
    if receipt_url or transaction_nsu or slug:
        await db.orders.update_one(
            {"_id": ObjectId(oid)},
            {"$set": {
                **({"receipt_url": receipt_url} if receipt_url else {}),
                **({"transaction_nsu": transaction_nsu} if transaction_nsu else {}),
                **({"slug": slug} if slug else {}),
            }},
        )
    if confirmed or provider_receipt_found:
        await set_order_status(oid, "paid", {
            **({"payment_id": transaction_nsu} if transaction_nsu else {}),
            "payment_method": str(next(
                (section.get("capture_method") for section in payment_sections if section.get("capture_method")),
                "payment_api",
            )),
            "status_detail": "approved",
        })
    try:
        updated_order = await asyncio.wait_for(
            db.orders.find_one({"_id": ObjectId(oid)}),
            timeout=10,
        )
    except asyncio.TimeoutError as exc:
        raise HTTPException(504, "A consulta do pedido excedeu o tempo limite. Tente novamente.") from exc
    if not updated_order:
        raise HTTPException(404, "Pedido não encontrado")
    return updated_order









