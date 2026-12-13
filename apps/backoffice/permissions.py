from rest_framework.permissions import SAFE_METHODS, BasePermission

from apps.users.roles import MANAGE, VIEW, can


class ModuleAccess(BasePermission):
    """
    Views set `module = "products"` etc. Reading needs view access to that module,
    anything else needs manage access. Customers never pass.
    """

    message = "You don't have access to this part of the dashboard."

    def has_permission(self, request, view):
        module = getattr(view, "module", None)
        if not module:
            return False
        level = VIEW if request.method in SAFE_METHODS else MANAGE
        return can(request.user, module, level)
