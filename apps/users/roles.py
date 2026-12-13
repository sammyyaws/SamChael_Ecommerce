"""Staff roles and what each role can do in the admin dashboard.

Access is per module, at one of two levels:
  "view"   – can open the module and read its data
  "manage" – can also create, edit and delete

A super admin can override a staff member's access with `User.admin_modules`
(same shape as the role defaults), e.g. to give one order manager inventory access.
"""

from django.db import models


class Role(models.TextChoices):
    SUPER_ADMIN = "super_admin", "Super Admin"
    STORE_MANAGER = "store_manager", "Store Manager"
    ORDER_MANAGER = "order_manager", "Order Manager"
    INVENTORY_MANAGER = "inventory_manager", "Inventory Manager"
    FINANCE_MANAGER = "finance_manager", "Finance Manager"


VIEW = "view"
MANAGE = "manage"
LEVELS = (VIEW, MANAGE)

MODULES = {
    "dashboard": "Overview",
    "products": "Products",
    "categories": "Categories",
    "orders": "Orders",
    "inventory": "Inventory",
    "customers": "Customers",
    "staff": "Staff & Roles",
    "activity": "Activity Log",
}

ROLE_DESCRIPTIONS = {
    Role.SUPER_ADMIN: "Full access to everything, including staff and permissions.",
    Role.STORE_MANAGER: "Manages products, categories, orders, inventory and customers.",
    Role.ORDER_MANAGER: "Manages customer orders, delivery and pickup.",
    Role.INVENTORY_MANAGER: "Manages stock levels and inventory movements.",
    Role.FINANCE_MANAGER: "Views orders, customers and sales figures (payments and refunds come with the payment integration).",
}

ROLE_ACCESS: dict[str, dict[str, str]] = {
    Role.SUPER_ADMIN: {m: MANAGE for m in MODULES},
    Role.STORE_MANAGER: {
        "dashboard": VIEW,
        "products": MANAGE,
        "categories": MANAGE,
        "orders": MANAGE,
        "inventory": MANAGE,
        "customers": MANAGE,
    },
    Role.ORDER_MANAGER: {"dashboard": VIEW, "orders": MANAGE, "customers": VIEW, "products": VIEW},
    Role.INVENTORY_MANAGER: {"dashboard": VIEW, "inventory": MANAGE, "products": VIEW, "categories": VIEW},
    Role.FINANCE_MANAGER: {"dashboard": VIEW, "orders": VIEW, "customers": VIEW},
}


def access_for(user) -> dict[str, str]:
    """Module → level for this user. Empty for customers and inactive accounts."""
    if not user or not user.is_authenticated or not user.is_active:
        return {}
    if user.is_superuser:
        return dict(ROLE_ACCESS[Role.SUPER_ADMIN])
    if not user.is_staff or not user.role:
        return {}
    if user.admin_modules:
        return {m: lvl for m, lvl in user.admin_modules.items() if m in MODULES and lvl in LEVELS}
    return dict(ROLE_ACCESS.get(user.role, {}))


def can(user, module: str, level: str = VIEW) -> bool:
    granted = access_for(user).get(module)
    return granted == MANAGE or (granted == VIEW and level == VIEW)


def is_super_admin(user) -> bool:
    return bool(user and user.is_authenticated and user.is_active and (user.is_superuser or user.role == Role.SUPER_ADMIN))
