# Looserzz
Single-match India vs Sri Lanka T20 fantasy contest. Requires Python 3.9+ and a modern browser. No package installation.

## Run locally
From the extracted looserzz directory:
```sh
export ADMIN_KEY="$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"
python3 server.py
```
Open http://localhost:8000. To see your generated admin password in a private terminal in that same shell, use `echo "$ADMIN_KEY"` before starting the server. Store it privately. Use dummy phone numbers for practice.

## Match day
Open the key icon in the header and enter the admin key. The page keeps you signed in while you stay in Match operations. Leaving Match operations or refreshing the page requires signing in again. Paste 11 lines per team in the format Player Name, BAT (or WK, AR, BOWL). Set the start in India time and check both lists before opening. The published XIs and deadline are fixed. Participants use the same browser to return to their entries. No OTP is used, so possession of a number is unverified. Keep browser storage enabled. For each score update, edit player totals, label the innings and over, and publish. Final publication closes scoring. Keep a separate database for a rehearsal.

## Hosting
The Python server serves both the frontend and API. Run it behind an HTTPS reverse proxy on a Python-capable host with a persistent volume. Set DATABASE to an absolute SQLite path on that volume, ADMIN_KEY to a secret, and PORT to your host's port. Back up the database privately. Alternatively publish just the contents of web/ on GitHub Pages and set window.API_BASE in config.js to the HTTPS backend origin. Set FRONTEND_ORIGIN on the backend to the exact Pages origin (https://username.github.io, without the repository path). Keep the database and admin key off GitHub. One server instance with persistent local SQLite is intended for a small private contest.

## Rules
Participant scoring help lists all batting and bowling rules. Pick 11 players with at least one wicketkeeper, batter, all-rounder and bowler, and up to 10 from either side. The server applies captain and vice-captain multipliers. Leaderboards refresh every five seconds. Public standings show names and totals before the deadline and reveal lineups once entries lock. If the participant clears browser storage they lose edit access; phone numbers alone do not grant access.

## Version 2 rehearsal
Use a separate DATABASE for practice. Select ODI or T20 before opening the contest. Each database hosts one fixture. After opening it, publish the toss winner and their decision under Match toss. The score editor starts with the team batting first. Switch the batting team when the second innings starts and publish the score to update the public match header. Set the latest team score including extras, wickets and overs in the update label. Paste tab-separated or comma-separated rows using the example in each paste box. Batting status accepts 0 for not out, 1 for out, or a hyphen to clear the status. Empty cells preserve the draft value. A duck requires dismissal at zero runs. Review and publish totals. New contests omit dot balls. Earlier databases retain the old T20 rules.

For a private backup run python3 backup.py contest.sqlite snapshot.sqlite. Restore to a fresh file with python3 backup.py snapshot.sqlite restored.sqlite, then start the server with DATABASE pointing at that file. Keep backups outside the public web directory. This tool requires filesystem access to the database on the host. A local copy does not back up Render. Use a persistent volume or managed database for a live migration. No live cricket API credentials are required; publication is manual.

Run python3 test_match.py to exercise both formats in disposable databases on port 18131.
