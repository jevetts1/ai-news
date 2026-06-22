import asyncio
import logging
import os
import socket
from uuid import uuid4

from signal_desk.core.config import get_settings
from signal_desk.services.supabase import NewsRepository, SupabaseService
from signal_desk.services.sync_runner import SyncJobRunner
from signal_desk.services.sync_scheduler import SyncScheduler

logger = logging.getLogger(__name__)


async def run_worker(poll_interval_seconds: float = 2.0) -> None:
    settings = get_settings()
    repository = NewsRepository(SupabaseService(settings))
    runner = SyncJobRunner(settings, repository)
    worker_id = f"{socket.gethostname()}-{os.getpid()}-{uuid4()}"
    logger.info("Sync worker started: %s", worker_id)

    while True:
        job = await repository.claim_next_sync_job(worker_id)
        if job is None:
            await asyncio.sleep(poll_interval_seconds)
            continue

        logger.info("Claimed sync job %s mode=%s user_id=%s", job.id, job.mode, job.user_id)
        await runner.run(job)


async def run_worker_process() -> None:
    settings = get_settings()
    worker_id = f"{socket.gethostname()}-{os.getpid()}-{uuid4()}"
    sync_service = SupabaseService(settings)
    scheduler = SyncScheduler(settings, NewsRepository(sync_service), worker_id)

    await asyncio.gather(
        run_worker(),
        scheduler.run(),
    )


def main() -> None:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    logging.getLogger("httpx").setLevel(logging.WARNING)
    asyncio.run(run_worker_process())


if __name__ == "__main__":
    main()
