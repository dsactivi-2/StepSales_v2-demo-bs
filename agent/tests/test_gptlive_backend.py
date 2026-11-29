"""GPT-Live-Backend: direkt OpenAI mit eigenem Key (Default, ADR-0015) oder LiveKit Inference
(nur gpt-live-1, #30)."""

from __future__ import annotations

import dataclasses

import pytest
from conftest import make_settings

from stepsales_agent.config import DEFAULT_MODELS, ConfigError, load_settings
from stepsales_agent.models import build_llm, build_vad


def _env(monkeypatch: pytest.MonkeyPatch, **values: str) -> None:
    for key in (
        "STEPSALES_GPTLIVE_BACKEND",
        "OPENAI_API_KEY",
        "LIVEKIT_SIP_OUTBOUND_TRUNK_ID",
        "STEPSALES_MODEL",
        "STEPSALES_AGENT_NAME",
    ):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setenv("STEPSALES_WEB_TEST", "true")
    monkeypatch.setenv("STEPSALES_LANGUAGE", "de")  # Backend-Tests sprachunabhängig
    for key, value in values.items():
        monkeypatch.setenv(key, value)


def test_default_backend_is_openai_with_gpt_live_11(monkeypatch) -> None:
    _env(monkeypatch, STEPSALES_VARIANT="gptlive", OPENAI_API_KEY="sk-test-not-real")
    s = load_settings()
    assert (s.gptlive_backend, s.model) == ("openai", "openai/gpt-live-1.1")


def test_openai_backend_requires_key(monkeypatch) -> None:
    _env(monkeypatch, STEPSALES_VARIANT="gptlive", STEPSALES_GPTLIVE_BACKEND="openai")
    with pytest.raises(ConfigError, match="OPENAI_API_KEY"):
        load_settings()


def test_default_without_key_fails_fast(monkeypatch) -> None:
    _env(monkeypatch, STEPSALES_VARIANT="gptlive")
    with pytest.raises(ConfigError, match="OPENAI_API_KEY"):
        load_settings()


@pytest.mark.parametrize("model", ["openai/gpt-live-1.1", "gpt-live-1.1"])
def test_inference_refuses_gpt_live_11(monkeypatch, model) -> None:
    _env(
        monkeypatch,
        STEPSALES_VARIANT="gptlive",
        STEPSALES_GPTLIVE_BACKEND="inference",
        STEPSALES_MODEL=model,
    )
    with pytest.raises(ConfigError, match="LiveKit Inference"):
        load_settings()


def test_inference_still_allows_gpt_live_1(monkeypatch) -> None:
    # Rückweg ohne Code-Änderung: Secrets auf gpt-live-1 + Inference
    _env(
        monkeypatch,
        STEPSALES_VARIANT="gptlive",
        STEPSALES_GPTLIVE_BACKEND="inference",
        STEPSALES_MODEL="openai/gpt-live-1",
    )
    s = load_settings()
    assert (s.gptlive_backend, s.model) == ("inference", "openai/gpt-live-1")


def test_inference_accepts_unprefixed_gpt_live_1(monkeypatch) -> None:
    # Config prefixiert intern; der gespeicherte Wert bleibt der gesetzte Secret-String
    _env(
        monkeypatch,
        STEPSALES_VARIANT="gptlive",
        STEPSALES_GPTLIVE_BACKEND="inference",
        STEPSALES_MODEL="gpt-live-1",
    )
    s = load_settings()
    assert (s.gptlive_backend, s.model) == ("inference", "gpt-live-1")


def test_agent_name_override_only_in_web_test(monkeypatch) -> None:
    _env(
        monkeypatch,
        STEPSALES_VARIANT="gptlive",
        OPENAI_API_KEY="sk-test-not-real",
        STEPSALES_AGENT_NAME="stepsales-gptlive-11",
    )
    assert load_settings().agent_name == "stepsales-gptlive-11"
    monkeypatch.setenv("STEPSALES_WEB_TEST", "false")
    monkeypatch.setenv("N8N_TOOLS_WEBHOOK_URL", "https://n8n.example/webhook/x")
    monkeypatch.setenv("N8N_TOOLS_WEBHOOK_SECRET", "s")
    with pytest.raises(ConfigError, match="STEPSALES_AGENT_NAME"):
        load_settings()


def test_agent_name_override_validated(monkeypatch) -> None:
    _env(
        monkeypatch,
        STEPSALES_VARIANT="gptlive",
        OPENAI_API_KEY="sk-test-not-real",
        STEPSALES_AGENT_NAME="Bad Name!",
    )
    with pytest.raises(ConfigError, match="STEPSALES_AGENT_NAME"):
        load_settings()


def test_openai_backend_irrelevant_for_gemini(monkeypatch) -> None:
    _env(monkeypatch, STEPSALES_VARIANT="gemini", STEPSALES_GPTLIVE_BACKEND="openai")
    assert load_settings().variant == "gemini"


def test_unknown_backend_refused(monkeypatch) -> None:
    _env(monkeypatch, STEPSALES_VARIANT="gptlive", STEPSALES_GPTLIVE_BACKEND="azure")
    with pytest.raises(ConfigError, match="inference"):
        load_settings()


def test_openai_backend_builds_plugin_model(monkeypatch) -> None:
    from livekit.plugins.openai.realtime import GPTLiveModel

    monkeypatch.setenv("OPENAI_API_KEY", "sk-test-not-real")
    settings = dataclasses.replace(
        make_settings(),
        variant="gptlive",
        model=DEFAULT_MODELS["gptlive"],  # Produktions-Default mit Inference-Präfix
        voice="marin",
        gptlive_backend="openai",
    )
    model = build_llm(settings, "backend")
    assert isinstance(model, GPTLiveModel)
    assert model._opts.model == "gpt-live-1.1"


def test_openai_model_id_strips_inference_prefix() -> None:
    from stepsales_agent.models import openai_model_id

    assert openai_model_id("openai/gpt-live-1") == "gpt-live-1"
    assert openai_model_id("gpt-live-1") == "gpt-live-1"
    assert openai_model_id("openai/gpt-live-1.1") == "gpt-live-1.1"


def test_vad_only_for_gptlive(monkeypatch) -> None:
    """GPT-Live braucht Silero-VAD für Barge-in; Gemini hat eigene Aktivitätserkennung."""
    from stepsales_agent import models as models_mod

    created: list[dict[str, str]] = []

    def _fake_vad(**kwargs: str) -> str:
        created.append(kwargs)
        return "silero-vad"

    monkeypatch.setattr(models_mod.inference, "VAD", _fake_vad)
    assert build_vad(make_settings(variant="gptlive")) == "silero-vad"
    assert created == [{"model": "silero"}]
    assert build_vad(make_settings(variant="gemini")) is None
