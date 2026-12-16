"""Print fresh secrets for a production server: `python -m app.keys`.

Paste them into your host's environment settings (Render → Environment). Generate them once and
keep them: changing TOKEN_ENCRYPTION_KEY disconnects everyone's Gmail, and changing
VAPID_PRIVATE_KEY turns off everyone's browser notifications until they turn them on again.
"""

import base64
import secrets

from cryptography.fernet import Fernet
from py_vapid import Vapid02


def _vapid_private_key() -> str:
    v = Vapid02()
    v.generate_keys()
    raw = v.private_key.private_numbers().private_value.to_bytes(32, "big")
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


if __name__ == "__main__":
    print(f"TOKEN_ENCRYPTION_KEY={Fernet.generate_key().decode()}")
    print(f"VAPID_PRIVATE_KEY={_vapid_private_key()}")
    print(f"CRON_SECRET={secrets.token_urlsafe(32)}")
