---
name: commit-message
description: Suggest one Conventional Commits message (type(scope): subject) for the staged changes. The user commits; this skill never does.
disable-model-invocation: true
---

# Commit message

Format: Conventional Commits with a scope.

```
<type>(<scope>): <subject>
```

- **type:** `feat`, `fix`, `docs`, `refactor`, `style`, `test`, `chore`.
- **scope:** the area changed, in kebab-case: a screen (`board`, `timeline`, `my-work`, `standup`, `tickets`, `project-page`, `reports`), `card` (back of the card), `shell` (top bar, strip, dialogs), `data` (`data.js`), `styles`, or `rules` (docs and agent setup). Pick the one area most of the change is in.
- **subject:** imperative, lower case, no full stop, under 72 characters in total.
- **body:** only when the subject can't say why; 1 to 3 short lines after a blank line.

Examples:

- `feat(board): add owner and helpers to the back of the card`
- `fix(board): mark a ticket picked up when it moves into working on`
- `feat(data): fill sample data from the technical update sheet`
- `docs(rules): add agent rules and shared skills`

Steps:

1. Read the changes: `git diff --staged`, or `git diff` if nothing is staged. Read `git log --oneline -20` and match its style where it has one.
2. Write one message in the format above.

Never add `Co-Authored-By` or any AI or tool trailer ("Generated with", session links). The user chooses the final message.

Give the message only. Don't commit.
