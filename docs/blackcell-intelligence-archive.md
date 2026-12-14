# BLACKCELL Intelligence Archive

Permanent retention is the intended policy for authorized historical records from War Room and Conflict Monitor. The initial implementation preserves normalized UN News, UCDP candidate and annual, and CFR snapshots. It is a private server component, not a public site deployment.

## Activate on the VPS

Use a dedicated non-root service account. Provision a directory outside the checkout and outside all HTTP document roots, owned by that service account with mode 0700. The examples use /var/lib/blackcell-intelligence. Do not commit its database, cached files, backup files or generated HTML.

From an approved deployed checkout, run as the service account:

```sh
python3 scripts/blackcell-intelligence-archive.py --directory /var/lib/blackcell-intelligence refresh
python3 scripts/blackcell-intelligence-archive.py --directory /var/lib/blackcell-intelligence verify
python3 scripts/blackcell-intelligence-archive.py --directory /var/lib/blackcell-intelligence render
```

Configure a private systemd timer or equivalent scheduler: feed every 30 minutes, other three sources daily, integrity verification and online backup daily. Use the --source option on refresh for each source. Store UCDP credentials in an approved private service environment, never in the repository. Alert administrators on nonzero exits. Configure encrypted independent backups and periodic restore drills; the backup command itself produces a local unencrypted SQLite copy. Disk encryption and durable offsite copies require separate infrastructure configuration.

Search and export:
```sh
python3 scripts/blackcell-intelligence-archive.py --directory /var/lib/blackcell-intelligence list --query Sudan
python3 scripts/blackcell-intelligence-archive.py --directory /var/lib/blackcell-intelligence render --source feed --query Sudan
python3 scripts/blackcell-intelligence-archive.py --directory /var/lib/blackcell-intelligence list --day 2026-12-14
```

The generated HTML is a private offline snapshot viewer. Do not serve it directly via a public route. An authenticated and authorization-checked archive API and integrated Uniform Dominion archive page are separate work. Do not claim that production archiving is active until the timer, backup, access checks and successful captures are verified.

## Scope and acceptance

- Retain validated source snapshots by SHA-256; duplicate snapshots do not replace older payloads. Daily observations are retained separately.
- Before activating, backfill available historical snapshots from existing authorized storage and repository history using the capture command; historical observation dates are not reconstructed automatically.
- Existing upstream importers normalize and cap certain reports. The archive does not recover reports omitted by these importers or guarantee uninterrupted source availability.
- Full article bodies, original licensed upstream files, photographs and videos, manually authored intelligence, historical maps, classification change history, private media and user information require separate authorized ingestion and storage integration. No private data belongs in the public GitHub repository.
- Append-only database triggers prevent normal SQL updates/deletes; they do not protect against filesystem administrators or physical loss.
- Run regression tests with `python3 -m unittest discover -s tests -p test_intelligence_archive.py`. Verify source capture on the VPS, scheduled runs without browser sessions, restart persistence, checksum integrity, backups and authenticated access before launch.
