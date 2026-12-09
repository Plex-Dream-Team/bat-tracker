# BAT Tracker Handoff

Snapshot as of Dec 9, 2026. Live version: Patch 1.53 (Dec 9, 2026), `main` branch, https://plex-dream-team.github.io/bat-tracker/ (Pages turned on Dec 3). History and the long feature write-ups live in CHANGELOG.md; search it, don't read it up front.

## Start Here (for the New Chat)

1. Read this file in full.
2. Get the code: clone `Plex-Dream-Team/bat-tracker` (attach it with add_repo, push access) into `/home/claude/bat-tracker`.
3. Read the Suggestion Box yourself with the Supabase connector (connected Dec 3): `execute_sql` on project `pqibwmxoeltuxwtxwiem`, `select id, kind, page, created, author_name, text, expect, images from public.suggestions where status <> 'done' order by created`. If the connector's tools aren't in the chat, run RefreshMcpTools; if still missing, ask Josh to paste the Ask Claude to Review text. The cloud shell itself still can't reach supabase.co.
4. Work through open items without waiting to be asked (Josh's standing rule, Dec 1, 2026). His own request in the first message comes first.
5. Before changing a feature: `grep -n -i "<feature or function>" CHANGELOG.md` and read what comes up. This file was trimmed on Dec 6, 2026: wherever it says "(full notes: X)", the complete write-up, with everything tried and dropped, is under that heading in CHANGELOG.md, "Feature Notes". Read it before touching that feature.

### Setup (Do This First)

```
cd /home/claude && git clone https://github.com/Plex-Dream-Team/bat-tracker.git && cd bat-tracker
python3 -c "import playwright" 2>/dev/null || pip install playwright --break-system-packages
python3 tests/run-tests.py
```
Chromium and Playwright are preinstalled in the cloud session; don't run `playwright install`.
A real results PDF makes the PDF tests run: `SAMPLE_PDF=/path/file.pdf python3 tests/run-tests.py`. Real PDFs hold donor data: keep them outside the repo.

### After Every Published Change

1. Bump `APP_BUILD` in app.js, the `?v=` on the four script tags in index.html and `build` in version.json (all the same number; tests check), and the "Live version" line above. Add a row to Recent Patches.
2. Add a CHANGELOG.md entry at the top (what, why in Josh's words, code names, tests).
3. Update the parts of this file that describe how things work now.
4. Run the tests, commit, push to `main`. GitHub Pages republishes in a minute or two. Open tabs update themselves within about 5 to 15 minutes (Patch 1.13); Josh doesn't need to refresh.
5. Database changes go in a new numbered file in `sql/` (next is `17-...sql`), written to be safe to run twice. Apply it with the connector's `apply_migration` and say so at the top of the file. If the connector refuses (its safety check can block changes to donor rows), leave it unapplied, say so in the file, and tell Josh he can paste it into Supabase, SQL Editor, and click Run.
6. Mark suggestion items done with `update public.suggestions set status = 'done', done_note = '...' where id = '...'` through the connector. Josh's standing approval (Dec 3, 2026): "i don't want you to ask for permission to mark items as done. i just want you to do it once they are done." If the safety check refuses, retry once citing that, then give him `done <id>: <note>` lines for Paste Done Notes.
7. Send Josh a zip of the repo (`git archive -o bat-tracker-devkit.zip HEAD`) with SendUserFile, and give patch notes.

## App Facts

- What it is: the Drug Screening team's tracker for breath alcohol (BAT) results that clinics haven't sent. Entries are deleted once the result arrives; there's no archive by design.
- Who uses it: Josh (admin), John and Mayra, all at Plexus Global, on office desktops. Phones work but aren't the target.
- Replaced: a shared Excel sheet in SharePoint (`BAT_Followup_Tracker.xlsx`).
- Hosting: GitHub Pages from public repo `Plex-Dream-Team/bat-tracker`, free. Josh made the free GitHub organization "Plex Dream Team" (handle Plex-Dream-Team, owned by his personal account jgordon899) on Dec 3 so the address doesn't show his username, and transferred the repo into it. The old jgordon899 address no longer serves the site. The Claude GitHub App must be installed on the organization for Claude to push. Josh won't pay for anything (Dec 3, 2026).
- Data: Supabase free plan, project URL in config.js. Free projects pause after about a week of no use; Dashboard, project, Resume brings everything back.
- Files: `index.html` (markup and CSS), `app.js` (tracker), `quest.js` (Quest Site List, 1.28: `QUEST`, `questOf`, `questRefresh`, `questHistory`, `questLookup`, `questFillForm`, `importQuest`, `openQuest`, `paintQuestStale`), `sugg.js` (suggestion box), `api.js` (data layer), `config.js` (public URL and key), `vendor/` (supabase-js 2.45.4, pdf.js 3.11.174 legacy build, `vendor/ocr/` Tesseract.js 5.1.1 with the SIMD and plain LSTM cores and eng best_int data, Apache 2.0), `sql/01-schema.sql`, `tests/`.
- Logo (Patch 1.2, supplied by Josh): `logo.png` (full Plexus Global logo with tagline, cropped from his 397x105 image) on the white sign-in card only, because its gray text doesn't read on the green header. `emblem.png` (the round P mark, 64px) in the header and as the browser tab icon. Both are small rasters; don't show them larger than about 220px and 40px wide or they blur. Ask Josh for a vector (SVG) if bigger is needed.
- Look: Plexus green `#4f8c72` (header a shade darker, `#487f68`, so white text passes contrast), tint `#EAF2EE`, ink `#2B2F2D`, IBM Plex Sans. Matches Task Hub's Plexus theme.

## Recent Patches

| Patch | Date | What |
|---|---|---|
| 1.53 | Dec 9, 2026 | Test Reason read from the PDF, saved and shown; row labels Primary ID and Specimen ID; a row you work on stays in a filtered list a few minutes |
| 1.52 | Dec 9, 2026 | Fix: turning a header pill on no longer clears the search and other filters |
| 1.51 | Dec 9, 2026 | A pill's second click turns off only that pill; prominent Clear All Filters button in the toolbar; filters in use tinted green |
| 1.50 | Dec 9, 2026 | Needs Follow-Up toggle removed from the toolbar; clicking a header pill that's on turns it off |
| 1.49 | Dec 9, 2026 | Smarter follow-up: wait times by status, Next Up sort, a reason on each row, Never Contacted / Due Now / Waiting pills, escalation reminder, priority clients (Global Elite) |
| 1.48 | Dec 7, 2026 | Donor name opens the entry; Save and Cancel/Close at the top of the form; results PDF kept with the entry and deleted with it |
| 1.47 | Dec 7, 2026 | Primary ID read from the results PDF, saved, shown and searchable; Clear Search button under the search box |
| 1.46 | Dec 6, 2026 | Audit 2: 12 fixes (live connection restarts itself, second PDF no longer keeps the first donor's details, half-typed notes survive filters, and more) |
| 1.45 | Dec 6, 2026 | Fix: repeated Escape could skip the Choose Your Own Password screen on first sign-in |
| 1.44 | Dec 6, 2026 | Suggestion sheet matches Steady: Submit Another, centered confirmation, Close shakes on an outside click or Escape; repeated Escape can no longer close it |

Older patches: the table at the end of CHANGELOG.md.

Next patch number: 1.54.

## Open Items and Parked Ideas

- sql/16 (Test Reason column, 1.53) was refused by the connector's safety check on Dec 9 and is NOT applied unless a later note says so. Until it is, a test reason isn't kept and saves say so. Check: `select column_name from information_schema.columns where table_name = 'entries' and column_name = 'test_reason'`.
- Results PDF (1.48) confirmed on the live site Dec 7: Josh added an entry with a real PDF, opened it and removed it; Supabase's log showed the upload, the open and both deletes, with no files left. To check for leftovers (names only, don't open files): `select name from storage.objects o where bucket_id = 'result-pdfs' and not exists (select 1 from public.entries e where e.id::text = split_part(o.name, '.', 1))`.
- Supabase's own warnings are expected: leaked password protection needs the Pro plan (Audit 1, A16); admin_team, admin_temp_password, is_admin and my_name are callable by signed-in users on purpose (the first two check for the admin; access rules need the last two); the three indexes from sql/13 may show as "unused". Not bugs.
- Four imported entries were flagged to Josh on Dec 3 for a check in the app (a collection date that looks like a typo, a specimen ID that may have lost a leading zero, a name that may be reversed and a site name spelling). Details are in the chat, not here, because this repo is public.
- Possible later: show each site's local time now, to help pick call times. Base it on the state in Site City, State, not the zone in ESP's collected time (Josh: "ESP always defaults to central time regardless"). Not built.
- Possible later: OCR could also read printed DOBs on electronic CCFs and prefill them. Not offered yet; a wrong DOB matters, so it would need a "check this" step.
- Possible later: real automatic emails would need custom email (SMTP) in Supabase. Josh won't pay, so welcome and reset emails go out from his Outlook (Patch 1.5).
- Possible later: searching notes again. Dropped in Patch 1.42; Josh (Dec 4): "i don't think it's needed, but maybe will reconsider in the future". Don't push it.
- Possible later: a "mine" filter, follow-up reminders by email, client aliases (Josh says "APC" for American Packaging).
- Possible later (1.49 proposal, not built): in Next Up, raise a clinic with several due entries as one call. Today the "N at This Site" flag shows instead.
- 1.49 check: Follow Up waits 1 business day and New-with-a-note 2 are Claude's picks, not Josh's. Ask if they feel off.

## Josh's Standing Preferences

- No em dashes, ever, in app copy, replies or docs. Use commas or parentheses.
- Headers and buttons are title case, with small words (of, to, a, and, the, in, for) lowercase.
- Never use the "Bold term: explanation" list format.
- Always consider aesthetics: type, spacing, transitions and fit with the app's look, not just function.
- Be direct and honest. Don't soften bad news.
- He often uses voice-to-text, so read for what he meant.
- He doesn't code. Explain by what he'll see.
- Placeholder text should be a real example, not a label.
- Never display private details. Don't push big new features; park them in Open Items.
- Work documents use the Plexus colors.
- The repo is PUBLIC. Never write real donor details (names, DOBs, Primary IDs, specimen IDs, file numbers, collector names) from Josh's PDFs, screenshots or the tracker's data into anything committed: code, comments, tests, HANDOFF, CHANGELOG, commit messages. Use made-up examples. It has slipped before (Patches 1.31 and 1.32), and the GitHub history was reset because of it on Dec 4 with Josh's OK; he chose not to send GitHub support a purge request, so don't bring it up again. Before every commit, grep `git diff --cached` for each name, DOB and ID you've seen in Josh's files or screenshots this chat (the built-in FIRST_NAMES/SURNAMES lists will match common names, which is fine). Quest's site list is confidential too (see Quest Site List).
- Database changes: apply them through the connector yourself. If refused, try up to 3 times before handing Josh SQL for the SQL Editor; he wants the effort first (Dec 3, 2026). sql/07 went through on the first try once he'd said so in the chat.
- Everything must fit on screen with no sideways scrolling, and notes must wrap and be easy to read (Dec 3, 2026).

## Context and Decisions (Why Things Are the Way They Are)

- Search bar stays on screen (1.39, Josh wanted it "accessible from wherever we are on the page"). At 700px and wider the filter bar sticks under the green header and the column headings under the bar. Phones scroll normally, because the wrapped bar would cover most of the list.
- Not a Claude artifact (Dec 2 to 3): artifacts need Claude sign-ins to save, and Mayra has no Claude plan. Josh wanted logins that don't depend on Claude accounts, so it's a normal website with Supabase logins.
- Logins are created by Josh in Supabase with a temporary password. On first sign-in a "Choose Your Own Password" screen opens and can't be closed until they pick one (1.1, 1.45), which sets `pw_set` in the login's user metadata. Later changes: name menu, Change Password. Public sign-up is off in Supabase (Josh confirmed Dec 6, 2026). It must stay off, because every signed-in account can read everything.
- Quest Site List (1.28, quest.js; Quest emails its whole site network weekly). Anyone can upload the zip or .xlsx from the name menu, the green header (`#questTop`) or, under 1321px (1121px before 1.49, when the four count pills needed the room), the bar below the list (`#questBar`); `paintQuestStale` paints both. The upload spot is always shown "but with safeguards" (Josh, 1.30): the same or an older list is refused and names who uploaded the current one (`quest_imports.list_date` is unique), and past 8 days it turns amber. Header text there is solid white, 13px or larger (Josh: "easily readable over the green bar"). Quest's name for a code wins everywhere a site name shows (Josh's choice, `siteName(e)`); an import also renames remembered sites by code and fills empty phones and cities, keeping emails. Typing a site code or dropping a PDF fills name, phone and city. Dropped and temporarily closed sites are flagged under the site name. Quest's file is confidential (staff and clients who need it): it lives only in quest_sites and quest_imports and must never go in the repo, the kit or a chat-built SQL file; .gitignore blocks *.zip and CollSite*. The Dec 3 list is in (5,467 sites including 26 removed). (full notes: Quest Site List)
- Reading Quest's file (`readQuestFile`): unzip with fflate, then parse the xlsx XML directly. Quest prefixes every tag ("x:row") and leaves out column letters, so cells go by position and columns by header name (`QUEST_COLS`). The list date comes from the file name (CollSite_Export_YYYYMMDD).
- Site emails (1.27): stored only on the remembered site (`sites.email`), never on the entry, because Josh wanted them "remembered ... even after entries are deleted". Several allowed (`fmtEmails`); a bad address, or an email without a site name, blocks the save. Clearing it on an existing entry clears the site's email (`ED.emailWas`). In the CSV, not searched. (full notes: Site Emails)
- Search covers exactly seven fields Josh picked (1.42, 1.47): donor name, file number, Primary ID, specimen ID, site name (Quest's name), client name and client account. Not DOB, dates, city, phone, email, collector or notes. To add one back, add it to `searchHit` and add `sq` to the element that shows it in `rowHTML`. (full notes: Search)
- Clear Search (1.47, Josh): `#qClear` under the search box, shown while it has text (`paintClearSearch`). It clears only the search; other filters stay.
- Clear All Filters (1.51, Josh wanted "a clear all filters option that is more prominent"): the toolbar's `#fClear` is a filled dark green pill with an x, right after Sort, shown whenever any filter or search is on (`anyF`). Room came from removing the Needs Follow-Up toggle in 1.50; with every filter on it still fits one line with Add Entry at 1366. The header pill reads "Clear All Filters ×" (just × under 1560px). Filters in use are tinted green (`.bar select.on`, set in `paintFilters`) so it's clear what will be cleared.
- Results PDF (1.48. Josh, Dec 7: fine being "temporarily stored in supabase" "as long as it gets fully deleted once the entry is removed", so never turn on file versioning for this bucket or keep copies elsewhere. He asked for it to be "accessed from the entry in case we need to reference it again? it should still be deleted once the entry is removed"). The PDF dropped in the form is uploaded after the entry saves (`keepDoc`; the row says "Saving PDF…", `S.docUp`) to the private bucket `result-pdfs` as `<entry id>.<random>.pdf`, linked from `entries.doc_path`. View PDF on the row and in Edit Entry (`openDoc`) fetches it with the person's sign-in and opens it in a new tab, so there's no shareable link. Dropping another replaces it. Result In deletes the entry, then its files (`dropDocs`); `sweepDocs` (15 seconds after load, then every 30 minutes) clears anything left behind. The database refuses to delete a file an entry still links to, and refuses uploads for entries that don't exist. These files hold everything on the results and CCF, so the "no SSNs" trimming on Primary ID doesn't cover them. Never put one in the repo.
- Donor name opens Edit Entry (1.48, Josh): `.name-edit`, a span with role="button" so the name can still be selected to copy and highlighted by the search.
- Form buttons (1.48, Josh): Save Changes and one Cancel/Close are in `.ed-head`, which stays at the top while the form scrolls. `#edErr` is there too. Cancel/Close has the starting focus so a stray Enter doesn't save.
- Test Reason (1.53, Josh: "this information easily be pulled from the first page of the document uploads"): `entries.test_reason` (sql/16), `fReason` in the form (next to Collected, with a list of common reasons, typing allowed), "Test Reason Random" under Specimen ID on the row, a CSV column after Drug Specimen ID (`CSV_ID_COLS` shifted). `parseResultPdf` returns `reason`: by its column in page 1's table when every column has a value, else the first cell matching `REASON_RE` (pending results often have a blank Reported). Statuses are never taken. `fmtReason` title-cases ALL CAPS (small words lowercase: "Return to Duty"); typing is kept as typed. In `PDF_FIELDS` and paste ("Test Reason:"). Not searched, not a filter.
- Row labels (1.53, Josh): "Primary ID" under File # and "Specimen ID" under the collection date, each label kept on one line (`&nbsp;`). At 1366 a long Primary ID drops to the next line under its label.
- Primary ID (1.47, Josh wanted it captured "so it can be searchable"): the first column of the Result Detail table on page 1, on finished and pending results. Usually the state plus the driver's license number, so treat it as donor data: never in the repo. `parseResultPdf` returns `pid`; it's `entries.primary_id` (sql/14), `fPid` in the form, "ID ..." under File # in the list, and a CSV column. An ID shaped like a Social Security number (9 digits, dashes or not) keeps only its last four (`tidyPid`, `SSN_RE`, `trimPid`), because Josh said no SSNs on the tracker; searching the full number still finds it. Entries added before 1.47 have none until someone opens Edit and drops the PDF again or types it.
- Matches are highlighted in yellow (`highlightSearch`, `mark.hit`) only inside `.sq` elements, skipping buttons (1.26: Josh had to hunt for what matched).
- The Result In button carries a small "Removes Entry" line (`.got-l`, 1.25, Josh: it "also serves as a way to delete"). There is no Undo.
- Statuses (1.33, 1.35): New, Left Voicemail, Follow Up (`follow_up`, purple), Emailed Request (`emailed`), Faxed Request (`faxed`), Escalated to Quest (`escalate`), Results Incoming (Fax) (`incoming_fax`), Results Incoming (Email) (`incoming_email`). No "Received": once the result is in, the entry is deleted. Adding one needs a migration (the database check allows only these keys), `STATUSES` in app.js and a `.status-sel.s-<key>` color. The status shows as a wrapping pill (`.status-face`) with the real `<select>` invisible on top (`.status-sel`), because a native dropdown can't wrap and cut off long labels. (full notes: Statuses)
- Editing notes (1.34): people can edit only their own notes, admin included; Remove is author or admin. Edits happen in place, keep the draft through live redraws (`S.editEv`, `S.editDraft`), refuse an empty note and mark it "edited".
- Header pills (1.37, 1.38) are buttons (`[data-chip]`): pending clears every filter (the never/due/wait pills don't, since 1.52); since 1.49 the follow-up pill is three (see Header pills below). The active one is filled in with a check; any filter or search adds a "Clear Filters ×" pill (`data-chip="clear"`).
- History shows notes only (1.33, Josh: "we don't need to indicate status changes anymore"). Status changes and the "created" event are still recorded in entry_events, and a status change still counts as a touch.
- The note box (Add Note) has only the text box, Save Note and Cancel. Its "Keep status / Change to" menu was removed in Patch 1.40 (Josh: "we don't need this keep status option"); status changes only through the status pill.
- Names on notes come from the database, not the browser: triggers stamp the signed-in person's display name and the time on every note, status change and new entry, overwriting anything the page sends. Imported rows say "Imported".
- Result In opens "Remove This Entry?" naming the donor, specimen, site and client, and says it removes the row for everyone and can't be undone. Cancel has the focus, so Enter or Escape cancels (1.3, Josh wanted it hard to do by mistake). How the clinic was reached (call, email, fax) goes in the note.
- Aging (1.7, 1.12): the pill under the collection date counts business days since collection, skipping weekends and observed federal holidays (`collectionAge`, `holidaysFor`), because Josh cares more about time since collection than since the last touch. Green, then red at 5 by default; no amber, no ceiling. The Status column shows "Added by" until someone adds a note or changes the status, then "Touched by" (1.9), with display names from Admin Settings, Team. (full notes: Aging)
- Follow-up priority (1.49, Josh: everything showed as needing follow-up "regardless of whether it has been there for 2 days or 30+ days"). `followState(e)` puts each entry in a tier: never (at least Needs Follow-Up After days past collection, no note yet), due (has notes, and the wait since the last note is over), wait (a note started a wait that isn't over) or young (too soon after collection). The wait depends on the current status (`aging().waits`, Admin Settings, Follow-Up Timing, "Wait After a Note"). Josh's numbers: Left Voicemail 2, Results Incoming 1, Escalated to Quest 2, Emailed and Faxed 2; Follow Up 1 and New-with-a-note 2 are Claude's. Only notes start a wait (1.36, Josh); a status change alone changes the length, counted from the last note. `needsFollowUp` (never or due) is now used only by tests and code checks; there is no Needs Follow-Up filter since 1.50. Each row says why under the status (`nextHTML`). The old single "Hide after a note for" setting is gone.
- Next Up sort (1.49, default for anyone with no saved sort): due first (priority clients, then never contacted, then oldest collection), then waiting by the day due. Josh preferred a plain order everyone can follow over a hidden score.
- Header pills (1.49): pending, Never Contacted (red), Due Now (amber), Waiting; the last three add up to pending, hide at zero, and filter (`S.f.tier`) and switch that person's sort to Next Up when clicked. They work on top of the search and other filters, turning on, switching and turning off (1.52). Clicking the one that's on turns just it off. Only pending and Clear All Filters clear everything. History: 1.37 to 1.51 cleared every filter when a pill turned on, and 1.50 also on the second click; Josh asked for "only turns off the pill but keeps other filters", and 1.51 fixed only the off half, so he saw filters vanish on every test (he had done Ctrl + F5). Test both halves: filters picked BEFORE the pill, then on, then off.
- No Needs Follow-Up toggle in the toolbar (1.50, Josh: "with the new filters that we created, i don't think we need this needs follow-up tab anymore"). Never Contacted plus Due Now is the same set. `S.f.due`, `#fDue` and the `.toggle` style are gone; to bring it back, see Patch 1.50 in CHANGELOG.md.
- Priority clients (1.49, Josh named Global Elite): starred in Admin Settings, Client List; stored by account in settings "priority" so client lists stay out of the repo. They lead Next Up and show a "Priority" tag.
- Escalation reminder (1.49): after 3 notes (Admin Settings, 0 is off) with a status other than Escalated or Results Incoming, the row asks "Escalate to Quest?". Josh: no set rule, "it really only applies when we are not making any progress with the clinic or if they are unwilling to send the results directly to plexus", so it never does anything on its own.
- Default sort is by collection site, with the background alternating at each new site (Josh's Excel formula did this so callers ask a clinic about every pending donor at once). Sorting by client alternates per client. Other sorts don't band.
- Sorting (1.8): every column header sorts, first click A to Z (oldest first for dates), second Z to A. Each person's sort is saved on their own computer (`bat.sort.<user id>`). The Sort dropdown stays for narrow screens.
- Self-updating (1.13): tabs stay open all day, so the app reads `version.json` at start, every 5 minutes and when the tab comes back into view. If the build differs, a green line offers Update Now, and the tab reloads by itself when it's in the background or untouched for a minute and nobody is mid-work (no pop-up open, no cursor in a box, no unsent text). It loads `index.html?u=<build>`; sessionStorage `bat.updTried` stops reload loops. There's no Refresh button: Josh finds Ctrl + F5 surest and wanted it "indicated very clearly", so the strip under the toolbar (`#hardRefresh`, `HARD_KEYS`) says so. Keep that strip plain text; an icon there looked clickable (1.21). (full notes: Self-Updating)
- Live data comes through Supabase realtime. The line under the toolbar shows Live (green) or reconnecting (amber); saves still work while it reconnects. A connection down for 20 seconds is restarted with a full refresh (1.46, `liveWatch`, every 5 seconds while the tab is visible, and when the computer comes back online). `API.subscribe` is safe to call again. Failed refreshes retry after `RETRY_MS` (`syncFailed`).
- Layout (Dec 3): related fields stack in one cell (donor with DOB and File #; collected with specimen; site with phone and collector; client with account; status with who touched it and the age). Below 1120px wide each entry becomes a card. Never scroll sideways.
- Duplicates (1.16, Josh: the specimen ID "is always a unique identifier"): `checkDup` compares `specKey` (uppercase, no spaces, dashes or leading zeros) against every other entry. A match shows a red box under Drug Specimen ID, with Open That One on new entries, and blocks the save, new or edited.
- File Number is typed by hand; it comes from GDM and is in no document.
- DOB is needed because clinics always ask for it on follow-up calls. It's often handwritten on the CCF page of the results PDF, so it isn't read automatically; the app zooms that page to just the Date of Birth line beside the DOB box. How `dobBox` finds the line, in order: the page's text; on scans, OCR (`ocrDobBox`, Tesseract in vendor/ocr, on the computer, nothing uploaded) over `OCR_AREA`, matched loosely by `findDobLabel` (within 2 edits of "of birth"); landmarks on the same read (`anchorDobBox`: the Evening/Daytime phone row, then the collection date); the same again at 2x and 4x; then `scanInfo` with `DOB_IN_FORM`; last resort `DOB_BOX`. The hint says which was used (`page._dobHow`, `page._ocrBy`), and a failure names the reason and offers Try Reading Again (`#pvRetry`). The form never waits for it. Typing a DOB adds the slashes. Converting the page to pure black and white before reading was tried and was worse. The name menu shows "Version <APP_BUILD>" so Josh can say which one he's on. (full notes: DOB Zoom)
- Finding the CCF page (1.11, 1.15, 1.31): `findDobPage` checks pages 3 on (and page 2 when it's a scan), best match first: "Date of Birth" plus custody form wording, "Date of Birth" alone, custody wording alone, then a scanned page (4, then 5), skipping any whose DOB spot is grayed out (that's the lab's copy). No match ticks "No DOB on the CCF", which anyone can also tick by hand; typing a DOB unticks it, ticking clears the DOB. Saved in `entries.dob_missing`; the list and the CSV show "No DOB on CCF". (full notes: CCF Page)
- PDF autofill reads the first two pages' text in the browser with pdf.js; and since 1.48 the file is also kept with the entry (see Results PDF). It fills donor (flipped to First Last), collected, specimen ID, account (and so the client), site phone, collector and site code. Site names come from Quest's list, the remembered sites (table `sites`, by code, phone or name) or the CCF.
- Clients: the account number decides the client. COUNTY OF KINGS has two accounts: 11135419 (DOT) and 11141116, named "COUNTY OF KINGS - NON DOT" to match the list's other NON DOT names. SIERRA COUNTY has two accounts with the same name; typing the name asks which. CITY OF DIXON is one client (Josh dropped the FMCSA and FTA split, Aug 2026). The full list is in Supabase, not the repo.
- Name rule: "Last, First" (with a comma) flips to "First Last"; no comma means it's already First Last. ALL CAPS names get title case.
- Backwards names (1.11, 1.15): when a name looks last name first, an amber box asks "Is this name backwards?" and Save waits for an answer. It asks when a name is typed, pasted or read from a PDF (comma names too, after the flip), never just from opening an existing entry. `reversedName` uses `FIRST_NAMES` and `SURNAMES` in app.js and leaves names that work both ways alone. If it misses a name or asks wrongly, add the word to the right list. (full notes: Backwards Names)
- Same phone number means the same site (Josh, Aug 2026): spellings are matched to the existing site.
- Site city and state (1.17, 1.19; helps pick call times): typed once per site, or read off the CCF when a PDF is dropped and the site has no remembered city (the first "City, ST 12345" line after "G. Collection Site Address"; requiring that label keeps the employer's address out). Never overwrites typing. Saved on the entry (`site_city`) and the remembered site (`sites.city`); `cityOf` falls back to the site's. `fmtCity` tidies it. In the CSV, not searched. Saves go through `saveTolerant`, which drops a column the database lacks, retries, and says what wasn't kept. (full notes: Site City and State)
- Site name and the Site Box (1.39, Josh: if the name or city can't be pulled, "it should be searching for it like it does with the DOB"): `siteFromCcf` reads name and city in one pass. The name is trusted only when the city on the same pass worked, so handwriting gibberish never fills in, and it fills only an empty Collection Site box. When either can't be read, `ED.siteMissing` is set and the preview's Site Box button (`#pvSite`, `ED.view`) zooms to `siteBox`; the button then switches back to Date of Birth. (full notes: Site Name and Site Box)
- Passport ID was dropped (Sep 2026).
- Supabase connector (Dec 3, 2026): Josh connected it knowing it gives admin access to the whole account, donor data included. Use it for the Suggestion Box, the database layout and migrations. Read entries only when Josh asks, and never paste donor details into the repo.
- Welcome and reset emails (1.5): Admin Settings, Team makes a temporary password through the admin-only `admin_temp_password` function and opens a mailto email in Josh's Outlook. Supabase's free email only reaches its own team members, and Josh won't pay for SMTP. The password is shown once and never stored.
- Site flag (1.5): when the sort isn't Collection Site, sites with several pending entries show "N at This Site"; clicking filters to that site and clears other filters.

- The entry form saves only what was changed in it (1.43): `openEntry` keeps `ED.start` (from `formRow()`) and `saveEntry` sends just the differences, so a teammate's change to another field isn't undone. Same field, the later save wins.
- An entry whose account isn't on the client list keeps its saved client name when edited (1.43, `ED.clientOrig` in `paintClientRes`), so removing a client leaves old entries alone.
- Escape on Add an Entry / Edit Entry closes at once only when nothing was typed; otherwise it asks for a second Escape within 4 seconds (1.43, A3, `edDirty` and the dialog's `cancel` handler). Cancel/Close still closes right away.
- Automatic redraws (live changes, the 60-second tick, the 5-minute Quest refresh) go through `renderSoon`, which waits while a status menu has the focus (1.43, A7). Direct actions still call `render`. An edited note keeps its cursor through redraws.
- A second PDF dropped in the same form (1.46): if its specimen ID or donor differs, the form goes back to how it was before the first PDF (`ED.snap`, `pdfSnap`, `pdfUndo`), then fills from the new one. Anything typed after the first PDF belongs to that donor and is cleared; the same PDF again keeps it.
- Kept rows (1.53, Josh: with filters on, adding a note made the row fall off "before i have a chance to update the status"): opening the note box, saving a note, changing the status or saving Edit Entry calls `keepInView(id)`. `filtered()` keeps that row for `KEEP_MS` (3 minutes after the last action) even when it no longer matches, adds it to `S.kept`, and the Status cell shows "No longer in this filter. Leaves in a few minutes." (`.kept-l`). Any change to a filter or the search (`filterSig`) clears `KEEP`. Nothing is kept with no filter on. It's per browser, so teammates' lists don't change. The 60-second tick removes expired rows.
- Half-typed notes live in `S.noteDraft` (Patch 1.46) and come back if the row leaves the list and returns. Cancel, Escape and Save clear them (`closeNote`). They also hold off automatic updates.
- Idle limits (Patch 1.46): a focused status menu holds redraws for 1 minute, the cursor in the search box or a filter holds updates for 10 minutes. Unsent note text and open pop-ups hold updates without a limit.
- Dates must be real: no 02/31, no future DOB; two-digit years are 2000s only if the donor would be at least 14 (1.43, A6, `realDate`, `parseDob`, `collectedOn`).

## The Suggestion Box Workflow

Suggestion Box: spec v1.3 (suggestion-box skill; brought up to it in Patch 1.44). Ported from Task Hub Patch 1.21, Steady parity on strings and the sheet bar.

Deliberate differences for this app:
- Storage is Supabase table `suggestions` with an outbox in localStorage (`bat.sugg`); screenshots go to private bucket `suggestion-shots` and show through one-hour signed links.
- Everyone can view all items, but edit or remove only their own (Josh, Patch 1.5); the admin can change any. Only the admin sees Ask Claude to Review, Mark Done and Paste Done Notes. The database refuses Mark Done from anyone else, keeps who sent an item and when on a teammate's edit, and lets only the uploader or admin delete a screenshot.
- The sheet bar's first button reads "View Open" (eye icon) for teammates and "Edit Open" for the admin.
- Rows show who sent them ("from Tracker · Mayra").
- The sheet hint for teammates reads "Jot it down now. The Admin will see it and will send it to Claude." (Josh's wording, Patch 1.5). The admin's reads "Jot it down now. Have Claude review the box whenever you’re ready."
- Claude reads and marks items done through the Supabase connector. Paste Done Notes (`done <id>: <note>` lines) stays as the fallback.
- Screenshots still can't be opened from a chat (the connector has no storage access); ask Josh to attach any that matter.
- No swipe-to-close on phones (desktop tool).
- The sheet closes only from its Close buttons or See Everything in the Box, on phones too (Patch 1.12, Josh worried John and Mayra would lose it by clicking beside it; Steady allows tap-outside on phones). Since 1.44 a click outside or Escape shakes the top Close button with a green ring (`sqNudge`, `.sq-nudge`, cleared after 0.7 s), like Steady. Josh: fine "as long as clicking outside still doesn't close it".
- After sending from the sheet, the form (`#sqForm`) is swapped for Steady's confirmation (`showSqSent`, `#sqSent`): round check, message, "It's in the box for Claude's next review.", Submit Another (`sqAgain`) and Close. The full Suggestion Box page still uses the toast and keeps the form.

## Publishing

Push to `main`; Pages serves it at https://plex-dream-team.github.io/bat-tracker/. Never commit anything from `private/`, real PDFs, or `tests/out/` (all in .gitignore). The publishable key in config.js is meant to be public; the secret key must never appear anywhere.

## Testing

`python3 tests/run-tests.py` serves the repo locally and runs the real app against `tests/mock-api.js`, an in-memory database that copies the triggers and admin-only rules (463 checks as of 1.53). Screenshots go to `tests/out/`; look at them.

- `ONLY=audit2` runs just tests/audit2.py (about 30 seconds); `ONLY=patch147` just the Primary ID and Clear Search checks; `ONLY=patch148` the results PDF, donor name and form button checks; `ONLY=patch149` the follow-up priority and header pill checks (1.50's second-click checks are in there too).
- `SAMPLE_PDF=<path>` adds the PDF autofill checks and prints how the DOB was found and how long it took.
- `python3 tests/live-reconnect.py <repo> drop|close|refuse 60` checks the live connection with the real Supabase library against a fake server. Run it after touching `API.subscribe`, `onLive` or `liveWatch`.
- `window.__MOCK__.noDobCol = true` or `missingCols = ['entries.site_city']` acts like a migration hasn't run.
- tests/make_test_pdfs.py makes made-up custody forms in tests/out/ (needs reportlab and pdftoppm, both in the cloud session); tests/make_test_quest.py makes made-up Quest lists.
- Layout is checked at 1920, 1366, 1024 and 440 wide, with no sideways scrolling.

The SQL was also run against PGlite (Postgres in WASM) with stand-ins for Supabase's auth and storage schemas. (full notes: Testing)

## Admin Tasks (Josh, in Supabase)

- Add a person: Authentication, Users, Add User, Create New User, email and temporary password, Auto Confirm User on. Then set their name in the app, Admin Settings, Team.
- Send a welcome email or reset a password: Admin Settings, Team, Send Welcome Email or Reset Password. Old SQL way, if the app can't: run `update auth.users set encrypted_password = crypt('NewTemp123!', gen_salt('bf')), raw_user_meta_data = raw_user_meta_data - 'pw_set' where email = 'name@plexusglobalinc.com';` They sign in with the temporary one and the app makes them choose a new one.
- Make someone admin: `update public.profiles set is_admin = true where id = (select id from auth.users where email = '...');`

## Architecture Map

- Tables (sql/01-schema.sql): `profiles` (display_name, is_admin), `clients` (account, name), `quest_sites` (09: Quest's whole list by code, removed_on for dropped sites; signed-in read, insert, update; no delete) and `quest_imports` (09: one row per uploaded list, unique list_date, imported_by_name stamped by trigger), `sites` (code, name, phone, city from 07, email from 08; no link to entries, so removing an entry never removes its site; every signed-in user can write), `entries` (one row per missing result; dob is a date, dob_missing a yes/no from 06, collected is the text as shown plus collected_on for sorting; status; touched_at and touched_by_name), `entry_events` (note, status or created; author_name stamped by trigger), `suggestions`, `settings` (key "aging"). RLS on all; anon has no access. Realtime publication on all seven.
- api.js: the only file that talks to Supabase. `API.loadAll`, `load`, `insert`, `update(table, id, patch, key)`, `upsert`, `remove`, `rpc(fn, args)`, `subscribe`, `storage.*`, `auth.*`.
- Database functions for the admin: `admin_team()` and `admin_temp_password(target, pw)` (sql/03). Migrations 01 to 15 are applied; 16 (test_reason) is written but waiting on Josh's OK; next file is `17-...sql`. Tests swap in `window.__BAT_API__`.
- app.js, by area (state is `S`: entries, events, clients, sites, filters `S.f`):
  - List: `render`, `renderSoon`, `rowHTML`, `SORTS`, `sortEntries`, `headHTML`, `loadMySort`/`saveMySort`, `groupKey` (banding), `siteMoreHTML` and `showSite` (site flag), `exportCsv`. The sticky-bar measurer after the toolbar filter listeners sets `--topH` and `--barH` and toggles `.bar.stuck`.
  - Aging: `collectionAge`, `businessDaysSince`, `businessDaysBetween`, `addBusinessDays`, `holidaysFor`, `ageLevel` ("green" or "red"), `followUpFrom` (Oldest Touched sort only).
  - Follow-up (1.49): `WAIT_DEFAULT`, `aging()` (amber, red, waits, nudge), `followState`, `tierGroup`, `needsFollowUp`, `noteCount`, `lastNoteAt`, `priorityAccounts`, `isPriority`, `FS_CACHE`, `SORTS.next`, `nextHTML`/`nextText`/`FS_SAY`, header `pill()` in `render`. Settings rows: "aging" and "priority".
  - Entry form (state is `ED`): `openEntry`, `saveEntry`, `parseTemplate` (paste), `checkDup`, `specKey`, `resolveClient`, `fixName`, `titleCase`, `fmtPhone`, `parseDob`, `dobAutoSlash`, `reversedName`, `askName` (`ED.nameOk`, `ED.nameAsk`), `saveTolerant`, `rememberSite(code, name, phone, city)`.
  - PDF: `parseResultPdf`, `pdfLines`, `paintPreview`, `findDobPage`, `dobBox`, `findDobLabel`, `editDistIn`, `anchorDobBox` (`DOB_COLS`), `ocrDobBox`, `scanInfo`, `ocrWorker` (`OCR_STATE`), `ocrQueued`, `ocrRead` (shared reader, cached per page and area); `ED.dobPage`, `ED.dobHow`.
  - Sites: `siteName` (Quest name wins), `cityOf`, `fmtCity`, `emailOf`, `fmtEmails`, `badEmails`, `siteFromCcf` (`siteCityFromCcf` wraps it), `siteNameFromLines`, `siteCityFromLines`, `siteBox`.
  - Result In: `resultIn`, `confirmResultIn` (confirm, then delete).
  - Live: `onLive` (reloads changed tables after 250 ms), `liveWatch`, `paintSync` (Live line), `HARD_KEYS`/`hardKeysHTML`.
  - Admin: `renderSettings`, `teamRowHTML`, `openWelcome`, `createWelcome`, `welcomeEmail`.
- sugg.js: the suggestion box (see the skill), plus `reviewText`, `applyDoneNotes`, `openMarkDone`, `ASSETS` (storage shim), `shotSrc` (signed links).
- Updates (app.js, after the Refresh code): `UPD`, `checkForUpdate`, `updateBusy`, `tryUpdate`, `doReload` (tests replace it to count reloads), `paintUpdate`, `#updLine`/`#updNow` in index.html, `version.json` at the repo root. sessionStorage `bat.updTried`.
- localStorage: `bat.sort.<user id>` (per person, e.g. `client:desc`; plain `bat.sort` is the pre-1.8 fallback), `bat.sk`, `bat.sugg` (outbox), `bat.drafts`. Supabase keeps the login session.

## Lessons Learned (Don't Repeat These)

- When Josh asks for a filter to "keep other filters", check every path that can clear them, not just the one he named. 1.51 kept filters when a pill turned off but still cleared them when it turned on, so his real use (filters first, then the pill) lost them every time. Test in the order he'd click.
- supabase-js 2.45.4 rejoins a live channel after an ordinary drop, but never after the server closes it or refuses one rejoin (likely with an expired sign-in after the computer sleeps). Confirmed with a fake server in Audit 2. Don't assume the library recovers; `liveWatch` handles it.
- Anything in the entry form that waits (reading a PDF, OCR, a Quest lookup) must check it's still the same form and the same PDF afterward (`stale()`), or the first donor's details can land on the second.
- `reloadFor` runs after a save that worked, so it never throws; a failed refresh there once made a saved note look unsaved.
- Reading more than 1,000 rows in pages needs a fixed, unique order, or rows can be skipped or repeated.
- Blocking a dialog's `cancel` event doesn't stop Escape for good: Chrome closes the dialog after a few Escapes in a row. Stop the Escape keydown itself, as sugg.js (1.44) and the forced password screen (`#auxDialog`, `PW_FORCED`, 1.45) do. A test that presses Escape once misses this; press it six times.
- Supabase's REST update of a row that no longer exists returns no row and no error, so "saved" toasts lied after a teammate's Result In (Audit 1, A8). Check for a null result on entry updates (`isGone`, `GONE_MSG`).
- Date tests should pick dates with the app's own `businessDaysSince`; counting back weekdays by hand failed only on weekends.
- Supabase's SQL tool can pause to ask Josh to confirm a statement. If that goes unanswered, the tool can't be called again in that turn; tell Josh and wait.

- The CSS reset `*{margin:0}` removed the browser's centering of `<dialog>`, so every pop-up sat in the top-left corner (fixed in 1.3 with `dialog{margin:auto}`). Tests now check the boxes are centered.

- Browsers kept an old app.js after a push, so script tags carry `?v=<APP_BUILD>`, and open tabs update through the version check (1.13). If something looks unchanged right after a push, wait up to 15 minutes or click Update Now.
- The entry dialog's close handler cleared `ED` after a quick reopen had already set it, breaking the form (found by a 1.16 test). It now clears only if the dialog is still closed.
- A click handler bound as `addEventListener("click", doReload)` kept the original function, so a test's replacement didn't apply and the page really navigated. Bind through a wrapper (`function(){ doReload(); }`) for anything tests swap out.
- The connector's safety check can refuse database writes (a bulk update on `entries`, a new column) until Josh approves in the chat; reads work. Don't try to get around a refusal; write the SQL file and let Josh run it. Marking suggestions done has his standing approval.
- If a real PDF zooms wrong, ask Josh to attach it, copy it to /home/claude/private (never the repo) and run `python3 tests/check-real-pdfs.py <path>` (about 30 seconds; prints the page, how the DOB was found, timing and the site city, and writes <name>-zoom.png next to the PDF; look at it). `MODE=nolabel` tests the landmark backups alone, `MODE=dateonly` only the collection-date one. Then adjust `DOB_IN_FORM` or the outline thresholds in `scanInfo`. (full notes: Real PDFs)
- A sample date as the DOB placeholder looked like a real DOB, worse next to a ticked "No DOB on the CCF" (1.11 screenshot). The DOB placeholder stays MM/DD/YYYY, an exception to the real-example rule.
- Pending results (1.31, 1.32) are 2 pages: the Result Detail table and the CCF scan, no MRO report. `parseResultPdf` takes the donor and collection date from page 1's table. The phone comes from Quest's list and the collector off the CCF: `collectorFromCcf` reads `COLLECTOR_AREA` at four sizes and `voteWord` settles the name, because one read alone got two of five real CCFs wrong. It runs only when the PDF text has no collector and never overwrites typing.
- Real CCFs come in at least three layouts (paper federal, eScreen federal, non-DOT), with the DOB in three different places, so no fixed position can work; read the scan. On page 2, "Collection Site: <code> <city>, <ST>" is the client's address, never the site's city. Some results put a ZIP in the code spot, so `parseResultPdf` drops a bare 5-digit code unless `questOf` knows it.
- Misreads aren't the same on every computer. A PDF that reads fine in the cloud browser can fail on Josh's. Match fuzzily and retry at other sizes rather than adding one misspelling at a time.
- The preview's hint shows the "Zoomed to the date of birth" text before anything loads. Tests must wait for something that only appears after the work is done.
- Playwright's route() doesn't catch the reader's downloads from inside its Web Worker. To fake a reader failure, swap `window.ocrWorker`.
- Quest's real xlsx broke the first reader twice: prefixed tags and data cells without column letters. tests/make_test_quest.py writes week 2 the same way, and every cell even when blank (openpyxl drops None cells, which shifted columns). If a new Quest export fails, look at its raw XML first.
- PostgREST bulk saves fill fields missing from some rows with null, so NOT NULL columns fail even with defaults (1.28: Quest's removed sheet has no hours). Give every row every field (`questRow`). The mock now enforces this for quest_sites.
- Big imports can't go through the connector (the SQL has to pass through the chat). Have Josh use the app's upload.
- Rows re-render on live updates, so element screenshots of a row in tests can fail with "not attached to the DOM". Screenshot the page instead.
- A test counted Edit buttons twice because the closed sheet still holds its open list. Scope suggestion checks to `.sv` (page) or `#sqOpen` (sheet).
- Excel stored some specimen IDs and phones as numbers, which drops leading zeros. Everything is text in the database.
- Script order: app.js starts on DOMContentLoaded so sugg.js has loaded before data arrives.
- The cloud shell can't reach supabase.co or CDNs, so the libraries are vendored and tests use the mock.
- The column headings' sticky position is set inline by `render()` (`x.style.top`), so a stylesheet rule for `.lh` top does nothing. Since 1.39 the inline value is `calc(var(--topH) + var(--barH))`; change it there.
