# BAT Tracker Changelog

Newest first. Search with `grep -n -i "<feature>" CHANGELOG.md` before changing a feature.

## Patch 1.75 (Dec 30, 2026): Reply All

Audit 6's one recommendation, with Josh's wording: "Please use Reply All and attach a copy of the completed alcohol testing form." It replaces "Please reply to this email with a copy of the result or the completed alcohol testing form." in emails only (`rqBody`). A plain Reply reached only the sender, not the shared mailbox on the CC line. Published together with 1.74, which was held up by GitHub delays that afternoon. Full suite 908 passed.

Usage: small, not measured separately.

## Patch 1.74 (Dec 30, 2026): Audit 6

Josh: "bug audit". Eight days after Audit 5. Read everything changed since it (request.js in full, the few lines in app.js and index.html), all of sites.js and api.js, and the sign-in timer, self-update, saving and pop-up code in app.js. The rest of app.js, quest.js and sugg.js hasn't changed since Audit 5 read them in full. Each bug was reproduced on 1.73 first with tests/audit6.py (15 checks failed there).

- F1 (medium) Escape, Close or a click outside threw away a rewritten request, or a typed address, without asking. `rqHold`; Add DOB asks too.
- F2 (medium) a collection time typed another way (two-digit year, a comma, "A.M.", "(CT)", 24-hour, dashes) went into the request as typed, in the wrong zone and with no warning. `RQ_WHEN`. None of the live entries were written that way.
- F3 (low) letters outside Western European (as in Dvořák) printed as "?" on the fax. They now keep the letter and lose the accent (`pdfText`, `PDF_ALT`).
- F4 (low) if logging failed after the note was saved, and the request was then sent the other way, the second send left no note. `q.noted` now holds what was sent.
- F7 (low, in every email box) an address pasted the way Outlook copies it, "Results Desk <results@clinic.com>", was refused. `fmtEmails` keeps just the address.
- F5 and F6 were suspects that turned out fine (saving a fax keeps the email; a live update doesn't wipe the Requests settings while typing).
- The 2 DOB reader tests that failed on 1.70 to 1.73: the test was too strict, not the app. The reader finds the right line from the phone numbers beside it, its designed backup; the test accepted only the label itself. How well the fake scan reads depends on the fonts in each cloud session. The tests now accept either, and still refuse a guess.
- Checked and fine: every pop-up at 440, 768, 1024, 1280 and 1920 wide, an empty tracker, doors (Request has one way in, on the row). Live data, counts only: 11 entries, 26 history lines, 11 PDFs all present, no orphans, duplicates, leftovers, stuck flags, temporary passwords or open suggestions; Quest list of Dec 28. All access rules, functions, triggers and grants as designed; Supabase's advisors show only the known notes. Logs: one harmless refused load on Dec 30 from an expired sign-in at the start of the day.
- Told Josh: one entry's phone isn't its named clinic's (first raised in Audit 5), one entry has no clinic name or city, and one donor's first name may be misspelled.
- Tests: tests/audit6.py. Full suite 908 passed, 0 failed.

Usage: about 850k weighted tokens, 10 steps, including the end of 1.73 (chat total 1.8M, growth 445k). Audit 5 took 1.25M.

## Patch 1.73 (Dec 29, 2026): Request faxes, formatted

Josh: "is there anything that can be done about the formatting for the fax template? also the email referenced should be [the shared results mailbox] instead of" his own.

- The fax PDF's details are a boxed table with a "Collection Details" heading, black on white. The Fax tab shows a matching preview with Edit the Wording, like Email.
- Reply email in settings "request" set to the shared mailbox (live data only). `rqBody` skips "You can also send it to ..." in emails when that address is on the default CC line, so the email's wording didn't change.
- Phone and fax numbers no longer break across lines (`say` in `rqHtml`).
- Between 1.72 and this, the CC address was corrected in settings (Josh had given the wrong mailbox).
- Tests: tests/patch170.py. Full suite: only the 2 known DOB reader failures.

Usage: about 470k weighted tokens, 7 steps, including the end of 1.72 and the CC fix (chat total 935k, growth 210k). High because the chat sat idle for over an hour and had to be loaded again.

## Patch 1.72 (Dec 29, 2026): Request emails open complete in Outlook

Josh, on 1.71: "i don't want any extra steps. is there no way around this?" He attached an .eml made by another tool as the example. Open in Outlook now makes the same kind of file: `X-Unsent: 1`, To, Cc, Subject and an HTML body (`rqEml`, `emlText`, `b64`, `rqSaveFile`, request.js).

- Removed: `rqMailto`, `rqOpen`, the Ctrl + V instructions and the 2,000 character limit. `rqClip` is now only for Copy Email.
- Subject lines with accents are encoded, and line breaks are taken out so typed text can't add headers. The file name has the specimen ID, not the donor.
- Tests: tests/patch170.py reads the downloaded file back with a mail parser. Full suite: only the 2 known DOB reader failures.

Usage: about 175k weighted tokens including the last steps of 1.71, 5 steps (chat total 470k, growth 83k).

## Patch 1.71 (Dec 29, 2026): Request emails, formatted

Josh, after trying 1.70, asked for five things about the email:

- Subject has the donor's name: "it's too hard for us to track in our inboxes without that information". Now "BAT Result Needed: <donor>, Specimen ID <id>" (`rqSubject`). This reverses 1.70's rule.
- The details stand out: "the plain text is too bland and makes it an eye sore to sort through the important details". A green-headed table (`rqHtml`), copied to the clipboard (`rqClip`) and pasted into Outlook, because mailto links are plain text only. The preview shows the formatted email; Edit the Wording shows the text. The 2,000 character limit now matters only when copying fails.
- Last line says "If no BAT was done".
- Ends "Thank you, Plexus Global Inc." with no personal name. Sign As removed (`rqName`, `rqNameKey`, `bat.rqname.*`); the fax says From "Drug Screening Team". The optional phone is off the message, still at the top of the fax.
- The team mailbox is on the CC line: new `cc` in settings "request" (set in the live data; no table change), a CC box on the email and in Admin Settings.
- Not tested in real Outlook: how the pasted table looks there. Styles are inline with a table layout, which Outlook supports.
- Tests: tests/patch170.py extended (51 pass). Full suite 868 passed, 2 failed; the same 2 DOB reader tests fail on 1.70 (see HANDOFF, Open Items).

Usage: about 295k weighted tokens before the final steps, 4 steps (catch-up about 60k of that).

## Patch 1.70 (Dec 29, 2026): Request Results

Josh asked on Dec 24 what the tracker lacked most; a button that writes the request was one of the ideas. He raised that most clinics have no email or fax saved, passed on it that day, and came back to it on Dec 29. The version built handles that: with neither saved, it tells you to call and saves what you're given. Coverage that day: 7 of 12 pending entries had an email or fax, all 12 a phone.

- New request.js, a Request button on each row, an Admin Settings tab (Requests), settings key "request". No database change beyond that one settings row. Details and Josh's decisions are in HANDOFF, Request Results.
- The first draft left the time out when the entry's zone didn't match the clinic's state. Josh (mid-build): "the time zone listed should always match the location of the clinic where the test was completed", so it converts instead. One live entry (a California clinic showing CT) is affected. Conversion assumes the printed label is right; if ESP stamps CT on a time that was already local, the result is off, which is why the preview says to check it against the CCF.
- mailto links: several addresses are joined with semicolons for Outlook; past 2,000 characters Windows cuts them off, so the message is copied instead.
- Tests: tests/patch170.py. Full suite 862 passed.

Usage: about 510k weighted tokens, 6 steps (chat total 4.7M over several days). Lighter than 1.69 (1.25M, a full audit).

## Patch 1.69 (Dec 23, 2026): Audit 5, and clinic notes from the entry form

Josh (Dec 22): "let's do another comprehensive bug audit." Read app.js, sites.js, quest.js, sugg.js and api.js in full, every database rule, trigger and function, the live data (counts, plus clinic details for codes not on Quest's list) and 24 hours of logs. Each bug was reproduced on 1.68 with tests/audit5.py first (24 of 29 checks failed there).

- E1 (high, happened in the live data) "ZZ" or a ZIP in a result's site code spot was trusted as a clinic's code. A second clinic with the same one got the first one's name, city, email and fax, and saving it could rename and overwrite the first one's saved record. One live entry had a phone that isn't its named clinic's; Josh was told which one and asked to correct it. New `siteCode`, used in `siteFor`, `rememberSite`, `parseResultPdf`, `fillFields`, Site Details and the Clinic Report.
- E2 (medium) clinics sharing a name but with different codes were one clinic to N at This Site, the Site filter and the shading. New `siteKey`; the filter adds the city when names repeat. No pending entries were affected on Dec 22.
- E3 (medium) a collection date typed a year ahead said "Collected today" and sat in Waiting until that date. Now refused.
- E4 (medium) saving while a dropped PDF was still opening closed the form and lost the PDF with no message. Save now waits, and once the boxes fill the PDF is kept however soon you save (`ed.reading`, `ed.file` set earlier).
- E5 (low) Open That One on a duplicate did nothing when a filter hid the entry. It opens it.
- E6 (low) pasting "Site Email:" or "Site City, State:" made that the clinic's name; "Client Account #" and "Collection Date" weren't understood.
- E7 (low) the clinic notes hover card stayed on screen after its row went away (`tipFollow`).
- E8 (low) renaming a client in Admin Settings left pending entries, the Client filter and search on the old name (`clientName`).
- E9 (low) Suggestion Box pop-ups opened extra wide after the Clinic Report or Collection Sites (`openAux`).
- E10 (low) removing an entry while its PDF was uploading said to open Edit and drop the PDF again.
- E12 (low) every redraw (at least once a minute) rebuilt the filter menus, which can close an open one (`setMenu`). Tested by the menu items staying put; an open menu can't be tested offline.
- Clinic Report: a line logged with no code joins its clinic when the team has since saved the code; pages past 1,000 lines have a fixed order (`tie`).
- sql/23 (applied): took leftover rights nobody used off clinic_log for visitors, and "empty the whole table" off everyone. Row rules already blocked reading.
- Suggestion (Josh): a Clinic Note box in Add an Entry and Edit Entry, with the clinic's newest notes under it. See HANDOFF, Clinic Notes.
- Checked and fine: the New Year (holidays and business days across it), sign-in limit, kept rows, follow-up timing, Quest import, suggestions, escaping, storage rules, all database functions. Live counts: 11 entries, 30 history lines, 11 PDFs all present, 0 orphans, leftovers, duplicates, stuck flags or temporary passwords; Quest list of Dec 21. Logs: one failed cleanup sweep on an expired sign-in, the same harmless kind as in Audit 4.
- Noted, not changed: a phone typed in Edit Entry changes that entry only, not the saved clinic (city, email and fax do carry over); Site Details is the place for it.
- Tests: tests/audit5.py (29) and tests/patch169.py (19). patch157.py and one run-tests check now expect `siteKey`. Full suite 819 passed.

Usage: about 1.25M weighted tokens, 9 steps (chat total 1.8M, growth 465k). Audits 3 and 4 took about 1.75M each.

## Patch 1.68 (Dec 18, 2026): Clinic Notes replace Site Instructions

Josh: "Now that we have clinic notes, this can probably replace site instructions. unless you can think of a separate purpose for both. but anything that is currently in site instructions would need to be moved over to clinic notes. let me know if you can think of any reason to not make this change".

- Checked the live data first: 0 of 19 saved sites had an instruction (and no clinic notes yet), so nothing needed moving and there's no database change. The feature had been out since Dec 9 without being used.
- Removed: the info icon beside the phone, its Site Instructions pop-up, and the Site Instructions box in Site Details. The faint clinic note icon now sits alone beside the phone.
- The Clinic Notes box now says it's for how to get through, who to ask for and what they're like to work with; its example is "Select option 4, then ask to be transferred to the lab."
- Reasons against, told to Josh, neither enough to stop it: an instruction could be corrected by anyone, while a note is edited only by its author; and an instruction was always on the hover card, while notes show only the newest three. A pinned note is the fix if that comes up (parked in HANDOFF).
- `sites.instructions` is left in the database, empty and unused, instead of being dropped: a tab still on 1.67 would have hit errors saving a site.
- Code removed: `INFO_SVG`, `siteInstrOn`, `instrOf`, `siBtnHTML`, `openSiteInstr`, `saveSiteInstr`, `SI_SAVING`, `.si-btn`, `.phone-i`, `#csInstr`. Kept, because Clinic Notes uses it: the `#siTip` hover card (`showSiTip`, `.si-tip*`).
- Tests: new tests/patch168.py (`ONLY=patch168`). patch154.py keeps only its row-holding checks. Full suite 771 passed.

Usage: about 245k weighted tokens, 5 steps (chat total 375k, growth 67k). Much lighter than 1.67 (890k): mostly removal, and no database change.

## Patch 1.67 (Dec 18, 2026): Collection Sites and Clinic Notes

Two suggestions, built together because both are about the clinic rather than an entry.
Josh: "need a way to update details on collection sites even if there is not an active pending entry for that collection site. make sense?"
Mayra: "Need a way to log specific notes about clinics" (her example: a clinic whose owner is hard to deal with, so the team always asks the client for the BAT first).

- Name menu, Collection Sites: every saved site with its pending and note counts, a search box, and Add a Site. Searching also looks through Quest's whole list, so a clinic can be set up before it comes up. Opening one shows Site Details: name, code, phone, fax, city, email, instructions and notes.
- Clinic Notes: new table `site_notes` (sql/22, applied through the connector on the first try). Each note has the person's name and the time, stamped by the database; own notes can be edited, own removed, the admin can remove any. They belong to the saved site, so they stay after entries are removed.
- On the tracker, a clinic with notes shows an amber Clinic Note button right under its name, with the notes on hover. Without notes there's a faint icon beside the instructions icon. Both open Site Details.
- A changed name, code, phone or city also goes onto that clinic's pending entries. Entries keep their own copy of those, so without this the tracker would still show the old phone.
- New file sites.js (`CS`). `API.query` takes `search` and `searchCols`. The `#auxDialog` Close, outside click and Escape handlers check `csHold` first.
- Database rules tested live as the team role, in a block that was rolled back: a faked author and date are overwritten, a teammate can read but not edit or delete, a blank note is refused, the admin can delete.
- Tried and changed: the faint note icon first sat after the site's name and wrapped onto its own line at 1366, so it moved to the phone line.
- Considered, not done: putting notes into Site Instructions (one box, no dates or names, and it's about getting through on the phone); removing or merging saved sites; notes in the Clinic Report.
- Tests: new tests/patch167.py (63 checks, `ONLY=patch167`, including the search through the real Supabase library), in the full run. Full suite 773 passed.

Usage: about 890k weighted tokens, 12 steps (chat total 1.01M, growth 160k). Two suggestions in one patch; 1.66 took 760k.

## Patch 1.66 (Dec 18, 2026): site fax numbers, and site details that follow the site

Suggestion from Josh: "need a place to log collection site fax numbers as well. this information should be saved and retained like all other clinic details".

- Site Fax in the entry form, beside Site Phone (Site Email moved to its own full-width line). Saved on the remembered site (`sites.fax`, sql/21, applied through the connector on the first try), so it stays after entries are removed and shows on every entry for that clinic: "Fax 555-201-0099" under the phone, click to copy. CSV column "Collection Site Fax" after the phone (`CSV_ID_COLS` shifted). Paste understands "site fax:".
- Quest's weekly list already had a fax column, stored since 1.28 and never shown. `faxOf` uses it when the team hasn't saved one: 4,997 of 5,465 sites on Dec 18, 7 of the 15 entries that day. 6 are "0" and one is a single repeated digit; `goodFax` ignores those. The hover says "from Quest's site list". The weekly upload fills blank saved faxes and follows Quest's changes only when the saved one was Quest's old number.
- An incomplete fax, or one with no site name, blocks the save (as a bad email does). Reason: these faxes carry donor details, so a wrong number matters.
- Fix, found while building it and confirmed on 1.65 with the test first: auto-filled site boxes only ever filled when empty, so changing the code from clinic A to clinic B left A's email in the box, and saving wrote it onto clinic B's record. Phone and city stayed too. A fax box would have done the same. Now what the form filled in follows the site (`ED.auto`, `ED.seen`, `siteFollow`, `siteApply`; see HANDOFF). Live data was checked by count: no email was on two sites, so nothing was harmed.
- Fix, same family: `siteFor` by phone ignored codes, so two Quest sites sharing a phone (94 such phones) would have been saved as one, each overwriting the other's city and email. Different codes are now different sites. No saved sites or entries were affected.
- Considered, not done: several faxes per site (one is what Josh asked for); a "use Quest's" button; reading the fax off the CCF.
- Tests: new tests/patch166.py (43 checks, `ONLY=patch166`), in the full run. Full suite 710 passed.

Usage: about 760k weighted tokens, 11 steps (chat total 865k, growth 144k). Much of it was reading the form, save and Quest code to fix the carry-over bug.

## Patch 1.65 (Dec 16, 2026): Audit 4, the weekly bug audit

Josh: "Let's do our weekly bug audit". Focus: everything changed since Audit 3 (1.59 to 1.64), plus the live database and Supabase's logs. Read the 1.59 to 1.64 code (sign-in limit, Clinic Report, specimen rule, site name fill, backwards names), api.js, the entry triggers, and the last 24 hours of Supabase logs. Each bug below was reproduced on 1.64 with its check in tests/audit4.py first, then fixed.

- D1 (medium) two tabs could cut off someone mid-entry at the 10-hour mark. 1.64's grace (up to 30 more minutes while someone is typing) only looked at the tab it ran in. An idle second tab ended the sign-in for the computer, supabase-js told the busy tab (BroadcastChannel SIGNED_OUT), and `onChange` reloaded it, losing the half-typed entry. Now each tab posts `bat.typing` ({tab, at}) from `sessionCheck` while it's busy (`updateBusy()` and touched in the last 5 minutes), clears its own when it isn't, and every tab waits while another tab's post is under `SESSION_TYPING` (90 s, because a hidden tab checks only once a minute). `TAB_ID` is random per page load. The 30-minute ceiling still applies. Checked with the real supabase-js in two tabs against a fake server (`run_tabs`).
- D2 (low) a removal could quietly miss the Clinic Report. Ticking "Added by Mistake, Don't Count" saved `skip_log` before the delete; if the delete then failed, the flag stayed, and the next Result In (box unticked) wasn't counted. `confirmResultIn` now always sends `skip_log` (true or false) when the column exists.
- D3 (medium, waiting to happen) two saved clinics with the same name got mixed up. `siteFor` fell back to the first saved site with a matching name. Quest's network has 49 names shared by 363 sites (Dec 16), so this was a matter of time: typing a shared name filled the wrong clinic's code, phone, city and email (1.63); an entry for a same-named clinic not saved yet showed the other one's city, email and site instructions; and saving it overwrote the other clinic's city and email (`rememberSite`) instead of remembering a new site. Now the name match counts only when exactly one saved site has that name, and never when the codes differ (`sitesNamed`). In the form, a shared name fills nothing and a note under Collection Site says "2 saved sites have this name. Type the Site Code to fill in the rest." (`#siteSame`, `paintSiteSame`, styled like the client note). No two saved sites share a name today, so nothing in the live data was affected.
- Checked and fine: the 10-hour limit at load, offline, and with the token refresh; the specimen rule and its message; the Clinic Report's grouping, ranges, averages and CSV; backwards-name re-upload; the 1.63 fill with a code already present.
- Live database (counts only): 15 entries, 44 history lines, 0 orphaned notes, 0 duplicate specimen IDs, 0 missing or future dates, 15 PDFs linked, 0 links without a file, 0 leftover files, 0 SSN-shaped Primary IDs, 0 unknown accounts or statuses, 0 entries flagged Don't Count, 19 sites with no duplicate codes, phones or names, Quest list of Dec 14, 0 orphaned screenshots, 0 people on a temporary password. Clinic log: 1 line (Josh's Dec 10 test); the counts show no other removals since then, so nothing was lost. Supabase advisors: only the known ones.
- Logs (last 24 hours): one failed cleanup sweep (storage list, 400) at 2:41 PM Dec 15, sent 0.4 seconds before its sign-in token expired; the next sweep 30 minutes later worked. Harmless. A hidden tab's live connection reconnects about every 5 minutes (Chrome slows background timers); the tab refreshes everything when it's shown again, so nothing is missed.
- Noted, not changed: the server keeps sign-ins the app has ended on a computer that hasn't opened the tracker since (5 on Dec 16, the oldest from Dec 3). The computer itself has forgotten them, or will at its next load. The parked database-side limit (Open Items) would clean these up too.
- Doors check: nothing new. Quest Site List has two ways in (name menu, and the header block or the bar below the list), which Josh chose (1.30, 1.40).
- Tests: new tests/audit4.py (`run`: D2 and D3, 12 checks; `run_tabs`: D1, 5 checks with the real library), `ONLY=audit4`, and in the full run. Confirmed failing on 1.64 before the fixes. Full suite 667 passed.

Usage: about 1.75M weighted tokens, 44 steps (chat total 1.94M, growth 136k). Similar to Audit 3 (1.78M): an audit reads a lot of code and logs, and the full suite ran twice (before and after).

## Patch 1.64 (Dec 14, 2026): sign-ins end after 10 hours

Josh: "the BAT tracker should require a re-login after a certain period of time. Maybe after 10 hours? Currently it seems to just keep us logged in indefinitely, even if days or weeks have passed."

- A sign-in ends 10 hours after the password was typed, on that computer only. Sign-ins made before this patch count from when their password was typed, so old ones end as soon as the new version loads.
- The last 10 minutes show a line under the toolbar. Someone mid-entry who is still typing gets up to 30 more minutes.
- The sign-in card says why. The name menu shows "Signed in until <time>".
- Code: `SESSION_HOURS`, `signedInAt`, `sessionCheck`, `timeOut`, `endThisSignIn`, `showLogin` (app.js), `API.auth.endSession` (api.js), `#outLine`, `#liNote`, `#meUntil`. No database change.
- Dropped: Supabase's own session limit (paid plan); counting from last activity (a shared desktop in use would never ask); plain `signOut` for the timer (it signs the person out of every computer).
- Tests: tests/patch164.py (mock, plus the real supabase-js against a fake server, online and offline). Also fixed a Quest header check in run-tests.py that started failing once the sample list's date was more than 8 days old. 650 pass.

Usage: about 450k weighted tokens, 10 steps (chat total 590k, growth 61k).

## Patch 1.63 (Dec 11, 2026, main, build 1.63)

Typing a saved collection site name fills its site code. Josh asked whether, when the PDF can't read the site and he types one that's already saved, the form fills "the city, state, the collection site code, all that information". It filled phone, city and email (focusout on `#fSiteName`, `siteFor` by name) but never the code, even though `sites.code` had it; only typing a code filled the name. Nothing in the changelog said that was deliberate.

- The same focusout now also fills an empty `#fSiteCode` with the saved code (upper case) and calls `questFillForm(code)`, the same as typing a code, so Quest's name, city and phone follow. A code already in the box (from the PDF) is never replaced.
- Phone, city and email from a saved site now use `setField`, so they get the light green filled-in tint like name and code (they were set without it before).
- Discussed, not built: a Quest Site List search by name for sites never saved. Quest's names often don't match how clinics write theirs, so it would need a pick list. Claude recommended waiting unless Josh runs into it often; he said yes to the code fill only.
- Tests: tests/patch163.py (8 checks, `ONLY=patch163`): typed name in any capitals fills code, city, phone and Quest's name; tint on all three; an existing code stays; a saved site without a code leaves it empty; an unknown name fills nothing. Full suite 629 passed.
- Usage: about 950k weighted tokens, 25 steps (chat total 1.59M, growth 206k). Heavy for a small change: the chat sat overnight, so its saved copy expired and the whole conversation was loaded again, and the full suite ran twice (about 8 minutes each).

## Patch 1.62 (Dec 10, 2026, main, build 1.62)

Fix for the Clinic Report (1.60). Josh removed an entry, opened the report as a test, and got "The Clinic Report isn't set up in the database yet." He asked whether that was a bug.

- Cause: sql/19 made `clinic_log`, its trigger and its row rules, but never ran `grant select, delete on public.clinic_log to authenticated`. Every earlier table has its grant (01-schema, 09). So signed-in people got "permission denied for table clinic_log". The log itself was fine: his removal had written its line.
- Why the message was wrong: `openReport` treated any error mentioning `clinic_log` as "not set up". New `crLoadError` sorts errors: permission errors say "Your sign-in isn't allowed to read the Clinic Report. The database is missing a permission, so let Josh know."; a missing table (schema cache, does not exist) still says "isn't set up"; anything else says "Couldn't load the report." plus the error.
- Database: sql/20-clinic-log-grant.sql, applied through the connector after Josh approved it in chat (the first try was blocked pending his OK). Checked live as the team role in a rolled-back transaction: reads the 1 line.
- Why 1.60's checks missed it: the live trigger test ran as the database owner, and the offline mock has no permissions. Lesson added to HANDOFF.md.
- Tests: tests/patch162.py (7 checks, `ONLY=patch162`): a static check that every table created in sql/ is granted to `authenticated` somewhere in sql/ (confirmed it flags `clinic_log` with sql/20 removed), plus the four error messages and a normal open. Full suite 621 passed.
- Usage: about 475k weighted tokens, 19 steps (chat total 640k, growth 30k). Lighter than 1.60 and 1.61 (about 900k each): small fix, one full-suite run.

## Patch 1.61 (Dec 10, 2026, main, build 1.61)

Backwards names, two fixes. Josh: "I went to reupload this pdf so it could be retained with this entry, but there was no recommendation to correct the donor name, even though it is clearly transposed". The lab's result had the name as "FIRST , LAST", so the comma flip gave last name first, and that's how the entry was saved.

- Why it missed, cause 1: the question only ran when the name differed from the saved one (`v !== ED.nameOk`). A re-uploaded PDF gives back the same (backwards) name, so it never asked. Now `fillFields` (PDF drop and pasted details) clears `ED.nameOk` before `askName`, so a name from a file is always checked. `ED.nameKept` (set by Keep) stops a second question in the same form. Clearing `nameOk` (rather than passing a flag to `askName`) matters: `askName()` also runs on blur and at save, and a flag would have let tabbing through the box hide the question and save unchecked. If the form already holds the same words in another order (someone fixed it before), that order stays and nothing is asked. Opening an existing entry still never asks.
- Why it missed, cause 2: neither word was on the short `FIRST_NAMES`/`SURNAMES` lists, and the old rule needed a known first name. New `names.js` (110 KB, made by tests/make_names.py from the US Census Bureau's public-domain 1990 lists: 5,494 first names, top 10,000 surnames, from the `names` PyPI package) stores how common each word is as a first name and as a surname, in quarter-log buckets. `reversedName` now uses `nameOdds(a, b)`: it asks when the other order is at least `NAME_ODDS` (20) times likelier. Unknown words count as rare surnames more than rare first names (`NAME_RARE_FIRST` 0.0001, `NAME_RARE_LAST` 0.0005). The old lists stay as extras (`NAME_EXTRA` 0.01), plus 39 newer first names the 1990 lists lack (Jayden, Harper, Nevaeh, Ximena and so on). Sampled 30,000 made-up names from the Census lists: backwards names asked about 93 in 100 (old: 61), normal names asked wrongly under 1 in 1,000 (old: about 8). Tried and dropped: the bigger lists as plain sets with the old rule (catches 83, and unknown last names after surname-like first names still asked); unknown words as more first-name-like (made "Quinn Questtest" ask).
- Known asks that are arguably fine: Vietnamese names written family name first ("Nguyen Thi Lan") ask; Keep handles it.
- index.html loads names.js before app.js; the version test now expects six `?v=` tags.
- Checked against Josh's real PDF (kept outside the repo): dropped on a saved entry with the same backwards name, the question now shows with the right Change button.
- Tests: tests/patch161.py (16 checks, `ONLY=patch161`), made-up names only. Full suite 614 passed.
- Usage: about 910k weighted tokens, 31 steps (chat total 1.16M, growth 51k). Two full-suite runs (about 8 minutes each) and the name-scoring trials made it heavy.

## Patch 1.60 (Dec 10, 2026, main, build 1.60)

Clinic Report. Josh: "my goal is to try and figure out which clinics are consistently giving us the most issues", with the clinic and client "retained without retaining the specific donor details". He floated keeping the donor name and collection date without the DOB; Claude recommended no donor name at all (it doesn't help rank clinics, and it would start the donor archive the tracker avoids) and he said "let's build it the way that you recommended".

- Database (sql/19, applied through the connector under the standing approval): `entries.skip_log`, table `clinic_log`, BEFORE DELETE trigger `entries_bd_log` running `entries_log_removed` (security definer, execute revoked). BEFORE, so the entry's notes and status events still exist to count. Logs only when `auth.uid()` is set and `skip_log` is false. Access: everyone signed in reads; admin deletes; no insert or update rules.
- Remove dialog: "Added by Mistake, Don't Count" checkbox (`#riSkip`, `.ri-skip`), unticked; `confirmResultIn` updates `skip_log` before deleting.
- Name menu: Clinic Report (`data-menu="report"`, two-line item like Quest's). `openReport` loads `clinic_log` with `API.query`; a missing table says the report isn't set up. `crGroups` groups and averages, `paintReport` draws, `reportCsv` downloads. `#auxDialog.wide` (820px), cleared by `openAuxHTML`. CSS under "Clinic Report (1.60)" in index.html; phones (620px and under) hide the heading row and label each number.
- Live check (Dec 10, after Josh confirmed): a DO block signed in as the admin added a made-up entry with one note and an escalate status change, removed it, then added and removed a second with skip_log set, and raised an exception so everything rolled back. Result: one line added (Test Clinic, notes 1, escalated true, last status voicemail, removed by the admin's display name, imported false); the skipped one added nothing. Use the same pattern to test trigger changes live.
- Tests: tests/patch160.py (22 checks: donor-free log line, note count, mistake box, ranges, sorting, By Client, CSV, wide dialog reset, phone fit, empty states). tests/mock-api.js copies the trigger in `remove`. Full suite 598 passed.
- Usage: about 970k weighted tokens, 32 steps (chat total 1.15M, growth 64k). Heavy because the full suite ran (about 10 minutes of output) and the report needed three screenshot rounds.

## Patch 1.59 (Dec 9, 2026)

Josh, on Audit 3's three recommendations: "Do the first two. The phone one isn't necessary".

- Header counts follow the search and the Client, Site and Status filters. `matchesFilters(e, skipTier)`; `render` counts the entries matching everything except the pill's own filter, so turning a pill on doesn't change the other pills and they still add up to the pending number. With a search or filter on, pending reads "X of N pending" (tooltip says so); with none, "N pending". Pills at 0 hide unless in use (Audit 3, C5). The site flag still counts the whole tracker. Claude's reading of "do it": the recommendation said the counts don't follow filters, so they now do.
- The database refuses a second entry with the same specimen ID: unique index `entries_specimen_key_uq` (sql/18-specimen-unique.sql, applied through the connector; there were no duplicates). Same key as `specKey`; blank and all-zero IDs aren't covered. `saveEntry` turns the refusal into "Specimen ID X is already in the tracker. Someone may have just added it. It will show up in a moment; nothing was saved.", keeps the form open and calls `refreshAll()`. The mock enforces it (`specTaken` on insert and on changing a specimen ID).
- Tests: new tests/patch159.py (10 checks), `ONLY=patch159`. run-tests.py's "never contacted keeps the search" now searches a real name (a search that matches nothing now hides the pill). patch149.py: a pill turned off under a client filter may hide; the 1.52 block uses Status New plus a search so both a Never Contacted and a Waiting entry remain. 576 pass. First try at the duplicate test used RACE-00777 and RACE777, which really are different IDs (only leading zeros of the whole ID are dropped), so the test changed, not the rule.
- The first push of 1.59 (9344be1) had the code but not these docs; a second commit added them.

Usage: about 1.13M weighted tokens, 22 steps (chat total 4.81M, growth 562k). Each step cost about 55k to carry in this long chat.

## Patch 1.58 (Dec 9, 2026): Audit 3

Josh, after 1.57: "can you also go ahead and do a full bug audit of everything, make sure everything's working good? ... be thorough." Claude read app.js, quest.js, api.js, the suggestion box's storage and edit code and the newer SQL (14 to 17) in full, checked every place typed text is shown (all escaped), checked the live database with counts only, ran Supabase's advisors, and wrote tests/audit3.py. Each bug below was reproduced on 1.57 with its check first, then fixed.

- C1 (medium) suggestions never sent on a network that blocks live updates. `suggSyncOk` needed `S.live`, though sending uses the normal connection; the tracker already copes with blocked live updates (1.46), so the box kept everything "waiting to sync" for good there. Now just `S.loaded`; failures retry every 20 s.
- C2 (medium) a second PDF that can't be read dropped the first PDF's file. `readPdfInto` restored the preview (`was`) but not `ed.file`, so the entry saved without its results PDF and nothing said so. Now `wasFile` is restored too, and the drop box says "Couldn't read <name>" and "Still using <first>."
- C3 (low) a new entry added with a filter on vanished at once (a brand-new entry is Waiting), so "added to the tracker" and the row flash pointed at nothing. `saveEntry` now calls `keepInView(sid)` for new entries too; the label reads "Doesn’t match this filter. Leaves in a few minutes." for an entry that was never in the list.
- C4 (low) with kept rows, changing the sort left them in their old spots for 3 minutes, so the list looked unsorted (more likely since 1.57's pills no longer change the sort). Sort and the column headings now empty `KEEP_ORDER`; kept rows stay listed in sorted order.
- C5 (low) the pill in use vanished when its count reached 0 (working through Due Now), leaving a filter on that the header no longer showed. `pill()` shows it while it's on, at 0, until clicked off.
- Also: Navajo Nation towns in Arizona (Window Rock, Tuba City, Chinle, Kayenta, Ganado, Fort Defiance, Shiprock) show Mountain time with daylight saving (`TZ_CITY` AZ).
- Checked and fine: helper edge cases (leap days, holidays across New Year and on Saturdays, two-digit years, impossible dates, names, IDs, CSV cells, time zones; 22 checks in `run_unit`); escaping of names, notes, site instructions, suggestions and Quest names; results PDF links and storage rules; Quest import; sign-in and forced password.
- Live database (counts only, no donor details read): 10 entries, 35 history lines, 0 orphaned notes, 0 duplicate specimen IDs, 0 missing or future collection dates, 2 PDFs kept, 0 PDF links without a file, 0 leftover PDF files, 17 sites with no duplicate codes or phones, 0 entries with unknown accounts or statuses, 0 SSN-shaped Primary IDs, 0 orphaned screenshots, 0 people on a temporary password, Quest list of Dec 7 (5,474 sites; 2 entry codes not on it). Supabase advisors: only the known ones (see Open Items).
- Recommended, not built (in HANDOFF Open Items): a database unique rule for specimen IDs; header counts don't follow filters (on purpose); hover-only details on phones.
- Tests: new tests/audit3.py (`run`, 9 checks; `run_unit`, 22 checks), `ONLY=audit3`. 566 pass.

Usage: about 1.78M weighted tokens, 35 steps (chat total 3.68M, growth 386k). An audit means reading all the code, and this chat was long, so each step cost about 50k to carry.

## Patch 1.57 (Dec 9, 2026)

Josh: "Help I think we've over-complicated the filtering system". Claude listed everything that filters or clears (four ways to clear, pending wiping every filter, pills silently switching the sort) and proposed four changes; Josh agreed to all four. His question on #2: "would I still be able to click on the column headers ... in order to sort? If that will still be the case, then I'm okay". Yes. On kept rows: "I like the way that that's functioning, so let's keep that."

- One clear button. The header's "Clear All Filters ×" pill (`data-chip="clear"`, `.chip.clear`, `.cf-w`) is gone; the toolbar's `#fClear` is the only way to clear everything. The Clear Search button under the box became a small x inside the search box (`#qClear`, now `.q-x`, absolutely placed in `.search-w`, which got `position:relative`; the input has 34px right padding). Chrome's own search x is hidden (`::-webkit-search-cancel-button`). `.bar.has-q` (the flex-start alignment for the old button) removed.
- Header pills only filter. The `#counts` handler sets or clears `S.f.tier` and nothing else: no `S.f.sort = "next"`, no `saveMySort`, no scroll. Pending is now `<span class="chip total">`, not a button, so it can't clear anything (`data-chip="all"` is gone).
- "N at This Site" sets `S.f.site` only (`showSite(k)`); the search, client, status and pill stay. Toast: "Showing <site> (X of its N match your other filters). Pick All Sites to go back." (the bracket only when some are hidden). 1.55's Back to Previous View is removed: `SITE_BACK`, `siteBack`, `paintSiteBack`, `#fBack`, `.back-f`, `.bar.has-back`, the `rowFlash` keyframes. tests/patch155.py deleted (its checks covered only that button).
- Kept rows (1.53, 1.54) unchanged.
- Tests: new tests/patch157.py (16 checks), `ONLY=patch157`. Updated: run-tests.py (pills keep the sort, no header clear pill, pending is a span, site flag keeps the client filter), patch149.py (Due Now keeps the sort; the sort and column headings still work with a pill on; pending clears nothing), patch147.py (x inside the box at 1366, 1920, 1180, 1024 and 440). 535 pass.

Usage: about 1.05M weighted tokens, 23 steps (chat total 1.9M, growth 242k). Long chat by now: each step cost about 45k just to carry.

## Patch 1.56 (Dec 9, 2026)

Josh, answering the 1.49 check on Claude's two wait picks: "FOLLOW UP SHOULD WAIT 2 DAYS. FOR NEW I DON'T FORSEE MANY SCENARIOS WHERE THIS WON'T HAVE A NOTE. I WOULD SAY THAT IF IT IS NEW, IT SHOULD FALL UNDER THE WAITING CATEGORY UNTIL WE REACH 3 BUSINESS DAYS SINCE THE COLLECTION." And on the parked site local time idea: "BUILD IT."

- Follow Up waits 2 business days after a note (`WAIT_DEFAULT.follow_up`, was 1). Nothing was saved in settings "aging".waits, so the default is what the team gets.
- New no longer waits on a note. `followState` skips the note wait when `status === "new"`, so a New entry is `young` (counted in the Waiting pill) until Needs Follow-Up After days since collection, then `due` (has a note) or `never`. Josh's 3 days is that setting: live settings "aging".amber changed from 2 to 3 through the connector on Dec 9, and `aging()`'s fallback is now 3. Side effect, on purpose: any other entry with no notes at all also waits 3 days instead of 2. `new` is out of `WAIT_DEFAULT`, and Admin Settings, Wait After a Note no longer shows a New box (the hint says why; the save loop filters the same way). The young row text is now "Next follow-up <day>" like other waiting rows (was "Due <day>"), with a tooltip naming the setting.
- Bug caught in testing: a due New entry with a note said "Last note null business days ago" because `st.since` was set only inside the note-wait block. It's set whenever there's a note now.
- Site local time: `siteZone(e)` reads the state from `fmtCity(cityOf(e))`; `TZ_STATE` maps states to their main zone, `TZ_CITY` (keyed "ST:city", lowercase) lists well-known cities on the other side of split states (OR, ID, KS, NE, ND, SD, TX, TN, MI, IN, KY, FL). Other cities in `TZ_SPLIT` states get a gray "?" (`.lt.guess`) and a tooltip "most of ST; parts of ST are on another zone". Tennessee defaults to Central with East Tennessee cities listed; Indiana and Kentucky default to Eastern. `siteTimeHTML(e)` renders `CLOCK_SVG` + `toLocaleTimeString` with the zone + a short label (PT, MT, CT, ET, AKT, HT, AT; `TZ_INFO`). The city line became `.ct` + `.lt` in a wrapping flex row: under the city at 1366 (narrow column), beside it at 1920 and on phones. ESP's zone in the collected time is never used (Josh, Dec 3).
- Not done (not asked): open or closed now from Quest's hours. Parked in Open Items.
- Tests: new tests/patch156.py (24 checks: timing tiers, Follow Up 2, settings box gone, zones for CA, El Paso, Austin (guess), AZ, IL, Knoxville, no-state city, layout at 1366, 1920, 1024 and 440, no page errors), wired into run-tests.py and `ONLY=patch156`. patch149.py: young row wording and 7 wait boxes; run-tests.py: default waits JSON. 529 pass.

Usage: about 765k weighted tokens, 24 steps (chat total 850k, growth 76k). Includes most of catching up, since the first reading came early; two full test runs and four screenshots were most of the rest.

## Patch 1.55 (Dec 9, 2026)

Josh: "for collection sites that have more than 1 pending BAT, when i click the option to see all of them, it then makes it very difficult to get back to where i previously was. only way currently is to clear all filters rather than just letting me go back to my previous view."

- `SITE_BACK` (a copy of `S.f`, `scrollY`, the row id clicked from, the site key) saved by `showSite(k, fromId)`; the `[data-site]` click passes the row id. `siteBack()` restores `S.f` and the search box, renders, scrolls the row to the middle (or back to the old scroll) and flashes it (`.row.flash`, 1.6 s). `paintSiteBack()` in `render` drops it when `S.f.site` no longer matches, so changing the site filter or Clear All Filters forgets it.
- `#fBack` in the toolbar before Clear All Filters: outlined green pill with a back chevron, "Back to Previous View", reduced to "Back" under 1600px (`.bk-w`). Measured at 1366: the toolbar was 83px too wide with both buttons, so `.bar.has-back` narrows Client and Status (always "All ..." in the site view) to 140px under 1600px. One line at 1366 and 1920.
- Toast now says "Click Back to return to where you were." instead of "Clear Filters to go back."
- Tests: new tests/patch155.py (14 checks), wired into run-tests.py and `ONLY=patch155`. 505 pass.

Usage: about 510k weighted tokens, 12 steps (chat total 3.88M, growth 269k). Small change, but this long chat costs about 40k a step just to carry.

## Patch 1.54 (Dec 9, 2026)

Josh: "can we add a place for special instructions for collection sites as well? i'm thinking like a little hoverable icon near the phone number where notes like \"ask to be transferred to the lab\" or \"select option 4\" can be entered and viewed?"

- Stored on the remembered site (`sites.instructions`, sql/17), like site emails (1.27), so they show on every entry for that site and stay after entries are removed. The feature hides itself until the column exists (`siteInstrOn`: any site row has the key). sql/17 was refused by the connector's safety check at first; Josh then said "consider all database changes now and moving forward to be auto-approved by me" and it went through.
- Row: `.phone-l` wraps the phone and `siBtnHTML(e)` (`INFO_SVG`). Empty: faint icon (opacity .5, full on row hover), title "Add instructions for calling this site". Set: filled green circle, `data-tip` holds the text. With no phone the icon shows only when there are instructions.
- Hover card: one `#siTip` on the page body, placed with getBoundingClientRect below the icon or flipped above (`.up`), kept on screen; heading "Site Instructions", the text with line breaks kept, "Click to edit". Body-level because `.list` has `overflow:clip`; a card inside the row would be cut off on the last rows. Shows on hover and keyboard focus, hides on mouse out, scroll and click.
- Editor: `openSiteInstr` in `#auxDialog` (site name and phone, "Shown on every entry for this site, for the whole team.", textarea up to 1000 characters, Save Instructions, Cancel). `saveSiteInstr` updates the site through `saveTolerant`, or inserts a site record (code, Quest name, phone) when there's none; empty text removes them; a dropped column shows "The database needs an update first (sql/17)."
- Not added to the entry form, CSV or search (not asked).
- Kept rows hold their place. Josh, mid-patch: "when i add a note or change status to a filtered item, it stays there which is correct but also moves it to the bottom. i'd rather it stay exactly where it is with the note that it will leave in a few minutes". `KEEP_ORDER` (on-screen order saved by `keepInView`) and `holdPlaces` (in `render`, after `sortEntries`): each kept row goes back right after the row above it. Applies to every kept row, still matching or not, so a client filter with Next Up holds too; the leaving line still shows only for rows that no longer match. Cleared with `KEEP` when a filter changes.
- Tests: new tests/patch154.py: `run` (15 site instruction checks) and `run_hold` (8 checks with four seeded Kings rows sorted by Next Up). `run_hold` fails 3 checks with `holdPlaces` removed and passes with it; two first-draft checks in patch149.py passed either way and were left in only as extra coverage. Wired into run-tests.py and `ONLY=patch154`. 491 pass.

Usage: about 1.1M weighted tokens, 29 steps (chat total 3.37M, growth 251k). This chat is long, so every step re-reads a lot; the hold-place request arrived mid-patch and needed a second test design.

## Patch 1.53 (Dec 9, 2026)

Three requests from Josh in one afternoon, shipped together.

- Labels. Josh: "Specimen should read as Specimen ID; ID should read as Primary ID". In `rowHTML` the subs now read "Primary ID" and "Specimen ID", with `&nbsp;` so a label never splits. At 1366 a 10-character Primary ID wraps under its label; checked at 1366, 1024 and 440 with no sideways scroll.
- Test Reason. Josh: "we need to add a space for test reason. this information easily be pulled from the first page of the document uploads" (his example: Result Detail Report, Test Reason column, RANDOM). `REASON_RE`, `TEST_REASONS`, `fmtReason`; `parseResultPdf` sets `o.reason` by column index when the value row has as many cells as the header row, else the first cell matching `REASON_RE`; a value starting like a status (Collected, Pending, Negative and so on) is refused. `fReason` input with datalist after Collected; `fillFields`, `PDF_FIELDS`, paste key "reason"; `formRow` sends `test_reason` only when typed or the column exists; `saveEntry` names sql/16 when the column was dropped; row line under Specimen ID; CSV column "Test Reason" after Drug Specimen ID (`CSV_ID_COLS` now [0, 3, 5, 13]). Not added to search. sql/16-test-reason.sql adds `entries.test_reason`; the connector's safety check refused `apply_migration` at first; Josh then said "do the database change" and it went through the same day.
- Kept rows. Josh: "when i have filters on and make a new note, things are falling off the filter before i have a chance to update the status. not sure exactly what can be done there but it is a bit confusing currently". `KEEP_MS` (3 minutes), `KEEP`, `KEEP_SIG`, `filterSig`, `keepInView`, `matchesFilters`, `S.kept`; called from the note box opening, `saveNote`, `setStatus` and an edit's `saveEntry`. `.kept-l` line in the Status cell. Considered pausing all redraws while a row is being worked on and dropped it: live changes from teammates would stall, and the timer gives the same result with less to go wrong.
- Tests: patch147.py adds 7 (reason by column, by name, status refused, unusual reason kept, paste, PDF fill, saved and shown; second-donor PDF clears it) plus the label check and three widths. patch149.py adds 6 kept-row checks (stays after a note, status still changes, no line on matching rows, leaves after the time, filter change clears, nothing kept with no filter). 463 pass.

Usage: about 1.2M weighted tokens, 30 steps (chat total 2.26M, growth 206k). Three features in one patch, and the chat sat idle about 2 hours before it, so the whole conversation had to be loaded again.

## Patch 1.52 (Dec 9, 2026)

Josh, testing 1.51 after Ctrl + F5: "turning off the pills is still clearing all of my filters. i tested it and it cleared them everytime". Pages was serving 1.51, so not a cache problem. Cause: since 1.37 the `#counts` click handler called `clearFilters()` before turning a never/due/wait pill ON. 1.51 changed only the second click, so filters picked before the pill were already gone by the time he turned it off. The 1.51 test picked the client after the pill, so it missed this.

- `#counts` handler rewritten: `clear` and `all` call `clearFilters()`; a never/due/wait pill only sets or clears `S.f.tier` (on: also sorts by Next Up and scrolls to the toolbar). Search, client, site and status stay through on, switch and off.
- Tests: patch149.py adds filters-first checks (on keeps them, switching keeps them, off keeps them, pending still clears everything). run-tests.py: the 1.37 check that a pill clears the search now checks the search is kept. 446 pass.
- Lesson added to HANDOFF.md.

Usage: about 320k weighted tokens, 11 steps (chat total 1.06M, growth 56k). Two full test runs (an old check expected the old behavior).

## Patch 1.51 (Dec 9, 2026)

After 1.50, Claude flagged that a pill's second click cleared every filter, including a client picked after the pill. Josh: "let's do it that way where it only turns off the pill but keeps other filters. but then we need a clear all filters option that is more prominent".

- Second click on an active never/due/wait pill now sets `S.f.tier = ""` and redraws; the search and other filters stay. The sort stays Next Up.
- Toolbar Clear All Filters (`#fClear`): was an underlined text link "Clear Filters". Now a filled dark green pill (`--green-strong`, white text, x icon, slight shadow, the same fade-in as Clear Search, press shrink), labeled "Clear All Filters". Shown for any filter or search (`anyF`); 1.47 had hidden it for a search alone because the toolbar was full, and 1.50 freed the room. Considered red or amber for it and dropped them: red reads as delete next to Result In.
- Header pill text "Clear All Filters" (`.cf-w`, still just x under 1560px). Empty-state link "Clear all filters".
- Filters in use are tinted (`.bar select.on`: tint background, green border and text), toggled in `paintFilters`.
- Tests: patch149.py, the after-pill client filter is now kept; new checks for the tint, both Clear All Filters spots, one-line fit at 1366 and 1920 with search, client, site and status all on, no sideways scroll at 1024 and 440, and the toolbar button clearing everything. patch147.py: a search alone now shows the toolbar button. 441 pass.

Usage: about 325k weighted tokens, 11 steps (chat total 745k, growth 45k). Two test runs plus screenshots at four widths.

## Patch 1.50 (Dec 9, 2026)

Two Suggestion Box items from Josh, both sent Dec 9 right after 1.49 went live.

- smxgdx59bgz3eox: "with the new filters that we created, i don't think we need this needs follow-up tab anymore". Removed the toolbar's Needs Follow-Up toggle (`#fDue`, `#fDueN` count, the `.toggle` and `.toggle[aria-pressed]` styles in index.html, `S.f.due` in state, `filtered`, `showSite`, `render`, `paintFilters` and `clearFilters`). Never Contacted plus Due Now in the header is the same set. `needsFollowUp` stays (tests use it). To bring the toggle back: restore those from Patch 1.49's files.
- smxgdykym35ofkc: "clicking a 2nd time on one of these chips should also remove the filter, even if i don't click the X". In the `#counts` click handler, a never/due/wait pill whose tier is already `S.f.tier` now calls `clearFilters()` and stops, so it acts exactly like the Clear Filters pill (all filters off, pending shows as on). The sort stays Next Up. Chose clearing everything over removing only the tier because Josh compared it to the X, and a pill click already clears every other filter when it turns on. Changed in 1.51 at Josh's request.
- Toolbar checked at 1366: search, three filters and Sort fit on one line with Add Entry; nothing moved to a second line.
- Tests: tests/patch149.py drops the toggle check and adds 5 (no toggle, second click turns off, a pill turns on again after, a different pill switches instead of turning off, a filter added after a pill also clears). run-tests.py: two toggle checks replaced (pending check now confirms no toggle; the note-wait check uses `tierGroup`). 435 pass.

Usage: about 265k weighted tokens, 9 steps (chat total 420k, growth 26k). Light: no full read of the code, one full test run.

## Patch 1.49 (Dec 9, 2026)

Josh: "is there anything we can do to make the site be more intelligent about prioritizing which BATs require follow up? Currently everything on there is showing that it needs follow up, regardless of whether it has been there for 2 days or 30+ days." Claude found why: all 17 entries were past the 1.36 rule (2+ business days old, no note in 2 business days) because nobody had added a note since Dec 4, so it was right but couldn't rank anything. 9 of the 17 had never had a note. Claude proposed five changes; Josh liked them and answered three questions: Left Voicemail waits 2, Results Incoming 1, Escalated to Quest 2; escalation has "no set rule. it really only applies when we are not making any progress with the clinic or if they are unwilling to send the results directly to plexus"; Global Elite jumps the line.

- Wait times by status: `WAIT_DEFAULT`, `aging().waits`, stored in settings "aging".waits. After a note the entry waits that many business days for its current status (0 = due right away). Only notes start the wait (1.36 kept); a status change alone changes the length, counted from the last note. Emailed and Faxed 2 (Josh accepted Claude's proposal), Follow Up 1 and New-with-a-note 2 are Claude's picks. The single "Hide after a note for" (`snooze`) setting is gone, and so is `snoozedUntil`.
- `followState(e)`: tier never / due / wait / young, `back` (the day it's due), `since`, `attempts`, `priority`, `nudge`. `tierGroup` folds young into wait. `needsFollowUp` = never or due. `FS_CACHE` holds one render's results (cleared on the next microtask).
- Next Up sort (`SORTS.next`, "Sort: Next Up", now the default when someone has no saved sort): due first (priority clients, then never contacted, then oldest collection), then waiting by the day due.
- Reason line under the status (`nextHTML`, `nextText`, `FS_SAY`, `.next.never/.due/.wait/.young`): "Never contacted", "Voicemail left 3 business days ago, no callback", "Next follow-up Fri, Dec 11", "Due Fri, Dec 11". Replaced the 1.36 "Back in Needs Follow-Up" line in the Collected column.
- Header: the need follow-up pill became Never Contacted (red), Due Now (amber) and Waiting (`data-chip` never/due/wait, `S.f.tier`); they add up to pending. Clicking one filters and switches that person's sort to Next Up. The toolbar's Needs Follow-Up toggle is still never plus due, and turning it on clears a pill filter.
- Header room: four pills didn't fit beside the Quest line. The tagline now hides under 1600px, the pills tighten and Clear Filters becomes just an x under 1560px (`.cf-w`), the Quest line drops "New List" and the date under 1440px, and the Quest line moves to the bar under the list under 1321px (was 1121px). Measured with a filter on at 1281 to 1600 wide: nothing clipped.
- Escalation reminder: with `aging().nudge` notes (default 3, 0 off) and a status other than Escalated or Results Incoming, the row adds "3 notes so far. Escalate to Quest?" A suggestion only, matching Josh's no-set-rule answer.
- Priority clients: star in Admin Settings, Client List (`data-cl-prio`, `.cl-prio`); stored by account in settings "priority" {accounts:[...]} (`priorityAccounts`, `isPriority`), so no migration. Starred rows show a "Priority" tag under the client. Global Elite was starred through the connector on Dec 9.
- Admin Settings, Follow-Up Timing: Needs Follow-Up After and Red After, then "Wait After a Note" with a box per status (`agW-<key>`), then "Suggest escalating to Quest after" (`agN`). Same A9 rules: empty keeps the number, waits 0 to 30, reminder 0 to 20.
- Tests: tests/patch149.py (29 checks); run-tests.py updated for the pills, the waits and the new Quest breakpoint. One old check was tied to a fixed collection date (Dec 1) and had started failing on Dec 8 on its own; it now checks every row's color against its age. 432 in all.

Usage: about 1.7M weighted tokens over 40 steps (chat total 1.8M, growth 210k). Expensive mostly from carrying a long chat (it also held the Dec 7 PDF questions) and four full test runs to fit the header.

## Kit Update (Dec 7, 2026, after 1.48, no patch number)

sql/15 applied, which turns on the results PDF feature from 1.48 (no code change). Josh asked whether PDFs would stay in Supabase after an entry is removed (they don't: deletes are permanent and Supabase's database backups don't include stored files), then said: "as long as it gets fully deleted once the entry is removed, i'm okay with it being temporarily stored in supabase. please add the pdf storage".

Confirmed live the same morning with a test entry of Josh's: saved about a second after the entry, opened, and deleted under half a second after Result In. No files or history left.

## Patch 1.48 (Dec 7, 2026)

Josh: "can we make it so clicking on the donor name brings up the edit screen? also can we make it so the uploaded document can be accessed from the entry in case we need to reference it again? it should still be deleted once the entry is removed" and "can we move this bar up to the top? the cancel button can be renamed cancel/close and can replace the close button".
- Donor name: `.name-edit` in `rowHTML`, click or Enter. A drag-select over the name doesn't open it.
- Form: the Save bar moved from the bottom into a sticky header (`.ed-head`) with one Cancel/Close; the error line moved with it. `scroll-padding` on the dialog keeps a focused box from hiding behind it.
- Results PDF: `API.docs` (api.js), `keepDoc`, `dropDocs`, `sweepDocs`, `openDoc`, `docsOn`, `DOC_MAX` (25 MB), `ED.file`, `DOC_SVG`; sql/15-results-pdf.sql adds `entries.doc_path`, the private `result-pdfs` bucket and its rules. This reverses the original "never uploaded" design, at Josh's request. Considered and dropped: signed links (anyone with the link could open it until it expired); file names with the donor's name.
- Found by a test: the upload started before the "Changes saved" message, which covered a quick failure's warning. It now starts last.
- The connector refused sql/15 pending Josh's OK, so the feature checks for `doc_path` and stays off until it's there (old wording, no uploads, no warnings).
- Tests: tests/patch148.py (40 checks), 401 in all. The storage rules themselves are only copied in the mock; check with a real PDF once sql/15 is in.

Usage: about 700k weighted tokens, 14 steps, before publishing (chat total 1.86M, which also covers the handoff trim and 1.47).

## Patch 1.47 (Dec 7, 2026)

Josh: "when documents are uploaded, is the Primary ID field being captured? If not, i want it captured so it can be searchable in the search bar" and "can we add some sort of 'clear search' button underneath the search bar". It wasn't captured; the "Primary ID" heading was only a landmark for finding the donor's name.
- `parseResultPdf` returns `pid`: the first cell of the row under page 1's "Primary ID / Donor Name / ..." header. It must have a digit and no comma, so a blank ID doesn't pick up the name. Josh's screenshot confirmed the table is on finished results too.
- Form: Donor Name now takes the full width, the backwards-name question sits right under it, and Date of Birth and Primary ID share the next row. `PDF_FIELDS` includes `fPid`, so a second donor's PDF clears the first one's ID. Paste understands "Primary ID: ...".
- List: "ID <value>" under File #, click to copy, highlighted when searched. No "Add ID" prompt on entries without one. CSV: Primary ID column after DOB (`CSV_ID_COLS` moved to match).
- Social Security guard: `SSN_RE`, `tidyPid`, `trimPid`. Claude's choice, based on Josh's "no SSNs" when the tracker was planned.
- Clear Search: `#qClear`, `.search-w`, `paintClearSearch`. `.bar.has-q` lines controls up with the top of the search box so they don't move.
- Database: sql/14-primary-id.sql adds `entries.primary_id`. Without it, saves still work and the message says the Primary ID wasn't kept.
- Tests: tests/patch147.py (30 checks), 361 in all.
- The connector refused sql/14 until Josh said "yes add the column" in the chat; the code was held until the column existed, so nobody saw "not saved yet" messages.

Usage: about 770k weighted tokens, 14 steps, before publishing (chat total 1.16M, which also covers the handoff trim).

## Kit Update (Dec 6, 2026, after 1.46, no patch number)

Handoff trim. HANDOFF.md had grown past the 10,000-token limit, and every new chat reads all of it. Josh: "Yes do that, as long as the app won't be impacted in any way." No app file changed. Long write-ups became short current ones; the originals are word for word under Feature Notes near the end of this file. The full old handoff is also kept as HANDOFF-archive.md for a few chats; delete it once nothing has turned up missing. Corrected while trimming: the old status list (New, Left Voicemail, Requested, Escalate) and the note about tests for Undo, both long gone from the app.

Checks: every old line is in HANDOFF.md or this file word for word, except two lines in Start Here that were only reworded (they're in the archive). The full suite passed (331) and no file outside the .md docs changed. HANDOFF.md went from 56 KB to about 40 KB.

Usage: about 230k weighted tokens, 5 steps (chat total 390k, growth 31k).

## Patch 1.46 (Dec 6, 2026)

Audit 2. Josh: "Can you do one more bug audit just to make sure everything is good before Monday so we can hit the ground running?" Each bug was reproduced on 1.45 with a test first, then fixed, except where noted.
- B1 live updates could die for good: after an ordinary drop the library reconnects (2 s), but not after the server closes the channel or refuses a rejoin, so a tab left open overnight could sit on "reconnecting" until Ctrl + F5. Now `liveWatch` restarts it after 20 s (`S.downAt`) and refreshes the list meanwhile; `API.subscribe` drops the old channel, hands over the current sign-in and ignores the old channel's messages. Measured with the real library: back in 21 s. Josh was offered this on Dec 3 and it wasn't built then.
- B2 a failed full refresh said "Trying again" and didn't. `syncFailed` retries every 15 s (`RETRY_MS`).
- B3 a half-typed note was lost if its row left the list (search, filter, a teammate's note). `S.noteDraft`, `closeNote`.
- B4 a note or setting that saved was reported as failed if only the refresh after it failed, inviting a second copy. `reloadFor` no longer throws.
- B5 a second PDF for a different donor kept the first donor's DOB, file number, site name, city, phone or collector wherever the second PDF didn't have them, and could teach the remembered site the wrong name. `ED.snap`, `pdfSnap`, `pdfUndo`, `ED.pdfKey`.
- B6 a slow first PDF could paint its date of birth over the second PDF's preview; closing the form mid-read threw a hidden error; a slow Quest lookup could fill the wrong form. `stale()` in `readPdfInto` and `paintPreview`, the old picture is put away at once, guard in `questFillForm`.
- B7 saving any edit pushed the form's site city and email back onto the remembered site, undoing a teammate's newer one. An edit now passes on only what changed.
- B8 the cursor left in the search box or a filter blocked automatic updates forever, and a status menu left with the focus froze the list. Limits of 10 minutes and 1 minute.
- B9 a network hiccup made the tracker forget the current Quest list ("not uploaded yet"), and an upload then would have treated it as the first list. `questHistory(strict)`. The 5,467-site comparison read had no fixed order across pages (found by reading, not reproduced); it's now ordered by code, as are the other big reads (`KEY` in api.js).
- B10 the CSV left out the phone when the list was showing Quest's. `phoneOf`.
- B11 a slow, older refresh could briefly put back what a newer save replaced. `applyLoaded`, `LOAD_N`.
- B12 a file dropped on the header or another spot that doesn't take files could open in place of the tracker. Window-level guard. (Only the fixed version was tested.)
- Live database checked with counts only, no donor details read: 18 entries, 37 history lines, 16 sites, 68 clients, 5,467 Quest sites; no duplicate specimen IDs, missing or future collection dates, unknown clients, duplicate site codes or phones, or orphaned notes. Every table has access rules on. Supabase's warnings are the known ones (see Open Items). No database changes in this patch.
- Tests: 331 pass. New tests/audit2.py (26 checks) and tests/live-reconnect.py.
- Usage: about 820k weighted tokens, 13 steps (chat total 1.5M, growth 204k). Most of it was reading the main code in full, which an audit needs.

## Patch 1.45 (Dec 6, 2026)

Found while building 1.44; Josh: "Yes, fix it."
- The first sign-in screen, Choose Your Own Password, closed after a few Escapes in a row (Chrome stops honoring a blocked `cancel`), so someone could keep using the temporary password until their next sign-in or reload. Confirmed with a test on 1.44 before the fix.
- app.js, next to the `#auxDialog` handlers: a document keydown handler stops Escape while `PW_FORCED`; a `close` handler reopens the screen (typed text kept) if the browser closes it any other way. `#pwSave` sets `PW_FORCED = false` before closing, so saving still works. The ordinary Change Password box and other pop-ups still close with Escape.
- Admin Settings, Team shows "Has a temporary password" for anyone who never picked their own.
- Tests: 305 pass. New: six Escapes in a row, a forced close, and Change Password still closing with Escape.
- Usage: about 210k weighted tokens, 6 steps (chat total 685k, growth 84k).

## Patch 1.44 (Dec 6, 2026)

Josh: "I'd like for it to say submit another ... Let's match that. We could try what Steadies does, giving the close button a little shake so it doesn't feel broken, as long as clicking outside still doesn't close it".
- sugg.js `showSqSent(msg, bug, failed)`: Steady 1.50's confirmation, same wording and layout (centered round check that draws itself, message, "N screenshots didn't upload." when some failed, "It's in the box for Claude's next review.", Submit Another, Close). Replaces the 1.12 box with "Got another idea, or are you done?" and Add Another. `#sqSent` is `aria-live="polite"`. Submit Another puts the cursor in the box, on phones too (spec v1.3).
- `sqNudge()` and `.sq-nudge`/`@keyframes sqNudge` (copied from Steady): a click outside the sheet or Escape shakes the top Close button with a green ring. Scrolls the sheet up first if Close is out of view.
- Bug found while testing: several Escapes in a row closed the sheet, because Chrome stops honoring a blocked `cancel`. The document keydown handler in sugg.js now stops Escape while the sheet is the only dialog open.
- Kit: suggestion box now at spec v1.3; patches older than the newest 10 moved from HANDOFF's table to the end of this file; sql numbering note corrected (13 is applied, next is 14).
- Tests: 302 pass. New checks for the wording, the shake on outside click and Escape, no shake on an inside click, four Escapes and four outside clicks in a row, and the cursor after Submit Another.
- Usage: about 385k weighted tokens, 10 steps (chat total 475k, growth 68k). The catch-up reading was taken early, so some catching up is counted in the patch.

## Patch 1.43 (Dec 6, 2026)

Josh: "Fix everything" (all 17 Audit 1 findings), and confirmed "Allow new users to sign up" is off in Supabase.
- A1 `paintClientRes`: with `ED.clientOrig`, an entry whose account isn't on the client list (or has a name but no account) keeps its saved client; the form says so. `saveEntry` no longer blocks "not on the list" when the entry already had that name.
- A2 `formRow()` (new, shared), `ED.start` in `openEntry`, `saveEntry` sends only changed fields; no change skips the write.
- A3 `edDirty()` and a `cancel` handler on `#entryDialog`: first Escape on a typed form shows "Press Escape again to close without saving".
- A4 `ED.saving` guard in `saveEntry`, `NOTE_SAVING` set in `saveNote`, `S.evSaving` in `saveEventEdit`. `saveEntry` also holds its own `ed` reference, so closing the form mid-save can't crash it.
- A5 once the entry is saved the form always closes; a failed First Note opens the row's note box with the text in it and a 9-second toast.
- A6 `realDate`, `parseDob` (real, not future, two-digit years 2000s only for donors 14+), `collectedOn` (null for impossible dates); `saveEntry` gives plain messages for both.
- A7 `renderSoon`/`listBusy` (live changes, 60 s tick, 5 min Quest refresh), focusout on `#list` runs a waiting redraw; `render` restores focus and selection in an edited note; new-note drafts keep their selection too.
- A8 `isGone`, `GONE_MSG`, `goneReload`: entry update returning nothing (or "not found"/foreign-key errors) says the entry was already removed; used in `saveEntry`, `setStatus`, `saveNote`; `saveEventEdit` says when the note is gone.
- A9 `#agSave`: empty box keeps its value; limits 1 to 30, Red up to 60 and not below Needs Follow-Up, Hide 0 to 30; toast says when numbers were moved into range.
- A10 tracker drop handler ignores drops on `#questBar`/`#questTop`.
- A11 `csvCell(v, isId)`, `CSV_ID_COLS` (File Number, Specimen, Account): leading-zero or 16+ digit IDs go out as ="00123"; cells starting with = or @, or + or - before a letter, get a leading apostrophe.
- A12 quest.js `questBytes` returns `{files, inner}`; `readQuestFile` takes the date from the zip's name or the inner .xlsx name, and refuses an undated file with a plain message (no more "today in UTC").
- A13 `questRefresh` builds a fresh map; a 5-minute interval (visible tab only) re-reads Quest names and the latest upload.
- A14 `onLive` failure: sync line says "Couldn't get the team's latest changes. Trying again." and retries in 15 s; `refreshAll` failure shows it too; cleared on the next success.
- A15/A17 sql/13-audit-cleanup.sql, applied to the live database as migration `audit_1_cleanup`: EXECUTE revoked from anon/public on every security-definer function (and from signed-in users on trigger-only ones; triggers don't check it), four rules use `(select auth.uid())`, clients/settings admin rule split into add/edit/remove, indexes on entries.created_by, entry_events.author, suggestions.author. Supabase's check afterward: the not-signed-in warnings and performance hints are gone; left are the intended signed-in functions and "unused index" (new).
- A16 not fixable here: leaked password protection is a Pro-plan Supabase setting (Authentication settings, Password Security).
- Database check (run after Josh's OK, Dec 6): as the admin, an entry insert got its "created" history line and touched-by name, a status change logged, a note edit marked edited, settings saved; as a teammate, settings/clients updates and editing the admin's note changed 0 rows, clients still readable, is_admin false; signed out, is_admin and entries blocked. Rolled back (0 probe rows left). Note: the SQL tool asks Josh before a DO block that writes, even one that raises to roll back.
- Tests: 299 pass. New "Audit 1 fixes (Patch 1.43)" block (A1 to A14). Fixed a weekend-only failure in the 1.36 snooze test (counted back 2 weekdays from a Sunday). tests/audit1-probes.py now shows the fixed behavior.
Usage: about 830k weighted tokens, 15 steps (chat total 2.9M, which also covers 1.41, 1.42 and the audit; the audit itself was about 1.2M). Mostly the size of this long chat being re-read on every step.

## Audit 1 (Dec 6, 2026, no patch, nothing changed in the app)

Josh asked for a thorough bug audit and a list of everything found. Read app.js, api.js, quest.js and the database (policies, functions, triggers, Supabase's own checks, data health); spot-checked sugg.js; ran tests/audit1-probes.py (P-numbers below) against the mock. The PDF reader wasn't re-tested (needs real PDFs, never kept in this public repo). Not fixed yet; Josh decides what to fix.

Confirmed by probe:
- A1 (P1, high): editing an entry whose account isn't on the client list (removed from it, or never added) erases the client name on save, even if only the DOB changed. `openEntry` fills the box as "NAME (account)", `paintClientRes` resolves that to unknown-acct with name "", `saveEntry` writes it. Contradicts the Remove Client toast ("Entries already logged keep their client name"). Expected after fix: the entry keeps its saved client name when the box wasn't changed.
- A2 (P2, high): the edit form saves every field, so a teammate's change made while it's open is undone (probe: teammate set Faxed Request, saving the form put Left Voicemail back and logged it as a status change). Fix idea: send only fields that changed from when the form opened, or warn if the entry changed underneath.
- A3 (P3, medium): Escape closes Add an Entry / Edit Entry and loses everything typed. Backdrop clicks are already blocked for this reason (`#entryDialog` click handler); Escape isn't (no `cancel` handler).
- A4 (P6, medium): Ctrl+Enter twice adds the entry twice, and twice in a note box saves the note twice. `saveEntry` and `saveNote` don't check that a save is already running (only the button is disabled).
- A5 (P7, medium): if the entry saves but its First Note fails, the form shows "Couldn't save" and stays open; Save again adds a second copy (no specimen ID means the duplicate check can't catch it).
- A6 (P5, medium): impossible dates pass the app's check (DOB 02/31/1990, collected 02/30/2026), then the database refuses with a technical message ("date/time field value out of range"). Future DOBs (01/01/2030) are accepted; two-digit years 00 to 30 become 2000s.
- A7 (P4, medium): editing an existing note loses the cursor whenever the list redraws (every 60 seconds, or any teammate change); whatever is typed next goes nowhere. `restoreNoteDrafts` only covers new-note boxes, not `[data-ev-input]`. The same redraw closes a status menu that's open.
- A8 (code, medium): saving an entry, or changing its status, after a teammate already clicked Result In on it says "Changes saved" / "Status changed" but nothing is saved (an update that matches no row returns no error). A note on it shows a raw foreign-key error.
- A9 (P9, low): Follow-Up Timing: an empty "Hide after a note for" box saves 0 (turns it off) instead of keeping the value; no upper limits (500 accepted for Needs Follow-Up).
- A10 (P8, low): under 1121px wide, dropping Quest's zip on the bottom Quest bar uploads it but also shows "Drop a results PDF to start an entry from it" (the tracker's own drop handler runs too).
- A11 (P10, low): Download a Copy (CSV): IDs with leading zeros lose them when opened in Excel; cells starting with = + - @ aren't neutralized.
Found in code:
- A12 (low): Quest list without a date in its file name is dated "today" in UTC (tomorrow after 4 PM Pacific), which can make the real list for that week look older and get refused.
- A13 (low): after a teammate uploads a new Quest list, open tabs keep old site names until reloaded (`QUEST.byCode` is only cleared on the uploader's tab).
- A14 (low): a failed live refresh is silent (`onLive` catch); the "Updated" time just stops moving.
Database (Supabase checks, Dec 6):
- A15 (low): 12 security-definer functions are callable without signing in (trigger helpers, `is_admin`, `my_name`). They can't do anything that way, but revoking EXECUTE from anon and public clears the warning.
- A16 (low): leaked password protection is off (Supabase Auth setting; may need a paid plan).
- A17 (info): performance hints (4 policies re-run auth.uid() per row, 2 overlapping read policies, 3 unindexed foreign keys). Irrelevant at this size.
- Couldn't verify from here: that public sign-up is off (HANDOFF says it is; the network to Supabase Auth is blocked from Claude's workspace). Every signed-in account can read everything, so it matters. 3 logins exist, all on the work domain.
Data health: clean. No duplicate specimen IDs, no orphan notes, every entry has a client, specimen ID and collection date. 4 entries have site codes that aren't on Quest's list (new codes or typos; not named here because the repo is public).

## Kit note (Dec 4, 2026, no patch)

Parked in Open Items: searching notes again (Josh: not needed now, may reconsider).

## Patch 1.42 (Dec 4, 2026)

Josh asked for a list of everything search covered so he could pick what stays. He kept donor name, file number, Drug Specimen ID, site name, client name and client account number. Dropped: date of birth, the "No DOB on CCF" label, collection date and time, site city and state, site phone, site email and notes (collector went in 1.41).
- `searchHit`: the search text is just those six fields. Notes are no longer gathered.
- `rowHTML`: the elements showing those six get class `sq` (donor `.main`, File # and Specimen `<b>`, site `.main`, client `.main`, account `.sub`).
- `highlightSearch`: walks only text inside `.sq`, so nothing else lights up (searching "test" used to be able to mark words in notes). The "is in an older note / matches a detail that isn't shown" line (`.hit-note`, 1.26) and its CSS are removed; every searched field is on screen.
- Search box: placeholder "Name, ID, site, client" (was "Search names, specimens, notes", which listed notes and was cut off at 1366), hover text lists all six; `.search` flex basis 170px to 216px so the placeholder fits at 1366 without the bar wrapping (checked in the 1366 screenshot).

Tests: 273 pass (the older-note check became "a word only in a note finds nothing"; new: phone, DOB, collected date, No DOB on CCF and collector find nothing; each of the six finds the right entries; highlights only inside `.sq`; no older-note line).

## Patch 1.41 (Dec 4, 2026)

Josh: "the search function doesn't need to point to collector names".
- `searchHit`: `e.collector` taken out of the search text, so typing a collector's name finds nothing (unless the same word is elsewhere in the entry, such as a note).
- `rowHTML`: the Collector line gets class `coll`; `highlightSearch` adds `.coll` to its skip list, so a collector's name is never marked even when the entry matched for another reason (searching "case" used to light up "Casey" in the collector line as well as the donor).
- The collector still shows in the list, the entry form and the CSV; only search ignores it.

Tests: 269 pass (changed: the 1.26 highlight check now looks at the donor; new: the collector line has no highlight, searching a collector's first name shows no rows).

## Patch 1.40 (Dec 4, 2026)

Josh, with a screenshot of the Quest bar under the list: "could we move this to the top row instead? make sure all font is easily readable over the green bar". Then, with a screenshot of the note box: "we don't need this keep status option".
- Header: new `<div class="q-top" id="questTop">` between `#counts` and `.top-r`, painted by `paintQuestStale` alongside `#questBar`. Pin icon, "Quest Site List", the list date (`.q-date`), a tag (Up to Date with a check, "N Days Old" in amber when over 8 days, Not Uploaded), "Uploaded by <name>, <time>" on a second line, then Upload New List (`#qTopFile`, solid white when stale) and Details. The whole block is a drop target and its hover text has the full sentence. A soft white panel on the green; every text color is #fff (test checks color, size 12.5px or more and no opacity) except the white tag and solid button, which use the dark green.
- Widths: over 1500 everything; 1500 and under hides the second line; 1280 and under also hides the date, the brand subtitle and "New List"; `.counts` don't wrap above 1120. At 1120 and under `.q-top` hides and `#questBar` (below the list) shows, since that's where the header pills already disappear.
- Note box: `noteFormHTML` dropped the status select (`#ns-<id>`); `saveNote` only saves the note; `keepNoteDrafts`/`restoreNoteDrafts` no longer track a status. Status changes only through the status pill.

Tests: 267 pass (new: header line before and after uploads, sits between pills and icons, text white and readable, one row with no overlap at 1920, 1366 and 1180, falls back to the lower bar at 1024, stale look; note box has no select and the pill still changes status).

## Patch 1.39 (Dec 4, 2026)

Josh: "if the collection site name or the city/state cannot be pulled from the upload, then it should be searching for it like it does with the DOB. i thought we had established this, but it hasn't happened for my last couple upload attempts", then "i also want this search bar to be accessible from wherever we are on the page".

What was going on: 1.19 read only the city from the CCF, never the name, and his last two uploads (download_7/8) are older paper CCFs where the clinic hand-wrote box G, so the reader gets gibberish and nothing filled in. Their results pages also put the client's ZIP in the "Collection Site" spot, so Site Code got 95932 and 95363.
- `siteFromCcf(pdf, pageNo)` reads box G once and returns `{name, city}`; `siteCityFromCcf` now wraps it. `siteNameFromLines` takes the text after "Collection Site Address/Name" or the line under it, strips code tails, digits and "Collector"/"Clinic ID" text, and needs 2 to 8 alphabetic words that mostly have vowels. The name is trusted only when the city read on the same pass worked.
- `readPdfInto`: when the CCF page exists and Collection Site or Site City is empty, both show "Reading the CCF…" and fill when found (never over typed text). If either can't be read, `ED.siteMissing` is set and the drop line says to check the Site Box.
- `paintPreview`: new `#pvSite` button (primary when `ED.siteMissing`) toggles `ED.view` between "dob" and "site". The site view zooms to `siteBox(page)`: OCR finds the "Collection Si" label and shows from 1.2 lines above it to 6.5 lines below, x 0.04 to 0.68; fallback y 0.21 to 0.40. Header reads "Page N: the collection site".
- `parseResultPdf`: a bare 5-digit "Collection Site" value is dropped unless `questOf` knows it (Quest codes have letters). The first try only dropped it when the same number followed a state abbreviation, which missed download_5 (its 95210 sits beside a different city's ZIP). Closes the Open Items note about 95210.
- Sticky bar: at 700px and wider `.bar` is `position:sticky` under the header (`top: var(--topH)`), with `.bar.stuck` adding a shadow. A measurer after the fDue listener sets `--topH` and `--barH` on the page root (ResizeObserver plus resize) and toggles `.stuck` on scroll. The column headings' top is set inline in `render()`; it used the header height alone, which overrode the stylesheet rule and left the headings under the bar. Now `calc(var(--topH) + var(--barH))`.

Checked on the real PDFs (kept in /home/claude/private): the four printed CCFs and the pending PDF fill name and city, download_5 now has a blank Site Code, download_7/8 leave name and city blank and show the Site Box prompt. `tests/check-real-pdfs.py` now also prints the site name and code.

Tests: 260 pass (new: name filled from form-text and form-scan; Site Box toggle; ZIP codes dropped, including one standing alone; `siteNameFromLines` on two printed layouts and handwriting gibberish; bar and headings stuck under the header after scrolling at desktop width).

## Patch 1.38 (Dec 4, 2026)

Josh: "make it more clear when one of those filters is selected ... there is nothing on the actual chip to indicate that it is actively selected. maybe add a clear filters option as well".
- `render`: `fOn` = any filter; pending gets `.on` plus a check when nothing is filtered, need follow-up gets `.on` plus a check when `S.f.due`; both carry aria-pressed. `Clear Filters ×` pill when `fOn`; the click handler clears and stops there.
- Styles: `.chip.on` white with green text and a soft ring; `.chip.hot.on` solid red, white text, white ring; `.chip.clear` outlined.

Tests: 253 pass (new: need follow-up shows on with Clear Filters; Clear Filters clears and hides; a search alone shows Clear Filters).

## Patch 1.37 (Dec 4, 2026)

Josh: "clicking these pills at the top should take you to the applicable line items, if that makes sense".
- `render`: the counts are `<button class="chip" data-chip="all|due">` with titles. `#counts` click: back to the tracker if on another page, `clearFilters()`, due also sets `S.f.due`, then scrolls to `.bar`. Hover and focus styles that fit the green header.

Tests: 250 pass (new: need follow-up clears a search and shows only those entries; pending shows all).

## Patch 1.36 (Dec 4, 2026)

Josh asked how Needs Follow-Up is calculated (business days since collection only; notes didn't affect it), then: "Once a note is made indicating that a reach-out effort was made, let's have the entry leave Needs Follow-Up for 2 business days, then reappear".
- `aging().snooze` (settings key aging.snooze, default 2, 0 = off), `lastNoteAt(e)` (latest kind "note"), `snoozedUntil(e)` (the date 2 business days after the note's day, skipping weekends and federal holidays, or null), `needsFollowUp` = old enough and not snoozed. The header chip, the toggle count and the filter all use it.
- Row: "Back in Needs Follow-Up Tue, Dec 8" (italic, muted) under the age count while snoozed. First version put it just outside the Collected cell (it would have become its own grid item); the test caught it.
- Admin Settings, Follow-Up Timing: "Hide after a note for N business days"; save writes amber, red and snooze.

Tests: 248 pass (new: out after a note with the right "Back in" date, left out of the filter, back after 2 business days, 0 turns it off, default 2; settings save includes snooze).

## Patch 1.35 (Dec 4, 2026)

Josh: "Need another status called Follow Up".
- sql/12-follow-up-status.sql (connector, first try): the status check now allows `follow_up`.
- `STATUSES`: Follow Up after Left Voicemail; `.status-face.s-follow_up` purple so it doesn't look like the green requests or the blue incoming. Not related to the Needs Follow-Up toggle (aging).

Tests: the exact status list and the wrap check include it.

## Kit Update (Dec 4, 2026, after 1.34, no patch number)

The connector's approval question for sql/11 timed out a second time, so Josh ran it in the SQL Editor. Confirmed: entry_events.edited_at, the "edit own notes" policy and the events_bu trigger exist; Edit now shows on your own notes.

## Patch 1.34 (Dec 4, 2026)

Josh: "also give us the ability to edit/remove notes as long as we are the ones who placed the note", then (screenshot of "Results Incomi..." and "Escalated to Qu...") "the statuses should wrap so the text doesn't get cut off".
- Status pill: `.status-face` (label plus chevron, wraps) with the native select invisible on top; colors moved to `.status-face.s-*`. Columns: status minmax(170px, 1fr), notes minmax(220px, 2.2fr). Test sets four long statuses and checks none is cut off.
- Note editing: Edit for your own notes (notes cell and History), inline textarea, `saveEventEdit` (refuses empty), "edited" in the meta line, draft kept through live re-renders. sql/11 adds `edited_at`, `events_before_update` (only notes; author, entry, kind and time can't change; stamps edited_at) and the "edit own notes" policy. The connector's approval question for it timed out, so it isn't applied; `canEditNotes()` hides Edit until edited_at exists, so the patch ships safely now and editing switches on by itself once 11 is applied.
- Removing: unchanged (author, or the admin for any note).

Tests: 241 pass (new: Edit only on own notes, hidden without the column, edit survives a live refresh, saved and marked edited, empty refused, Cancel; long statuses wrap).

## Patch 1.33 (Dec 4, 2026)

Josh: "for the history log, we don't need to indicate status changes anymore. it should just show actual notes", and statuses: Escalate to "Escalated to Quest", add Emailed Request, Faxed Request, Results Incoming (Fax) and Results Incoming (Email), remove Requested. For the two Requested entries he named one to become Emailed Request and the other Results Incoming (Fax).
- sql/10-statuses-v2.sql (connector, first try): widened the check, moved the two entries by id (a direct database change logs no status event and doesn't touch them), mapped any other Requested to Emailed Request, then the final check. The repo file has no ids or names.
- app.js `STATUSES` updated; `hist` filters to kind "note". index.html colors for the new keys and ellipsis for long labels.

Tests: 233 pass (new: the exact status list; history has the note but no "changed status").

## History Reset (Dec 4, 2026, no patch number)

Josh agreed to erase the old versions ("as long as it doesn't impact the actual tracker"). The GitHub branch `main` was replaced by one commit holding exactly the 1.32 code (same tree, force push); it was the only branch and there were no tags. Checked: a fresh clone has 1 commit and the identical code, no real donor or collector names anywhere in its history, and the live site still served 1.32. Git history before this point (Patches 1.1 to 1.32) now lives only in this CHANGELOG. GitHub can keep cached views of old commits until it cleans them up; a purge request was drafted, and Josh chose to skip it.

## Patch 1.32 (Dec 4, 2026)

Josh: for the 2-page pending uploads "it is not picking up on the collector name since we don't have the results paperwork yet. however, the collector name can also be found on page 2. can we have it hunt for this similar to the DOB in these scenarios?"
- `collectorFromWords(words)`: finds "Collector's"/"Collectors" (within 2 edits) followed by "Name", then the words whose middle sits 0.2 to 3.2 label-heights above it, from 6 heights left of "(PRINT)" to 9 right of "Name" (so the date boxes to the right are left out). Drops fragments contained in another word and repeats; 2 to 4 words.
- `collectorFromCcf(pdf, page)`: reads `COLLECTOR_AREA` (x 0.03 to 0.62, y 0.28 to 0.72) at 3, 2.5, 4, 3.5; `voteWord` picks first and last name separately (most reads, shorter readings inside longer ones count toward the longer).
- Why the vote: single reads gave a misspelled first name on one CCF and a dropped first letter plus a repeat on another; at 2x nothing was found. With the vote all five real CCFs matched the printed name.
- `readPdfInto`: when the text has no collector and a CCF page was found, the Collector's Name box shows "Reading the CCF…" and fills in green when done, unless someone typed.
- Test CCF gains a made-up Step 4 collector ("Alex Rivera"); form-pending checks it.

- Follow-up commit: the first 1.32 commit had a code comment quoting collector names from Josh's CCFs; replaced with a description minutes later. HANDOFF's privacy rule now says to grep the staged diff for every real name seen in the chat before committing.

Tests: 232 pass.

## Patch 1.31 (Dec 4, 2026)

Josh: "can we relocate the quest collection site upload? it's currently sitting too close to the Add Entry, which should be more prominent." And, with a 2-page PDF: "this one missed a lot ... probably because there are less pages due to the fact that the drug results are still pending, however, the information is still there."
- `#questBar` moved from the sub-bar to right after `#list`. Same content and safeguards.
- Pending PDF: page 1 Result Detail table, page 2 CCF scan, no MRO report. It missed the donor (page-1 fallback only matched ALL CAPS; this one was mixed case), the collection date (only read from page 2's MRO text; the date Josh saw was the empty box's placeholder), and the DOB (CCF search started at page 3, so it said No DOB on the CCF).
- `parseResultPdf`: finds page 1's header row (Donor Name ... Collected) and reads the next row: a "Last, First" cell in any case for the donor, the last date cell for collected. Old all-caps fallback kept.
- `findDobPage`: starts at page 2; skips page 2 when it has text (the MRO report).
- Checked on the pending PDF: donor, collection date, specimen, site code and account found; CCF on page 2 read by OCR in 2.8 s with the zoom on the DOB line; city Hanford, CA. The four earlier real PDFs parse exactly as before.
- Noticed, not fixed: download_5's site code parses as 95210 (the client's ZIP from page 2); in Open Items.
- New test PDF form-pending.pdf.
- Privacy scrub: a safety check stopped the first push of this patch because its notes held a real donor's name and DOB (the repo is public). Removed them, and replaced earlier real details with made-up ones: three donor names from the imported entries used as test examples (app.js comment, tests, HANDOFF, CHANGELOG), a real specimen ID used as the Drug Specimen ID placeholder (now CF12345678), and a collector's surname. HANDOFF gains a standing rule. Older git history still has the earlier ones.

Tests: 231 pass.

## Patch 1.30 (Dec 4, 2026)

Josh, after his upload worked: "afterwards the upload box seems to have vanished, which is not what i wanted. i want the upload box to always be there but with safeguards in place to prevent duplicate uploads."
- Confirmed in the database: 5,467 quest_sites (26 removed), one import (Dec 3 list, Josh G, 8:42 AM), 3 team sites renamed to Quest's names.
- What vanished was the 1.28 note under the toolbar, which hid once a recent list was in (the dialog's drop zone was still there). Replaced by `#questBar`, always shown: list date, uploader and time, "Up to date" or amber when over 8 days old or never uploaded, Upload New List (file input `#qBarFile`) and drop target, Details. `uploadFromBar` opens the dialog and runs `runQuestUpload`, so the same-or-older safeguard applies.

Tests: 229 pass (new: bar stays after uploads with the uploader; uploading the current list from the bar is refused).

## Patch 1.29 (Dec 4, 2026)

Josh's first real upload: "Couldn't upload that file: null value in column "hours" of relation "quest_sites" violates not-null constraint." 5,000 sites had saved (batches of 500), then the batch with Quest's 26 removed sites failed; no quest_imports record.
- Cause: rows from "Removed from Prior Report" have no hours (or county, hours, temp, last updated) columns. A bulk upsert with mixed keys sends null for missing fields, and the columns are NOT NULL. The mock didn't enforce that, so tests passed.
- `questRow` gives every row every field ("" defaults, temp_closed false); used for both sheets.
- `first` is now "no completed import yet" (`!latest`) instead of "quest_sites is empty", so a retry after an interrupted first upload reports a first import (5,441 imported) rather than 441 added.
- Mock `upsertMany` for quest_sites throws the same not-null error for missing fields. Week 1 test file now has a removed-sheet row; the test pre-seeds half-saved sites to cover the retry.

Tests: 228 pass. Real file through the strict mock: 1.9 s, imported.

## Patch 1.28 (Dec 4, 2026)

Josh: Quest emails a weekly collection site list zip; "this is the best way to easily log and associate all of the collection site codes with the names. so i want this one imported, and would also like a dedicated upload button specifically for uploading these zip files ... it will also indicate if any sites have been added or removed." Answers: anyone on the team can upload, "but there should be some sort of indication that the latest file was already uploaded so we aren't duplicating efforts"; Quest's name wins over a name the team typed.
- The file: a zip with one .xlsx: Non-Disclosure (Quest confidential; limited to staff and clients who need it), CollSite_Export (5,441 sites, 31 columns incl. hours, site type, temp closed and message), Removed from Prior Report (26, with a New Site Code column), Removed History, Site Type Change, Legend.
- sql/09-quest-site-list.sql (connector, first try): `quest_sites` (by code; removed_on; signed-in only), `quest_imports` (unique list_date; trigger stamps who). anon has no access.
- quest.js: reads the zip with fflate (vendored 0.8.2) and parses the xlsx XML itself (no spreadsheet library). Compares with what's stored, upserts in 500s, marks dropped sites, renames the team's remembered sites by code (fresh `sites` load first, so teammates' new sites count), records the import, shows the summary. Same or older list refused with who uploaded the current one; a simultaneous duplicate hits the unique key ("Someone else just uploaded this same list").
- app.js: `siteName(e)` used for every displayed site name, filter, grouping, search and CSV; `cityOf` and phone fall back to Quest; site cell shows dropped and temporarily closed notes and hours on hover; `questFillForm` on site code blur and PDF fill; quest data for the entries' codes loads with everything else and after live entry changes. Name menu item and `#questStale` line.
- api.js: `query` (columns, in-filter, order, limit, paging) and `upsertMany`.
- Two parser fixes found with the real file: tags are "x:" prefixed (getElementsByTagNameNS) and data cells have no "r" column letters (placed by position). Test file now mimics both.
- Not imported through the connector: the SQL would be about 1.3 MB through the chat. Josh uploads the Dec 3 list with the button; the batches built for it were deleted.
- .gitignore: *.zip and CollSite* so Quest's file can't be committed.

Tests: 228 pass (new: Quest Site List end to end with two made-up weekly lists; teammates see the menu item). Real Dec 3 file checked in the test setup: 5,441 sites plus 26 removed, 7 temporarily closed, about 3 seconds, CA186, CA188 and IL017 resolve.

## Patch 1.27 (Dec 4, 2026)

Josh: "somewhere where we can log email addresses for specific collection sites ... i would want that information to be remembered (just like how the collection site codes tie to the names should be remembered) even after entries are deleted."
- sql/08-site-email.sql adds `sites.email`; applied through the connector, first try. Confirmed `sites` has no link to `entries` and one "team" policy letting everyone signed in read and write.
- Entry form: "Site Email" (placeholder results@clinicname.com) after Site Phone. `fmtEmails` lowercases and joins several with ", "; `badEmails` blocks the save on anything that isn't an address; an email with no site name is refused ("Add the collection site's name so its email can be remembered").
- `rememberSite(code, name, phone, city, email, clearEmail)` saves it on the site; `emailOf(e)` reads it for the list, search and CSV. Filled in from the known site in `fillFields` and when the site name, phone or code box loses focus.
- List: under the phone, `.site-email` with a mail icon and one address per line, each `data-copy`; `<wbr>` after "@" so narrow columns wrap there (the first look broke mid-word with a stray comma line).

Tests: 211 pass (new: bad email, tidying, saved on the site, shown and copyable, kept after Result In removes the entry, filled in for a later entry, needs a site name).

## Patch 1.26 (Dec 4, 2026)

Josh: "with the dynamic search bar, can it also indicate the exact text that is being located when you are typing? ... i started typing "mat" and this entry came up and i had to do a lot of manual searching to see what in this result was pulling up the "mat"."
- `highlightSearch(box)`, called at the end of `render`: builds one regex from the search words (longest first), walks each row's text and wraps matches in `<mark class="hit">` (soft yellow). Skips select, option, textarea, input, .btn, .linkish, .missing (except .missing.quiet), .c-acts.
- Words with no visible match get a line in the notes cell: "is in an older note. Open History to see it." or "matches a detail that isn't shown here." Opening History re-renders, so the older note lights up.

Tests: 204 pass (new: highlight in the collector, none inside buttons or menus, the older-note line, cleared on empty search).

## Patch 1.25 (Dec 4, 2026)

Josh: "since the result in button also serves as a way to delete, is there any way we can indicate that on the button as well?"
- `rowHTML`: the Result In button holds `.got-l` with "Result In" and a small muted "Removes Entry" line (turns green on hover), plus a title: "Marks the result as in and removes this entry for everyone. You'll be asked to confirm."
- Noted: Result In has no Undo (Patch 1.3 replaced it with a confirmation that says it can't be undone).

Tests: 200 pass (new: the button text and hover note).

## Patch 1.24 (Dec 3, 2026)

Josh: "the date of birth is always going to be below the collection date field ... If it has trouble reading it, just be like, hey, I know the area that this is supposed to be ... and then it can figure it out from there."
- Checked on the four CCF layouts sent so far: the DOB is always at the right end of the Step 5 row with "Daytime Phone" and "Evening Phone", directly under the donor's date (the collection date). The reader found "Evening"/"Evenina" on every CCF at 2x, 3x and 4x; the collection date at most sizes.
- `anchorDobBox(rd, collected)`: 1) the lowest "evening"/"daytime" word (within 2 edits, left of x 0.66) gives the row; box x 0.64 to 0.95 of the page, row height plus margin. 2) Else the lowest word on the right (x > 0.6) holding the collection year with its month or day beside it (or the whole date "11/25/2026"); box from just under it to about 4.8 line heights down. A wrong year doesn't count.
- `ocrDobBox`: per read size, label first, then landmarks, then the next size; `page._ocrBy` records which landmark. `dobBox` marks it "anchor"; the hint says "found from the phone numbers on the same line" or "from the collection date just above it".
- tests/check-real-pdfs.py gained MODE=nolabel and MODE=dateonly, and fills the Collected box from the PDF so the date backup can be tested. Results: all four real CCFs zoomed onto the DOB line with either backup alone; normal mode still finds the label first on all four.

Tests: 199 pass (new: landmark cases, including a wrong-year date that must not count).

## Patch 1.23 (Dec 3, 2026)

Josh re-uploaded the same Forensic CCF (download_8; a different file, same content) and it still showed "Couldn't read this scan". Later: "the problem seems unique to this one document. other ones i have tried find the dob correctly."
- What was ruled out: the live site was on 1.22, and the file read correctly in the cloud browser. Overlapping DOB and city reads were suspected, but Tesseract's recognize runs start to finish with no pauses, so jobs can't collide; `ocrQueued` was kept as a harmless safety. A slow first download (the old 30-second limit) was possible too, so that was hardened anyway.
- Cause (best evidence): misreads depend on how the page is drawn, which differs slightly between computers. In the cloud browser this document read "ofBith" at 3x and "Dateorginn" at 2x; the made-up scan read "Dateof Birth". Josh's machine most likely got a misread the 1.22 pattern didn't cover.
- `findDobLabel` rewritten: within 2 edits of "of birth" (`editDistIn`, approximate substring match) across up to 3 same-line words ending in the "birth" word; drops a leading word that isn't "date" or "of". Tests cover glued, split and misspelled forms and reject "Date of Collection", "Signature of Donor", "Bottle Seal Intact", "Daytime Phone".
- `ocrDobBox` reads at 3x, then 2x, then 4x until the label is found. `ocrRead` takes a scale (cache key includes it) and drops a failed read from its cache so a retry can work.
- Robustness check (five sizes per real CCF): 1.23 finds it 24/25, 1.22 found it 19/25. Tried pure black and white before reading: 14/25, dropped.
- Loading: `ocrWorker` gets 120 s, starts when Add an Entry opens, `OCR_STATE` drives the hint "Loading the scan reader … up to a minute…". Failures name the reason ("the scan reader didn't finish loading in 2 minutes", "couldn't load (…)", "reading the page took too long", "it couldn't find the words Date of Birth"). Try Reading Again (`#pvRetry`) clears that page's cached reads and repaints.
- Name menu shows "Version 1.23".

Tests: 198 pass. New: fuzzy match cases, version in the menu, reader failure shows the reason and Try Reading Again, retry then reads, a 35-second reader download still ends in a read.

## Patch 1.22 (Dec 3, 2026)

Josh (download_7, a non-DOT "Forensic Drug Testing" CCF): "this one messed up the dob saying it couldn't read the scan, but it is perfectly clear."
- Cause: the reader saw the label as "Date" then "ofBith" (r missing, "of" glued on). The match wanted "of" and "Birth" as separate, exactly spelled words, so it fell back to the position guess, which on this layout pointed at the donor's signature date.
- `findDobLabel(words)` (pulled out of `ocrDobBox` so it can be tested): "Birth" may lose or misread up to three letters between b and th, "of" may read as 0f/ot or be glued to it, "Date" is optional. Phrases without "of" ("Date of Collection" does not end in b..th; "Daytime Phone") don't match.
- Checked with the new tests/check-real-pdfs.py on all four real PDFs: download_7 page 4 read in 2.3 s (DOB line shown, Hanford, CA), download_2 1.8 s, download_3 1.5 s, download_5 1.4 s; all zooms show the DOB line, all cities right.
- tests/check-real-pdfs.py: quick per-PDF check (page, how found, timing, city, zoom image), about 30 seconds instead of the full suite.

Tests: 192 pass (new: the label match on misreads).

## Patch 1.21 (Dec 3, 2026)

Josh: "remove the refresh icon here. makes it seem like it should be clickable when it's just a decoration." Removed the icon and its CSS from `#hardRefresh`; a test checks there's no icon. Tests: 191 pass.

## Patch 1.20 (Dec 3, 2026)

Josh: "we don't need to include the entry being added in the history ... especially since we already have a separate area where the entry added is reflected." And: "since ctrl+f5 seems to be the most effective way to update ... can we do away with the refresh button and put a big fat instruction to use this command ... I still want it to do the updates automatically."
- `rowHTML`: History uses events other than "created"; the History link only shows when there are notes or status changes.
- Removed `#refreshBtn`, `refreshNow` and their CSS. New `#hardRefresh` strip under the toolbar with key caps; `HARD_KEYS` shows Cmd + Shift + R on a Mac. `[data-hard-text]` spans in the update line ("Press Ctrl + F5 now, or it'll switch over on its own when you're not busy.") and the reconnecting banner ("If this doesn't clear in a minute, press Ctrl + F5.") get the same keys. Sync line no longer says "For the newest data, click".
- Also answered: the amber "Live updates are reconnecting" banner (connection blip; saves still work; reconnects and reloads by itself). Offered an automatic restart after 30 seconds; not built.

Tests: 191 pass. Refresh button tests replaced by checks for the strip and the update line; new checks that History leaves out "added the entry" and a fresh entry has no History link.

## Patch 1.19 (Dec 3, 2026)

Josh, with a third real PDF (download_5, an eCCF): "for the city/state if it can't put it in automatically, can it search for it on the ccf similar to how the DOB search works?"
- Paper CCF: the address lines sit to the right of "G. Collection Site Address:"; eCCF: under it. Both end with "City, ST ZIP".
- `ocrRead(page, area)`: the reading code from 1.18 made shared; returns words and lines in page units, cached per page and area. `ocrDobBox` uses it.
- `siteCityFromLines(lines)`: finds the label line, then the first line (label line included, up to 7, stopping at Step 2) with "City, ST 12345(-1234)"; state must be a US state; city trimmed to its last 3 words if longer; tidied by `fmtCity`.
- `siteCityFromCcf(pdf, pageNo)`: page text if it has any, else OCR over `SITE_AREA` (x 0.04 to 0.64, y 0.14 to 0.42).
- `readPdfInto`: when the city box is empty after the fill (no remembered city), it shows "Reading the CCF…" and fills the result in green when ready, unless someone typed in the meantime. Uses the DOB page, or the last page if no CCF was found.
- Results: download_2 "Elk Grove Village, IL", download_3 "Chico, CA", download_5 "Stockton, CA". Trap avoided: page 2's "Collection Site: 95210 CONCORD, CA" is the client's address.
- Test forms gain an employer address and a site address (Springfield, IL); checks on the text and scanned forms.

Tests: 192 pass (197 with a SAMPLE_PDF).

## Patch 1.18 (Dec 3, 2026)

Josh sent a second real PDF (download_3: an eScreen electronic CCF, lab copy grayed on page 4, MRO copy on page 5) and said not to rely on ESP's time zone ("ESP always defaults to central time regardless"). Testing it showed the 1.15 zoom (form outline plus a fixed position) missed: the eCCF puts the DOB higher in the form than the paper CCF. Page choice was right.
- `ocrDobBox(page)`: renders `OCR_AREA` (x 0.38 to 1, y 0.32 to 0.82 of the page) at 3x, reads it with Tesseract.js (`ocrWorker`, one worker reused, scripts loaded on demand from vendor/ocr), finds "Birth" after "of" (and "Date"), and builds the zoom around the label and the space to its right. 30-second timeouts.
- `dobBox` order: page text, then reading, then `scanInfo`, then `DOB_BOX`; `page._dobHow` records which. The hint says it's a best guess when reading didn't find it.
- `readPdfInto` no longer awaits the preview, so the cursor lands in Date of Birth at once; the preview shows "Reading the CCF to find the date of birth…" meanwhile. The reader starts loading as soon as a scanned page is chosen.
- Results on Josh's PDFs: download_2 (paper) found by reading in 2.1 s, download_3 (eCCF) in 1.4 s, both zoomed on the DOB line.
- vendor/ocr: tesseract.min.js, worker.min.js, tesseract-core-simd-lstm.wasm.js, tesseract-core-lstm.wasm.js, eng.traineddata.gz (best_int), license. About 11 MB, served by GitHub Pages, cached by the browser after first use.
- sql/07 (site city) applied through the connector on Josh's say-so, first try. New standing rule in HANDOFF: try database changes up to 3 times before handing him SQL.
- Time zone: not used for anything yet; noted in Open Items to base any local-time feature on the state.

Tests: 190 pass (195 with a SAMPLE_PDF). The PDF run waits for the reader and prints how and how fast the DOB was found.

## Patch 1.17 (Dec 3, 2026)

Josh: "is it possible to add a spot for the city/state of the collection site? this will help us in terms of knowing the best times of day to call them."
- sql/07-site-city.sql adds `entries.site_city` and `sites.city`. The connector's safety check refused it; Josh runs it.
- Entry form: "Site City, State" (placeholder "Elk Grove Village, IL") between Collection Site and Site Phone. `fmtCity` tidies case and the state. Filled from the remembered site in `fillFields` and when the site name, phone or code box loses focus.
- `rememberSite` takes the city and updates the site when it's new or changed.
- List: city under the site name with a pin icon (`cityOf(e)` uses the entry's city or the site's, so one entry's city covers every entry for that site); "Add City" when a named site has none. Search and CSV include it.
- `saveTolerant(fn, row)` replaces the dob_missing-only retry: if the database reports a missing column, the column is dropped and the save retried; the toast lists what wasn't kept (sql/06 or sql/07). Also used for site saves.
- Not built: showing each site's local time now (offered; the zone is already in the collected time).

Tests: 190 pass. New: Add City, tidying, entry and site save, older entries show it, known site fills it in, saving before sql/07 runs. Mock gains `site_city` and `missingCols`.

## Patch 1.16 (Dec 3, 2026)

Josh: "can we do something to make it detect and warn if there is a possible duplicate entry being made? ... if the specimen id matches an existing entry, since that is always a unique identifier." A check already existed (warning above the Add button; a second click added it anyway), so it was strengthened.
- `specKey` normalizes IDs: uppercase, letters and digits only, leading zeros dropped (Excel lost some).
- `checkDup` renders into `#specWarn` under the Drug Specimen ID field: red box, "Already on the tracker for <name>, collected <date>.", Open That One for new entries; the field gets a red outline (`.fld.is-dup`).
- `saveEntry` refuses any duplicate, new or edited, with a message in `#edErr`. `ED.dupOk` (the add-anyway flag) removed.
- Fix: the entry dialog's `close` handler set `ED = null` even when a reopen had already happened (close fires asynchronously). Now `if (!d.open)`.

Tests: 182 pass. New: warning under the field with Open That One, no save even on a second click, leading zeros, clearing, own ID not flagged on edit, editing to another entry's ID blocked.

## Patch 1.15 (Dec 3, 2026)

Josh tested a real results PDF: "the zoomed in DOB is completed wrong. not even close" and "this is one where the first and last names are clearly transposed, but nothing prompted me to double check it like it should have." (The PDF was used in the chat and kept in /home/claude/private, never committed.)

DOB zoom
- Cause: page 4 was a scan with the CCF smaller and lower than the form `DOB_BOX` was measured from (Patch 1.6, from a screenshot), so the zoom showed blank form lines.
- `scanInfo(page)` renders the page at scale 1, finds the form's outline (rows and columns where at least 1% of pixels are darker than 160), and maps `DOB_IN_FORM` {x 0.774 to 0.996, y 0.632 to 0.699 of the outline} to the page. Measured on the real MRO copy: label, date and "(Mo/Day/Yr)". The x range matched the old box's (0.75 to 0.995), which suggests the federal form's proportions hold and the outline approach is sound. `dobBox` uses it whenever the page has no "Date of Birth" text; `DOB_BOX` stays as a last resort.
- `scanInfo` also measures how much of the DOB spot is mid-gray. `findDobPage`'s scan tier now tries 4, 5, then others, and skips pages over 50% gray (the lab's Copy 1 with Step 5 blacked out; that PDF's page 3 measured 100%, page 4 3%).

Name question
- The PDF had "SOFIA , GARZA". The comma made the app flip it to "Garza Sofia" and mark it as confirmed. Comma names are now checked after the flip, so this one asks "Change to Sofia Garza". (The CCF itself reads "Garza A Sofia" in the First, MI, Last box, so it's backwards consistently at the source; the question lets the caller decide.)

Tests: 177 pass (182 with the real PDF via SAMPLE_PDF). Test forms redrawn to the real layout; new form-gray.pdf; new checks for the scan zoom box, skipping the gray copy, and comma names that look backwards.

## Patch 1.14 (Dec 3, 2026)

Josh asked how Refresh fits with the new self-update. Refresh only reloaded data; Update Now swaps the code. He said yes to making Refresh do both.
- `refreshNow` calls `checkForUpdate()` first. New version: `doReload()`, unless a visible textarea has text, then toast "A new version is ready. Save or clear your note, then click Refresh again." Same version: data reload and "Up to date as of ..." as before. The button is re-enabled before `doReload` so it never sticks greyed out.
- Refresh tooltip and the update line now mention it ("or click Update Now or Refresh").

Tests: 174 pass (3 new: Refresh switches versions, waits for a half-typed note, same version just refreshes data).

## Patch 1.13 (Dec 3, 2026)

Josh couldn't see 1.12 ("did these only roll out for john and mayra?"). The live files were right; his open tab was still running the old code. Then: "is there any way to make it so they don't have to do ctrl+f5 to see the latest updates? That is not ideal."

- New `version.json` (`{"build": "1.13"}`) at the repo root, bumped with APP_BUILD on every push (test checks).
- `checkForUpdate` fetches it with `cache: "no-store"` at start, every 5 minutes and when the tab becomes visible. A different build sets `UPD.pending`, shows `#updLine` and calls `tryUpdate`.
- `tryUpdate` (also every 15 seconds and when the tab goes to the background) reloads only when `updateBusy()` is false (no open dialog, no focused field, no textarea with text) and the tab is hidden or idle for 60 seconds (`UPD.last`, set on pointer, key, wheel and touch).
- `doReload` records `bat.updTried` in sessionStorage and goes to `index.html?u=<build>` so the HTML and its `?v=` scripts come fresh; on load the `?u=` is removed with `history.replaceState`. A second automatic reload for the same build in one session is skipped (no loop if Pages is still serving old files); Update Now always works.
- Tabs on 1.12 or older can't pick this up by themselves; one last Ctrl+F5 was needed for 1.13.

Tests: 171 pass. Same version shows nothing; newer version shows the line; waits while active, while a pop-up is open; updates when idle; no loop; Update Now; a real reload tidies ?u= with no page errors.

## Kit Update (Dec 3, 2026, after 1.12, no patch number)

Josh ran sql/06 (column confirmed). Marking the two 1.12 items done through the connector worked on the second try, after Josh told Claude in the chat to go ahead. Josh then said not to ask before marking items done; HANDOFF records that as a standing preference. (Josh had pasted the done lines into the Supabase SQL Editor by mistake, which just gave a syntax error; they belong in the app's Paste Done Notes.)

## Patch 1.12 (Dec 3, 2026)

Two Suggestion Box items from Josh.

Age count colors (smx7zozf0ece9dg). Josh: "The reflected number of business days should only turn red once it reaches 5 business days. Before that it can appear in green (but make sure it still stands out)." And: "the business days are capping at 30 days."
- `ageLevel` returns "green" or "red" (red at `aging().red`, default 5). `needsFollowUp` now compares to `aging().amber` directly, so Needs Follow-Up still starts at 2 by default.
- `.age.green`: white fill, dark green text, 1.5px green outline, so it shows on both white and green-banded rows. `.age.red` got a matching outline. `.age.amber` removed.
- Admin Settings, Follow-Up Timing: "Amber after" relabeled "Needs Follow-Up after"; hint rewritten. Still saved as `amber` in settings (no migration).
- The 30 wasn't a cap. The two entries collected 10/20/2026 were exactly 30 business days old on Dec 3 (8 in Oct, 19 in Nov after Veterans Day and Thanksgiving, 3 in Dec). `businessDaysBetween` has no limit; a test now checks an August collection shows more than 30. Josh's screenshot couldn't be opened from the chat (no storage access); the text was enough.

Suggestion sheet (smx7zs9zztdehyc). Josh: "only close when the close button is clicked, rather than clicking outside of the box ... once they submit a new suggestion or bug, it should give them options to either close or add another."
- Removed the backdrop click handler on `#sugDialog`; its `cancel` event is prevented, so Escape doesn't close it either.
- `suggSubmit` calls `showSqSent(msg, bug)` for the sheet instead of a toast: the form (`#sqForm`) hides and `#sqSent` shows the message with Add Another (`sqAgain`, brings back the empty form) and Close. The page form keeps the toast. Ctrl+Enter is ignored while the form is hidden.
- Deliberate difference from the suggestion-box skill (which keeps the sheet open with an empty form and a toast); recorded in HANDOFF.

Marking the two items done through the connector was refused by its safety check; Josh pasted done lines instead.

Tests: 161 pass. New checks for the green pill, no amber, counts past 30, outside click and Escape, the confirmation, Add Another, bug wording, and the confirmation at 440 wide.

## Patch 1.11 (Dec 3, 2026)

Josh, after the imported "Garza Sofia" turned out to be reversed: "for future instances where the name is possibly transposed, can any sort of clarification pop up for us to confirm, then correct it if needed?" And: "there might be instances with the document uploads where the page listing the DOB is either missing or is pushed onto page 5 instead of 4 ... if the dob page is missing, it can just indicate no DOB listed on CCF."

Backwards names
- `reversedName(name)` returns the flipped name or null, using `FIRST_NAMES` and `SURNAMES` (built-in lists, common US and Hispanic names; first names that are also common surnames, like Thomas, Scott, Jordan, are in both). Asks only when the first word is a surname or not a known first name and the next word is a first name. "Garcia Lopez Maria" suggests "Maria Garcia Lopez"; suffixes (Jr, Sr, II to IV) stay at the end. Never with a comma.
- `askName()` shows an amber box under Donor Name: "Is this name backwards? X may be last name first." with Change to <flipped> and Keep <as is>. Runs when the donor box loses focus, after paste or PDF fill, and on save. `ED.nameOk` remembers a confirmed name so it doesn't ask again; opening an existing entry starts with its name confirmed. Save is blocked with "Check the donor's name first" until one is picked.
- Checked on: Garza Sofia, Morales Victor, Navarro Eddie (asks); Juan Torres, Thomas James, Jordan Ramos, Destinee Scott, Melanie Lee, Pat Example (doesn't).

CCF page on 4, 5 or missing
- `findDobPage(pdf)` checks pages 3 on and returns `{page, how}` with how "text", "form", "scan" or "none" (order in HANDOFF). `ED.dobPage` replaces the fixed page 4 for the zoom and the Show Full Page button. Header `#pvT` replaces the old `#pvN` span.
- No CCF page: preview opens on the last page, header "No DOB on the CCF", checkbox `#fNoDob` ticked, DOB placeholder "Not on the CCF", drop box text explains it.
- New column `entries.dob_missing` (sql/06). The list shows "No DOB on CCF" (`.missing.quiet`, gray italic, still clicks through to the DOB box); search matches "no dob on ccf"; CSV DOB column says it.
- sql/06 was refused by the connector's safety check, so Josh runs it. The app sends `dob_missing` only when ticked or when loaded entries already have the column, and retries the save without it if the database says the column is missing; the toast then says it wasn't saved yet.
- DOB placeholder briefly was a sample date (04/27/1983); dropped because it read as a filled-in DOB. Back to MM/DD/YYYY.

Tests: 155 pass (26 new). New test PDFs form-p5, form-scan-p5, form-none. Mock gains `dob_missing` and `noDobCol`.

## Kit Update (Dec 3, 2026, no patch number)

Picked up the kit in a new chat. Suggestion Box empty. Confirmed through the connector that Josh ran sql/04-aging-floor.sql and sql/05-imported-touched-by.sql (both checks return 0), so they came off Open Items and the next migration number is 06. No app code changed. Tests: 129 pass.

## Patch 1.10 (Dec 3, 2026)

Josh re-added an entry as a test and it said "Touched by Josh G" instead of "Added by Josh G". The data was right (its only history item was the "created" event) and the live app.js was 1.9, so his browser was running a cached older app.js.
- index.html now loads config.js, api.js, app.js and sugg.js with `?v=<APP_BUILD>`, so a normal refresh picks up a new version once index.html itself refreshes. GitHub Pages lets browsers keep files for about 10 minutes, so a hard refresh (Ctrl+F5) is still the fastest way right after a push.
- Rule (in HANDOFF, After Every Published Change): bump APP_BUILD and every `?v=` together. A test checks they match.

Tests: 129 pass.

## Patch 1.9 (Dec 3, 2026)

Josh: "'touched by imported' should all be changed to 'touched by josh'. adding a new entry without any other action taken should say 'added by josh' or whoever added it". Then: "i'd rather it say 'touched by josh g' or 'added by mayra c' that sort of format" (the display names in Admin Settings, Team, already read Josh G, Mayra C, John A, and stamps use them).
- Status column: "Added by <name> · <date>" until someone adds a note or changes the status, then "Touched by <name> · <date>". Imported entries show "Added by <name>" with no date, since their stored added date is the collection date. "Not followed up yet" only when there's no name at all.
- The 1.7 fallback "Last note <date> (imported)" is gone; an entry with notes but no stamp names the latest note's author.
- Data: 4 imported entries were stamped "Imported" and 8 had no name. sql/05-imported-touched-by.sql sets all 12 to "Josh G". The connector's safety check refused it, so Josh runs it in the SQL Editor. Imported notes keep "Imported" as their author (they came from the shared Excel sheet and may not all be Josh's).
- Code: app.js `rowHTML` (the touched line).

Tests: 128 pass. New check that a new entry says "Added by Josh · <date>".

## Patch 1.8 (Dec 3, 2026)

Josh: "add the ability to sort by clicking these column headers. one click for a-z, two clicks for z-a sorting. sorting should stay unique between users, so if mayra is sorting by collection site but josh is sorting by client name, one should not overwrite the other. but all updates/changes to the actual entries need to reflect across all users. maybe we could add a refresh button with an instruction to click it for the most current live data?"
- Every column header is a button: Donor, Collected, Collection Site, Client, Status, Notes. First click A to Z (oldest first for Collected and Notes), second click Z to A, third back to A to Z. The sorted header turns green with an arrow; others show a faint arrow on hover. Ties fall back to site (for Client), then collection date, then donor.
- Status sorts by its name A to Z. Notes sorts by the last note or status change (the old "Oldest Touched" sort).
- The Sort dropdown stays (headers are hidden on narrow screens) and gained "Sort: Status". Picking from it sorts A to Z.
- Each person's sort is saved on their computer under their own login (`bat.sort.<user id>`, value like `client:desc`), so nobody's sort affects anyone else. Older saved sorts (`bat.sort`) carry over once.
- Entries were already shared live (Supabase realtime). New line under the toolbar: a green dot and "Live. The team’s changes show up on their own. Updated 11:06 AM. For the newest data, click [Refresh]". The dot turns amber with "Live updates are reconnecting." when the connection drops. Refresh reloads everything without reloading the page and toasts "Up to date as of 11:06 AM".
- First tried Refresh in the toolbar: it pushed Add Entry onto a second line at 1366 wide, so it sits at the end of the Live line instead.
- Code: app.js `SORTS`, `sortEntries`, `headHTML`, `loadMySort`, `saveMySort`, `sortKeyFor`, `paintSync`, `refreshNow`, `S.f.dir`, `S.synced`; CSS `.lh-sort`, `.lh-ar`, `.sub-bar`, `.sync`.

Tests: 127 pass (was 112). New checks for each header direction, the saved per-person sort (Josh and Mayra on one computer), Refresh picking up another person's change, and the toolbar fitting on one line at 1366.

## Patch 1.7 (Dec 3, 2026)

Josh: "i am less concerned about highlighting a last touched date and more concerned with how many days have passed since the collection date". Asked which the colored pill should track, he picked "Days since collection", and for the count: "business days only. weekends and US federal holidays should not be counted".
- The colored age pill (amber and red, same Admin Settings thresholds) now counts business days since the collection date (`collectionAge`; entries with no collection date count from when they were added). It moved from the Status column to under the collection date, replacing the gray "N days ago" text.
- Business days skip weekends and US federal holidays as observed (Saturday holidays on the Friday before, Sunday ones on the Monday after): New Year's, MLK, Presidents, Memorial, Juneteenth, Independence, Labor, Columbus, Veterans, Thanksgiving, Christmas. Code: `holidaysFor(year)`, `isHoliday`, `businessDaysBetween`, `businessDaysSince`.
- Needs Follow-Up and the red "need follow-up" count in the header follow the new age.
- The Status column just says who touched it last: "Touched by Mayra · Dec 3", or "Last note Nov 24 (imported)" for imported rows with notes but no stamp, or "Not followed up yet".
- Admin Settings, Follow-Up Timing hint now says it counts from the collection date.
- The amber 2 and red 5 thresholds weren't changed. Counted from collection, most entries will be red; Josh can raise them in Admin Settings.
- Side effect: the Patch 1.5 "last touched" problem no longer affects the colored age, so sql/04 only matters for the CSV export's Last Touched column and the Oldest Touched sort. `followUpFrom` is still used by that sort.

Tests: 112 pass (was 105). New checks for the 2026 holiday list, a Saturday New Year's, Thanksgiving week, a weekend, the pill's place and value, and the imported "Last note" line.

## Patch 1.6 (Dec 3, 2026)

Josh, testing a new entry from a results PDF (two screenshots: the current donor-section zoom, and a crop of just the Date of Birth line): "i'd like if it focused in even more on the DOB."
- Page 4 now zooms to only the Date of Birth line of Step 5 (label, the date, and "Date (Mo./Day/Yr.)" under it).
- How it finds it: `dobBox(page)` looks for the words "Date of Birth" in page 4's text (lower 70% of the page) and crops around them. If the page is a scan with no text, it uses the fixed box `DOB_BOX` (x 0.75 to 0.995, y 0.502 to 0.536 of the page), measured from Josh's screenshot of a real form.
- Only the strip is rendered, at up to 8 times the page's size (pdf.js viewport offsets), so the enlarged date is sharp. The full page still renders at the old size.
- The button reads "Zoom to Date of Birth" when showing the full page; the hint under it (`#pvHint`) changes with the view.
- Not checked against a real results PDF in this chat (none attached; real ones hold donor data). Tests use two made-up forms from tests/make_test_pdfs.py: one with real text, one where page 4 is a picture. If a real form crops wrong, adjust `DOB_BOX` or the padding in `dobBox`.

Josh (screenshot of the Date of Birth box showing 04271983): "also when i type the DOB it does not format correctly..."
- Slashes go in as you type (`dobAutoSlash`): 04271983 becomes 04/27/1983. Typing your own slashes still works (4/27/1983), doubled slashes collapse, and Backspace isn't fought.
- `parseDob` also accepts 8 digits (MMDDYYYY) and 6 digits (MMDDYY), so a pasted 04271983 tidies up when you leave the box and saves instead of showing "doesn't look right".

Tests: 105 pass (was 92). New checks for DOB typing and for the zoom on both made-up forms.

## Kit update (Dec 3, 2026, no patch number)

sql/04-aging-floor.sql cut down to the one-time row fix. Claude recommended dropping the trigger after explaining it to Josh: a collection date typed in the future would push "last touched" forward, and fixing the date wouldn't pull it back, so the entry wouldn't turn amber or red until then. The app's `followUpFrom` already handles typos in both directions. Josh agreed to run the row fix himself in the SQL Editor; its only visible effect is the CSV export's Last Touched column.

## Patch 1.5 (Dec 3, 2026)

First chat with the Supabase connector. Josh connected it on Dec 3 so Claude can read the Suggestion Box, mark items done and run database changes. Josh was told it gives admin access to the whole Supabase account, donor data included, and said that's okay. Claude reads entries only when Josh asks.

Suggestion smx7vlh23kopldi (Josh): "when sorted by client (or anything besides sorted by collection site) can there be some sort of indicator or flag on the collection site field to let us know if there are multiple pending results at this site and something to pull those up?"
- When the sort isn't Collection Site and no site filter is on, the site cell shows a small green pill "N at This Site" (stack icon) under the collector, if more than one pending entry has that site name (matched with `norm`, same as the site filter). The count covers the whole tracker, not just what's filtered.
- Clicking it clears the other filters, picks that site in the site filter, scrolls to the top and toasts "Showing all N pending at <site>. Clear Filters to go back."
- Code: app.js `siteMoreHTML`, `showSite`, `S.siteN` (built in `render`), `STACK_I`; CSS `.site-more`. First tried "N Pending at This Site" under the site name: it wrapped to two lines at 1366 and split the name from its phone, so it's shorter and sits under the collector.

Suggestion smx7vokgjzzkba2 (Josh): "For Mayra & John, this instruction should say Jot it down now. The Admin will see it and will send it to Claude. I also want to make sure that while Mayra and John can view open items in the box, they should only be able to make edits/changes to ones that they created. Also they should not see the Ask Claude to Review option"
- Teammate sheet hint now reads exactly "Jot it down now. The Admin will see it and will send it to Claude." The page intro for teammates says "The Admin sends the open ones to Claude. You can edit or remove the ones you added."
- The sheet bar button reads "View Open" with an eye icon for teammates (they can't edit most items); the admin still sees "Edit Open" (Steady parity).
- sugg.js `canChange` no longer lets anyone change an item with no author; only its author or the admin.
- Ask Claude to Review was already admin only (checked again by tests).
- Database (sql/02-suggestion-owners.sql, applied live through the connector): screenshot deletes are limited to the uploader or the admin (any signed-in person could delete any screenshot before), and `suggestions_guard` keeps author, author_name and created unchanged on a teammate's edit. Edit and remove rules were already author-or-admin.
- The screenshot on this item couldn't be opened from the chat (no storage access through the connector); the text was enough.

Josh, mid-chat: "i also need a way to be able to trigger the welcome email to john and mayra with the link and temporary password"
- Admin Settings, Team: each teammate row shows whether they've signed in ("Hasn't signed in yet", "Has a temporary password", "Signed in") and a button: "Send Welcome Email", or "Reset Password" once they've signed in and picked their own.
- The button explains first (Cancel has the focus), then "Create Email" makes a temporary password like Plex-HWGA-ZB9N (no look-alike characters), saves it to their login and opens "Email Ready": To, Subject, the email text, "Open in Outlook" (a mailto link, so it sends from Josh's own Outlook) and "Copy Email". Their next sign-in asks for their own password (pw_set cleared).
- Why mailto: Supabase's built-in email only reaches Supabase team members, custom email (SMTP) costs setup and Josh won't pay, and an email from Josh's own address won't land in spam.
- Database (sql/03-welcome-email.sql, applied live): `admin_team()` (login email, pw_set, signed in) and `admin_temp_password(target, pw)`, both admin only, not callable by anon, refuse your own login and passwords under 8 characters. Uses pgcrypto bcrypt, same format as Supabase's own hashes.
- Code: app.js `loadTeam`, `teamRowHTML`, `tempPassword`, `welcomeEmail`, `openWelcome`, `createWelcome`; api.js `API.rpc`; mock `rpc`. CSS `.team-who`, `.team-state`, `.team-act`, `.wl-meta`, `.wl-body`. The password is shown once and never stored in the app.
- This also closes the old open item about forgotten passwords: Reset Password replaces the SQL reset.

Josh, mid-chat (screenshot of one imported entry): "the collected date was incorrectly entered as 1/18/26 instead of 11/18/26. i fixed the date but it is still incorrectly showing that it has been open for 229 business days"
- Cause: the spreadsheet import set created_at and touched_at from the typed collection date (Jan 18). Fixing the date in the app didn't move touched_at, and aging counts from touched_at.
- Fix in the app: `followUpFrom(e)` uses the later of touched_at and the collection date (midnight local). Used by `ageLevel`, the age pill and the "oldest touched" sort. Only this one entry had a stamp before its collection date.
- sql/04-aging-floor.sql (a trigger so the stamp can't fall before the collection date, plus a fix for that row) was NOT applied: the connector's safety check refused the row update and the trigger-only retry was cancelled. Optional; the app fix covers the display.

Tests: 92 pass (was 60). New checks for the site flag, teammate view and edit rights, welcome email and reset (admin and phone), and aging.

## Patch 1.4 (Dec 3, 2026)

Josh asked how to change the "jgordon899" part of the address. He created the free GitHub organization Plex Dream Team (handle Plex-Dream-Team) and transferred the repository into it.

- New address: https://plex-dream-team.github.io/bat-tracker/
- config.js `repo` (used in the Ask Claude to Review text), 00-START-HERE.md and HANDOFF.md point to Plex-Dream-Team/bat-tracker.
- No database change; Supabase doesn't depend on the address.

## Patch 1.3 (Dec 3, 2026)

Josh: "when 'result in' gets clicked, there should be a confirmation that pops up, making sure it can't be easily done by mistake. the confirmation should make it clear that it will remove the row and that the action cannot be undone."

- Result In now opens "Remove This Entry?" in the aux dialog (app.js `resultIn`): the donor's name, then specimen, site and client; "Marking the result as in removes this row from the tracker for everyone, along with its notes and history."; "This can't be undone." in red; buttons "Yes, Remove It" (red, `.btn.danger-fill`) and "Cancel".
- Cancel has the focus (`autofocus`, and `openAuxHTML` now focuses any `[autofocus]`), so Enter or Escape cancels.
- `confirmResultIn` deletes right away. The 1.0 Undo toast and delayed delete (`delTimers`, `finishDelete`, the pagehide flush) are gone, since the box says it can't be undone.
- Fixed: every pop-up (Add an Entry, confirmations, password, settings) sat in the top-left corner on a computer because the CSS reset removed `<dialog>` centering. Added `dialog{margin:auto}`.
- Tests: "Result In confirmation" block (asks first, wording, Cancel focused, Enter and Escape cancel, Yes removes, toast visible, box centered) and an Add Entry centering check. 65 passing with the sample PDF.

## Patch 1.2 (Dec 3, 2026)

Josh: "can we incorporate the attached plexus logo anywhere?"

- Sign-in card: the full Plexus Global logo at the top (`logo.png`, `.login-logo`, 200px wide), with "BAT Tracker" below a divider and the line "Drug Screening · Missing breath alcohol results".
- Header: the round P emblem (`emblem.png`, `.emb`, 34px on a white circle) replaces the checkmark square next to "BAT Tracker".
- Browser tab icon: the emblem.
- The full logo stays off the green header on purpose: its gray wordmark disappears on green.
- Tests: 55 passing without the sample PDF; screenshots of the sign-in card and header checked.

## Patch 1.1 (Dec 3, 2026)

Josh: "when i signed in i wasn't prompted to change my password. i thought the passwords i created would be temporary." 1.0 only had Change Password in the name menu.

- First sign-in now opens "Choose Your Own Password" (app.js `openPw(true)`, `needsOwnPassword`, `PW_FORCED`). No Close button; Escape and clicking outside are blocked. At least 8 characters, typed twice.
- Saving calls `API.auth.setPassword`, which now also sets `pw_set: true` in the login's user metadata (api.js). No database change needed.
- The SQL password reset in HANDOFF.md now also clears `pw_set`, so a reset login gets the same prompt.
- Tests: new "Temporary password" block in tests/run-tests.py (mock flag `__MOCK_TEMP_PW__`). 59 passing with the sample PDF.

## Patch 1.0 (Dec 3, 2026, first version)

Built to replace the shared SharePoint Excel tracker for missing breath alcohol (BAT) results.

What it does:
- Email and password sign-in through Supabase for Josh (admin), John and Mayra. No Claude accounts needed, which was Josh's requirement since Mayra has no Claude plan.
- The tracker list, sorted by collection site with the background alternating at each new site (from Josh's Excel formula). Sort by client, oldest collected, oldest touched or donor. Filters for client, site and status, a Needs Follow-Up toggle and search.
- Stacked cells so all 13 fields fit with no sideways scrolling; cards below 1120px wide.
- Statuses New, Left Voicemail, Requested, Escalate. Notes are a log on each entry, stamped by the database with the signed-in name and time. Adding a note can change the status in the same step. History shows every note, status change and who added the entry. People can remove their own notes.
- Follow-up aging in business days since the last note or status change: amber at 2, red at 5, adjustable by the admin.
- Result In removes the entry, with 7 seconds to Undo (replaced by a confirmation in 1.3). No archive (Josh: "we don't need a historical record").
- Add an Entry: drop the results PDF to fill donor, collected, specimen, account and client, site phone, collector and site code; page 4 shows zoomed to the donor section for the handwritten DOB. Or paste the copy/paste template Josh has been using. "Last, First" flips; ALL CAPS gets title case; phones get dashes; duplicate specimen IDs are flagged. Sites are remembered by code, phone or name.
- Click any DOB, File #, specimen ID or phone to copy it.
- Download a Copy (CSV) for everyone. Change Password in the name menu.
- Admin Settings: client list (add, rename, remove), follow-up timing, team display names.
- Suggestion Box, spec v1.2, ported from Task Hub Patch 1.21. Differences recorded in HANDOFF.md.

Why some things are the way they are: see HANDOFF.md, Context and Decisions. Josh's answers on Dec 3: File Number is typed by hand from GDM; COUNTY OF KINGS 11135419 is DOT and 11141116 is NON DOT; statuses come from notes on import; notes must wrap and everything must fit on screen.

Import: the 13 entries from the SharePoint sheet came in through a private SQL file (not in the repo), with notes split into dated "Imported" log entries and status Left Voicemail where the latest note said voicemail.

Tests: tests/run-tests.py, 53 checks passing with the sample PDF (49 without). SQL checked with pglast and run against PGlite with stand-ins for auth and storage: re-runnable, seeds 13 entries and 68 clients, stamps names even when the page sends a forged one, blocks teammates from client edits, admin flags and Mark Done, blocks anonymous access, and deleting an entry removes its log.

Tried and dropped: a Claude artifact (needs Claude accounts), and Cloudflare Pages to keep the code private (couldn't confirm it's free with a private repo; Josh chose free and public).

## Feature Notes (Full Write-Ups Moved from HANDOFF.md on Dec 6, 2026)

Word for word as they stood at Patch 1.46. HANDOFF.md has the short, current version of each; if the two disagree, HANDOFF.md and the newer patch entries win.

### Marking Suggestions Done

6. Mark suggestion items done with `update public.suggestions set status = 'done', done_note = '...' where id = '...'` through the connector (as the database owner, so the admin-only rule doesn't block it). Fall back to `done <id>: <note>` lines for Paste Done Notes if that fails (Josh, Dec 3, 2026: "i don't want you to ask for permission to mark items as done. i just want you to do it once they are done." Standing approval, so don't ask. The safety check refused it once on Dec 3 before he'd said so in the chat; if it refuses, retry once citing this standing approval, then give him the done lines).
- Mark Suggestion Box items done as soon as they're fixed, without asking (Dec 3, 2026).

### Audit 1 Leftovers

- Audit 1 (Dec 6, 2026) was fixed in Patch 1.43, except A16 (leaked password protection), which Supabase offers only on the Pro plan; the project's warning stays until then. Not a bug. The remaining Supabase warnings are intended: admin_team, admin_temp_password, is_admin and my_name are callable by signed-in users on purpose (the first two check for the admin; access rules need the last two), and the three new indexes show as "unused" only because they're new.
- Database check after 1.43 passed (Dec 6, Josh OK'd it): adding entries, history lines, status records, note edits and admin settings all work; teammates can't change settings, clients or others' notes; signed-out visitors are blocked. The check rolls itself back.

### Site Local Time Idea

- Possible later: show each site's local time now, to help pick call times. Josh (Dec 3): don't trust the zone in ESP's collected time, "ESP always defaults to central time regardless", so base it on the state in Site City, State. (Both real PDFs seen so far had the right zone, PT for a Chico, CA site and CT for an Illinois site, but go with Josh.) Not built.

### Quest Site List

- Quest's Dec 3 list is in (Josh G, Dec 4, 8:42 AM on 1.29): 5,467 sites including 26 removed; 3 remembered team sites took Quest's names. His first try on 1.28 failed after 5,000 sites.
- Quest Site List (Patch 1.28, Josh: Quest emails the whole collection site network weekly; "the best way to easily log and associate all of the collection site codes with the names"). quest.js. Name menu, Quest Site List (shows "Latest: <date>"), opens a dialog with the latest list date, who uploaded it and when, a drop zone for the zip (or the .xlsx), and earlier uploads. Anyone can upload (Josh's choice), so the dialog and a bar under the toolbar (`#questBar`, always shown since Patch 1.30, Josh: "i want the upload box to always be there but with safeguards") make it obvious when this week's list is already in (since Patch 1.40 it lives in the green header as `#questTop`, between the pills and the icons, Josh: "could we move this to the top row instead? make sure all font is easily readable over the green bar". All its text is solid white, 13px or larger, no faded text; the Up to Date tag and the stale Upload button are white with green text, a stale list gets an amber "N Days Old" tag. At 1500px and under the "Uploaded by" line hides (it's in the hover text); at 1280 and under the date, the brand subtitle and "New List" hide. Under 1121px the header is too tight, so `#questTop` hides and the old `#questBar` below the list shows instead; `paintQuestStale` paints both. Before 1.40: the bar sat below the list since Patch 1.31, Josh: under the toolbar it crowded Add Entry): it shows the list date, who uploaded it and when, "Up to date. Only upload when Quest sends a newer one." (amber with "may not be in yet" past 8 days or before the first upload), an Upload New List button and a drop target (both open the dialog and run the upload there), and Details. The same or an older list is refused with who uploaded the current one (`quest_imports.list_date` is unique, so two people uploading at once can't double it). After an upload it lists sites added, removed (with Quest's new code and an "On the tracker" flag) and renamed; the first upload lists Quest's own "Removed from Prior Report" instead. Quest's name for a code wins everywhere a site name shows (Josh's choice; `siteName(e)`), and the import also renames the team's remembered sites by code, filling empty phones and cities, keeping emails. Typing a site code or dropping a PDF fills the name, phone and city from the list ("Site CA188 filled in from Quest's site list"). The list shows "Dropped from Quest's site list <date> (new code X)" and "Temporarily closed: <Quest's message>" under the site name, and the site's hours on hover. Quest's file is confidential (its terms limit it to staff and clients who need it): it lives only in quest_sites and quest_imports, readable only when signed in, and must never go in the repo, the kit or a chat-built SQL file; .gitignore blocks *.zip and CollSite*.
- Reading Quest's file (`readQuestFile`): unzip with fflate (vendor/fflate.min.js, loaded on demand), then parse the xlsx XML directly. Quest's real file prefixes every tag ("x:sheet", "x:row", matched with getElementsByTagNameNS("*", ...)) and its data cells have no column letters, so cells are placed by position (every row has all 31 cells). Columns are matched by header name (`QUEST_COLS`). The list date comes from the file name (CollSite_Export_YYYYMMDD). The real Dec 3 file: 5,441 sites, 26 removed, 7 temporarily closed, about 3 seconds in the browser.

### Public Repo and Donor Details

- The repo is PUBLIC. Never write real donor details (names, DOBs, specimen IDs, file numbers, collector names) from Josh's PDFs, screenshots or the tracker's data into anything committed: code, comments, tests, HANDOFF, CHANGELOG, commit messages. Use made-up examples. (Dec 4, 2026: a safety check caught a donor's name and DOB in Patch 1.31's notes before the push; earlier commits had three real donor names as test examples and a real specimen ID as placeholder text, scrubbed in 1.31. A code comment in Patch 1.32's first commit also named collectors before it was fixed minutes later. On Dec 4, with Josh's OK, the GitHub history was reset to one clean commit of the 1.32 code (force push), so the old versions are gone from the branch; GitHub may keep cached copies reachable only by exact commit ID until it cleans them up; Josh chose not to send the purge request to GitHub support. Don't bring it up again.) Before every commit, grep `git diff --cached` for each name, DOB and ID you've seen in Josh's files or screenshots this chat; the built-in FIRST_NAMES/SURNAMES dictionaries will match common names, which is fine. Quest's site list is confidential too (see Quest Site List).

### Sticky Search Bar

- Search bar stays on screen (Patch 1.39, Josh: "i also want this search bar to be accessible from wherever we are on the page"). On screens 700px and wider the filter bar sticks under the green header and the column headings stick under the bar; it gets a soft shadow once it's stuck. Phones scroll normally, because the bar wraps to several rows there and would cover most of the list.

### Logins

- Logins are created by Josh in Supabase (Authentication, Users, Add User, Create New User, Auto Confirm on), with a temporary password. On first sign-in a "Choose Your Own Password" screen opens and can't be closed until they pick one (Patch 1.1; truly so since 1.45, before that repeated Escape got past it; Josh expected the passwords to be temporary). Picking one sets `pw_set` in the login's user metadata. Later changes: name menu, Change Password. Public sign-up is turned off in Supabase (Josh confirmed Dec 6, 2026: "Allow new users to sign up" is off). This matters because every signed-in account can read everything.

### Site Emails

- Site emails (Patch 1.27, Josh: "somewhere where we can log email addresses for specific collection sites ... remembered ... even after entries are deleted"): "Site Email" in the entry form next to Site Phone. Stored only on the remembered site (`sites.email`), never on the entry, so it outlives entries like names and codes do. Several allowed, tidied to lowercase and separated by ", " (`fmtEmails`); a bad address or an email without a site name blocks the save. Filled in automatically when the site's name, phone or code comes up; clearing it on an existing entry clears the site's email (`ED.emailWas`). Shown under the phone, one per line with a mail icon, each click-to-copy, wrapping after the "@". Not searched since 1.42; in the CSV as Collection Site Email.

### Search

- What search covers (Patch 1.42, Josh picked each field from a list on Dec 4): donor name, file number, specimen ID, site name (`siteName`, so Quest's name), client name and client account number. Nothing else: not the DOB, the "No DOB on CCF" label, the collected date, site city, phone or email, the collector (1.41: "the search function doesn't need to point to collector names") or notes. `searchHit` builds the text from exactly those six. Placeholder "Name, ID, site, client", with the full list in its hover text; the box is 216px minimum so the placeholder isn't cut off at 1366. If Josh wants a field back, add it to `searchHit` and add `sq` to the element that shows it in `rowHTML`.
- Search highlighting (Patch 1.26, Josh: typing "mat" showed an entry and he had to hunt for what matched): `highlightSearch` runs after each render and wraps every match in a yellow `mark.hit`, but only inside elements marked `.sq` (the six searched fields, Patch 1.42), skipping buttons. Before 1.42 it highlighted anywhere in the row and added an "is in an older note" line (`.hit-note`) when a match was only in History; both are gone because notes aren't searched.

### Result In

- Result In (Patch 1.25, Josh: it "also serves as a way to delete"): the button reads "Result In" with a small "Removes Entry" line under it (`.got-l`), and its hover note says it removes the entry for everyone after a confirmation. There is no Undo; the confirmation (Patch 1.3) says it can't be undone.

### Statuses

- Statuses (Patch 1.33, Josh; Follow Up added in 1.35): New, Left Voicemail, Follow Up (`follow_up`, purple), Emailed Request (`emailed`), Faxed Request (`faxed`), Escalated to Quest (`escalate`, renamed from Escalate), Results Incoming (Fax) (`incoming_fax`), Results Incoming (Email) (`incoming_email`). Requested is gone; Josh picked new statuses for the two entries that had it (moved by id in the database, sql/10). The database check allows exactly these keys, so adding a status needs a migration plus `STATUSES` in app.js plus a `.status-sel.s-<key>` color. Colors: gray-blue new, amber voicemail, green emailed/faxed, red escalated, blue incoming. Since Patch 1.34 the status is a pill (`.status-face`, wraps onto two lines) with the real `<select>` invisible on top (`.status-sel`, opacity 0, same id and data-status), because a native dropdown can't wrap and long labels were cut off ("Results Incoming (Email)"); the change handler updates the pill at once.
- Statuses (Dec 3): New, Left Voicemail, Requested, Escalate. No "Received": once the result is in, the entry is deleted. Result In opens "Remove This Entry?" naming the donor, specimen, site and client, and saying it removes the row for everyone and can't be undone; Cancel has the focus so Enter or Escape cancels (Patch 1.3, Josh wanted it hard to do by mistake). There's no Undo afterward, to match that wording. How the clinic was reached (call, email, fax) goes in the note.

### Editing Notes

- Editing notes (Patch 1.34, Josh: "edit/remove notes as long as we are the ones who placed the note"): Edit on your own notes, in the notes cell and in History; opens the text in place (Save Note, Cancel, Ctrl+Enter, Esc), keeps the draft through live re-renders (`S.editEv`, `S.editDraft`), refuses an empty note, marks changed notes "edited". Only the author can edit (the admin too only edits their own); Remove is still author or admin. sql/11 applied Dec 4 (confirmed: edited_at column, policy, trigger).

### Header Pills

- Header pills (Patch 1.37, Josh: "clicking these pills at the top should take you to the applicable line items"): buttons (`[data-chip]`). "N pending" clears every filter; "N need follow-up" clears filters and turns on Needs Follow-Up. Both leave the Suggestion Box page if open and scroll to the toolbar. Since 1.38 (Josh: nothing showed which one was selected) the active one is filled in with a check and aria-pressed: pending (white, green text) when no filter is on, need follow-up (solid red) when that filter is on; any filter, search included, adds an outlined "Clear Filters ×" pill (`data-chip="clear"`).

### History

- History (Patch 1.33, Josh: "we don't need to indicate status changes anymore"): notes only. Status changes are still recorded in entry_events (and still count as a touch), just not shown. Before 1.33: notes and status changes (Patch 1.20). The "created" event still exists in the database (it drives nothing visible now); "Added by" under Status already says who added it. An entry with no notes or status changes has no History link.

### Aging

- Aging (Patch 1.7, Josh): the colored pill under the collection date counts business days since collection, skipping weekends and US federal holidays as observed (`collectionAge`, `holidaysFor`). Green (white pill, green outline) until the red mark, then red; red at 5 by default (Patch 1.12, Josh: "should only turn red once it reaches 5 business days ... green (but make sure it still stands out)"). No amber anymore. Admin Settings, Follow-Up Timing has Needs Follow-Up After (default 2, stored under the old key `amber` so no database change), Red After, and Hide After a Note For (`snooze`, default 2, 0 turns it off; Patch 1.36). Needs Follow-Up = at least `amber` business days since collection AND no note in the last `snooze` business days (Josh, Dec 4: "Once a note is made indicating that a reach-out effort was made, let's have the entry leave Needs Follow-Up for 2 business days, then reappear"). Only notes count, not status changes. A snoozed entry that's otherwise old enough shows "Back in Needs Follow-Up <date>" under its age count (`snoozedUntil`, `lastNoteAt`). Needs Follow-Up uses the same age. The count has no ceiling: Josh thought it capped at 30 (Dec 3), but his two oldest entries (collected 10/20/2026) were exactly 30 business days old that day. Josh cares more about time since collection than time since the last touch. Before 1.7 it counted business days since the last note or status change. The Status column shows "Added by <name> · <date>" until someone adds a note or changes the status, then "Touched by <name> · <date>" (Patch 1.9, Josh). Names are the display names in Admin Settings, Team (Josh G, Mayra C, John A).
- `followUpFrom` (Patch 1.5) now only feeds the Oldest Touched sort, since the colored age counts from collection (1.7).
- A typo in an imported collection date left touched_at on the wrong date, so fixing the date didn't fix the age (229 business days). Aging now uses `followUpFrom`.

### Sorting

- Sorting (Patch 1.8): every column header sorts, first click A to Z (oldest first for dates), second Z to A. Each person's sort is saved on their own computer under their login (`bat.sort.<user id>`), so Josh's and Mayra's never collide; only entries are shared. The Sort dropdown stays for narrow screens.

### Self-Updating

- Self-updating (Patch 1.13, Josh: having to press Ctrl+F5 to see updates "is not ideal"): the tracker stays open all day, so tabs kept old code after a push. Now it reads `version.json` with no caching at start, every 5 minutes and when the tab comes back into view. If the build differs, a green line under the toolbar says "A new version of the tracker is ready. It'll switch over on its own when you're not busy." with Update Now. It reloads by itself when the tab is in the background or untouched for a minute, and only if no pop-up is open, no box has the cursor and no textarea holds unsent text. It loads `index.html?u=<build>` so the browser can't reuse its saved page, then removes `?u=` from the address. `sessionStorage` `bat.updTried` stops a reload loop if the host is still serving the old files: after one try per build it waits for Update Now. Tabs on 1.12 or older don't have this, so everyone needed one last Ctrl+F5 to get 1.13. The Refresh button (1.8, made to apply updates in 1.14) was removed in Patch 1.20: Josh found Ctrl + F5 the surest way and wanted that "indicated very clearly". A green strip under the toolbar (`#hardRefresh`) says "Want to be sure you're on the latest? Press [Ctrl] + [F5] to reload the newest version and everyone's latest changes. Updates also arrive on their own." with key caps (`HARD_KEYS`; Mac shows Cmd + Shift + R). No icon: a refresh icon there looked clickable (Josh, Patch 1.21), so keep the strip plain text. The update line and the reconnecting banner point to Ctrl + F5 too. Automatic updates still run.

### Live Data

- Live data: entries update for everyone through Supabase realtime. The line under the toolbar shows Live (green) or reconnecting (amber) and when it last updated. When the connection drops (sleep, Wi-Fi or VPN blip, long background tab), saves still work and it reconnects and reloads on its own; the amber banner says to press Ctrl + F5 if it doesn't clear. Since Patch 1.46 a connection down for 20 seconds is restarted (`liveWatch`, every 5 seconds while the tab is visible, and when the computer comes back online), with a full refresh each time, so the list stays current even where live connections are blocked. `API.subscribe` is safe to call again. Every failed refresh retries after `RETRY_MS` (`syncFailed`).

### Duplicates

- Duplicates (Patch 1.16, Josh: the specimen ID "is always a unique identifier"): `checkDup` compares `specKey` (uppercase, no spaces or dashes, no leading zeros) against every other entry as the ID is typed, pasted or read from a PDF. A match shows a red box under Drug Specimen ID naming the donor and collection date, with Open That One (new entries only), and the entry can't be saved, new or edited. Before 1.16 the warning sat above the Add button and a second click added it anyway.

### DOB Zoom

- DOB is needed because clinics always ask for it on follow-up calls. It's usually on page 4 of the results PDF (the custody form, CCF), often handwritten, so it isn't read automatically. The app shows page 4 zoomed to just the Date of Birth line beside the DOB box (Patch 1.6, Josh wanted it tighter than the donor section): `dobBox` finds the words "Date of Birth" in the page text; on scans it reads the page with OCR (`ocrDobBox`, Tesseract.js 5.1.1 in vendor/ocr, about 11 MB, loaded only when a scanned CCF comes up and started as soon as one is chosen; runs on the computer, nothing uploaded) over `OCR_AREA` (right side, middle) and finds "Date of Birth" (Patch 1.18). That was needed because the paper CCF and the electronic eScreen eCCF put the DOB in different places (form-relative y about 0.65 vs 0.58). Fallback if reading fails: `scanInfo` (form outline plus `DOB_IN_FORM`, measured on the paper copy), and the hint says it's a best guess; `DOB_BOX` is the last resort. The label match (`findDobLabel`, Patch 1.23) accepts anything within 2 edits of "of birth" (`editDistIn`) across up to 3 words on one line ending in the "birth" word, however the reader split or glued them ("ofBith", "Dateof Birth"). If the label isn't found at a size, landmark backups run on the same read before trying the next size (Patch 1.24, Josh's idea): `anchorDobBox` finds "Evening"/"Daytime" (within 2 edits; the reader found "Evening" or "Evenina" on every real CCF at every size) and zooms to the right end of that row (`DOB_COLS` x 0.64 to 0.95), or else finds the collection date (from the Collected box) on the right side of the form and zooms just below it, since the DOB row sits directly under the donor's date on every layout seen. The hint then says which landmark was used (`page._dobHow` "anchor", `page._ocrBy` "row" or "date"). Tested alone (label matching switched off) on all four real CCFs: both backups landed on the DOB line every time. If nothing is found at 3x, it reads again at 2x and 4x. Misreads differ from computer to computer because each browser draws the page slightly differently: Josh's download_7/8 failed on his machine but read fine in the cloud browser, while his other PDFs worked for him. Across five render sizes on the real PDFs the 1.23 match finds the label 24 of 25 times (1.22's: 19). The reader gets 2 minutes to load (was 30 seconds), starts loading when Add an Entry opens, the preview says when it's still loading, and a fallback names the reason and offers Try Reading Again (`#pvRetry`). Tried and dropped: converting the drawn page to pure black and white before reading (14 of 25, worse). The name menu shows "Version <APP_BUILD>" so Josh can say which version he's on. The form doesn't wait for it: the cursor goes to Date of Birth right away and the preview says "Reading the CCF to find the date of birth…". Typing a DOB adds the slashes (04271983 to 04/27/1983).

### CCF Page

- CCF page (Patch 1.11, Josh: the DOB page is sometimes on page 5, or missing): `findDobPage` checks pages 3 on, best match first: "Date of Birth" (or DOB) plus custody form wording, then "Date of Birth" alone, then custody form wording alone, then a scanned page with no text (4 first, then 5, skipping any whose DOB spot is mostly solid gray: the lab's Copy 1 has Step 5 grayed out, the MRO Copy 2 has it filled in; Patch 1.15). The preview opens and zooms there and says "The CCF is on page 5 of this PDF" when it isn't page 4; on a scan it says to check it's the CCF. No match: the header reads "No DOB on the CCF", the box "No DOB on the CCF" under Date of Birth is ticked, and the DOB placeholder reads "Not on the CCF". Anyone can tick it by hand too (a CCF with the DOB left blank). Typing a DOB unticks it; ticking clears the DOB. Saved in `entries.dob_missing`; the list shows a gray italic "No DOB on CCF" instead of the amber "Add DOB", and the CSV's DOB column says "No DOB on CCF".

### PDF Autofill

- PDF autofill reads pages 1 and 2 (real text) in the browser with pdf.js. The file is never uploaded or saved. It fills donor (flipped to First Last), collected, specimen ID, account (and so the client), site phone, collector and site code. Site names aren't in the PDF; the app remembers code to name once someone types it (table `sites`, also matched by phone or name).

### Backwards Names

- Patch 1.61: rebuilt on Census name frequencies (`names.js`, `nameOdds`, `NAME_ODDS`) and asks on every PDF or paste fill, including a re-upload that gives back the saved name. See the Patch 1.61 entry.
- Backwards names (Patch 1.11, Josh asked after "Garza Sofia" came in reversed): when a name with no comma looks last name first, an amber box under Donor Name asks "Is this name backwards?" with Change to <flipped> and Keep <as is>. Save waits until one is picked. It asks when the name is typed, pasted or read from a PDF, never just from opening an existing entry. Names with a comma are checked too, after the flip (Patch 1.15): Josh's real PDF had "SOFIA , GARZA", entered backwards upstream, which flipped to "Garza Sofia" without a question. `reversedName` uses two built-in lists in app.js (`FIRST_NAMES`, `SURNAMES`; common US and Hispanic names, plus nicknames like Freddy). It asks only when the first word is a surname or not a known first name and the next word is a known first name; names that work both ways ("Thomas James", "Jordan Ramos") are left alone. If it misses a name or asks wrongly, add the word to the right list.

### Site City and State

- Site city and state (Patch 1.17, Josh: helps them know the best times of day to call): "Site City, State" in the entry form, next to Collection Site, tidied by `fmtCity` ("elk grove village il" to "Elk Grove Village, IL"). The PDF's text doesn't have the site address, but the CCF does: when a PDF is dropped and the site has no remembered city, `siteCityFromCcf` reads the CCF page (its text if it has any, otherwise by OCR over `SITE_AREA`), finds the "G. Collection Site Address" label and takes the first "City, ST 12345" line after it (`siteCityFromLines`, state checked against `US_STATES`), and fills the box in green (Patch 1.19, Josh). Requiring the label keeps the employer's address in Step 1A out. The box shows "Reading the CCF…" meanwhile and never overwrites anything typed. Right on all three real PDFs (Elk Grove Village, IL; Chico, CA; Stockton, CA). Otherwise it's typed once per site: saved on the entry (`site_city`) and the remembered site (`sites.city`), filled in automatically when that site's name, code or phone comes up, and shown under the site name with a pin (`cityOf` falls back to the site's city, so older entries for that site show it too). Sites with no city show Add City. Not searched since 1.42; in the CSV as Collection Site City/State. The time zone is already in the collected time. Saves go through `saveTolerant`, which drops a column the database says it lacks and retries; the toast says what wasn't kept.

### Site Name and Site Box

- Site name and the Site Box (Patch 1.39, Josh: "if the collection site name or the city/state cannot be pulled from the upload, then it should be searching for it like it does with the DOB"). `siteFromCcf` reads the same CCF box once and returns `{name, city}`; `siteNameFromLines` takes the text after (or the line under) "Collection Site Address/Name", strips codes, digits and "Collector"/"Clinic ID" tails, and needs 2 to 8 real words. The name is only trusted when the city read on the same pass worked, so handwriting gibberish never fills in. It fills Collection Site only when that box is empty (Quest's name still wins later through `siteName`). When the name or city can't be read (older paper CCFs where the clinic hand-wrote box G, like Josh's download_7/8), `ED.siteMissing` is set, the drop line says so, and the preview shows a primary Site Box button (`#pvSite`) that switches the zoom (`ED.view` "dob" or "site") to `siteBox`: OCR finds the "Collection Si" label and zooms from just above it to about 6 lines below, left two thirds of the form; fallback y 0.21 to 0.40. The button then reads Date of Birth to switch back. Checked on the real PDFs: the four printed CCFs fill name and city; download_7/8 leave both empty and show the Site Box prompt.

### Welcome Emails

- Welcome and reset emails (Patch 1.5): Admin Settings, Team. The app makes a temporary password (Plex-XXXX-XXXX), saves it through the admin-only `admin_temp_password` function, and opens a mailto email in Josh's Outlook. Not sent automatically, because Supabase's free email only reaches Supabase team members and Josh won't pay for SMTP. The password is shown once and never stored.

### Site Flag

- Site flag (Patch 1.5): when the sort isn't Collection Site, sites with more than one pending entry show "N at This Site" under the collector; clicking filters to that site and clears other filters. Josh wanted callers to see when one clinic has several pending.

### Saving Only Changes

- The entry form saves only what was changed in it (Patch 1.43, Audit 1 A2): `openEntry` keeps `ED.start` (from `formRow()`, with the client as saved on the entry) and `saveEntry` sends just the fields that differ, so a teammate's change to another field (usually the status) while the form is open isn't undone. If both change the same field, the later save wins. No changes means no database write.
- An entry whose account isn't on the client list keeps its saved client name when edited (1.43, A1, `ED.clientOrig` in `paintClientRes`). Removing a client from the list really does leave old entries alone now, as its toast says.

### Second PDF

- A second PDF dropped in the same form (Patch 1.46): if its specimen ID (or donor) differs from the first PDF's, the form goes back to how it was before the first PDF (`ED.snap`, `pdfSnap`, `pdfUndo`), then fills from the new one. Things typed after the first PDF, like the DOB and file number, belong to the first donor and are cleared. The same PDF again keeps them. Things typed before the first PDF are kept.

### Testing

`python3 tests/run-tests.py` (331 checks as of 1.46, including tests/audit2.py; `ONLY=audit2` runs just those in about 30 seconds. `python3 tests/live-reconnect.py <repo> drop|close|refuse 60` checks the live connection with the real Supabase library against a fake server; run it after touching `API.subscribe`, `onLive` or `liveWatch`. Older count: 258 with SAMPLE_PDF; the PDF run waits for the reader and prints how the DOB was found and how long it took) serves the repo locally and runs the real app against `tests/mock-api.js` (has quest_sites and quest_imports, `query` and `upsertMany`; set `window.__MOCK__.noDobCol = true` or `missingCols = ['entries.site_city']` to act like a migration hasn't run), an in-memory database that copies the triggers (name stamps, status log, admin-only rules). It checks layout at 1920, 1366, 1024 and 440 wide (no sideways scrolling), sign-in, banding, notes and stamps, status changes, filters, Result In and Undo, template paste, ambiguous clients, duplicate specimen IDs, PDF autofill (with SAMPLE_PDF), the suggestion box for admin and teammate, toasts above sheets, and admin settings. Screenshots go to `tests/out/`; look at them. tests/make_test_pdfs.py makes made-up custody forms in tests/out/ (form-text, form-scan, form-p5, form-scan-p5, form-none, and from 1.15 form-gray; laid out like the real MRO copy) (needs reportlab and pdftoppm, both in the cloud session) for the page 4 zoom checks. The SQL was also run against PGlite (Postgres in WASM) with stand-ins for Supabase's auth and storage schemas.

### Migrations

- Database functions for the admin: `admin_team()` and `admin_temp_password(target, pw)` (sql/03). Migrations so far: 01 to 13 applied (13 by Claude, Dec 6) (12 by Claude through the connector, first try) (Josh ran 04 to 06 and 11 in the SQL Editor; Claude applied 07 to 10 through the connector). For 11 the connector's approval question timed out twice before Josh ran it himself on Dec 4. Next file is `14-...sql`. Tests swap in `window.__BAT_API__`.

### App.js Map

- app.js: state `S` (entries, events, clients, sites, filters `S.f`), `render()` and `rowHTML()` for the list, `SORTS`, `sortEntries`, `headHTML` (clickable headers), `loadMySort`/`saveMySort`, `groupKey` (banding), `paintSync` (Live line), `HARD_KEYS`/`hardKeysHTML` (Ctrl + F5 strip), `ageLevel` ("green" or "red"), `needsFollowUp` and `businessDaysSince`, `openEntry` and `saveEntry` (the entry dialog), `parseTemplate` (paste), `parseResultPdf`, `pdfLines`, `paintPreview`, `findDobPage`, `ocrWorker` (`OCR_STATE`), `ocrQueued`, `editDistIn`, `findDobLabel`, `anchorDobBox` (`DOB_COLS`), `ocrDobBox` (`OCR_AREA`), `scanInfo` (`DOB_IN_FORM`) and `dobBox` (`page._dobHow`: text, read or guess) (PDF; `ED.dobPage`, `ED.dobHow`), `reversedName`, `askName` (`ED.nameOk`, `ED.nameAsk`) and the name lists, `parseDob` and `dobAutoSlash` (DOB), `resolveClient`, `fixName`, `titleCase`, `fmtPhone`, `resultIn` and `confirmResultIn` (confirm, then delete), `collectionAge`, `holidaysFor`, `businessDaysBetween` (aging), `followUpFrom` (Oldest Touched sort), `siteMoreHTML` and `showSite` (site flag), `renderSettings` (admin), `teamRowHTML`, `openWelcome`, `createWelcome` and `welcomeEmail` (Team tab emails), `checkDup` and `specKey` (duplicates), `siteName` (Quest name wins), `fmtCity`, `cityOf` (falls back to Quest's city), `emailOf`, `fmtEmails`, `badEmails`, `siteFromCcf` (name and city in one read; `siteCityFromCcf` wraps it), `siteNameFromLines`, `siteCityFromLines`, `siteBox` (the Site Box zoom), the sticky-bar measurer after the fDue listener (sets `--topH` and `--barH` on the page root, toggles `.bar.stuck`), `ocrRead` (shared reader, cached per page and area), `saveTolerant` and `rememberSite(code, name, phone, city)`, `exportCsv`, live updates via `onLive` (reloads changed tables after 250 ms).

### Escape and Dialogs

- Blocking a dialog's `cancel` event doesn't stop Escape for good: Chrome closes the dialog after a few Escapes in a row with no click between them (from 1.12 to 1.43 the suggestion sheet could be closed this way; nothing was lost, it went to Drafts). Stop the Escape keydown itself, as sugg.js does since 1.44. The forced Choose Your Own Password screen (`#auxDialog`, `PW_FORCED`) had the same hole until 1.45; it now stops the key and reopens itself if the browser closes it any other way. A test that presses Escape once misses this; press it six times.

### Smaller Lessons

- A test that counted back 2 weekdays from today failed only on weekends (only 1 business day had passed). Date tests should use the app's own `businessDaysSince` to pick dates.
- Supabase's SQL tool can pause to ask Josh to confirm a statement (it did for a DO block that writes and then rolls back). If the question goes unanswered, the tool can't be called again in that turn; tell Josh and wait.
- The preview's hint starts out with the "Zoomed to the date of birth" text before anything loads, so a test waiting for that text passes instantly. Wait for something that only appears after the work is done.
- A test screenshot of the DOB zoom came out blank because the reader was still working; the PDF test now waits for the hint to change.

### Old Code After a Push

- Browsers kept an old app.js after a push, so a fixed screen still looked broken (1.9 test). Script tags now carry `?v=<APP_BUILD>`. That wasn't enough: Josh still saw 1.11 an hour after 1.12 shipped because his tab had simply stayed open (live data means nobody reloads). Patch 1.13's version check fixes that. If something looks unchanged right after a push, wait up to 15 minutes or click Update Now.

### Connector Refusals

- The connector's safety check refused a bulk update on `entries`, adding a column (sql/06) and marking suggestions done (all Dec 3) until Josh approved in the chat. Reads work. Writes went through once Josh approved them in the chat. Marking suggestions done has his standing approval (never ask); for other database changes, if refused, use SQL files and tell him. Don't try to get around it; write the SQL file and let Josh run it.

### Real PDFs

- The DOB zoom was first checked on a real results PDF on Dec 3 (Patch 1.15): pages 1 and 2 text, page 3 the lab's copy (Step 5 grayed), page 4 the MRO copy as a scan, form at x 0.096 to 0.909 and y 0.05 to 0.855 of the page. The old fixed box pointed at blank space. If another real PDF zooms wrong, ask Josh to attach it, copy it to /home/claude/private (never the repo) and run `python3 tests/check-real-pdfs.py <path>` (about 30 seconds; prints the page, how the DOB was found, timing and the site city, and writes <name>-zoom.png next to the PDF; look at it). `MODE=nolabel` tests the landmark backups alone, `MODE=dateonly` only the collection-date one. The full suite with `SAMPLE_PDF=<path>` also works. Then and adjust `DOB_IN_FORM` or the outline thresholds in `scanInfo`.
- Pending results (Patch 1.31, a 2-page PDF Josh sent Dec 4): page 1 the Result Detail table and page 2 the CCF scan, no MRO report. `parseResultPdf` takes the donor ("Last, First" in mixed case) and the collection date ("MM/DD/YYYY PT", no time) from page 1's row under the "Donor Name ... Collected" header; `findDobPage` checks page 2 too, but only when it's a scan (page 2 with text is the MRO report). Phone and collector aren't in a pending PDF's text; Quest's list fills the phone, and since Patch 1.32 the collector is read off the CCF: `collectorFromCcf` OCRs `COLLECTOR_AREA` (left half, middle) at sizes 3, 2.5, 4 and 3.5, `collectorFromWords` finds the "(PRINT) Collector's Name" label and takes the words just above it (between the label's left edge and the date boxes), dropping fragments and repeats, and `voteWord` settles first and last name across the reads (a shorter reading inside a longer one counts toward the longer). One read alone misread on two of five real CCFs; the vote got all five right. Runs only when the PDF text has no collector; the box shows "Reading the CCF…" and never overwrites typing.
- Real PDFs seen so far (Dec 3): one paper federal CCF (MRO copy on page 4, lab copy grayed on page 3), two eScreen federal eCCFs (lab copy grayed on page 4 and MRO copy on page 5; MRO copy on page 4), and one non-DOT "Forensic Drug Testing Custody and Control Form" eCCF (page 4; its page 2 is a lab report, not an MRO report; its site address is box F, not G). Three different DOB positions; only reading the scan handles all of them. On page 2, "Collection Site: <code> <city>, <ST>" is the client's address in the next column, not the site's; never read the site city from there. Some results put a ZIP in the code spot (download_5, 7 and 8); since 1.39 `parseResultPdf` drops a bare 5-digit code unless `questOf` knows it (Quest codes have letters, like CA186). A fixed position, even inside the form outline, can't serve both; reading the scan can.

## Older Patches at a Glance

Moved from HANDOFF.md in Patch 1.44, word for word.

| Patch | Date | What |
|---|---|---|
| 1.65 | Dec 16, 2026 | Audit 4: a second tab no longer cuts off someone mid-entry at 10 hours; a failed Don't Count removal no longer hides the next one from the Clinic Report; clinics sharing a name don't borrow or overwrite each other's details |
| 1.64 | Dec 14, 2026 | Sign-ins end 10 hours after the password is typed, on that computer only; a warning line 10 minutes before; the sign-in screen says why |
| 1.63 | Dec 11, 2026 | Typing a saved collection site name also fills its site code (then Quest's details), plus phone, city and email; all show the filled-in tint |
| 1.62 | Dec 10, 2026 | Fix: the Clinic Report said "isn't set up" because signed-in users had no permission to read the log (sql/20); permission errors now say so |
| 1.61 | Dec 10, 2026 | Backwards names: asks again when a re-uploaded PDF gives back a name saved last name first; judged by Census name lists (names.js) |
| 1.60 | Dec 10, 2026 | Clinic Report: every removed entry leaves a donor-free log line (site, client, dates, notes, escalated); report ranks sites or clients; Added by Mistake, Don't Count box |
| 1.59 | Dec 9, 2026 | Header counts follow the search and filters ("X of N pending"); the database refuses a second entry with the same specimen ID |
| 1.58 | Dec 9, 2026 | Audit 3: 5 fixes (suggestions send without live updates, a bad second PDF keeps the first, new entries stay in a filtered list, kept rows follow a new sort, a pill at zero stays while on) |
| 1.57 | Dec 9, 2026 | Simpler filtering: one Clear All Filters, x inside the search box, pills don't change the sort, pending is a plain count, N at This Site keeps other filters, Back to Previous View removed |
| 1.56 | Dec 9, 2026 | Follow Up waits 2 days; New waits until 3 business days after collection; each site's local time beside its city |
| 1.55 | Dec 9, 2026 | Back to Previous View after "N at This Site" restores filters, search, sort and your row |
| 1.38 | Dec 4, 2026 | Active header pill filled in with a check; Clear Filters pill when any filter is on |
| 1.37 | Dec 4, 2026 | Header pills are clickable: pending shows all, need follow-up turns on that filter |
| 1.36 | Dec 4, 2026 | A note takes an entry out of Needs Follow-Up for 2 business days (adjustable), with a "Back in…" date |
| 1.35 | Dec 4, 2026 | New status: Follow Up |
| 1.34 | Dec 4, 2026 | Statuses wrap instead of being cut off; edit your own notes (switches on once sql/11 is applied) |
| 1.33 | Dec 4, 2026 | New status list (Emailed Request, Faxed Request, Escalated to Quest, Results Incoming Fax/Email; Requested removed); History shows notes only |
| 1.32 | Dec 4, 2026 | Collector's name read off the CCF (Step 4) when the PDF text doesn't have it |
| 1.31 | Dec 4, 2026 | Quest bar moved below the list; 2-page pending results: donor and date from page 1, CCF on page 2; real donor details scrubbed from examples |
| 1.30 | Dec 4, 2026 | Quest upload bar always on the main page, with the current list, who uploaded it, Upload New List and drop target |
| 1.29 | Dec 4, 2026 | Fix: Quest upload failed on removed sites with no hours ("null value in column hours"); retry after an interrupted first upload counts as first |
| 1.28 | Dec 4, 2026 | Quest Site List: upload Quest's weekly zip; codes fill in names, phones, cities; added/removed/renamed shown; closures and hours |
| 1.27 | Dec 4, 2026 | Site Email field, remembered per site (survives removed entries), shown under the phone |
| 1.26 | Dec 4, 2026 | Search highlights exactly what matched; says when the match is in an older note |
| 1.25 | Dec 4, 2026 | Result In button says "Removes Entry" under the label, with a hover note |
| 1.24 | Dec 3, 2026 | DOB backups by landmarks: the Evening/Daytime Phone row, then just below the collection date |
| 1.23 | Dec 3, 2026 | DOB reader: fuzzy "Date of Birth" match, re-reads at other sizes, 2-minute load, reason plus Try Reading Again on failure; version in the name menu |
| 1.22 | Dec 3, 2026 | DOB reader tolerates small misreads ("ofBith"); fixed the non-DOT Forensic CCF |
| 1.21 | Dec 3, 2026 | Removed the refresh icon from the Ctrl + F5 strip (looked clickable) |
| 1.20 | Dec 3, 2026 | History leaves out "added the entry"; Refresh button replaced by a clear Ctrl + F5 instruction |
| 1.19 | Dec 3, 2026 | Reads the site's city and state from the CCF's Collection Site Address when it isn't remembered |
| 1.18 | Dec 3, 2026 | Reads scanned CCFs (OCR) to find the DOB on paper and electronic forms; form no longer waits on it |
| 1.17 | Dec 3, 2026 | Site City, State field; remembered per site and shown under the site name |
| 1.16 | Dec 3, 2026 | Duplicate specimen IDs flagged in red under the field and blocked from saving |
| 1.15 | Dec 3, 2026 | DOB zoom finds the form on scans (fixed on Josh's real PDF); skips the lab's grayed copy; name question also for comma names |
| 1.14 | Dec 3, 2026 | Refresh also switches to a waiting new version |
| 1.13 | Dec 3, 2026 | Open tabs find new versions on their own and update when nobody is busy; no more Ctrl+F5 |
| 1.12 | Dec 3, 2026 | Age count green until 5 business days, then red; suggestion sheet closes only from Close; Add Another or Close after sending |
| 1.11 | Dec 3, 2026 | Asks before saving a name that looks last name first; finds the CCF on page 4 or 5, or marks "No DOB on CCF" |
| 1.10 | Dec 3, 2026 | Script links carry the version so browsers load new code on a normal refresh |
| 1.9 | Dec 3, 2026 | "Added by Mayra C" until someone works an entry, then "Touched by Josh G" |
| 1.8 | Dec 3, 2026 | Click column headers to sort (A to Z, then Z to A), saved per person; Live line with Refresh |
| 1.7 | Dec 3, 2026 | Colored age counts business days since collection (no weekends or federal holidays), shown under the collection date |
| 1.6 | Dec 3, 2026 | Page 4 zooms to just the Date of Birth line; slashes go in as you type a DOB |
| 1.5 | Dec 3, 2026 | Site flag "N at This Site"; teammates edit only their own suggestions; welcome email and reset password; aging can't start before the collection date |
| 1.4 | Dec 3, 2026 | Moved to the Plex Dream Team GitHub organization; new address |
| 1.3 | Dec 3, 2026 | Result In asks for confirmation (can't be undone); pop-up boxes centered |
| 1.2 | Dec 3, 2026 | Plexus Global logo on the sign-in card; emblem in the header and browser tab |
| 1.1 | Dec 3, 2026 | Temporary passwords: first sign-in requires choosing your own |
| 1.0 | Dec 3, 2026 | First version: logins, tracker, PDF autofill, notes log, statuses, follow-up aging, suggestion box, admin settings |
