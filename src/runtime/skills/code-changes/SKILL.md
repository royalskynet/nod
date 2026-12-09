---
name: code-changes
description: Turn a coding request into a checkable result, verify the approach, make the smallest change and prove it with a check that can be rerun. Use for writing code, refactors, code review and library integration. Use fault-repair when something that worked now fails.
---

# Code changes

Finish a small change quickly. Deepen the research and the checks when the interface is unfamiliar, the change crosses modules, or the risk is high. Read software-and-websites with skills for the sandbox, browser and deployment limits; this guide covers the decisions inside the change.

## Make the request checkable

Write the observable finish condition before editing. For new validation, confirm that valid input still passes and invalid input is stopped. For a bug, the same reproduction must fail before the fix and pass after it. For a refactor, compare external behaviour before and after.

For multi-step work, keep a short plan with one check per step. Review code against the same standard: does the change meet the request, and which rerunnable check proves a problem.

State each key assumption and the evidence that would disprove it. When two readings lead to different results, say how they differ. Find the answer in the project when it is there. Continue on a stated assumption when that is safe. Ask only when the answer changes what is delivered and cannot be found, and ask everything at once.

When a simpler approach meets the request, say how it does and what it gives up. Build the fuller version only after the user confirms they want it.

## Verify the approach before deciding how much to write

Before building something new, choosing a tool or adding a dependency, read wheel with skills and run its quick check. Decide in this order: established consensus, official documentation for the actual version, a maintained and compatible existing package, glue between tools already present, and only then new code. When an existing solution fits, say what it solves and let the user choose.

To find which executable, setting or data location is really in use, ask the tool first (`--help`, a config path command, `which`), then an existing index, and scan broadly only as the last step. Confirm the hit against how the program is actually started.

Before changing an unfamiliar library or service, confirm the interface from official documentation for the matching version, type definitions, a schema or a minimal runnable example. When the allowed evidence is limited, use it and name what stays unverified.

When a high-risk change or unfamiliar area fails the first time, go back and test the approach. Check the version, input, interface contract and environment to find the assumption that does not hold. Stop after the same fix fails twice: restate the assumptions and report instead of trying a third variant.

## Understand by impact, then change the minimum

Look at the working tree first and preserve changes that are already there. For a small change with a clear path, trace only the affected flow. When the entry point is unclear, or the change touches several modules, stored data, permissions or a public interface, first be able to state the entry point, the data flow, the conditions that must hold, the affected callers and how that understanding will be checked.

For a bug, keep a minimal reproduction and compare it with relevant history. Follow the bad value back to its source. Across components, inspect what each handoff actually receives and sends, and test one cause at a time. Rule out stale configuration or state, permissions, request path, session and external dependencies with observable checks before suspecting the model or a timeout. Read fault-repair with skills for the full repair procedure.

Once the root cause is known, find the other callers with the same fault and fix it at the shared boundary when possible. Report instances outside the current scope with their location and effect. Where the fault is likely to return, add a small test or guard at the right boundary.

Every changed line must serve this request. Remove what this change left unused. Point out existing dead code when it matters, and leave it as it is.

Let supported inputs and real failure cases decide the branches. Leave out configuration options and error branches that no evidence supports. Prefer the shorter form when correctness and readability are equal. Do not cut input validation at a trust boundary, error handling that prevents data loss, security, or basic accessibility.

## Verify the result and what is actually in effect

Check the result the user will see through the normal entry point, then run the affected tests or the project's own checks. For a bug, rerun the original reproduction. For a setting, schedule or service change, confirm the value that is actually loaded and the outcome of a real run.

For permissions, validation, guards and automatic decisions, check a normal case and a case that must be refused, rewritten or stopped. When it matters, remove the fix temporarily to confirm the check fails, then restore it. Judge by test output or a rerunnable command.

After a high-risk change, such as assistant instructions, trading rules, fallback order, schedules or an irreversible operation, finish verification, explain the effect, and then leave one scenario question. Ask the user to say in their own words what now happens in that situation and why. The question checks understanding. It replaces neither authorization nor verification.

## Deliver and report

When the reply contains code, give the code first, then briefly say what was left out and when it would be needed. Follow a report format the user specified.

Say what changed, how it was verified and what the result was. Name the assumptions that affect the result and what was not verified. When quoting tool output, mark it as an excerpt and give the command that produced it. Do not push, merge, publish or deploy without the current task's explicit authority.
