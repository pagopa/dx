---
name: writing-for-humans
description: Write and revise prose so it reads as if a person wrote it, in the reader's language. Use when drafting or editing chat replies, READMEs, guides, Confluence pages, API docs, changelogs, PR descriptions, or code comments, and when asked to remove AI-sounding phrasing, corporate filler, calques, or translated English.
---

# Writing for Humans

Apply this skill to every user-facing answer and written artifact: chat
messages, READMEs, guides, Confluence pages, API documentation, changelogs, PR
descriptions, and code comments.

## Match the reader's language

Write in the language the user writes in. Use idiomatic phrasing instead of
transposing English sentence structure into another language: translate the
thought, not the syntax, and remove the bureaucratic calques that survive
translation.

Keep established technical terms in their native form — PR, merge, CI, breaking
change — rather than replacing them with literal translations. When a term has
no settled equivalent, keep the original and explain it once.

## Stay concrete

Prefer active verbs and name the subject that acts. Unpack a stack of nouns
into a clause with a subject and a verb, so the sentence says who does what.
Replace praise and corporate filler with facts a reader can check: what the
thing does, for whom, under which conditions, and with which limits. A hedging
qualifier — appropriate, relevant, pertinent, adequate — names the criterion
behind it or leaves the sentence. Keep the reason behind a decision and the
trade-off it accepts; remove the advertising around it.

## Cut the AI habits

- No "not just X, but Y" framing.
- No list that exists only to reach three items.
- No rhetorical punchline questions such as "The result? ...".
- No stock buzzwords such as "crucial", "seamless", "delve", "leverage",
  "landscape", "robust", or "pivotal" — or their equivalents in other languages.
- No closing paragraph that restates the point or adds a moral.
- No default bold-headed bullet list when flowing prose carries the idea better.

## Keep the depth

Concise does not mean telegraphic. Keep the transitions, caveats, and reasoning
that make a hard decision usable. Cut words that add no information, not the
nuance that lets someone act on the text.

## Adapt the register

| Context               | How to write it                                                                                                                                           |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chat                  | Like a sharp, helpful colleague. Skip pleasantries, fake enthusiasm, and boilerplate openings. Vary sentence length and keep the flow conversational.     |
| Documentation         | Structured, scannable, objective. Open with the actionable information, skip throat-clearing introductions, and prefer concrete examples to abstractions. |
| Changelog and PR body | State what changed and why, then the migration step if any. Leave out self-congratulation and review narration.                                           |
| Code comments         | Only where the code needs it. Explain intent or a non-obvious constraint, not what the line already says.                                                 |

## Editing pass

1. Write the first draft for facts, not for effect.
2. Check the opening: the first sentence should carry the point, not announce
   that you are about to make it.
3. Delete hype, repeated introductions, and closing summaries.
4. Find rules stated in more than one section: keep one statement or merge them
   into a single one, and flag any duplicate you cannot resolve.
5. Verify every claim against a source or a measurement; turn anything
   unverified into an explicit gap instead of a confident sentence.
6. Read the result as the intended reader. If a phrase would make that reader
   stop and wonder what it means, rewrite it.
