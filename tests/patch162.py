"""Patch 1.62 checks (Clinic Report permission fix), called by run-tests.py. `ONLY=patch162 python3 tests/run-tests.py`
runs just these. sql/19 made clinic_log without granting the signed-in role access, so the report said "isn't set up"
when the real error was "permission denied". Made-up data only."""
import glob, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def sql_tables_without_grant():
    """Every table a sql/ file creates must be granted to `authenticated` in some sql/ file, or the app can't read it
    (row rules alone aren't enough; that's how 1.60 shipped broken)."""
    text = "\n".join(open(f).read() for f in sorted(glob.glob(os.path.join(ROOT, "sql", "*.sql"))))
    text = re.sub(r"--[^\n]*", "", text)
    made = set(re.findall(r"create table (?:if not exists )?public\.(\w+)", text, re.I))
    granted = set()
    for m in re.finditer(r"grant [^;]*? on ([^;]*?) to [^;]*authenticated", text, re.I | re.S):
        granted |= set(re.findall(r"public\.(\w+)", m.group(1)))
    return sorted(made - granted)


def run(b, page_for, check, OUT):
    print("Clinic Report permission fix (Patch 1.62)")
    missing = sql_tables_without_grant()
    check("every table made in sql/ is granted to signed-in users somewhere in sql/", not missing, missing)

    p, errs = page_for(b, 1366, 900); p.wait_for_selector(".row"); p.wait_for_timeout(200)
    cases = [
        ("permission denied for table clinic_log", "isn't allowed to read the Clinic Report"),
        ("Could not find the table 'public.clinic_log' in the schema cache", "isn't set up in the database yet"),
        ('relation "public.clinic_log" does not exist', "isn't set up in the database yet"),
        ("Failed to fetch", "Couldn't load the report. Failed to fetch"),
    ]
    for err, want in cases:
        p.evaluate("(m) => { window.__realQuery = window.__realQuery || API.query; API.query = async () => { throw new Error(m); }; }", err)
        p.click("#meBtn"); p.click('[data-menu="report"]'); p.wait_for_selector("#crBody .hint, #crBody p"); p.wait_for_timeout(150)
        body = p.inner_text("#crBody")
        check(f'"{err[:40]}" shows "{want}"', want in body, body)
        if "allowed" in want: p.screenshot(path=os.path.join(OUT, "p162-permission-1366.png"))
        p.click("[data-aux-close]"); p.wait_for_timeout(100)
    p.evaluate("() => { API.query = window.__realQuery; }")
    p.click("#meBtn"); p.click('[data-menu="report"]'); p.wait_for_selector("#crBody .cr-list, #crBody .hint"); p.wait_for_timeout(150)
    check("with the permission in place the report opens normally", "isn't" not in p.inner_text("#crBody") and "Couldn't" not in p.inner_text("#crBody"))
    check("no page errors", not errs, errs)
    p.context.close()
