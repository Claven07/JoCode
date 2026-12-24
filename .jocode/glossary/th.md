# th Glossary

## Sources

- Earlier translation review (link not retained)

## Do Not Translate (Locale Additions)

- `JoCode` (preserve casing in prose; keep `jocode` only in commands, package names, paths, or code)
- `JoCode CLI`
- `CLI`, `TUI`, `MCP`, `OAuth`
- Commands, flags, file paths, and code literals (keep exactly as written)

## Preferred Terms

These are PR-backed preferences and may evolve.

| English / Context                     | Preferred             | Notes                                                                 |
| ------------------------------------- | --------------------- | --------------------------------------------------------------------- |
| Thai language label in language lists | `ไทย`                 | Standardized across locales                                           |
| Language names in language pickers    | Native names (static) | Keep names like `English`, `Deutsch`, `ไทย` consistent across locales |

## Guidance

- Prefer natural Thai phrasing over literal translation
- Keep tone short and clear for buttons and labels
- Preserve technical artifacts exactly: commands, flags, code, URLs, model IDs, and file paths
- Keep language names static/native in language pickers instead of translating them per current locale

## Avoid

- Avoid translating language names differently per current locale in language lists
- Avoid changing `ไทย` to another display form for the Thai language option unless the product standard changes
