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
Under Admin desk paste 11 lines per team, each in the format Player Name, BAT (or WK, AR, BOWL). Set the start in India time. Check both lists before opening; the published XIs and deadline are fixed. Participants use the same browser to return to their entries. No OTP: possession of a number is not verified. Keep browser storage enabled. For each score update edit player totals, switching players within the form, label the innings and over, and publish. Final publication closes scoring. Keep a separate database for a rehearsal.

## Hosting
The Python server serves both the frontend and API. Run it behind an HTTPS reverse proxy on a Python-capable host with a persistent volume. Set DATABASE to an absolute SQLite path on that volume, ADMIN_KEY to a secret, and PORT to your host's port. Back up the database privately. Alternatively publish just the contents of web/ on GitHub Pages and set window.API_BASE in config.js to the HTTPS backend origin. Set FRONTEND_ORIGIN on the backend to the exact Pages origin (https://username.github.io, without the repository path). Keep the database and admin key off GitHub. One server instance with persistent local SQLite is intended for a small private contest.

## Rules
Participant scoring help lists all batting and bowling rules. Fielding and appearance points are excluded. The server applies captain and vice-captain multipliers. Leaderboards refresh every five seconds. Public standings show names and totals only. If the participant clears browser storage they lose edit access; phone numbers alone do not grant access.
