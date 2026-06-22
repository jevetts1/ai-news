import asyncio
import logging
from datetime import UTC, datetime, time, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from signal_desk.core.config import Settings
from signal_desk.services.supabase import NewsRepository
from signal_desk.services.sync_jobs import ScheduledSyncPreference, SyncJobRepositoryError

logger = logging.getLogger(__name__)


def _parse_datetime(value: str | None) -> datetime | None:
    if not value:
        return None

    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)


def _parse_preferred_time(value: str) -> time:
    hour_text, minute_text, *_ = value.split(":")
    return time(hour=int(hour_text), minute=int(minute_text))


def _timezone(value: str) -> ZoneInfo:
    try:
        return ZoneInfo(value)
    except ZoneInfoNotFoundError:
        return ZoneInfo("UTC")


def _next_run_after(preference: ScheduledSyncPreference, after: datetime) -> datetime:
    zone = _timezone(preference.timezone)
    preferred_time = _parse_preferred_time(preference.preferred_time)
    local_after = after.astimezone(zone)
    candidate = local_after.replace(
        hour=preferred_time.hour,
        minute=preferred_time.minute,
        second=0,
        microsecond=0,
    )

    if preference.frequency == "hourly":
        step = timedelta(hours=1)
        while candidate <= local_after:
            candidate += step
        return candidate.astimezone(UTC)

    if preference.frequency == "every_6_hours":
        step = timedelta(hours=6)
        while candidate <= local_after:
            candidate += step
        return candidate.astimezone(UTC)

    if preference.frequency == "weekly":
        while candidate <= local_after:
            candidate += timedelta(days=7)
        return candidate.astimezone(UTC)

    while candidate <= local_after or (
        preference.frequency == "weekdays" and candidate.weekday() >= 5
    ):
        candidate += timedelta(days=1)

    return candidate.astimezone(UTC)


class SyncScheduler:
    def __init__(self, settings: Settings, repository: NewsRepository, worker_id: str) -> None:
        self._settings = settings
        self._repository = repository
        self._worker_id = worker_id

    async def schedule_due_syncs(self) -> None:
        now = datetime.now(UTC)
        preferences = await self._repository.list_schedulable_sync_preferences(now)

        for preference in preferences:
            next_run_at = _next_run_after(preference, now)
            stored_next_run_at = _parse_datetime(preference.next_run_at)

            if stored_next_run_at is None:
                await self._repository.mark_sync_preference_checked(
                    preference.user_id,
                    next_run_at,
                    claim_before=now,
                )
                continue

            if stored_next_run_at > now:
                continue

            claimed = await self._repository.mark_sync_preference_checked(
                preference.user_id,
                next_run_at,
                claim_before=now,
                scheduled_at=now,
            )
            if not claimed:
                continue

            if await self._repository.has_active_sync_job(preference.user_id, preference.mode):
                logger.info(
                    "Skipped scheduled sync for user_id=%s mode=%s because a job is active",
                    preference.user_id,
                    preference.mode,
                )
                continue

            job = await self._repository.create_sync_job(
                user_id=preference.user_id,
                mode=preference.mode,
                request={
                    "user_id": preference.user_id,
                    "provider_label": None,
                    "limit_per_source": preference.limit_per_source,
                    "scheduled": True,
                },
            )
            logger.info(
                "Queued scheduled sync job %s mode=%s user_id=%s next_run_at=%s",
                job.id,
                job.mode,
                job.user_id,
                next_run_at.isoformat(),
            )

    async def run(self) -> None:
        logger.info("Sync scheduler started: %s", self._worker_id)

        while True:
            try:
                await self.schedule_due_syncs()
            except SyncJobRepositoryError:
                logger.exception("Sync scheduler storage error")
            except Exception:  # noqa: BLE001 - keep scheduler alive after unexpected failures
                logger.exception("Sync scheduler failed")

            await asyncio.sleep(self._settings.sync_scheduler_interval_seconds)