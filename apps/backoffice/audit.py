from .models import ActivityLog


def client_ip(request) -> str | None:
    if request is None:
        return None
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR")
    return (forwarded.split(",")[0].strip() if forwarded else request.META.get("REMOTE_ADDR")) or None


def record(request, action: str, module: str, description: str, *, obj=None, changes: dict | None = None, user=None) -> ActivityLog:
    """Write one audit entry. `request` may be None (e.g. management commands) if `user` is given."""
    actor = user or (request.user if request is not None and request.user.is_authenticated else None)
    return ActivityLog.objects.create(
        actor=actor,
        actor_email=getattr(actor, "email", "") or "",
        action=action,
        module=module,
        object_type=obj.__class__.__name__ if obj is not None else "",
        object_id=str(getattr(obj, "pk", "") or "") if obj is not None else "",
        object_repr=str(obj)[:200] if obj is not None else "",
        description=description[:500],
        changes=changes or {},
        ip_address=client_ip(request),
    )


def diff(instance, data: dict, fields) -> dict:
    """{field: [old, new]} for fields whose value changes, for the audit log."""
    out = {}
    for f in fields:
        if f in data:
            old = getattr(instance, f, None)
            old = getattr(old, "pk", old)
            new = getattr(data[f], "pk", data[f])
            if str(old) != str(new):
                out[f] = [None if old is None else str(old), None if new is None else str(new)]
    return out
