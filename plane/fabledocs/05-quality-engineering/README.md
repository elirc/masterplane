# 05 — Quality Engineering

Testing, debugging, performance, security, and operations — the disciplines that separate "it works on my machine" from "it works in production and I can prove it."

Files:
1. `01-testing-strategy.md` — the repo's test layers and what belongs where.
2. `02-writing-tests-here.md` — concrete recipes using Plane's actual fixtures/factories.
3. `03-systematic-debugging.md` — the reproduce→narrow→fix→cover method, 5 scenarios.
4. `04-performance-thinking.md` — the performance domains and how to find hotspots.
5. `05-security-checklist.md` — authz/IDOR/XSS/SSRF/CSRF mapped to real code + a pre-merge checklist.
6. `06-observability-and-operations.md` — logging/metrics/health/rollback: "how would I know this broke?"

Start with `01` then `02` to build the testing muscle; `03` is already the highest-signal for interviews.
