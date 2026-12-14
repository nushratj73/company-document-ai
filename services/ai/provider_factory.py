
import os

from dotenv import load_dotenv

from services.ai.base import BaseAIProvider
from services.ai.gemini_provider import GeminiProvider
from services.ai.openai_compatible_provider import (
    OpenAICompatibleProvider,
)

load_dotenv()


def get_ai_provider() -> BaseAIProvider:
    provider_name = os.getenv(
        "AI_PROVIDER",
        "gemini",
    ).strip().lower()

    if provider_name == "gemini":
        return GeminiProvider()

    if provider_name == "local":
        return OpenAICompatibleProvider()

    raise ValueError(
        f"Unsupported AI provider: {provider_name}"
    )
