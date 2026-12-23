"""Generate docs/progress/milestones/Mxx.tasks.json from the work breakdown (heading 12)
and the exit checklist (heading 14) of each plan in docs/plans/.

Usage (from the repository root):
  python3 tools/delivery/gen_tasks.py            write files that have no progress yet
  python3 tools/delivery/gen_tasks.py --merge    keep progress of rows whose ids still exist
  python3 tools/delivery/gen_tasks.py --force    overwrite, dropping all progress
  python3 tools/delivery/gen_tasks.py --check    exit 1 if the committed structure differs
Optional positional arguments: plans folder, output folder.

Progress fields (status, passes, evidence, approvedBy, notes) belong to the agents and the
owner; every other field belongs to this generator. `pnpm check` runs `--check`, which is the real
guarantee that nobody rewrote a tasks file by hand (the edit hook cannot see Bash edits).

Owner stops (shared decisions 6.1, review D9):
- every milestone ends with an `Mxx-Close` owner stop; a plan's own final review stop
  becomes it, otherwise one is appended;
- M00 adds a conditional stop after T21 (a spike took a fallback); the plan's own Stop A after T29 is the reference-machine owner stop.
Output is deterministic: same plans, same bytes.
"""
import argparse
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
RULES = ("Agents may change only status, passes, evidence, approvedBy and notes. "
         "Never delete, reword or reorder items; add new items only with an owner decision.")
ROW_PROGRESS = ("status", "passes", "evidence", "approvedBy", "notes")
TOP_PROGRESS = ("status", "notes", "approvedBy")
INITIAL_ROW = {"status": "todo", "passes": False, "evidence": [], "approvedBy": None, "notes": []}
INITIAL_TOP = {"status": "not-started", "notes": [], "approvedBy": None}

# Owner stops the plans state in prose, added here (review D7, D9).
M00_T21_STOP = {
    "id": "M00-StopT21",
    "title": "REVIEW STOP (conditional): if S-01, S-07, S-08 or S-12 took a fallback, the owner is told "
             "and approves before T22 starts, because those four change later milestones. If none did, "
             "set it to skipped with the spike results as evidence.",
    "needs": ["M00-T21"],
    "condition": "S-01, S-07, S-08 or S-12 took a fallback",
}
M00_OWNER_TASKS = {"M00-T29"}  # T29 becomes an owner stop only if the plan has no stop row after it (today Stop A follows it).


def section(text, n):
    m = re.search(rf'^## {n}\..*?$(.*?)(?=^## {n + 1}\.|\Z)', text, re.M | re.S)
    return m.group(1) if m else ''


def parse_plan(f):
    """Rows of the work breakdown and the exit items, with `needs` still as source text."""
    t = f.read_text(encoding='utf-8')
    mid = f.name[:3]
    title = re.search(r'^# (.*)$', t, re.M).group(1)
    rows = []
    for line in section(t, 12).splitlines():
        if not line.startswith('|'):
            continue
        cells = [c.strip() for c in line.strip().strip('|').split('|')]
        if len(cells) < 2 or set(cells[0]) <= set('-: ') or cells[0] in ('#', 'Task'):
            continue
        idc = cells[0].replace('**', '').strip()
        body = cells[1].replace('**', '').strip()
        needs = cells[2].replace('**', '').strip() if len(cells) > 2 else ''
        low = idc.lower()
        optional = '(optional)' in low or body.lower().startswith('optional')
        is_stop = (low.startswith('stop') or low.startswith('review stop') or re.fullmatch(r'rs\d+', low)
                   or (low == 'checkpoint' and 'owner review' in body.lower()))
        if is_stop:
            idc = re.sub(r'(?i)review stop', 'Stop', idc)
            rid = f"{mid}-{idc.replace('(optional)', '').replace(' ', '')}"
            row = {"id": rid, "title": "REVIEW STOP: " + body, "src": needs, "kind": "owner-review"}
            if optional:
                row["optional"] = True
        else:
            tid = idc if idc.startswith('T') else f"T{int(idc):02d}" if idc.isdigit() else idc
            row = {"id": f"{mid}-{tid}", "title": body, "src": needs, "kind": "task"}
        rows.append(row)
    exits = []
    sec14 = re.split(r'\*\*Demo script', section(t, 14))[0]
    for i, m in enumerate(re.finditer(r'^(?:- \[ \]|\d+\.) (.*)$', sec14, re.M), 1):
        exits.append({"id": f"{mid}-X{i:02d}", "text": m.group(1).strip()})
    return mid, title, rows, exits


def add_owner_stops(mid, rows):
    """Close stop for every milestone, and the M00 extras."""
    if mid == 'M00':
        # If the plan's own table gains a stop row after T21 or T29, that row is used instead.
        def plan_has_stop_after(tid):
            return any(r["kind"] == "owner-review" and re.search(rf'\b{tid}\b', r["src"]) for r in rows)
        has_t21_stop = plan_has_stop_after('T21')
        for r in rows:
            if r["id"] in M00_OWNER_TASKS and not plan_has_stop_after(r["id"].split('-')[1]):
                r["kind"] = "owner-review"
        if not has_t21_stop:
            at = next((i for i, r in enumerate(rows) if r["id"] == "M00-T21"), None)
            if at is not None:
                stop = dict(M00_T21_STOP, src="", kind="owner-review")
                rows.insert(at + 1, stop)
                for r in rows:
                    if r["id"] == "M00-T22":
                        r["extra_needs"] = [stop["id"]]
    close_id = f"{mid}-Close"
    last = rows[-1] if rows else None
    if last and last["kind"] == "owner-review" and not last.get("optional"):
        plan_label = last["id"].split('-', 1)[1]
        last["id"] = close_id
        last["title"] = f"MILESTONE CLOSE (plan row {plan_label}): " + last["title"].removeprefix("REVIEW STOP: ")
    else:
        rows.append({"id": close_id, "kind": "owner-review", "src": "",
                     "title": "MILESTONE CLOSE: the owner approves the merged milestone (exit checklist with "
                              "evidence, reviewer verdict, demo). approvedBy records the approval."})
    close = rows[-1]
    close["needs"] = [r["id"] for r in rows[:-1]]
    close.pop("src", None)


def resolve_needs(mid, row, rows, all_ids):
    """Turn the source text into task ids. Returns (ids, note); note keeps text that is not ids."""
    if "needs" in row:
        return row["needs"], None
    text = row["src"].strip()
    own = [r["id"] for r in rows]
    before = own[:own.index(row["id"])]

    def by_number(n, prefix='T'):
        for rid in own:
            m = re.fullmatch(rf'{mid}-{prefix}0*(\d+)', rid)
            if m and int(m.group(1)) == n:
                return rid
        return None

    ids, unresolved = [], False
    if text in ('', '—', '-'):
        tokens = []
    else:
        tokens = [x.strip() for x in re.split(r',|\band\b', text) if x.strip()]
    for tok in tokens:
        got = None
        if tok.lower() == 'all':
            got = before
        elif m := re.fullmatch(r'T?(\d+) to T?(\d+)', tok):
            seq = [by_number(n) for n in range(int(m.group(1)), int(m.group(2)) + 1)]
            got = seq if seq and all(seq) else None
        elif m := re.fullmatch(r'T?(\d+)', tok):
            got = [by_number(int(m.group(1)))] if by_number(int(m.group(1))) else None
        elif m := re.fullmatch(r'([A-D])(\d+)', tok):
            got = [f"{mid}-{tok}"] if f"{mid}-{tok}" in own else None
        elif re.fullmatch(r'RS\d+|Stop\w*', tok):
            got = [f"{mid}-{tok}"] if f"{mid}-{tok}" in own else None
        elif m := re.fullmatch(r'M(\d+) (T\d+)', tok):
            other = f"M{int(m.group(1)):02d}"
            cand = [rid for rid in all_ids.get(other, [])
                    if re.fullmatch(rf'{other}-T0*{int(m.group(2)[1:])}', rid)]
            got = cand[:1] or None
        elif m := re.fullmatch(r'M(\d+)', tok):
            got = [f"M{int(m.group(1)):02d}-Close"]
        if got is None:
            unresolved = True
        else:
            ids += [g for g in got if g not in ids]
    ids += [g for g in row.get("extra_needs", []) if g not in ids]
    return ids, (text if unresolved else None)


def build_all(plans):
    parsed = [parse_plan(f) for f in sorted(plans.glob('M[0-9][0-9]-*.md'))]
    for mid, _, rows, _ in parsed:
        add_owner_stops(mid, rows)
    all_ids = {mid: [r["id"] for r in rows] for mid, _, rows, _ in parsed}
    docs = {}
    for (mid, title, rows, exits), f in zip(parsed, sorted(plans.glob('M[0-9][0-9]-*.md'))):
        tasks = []
        for r in rows:
            needs, note = resolve_needs(mid, r, rows, all_ids)
            t = {"id": r["id"], "title": r["title"], "needs": needs}
            if note:
                t["needsNote"] = note
            t["kind"] = r["kind"]
            for k in ("optional", "condition"):
                if k in r:
                    t[k] = r[k]
            t["status"] = "todo"
            t["evidence"] = []
            if r["kind"] == "owner-review":
                t["approvedBy"] = None
            tasks.append(t)
        exit_items = [{"id": x["id"], "text": x["text"], "passes": False, "evidence": []} for x in exits]
        docs[mid] = {"milestone": mid, "title": title, "plan": f"docs/plans/{f.name}",
                     "branch": f"milestone/m{int(mid[1:])}", "status": "not-started", "approvedBy": None,
                     "rules": RULES, "tasks": tasks, "exit": exit_items, "notes": []}
    return docs


def structure(doc):
    """The generator-owned part of a tasks file: progress fields removed."""
    def strip(row):
        return {k: v for k, v in row.items() if k not in ROW_PROGRESS}
    top = {k: v for k, v in doc.items() if k not in TOP_PROGRESS and k not in ("tasks", "exit")}
    return {**top, "tasks": [strip(t) for t in doc.get("tasks", [])], "exit": [strip(x) for x in doc.get("exit", [])]}


def has_progress(doc):
    for k, v in INITIAL_TOP.items():
        if doc.get(k, v) != v:
            return True
    for row in doc.get("tasks", []) + doc.get("exit", []):
        for k, v in INITIAL_ROW.items():
            if row.get(k, v) != v:
                return True
    return False


def merge(new, old):
    """Copy progress fields from old rows whose ids still exist. Returns ids of dropped rows with progress."""
    for k in TOP_PROGRESS:
        if k in old:
            new[k] = old[k]
    dropped = []
    for key in ("tasks", "exit"):
        prev = {r["id"]: r for r in old.get(key, [])}
        ids = {r["id"] for r in new[key]}
        for r in new[key]:
            if r["id"] in prev:
                for k in ROW_PROGRESS:
                    if k in prev[r["id"]]:
                        r[k] = prev[r["id"]][k]
        dropped += [i for i, r in prev.items() if i not in ids and has_progress({"tasks": [r]})]
    return dropped


def describe(old, new):
    """Short, deterministic list of structural differences for --check."""
    out = []
    so, sn = structure(old), structure(new)
    for k in sorted(set(so) | set(sn)):
        if k not in ("tasks", "exit") and so.get(k) != sn.get(k):
            out.append(f"  field {k}: {json.dumps(so.get(k), ensure_ascii=False)[:80]} -> "
                       f"{json.dumps(sn.get(k), ensure_ascii=False)[:80]}")
    for key in ("tasks", "exit"):
        a = {r["id"]: r for r in so[key]}
        b = {r["id"]: r for r in sn[key]}
        for i in a:
            if i not in b:
                out.append(f"  removed {i}")
        needs_only = []
        for i in b:
            if i not in a:
                out.append(f"  added {i}")
            elif a[i] != b[i]:
                fields = sorted(k for k in set(a[i]) | set(b[i]) if a[i].get(k) != b[i].get(k))
                if fields == ["needs"]:
                    needs_only.append(i)
                else:
                    out.append(f"  changed {i}: {', '.join(fields)}")
        if needs_only:
            out.append(f"  needs changed on {len(needs_only)} rows: {needs_only[0]} ... {needs_only[-1]}")
        if [r["id"] for r in so[key] if r["id"] in b] != [r["id"] for r in sn[key] if r["id"] in a]:
            out.append(f"  {key} reordered")
    return out


def dump(doc):
    return json.dumps(doc, ensure_ascii=False, indent=2) + "\n"


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('plans', nargs='?', default=str(ROOT / 'docs/plans'))
    ap.add_argument('out', nargs='?', default=str(ROOT / 'docs/progress/milestones'))
    mode = ap.add_mutually_exclusive_group()
    mode.add_argument('--check', action='store_true', help='compare structure with the committed files')
    mode.add_argument('--merge', action='store_true', help='keep progress of rows whose ids still exist')
    mode.add_argument('--force', action='store_true', help='overwrite even when a file has progress')
    args = ap.parse_args()
    plans, out = pathlib.Path(args.plans), pathlib.Path(args.out)
    docs = build_all(plans)

    if args.check:
        bad = 0
        for mid, doc in docs.items():
            path = out / f"{mid}.tasks.json"
            if not path.exists():
                print(f"{mid}: missing {path}")
                bad += 1
                continue
            old = json.loads(path.read_text(encoding='utf-8'))
            if structure(old) != structure(doc):
                print(f"{mid}: differs from the plan")
                print("\n".join(describe(old, doc)))
                bad += 1
        extra = sorted(p.name for p in out.glob('M[0-9][0-9].tasks.json') if p.name[:3] not in docs)
        for name in extra:
            print(f"{name}: no plan generates it")
            bad += 1
        print(f"check: {len(docs)} plans, {bad} files differ" if bad else f"check: {len(docs)} files match")
        return 1 if bad else 0

    out.mkdir(parents=True, exist_ok=True)
    refused = []
    for mid, doc in docs.items():
        path = out / f"{mid}.tasks.json"
        old = json.loads(path.read_text(encoding='utf-8')) if path.exists() else None
        if old is not None and has_progress(old) and not args.force:
            if not args.merge:
                refused.append(f"{mid}: has progress; use --merge to keep it or --force to drop it")
                continue
            dropped = merge(doc, old)
            if dropped:
                refused.append(f"{mid}: rows with progress would be dropped: {', '.join(dropped)} (use --force)")
                continue
        path.write_text(dump(doc), encoding='utf-8')
        kinds = [t["kind"] for t in doc["tasks"]]
        print(mid, kinds.count("task"), kinds.count("owner-review"), len(doc["exit"]))
    for r in refused:
        print("refused " + r, file=sys.stderr)
    return 1 if refused else 0


if __name__ == '__main__':
    sys.exit(main())
