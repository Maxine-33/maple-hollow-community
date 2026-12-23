# Christmas in Maple Hollow · Security

## Report a concern

Use the repository’s private vulnerability reporting option if available. Otherwise, ask a maintainer for a private contact method without posting details publicly.

Include the affected revision, browser and operating system, expected behavior, observed behavior and the smallest safe steps to reproduce it locally. Use fictional data. Remove names, local paths, credentials, identifiers and private saves from reports and screenshots.

## Review before sharing

- Rebuild with `python3 tools/build.py`, run `python3 tools/check.py` and follow the [test instructions](README.md#test-your-changes). Try both a fresh game and a resumed game.
- Review staged changes, embedded assets and the history you intend to publish. Ignore rules cannot remove files already in Git.
- Treat browser-delivered code and assets as readable. Keep secrets, private documents, personal data and unnecessary metadata out of the project. Check [asset permissions](ASSETS.md) separately.
- Preserve offline play. Review any changes involving browser storage, script permissions, third-party code or network access.

The game can store progress in the current browser. Clearing site data may erase progress. If the page is hosted online, the host may log page requests. Automated checks cover only the cases they test.
