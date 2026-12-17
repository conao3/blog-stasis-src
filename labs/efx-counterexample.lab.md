---
title: EFX 3人と8アイテムの総当たり実験
description: 3人と8個のアイテムで全6,561通りの配分をPythonで総当たりし、EFX配分が24→16→8→0と消える様子と任意配分の失格理由を確かめます。
locales:
  en:
    title: EFX 3-Agent 8-Item Exhaustive Check
    description: Exhaustively test all 6,561 allocations of 8 items among 3 agents in Python and watch EFX solutions drop from 24 to 16 to 8 to 0.
distro: alpine-micropython
network: offline
runCommand: python3 efx.py 777
entryFile: efx.py
showEditor: true
showPreview: false
hideBadge: true
---

# lang:ja

## 6,561通りの総当たりと任意配分の確認

各コードブロックの「実行」を押すと、そのまま端末で実行されます (MicroPython 組み込み済み、オフライン完結)。

1. 代表配分 `Ay | BCCx | AB` の1個除去を確認する

```sh
python3 efx.py
```

2. 3人の例外3個組を順に7点へ上げて `24 -> 16 -> 8 -> 0` を確かめる

```sh
python3 efx.py 555
python3 efx.py 755
python3 efx.py 775
python3 efx.py 777
```

3. 8個から1個外した7個の制限例を試す (`y` や `A1` でも確認可能)

```sh
python3 efx.py 777 x
```

4. 任意の配分 (`A1 A2 B1 B2 C1 C2 x y` の所有者8文字) の失格理由を見る

```sh
python3 efx.py why acbcbbba
```

エディタタブで `efx.py` の点数定数を書き換えて「保存して実行」を押すと、独自の評価関数で全6,561通りを試せます。

# lang:en

## Brute-Force All 6,561 Splits in Your Browser

Click Run on any command block below to execute it directly in the terminal (MicroPython built in, offline).

1. Inspect the 4 single-item removals on `Ay | BCCx | AB`:

```sh
python3 efx.py
```

2. Raise each agent's special triple to 7 (`24 -> 16 -> 8 -> 0`):

```sh
python3 efx.py 555
python3 efx.py 755
python3 efx.py 775
python3 efx.py 777
```

3. Drop one item to check the 7-item boundary (also try `y` or `A1`):

```sh
python3 efx.py 777 x
```

4. Explain why any 8-character owner string fails EFX:

```sh
python3 efx.py why acbcbbba
```

Open the Editor tab to edit the score constants in `efx.py` and press Save & Run to test your own valuation table.

```file:efx.py
#!/usr/bin/env python3
"""EFX 3-agent 8-item counterexample verifier (arXiv:2604.18216 Section 3.1).

Items order (0..7): A1 A2 B1 B2 C1 C2 x y

Usage:
  python3 efx.py                 Show 1-item removal check on Ay | BCCx | AB
  python3 efx.py 777             Check all 3^8 = 6,561 allocations (triple scores for a,b,c)
  python3 efx.py 777 x           Check all 3^7 = 2,187 allocations dropping one item
  python3 efx.py why acbcbbba    Explain why a custom 8-char allocation fails EFX
"""

import sys

ITEMS = ("A1", "A2", "B1", "B2", "C1", "C2", "x", "y")
TYPES = ("A", "A", "B", "B", "C", "C", "x", "y")
AGENTS = ("a", "b", "c")

# Stage 1 pair scores (edit these to try your own valuation table)
SCORE_OWN_Y = 6      # Ty  (a: Ay)
SCORE_OTHER_PAIR = 5 # UV  (a: BC)
SCORE_OWN_X = 4      # Tx  (a: Ax)
SCORE_OTHER_Y = 3    # Uy, Vy (a: By, Cy)
SCORE_OWN_OTHER = 2  # TU, TV (a: AB, AC)
SCORE_SINGLE = 1     # single item, same-type pair, Ux, Vx, xy


def score_bundle(agent, mask, triple_score):
    if mask == 0:
        return 0
    has_a = (mask & 0b00000011) != 0
    has_b = (mask & 0b00001100) != 0
    has_c = (mask & 0b00110000) != 0
    has_x = (mask & 0b01000000) != 0
    has_y = (mask & 0b10000000) != 0
    has_two = (mask & (mask - 1)) != 0

    if agent == 0:
        has_t, has_o1, has_o2 = has_a, has_b, has_c
    elif agent == 1:
        has_t, has_o1, has_o2 = has_b, has_a, has_c
    else:
        has_t, has_o1, has_o2 = has_c, has_a, has_b

    val = SCORE_SINGLE
    if has_two:
        if has_t and has_y and SCORE_OWN_Y > val:
            val = SCORE_OWN_Y
        if has_o1 and has_o2 and SCORE_OTHER_PAIR > val:
            val = SCORE_OTHER_PAIR
        if has_t and has_x and SCORE_OWN_X > val:
            val = SCORE_OWN_X
        if (has_o1 or has_o2) and has_y and SCORE_OTHER_Y > val:
            val = SCORE_OTHER_Y
        if has_t and (has_o1 or has_o2) and SCORE_OWN_OTHER > val:
            val = SCORE_OWN_OTHER
    if has_o1 and has_o2 and has_x and triple_score > val:
        val = triple_score
    return val


def build_tables(triple_scores):
    v = [[score_bundle(ag, m, triple_scores[ag]) for m in range(256)] for ag in range(3)]
    max_rem = [[0] * 256 for _ in range(3)]
    min_rem = [[0] * 256 for _ in range(3)]
    for ag in range(3):
        vag = v[ag]
        mx_ag = max_rem[ag]
        mn_ag = min_rem[ag]
        for m in range(1, 256):
            mx = -1
            mn = 999
            for k in range(8):
                bit = 1 << k
                if m & bit:
                    vr = vag[m ^ bit]
                    if vr > mx:
                        mx = vr
                    if vr < mn:
                        mn = vr
            mx_ag[m] = mx
            mn_ag[m] = mn
    return v, max_rem, min_rem


def mask_names(mask):
    names = [ITEMS[k] for k in range(8) if (mask >> k) & 1]
    return " ".join(names) if names else "-"


def mask_types(mask):
    s = "".join(TYPES[k] for k in range(8) if (mask >> k) & 1)
    return s or "-"


def parse_triple_spec(spec):
    if len(spec) != 3 or any(ch not in "567" for ch in spec):
        sys.stderr.write("error: triple spec must be 3 digits from 5, 6, 7 (e.g. 555, 755, 775, 777)\n")
        sys.exit(2)
    return (int(spec[0]), int(spec[1]), int(spec[2]))


def show_demo():
    # Representative allocation: a: A1 y | b: B1 C1 C2 x | c: A2 B2
    m0 = (1 << 0) | (1 << 7)
    m1 = (1 << 2) | (1 << 4) | (1 << 5) | (1 << 6)
    m2 = (1 << 1) | (1 << 3)
    v0 = score_bundle(0, m0, 7)
    vb = score_bundle(0, m1, 7)

    print("Representative allocation (triple = 777):")
    print(f"  a: {mask_names(m0):<12} (v_a = {v0})")
    print(f"  b: {mask_names(m1):<12} (v_b = {score_bundle(1, m1, 7)})")
    print(f"  c: {mask_names(m2):<12} (v_c = {score_bundle(2, m2, 7)})")
    print()
    print(f"Check a's view of b's bundle (v_a(a) = {v0}, v_a(b) = {vb}):")
    ok_cnt = fail_cnt = 0
    for k in range(8):
        if (m1 >> k) & 1:
            rem = m1 ^ (1 << k)
            v_rem = score_bundle(0, rem, 7)
            if v0 >= v_rem:
                ok_cnt += 1
                status = f"OK (<= {v0})"
            else:
                fail_cnt += 1
                status = f"FAIL (> {v0})"
            print(f"  remove {ITEMS[k]:<2} -> {mask_names(rem):<10} : v_a = {v_rem}  [{status}]")
    ef1 = "YES" if (v0 >= vb or ok_cnt > 0) else "NO"
    efx = "YES" if fail_cnt == 0 else "NO"
    print(f"Result (a -> b): EF1 = {ef1}, EFX = {efx} (violations: {fail_cnt})")


def check_one(assign_str, spec):
    if len(assign_str) != 8 or any(ch not in "abc" for ch in assign_str):
        sys.stderr.write("error: allocation must be 8 chars of a/b/c for A1 A2 B1 B2 C1 C2 x y (e.g. acbcbbba)\n")
        sys.exit(2)
    tv = parse_triple_spec(spec)
    bundles = [0, 0, 0]
    for k, ch in enumerate(assign_str):
        bundles["abc".index(ch)] |= 1 << k

    print(f"Allocation {assign_str} (triple = {spec}):")
    for i in range(3):
        print(f"  {AGENTS[i]}: {mask_names(bundles[i]):<16} (v_{AGENTS[i]} = {score_bundle(i, bundles[i], tv[i])})")

    efx_viol = 0
    ef1_ok = True
    for i in range(3):
        vi = score_bundle(i, bundles[i], tv[i])
        for j in range(3):
            if i == j or bundles[j] == 0:
                continue
            mj = bundles[j]
            any_ok = vi >= score_bundle(i, mj, tv[i])
            for k in range(8):
                if (mj >> k) & 1:
                    rem = mj ^ (1 << k)
                    v_rem = score_bundle(i, rem, tv[i])
                    if vi < v_rem:
                        efx_viol += 1
                        print(
                            f"  EFX fail: {AGENTS[i]} (score {vi}) envies {AGENTS[j]} "
                            f"after removing {ITEMS[k]} -> {mask_names(rem)} (score {v_rem})"
                        )
                    else:
                        any_ok = True
            if not any_ok:
                ef1_ok = False
    print(f"Summary: EFX = {'YES' if efx_viol == 0 else 'NO'} (violations: {efx_viol}), EF1 = {'YES' if ef1_ok else 'NO'}")


def run_search(spec, drop_name=""):
    tv = parse_triple_spec(spec)
    drop_k = -1
    if drop_name:
        if drop_name not in ITEMS:
            sys.stderr.write(f"error: unknown item '{drop_name}' (valid: {' '.join(ITEMS)})\n")
            sys.exit(2)
        drop_k = ITEMS.index(drop_name)

    v, max_rem, min_rem = build_tables(tv)
    v0, v1, v2 = v
    mx0, mx1, mx2 = max_rem
    mn0, mn1, mn2 = min_rem
    bits = [1 << k for k in range(8) if k != drop_k]
    n_act = len(bits)
    total = 3 ** n_act

    efx_cnt = 0
    ef1_cnt = 0
    shapes = []
    seen = set()

    def dfs(idx, b0, b1, b2):
        nonlocal efx_cnt, ef1_cnt
        if idx == n_act:
            s0, s1, s2 = v0[b0], v1[b1], v2[b2]
            if (
                s0 >= mx0[b1] and s0 >= mx0[b2]
                and s1 >= mx1[b0] and s1 >= mx1[b2]
                and s2 >= mx2[b0] and s2 >= mx2[b1]
            ):
                efx_cnt += 1
                shape = f"a:{mask_types(b0)} | b:{mask_types(b1)} | c:{mask_types(b2)}"
                if shape not in seen:
                    seen.add(shape)
                    shapes.append(shape)
            if (
                (s0 >= v0[b1] or s0 >= mn0[b1]) and (s0 >= v0[b2] or s0 >= mn0[b2])
                and (s1 >= v1[b0] or s1 >= mn1[b0]) and (s1 >= v1[b2] or s1 >= mn1[b2])
                and (s2 >= v2[b0] or s2 >= mn2[b0]) and (s2 >= v2[b1] or s2 >= mn2[b1])
            ):
                ef1_cnt += 1
            return
        bit = bits[idx]
        dfs(idx + 1, b0 | bit, b1, b2)
        dfs(idx + 1, b0, b1 | bit, b2)
        dfs(idx + 1, b0, b1, b2 | bit)

    dfs(0, 0, 0, 0)
    print(f"triple = {spec} (a={tv[0]}, b={tv[1]}, c={tv[2]}), drop = {drop_name or 'none'}")
    print(f"checked = {total}, EFX = {efx_cnt}, EF1 = {ef1_cnt}")
    if not shapes:
        print("shapes: (none)")
    else:
        print(f"shapes ({len(shapes)} unique type-patterns, showing up to 6):")
        for s in shapes[:6]:
            print(f"  {s}")


def main(argv):
    if not argv:
        show_demo()
    elif argv[0] == "why":
        if len(argv) not in (2, 3):
            sys.stderr.write("usage: python3 efx.py why <8 chars of a/b/c> [555..777]\n")
            sys.exit(2)
        check_one(argv[1], argv[2] if len(argv) == 3 else "777")
    elif len(argv) in (1, 2):
        run_search(argv[0], argv[1] if len(argv) == 2 else "")
    else:
        sys.stderr.write("usage: python3 efx.py [555..777 [drop_item] | why <8 chars> [555..777]]\n")
        sys.exit(2)


if __name__ == "__main__":
    main(sys.argv[1:])
```
