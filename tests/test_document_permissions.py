
import pytest


TEST_DOCUMENTS = {
    "hr": "HR-LEAVE-TEST-PAGE-3",
    "finance": "FIN-EXPENSE-TEST-PAGE-3",
    "it": "IT-ACCESS-TEST-PAGE-3",
    "operations": "OPS-PROCUREMENT-TEST-PAGE-3",
}


def search_chunks(client, headers, query):
    response = client.get(
        "/documents/search/chunks",
        params={"q": query},
        headers=headers,
    )

    assert response.status_code == 200, response.text

    return response.json()["items"]


@pytest.mark.parametrize(
    "employee, own_department",
    [
        ("hr", "hr"),
        ("finance", "finance"),
        ("it", "it"),
    ],
)
def test_employee_can_access_own_private_document(
    client, login, test_accounts, employee, own_department
):
    account = test_accounts[employee]
    headers = login(account["email"], account["password"])

    results = search_chunks(
        client,
        headers,
        TEST_DOCUMENTS[own_department],
    )

    assert results, (
        f"{employee} could not find their own private document"
    )


@pytest.mark.parametrize(
    "employee, other_department",
    [
        ("hr", "finance"),
        ("hr", "it"),
        ("finance", "hr"),
        ("finance", "it"),
        ("it", "hr"),
        ("it", "finance"),
    ],
)
def test_employee_cannot_access_other_department_private_document(
    client, login, test_accounts, employee, other_department
):
    account = test_accounts[employee]
    headers = login(account["email"], account["password"])

    results = search_chunks(
        client,
        headers,
        TEST_DOCUMENTS[other_department],
    )

    assert results == [], (
        f"{employee} accessed another department's private document: "
        f"{other_department}"
    )


@pytest.mark.parametrize(
    "department",
    ["hr", "finance", "it", "operations"],
)
def test_admin_can_access_all_private_documents(
    client, login, test_accounts, department
):
    account = test_accounts["admin"]
    headers = login(account["email"], account["password"])

    results = search_chunks(
        client,
        headers,
        TEST_DOCUMENTS[department],
    )

    assert results, (
        f"Admin could not access private {department} document"
    )

# ==========================================
# PUBLIC DOCUMENT PERMISSION TESTS
# ==========================================

PUBLIC_TEST_DOCUMENTS = {
    "hr": "walkways",
    "finance": "reimbursement",
    "it": "password",
}


@pytest.mark.parametrize(
    "employee, public_department",
    [
        ("hr", "finance"),
        ("hr", "it"),
        ("finance", "hr"),
        ("finance", "it"),
        ("it", "hr"),
        ("it", "finance"),
    ],
)
def test_employee_can_access_other_department_public_document(
    client, login, test_accounts, employee, public_department
):
    account = test_accounts[employee]
    headers = login(account["email"], account["password"])

    results = search_chunks(
        client,
        headers,
        PUBLIC_TEST_DOCUMENTS[public_department],
    )

    assert results, (
        f"{employee} could not access {public_department}'s public document"
    )


@pytest.mark.parametrize(
    "department",
    ["hr", "finance", "it"],
)
def test_admin_can_access_all_public_documents(
    client, login, test_accounts, department
):
    account = test_accounts["admin"]
    headers = login(account["email"], account["password"])

    results = search_chunks(
        client,
        headers,
        PUBLIC_TEST_DOCUMENTS[department],
    )

    assert results, (
        f"Admin could not access public {department} document"
    )

    # ==========================================
# DOCUMENT SEARCH PAGINATION TESTS
# ==========================================

def test_document_search_pagination(
    client, login, test_accounts
):
    account = test_accounts["admin"]
    headers = login(account["email"], account["password"])

    # First page
    first_response = client.get(
        "/documents/search/chunks",
        params={
            "q": "company",
            "page_size": 2,
            "offset": 0,
        },
        headers=headers,
    )

    assert first_response.status_code == 200
    first_data = first_response.json()

    assert len(first_data["items"]) == 2
    assert first_data["has_more"] is True

    # Second page
    second_response = client.get(
        "/documents/search/chunks",
        params={
            "q": "company",
            "page_size": 2,
            "offset": 2,
        },
        headers=headers,
    )

    assert second_response.status_code == 200
    second_data = second_response.json()

    assert len(second_data["items"]) == 2

    # Verify that both pages contain different chunks
    first_ids = {
        item["chunk_id"] for item in first_data["items"]
    }

    second_ids = {
        item["chunk_id"] for item in second_data["items"]
    }

    assert first_ids.isdisjoint(second_ids), (
        "Duplicate chunks found between first and second page"
    )