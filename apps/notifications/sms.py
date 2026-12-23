"""SMS sending. The default backend only logs messages. Point SMS_BACKEND at a provider class with a
`send(phone: str, message: str, sender: str) -> None` method (e.g. for Hubtel, Arkesel or mNotify) to send for real."""

import logging

from django.conf import settings
from django.utils.module_loading import import_string

log = logging.getLogger("samchael.sms")


class ConsoleBackend:
    def send(self, phone: str, message: str, sender: str) -> None:
        log.info("SMS to %s from %s: %s", phone, sender or "-", message)


def send_sms(phone: str, message: str) -> None:
    from apps.store.models import StoreSettings

    store = StoreSettings.get()
    if not store.customer_order_sms or not phone:
        return
    try:
        import_string(settings.SMS_BACKEND)().send(phone, message[:459], store.sms_sender_id or store.store_name[:11])
    except Exception:  # never let a failed SMS break an order
        log.exception("SMS to %s failed", phone)
