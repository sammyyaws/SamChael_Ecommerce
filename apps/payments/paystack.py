"""Minimal Paystack client (https://paystack.com/docs/api/). Amounts are sent in the currency's minor unit."""

import hashlib
import hmac
import json
import urllib.error
import urllib.request
from decimal import Decimal

from django.conf import settings

API = "https://api.paystack.co"


class PaystackError(Exception):
    pass


def is_configured() -> bool:
    return bool(settings.PAYSTACK_SECRET_KEY)


def to_minor(amount: Decimal) -> int:
    return int((Decimal(amount) * 100).quantize(Decimal("1")))


def from_minor(value: int) -> Decimal:
    return (Decimal(value) / 100).quantize(Decimal("0.01"))


def _request(method: str, path: str, body: dict | None = None) -> dict:
    if not is_configured():
        raise PaystackError("Online payments aren't set up yet.")
    req = urllib.request.Request(
        API + path,
        method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"Authorization": f"Bearer {settings.PAYSTACK_SECRET_KEY}", "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as res:
            data = json.loads(res.read())
    except urllib.error.HTTPError as e:
        try:
            data = json.loads(e.read())
        except ValueError:
            data = {}
        raise PaystackError(data.get("message") or f"Paystack error {e.code}") from e
    except (urllib.error.URLError, TimeoutError) as e:
        raise PaystackError("We couldn't reach the payment provider. Please try again.") from e
    if not data.get("status"):
        raise PaystackError(data.get("message") or "Payment provider error.")
    return data["data"]


def initialize(*, email: str, amount: Decimal, currency: str, reference: str, callback_url: str, channels: list[str], metadata: dict) -> dict:
    return _request(
        "POST",
        "/transaction/initialize",
        {
            "email": email,
            "amount": to_minor(amount),
            "currency": currency,
            "reference": reference,
            "callback_url": callback_url,
            "channels": channels,
            "metadata": metadata,
        },
    )


def verify(reference: str) -> dict:
    return _request("GET", f"/transaction/verify/{reference}")


def refund(*, transaction: str, amount: Decimal | None, note: str = "") -> dict:
    body = {"transaction": transaction, "merchant_note": note[:200]}
    if amount is not None:
        body["amount"] = to_minor(amount)
    return _request("POST", "/refund", body)


def valid_signature(raw_body: bytes, signature: str) -> bool:
    if not is_configured() or not signature:
        return False
    expected = hmac.new(settings.PAYSTACK_SECRET_KEY.encode(), raw_body, hashlib.sha512).hexdigest()
    return hmac.compare_digest(expected, signature)
