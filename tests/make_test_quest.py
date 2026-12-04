"""Makes made-up Quest collection site lists for the tests (Patch 1.28), laid out like Quest's real weekly export:
a zip holding one .xlsx with the sheets Non-Disclosure, CollSite_Export (31 columns), Removed from Prior Report.
The real list is Quest's confidential information and must never be committed; these are fake.
Writes tests/out/CollSite_Export_20261126_Complete.zip (week 1) and CollSite_Export_20261203_Complete.zip (week 2:
TST60 removed with new code TST99, TST61 and TST62 added, TST02 renamed, TST03 temporarily closed). Week 2 is also
written the way Quest's real file is (x: prefixed tags, no column letters on data cells)."""
import os, zipfile, io, re
from openpyxl import Workbook

def quest_style(xlsx_bytes):
    """Make the file look like Quest's real export (Patch 1.28): every tag prefixed "x:" and no column letters on
    data cells. Quest's file broke the first reader in both ways."""
    src = zipfile.ZipFile(io.BytesIO(xlsx_bytes)); out = io.BytesIO(); dst = zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED)
    main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
    for n in src.namelist():
        b = src.read(n)
        if n == "xl/workbook.xml" or n == "xl/sharedStrings.xml" or n.startswith("xl/worksheets/sheet"):
            x = b.decode("utf-8").replace('xmlns="%s"' % main, 'xmlns:x="%s"' % main)
            x = re.sub(r'<(/?)(?![?!])([A-Za-z][\w]*)(?=[\s>/])', lambda m: "<" + m.group(1) + "x:" + m.group(2), x)
            if n.startswith("xl/worksheets/sheet"):
                x = re.sub(r'(<x:row r="(\d+)".*?</x:row>)', lambda m: m.group(1) if m.group(2) == "1" else re.sub(r'(<x:c) r="[A-Z]+\d+"', r"\1", m.group(1)), x, flags=re.S)
            b = x.encode("utf-8")
        dst.writestr(n, b)
    dst.close(); return out.getvalue()

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out")
HDR = ["Collection Site Code", "Name", "Last Updated ", "Temp closed", "Address 1", "Address 2", "City", "County", "State", "ZIP Code",
       "Phone Number", "Fax Number", "Blood Alc Collection", "NIDA Collection", "SAP Collection", "Observed Collection", "eBreath Alcohol",
       "Hair Collection", "Oral Fluid Collection", "Oral Fluid POCT Collection", "BFW", "Urine POCT Collection", "BFW w/Biometrics",
       "Electronic CCF", "Regulated Electronic CCF", "HRS Electronic CCF flag", "Appointment Scheduling", "Hours of Operation", "Site Type",
       "New", "Temp Closure Message"]
RM_HDR = ["Collection Site Code", "Name", "Address 1", "Address 2", "City", "County", "State", "ZIP Code", "Phone Number", "Fax Number", "Site Type", "New Site Code"]

def site(i, name=None, closed=False):
    code = "TST%02d" % i
    return [code, name or "Test Quest Clinic %d" % i, "11/03/2026", "Y" if closed else "N", "%d Main St" % (100 + i), "", "Springfield", "Sangamon", "IL",
            "62701", "555-300-%04d" % i, "", "N", "Y", "N", "Y", "Y", "N", "N", "N", "N", "N", "N", "Y", "Y", "N", "N", "M-F 8:00 am-4:00 pm",
            "Preferred", "", "SITE_RENOVATION|Closed for renovation|Closed 12/1 through 12/14" if closed else ""]

def build(path, rows, removed, quest_like=False):
    wb = Workbook(); nd = wb.active; nd.title = "Non-Disclosure"; nd.append(["Terms and Conditions (made-up test file)"])
    ws = wb.create_sheet("CollSite_Export"); ws.append(HDR)
    for r in rows: ws.append(r)
    rm = wb.create_sheet("Removed from Prior Report"); rm.append(RM_HDR)
    for r in removed: rm.append(r)
    wb.create_sheet("Legend").append(["Column Header", "Description"])
    buf = io.BytesIO(); wb.save(buf); data = buf.getvalue()
    if quest_like: data = quest_style(data)
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr(os.path.basename(path).replace("_Complete.zip", "_Complete.xlsx").replace("CollSite_Export_", "CollSite Export_"), data)

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    week1 = [site(1, "Test Quest Clinic Main")] + [site(i) for i in range(2, 61)]
    rm1 = [["TST70", "Test Quest Clinic 70", "170 Main St", "", "Springfield", "Sangamon", "IL", "62701", "555-300-0070", "", "Preferred", ""]]
    build(os.path.join(OUT, "CollSite_Export_20261126_Complete.zip"), week1, rm1)  # 1.29: first import includes removed-sheet rows (no hours column)
    week2 = [site(1, "Test Quest Clinic Main"), site(2, "Test Quest Clinic Two Renamed"), site(3, closed=True)] + [site(i) for i in range(4, 60)] + [site(61), site(62)]
    removed = [["TST60", "Test Quest Clinic 60", "160 Main St", "", "Springfield", "Sangamon", "IL", "62701", "555-300-0060", "", "Preferred", "TST99"]]
    build(os.path.join(OUT, "CollSite_Export_20261203_Complete.zip"), week2, removed, quest_like=True)
    print("ok")
