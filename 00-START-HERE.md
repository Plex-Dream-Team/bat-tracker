# BAT Tracker: Start Here

This repository is the BAT Tracker's dev kit. It is the only memory that carries over between chats.

If Josh opens a chat with just a link to this repo (or a zip of it) and no message, that's on purpose. Do this:

1. Read `HANDOFF.md` in full. It describes how the app works now, his preferences and the decisions behind them.
2. Don't read `CHANGELOG.md` up front. Before changing a feature, run `grep -n -i "<feature>" CHANGELOG.md` and read what comes up. HANDOFF.md is the short version; the full write-ups are in CHANGELOG.md under "Feature Notes". `HANDOFF-archive.md` is the old long handoff: search it only if something seems missing.
3. Check the Suggestion Box yourself through the Supabase connector (see HANDOFF.md, Start Here). Only if the connector isn't available, ask Josh to click **Ask Claude to Review** and paste it. If items are open, work through all of them once you're caught up (his own request first if he made one).
4. Reply in two or three short lines: you're caught up, what's open, what you'll do.

Key facts:
- Live site: https://plex-dream-team.github.io/bat-tracker/ (GitHub Pages, publishes from the `main` branch).
- Data and logins: Supabase project `pqibwmxoeltuxwtxwiem`. The repo is public, so **never commit donor data, client names, emails or secret keys**.
- Three users: Josh (admin), John and Mayra. Only the admin sees Ask Claude to Review, Mark Done and Admin Settings.
- Tests: `python3 tests/run-tests.py` runs the whole app offline against a fake database. Run it before every push.
