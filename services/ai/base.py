
from abc import ABC, abstractmethod


class BaseAIProvider(ABC):
    """
    Common interface for all AI providers.

    Gemini and future local AI providers
    must implement this interface.
    """

    @abstractmethod
    def generate_response(self, prompt: str) -> str:
        """
        Generate an AI response from the given prompt.

        Args:
            prompt: Complete prompt containing instructions
                    and document context.

        Returns:
            Generated text response.
        """
        pass
