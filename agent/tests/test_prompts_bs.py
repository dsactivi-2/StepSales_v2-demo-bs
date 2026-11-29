"""Bosnische Prompts der Demo-Kopie (ADR-0016): gleiche Pflichtregeln wie auf Deutsch."""

from __future__ import annotations

import re
from datetime import datetime
from zoneinfo import ZoneInfo

import pytest
from conftest import ROOM, make_metadata, make_settings

from stepsales_agent.call_context import parse_metadata
from stepsales_agent.prompts import (
    backend_instructions,
    combined_instructions,
    max_duration_nudge,
    opening_nudge,
    voice_instructions,
)

TOOL_NAMES = [
    "get_packages",
    "qualify_lead",
    "create_offer",
    "send_followup",
    "schedule_second_call",
    "send_payment_link",
    "log_call_outcome",
    "end_call",
]
NOW = datetime(2026, 11, 25, 10, 0, tzinfo=ZoneInfo("Europe/Sarajevo"))
# typische deutsche Wörter, die im bosnischen Sprach-Prompt nicht vorkommen dürfen
GERMAN_MARKERS = re.compile(r"\b(und|nicht|Sie|der|die|das|ist|mit|Gespräch|bitte)\b")


def _bs():
    return make_settings(language="bs")


@pytest.mark.parametrize("call_type", ["erstgespraech", "zweittermin", "rueckruf"])
def test_every_opening_requires_ai_disclosure(call_type: str) -> None:
    ctx = parse_metadata(
        make_metadata(call_type=call_type, previous_summary="Interes za M"), room_name=ROOM
    )
    text = voice_instructions(ctx, _bs(), NOW)
    assert "AI asistentica" in text
    assert "StepSales" in text


def test_voice_prompt_is_bosnian_ijekavian_and_formal(call_ctx) -> None:
    text = voice_instructions(call_ctx, _bs(), NOW)
    assert "isključivo bosanski jezik, ijekavicu" in text
    assert "„Vi“" in text
    assert not GERMAN_MARKERS.search(text.replace("TEST Musterbau GmbH", ""))


def test_voice_prompt_does_not_name_tools(call_ctx) -> None:
    text = voice_instructions(call_ctx, _bs(), NOW)
    assert not [name for name in TOOL_NAMES if name in text]


def test_backend_covers_every_tool_and_keeps_contract_values() -> None:
    text = backend_instructions(_bs())
    assert all(name in text for name in TOOL_NAMES)
    assert "'dnc_requested'" in text and "bosanskom" in text


def test_no_hardcoded_prices(call_ctx) -> None:
    text = combined_instructions(call_ctx, _bs(), NOW)
    assert not re.search(r"\b\d{3,4}\s*(€|KM|eura|EUR)", text)
    assert not re.search(r"(stotin|hiljad)\w*\s+(eura|KM|maraka)", text, re.IGNORECASE)


def test_rules_present(call_ctx) -> None:
    text = voice_instructions(call_ctx, _bs(), NOW)
    assert "nikad na početku" in text  # Rabatt
    assert "pročitaj nazad" in text  # E-Mail zurücklesen
    assert "obavezno daj da se sačuva ishod razgovora „ne zovite više“" in text
    assert "Tek nakon pozdrava spusti slušalicu" in text


def test_date_in_bosnian(call_ctx) -> None:
    text = voice_instructions(call_ctx, _bs(), NOW)
    assert "srijeda, 25.11.2026., 10:00 sati" in text


def test_nudges_in_bosnian() -> None:
    for situation in ("connected", "silent"):
        text = opening_nudge(_bs(), situation)
        assert "AI asistentica" in text and "Ništa ne najavljuj" in text
    assert "Maksimalno trajanje" in max_duration_nudge(_bs())


def test_second_call_carries_previous_summary() -> None:
    ctx = parse_metadata(
        make_metadata(call_type="zweittermin", previous_summary="Interes za paket M"),
        room_name=ROOM,
    )
    text = voice_instructions(ctx, _bs(), NOW)
    assert "Interes za paket M" in text
    assert "drugi termin" in text.lower()


def test_callback_opening_names_rueckruf() -> None:
    ctx = parse_metadata(make_metadata(call_type="rueckruf"), room_name=ROOM)
    text = voice_instructions(ctx, _bs(), NOW)
    assert "povratni poziv" in text
    assert "AI asistentica" in text
