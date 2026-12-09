import asyncio
import sys
from pathlib import Path
from unittest.mock import AsyncMock, patch

import pytest
from aiogram.client.session.aiohttp import AiohttpSession
from aiogram.exceptions import TelegramNetworkError, TelegramRetryAfter
from aiogram.methods import GetUpdates, SendMessage

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "brain"))
import test_db_path  # noqa: F401

from bot import PollingAiohttpSession, ResilientAiohttpSession


def test_polling_waits_for_each_retry_after_and_preserves_offset():
    session = PollingAiohttpSession()
    request = GetUpdates(timeout=20, offset=42)
    waits = []

    async def sleep(delay):
        waits.append(delay)

    async def make_request(bot, method, timeout):
        assert method is request
        assert method.offset == 42
        assert timeout == 30
        if len(waits) < 2:
            raise TelegramRetryAfter(method, "Too Many Requests", [5, 9][len(waits)])
        return []

    with patch.object(AiohttpSession, "make_request", side_effect=make_request), patch(
        "bot.asyncio.sleep", side_effect=sleep
    ):
        assert asyncio.run(session.make_request(None, request, timeout=80)) == []

    assert waits == [5, 9]


def test_polling_leaves_network_failures_to_dispatcher():
    session = ResilientAiohttpSession()
    request = GetUpdates(timeout=20)
    error = TelegramNetworkError(request, "ClientConnectorError")

    with patch.object(AiohttpSession, "make_request", new=AsyncMock(side_effect=error)) as request_mock:
        with pytest.raises(TelegramNetworkError):
            asyncio.run(session.make_request(None, request))
        request_mock.assert_awaited_once_with(None, request, 30)


def test_outgoing_message_keeps_its_timeout_and_rate_limit_error():
    session = PollingAiohttpSession()
    request = SendMessage(chat_id=42, text="status")
    error = TelegramRetryAfter(request, "Too Many Requests", 5)

    with patch.object(AiohttpSession, "make_request", new=AsyncMock(side_effect=error)) as request_mock:
        with pytest.raises(TelegramRetryAfter):
            asyncio.run(session.make_request(None, request, timeout=45))
        request_mock.assert_awaited_once_with(None, request, 45)
