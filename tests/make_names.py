"""Builds names.js (Patch 1.61): how common each first name and surname is, from the US Census Bureau's public-domain
name lists (1990 census: 4,275 female and 1,219 male first names, and the 10,000 most common surnames). reversedName in
app.js uses it to tell "Last First" from "First Last".

The lists come in the `names` package on PyPI (no install needed):
    pip download names --no-deps -d /tmp/names && tar xzf /tmp/names/names-*.tar.gz -C /tmp/names
    python3 tests/make_names.py /tmp/names/names-0.3.0/names > names.js

Each name is stored in a bucket: round(-4 * log10(percent)). A name in bucket b has about 10^(-b/4) percent of
people. Quarter-steps are plenty for comparing two orders of a name, and keep the file small."""
import math, os, sys

SRC = sys.argv[1]
SURNAMES_KEPT = 10000


def read(name):
    out = []
    for line in open(os.path.join(SRC, name)):
        p = line.split()
        if p: out.append((p[0].lower(), float(p[1])))
    return out


def bucket(pct):
    return max(0, round(-4 * math.log10(pct)))


first = {}
for f in ("dist.female.first", "dist.male.first"):
    for n, pct in read(f):
        first[n] = first.get(n, 0) + max(pct, 0.001) / 2   # each list is a share of half the people
last = {n: max(pct, 0.0005) for n, pct in read("dist.all.last")[:SURNAMES_KEPT]}


def pack(d):
    by = {}
    for n, pct in d.items(): by.setdefault(bucket(pct), []).append(n)
    return "|".join(f"{b}:{' '.join(sorted(by[b]))}" for b in sorted(by))


print("/* Patch 1.61: how common each first name and surname is, from the US Census Bureau's public-domain name lists")
print("   (1990: 5,494 first names, top 10,000 surnames). Made by tests/make_names.py; don't edit by hand. Each group is")
print("   \"b:names\"; a name in group b is held by about 10^(-b/4) percent of people. Used by reversedName in app.js. */")
print(f'var NAME_FREQ = {{ first: "{pack(first)}",')
print(f'  last: "{pack(last)}" }};')
