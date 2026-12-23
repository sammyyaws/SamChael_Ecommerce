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
    "orders": "Orders",
    "delivery": "Delivery & Pickup",
    "payments": "Payments",
    "products": "Products",
    "categories": "Categories",
    "inventory": "Inventory",
    "customers": "Customers",
    "support": "Support",
    "promotions": "Promotions",
    "reviews": "Reviews",
    "content": "Website Content",
    "reports": "Reports",
    "staff": "Staff & Roles",
    "activity": "Activity Log",
    "settings": "Store Settings",
}

ROLE_DESCRIPTIONS = {
    Role.SUPER_ADMIN: "Full access to everything, including staff, permissions and store settings.",
    Role.STORE_MANAGER: "Runs the store day to day: products, orders, inventory, customers, promotions, reviews and website content.",
    Role.ORDER_MANAGER: "Manages customer orders, delivery, pickup and support requests.",
    Role.INVENTORY_MANAGER: "Manages stock levels and inventory movements.",
    Role.FINANCE_MANAGER: "Manages payments, cash collections and refunds, and views financial reports.",
}

ROLE_ACCESS: dict[str, dict[str, str]] = {
    Role.SUPER_ADMIN: {m: MANAGE for m in MODULES},
    Role.STORE_MANAGER: {
        "dashboard": VIEW,
        "orders": MANAGE,
        "delivery": MANAGE,
        "payments": VIEW,
        "products": MANAGE,
        "categories": MANAGE,
        "inventory": MANAGE,
        "customers": MANAGE,
        "support": MANAGE,
        "promotions": MANAGE,
        "reviews": MANAGE,
        "content": MANAGE,
        "reports": VIEW,
    },
    Role.ORDER_MANAGER: {
        "dashboard": VIEW,
        "orders": MANAGE,
        "delivery": MANAGE,
        "customers": VIEW,
        "products": VIEW,
        "support": MANAGE,
    },
    Role.INVENTORY_MANAGER: {"dashboard": VIEW, "inventory": MANAGE, "products": VIEW, "categories": VIEW, "reports": VIEW},
    Role.FINANCE_MANAGER: {"dashboard": VIEW, "orders": VIEW, "customers": VIEW, "payments": MANAGE, "reports": VIEW},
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
