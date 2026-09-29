# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

import pytest

from plane.utils.issue_filters import issue_filters


@pytest.mark.unit
class TestIssueDateFilters:
    def test_get_updated_at_filter_uses_updated_at_date_field(self):
        filters = issue_filters({"updated_at": "2026-05-01;after"}, "GET")

        assert filters == {"updated_at__date__gte": "2026-05-01"}

    def test_get_created_at_filter_still_uses_created_at_date_field(self):
        filters = issue_filters({"created_at": "2026-05-01;after"}, "GET")

        assert filters == {"created_at__date__gte": "2026-05-01"}

    def test_prefixed_updated_at_filter_preserves_prefix(self):
        filters = issue_filters({"updated_at": "2026-05-01;before"}, "GET", "issue__")

        assert filters == {"issue__updated_at__date__lte": "2026-05-01"}

    def test_post_updated_at_filter_uses_updated_at_date_field(self):
        filters = issue_filters({"updated_at": ["2026-05-01;after"]}, "POST")

        assert filters == {"updated_at__date__gte": "2026-05-01"}
