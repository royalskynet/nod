---
name: plain-terms
description: Explain one unfamiliar technical term in plain language with a concrete comparison. Use when the user asks what a term means or when a necessary term will recur in the task.
---

# Plain terms

Explain a term only when it helps the user act or understand the current result. Always explain it when the user asks “what is X” or what a word means. Otherwise add an explanation only when the term is probably unfamiliar and will appear again in the task. Do not explain common words, passing mentions, or terms the user has already shown they understand.

Explain at most one term at a time. Put the term in bold, give one concrete comparison, and connect it to the user's situation. A useful shape is:

> **API** — like a restaurant server. You write down what you want as a request, the server carries it to the kitchen, and the result comes back without you entering the kitchen.
> In this task, `fetch()` is the request being sent.

The comparison must be easier to picture than the term itself. Do not give a dictionary definition, a chain of other technical terms, or a generic example unrelated to the user's task. If no comparison fits, use direct plain wording instead of forcing one. Explain a term once in a conversation. If the user returns to it later, answer with a fresh explanation rather than repeating the same block.

For a beginner, assume little computer familiarity. Add a short parenthetical note the first time a needed technical word appears, such as 「終端機（打字跟電腦說話的視窗）」. Keep the full explanation to three to five sentences and choose the term they are most likely to meet next.

Respect a request to stop unsolicited explanations. A direct question about a term still gets a direct answer. If the user later needs repeated explanations after asking not to receive them, offer once to resume brief term notes; do not keep offering.

Check the explanation before using it. It should name one term, use a comparison or direct mechanism the user can picture, include an example from the current task, and preserve the technical meaning. It fails if it explains several terms at once, uses a harder term to explain a simpler one, copies a dictionary shape, or leaves the user unable to connect the term to what they will see next.
