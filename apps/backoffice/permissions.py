from rest_framework.permissions import SAFE_METHODS, BasePermission

from apps.users.roles import MANAGE, VIEW, can


class ModuleAccess(BasePermission):
    """
    Views set `module = "products"` etc. Reading needs view access to that module,
    anything else needs manage access. Customers never pass.
    """

    message = "You don't have access to this part of the dashboard."

    def has_permission(self, request, view):
        # A viewset can send some actions to another module, e.g. {"refund": "payments"}.
        module = getattr(view, "action_modules", {}).get(getattr(view, "action", None), getattr(view, "module", None))
        if not module:
            return False
        # Some POSTs only touch the user's own state (e.g. marking notifications read) and need view access only.
        own_state = getattr(view, "action", None) in getattr(view, "view_level_actions", ())
        level = VIEW if request.method in SAFE_METHODS or own_state else MANAGE
        return can(request.user, module, level)
