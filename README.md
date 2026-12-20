# Reading Intervention Manager

An offline application for organizing reading intervention records: students, assessments, phonics skills, intervention plans, session logs, reading groups, progress monitoring and printable reports. It ships as **one self-contained HTML file** that customers open in Google Chrome or Microsoft Edge. There is no server, account, subscription or installation.

- **Customer download**: `npm run package` creates `dist/Reading-Intervention-Manager/` and `dist/Reading-Intervention-Manager-v1.0.0.zip`.
- **Customer documentation**: `docs/` (sources of START-HERE.pdf, USER-GUIDE.pdf, README.txt, PRIVACY-AND-LICENSE.txt and CHANGELOG.txt).
- **Developer notes**: [DEVELOPMENT.md](DEVELOPMENT.md) covers architecture, the storage strategy and its verification, printing and the release checklist.
- **Testing**: [TESTING.md](TESTING.md) lists what is tested, how to run it, and the latest results.

```bash
npm install
npm run dev        # develop at http://localhost:5173
npm run package    # typecheck, unit tests, build, then create dist/ and the ZIP
npm run e2e dist/Reading-Intervention-Manager/ReadingInterventionManager.html
```

## What is in the customer package

| File | Purpose |
| --- | --- |
| `ReadingInterventionManager.html` | The application (all code, styles and fonts inlined) |
| `START-HERE.pdf` | One-page introduction |
| `USER-GUIDE.pdf` | Full guide, with screenshots |
| `README.txt` | Install, opening, browsers, offline use, backups, troubleshooting, privacy, license |
| `PRIVACY-AND-LICENSE.txt` | Privacy, single-user license, third-party notices |
| `SAMPLE-DATA.json` | A sample backup with five fictional students |
| `CHANGELOG.txt` | Version history |

## Principles

- All data stays in the browser on the user's computer, with automatic saving, a recovery copy, validated backup and restore, and CSV exports.
- No network access (enforced by a Content Security Policy), and no analytics or tracking.
- A record-keeping tool. It makes no claims of standardized or validated assessment, diagnosis, prescribed interventions or legal compliance.
