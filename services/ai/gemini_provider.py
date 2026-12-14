
import os
import time

from dotenv import load_dotenv
from fastapi import HTTPException
from google import genai
from google.genai import errors, types

from services.ai.base import BaseAIProvider


load_dotenv()


class GeminiProvider(BaseAIProvider):
    """
    Gemini implementation of the common AI provider interface.
    """

    def __init__(self):
        api_key = os.getenv("GEMINI_API_KEY")

        if not api_key:
            raise ValueError("GEMINI_API_KEY is missing from .env")

        self.model = os.getenv(
            "GEMINI_GENERATION_MODEL",
            "gemini-3.8-flash",
        )

        self.client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(
                timeout=60000,
            ),
        )

    def generate_response(self, prompt: str) -> str:
        """
        Generate a response using Gemini.
        """

        if not prompt or not prompt.strip():
            raise ValueError("Prompt cannot be empty")

        max_retries = 3

        for attempt in range(max_retries):
            try:
                print(
                    f"Sending request to Gemini "
                    f"(attempt {attempt + 1}/{max_retries})...",
                    flush=True,
                )

                response = self.client.models.generate_content(
                    model=self.model,
                    contents=prompt,
                )

                answer = response.text

                if not answer or not answer.strip():
                    raise ValueError("Gemini returned an empty answer")

                print(
                    "Gemini response received successfully.",
                    flush=True,
                )

                return answer.strip()

            except errors.APIError as error:
                print(
                    f"Gemini API error: {str(error)}",
                    flush=True,
                )

                if error.code == 429:
                    raise HTTPException(
                        status_code=429,
                        detail=(
                            "Gemini API quota exceeded. "
                            "Please try again after quota reset "
                            "or check your Gemini API limits."
                        ),
                    ) from error

                if error.code in (503, 504):
                    if attempt == max_retries - 1:
                        raise HTTPException(
                            status_code=503,
                            detail=(
                                "Gemini AI service is temporarily "
                                "unavailable. Please try again later."
                            ),
                        ) from error

                    wait_seconds = 2 ** (attempt + 1)

                    print(
                        f"Retrying in {wait_seconds} seconds...",
                        flush=True,
                    )

                    time.sleep(wait_seconds)

                else:
                    raise

        raise ValueError("Gemini did not return a response")
