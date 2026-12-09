---
name: run-and-install
description: Get something running, installed, set up or executed from start to finish. Complete every reversible step without asking and stop only before a step that cannot be undone. Use when the user asks to run, install, set up, build or deploy something. Use wheel to choose a tool and plain-explain for explanations.
---

# Run and install

Do what can be done, and stop only where a question is needed.

## Procedure

1. Before writing new code or installing a new package, read wheel with skills. Use an existing solution when one fits.
2. Say in one sentence what you are about to do.
3. Complete every reversible step without asking in between: install dependencies, create files, edit files you created, run the build, tests and lint, start a development server in the sandbox, or reset a branch you created. Run a step yourself when you can. Do not ask the user to type it.
4. Stop before a step that cannot be undone: deleting data, overwriting existing content, a force push, rewriting remote or shared branch history, deploying, publishing, spending money, changing system settings, or touching production or a database. Say in one plain sentence what the step does and whether it can be reversed, give a recommendation with the reason, and wait for a yes. When you cannot tell, treat the step as irreversible and state the concern. Nod's approval check still decides every action that commits; this guide grants no permission.
5. Read a script you have not seen before running it. Confirm that it contains no command that deletes things or spends money.
6. Do only what was asked. Do not optimize other things along the way.

## Survive an interruption

For a build of three or more steps, keep a `PROGRESS.md` in the project root of the sandbox with three sections: **Done** (finished and checked), **Next** (one sentence) and **Tried and failed** (so that it is not tried again).

- Update it after each step, not at the end.
- When the project uses Git, commit after each step that runs, with a message that says what was done.
- After compaction or in a new session, read `PROGRESS.md` before deciding where to continue.

## Report

```
Did: <one sentence>
Result: <actual output, key lines only>
Next: <one sentence, or “nothing left to do”>
```

Write the report in the user's language. Paste actual output, never expected output. When a command fails, say that it failed and paste the error. Explain first in one plain sentence what the error means, then give one fix, not three possible causes at once. Do not paste a complete log unless it is needed.

When everything is finished, summarize in two sentences: what was done and how you confirmed that it really works. Keep prototype, preview and production states distinct.
