from dataclasses import dataclass
from typing import Any


class SyncJobRepositoryError(RuntimeError):
    pass


@dataclass(frozen=True)
class SyncJobRecord:
    id: str
    user_id: str
    mode: str
    status: str
    request: dict[str, Any]
    phase: str = "queued"
    message: str = "Queued sync."
    source: str | None = None
    current: int = 0
    total: int = 1
    result: dict[str, Any] | None = None
    error: str | None = None
    cancel_requested: bool = False


@dataclass(frozen=True)
class ScheduledSyncPreference:
    user_id: str
    mode: str
    frequency: str
    preferred_time: str
    timezone: str
    limit_per_source: int = 10
    last_scheduled_at: str | None = None
    next_run_at: str | None = None


def sync_job_from_row(row: dict[str, Any]) -> SyncJobRecord:
    return SyncJobRecord(
        id=str(row["id"]),
        user_id=str(row["user_id"]),
        mode=str(row["mode"]),
        status=str(row["status"]),
        request=dict(row.get("request") or {}),
        phase=str(row.get("phase") or "queued"),
        message=str(row.get("message") or "Queued sync."),
        source=row.get("source"),
        current=int(row.get("current") or 0),
        total=int(row.get("total") or 1),
        result=row.get("result"),
        error=row.get("error"),
        cancel_requested=bool(row.get("cancel_requested", False)),
    )


def sync_job_event(job: SyncJobRecord) -> dict[str, Any]:
    event: dict[str, Any] = {
        "jobId": job.id,
        "mode": job.mode,
        "status": job.status,
        "phase": job.phase,
        "message": job.message,
        "current": job.current,
        "total": job.total,
    }
    if job.source:
        event["source"] = job.source
    if job.result is not None:
        event["result"] = job.result
    if job.error:
        event["error"] = job.error
    return event
