"""SMT proofs over mathematical day numbers. See docs/INVARIANTS.md for the TS link."""
from z3 import And, Bool, If, Implies, Int, Ints, Not, Or, Solver, sat, unsat


def prove(name, domain, property_):
    solver = Solver()
    solver.add(domain)
    if solver.check() != sat:
        raise AssertionError(f"{name} has no admissible inputs")
    solver.add(Not(property_))
    result = solver.check()
    if result != unsat:
        raise AssertionError((name, solver.model() if result == sat else result))
    print("proved", name)


# applicationWindow and windowState. Missing values are separate from invalid dates.
a, b, t, o, r = Ints("open close today ord report")
opening = Int("opening")  # 0 absent, 1 invalid, 2 valid
closing, today, release = Bool("closing"), Bool("today_valid"), Bool("release")
fixed = And(opening == 2, closing, Not(release), a <= b)
conditional = And(opening == 0, closing, release)
dated = Or(fixed, conditional)
UNKNOWN, UPCOMING, OPEN, CLOSED = range(4)
window = If(Not(And(dated, today)), UNKNOWN,
            If(t > b, CLOSED, If(conditional, UNKNOWN, If(t < a, UPCOMING, OPEN))))
domain = And(opening >= 0, opening <= 2)
prove("only a fixed inclusive interval is open", domain,
      (window == OPEN) == And(fixed, today, a <= t, t <= b))
prove("conditional deadline cannot imply opening", And(domain, conditional),
      window == If(And(today, t > b), CLOSED, UNKNOWN))
prove("invalid intervals stay unknown", And(domain, Not(dated)), window == UNKNOWN)
prove("last open day and first closed day", And(fixed, today),
      And(Implies(t == b, window == OPEN), Implies(t == b + 1, window == CLOSED)))

# Follow recommendForSchool's early returns. Distinguish absence from malformed input.
status, ord_kind = Ints("status ord_kind")  # 0 unknown, 1 completed, 2 serving, 3 awaiting
report = Bool("published_report")
valid_ord = ord_kind == 2  # 0 missing, 1 malformed
inputs = And(domain, status >= 0, status <= 3, ord_kind >= 0, ord_kind <= 2)
conflict = Or(And(status == 1, ord_kind != 0, Or(Not(valid_ord), o > t)),
              And(status == 2, valid_ord, o <= t))
LACK, WAIT, CHECK, PREPARE, NOW, RESERVE = range(6)


def first_match(cases, default):
    for condition, outcome in reversed(cases):
        default = If(condition, outcome, default)
    return default


result = first_match([
    (Or(Not(today), status == 0, And(window == OPEN, conflict)), LACK),
    (conditional, If(window == CLOSED, WAIT, CHECK)),
    (Not(fixed), LACK),
    (status == 1, If(window == OPEN, NOW, If(window == UPCOMING, PREPARE, WAIT))),
    (status == 3, If(window == OPEN, CHECK, If(window == UPCOMING, PREPARE, WAIT))),
    (Not(valid_ord), LACK),
    (Or(Not(report), r - o <= 0), If(window == CLOSED, WAIT, CHECK)),
    (window == OPEN, RESERVE),
    (window == UPCOMING, PREPARE)
], WAIT)
apply, reserve = result == NOW, result == RESERVE
prove("exact immediate application predicate", inputs,
      apply == And(fixed, today, a <= t, t <= b, status == 1,
                   Or(ord_kind == 0, And(valid_ord, o <= t))))
prove("exact reservation predicate", inputs,
      reserve == And(fixed, today, a <= t, t <= b, status == 2,
                     valid_ord, report, t < o, o < r))
prove("preparation requires an upcoming fixed window", inputs,
      Implies(result == PREPARE, And(fixed, today, t < a)))
prove("waiting requires a passed deadline", inputs,
      Implies(result == WAIT, And(dated, today, t > b)))
prove("missing evidence precludes positive application advice", inputs,
      Implies(Or(Not(today), status == 0, Not(dated)), result == LACK))
prove("actions require an open window and are exclusive", inputs,
      And(Not(And(apply, reserve)), Implies(Or(apply, reserve), And(fixed, a <= t, t <= b))))
prove("completed status cannot apply with a contradictory ORD", inputs,
      Implies(apply, Or(ord_kind == 0, And(valid_ord, o <= t))))
prove("reservation advice requires future ORD strictly before reporting", inputs,
      Implies(reserve, And(report, valid_ord, t < o, o < r)))
prove("same-day and later ORD never trigger reserve advice", And(inputs, o >= r), Not(reserve))

# An independent, declarative classification used by lib/invariants.test.ts.
lack = Or(status == 0, Not(today), Not(dated),
          And(fixed, status == 2, Not(valid_ord)),
          And(window == OPEN, Or(And(status == 1, ord_kind != 0, Or(Not(valid_ord), t < o)),
                                And(status == 2, valid_ord, o <= t))))
prepare = And(window == UPCOMING, Or(status != 2, And(valid_ord, report, o < r)))
spec = first_match([
    (lack, LACK), (window == CLOSED, WAIT), (prepare, PREPARE),
    (And(window == OPEN, status == 1), NOW),
    (And(window == OPEN, status == 2, report, o < r), RESERVE)
], CHECK)
prove("all six action outcomes agree with the classification", inputs, result == spec)

# Intersections are half-open for arithmetic. A plotted inclusive day occupies one unit.
start, end, d = Ints("axis_start axis_end day")
left = If(a > start, a, start)
right = If(b + 1 < end, b + 1, end)
visible = And(a <= b, start < end, a < end, b >= start)
prove("clipped bars have positive width and cannot overflow", visible,
      And(left >= start, right > left, (left - start) + (right - left) <= end - start))
prove("bars preserve exactly the covered dates", visible,
      And(left <= d, d < right) == And(a <= d, d <= b, start <= d, d < end))
prove("exclusive calendar end preserves deadline", a <= b,
      And(a <= d, d <= b) == And(a <= d, d < b + 1))
prove("exactly one deadline band on days 0 through 7", True,
      sum(If(And(b - t >= lo, b - t <= hi), 1, 0) for lo, hi in [(0, 1), (2, 3), (4, 7)])
      == If(And(b >= t, b <= t + 7), 1, 0))
offset, length = Ints("monday_offset month_length")
weeks = (offset + length + 6) / 7
prove("minimal whole-week grid covers the month", And(offset >= 0, offset < 7, length >= 28, length <= 31),
      And(weeks >= 4, weeks <= 6, 7 * weeks >= offset + length, 7 * (weeks - 1) < offset + length))

# Inductive step for nextDeadline. -1 represents no candidate.
best, candidate = Ints("best candidate")
updated = If(And(candidate >= 0, Or(best == -1, candidate < best)), candidate, best)
prove("deadline fold retains the least nonnegative value", best >= -1,
      And(Or(updated == best, updated == candidate),
          (updated == -1) == And(best == -1, candidate < 0),
          Implies(best >= 0, And(updated >= 0, updated <= best)),
          Implies(candidate >= 0, And(updated >= 0, updated <= candidate))))


# A single autosave effect, with no interleaving between reading and writing.
# Integers identify raw stored strings. Zero represents an absent storage key.
raw, current, draft = Ints("last_read current draft")
readable, recovery_needed = Bool("readable"), Bool("recovery_needed")
copied, editing, skip = Bool("backup_copied"), Bool("editing"), Bool("skip_after_reset")
ready, in_range = Bool("hydrated"), Bool("dates_in_range")
known = And(readable, Or(Not(recovery_needed), copied))
can_save = And(ready, Not(editing), in_range, known, Not(skip))
after = If(can_save, If(current != raw, current, draft), current)
unprotected = Or(Not(readable), And(recovery_needed, Not(copied)))
prove("unreadable or unprotected plans survive autosave", unprotected, after == current)
prove("a changed key survives a stale autosave", current != raw, after == current)
prove("editing and reset leave storage alone during autosave", Or(editing, skip), after == current)
prove("a successful uncontested autosave stores the draft", And(can_save, current == raw), after == draft)
