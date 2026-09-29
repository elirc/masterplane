# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Python imports
import json
import logging
import time

# Django imports
from django.http import HttpRequest
from django.utils import timezone

# Third party imports
from rest_framework.request import Request

# Module imports
from plane.utils.ip_address import get_client_ip
from plane.utils.exception_logger import log_exception
from plane.bgtasks.logger_task import process_logs

api_logger = logging.getLogger("plane.api.request")

REDACTED_VALUE = "[REDACTED]"
SENSITIVE_HEADER_KEYS = {
    "authorization",
    "cookie",
    "set-cookie",
    "x-api-key",
    "api-key",
    "x-admin-secret-key",
    "live-server-secret-key",
}
SENSITIVE_BODY_KEY_PARTS = ("token", "secret", "password", "api_key", "apikey", "authorization", "cookie")


def _is_sensitive_body_key(key: str) -> bool:
    normalized_key = key.lower().replace("-", "_")
    return any(part in normalized_key for part in SENSITIVE_BODY_KEY_PARTS)


def redact_headers(headers):
    """
    Return a header dictionary with credential-bearing fields redacted.
    """
    return {
        key: REDACTED_VALUE if key.lower() in SENSITIVE_HEADER_KEYS else value
        for key, value in dict(headers).items()
    }


def redact_payload_value(value):
    """
    Recursively redact token-like fields in JSON-compatible payloads.
    """
    if isinstance(value, dict):
        return {
            key: REDACTED_VALUE if _is_sensitive_body_key(str(key)) else redact_payload_value(child_value)
            for key, child_value in value.items()
        }
    if isinstance(value, list):
        return [redact_payload_value(item) for item in value]
    return value


def redact_body(body):
    """
    Redact JSON bodies when possible and leave non-JSON text unchanged.
    """
    if body is None:
        return None
    if body in ("[Binary Content]", "[Could not decode content]"):
        return body

    try:
        parsed_body = json.loads(body)
    except (TypeError, json.JSONDecodeError):
        return body

    try:
        return json.dumps(redact_payload_value(parsed_body))
    except TypeError:
        return body


class RequestLoggerMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def _should_log_route(self, request: Request | HttpRequest) -> bool:
        """
        Determines whether a route should be logged based on the request and status code.
        """
        # Don't log health checks
        if request.path == "/" and request.method == "GET":
            return False
        return True

    def __call__(self, request):
        # get the start time
        start_time = time.time()

        # Get the response
        response = self.get_response(request)

        # calculate the duration
        duration = time.time() - start_time

        # Check if logging is required
        log_true = self._should_log_route(request=request)

        # If logging is not required, return the response
        if not log_true:
            return response

        user_id = (
            request.user.id if getattr(request, "user") and getattr(request.user, "is_authenticated", False) else None
        )

        user_agent = request.META.get("HTTP_USER_AGENT", "")

        # Log the request information
        api_logger.info(
            f"{request.method} {request.get_full_path()} {response.status_code}",
            extra={
                "path": request.path,
                "method": request.method,
                "status_code": response.status_code,
                "duration_ms": int(duration * 1000),
                "remote_addr": get_client_ip(request),
                "user_agent": user_agent,
                "user_id": user_id,
            },
        )

        # return the response
        return response


class APITokenLogMiddleware:
    """
    Middleware to log External API requests to MongoDB or PostgreSQL.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        request_body = request.body
        response = self.get_response(request)
        self.process_request(request, response, request_body)
        return response

    def _safe_decode_body(self, content):
        """
        Safely decodes request/response body content, handling binary data.
        Returns None if content is None, or a string representation of the content.
        """
        # If the content is None, return None
        if content is None:
            return None

        # If the content is an empty bytes object, return None
        if content == b"":
            return None

        # Check if content is binary by looking for common binary file signatures
        if content.startswith(b"\x89PNG") or content.startswith(b"\xff\xd8\xff") or content.startswith(b"%PDF"):
            return "[Binary Content]"

        try:
            return content.decode("utf-8")
        except UnicodeDecodeError:
            return "[Could not decode content]"

    def process_request(self, request, response, request_body):
        api_key_header = "X-Api-Key"
        api_key = request.headers.get(api_key_header)

        # If the API key is not present, return
        if not api_key:
            return

        try:
            redacted_headers = redact_headers(request.headers)
            redacted_body = redact_body(self._safe_decode_body(request_body)) if request_body else None
            redacted_response_body = redact_body(self._safe_decode_body(response.content)) if response.content else None
            log_data = {
                "token_identifier": REDACTED_VALUE,
                "path": request.path,
                "method": request.method,
                "query_params": request.META.get("QUERY_STRING", ""),
                "headers": json.dumps(redacted_headers),
                "body": redacted_body,
                "response_body": redacted_response_body,
                "response_code": response.status_code,
                "ip_address": get_client_ip(request=request),
                "user_agent": request.META.get("HTTP_USER_AGENT", None),
            }
            user_id = (
                str(request.user.id)
                if getattr(request, "user") and getattr(request.user, "is_authenticated", False)
                else None
            )
            # Additional fields for MongoDB
            mongo_log = {
                **log_data,
                "created_at": timezone.now(),
                "updated_at": timezone.now(),
                "created_by": user_id,
                "updated_by": user_id,
            }

            process_logs.delay(log_data=log_data, mongo_log=mongo_log)

        except Exception as e:
            log_exception(e)

        return None
