---
name: sweep-comments
description: Sweep the files changed in this implementation for comments that break the comment policy in docs/project-rules.md, and fix them.
disable-model-invocation: true
---

# Comment sweep

Scope: only the files changed in this implementation (`git diff --name-only` against the starting commit, plus untracked files, leaving out `doc-temp/`).

Apply the comment policy in `docs/project-rules.md`:

- Every comment must pass both core tests (DURABILITY and NON-REDUNDANCY), be one of the six allowed types, and match none of the six denied types.
- Feature IDs (F01 to F21) and decision IDs (Dnn) are allowed as spec references. Task-list items, bug numbers and doc-temp plan citations are not.
- Remove or rewrite anything outside the allowlist or matching the denylist.
- When a comment mixes a denied part with a real contract, why or domain explanation, strip only the denied part and keep the rest.
- Cover every file type in scope: `.js` (`//` and `/* */`), `.css` (`/* */`), `.html` (`<!-- -->`), `.md`, and any other.
- Check `title` and tooltip text too: text shown to reviewers must not cite plan docs or task-list items.

If the files are already clean, say so and stop instead of making changes.

Finish with a list of each comment changed or removed (file:line, before, after, which rule).
