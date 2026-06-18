from cryptography.fernet import Fernet, InvalidToken


class SecretStore:
    def __init__(self, encryption_key: str) -> None:
        if not encryption_key:
            raise ValueError("LLM_CREDENTIAL_ENCRYPTION_KEY is required")
        self._fernet = Fernet(encryption_key.encode("utf-8"))

    def encrypt(self, secret: str) -> str:
        return self._fernet.encrypt(secret.encode("utf-8")).decode("utf-8")

    def decrypt(self, encrypted_secret: str) -> str:
        try:
            return self._fernet.decrypt(encrypted_secret.encode("utf-8")).decode("utf-8")
        except InvalidToken as error:
            raise ValueError("encrypted secret could not be decrypted") from error


def mask_secret(secret: str) -> str:
    if len(secret) <= 8:
        return "*" * len(secret)
    return f"{secret[:4]}...{secret[-4:]}"
