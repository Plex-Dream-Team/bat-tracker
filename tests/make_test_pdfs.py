"""Makes fake custody-form PDFs in tests/out/ for the page 4 Date of Birth zoom (Patch 1.6).
All details are made up. form-text.pdf has real text on page 4; form-scan.pdf has page 4 as a picture only
(like a scanned form), so the app has to use its fixed box. Patch 1.11 adds form-p5.pdf (CCF pushed to page 5,
with an extra text page 4), form-scan-p5.pdf (page 4 text, page 5 a scan) and form-none.pdf (3 pages, no CCF). Patch 1.15 lays the
form out like a real MRO copy (smaller and lower on the page) and adds form-gray.pdf (page 4 the lab's copy with
Step 5 grayed out, page 5 the MRO copy).
Needs reportlab and pdftoppm; skipped if missing."""
import os, subprocess, sys, tempfile

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out")


def page4(c, W, H, gray=False):
    # A CCF laid out like the real MRO copy Josh tested (Dec 3, 2026): the form's outline sits at
    # x 0.096 to 0.909 and y 0.05 to 0.855 of the page (top-left origin), smaller and lower than a full page.
    T = lambda f: H - H * f  # top-origin fraction to PDF y
    c.setLineWidth(1.2)
    c.rect(W * 0.0964, T(0.8548), W * (0.9085 - 0.0964), H * (0.8548 - 0.0505))
    c.setFont("Helvetica-Bold", 8)
    c.drawString(W * 0.11, T(0.07), "FEDERAL DRUG TESTING CUSTODY AND CONTROL FORM (made-up data)")
    # G. Collection Site Address, laid out like the paper CCF (Patch 1.19); the employer address above must be ignored
    c.setFont("Helvetica", 7.5)
    c.drawString(W * 0.11, T(0.16), "A. Employer Name, Address: Sample Employer, 5 Oak Ave, Concord, CA 94519")
    c.drawString(W * 0.11, T(0.273), "G. Collection Site Address:")
    c.setFont("Helvetica-Bold", 7.5)
    c.drawString(W * 0.26, T(0.273), "Sample Test Clinic")
    c.drawString(W * 0.26, T(0.287), "100 Main St")
    c.drawString(W * 0.26, T(0.301), "Springfield, IL 62701-1234")
    c.setFont("Helvetica", 7.5)
    c.drawString(W * 0.11, T(0.325), "STEP 2: COMPLETED BY COLLECTOR")
    for f in (0.12, 0.25, 0.33, 0.42, 0.51, 0.62, 0.75):
        c.line(W * 0.0964, T(f), W * 0.9085, T(f))
    # Step 4 collector's printed name above its label (Patch 1.32), made-up name
    c.setFont("Helvetica", 7)
    c.drawString(W * 0.11, T(0.432), "STEP 4: CHAIN OF CUSTODY - INITIATED BY COLLECTOR AND COMPLETED BY TEST FACILITY")
    c.setFont("Helvetica", 10)
    c.drawString(W * 0.20, T(0.468), "Alex Rivera")
    c.drawString(W * 0.43, T(0.468), "12 / 03 / 2026")
    c.setFont("Helvetica", 6)
    c.drawString(W * 0.16, T(0.482), "(PRINT) Collector's Name (First, MI, Last)")
    c.drawString(W * 0.44, T(0.482), "Date (Mo./Day/Yr.)")
    c.setFont("Helvetica", 7)
    c.drawString(W * 0.11, T(0.515), "STEP 5: COMPLETED BY DONOR")
    c.setFont("Helvetica", 9)
    c.drawString(W * 0.79, T(0.538), "11/25/2026")
    c.setFont("Helvetica", 5.5)
    c.drawString(W * 0.80, T(0.548), "Date (Mo/Day/Yr)")
    c.setFont("Helvetica", 7)
    c.drawString(W * 0.47, T(0.581), "Daytime Phone No. (555) 555-0100")
    c.drawString(W * 0.736, T(0.581), "Date of Birth")
    c.setFont("Helvetica", 9)
    c.drawString(W * 0.826, T(0.578), "01/02/1980")
    c.setLineWidth(0.6)
    c.line(W * 0.82, T(0.583), W * 0.8925, T(0.583))
    c.setFont("Helvetica", 5.5)
    c.drawString(W * 0.835, T(0.595), "(Mo/Day/Yr)")
    c.setFont("Helvetica", 6.5)
    c.drawString(W * 0.11, T(0.61), "After the Medical Review Officer receives the test results for the specimen identified by this form...")
    c.drawString(W * 0.30, T(0.84), "COPY 2 - MEDICAL REVIEW OFFICER COPY")
    if gray:  # the lab's copy: Step 5 blacked out in solid gray
        c.setFillGray(0.55); c.rect(W * 0.0964, T(0.62), W * (0.9085 - 0.0964), H * (0.62 - 0.51), stroke=0, fill=1); c.setFillGray(0)


def scan_page(c, W, H, gray=False):
    from reportlab.lib.pagesizes import letter
    from reportlab.pdfgen import canvas
    with tempfile.TemporaryDirectory() as d:
        src = os.path.join(d, "p.pdf")
        c2 = canvas.Canvas(src, pagesize=letter); page4(c2, W, H, gray); c2.save()
        subprocess.run(["pdftoppm", "-r", "150", "-png", "-singlefile", src, os.path.join(d, "p")], check=True)
        c.drawImage(os.path.join(d, "p.png"), 0, 0, W, H)


def build_pending(path):
    """Patch 1.31: a pending result is 2 pages: page 1 the result detail table, page 2 the CCF scan (no MRO report)."""
    from reportlab.lib.pagesizes import letter
    from reportlab.pdfgen import canvas
    W, H = letter
    c = canvas.Canvas(path, pagesize=letter)
    c.setFont("Helvetica-Bold", 12); c.drawString(W * 0.38, H - 70, "Result Detail Report")
    c.setFont("Helvetica", 8)
    for x, t in [(0.05, "Primary ID"), (0.17, "Donor Name"), (0.33, "Reported"), (0.43, "Test Reason"), (0.58, "Testing Status"), (0.72, "Account #"), (0.83, "Collected")]:
        c.drawString(W * x, H - 110, t)
    for x, t in [(0.05, "CAD0000001"), (0.17, "Testcase, Penny"), (0.43, "RANDOM"), (0.58, "Collected"), (0.72, "11135419"), (0.83, "12/03/2026 PT")]:
        c.drawString(W * x, H - 124, t)
    c.drawString(W * 0.45, H - 170, "Specimen ID: 1000501")
    c.drawString(W * 0.10, H - 230, "Collection Site: TST03")
    c.showPage()
    scan_page(c, W, H)
    c.showPage(); c.save()


def build(path, scan, before=3, ccf=True):
    from reportlab.lib.pagesizes import letter
    from reportlab.pdfgen import canvas
    W, H = letter
    c = canvas.Canvas(path, pagesize=letter)
    for n in range(1, before + 1):
        c.setFont("Helvetica", 12); c.drawString(72, H - 72, f"Test page {n} (made-up data)"); c.showPage()
    if not ccf:
        c.save(); return
    if scan == "gray-then-real":  # page 4 the lab's grayed copy, page 5 the MRO copy
        scan_page(c, W, H, gray=True); c.showPage(); scan_page(c, W, H)
    elif scan:
        scan_page(c, W, H)
    else:
        page4(c, W, H)
    c.showPage(); c.save()


def main():
    try:
        import reportlab  # noqa: F401
    except ImportError:
        print("reportlab missing; skipping"); return 1
    os.makedirs(OUT, exist_ok=True)
    build(os.path.join(OUT, "form-text.pdf"), scan=False)
    build(os.path.join(OUT, "form-scan.pdf"), scan=True)
    build(os.path.join(OUT, "form-p5.pdf"), scan=False, before=4)
    build(os.path.join(OUT, "form-scan-p5.pdf"), scan=True, before=4)
    build(os.path.join(OUT, "form-none.pdf"), scan=False, ccf=False)
    build(os.path.join(OUT, "form-gray.pdf"), scan="gray-then-real")
    build_pending(os.path.join(OUT, "form-pending.pdf"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
