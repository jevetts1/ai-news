from datetime import UTC, datetime
from functools import cached_property
from typing import Any

from postgrest.exceptions import APIError

from signal_desk.core.config import Settings
from signal_desk.models.news import (
    DailyBriefing,
    FeedSource,
    LlmCredentialResponse,
    ParsedArticle,
    ScoreBreakdown,
    ScoreInputs,
    StoredLlmCredential,
    UserPreferences,
)
from signal_desk.services.sync_jobs import (
    ScheduledSyncPreference,
    SyncJobRecord,
    SyncJobRepositoryError,
    sync_job_from_row,
)
from supabase import Client, create_client


class SupabaseService:
    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    @cached_property
    def service_client(self) -> Client:
        if not self._settings.supabase_url or not self._settings.supabase_sec_key:
            raise ValueError("SUPABASE_URL and SUPABASE_SEC_KEY are required")
        return create_client(self._settings.supabase_url, self._settings.supabase_sec_key)

    @cached_property
    def public_client(self) -> Client:
        if not self._settings.supabase_url or not self._settings.supabase_pub_key:
            raise ValueError("SUPABASE_URL and SUPABASE_PUB_KEY are required")
        return create_client(self._settings.supabase_url, self._settings.supabase_pub_key)


class NewsRepository:
    def __init__(self, supabase_service: SupabaseService) -> None:
        self._supabase = supabase_service

    async def upsert_feed_source(self, source: FeedSource) -> dict[str, Any]:
        payload = {
            "user_id": source.user_id,
            "title": source.title,
            "feed_url": str(source.feed_url),
            "category_hint": source.category_hint,
            "enabled": source.enabled,
            "updated_at": datetime.now(UTC).isoformat(),
        }
        result = (
            self._supabase.service_client.table("feed_sources")
            .upsert(payload, on_conflict="user_id,feed_url")
            .execute()
        )
        return result.data[0] if result.data else payload

    async def list_enabled_feed_sources(self, user_id: str) -> list[FeedSource]:
        result = (
            self._supabase.service_client.table("feed_sources")
            .select("id,user_id,title,feed_url,category_hint,enabled")
            .eq("user_id", user_id)
            .eq("enabled", True)
            .order("created_at", desc=False)
            .execute()
        )
        return [
            FeedSource(
                id=row.get("id"),
                user_id=row["user_id"],
                title=row.get("title"),
                feed_url=row["feed_url"],
                category_hint=row.get("category_hint"),
                enabled=bool(row.get("enabled", True)),
            )
            for row in result.data
        ]

    async def get_feed_source(self, user_id: str, source_id: str) -> FeedSource | None:
        result = (
            self._supabase.service_client.table("feed_sources")
            .select("id,user_id,title,feed_url,category_hint,enabled")
            .eq("user_id", user_id)
            .eq("id", source_id)
            .limit(1)
            .execute()
        )
        if not result.data:
            return None

        row = result.data[0]
        return FeedSource(
            id=row.get("id"),
            user_id=row["user_id"],
            title=row.get("title"),
            feed_url=row["feed_url"],
            category_hint=row.get("category_hint"),
            enabled=bool(row.get("enabled", True)),
        )

    async def get_user_preferences(self, user_id: str) -> UserPreferences:
        result = (
            self._supabase.service_client.table("user_interest_profiles")
            .select("interests,interest_summary")
            .eq("user_id", user_id)
            .limit(1)
            .execute()
        )
        if not result.data:
            return UserPreferences()

        row = result.data[0]
        return UserPreferences(
            categories=row.get("interests") or [],
            relevance_notes=row.get("interest_summary") or "",
        )

    async def get_llm_credential(
        self,
        user_id: str,
        provider_label: str | None = None,
    ) -> StoredLlmCredential | None:
        try:
            query = (
                self._supabase.service_client.table("user_llm_credentials")
                .select("id,user_id,provider_label,base_url,model,encrypted_api_key,input_token_cost_per_million,output_token_cost_per_million,is_active")
                .eq("user_id", user_id)
            )
            if provider_label:
                query = query.eq("provider_label", provider_label).order("updated_at", desc=True)
            else:
                query = query.eq("is_active", True).order("updated_at", desc=True)

            result = query.limit(1).execute()
        except Exception:
            fallback_query = (
                self._supabase.service_client.table("user_llm_credentials")
                .select("id,user_id,provider_label,base_url,model,encrypted_api_key")
                .eq("user_id", user_id)
            )
            if provider_label:
                fallback_query = fallback_query.eq("provider_label", provider_label).order(
                    "updated_at",
                    desc=True,
                )
            else:
                fallback_query = fallback_query.order("updated_at", desc=True)

            result = fallback_query.limit(1).execute()
        if not result.data and provider_label is None:
            result = (
                self._supabase.service_client.table("user_llm_credentials")
                .select("id,user_id,provider_label,base_url,model,encrypted_api_key")
                .eq("user_id", user_id)
                .order("updated_at", desc=True)
                .limit(1)
                .execute()
            )
        if not result.data:
            return None

        return StoredLlmCredential.model_validate(result.data[0])

    async def existing_article_urls(self, user_id: str, urls: list[str]) -> set[str]:
        if not urls:
            return set()

        result = (
            self._supabase.service_client.table("articles")
            .select("url")
            .eq("user_id", user_id)
            .in_("url", sorted(set(urls)))
            .execute()
        )
        return {str(row["url"]) for row in result.data if row.get("url")}

    async def upsert_parsed_article(
        self,
        user_id: str,
        article: ParsedArticle,
        source_id: str | None = None,
        published_at: datetime | None = None,
    ) -> dict[str, Any]:
        payload = {
            "user_id": user_id,
            "url": str(article.url),
            "title": article.title,
            "summary": article.summary,
            "category": article.category,
            "source_id": source_id,
            "published_at": published_at.isoformat() if published_at else None,
            "tags": article.tags,
            "impact_score": article.scores.impact,
            "relevance_score": article.scores.relevance,
            "user_fit_score": article.scores.relevance,
            "why_it_matters": article.why_it_matters,
            "what_to_watch": article.what_to_watch,
            "llm_model": article.llm_model,
            "prompt_version": article.prompt_version,
            "raw_llm_output": article.raw,
        }
        result = (
            self._supabase.service_client.table("articles")
            .upsert(payload, on_conflict="user_id,url")
            .execute()
        )
        return result.data[0] if result.data else payload

    async def upsert_daily_briefing(
        self,
        user_id: str,
        briefing: DailyBriefing,
        briefing_category: str | None = None,
    ) -> dict[str, Any]:
        category = (
            briefing_category if briefing_category is not None else briefing.category
        ).strip()
        payload = {
            "user_id": user_id,
            "briefing_date": briefing.date.date().isoformat(),
            "briefing_category": category,
            "briefing_focus": briefing.briefing_focus,
            "headline": briefing.headline,
            "summary": briefing.summary,
            "why_it_matters": briefing.why_it_matters,
            "what_to_watch": briefing.what_to_watch,
            "article_references": [
                article.model_dump(mode="json") for article in briefing.references
            ],
            "llm_model": briefing.llm_model,
            "prompt_version": briefing.prompt_version,
        }
        result = (
            self._supabase.service_client.table("daily_briefings")
            .upsert(payload, on_conflict="user_id,briefing_date,briefing_category,briefing_focus")
            .execute()
        )
        return result.data[0] if result.data else payload

    async def list_recent_parsed_articles(
        self,
        user_id: str,
        limit: int = 20,
        category: str | None = None,
    ) -> list[ParsedArticle]:
        row_limit = limit if not category else max(limit * 5, 100)
        result = (
            self._supabase.service_client.table("articles")
            .select(
                "url,title,summary,category,tags,impact_score,relevance_score,"
                "user_fit_score,why_it_matters,what_to_watch,llm_model,"
                "prompt_version,raw_llm_output,feed_sources(category_hint)"
            )
            .eq("user_id", user_id)
            .order("impact_score", desc=True)
            .limit(row_limit)
            .execute()
        )
        category_key = category.strip().casefold() if category else ""
        rows = result.data
        if category_key:
            rows = [
                row for row in rows
                if str(row.get("category") or "").casefold() == category_key
                or self._source_category_hint(row).casefold() == category_key
            ][:limit]
        return [
            ParsedArticle(
                url=row["url"],
                title=row["title"],
                summary=row["summary"],
                category=row["category"],
                tags=row.get("tags") or [],
                scores=ScoreBreakdown(
                    impact=row["impact_score"],
                    relevance=row["relevance_score"],
                ),
                score_inputs=self._score_inputs_from_raw(row.get("raw_llm_output") or {}),
                score_reasoning=(row.get("raw_llm_output") or {}).get("score_reasoning", {}),
                why_it_matters=row["why_it_matters"],
                what_to_watch=row["what_to_watch"],
                llm_model=row["llm_model"],
                prompt_version=row["prompt_version"],
                raw=row.get("raw_llm_output") or {},
            )
            for row in rows
        ]

    def _source_category_hint(self, row: dict[str, Any]) -> str:
        source = row.get("feed_sources") or {}
        if isinstance(source, list):
            source = source[0] if source else {}
        if not isinstance(source, dict):
            return ""
        return str(source.get("category_hint") or "")

    def _score_inputs_from_raw(self, raw: dict[str, Any]) -> ScoreInputs | None:
        score_inputs = raw.get("score_inputs")
        if not score_inputs:
            return None
        return ScoreInputs.model_validate(score_inputs)

    async def upsert_llm_credential(
        self,
        user_id: str,
        provider_label: str,
        base_url: str,
        model: str,
        encrypted_api_key: str,
        masked_api_key: str,
        input_token_cost_per_million: float | None = None,
        output_token_cost_per_million: float | None = None,
    ) -> LlmCredentialResponse:
        try:
            self._supabase.service_client.table("user_llm_credentials").update(
                {"is_active": False}
            ).eq("user_id", user_id).execute()
        except Exception:
            pass
        payload = {
            "user_id": user_id,
            "provider_label": provider_label,
            "base_url": base_url,
            "model": model,
            "encrypted_api_key": encrypted_api_key,
            "masked_api_key": masked_api_key,
            "input_token_cost_per_million": input_token_cost_per_million,
            "output_token_cost_per_million": output_token_cost_per_million,
            "is_active": True,
        }
        try:
            result = (
                self._supabase.service_client.table("user_llm_credentials")
                .insert(payload)
                .execute()
            )
        except Exception:
            payload.pop("is_active", None)
            try:
                result = (
                    self._supabase.service_client.table("user_llm_credentials")
                    .insert(payload)
                    .execute()
                )
            except Exception:
                payload.pop("input_token_cost_per_million", None)
                payload.pop("output_token_cost_per_million", None)
                result = (
                    self._supabase.service_client.table("user_llm_credentials")
                    .insert(payload)
                    .execute()
                )
        saved = result.data[0] if result.data else payload
        return LlmCredentialResponse(
            id=saved.get("id"),
            user_id=saved["user_id"],
            provider_label=saved["provider_label"],
            base_url=saved["base_url"],
            model=saved["model"],
            masked_api_key=saved["masked_api_key"],
            input_token_cost_per_million=saved.get("input_token_cost_per_million"),
            output_token_cost_per_million=saved.get("output_token_cost_per_million"),
            is_active=bool(saved.get("is_active", True)),
        )

    async def update_llm_credential(
        self,
        credential_id: str,
        user_id: str,
        provider_label: str,
        base_url: str,
        model: str,
        encrypted_api_key: str | None = None,
        masked_api_key: str | None = None,
        input_token_cost_per_million: float | None = None,
        output_token_cost_per_million: float | None = None,
    ) -> LlmCredentialResponse | None:
        payload: dict[str, Any] = {
            "provider_label": provider_label,
            "base_url": base_url,
            "model": model,
            "input_token_cost_per_million": input_token_cost_per_million,
            "output_token_cost_per_million": output_token_cost_per_million,
            "updated_at": datetime.now(UTC).isoformat(),
        }
        if encrypted_api_key is not None and masked_api_key is not None:
            payload["encrypted_api_key"] = encrypted_api_key
            payload["masked_api_key"] = masked_api_key

        try:
            result = (
                self._supabase.service_client.table("user_llm_credentials")
                .update(payload)
                .eq("id", credential_id)
                .eq("user_id", user_id)
                .execute()
            )
        except Exception:
            payload.pop("input_token_cost_per_million", None)
            payload.pop("output_token_cost_per_million", None)
            result = (
                self._supabase.service_client.table("user_llm_credentials")
                .update(payload)
                .eq("id", credential_id)
                .eq("user_id", user_id)
                .execute()
            )
        if not result.data:
            return None

        saved = result.data[0]
        return LlmCredentialResponse(
            id=saved.get("id"),
            user_id=saved["user_id"],
            provider_label=saved["provider_label"],
            base_url=saved["base_url"],
            model=saved["model"],
            masked_api_key=saved["masked_api_key"],
            input_token_cost_per_million=saved.get("input_token_cost_per_million"),
            output_token_cost_per_million=saved.get("output_token_cost_per_million"),
            is_active=bool(saved.get("is_active", False)),
        )

    async def delete_llm_credential(self, credential_id: str, user_id: str) -> bool:
        current = (
            self._supabase.service_client.table("user_llm_credentials")
            .select("id,is_active")
            .eq("id", credential_id)
            .eq("user_id", user_id)
            .limit(1)
            .execute()
        )
        if not current.data:
            return False

        was_active = bool(current.data[0].get("is_active"))
        result = (
            self._supabase.service_client.table("user_llm_credentials")
            .delete()
            .eq("id", credential_id)
            .eq("user_id", user_id)
            .execute()
        )
        if not result.data:
            return False

        if was_active:
            next_credential = (
                self._supabase.service_client.table("user_llm_credentials")
                .select("id")
                .eq("user_id", user_id)
                .order("updated_at", desc=True)
                .limit(1)
                .execute()
            )
            if next_credential.data:
                self._supabase.service_client.table("user_llm_credentials").update(
                    {"is_active": True}
                ).eq("id", next_credential.data[0]["id"]).eq("user_id", user_id).execute()

        return True

    async def record_llm_usage(
        self,
        user_id: str,
        llm_credential_id: str | None,
        provider_label: str,
        base_url: str,
        model: str,
        usage: dict[str, object],
    ) -> None:
        payload = {
            "user_id": user_id,
            "llm_credential_id": llm_credential_id,
            "provider_label": provider_label,
            "base_url": base_url,
            "model": model,
            "operation": usage.get("operation", "chat_json"),
            "prompt_tokens": usage.get("prompt_tokens", 0),
            "completion_tokens": usage.get("completion_tokens", 0),
            "total_tokens": usage.get("total_tokens", 0),
            "latency_ms": usage.get("latency_ms", 0),
            "status_code": usage.get("status_code"),
            "success": usage.get("success", False),
            "error_message": usage.get("error_message"),
        }
        try:
            self._supabase.service_client.table("llm_usage_events").insert(payload).execute()
        except Exception:
            payload.pop("llm_credential_id", None)
            try:
                self._supabase.service_client.table("llm_usage_events").insert(payload).execute()
            except Exception:
                return

    async def create_sync_job(
        self,
        user_id: str,
        mode: str,
        request: dict[str, Any],
    ) -> SyncJobRecord:
        payload = {
            "user_id": user_id,
            "mode": mode,
            "status": "queued",
            "phase": "queued",
            "message": "Queued sync.",
            "current": 0,
            "total": 1,
            "request": request,
        }
        try:
            result = self._supabase.service_client.table("sync_jobs").insert(payload).execute()
        except APIError as error:
            raise SyncJobRepositoryError(self._sync_job_error_message(error)) from error
        if not result.data:
            raise SyncJobRepositoryError("Supabase did not return the queued sync job.")
        return sync_job_from_row(result.data[0])

    async def has_active_sync_job(self, user_id: str, mode: str) -> bool:
        try:
            result = (
                self._supabase.service_client.table("sync_jobs")
                .select("id")
                .eq("user_id", user_id)
                .eq("mode", mode)
                .in_("status", ["queued", "running", "canceling"])
                .limit(1)
                .execute()
            )
        except APIError as error:
            raise SyncJobRepositoryError(self._sync_job_error_message(error)) from error
        return bool(result.data)

    async def get_active_sync_job_for_user(self, user_id: str) -> SyncJobRecord | None:
        try:
            result = (
                self._supabase.service_client.table("sync_jobs")
                .select("*")
                .eq("user_id", user_id)
                .in_("status", ["queued", "running", "canceling"])
                .order("created_at", desc=True)
                .limit(1)
                .execute()
            )
        except APIError as error:
            raise SyncJobRepositoryError(self._sync_job_error_message(error)) from error
        if not result.data:
            return None
        return sync_job_from_row(result.data[0])

    async def list_schedulable_sync_preferences(
        self,
        now: datetime,
        limit: int = 50,
    ) -> list[ScheduledSyncPreference]:
        try:
            result = (
                self._supabase.service_client.table("user_sync_preferences")
                .select(
                    "user_id,mode,frequency,preferred_time,timezone,limit_per_source,"
                    "last_scheduled_at,next_run_at"
                )
                .eq("enabled", True)
                .or_(f"next_run_at.is.null,next_run_at.lte.{now.isoformat()}")
                .order("next_run_at", desc=False, nullsfirst=True)
                .limit(limit)
                .execute()
            )
        except APIError as error:
            raise SyncJobRepositoryError(self._sync_job_error_message(error)) from error

        return [
            ScheduledSyncPreference(
                user_id=str(row["user_id"]),
                mode=str(row.get("mode") or "headlines"),
                frequency=str(row.get("frequency") or "daily"),
                preferred_time=str(row.get("preferred_time") or "08:00"),
                timezone=str(row.get("timezone") or "UTC"),
                limit_per_source=int(row.get("limit_per_source") or 10),
                last_scheduled_at=row.get("last_scheduled_at"),
                next_run_at=row.get("next_run_at"),
            )
            for row in result.data
        ]

    async def mark_sync_preference_checked(
        self,
        user_id: str,
        next_run_at: datetime,
        claim_before: datetime,
        scheduled_at: datetime | None = None,
    ) -> bool:
        payload: dict[str, object] = {
            "next_run_at": next_run_at.isoformat(),
            "updated_at": datetime.now(UTC).isoformat(),
        }
        if scheduled_at is not None:
            payload["last_scheduled_at"] = scheduled_at.isoformat()

        try:
            result = (
                self._supabase.service_client.table("user_sync_preferences")
                .update(payload)
                .eq("user_id", user_id)
                .eq("enabled", True)
                .or_(f"next_run_at.is.null,next_run_at.lte.{claim_before.isoformat()}")
                .execute()
            )
        except APIError as error:
            raise SyncJobRepositoryError(self._sync_job_error_message(error)) from error
        return bool(result.data)

    async def get_sync_job(self, job_id: str) -> SyncJobRecord | None:
        try:
            result = (
                self._supabase.service_client.table("sync_jobs")
                .select("*")
                .eq("id", job_id)
                .limit(1)
                .execute()
            )
        except APIError as error:
            raise SyncJobRepositoryError(self._sync_job_error_message(error)) from error
        if not result.data:
            return None
        return sync_job_from_row(result.data[0])

    async def claim_next_sync_job(self, worker_id: str) -> SyncJobRecord | None:
        try:
            result = self._supabase.service_client.rpc(
                "claim_next_sync_job",
                {"p_worker_id": worker_id},
            ).execute()
        except APIError as error:
            raise SyncJobRepositoryError(self._sync_job_error_message(error)) from error
        if not result.data:
            return None
        row = result.data[0] if isinstance(result.data, list) else result.data
        if not row:
            return None
        return sync_job_from_row(row)

    async def update_sync_job_progress(
        self,
        job_id: str,
        event: dict[str, object],
    ) -> SyncJobRecord | None:
        payload: dict[str, object] = {"updated_at": datetime.now(UTC).isoformat()}
        for key in ("status", "phase", "message", "source", "current", "total", "result"):
            if key in event:
                payload[key] = event[key]
        if "error" in event:
            payload["error"] = event["error"]

        try:
            result = (
                self._supabase.service_client.table("sync_jobs")
                .update(payload)
                .eq("id", job_id)
                .execute()
            )
        except APIError as error:
            raise SyncJobRepositoryError(self._sync_job_error_message(error)) from error
        if not result.data:
            return None
        return sync_job_from_row(result.data[0])

    async def finish_sync_job(
        self,
        job_id: str,
        event: dict[str, object],
    ) -> SyncJobRecord | None:
        payload: dict[str, object] = {
            "status": event.get("status", "completed"),
            "phase": event.get("phase", event.get("status", "completed")),
            "message": event.get("message", "Sync complete."),
            "finished_at": datetime.now(UTC).isoformat(),
            "updated_at": datetime.now(UTC).isoformat(),
        }
        for key in ("current", "total", "result", "error", "source"):
            if key in event:
                payload[key] = event[key]

        try:
            result = (
                self._supabase.service_client.table("sync_jobs")
                .update(payload)
                .eq("id", job_id)
                .execute()
            )
        except APIError as error:
            raise SyncJobRepositoryError(self._sync_job_error_message(error)) from error
        if not result.data:
            return None
        return sync_job_from_row(result.data[0])

    async def cancel_sync_job(self, job_id: str) -> bool:
        try:
            current = (
                self._supabase.service_client.table("sync_jobs")
                .select("id,status,locked_by,started_at")
                .eq("id", job_id)
                .limit(1)
                .execute()
            )
            if not current.data:
                return False

            current_row = current.data[0]
            is_unclaimed = not current_row.get("locked_by") and not current_row.get("started_at")
            if current_row.get("status") in {"queued", "canceling"} and is_unclaimed:
                finished_at = datetime.now(UTC).isoformat()
                result = (
                    self._supabase.service_client.table("sync_jobs")
                    .update({
                        "cancel_requested": True,
                        "status": "canceled",
                        "phase": "canceled",
                        "message": "Sync canceled before the worker started.",
                        "finished_at": finished_at,
                        "updated_at": finished_at,
                    })
                    .eq("id", job_id)
                    .execute()
                )
                return bool(result.data)

            result = (
                self._supabase.service_client.table("sync_jobs")
                .update({
                    "cancel_requested": True,
                    "status": "canceling",
                    "phase": "canceling",
                    "message": "Canceling sync at the next checkpoint.",
                    "updated_at": datetime.now(UTC).isoformat(),
                })
                .eq("id", job_id)
                .in_("status", ["queued", "running", "canceling"])
                .execute()
            )
        except APIError as error:
            raise SyncJobRepositoryError(self._sync_job_error_message(error)) from error
        return bool(result.data)

    async def is_sync_job_cancel_requested(self, job_id: str) -> bool:
        try:
            result = (
                self._supabase.service_client.table("sync_jobs")
                .select("cancel_requested,status")
                .eq("id", job_id)
                .limit(1)
                .execute()
            )
        except APIError as error:
            raise SyncJobRepositoryError(self._sync_job_error_message(error)) from error
        if not result.data:
            return True
        row = result.data[0]
        return bool(row.get("cancel_requested")) or row.get("status") in {"canceling", "canceled"}

    def _sync_job_error_message(self, error: APIError) -> str:
        message = str(error)
        details = getattr(error, "message", None) or getattr(error, "details", None)
        if details:
            message = str(details)
        return (
            "Sync job storage is not ready. Apply backend/supabase/rpcs.sql in Supabase, "
            f"then restart the backend and worker. Supabase said: {message}"
        )
