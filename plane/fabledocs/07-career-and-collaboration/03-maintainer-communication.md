# Maintainer Communication

Open source (and any team) runs on communication that respects other people's time. The meta-rule: **do your homework first, then ask a specific question with evidence.** Never outsource your thinking.

## Asking for help without outsourcing thinking

Bad: "How does the issue create flow work?" (Makes someone re-explain what the code shows.)
Good: "I traced issue create from `IssueViewSet.create` (`views/issue/base.py:394`) through the three `.delay()` calls. I understand the activity and webhook tasks, but I can't tell whether `issue_description_version_task` runs before or after the activity is persisted — does ordering matter here?"

The good version shows you read the code, states what you understand, and asks one precise question. That gets a fast, useful answer and builds your reputation.

## Writing a good bug report

Include: environment, exact repro steps, expected vs actual, and a **minimal** example. For Plane:
```
**Environment**: self-hosted, v1.3.1, docker compose
**Steps**: 1) create issue as GUEST in a project with guest_view_all_features=false
          2) view the board count vs the list
**Expected**: count matches visible issues
**Actual**: count includes issues the guest can't see
**Evidence**: response from GET .../issues/ shows total=N but list has M<N items
**Suspected**: views/issue/base.py:299-310 filters the list but maybe not the total
```
A report with a repro and a suspected anchor is 10x more actionable than "counts are wrong."

## Minimal reproductions

Strip everything not needed to trigger the bug. A repro that requires your whole environment wastes the maintainer's time; one that's "create these two rows, call this endpoint, observe X" gets fixed. This is also a *debugging* skill — often you find the cause while minimizing (`05-quality-engineering/03`).

## Proposing a feature

Lead with the *problem*, not your solution. "Integrations can't tell if a webhook is genuine" invites discussion; "add HMAC to webhooks" presumes the answer. Reference how it fits existing patterns. Link an RFC for anything non-trivial (`02-writing-prs-and-rfcs.md`).

## Respectful disagreement

You'll disagree with a reviewer or a maintainer's direction. The pattern: acknowledge their point, state your reasoning with evidence, propose a way to decide.
> "That's fair — inlining is simpler to read. My concern is that the guest filter is duplicated in three places, so a fourth endpoint could forget it (that's what caused the count bug). Could we try the shared helper and measure the readability cost? If it's worse, I'll revert."

Disagreement backed by evidence and a willingness to be wrong is a senior trait. Digging in without evidence, or capitulating instantly, are both junior tells.

## Responding to review

- Thank the reviewer; address every comment (fix, or explain why not).
- Don't take it personally — reviews are about the code.
- If you disagree, say so with reasoning, don't silently ignore.
- Push follow-ups you agreed to defer into tracked issues, not "I'll remember."

## Templates

**Asking a question**:
> Context: <what I'm doing>. I've read <anchors> and understand <X>. I'm stuck on <one specific thing>. My current hypothesis is <Y>. Is that right, or am I missing something?

**Reporting a bug**: environment / steps / expected / actual / evidence / suspected anchor.

**Proposing a feature**: problem / who's affected / how it fits existing patterns / rough approach / open questions.

**Responding to a hard review comment**: acknowledge / reasoning with evidence / proposed resolution / offer to be wrong.

## Interview angle

Behavioral rounds probe exactly this: "Tell me about a disagreement with a colleague." The strong answer shows evidence-based reasoning, respect, and a decision mechanism — not who won. Build these stories from real interactions (or from the contribution tickets) in `08-interview-prep/06-behavioral-star-stories.md`.
