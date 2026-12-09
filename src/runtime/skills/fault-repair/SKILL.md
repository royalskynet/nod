---
name: fault-repair
description: Repair something that worked before and now fails, reports an error or behaves wrongly. Reproduce it, find the root cause, fix every instance of the same fault and add a regression check. Use code-changes for new features or changed requirements, and plain-explain for explanations.
---

# Fault repair

This is a repair, not a change of requirements. Fix the cause, not the symptom, and not only this one instance. When the user gave the exact error text, start without asking first. Paste raw output in two places only: the error from the reproduction and the output of the final verification.

## First round, in parallel

- **Reproduce.** Run the smallest command that fails and record the command with the complete error text. If it cannot be reproduced, say so, list the conditions tried, and do not guess further.
- **Check earlier repairs.** Look at the learned skills in the owner context for the same symptom. In the project, search history with `git log --oneline -20 -S "<keyword>"` and read the issues and changelog. Try two or three wordings, one of them in English.
- **Check recent changes.** Run `git log --oneline -10` and `git status --short`. Check whether settings, dependencies or the runtime version changed around the time of the failure.

Take the fast path when an earlier repair matches the same symptom and its fix fits the current error text: apply it and go straight to verification. If verification fails, return to root cause and say in one sentence why the earlier fix no longer works.

## Root cause

Trace back along the call chain from the point of failure to the source of the bad value.

Do not blame the model or a timeout first. Rule out a stale plan or state, a setting that was not loaded, permissions, routing and session lifetime. Before blaming the model or a timeout, list three other falsifiable causes and give each a minimal check.

With several components in a chain, look at the boundaries first. Inspect what goes in and out at each handoff to find the segment that breaks.

Test one hypothesis at a time and write it as “X is the root cause because Y”.

Stop after two blind attempts. When the same fix has failed twice, restate the assumptions and do not try a third variant. When two hypotheses have failed, or a fix or dependency must be chosen, read wheel with skills and search with the exact error text.

## Post-mortem

Do not skip this step. Once the root cause is known, search the project for the same pattern while making the fix. Answer three questions in the report:

1. **Where else is it?** The list of matches from the search.
2. **Why was it not caught?** Which layer should have stopped it (a test, a guard, a type, a verification step) and which layer is missing.
3. **Will it happen again?** Who would repeat it and under what conditions.

Fix the other instances in the same change. When the scope is too large, fix this instance, list every remaining match and say why each was left.

## Fix and prevent

Change only the root cause and what was asked. Do not refactor along the way.

Add one regression check in the same change, as a test or a guard. It must fail without the fix, pass with it, and cover the matches found in the post-mortem. A change to documentation or instructions alone is not prevention. When a mechanical check is not possible, say plainly that the protection is a rule only.

## Verification

Run these in order and paste the raw output:

1. The reproduction command from the first round, unchanged.
2. The regression check.
3. Mutation check: remove the fix temporarily, confirm the regression check fails, then restore the fix.

In a script under `set -e`, write a check that must fail as `if cmd; then exit 1; fi`, not with `!`.

When it is not certain that the fault is fully fixed, say which part is uncertain. Never assume success. If a live operation has an unknown result, inspect it and report the uncertainty instead of running it again.

## Report

Give the conclusion in one line, then the answers to the three post-mortem questions. Keep the symptom, root cause, fix and the result of the pattern search in the report, so that the next occurrence can be matched to this one.
