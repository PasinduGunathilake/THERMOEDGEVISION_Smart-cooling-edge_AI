import os
from datetime import datetime
from dotenv import load_dotenv
from werkzeug.security import generate_password_hash, check_password_hash
from Smart_cooling_edge_AI.dbdata_access.data_logger import data_base
from Smart_cooling_edge_AI.logging.logger import get_logger

logger = get_logger("AuthStore")

load_dotenv()
USERS_COLLECTION_NAME = os.getenv("USERS_COLLECTION_NAME", "users")
ADMIN_EMAIL = (os.getenv("ADMIN_EMAIL") or "").strip().lower()
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD") or ""
ADMIN_NAME = (os.getenv("ADMIN_NAME") or "System Admin").strip()

users_collection = data_base[USERS_COLLECTION_NAME] if data_base is not None else None

_FALLBACK_USERS: dict[str, dict] = {}
if ADMIN_EMAIL and ADMIN_PASSWORD:
    _FALLBACK_USERS[ADMIN_EMAIL] = {
        "id": "local-admin-1",
        "name": ADMIN_NAME,
        "email": ADMIN_EMAIL,
        "password_hash": generate_password_hash(ADMIN_PASSWORD),
        "role": "admin",
        "created_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }


def _seed_default_admin() -> None:
    if users_collection is None:
        return
    if not ADMIN_EMAIL or not ADMIN_PASSWORD:
        logger.warning("ADMIN_EMAIL or ADMIN_PASSWORD not set in .env; skipping default admin seeding.")
        return
    try:
        if users_collection.count_documents({"role": "admin"}) == 0:
            users_collection.insert_one({
                "name": ADMIN_NAME,
                "email": ADMIN_EMAIL,
                "password_hash": generate_password_hash(ADMIN_PASSWORD),
                "role": "admin",
                "created_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            })
            logger.info(f"Seeded default admin account: {ADMIN_EMAIL}")
    except Exception as e:
        logger.error(f"Failed to seed default admin user: {str(e)}")


_seed_default_admin()


def authenticate_user(email: str, password: str) -> dict | None:
    """Verifies email + password against MongoDB users (with .env admin fallback)."""
    norm_email = email.strip().lower()
    if users_collection is not None:
        try:
            doc = users_collection.find_one({"email": norm_email})
            if (
                doc is None
                and ADMIN_EMAIL
                and ADMIN_PASSWORD
                and norm_email == ADMIN_EMAIL
                and users_collection.count_documents({"role": "admin"}) == 0
            ):
                _seed_default_admin()
                doc = users_collection.find_one({"email": norm_email})
            if doc and check_password_hash(doc.get("password_hash", ""), password):
                return {
                    "id": str(doc["_id"]),
                    "name": doc.get("name", norm_email),
                    "email": doc["email"],
                    "role": doc.get("role", "operator"),
                }
            return None
        except Exception as e:
            logger.error(f"Auth lookup failed, checking .env admin fallback: {str(e)}")

    user = _FALLBACK_USERS.get(norm_email)
    if user and check_password_hash(user["password_hash"], password):
        return {
            "id": user["id"],
            "name": user["name"],
            "email": user["email"],
            "role": user["role"],
        }
    return None


def list_users() -> list[dict]:
    """Returns all provisioned users without password hashes."""
    if users_collection is not None:
        try:
            docs = users_collection.find({}, {"password_hash": 0}).sort("_id", -1)
            return [
                {
                    "id": str(d["_id"]),
                    "name": d.get("name", ""),
                    "email": d.get("email", ""),
                    "role": d.get("role", "operator"),
                    "created_at": d.get("created_at", ""),
                }
                for d in docs
            ]
        except Exception as e:
            logger.error(f"Failed to list users: {str(e)}")
            return []

    return [
        {
            "id": u["id"],
            "name": u["name"],
            "email": u["email"],
            "role": u["role"],
            "created_at": u["created_at"],
        }
        for u in _FALLBACK_USERS.values()
    ]


def create_user(name: str, email: str, password: str, role: str = "operator") -> tuple[bool, str, dict | None]:
    """Creates a new operator or admin account."""
    norm_email = email.strip().lower()
    clean_name = name.strip()
    clean_role = role.strip().lower()
    if clean_role not in ("admin", "operator"):
        return False, "Role must be 'admin' or 'operator'.", None
    if not clean_name or not norm_email or len(password) < 6:
        return False, "Name, valid email, and password (min 6 chars) are required.", None

    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    pw_hash = generate_password_hash(password)

    if users_collection is not None:
        try:
            if users_collection.find_one({"email": norm_email}):
                return False, "An account with this email already exists.", None
            res = users_collection.insert_one({
                "name": clean_name,
                "email": norm_email,
                "password_hash": pw_hash,
                "role": clean_role,
                "created_at": now_str,
            })
            return True, "User created successfully.", {
                "id": str(res.inserted_id),
                "name": clean_name,
                "email": norm_email,
                "role": clean_role,
                "created_at": now_str,
            }
        except Exception as e:
            logger.error(f"Failed to create user: {str(e)}")
            return False, str(e), None

    if norm_email in _FALLBACK_USERS:
        return False, "An account with this email already exists.", None
    uid = f"local-{len(_FALLBACK_USERS) + 1}"
    _FALLBACK_USERS[norm_email] = {
        "id": uid,
        "name": clean_name,
        "email": norm_email,
        "password_hash": pw_hash,
        "role": clean_role,
        "created_at": now_str,
    }
    return True, "User created successfully.", {
        "id": uid,
        "name": clean_name,
        "email": norm_email,
        "role": clean_role,
        "created_at": now_str,
    }


def update_user(
    user_id: str,
    name: str,
    email: str,
    role: str,
    password: str = "",
) -> tuple[bool, str, dict | None]:
    """Updates an existing user's name, email, role, and optionally password."""
    norm_email = email.strip().lower()
    clean_name = name.strip()
    clean_role = role.strip().lower()
    if clean_role not in ("admin", "operator"):
        return False, "Role must be 'admin' or 'operator'.", None
    if not clean_name or not norm_email:
        return False, "Name and valid email are required.", None
    if password and len(password) < 6:
        return False, "New password must be at least 6 characters.", None

    if users_collection is not None:
        try:
            from bson.objectid import ObjectId
            oid = ObjectId(user_id)
            existing = users_collection.find_one({"_id": oid})
            if not existing:
                return False, "User not found.", None

            dup = users_collection.find_one({"email": norm_email, "_id": {"$ne": oid}})
            if dup:
                return False, "Another account already uses this email.", None

            updates: dict = {
                "name": clean_name,
                "email": norm_email,
                "role": clean_role,
            }
            if password:
                updates["password_hash"] = generate_password_hash(password)

            users_collection.update_one({"_id": oid}, {"$set": updates})
            return True, "User updated successfully.", {
                "id": user_id,
                "name": clean_name,
                "email": norm_email,
                "role": clean_role,
                "created_at": existing.get("created_at", ""),
            }
        except Exception as e:
            logger.error(f"Failed to update user {user_id}: {str(e)}")
            return False, str(e), None

    for old_email, u in list(_FALLBACK_USERS.items()):
        if u["id"] == user_id:
            if norm_email != old_email and norm_email in _FALLBACK_USERS:
                return False, "Another account already uses this email.", None
            u["name"] = clean_name
            u["email"] = norm_email
            u["role"] = clean_role
            if password:
                u["password_hash"] = generate_password_hash(password)
            if norm_email != old_email:
                del _FALLBACK_USERS[old_email]
                _FALLBACK_USERS[norm_email] = u
            return True, "User updated successfully.", {
                "id": u["id"],
                "name": u["name"],
                "email": u["email"],
                "role": u["role"],
                "created_at": u["created_at"],
            }
    return False, "User not found.", None


def delete_user(user_id: str, current_user_id: str) -> tuple[bool, str]:
    """Deletes a user account (prevents deleting yourself)."""
    if user_id == current_user_id:
        return False, "You cannot delete your own active account."

    if users_collection is not None:
        try:
            from bson.objectid import ObjectId
            res = users_collection.delete_one({"_id": ObjectId(user_id)})
            if res.deleted_count == 1:
                return True, "User deleted."
            return False, "User not found."
        except Exception as e:
            return False, str(e)

    for email, u in list(_FALLBACK_USERS.items()):
        if u["id"] == user_id:
            del _FALLBACK_USERS[email]
            return True, "User deleted."
    return False, "User not found."
