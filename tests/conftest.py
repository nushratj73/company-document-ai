
import os

import pytest
from fastapi.testclient import TestClient

from main import app


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def login(client):
    def _login(email: str, password: str):
        response = client.post(
            "/auth/login",
            json={
                "email": email,
                "password": password,
            },
        )

        assert response.status_code == 200, (
            f"Login failed for {email}: {response.text}"
        )

        token = response.json()["access_token"]

        return {
            "Authorization": f"Bearer {token}"
        }

    return _login


@pytest.fixture
def test_accounts():
    return {
        "hr": {
            "email": os.getenv("TEST_HR_EMAIL"),
            "password": os.getenv("TEST_HR_PASSWORD"),
        },
        "finance": {
            "email": os.getenv("TEST_FINANCE_EMAIL"),
            "password": os.getenv("TEST_FINANCE_PASSWORD"),
        },
        "it": {
            "email": os.getenv("TEST_IT_EMAIL"),
            "password": os.getenv("TEST_IT_PASSWORD"),
        },
        "admin": {
            "email": os.getenv("TEST_ADMIN_EMAIL"),
            "password": os.getenv("TEST_ADMIN_PASSWORD"),
        },
    }
