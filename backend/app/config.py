import os
from dataclasses import dataclass
from urllib.parse import urlsplit


def _read_bool(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    normalized = value.strip().lower()
    if normalized in {"1", "true", "yes", "on"}:
        return True
    if normalized in {"0", "false", "no", "off"}:
        return False
    raise ValueError(f"{name} must be a boolean value")


def _read_positive_int(name: str, default: int) -> int:
    value = os.getenv(name)
    if value is None:
        return default
    parsed = int(value)
    if parsed <= 0:
        raise ValueError(f"{name} must be a positive integer")
    return parsed


@dataclass(frozen=True)
class Settings:
    environment: str
    trusted_origins: tuple[str, ...]
    cookie_name: str
    cookie_secure: bool
    session_lifetime_seconds: int
    demo_access_enabled: bool
    demo_session_lifetime_seconds: int
    login_rate_limit_max: int
    login_rate_limit_window_seconds: int
    demo_rate_limit_max: int
    demo_rate_limit_window_seconds: int
    trusted_hosts: tuple[str, ...]

    @classmethod
    def from_environment(cls) -> "Settings":
        environment = os.getenv("CLAIM_DESK_ENVIRONMENT", "development").strip()
        origins = os.getenv(
            "CLAIM_DESK_TRUSTED_ORIGINS",
            "http://localhost:5173",
        )
        trusted_origins = tuple(
            origin.strip().rstrip("/")
            for origin in origins.split(",")
            if origin.strip()
        )
        if not trusted_origins:
            raise ValueError("CLAIM_DESK_TRUSTED_ORIGINS must not be empty")

        cookie_name = os.getenv(
            "CLAIM_DESK_COOKIE_NAME",
            "claim_desk_session",
        ).strip()
        if not cookie_name:
            raise ValueError("CLAIM_DESK_COOKIE_NAME must not be empty")

        production = environment.lower() == "production"
        cookie_secure = _read_bool(
            "CLAIM_DESK_COOKIE_SECURE",
            default=production,
        )
        if environment.lower() != "development" and not cookie_secure:
            raise ValueError(
                "CLAIM_DESK_COOKIE_SECURE=false is allowed only in development"
            )
        if production:
            if cookie_name != "__Host-claim_desk_session":
                raise ValueError(
                    "CLAIM_DESK_COOKIE_NAME must be "
                    "__Host-claim_desk_session in production"
                )
            if any(not origin.startswith("https://") for origin in trusted_origins):
                raise ValueError(
                    "CLAIM_DESK_TRUSTED_ORIGINS must use HTTPS in production"
                )

        trusted_hosts = tuple(
            {host for origin in trusted_origins if (host := urlsplit(origin).hostname)}
        )

        return cls(
            environment=environment,
            trusted_origins=trusted_origins,
            cookie_name=cookie_name,
            cookie_secure=cookie_secure,
            session_lifetime_seconds=_read_positive_int(
                "CLAIM_DESK_SESSION_LIFETIME_SECONDS",
                8 * 60 * 60,
            ),
            demo_access_enabled=_read_bool(
                "CLAIM_DESK_DEMO_ACCESS_ENABLED",
                default=False,
            ),
            demo_session_lifetime_seconds=_read_positive_int(
                "CLAIM_DESK_DEMO_SESSION_LIFETIME_SECONDS",
                30 * 60,
            ),
            login_rate_limit_max=_read_positive_int(
                "CLAIM_DESK_LOGIN_RATE_LIMIT_MAX",
                5,
            ),
            login_rate_limit_window_seconds=_read_positive_int(
                "CLAIM_DESK_LOGIN_RATE_LIMIT_WINDOW_SECONDS",
                15 * 60,
            ),
            demo_rate_limit_max=_read_positive_int(
                "CLAIM_DESK_DEMO_RATE_LIMIT_MAX",
                5,
            ),
            demo_rate_limit_window_seconds=_read_positive_int(
                "CLAIM_DESK_DEMO_RATE_LIMIT_WINDOW_SECONDS",
                15 * 60,
            ),
            trusted_hosts=trusted_hosts,
        )


settings = Settings.from_environment()
