import json
import time
from collections.abc import Awaitable, Callable
from typing import Any

import httpx

from signal_desk.models.news import UserLlmConfig

UsageRecorder = Callable[[dict[str, Any]], Awaitable[None]]


class LlmClient:
    def __init__(
        self,
        config: UserLlmConfig,
        timeout_seconds: float = 60.0,
        usage_recorder: UsageRecorder | None = None,
    ) -> None:
        self._config = config
        self._timeout_seconds = timeout_seconds
        self._usage_recorder = usage_recorder

    async def chat_json(
        self,
        system_prompt: str,
        user_prompt: str,
        operation: str = "chat_json",
    ) -> dict[str, Any]:
        payload = {
            "model": self._config.model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "response_format": {"type": "json_object"},
        }
        headers = {
            "Authorization": f"Bearer {self._config.api_key}",
            "Content-Type": "application/json",
        }
        url = str(self._config.base_url).rstrip("/") + "/chat/completions"
        started_at = time.perf_counter()

        async with httpx.AsyncClient(timeout=self._timeout_seconds) as client:
            response = await client.post(url, headers=headers, json=payload)

        latency_ms = int((time.perf_counter() - started_at) * 1000)

        if response.is_error:
            await self._record_usage(
                operation=operation,
                latency_ms=latency_ms,
                status_code=response.status_code,
                success=False,
                error_message=response.text[:1000],
            )
            raise ValueError(
                f"LLM request failed with {response.status_code}: {response.text[:1000]}"
            )

        body = response.json()
        usage = body.get("usage") or {}
        await self._record_usage(
            operation=operation,
            latency_ms=latency_ms,
            status_code=response.status_code,
            success=True,
            prompt_tokens=usage.get("prompt_tokens") or usage.get("input_tokens") or 0,
            completion_tokens=usage.get("completion_tokens") or usage.get("output_tokens") or 0,
            total_tokens=usage.get("total_tokens") or 0,
        )
        content = body["choices"][0]["message"]["content"]
        return json.loads(content)

    async def _record_usage(self, **usage: Any) -> None:
        if not self._usage_recorder:
            return
        await self._usage_recorder(usage)
