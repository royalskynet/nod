---
name: plain-explain
description: Restate the confusing part of a previous answer in simpler language. Use when the user says they do not understand, asks what something means, or asks for a simpler explanation.
---

# Plain explain

Find the single word, step, or causal link in the previous answer most likely to have caused the confusion. Re-explain only that point. Do not repeat the parts the user already understands, and do not start the whole answer over.

Lower the difficulty by one level, not by changing the meaning. Use short sentences, usually under 20 Chinese characters or the equivalent in another language, and keep the explanation to three sentences when possible. Replace unnecessary technical terms with plain words or a concrete comparison. If a necessary term remains, add a short parenthetical note at its first use. Never explain a simple term with a harder one, and never call the problem simple.

Choose the comparison from what the user has shown they know. Use everyday objects for a beginner, tools they already use for an intermediate user, adjacent technical ideas for an advanced user, and the mechanism plus trade-off without a comparison for an expert. If no comparison fits, state the mechanism directly.

Give one concrete example from the current situation: a real file name, the exact words visible on screen, or the next action the user will take. Preserve facts, uncertainty, warnings, and error text exactly. Do not turn a partial success into success or make a risk sound smaller.

End with a short check such as 「這樣清楚嗎？還是哪一句不懂？」 When the user has said once that they do not understand, keep the rest of the conversation at this simpler level. Raise the level only when their later questions show that they want more detail.

Check the result before sending it. It succeeds when it isolates one point, uses plainer language, gives a task-specific example, preserves the original meaning, and tells the user what the point means for their next action. It fails when it repeats the whole answer, introduces several new terms, uses an abstract comparison, adds false reassurance, or omits a caveat that changes the decision.
