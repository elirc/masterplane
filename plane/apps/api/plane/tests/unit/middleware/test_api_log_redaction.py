import json

from plane.middleware.logger import REDACTED_VALUE, redact_body, redact_headers


def test_redact_headers_removes_credentials():
    headers = {
        "Authorization": "Bearer secret",
        "Cookie": "sessionid=secret",
        "X-Api-Key": "plane_api_secret",
        "User-Agent": "test-client",
    }

    assert redact_headers(headers) == {
        "Authorization": REDACTED_VALUE,
        "Cookie": REDACTED_VALUE,
        "X-Api-Key": REDACTED_VALUE,
        "User-Agent": "test-client",
    }


def test_redact_body_redacts_nested_token_fields():
    redacted = json.loads(
        redact_body(
            json.dumps(
                {
                    "token": "secret",
                    "nested": {"api_key": "secret", "safe": "value"},
                    "items": [{"password": "secret"}],
                }
            )
        )
    )

    assert redacted["token"] == REDACTED_VALUE
    assert redacted["nested"]["api_key"] == REDACTED_VALUE
    assert redacted["nested"]["safe"] == "value"
    assert redacted["items"][0]["password"] == REDACTED_VALUE


def test_redact_body_leaves_malformed_or_binary_body_safe():
    assert redact_body("{not json") == "{not json"
    assert redact_body("[Binary Content]") == "[Binary Content]"
