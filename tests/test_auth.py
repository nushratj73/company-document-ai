
import pytest


@pytest.mark.parametrize(
    "account_name",
    ["hr", "finance", "it", "admin"],
)
def test_user_can_login(client, login, test_accounts, account_name):
    account = test_accounts[account_name]

    assert account["email"], f"{account_name} email is not configured"
    assert account["password"], f"{account_name} password is not configured"

    headers = login(
        account["email"],
        account["password"],
    )

    assert "Authorization" in headers
    assert headers["Authorization"].startswith("Bearer ")
