
import os

import httpx

from services.ai.base import BaseAIProvider


class OpenAICompatibleProvider(BaseAIProvider):
    """
    Provider for APIs that support OpenAI-compatible
    Chat Completions format.
    """

    def __init__(self):
        self.base_url = os.getenv(
            "LOCAL_AI_BASE_URL", ""
        ).strip().rstrip("/")

        self.api_key = os.getenv(
            "LOCAL_AI_API_KEY", ""
        ).strip()

        self.model = os.getenv(
            "LOCAL_AI_MODEL", ""
        ).strip()

        if not self.base_url:
            raise ValueError("LOCAL_AI_BASE_URL is missing")

        if not self.model:
            raise ValueError("LOCAL_AI_MODEL is missing")

        self.timeout = float(
            os.getenv("LOCAL_AI_TIMEOUT", "120")
        )

    def generate_response(self, prompt: str) -> str:
        """
        Generate a response using an OpenAI-compatible API.
        """

        if not prompt or not prompt.strip():
            raise ValueError("Prompt cannot be empty")

        endpoint = f"{self.base_url}/chat/completions"

        headers = {
            "Content-Type": "application/json",
        }

        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"

        payload = {
            "model": self.model,
            "messages": [
                {
                    "role": "user",
                    "content": prompt,
                }
            ],
            "temperature": 0.2,
        }

        try:
            with httpx.Client(timeout=self.timeout) as client:
                response = client.post(
                    endpoint,
                    headers=headers,
                    json=payload,
                )

                response.raise_for_status()

                data = response.json()

                answer = data["choices"][0]["message"]["content"]

                if not isinstance(answer, str) or not answer.strip():
                    raise ValueError(
                        "Local AI API returned an empty or invalid answer"
                    )

                return answer.strip()

        except httpx.TimeoutException as error:
            raise RuntimeError(
                "Local AI API request timed out"
            ) from error

        except httpx.HTTPStatusError as error:
            raise RuntimeError(
                f"Local AI API returned HTTP {error.response.status_code}"
            ) from error

        except httpx.RequestError as error:
            raise RuntimeError(
                "Unable to connect to Local AI API"
            ) from error

        except (KeyError, IndexError, TypeError) as error:
            raise RuntimeError(
                "Local AI API returned an unexpected response format"
            ) from error
