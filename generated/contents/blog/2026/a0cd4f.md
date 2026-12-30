Title: Exploring a World Where the Langlands Conjecture Holds Through Trigonometry and Complex Numbers
Date: 2026-12-30 00:58
Updated: 2026-12-30 00:58
Lang: en
Original: /blog/2026/705c5f
Tags: math number-theory langlands modular-forms elliptic-curves lean formal-verification python katex trigonometry complex-analysis blog-stasis-src
Summary: From complex unit-circle trig to Frobenius angles, modular forms, and symmetric-power functoriality, explore the GL_n Langlands conjecture with Python checks and diagrams.


Real trigonometric functions make far more sense once you view them as rotations on the complex unit circle <span class="math" data-tex="ZV57aVx0aGV0YX0="></span>.
That same intuition leads straight into <span class="math" data-tex="YV9wID0gMlxzcXJ0e3B9XGNvc1x0aGV0YV9w"></span>, the gateway equation for looking at the Langlands conjecture.

Here <span class="math" data-tex="XG1hdGhybXtHTH1fbg=="></span> denotes the group of invertible <span class="math" data-tex="biBcdGltZXMgbg=="></span> matrices, and <span class="math" data-tex="bg=="></span> is called the rank.
On the equation side, each prime <span class="math" data-tex="cA=="></span> produces an <span class="math" data-tex="biBcdGltZXMgbg=="></span> matrix.

On the wave side, highly symmetric functions such as modular forms and automorphic representations, written as series in <span class="math" data-tex="cSA9IGVeezJccGkgaSB6fQ=="></span>, produce their own coefficients.
The Langlands conjecture claims that the eigenvalue data on both sides match at every prime.

On 2026-12-29, the anonymous repository `constantterm/gln` published a suite of Lean 4 proofs totaling roughly 18.16 million lines.
In this post, we trace what a world where the <span class="math" data-tex="XG1hdGhybXtHTH1fbg=="></span> Langlands conjecture holds over number fields looks like, using Python verification scripts and diagrams.
At the end, we also check where the verification of `constantterm/gln` currently stands based on primary sources.

![img](../../../../resources/public/img/a0cd4f-ladder.svg)


# The Core Idea: <span class="math" data-tex="XGNvc1x0aGV0YQ=="></span> as the Trace of <span class="math" data-tex="ZV57aVx0aGV0YX0="></span> on the Complex Unit Circle

A real cosine can be rewritten in terms of a point <span class="math" data-tex="eiA9IGVee2lcdGhldGF9"></span> on the complex unit circle:

<span class="math display" data-tex="Clxjb3NcdGhldGEgPSBcZnJhY3tlXntpXHRoZXRhfSArIGVeey1pXHRoZXRhfX17Mn0sIFxxcXVhZCAyXGNvc1x0aGV0YSA9IHogKyB6XnstMX0K"></span>

The trace (the sum of diagonal entries) of a 2D real rotation matrix is exactly <span class="math" data-tex="Mlxjb3NcdGhldGE="></span>.
If you only stare at real <span class="math" data-tex="XGNvc1x0aGV0YQ=="></span>, addition formulas and <span class="math" data-tex="aw=="></span>-tuple angle identities look messy.

Lift the picture to the underlying complex eigenvalues <span class="math" data-tex="eiA9IGVee2lcdGhldGF9"></span> and <span class="math" data-tex="el57LTF9ID0gZV57LWlcdGhldGF9"></span>, and the view clears up.
Multiplying an angle by <span class="math" data-tex="aw=="></span> becomes taking the <span class="math" data-tex="aw=="></span>-th power <span class="math" data-tex="el5r"></span>.

Reading observed real numbers as sums of eigenvalues on the complex unit circle is the single thread running through this entire post.


# From the Commutative Rank-1 World to Non-Commutative Territory

Start with the quadratic congruence <span class="math" data-tex="eF4yICsgMSBcZXF1aXYgMCBccG1vZCBw"></span>.
The even prime <span class="math" data-tex="cCA9IDI="></span> is an exception, so we restrict to odd primes <span class="math" data-tex="cA=="></span>.

An odd prime <span class="math" data-tex="cA=="></span> admits a solution if and only if <span class="math" data-tex="cCA9IHVeMiArIHZeMg=="></span> is a sum of two squares.
That condition matches the period-4 multiplicative character <span class="math" data-tex="XGNoaV97LTR9KHApID0gXHNpbihccGkgcC8yKQ=="></span>.
The number of solutions is exactly <span class="math" data-tex="MSArIFxjaGlfey00fShwKQ=="></span>.

<div class="math display" data-tex="XGJlZ2lue2VxdWF0aW9uKn0KXGNoaV97LTR9KHApID0gXHNpblwhXGxlZnQoXGZyYWN7XHBpIHB9ezJ9XHJpZ2h0KSA9ClxiZWdpbntjYXNlc30KKzEgJiAocCBcZXF1aXYgMSBccG1vZCA0KSBcXAotMSAmIChwIFxlcXVpdiAzIFxwbW9kIDQpClxlbmR7Y2FzZXN9ClxlbmR7ZXF1YXRpb24qfQ=="></div>

A period-4 wave obtained by sampling a sine function at integer points decides whether the equation has solutions <span class="math" data-tex="XGJtb2QgcA=="></span>.

Whenever an equation has a commutative Galois group, its splitting behavior across primes always reduces to a congruence condition modulo some period <span class="math" data-tex="Tg=="></span>.
That is the rank-1 (<span class="math" data-tex="XG1hdGhybXtHTH1fMQ=="></span>) world of class field theory.


## The Non-Commutative Wall in the Cubic <span class="math" data-tex="eF4zIC0gMg=="></span>

Raise the degree by 1 to <span class="math" data-tex="eF4zIC0gMiBcZXF1aXYgMCBccG1vZCBw"></span>, and the rules change.
For primes <span class="math" data-tex="cCA+IDM="></span>, the congruence has 0, 1, or 3 roots.

Its Galois group is the non-commutative symmetric group <span class="math" data-tex="U18z"></span> permuting the 3 roots.
Because of that, no congruence condition <span class="math" data-tex="cCBcYm1vZCBO"></span> for any modulus <span class="math" data-tex="Tg=="></span> can classify the root count.

Take <span class="math" data-tex="cCA9IDc="></span> and <span class="math" data-tex="cCA9IDMx"></span>: both satisfy <span class="math" data-tex="cCBcZXF1aXYgMSBccG1vZCAz"></span>.
Yet <span class="math" data-tex="cCA9IDc="></span> has 0 roots, while <span class="math" data-tex="cCA9IDMx"></span> has 3 roots (<span class="math" data-tex="eCA9IDQsIDcsIDIw"></span>).

A 1D periodic congruence wave cannot capture this behavior, so a weight-1 cusp modular form steps in:

<span class="math display" data-tex="ClxldGEoNnopXGV0YSgxOHopID0gcVxwcm9kX3tuPTF9XntcaW5mdHl9KDEgLSBxXns2bn0pKDEgLSBxXnsxOG59KSA9IFxzdW1fe249MX1ee1xpbmZ0eX0gYV9uIHFebgo="></span>

Expand this infinite product and read off the coefficient <span class="math" data-tex="YV9w"></span> of <span class="math" data-tex="cV5w"></span>; for every prime <span class="math" data-tex="cCA+IDM="></span>, <span class="math" data-tex="KFx0ZXh0e251bWJlciBvZiByb290c30pIC0gMSA9IGFfcA=="></span> holds.

The corresponding <span class="math" data-tex="MiBcdGltZXMgMg=="></span> matrix has eigenvalues given by roots of unity on the unit circle: <span class="math" data-tex="KDEsIDEp"></span>, <span class="math" data-tex="KDEsIC0xKQ=="></span>, or <span class="math" data-tex="KFxvbWVnYSwgXG9tZWdhXjIp"></span>.
Their sums are <span class="math" data-tex="MiwgMCwgLTE="></span>, which fixes <span class="math" data-tex="YV9w"></span> to those exact 3 values.

That puts this cubic equation inside the rank-2 framework.
The numbers line up cleanly: <span class="math" data-tex="YV81ID0gMA=="></span> gives 1 root, <span class="math" data-tex="YV83ID0gLTE="></span> gives 0 roots, and <span class="math" data-tex="YV97MzF9ID0gMg=="></span> gives 3 roots.

![img](../../../../resources/public/img/a0cd4f-chi4-and-s3.svg)


# Why Counting Points on an Elliptic Curve Produces <span class="math" data-tex="XGNvc1x0aGV0YV9w"></span>

Move one step further to the conductor-11 elliptic curve <span class="math" data-tex="RTogeV4yICsgeSA9IHheMyAtIHheMg=="></span>.
This is one of the most basic elliptic curves, listed as [LMFDB 11.a3](https://www.lmfdb.org/EllipticCurve/Q/11/a/3).

For each prime <span class="math" data-tex="cCBcbmVxIDEx"></span> of good reduction, count the solutions <span class="math" data-tex="KHgsIHkp"></span> over the finite field <span class="math" data-tex="XG1hdGhiYntGfV9w"></span>.
Add 1 point at infinity to get the projective point count <span class="math" data-tex="XCNFKFxtYXRoYmJ7Rn1fcCk="></span>, and define the deviation from the expected count <span class="math" data-tex="cCArIDE="></span> as <span class="math" data-tex="YV9wID0gcCArIDEgLSBcI0UoXG1hdGhiYntGfV9wKQ=="></span>.

On the wave side sits a normalized weight-2 cuspidal newform:

<span class="math display" data-tex="CmYoeikgPSBxXHByb2Rfe249MX1ee1xpbmZ0eX0oMSAtIHFebileMigxIC0gcV57MTFufSleMiA9IFxzdW1fe249MX1ee1xpbmZ0eX0gYV9uIHFebgo="></span>

By the modularity theorem for elliptic curves, the coefficient of <span class="math" data-tex="cV5w"></span> in <span class="math" data-tex="Zih6KQ=="></span> equals the curve's <span class="math" data-tex="YV9w"></span> for every good prime <span class="math" data-tex="cCBcbmVxIDEx"></span>.

This correspondence also sits at the heart of the proof of Fermat's Last Theorem.
A hypothetical counterexample yields a semistable Frey curve, which modularity maps to an automorphic wave.

Applying Ribet's level lowering then forces a nonzero weight-2 cusp form of level 2 to exist.
That space is 0-dimensional, giving a contradiction.


## Verifying Both Matches Locally in Python

A short Python script verifies both the conductor-11 elliptic curve and the cubic <span class="math" data-tex="eF4zIC0gMg=="></span> directly.

```python
import math

def expand_q_product(factors, limit):
    c = [0] * (limit + 1)
    c[1] = 1
    for step, power in factors:
        for _ in range(power):
            for n in range(1, limit // step + 1):
                for k in range(limit, n * step, -1):
                    c[k] -= c[k - n * step]
    return c

f11 = expand_q_product([(1, 2), (11, 2)], 25)
print("=== Elliptic curve y^2 + y = x^3 - x^2 (conductor 11) ===")
for p in [2, 3, 5, 7, 13, 17, 19]:
    pts = 1 + sum((y*y + y - x*x*x + x*x) % p == 0 for x in range(p) for y in range(p))
    ap = p + 1 - pts
    print(f"p={p:2d}: #E(Fp)={pts:2d}, a_p={ap:+2d}, q^p coeff={f11[p]:+2d}, 2cos(θ_p)={ap / math.sqrt(p):+.4f}")
print(f"p= 5, k=2: a_25={f11[25]:+d}, a_25/5={f11[25] / 5:+.4f}")

eta_6_18 = expand_q_product([(6, 1), (18, 1)], 44)
print("\n=== Cubic equation x^3 - 2 ≡ 0 (mod p) ===")
for p in [5, 7, 13, 19, 31, 37, 43]:
    roots = sum((x*x*x - 2) % p == 0 for x in range(p))
    print(f"p={p:2d} (mod 3={p % 3}): roots={roots}, roots-1={roots - 1:+2d}, a_p={eta_6_18[p]:+2d}")
```

Running the script prints the counted solutions side by side with the infinite-product coefficients, matching at every prime.

    === Elliptic curve y^2 + y = x^3 - x^2 (conductor 11) ===
    p= 2: #E(Fp)= 5, a_p=-2, q^p coeff=-2, 2cos(θ_p)=-1.4142
    p= 3: #E(Fp)= 5, a_p=-1, q^p coeff=-1, 2cos(θ_p)=-0.5774
    p= 5: #E(Fp)= 5, a_p=+1, q^p coeff=+1, 2cos(θ_p)=+0.4472
    p= 7: #E(Fp)=10, a_p=-2, q^p coeff=-2, 2cos(θ_p)=-0.7559
    p=13: #E(Fp)=10, a_p=+4, q^p coeff=+4, 2cos(θ_p)=+1.1094
    p=17: #E(Fp)=20, a_p=-2, q^p coeff=-2, 2cos(θ_p)=-0.4851
    p=19: #E(Fp)=20, a_p=+0, q^p coeff=+0, 2cos(θ_p)=+0.0000
    p= 5, k=2: a_25=-4, a_25/5=-0.8000
    
    === Cubic equation x^3 - 2 ≡ 0 (mod p) ===
    p= 5 (mod 3=2): roots=1, roots-1=+0, a_p=+0
    p= 7 (mod 3=1): roots=0, roots-1=-1, a_p=-1
    p=13 (mod 3=1): roots=0, roots-1=-1, a_p=-1
    p=19 (mod 3=1): roots=0, roots-1=-1, a_p=-1
    p=31 (mod 3=1): roots=3, roots-1=+2, a_p=+2
    p=37 (mod 3=1): roots=0, roots-1=-1, a_p=-1
    p=43 (mod 3=1): roots=3, roots-1=+2, a_p=+2


## Frobenius Angles <span class="math" data-tex="XHRoZXRhX3A="></span> and Symmetric-Power Trigonometry

![img](../../../../resources/public/img/a0cd4f-frobenius-angles.svg)

Why does a cosine show up when we count points on an elliptic curve?
The answer lies in the two roots of the quadratic <span class="math" data-tex="WF4yIC0gYV9wIFggKyBwID0gMA=="></span>.

These two roots are the Frobenius eigenvalues, and by Hasse's theorem they are complex conjugates of absolute value <span class="math" data-tex="XHNxcnR7cH0="></span>.
Dividing both roots by <span class="math" data-tex="XHNxcnR7cH0="></span> moves them onto the unit circle as <span class="math" data-tex="XGFscGhhX3AgPSBlXntpXHRoZXRhX3B9"></span> and <span class="math" data-tex="XGJldGFfcCA9IGVeey1pXHRoZXRhX3B9"></span>.

Adding them brings back our opening cosine identity:

<span class="math display" data-tex="ClxmcmFje2FfcH17XHNxcnR7cH19ID0gXGFscGhhX3AgKyBcYmV0YV9wID0gZV57aVx0aGV0YV9wfSArIGVeey1pXHRoZXRhX3B9ID0gMlxjb3NcdGhldGFfcAo="></span>

For <span class="math" data-tex="cCA9IDI="></span>, we have <span class="math" data-tex="YV8yIC8gXHNxcnR7Mn0gPSAtXHNxcnR7Mn0="></span>, which puts the angle at <span class="math" data-tex="XHRoZXRhXzIgPSAxMzVeXGNpcmM="></span> on the nose.
For <span class="math" data-tex="cCA9IDU="></span>, we get <span class="math" data-tex="Mlxjb3NcdGhldGFfNSA9IDEvXHNxcnR7NX0="></span>.

This angle governs more than the prime-index coefficients.
At a good prime <span class="math" data-tex="cA=="></span>, dividing the <span class="math" data-tex="cF5r"></span>-th coefficient of the <span class="math" data-tex="cQ=="></span>-expansion by <span class="math" data-tex="cF57ay8yfQ=="></span> produces the trace of the <span class="math" data-tex="aw=="></span>-th symmetric power:

<span class="math display" data-tex="ClxmcmFje2Ffe3Bea319e3Bee2svMn19ID0gXGZyYWN7XHNpbigoayArIDEpXHRoZXRhX3ApfXtcc2luXHRoZXRhX3B9Cg=="></span>

Plug in <span class="math" data-tex="cCA9IDU="></span> and <span class="math" data-tex="ayA9IDI="></span>, and you get <span class="math" data-tex="YV97MjV9LzUgPSAoMlxjb3NcdGhldGFfNSleMiAtIDEgPSAtNC81"></span>.
That agrees with `a_25`-4= in the Python output above.
Lifting the data to an angle <span class="math" data-tex="XHRoZXRhX3A="></span> on the complex unit circle locks down all higher prime-power coefficients at once.


# The Exact Scope of <span class="math" data-tex="XG1hdGhybXtHTH1fbg=="></span> Reciprocity at Arbitrary Rank

Extending this correspondence to arbitrary rank <span class="math" data-tex="bg=="></span> gives the <span class="math" data-tex="XG1hdGhybXtHTH1fbg=="></span> Langlands reciprocity conjecture over number fields.
Restricting the equation side to irreducible representations and the wave side to algebraic forms (those meeting an integrality condition) produces a 1-to-1 correspondence.

On the equation side, the conductor-11 isogeny class [11.a](https://www.lmfdb.org/EllipticCurve/Q/11/a/) contains 3 elliptic curves that are non-isomorphic over <span class="math" data-tex="XG1hdGhiYntRfQ=="></span>, and all 3 map to the same single newform.
On the wave side, Maass cusp forms with Laplacian eigenvalue <span class="math" data-tex="XGxhbWJkYSA+IDEvNA=="></span> fall outside this correspondence.

Here the rank <span class="math" data-tex="bg=="></span> is the matrix size on the equation side.
Meanwhile, the waves live on the arithmetic quotient <span class="math" data-tex="XEdhbW1hXGJhY2tzbGFzaCBYX24="></span>, obtained by quotienting <span class="math" data-tex="XG1hdGhybXtTTH1fbihcbWF0aGJie1J9KS9cbWF0aHJte1NPfShuKQ=="></span> by a discrete group.
That space has real dimension 2 when <span class="math" data-tex="biA9IDI="></span>, and real dimension 5 when <span class="math" data-tex="biA9IDM="></span>.

Number theory enters this continuous space through two mechanisms.
First, folding the space by a discrete group such as <span class="math" data-tex="XEdhbW1hXzAoTik="></span> or <span class="math" data-tex="XG1hdGhybXtTTH1fbihcbWF0aGJie1p9KQ=="></span>.
Second, simultaneously diagonalizing the Hecke operators <span class="math" data-tex="VF9w"></span> across all primes <span class="math" data-tex="cA=="></span>.

Discrete prime-by-prime arithmetic data emerges straight out of the eigenmodes of a continuous geometric space.

![img](../../../../resources/public/img/a0cd4f-gln-scope.svg)


# How Symmetric <span class="math" data-tex="aw=="></span>-th Power Functoriality Corners the Ramanujan Conjecture

If reciprocity translates between the language of equations and the language of waves, functoriality maps waves to higher-rank waves.
Here the complex unit circle <span class="math" data-tex="ZV57aVx0aGV0YV9wfQ=="></span> takes center stage again.

![img](../../../../resources/public/img/a0cd4f-functoriality.svg)

For elliptic curves and holomorphic cusp forms of weight 2 or higher, Deligne already proved the Ramanujan conjecture in 1974 via the Weil conjectures.
For non-CM holomorphic newforms of weight at least 2 over <span class="math" data-tex="XG1hdGhiYntRfQ=="></span>, Newton and Thorne proved symmetric-power automorphy itself in 2021.

As a result, the open target for the <span class="math" data-tex="XG1hdGhybXtTeW19Xms6IFxtYXRocm17R0x9XzIgXHRvIFxtYXRocm17R0x9X3trKzF9"></span> proof by contradiction is Maass cusp forms.
Note that <span class="math" data-tex="XG1hdGhybXtTeW19Xms="></span> is one instance of general functoriality.


## The Dual-Group Homomorphism <span class="math" data-tex="XG1hdGhybXtTeW19Xms="></span> and the Proof by Contradiction

Functoriality asks whether a global automorphic object exists along the dual-group homomorphism <span class="math" data-tex="XG1hdGhybXtTeW19Xms6IFxtYXRocm17R0x9XzIoXG1hdGhiYntDfSkgXHRvIFxtYXRocm17R0x9X3trKzF9KFxtYXRoYmJ7Q30p"></span>.
Locally, it sends the Satake parameters <span class="math" data-tex="XHtcYWxwaGFfcCwgXGJldGFfcFx9"></span> to the <span class="math" data-tex="ayArIDE="></span> values <span class="math" data-tex="XHtcYWxwaGFfcF5rLCBcYWxwaGFfcF57ay0xfVxiZXRhX3AsIFxkb3RzLCBcYmV0YV9wXmtcfQ=="></span>.

The Ramanujan conjecture states that <span class="math" data-tex="fFxhbHBoYV9wfCA9IHxcYmV0YV9wfCA9IDE="></span>, meaning the eigenvalues are pure rotations on the unit circle.
Let's trace the proof by contradiction showing how <span class="math" data-tex="XG1hdGhybXtTeW19Xms="></span> functoriality for every <span class="math" data-tex="aw=="></span> forces this:

1.  Fix a unitary <span class="math" data-tex="XG1hdGhybXtHTH1fMg=="></span> cuspidal automorphic representation and a good prime <span class="math" data-tex="cA=="></span>, taking <span class="math" data-tex="XGFscGhhX3BcYmV0YV9wID0gMQ=="></span> for simplicity. For the Hecke eigenvalue <span class="math" data-tex="XGxhbWJkYV9wID0gXGFscGhhX3AgKyBcYmV0YV9w"></span>, the numbers <span class="math" data-tex="XGFscGhhX3A="></span> and <span class="math" data-tex="XGJldGFfcA=="></span> are the two roots of <span class="math" data-tex="WF4yIC0gXGxhbWJkYV9wIFggKyAxID0gMA=="></span>.
2.  Under unitary normalization, any counterexample to the Ramanujan conjecture appears as a reciprocal pair on the real axis.
3.  In that case, <span class="math" data-tex="XGNvc1x0aGV0YV9w"></span> turns into the hyperbolic cosine <span class="math" data-tex="XGNvc2ggdA=="></span>: one parameter slips inside the unit circle while the other pushes outside.
4.  Assume that for every <span class="math" data-tex="ayBcZ2UgMQ=="></span>, the transfer exists as a direct sum of unitary cuspidal representations carrying the <span class="math" data-tex="ayArIDE="></span> parameters above.
5.  By the 1981 uniform bound of Jacquet and Shalika, every individual Satake parameter <span class="math" data-tex="XGdhbW1h"></span> of each constituent satisfies <span class="math" data-tex="cF57LTEvMn0gPCB8XGdhbW1hfCA8IHBeezEvMn0="></span>, independent of the rank <span class="math" data-tex="ayArIDE="></span>.

If <span class="math" data-tex="ciA9IFxtYXgofFxhbHBoYV9wfCwgfFxiZXRhX3B8KSA+IDE="></span>, then the extremal parameter <span class="math" data-tex="cl5r"></span> grows exponentially with <span class="math" data-tex="aw=="></span>.

For a concrete example, take <span class="math" data-tex="cCA9IDEwMQ=="></span> and suppose <span class="math" data-tex="ciA9IDEuMTA="></span>.
Since <span class="math" data-tex="MS4xMA=="></span> is smaller than the best known bound <span class="math" data-tex="MTAxXns3LzY0fSBcYXBwcm94IDEuNjY="></span>, the known theorems for <span class="math" data-tex="ayBcbGUgNA=="></span> cannot rule it out.

Push to <span class="math" data-tex="ayA9IDI1"></span>, however, and <span class="math" data-tex="MS4xMF57MjV9IFxhcHByb3ggMTAuODM="></span>.
That breaks past the rank-independent ceiling <span class="math" data-tex="XHNxcnR7MTAxfSBcYXBwcm94IDEwLjA1"></span>, yielding a contradiction.


## How Research Stepped Down the Exponent Bound <span class="math" data-tex="XHZhcnRoZXRh"></span>

![img](../../../../resources/public/img/a0cd4f-ramanujan-history.svg)

This mechanism mirrors the actual history of analytic number theory.
Write the upper bound for Maass cusp forms as <span class="math" data-tex="fFxhbHBoYV9wfCBcbGUgcF5cdmFydGhldGE="></span>.

Each time automorphy was proved for a higher <span class="math" data-tex="aw=="></span>, pairing it with extra analytic estimates pushed the exponent ceiling <span class="math" data-tex="XHZhcnRoZXRh"></span> even lower than the naive <span class="math" data-tex="MS8oMmsp"></span>:

-   <span class="math" data-tex="XG1hdGhybXtTeW19XjI="></span> gave <span class="math" data-tex="MS80"></span> via Gelbart and Jacquet (1978)
-   <span class="math" data-tex="XG1hdGhybXtTeW19XjM="></span> gave <span class="math" data-tex="NS8zNA=="></span> via Kim and Shahidi (2002)
-   <span class="math" data-tex="XG1hdGhybXtTeW19XjQ="></span> gave <span class="math" data-tex="Ny82NA=="></span> via Kim (2003) combined with Kim and Sarnak's estimate

In a world where functoriality holds for every <span class="math" data-tex="aw=="></span>, this ceiling collapses to 0, pinning the eigenvalues onto the unit circle at every prime.


# What Follows From the Conjecture, and What Does Not

In a world where <span class="math" data-tex="XG1hdGhybXtHTH1fbg=="></span> reciprocity and functoriality hold over number fields, major results and conjectures fall into three groups:

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<thead>
<tr>
<th scope="col" class="org-left">Category</th>
<th scope="col" class="org-left">Representative results and conjectures</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left">Already theorems</td>
<td class="org-left">Class field theory, modularity of elliptic curves, Ramanujan conjecture for holomorphic forms</td>
</tr>

<tr>
<td class="org-left">Follow from reciprocity and functoriality</td>
<td class="org-left">Ramanujan conjecture for Maass forms and general \(\mathrm{GL}_n\), Artin conjecture, general Sato-Tate distribution</td>
</tr>

<tr>
<td class="org-left">Do not follow</td>
<td class="org-left">Generalized Riemann Hypothesis (GRH), Birch and Swinnerton-Dyer (BSD) conjecture</td>
</tr>
</tbody>
</table>

The Ramanujan conjecture for Maass forms in the middle row is the direct payoff of the contradiction argument above.


## GRH and the Real World of Function Fields

The Generalized Riemann Hypothesis (GRH) follows from neither reciprocity nor functoriality.
Both <span class="math" data-tex="XG1hdGhybXtHTH1fMQ=="></span> class field theory and the modularity of elliptic curves over <span class="math" data-tex="XG1hdGhiYntRfQ=="></span> are already theorems, yet GRH for their <span class="math" data-tex="TA=="></span>-functions remains open.

Comparing three statements about error bounds makes the separation clear:

1.  Bounding the point-count deviation at a single prime <span class="math" data-tex="cA=="></span> is already settled by Hasse's theorem and the Weil conjectures.
2.  The limiting distribution of angles as <span class="math" data-tex="cA=="></span> varies connects to symmetric-power automorphy through the Sato-Tate distribution and the Chebotarev density theorem.
3.  Square-root cancellation in sums over <span class="math" data-tex="cCBcbGUgeA=="></span>, such as <span class="math" data-tex="Tyhcc3FydHt4fVxsb2cgeCk="></span>, is the content of GRH, an independent open problem.

Over function fields (curves over finite fields), Laurent Lafforgue proved general <span class="math" data-tex="XG1hdGhybXtHTH1fbg=="></span> reciprocity in 2002.
Combined with Deligne's theorem, function fields already form a real world where everything from the Ramanujan conjecture to GRH is a proved theorem.

In the geometric Langlands setting over complex algebraic curves, Gaitsgory, Raskin, and collaborators announced a categorical proof in 2024.
Neither primes nor <span class="math" data-tex="TA=="></span>-functions appear in that setting.

Over number fields such as <span class="math" data-tex="XG1hdGhiYntRfQ=="></span>, the geometric machinery from function fields stops applying directly.
Infinite places and Maass forms also enter the picture, leaving number fields as the hardest frontier.


# Current Status of constantterm/gln and the 2026-12-29 Verification Record

Finally, let's summarize where [constantterm/gln](https://github.com/constantterm/gln/tree/2e2c0bfdd88ec0fd0bc137d3b503558aeb2d7474) stands based on primary sources from 2026-12-29.

The verification targets commit `2e2c0bfdd88e`.
It comprises roughly 130,000 Lean files and about 18.16 million lines built on Lean v4.34.1 and Mathlib v4.34.1.

Its 29 claimed main theorems go well beyond <span class="math" data-tex="XG1hdGhybXtHTH1fbg=="></span> reciprocity and functoriality over number fields.
The list includes the Ramanujan conjecture, the Selberg eigenvalue conjecture, GRH, and the classical Riemann Hypothesis.
It also claims automorphy of motives, the Fontaine-Mazur conjecture for abelian varieties, and the anabelian section conjecture.


## Kernel Re-Verification Logs and the Boundary of Definition Audits

According to MIT mathematician [Andrew V. Sutherland's kernel re-verification page](https://math.mit.edu/~drew/gln/), the status as of 2026-12-29 is as follows.

Five checks have passed: `challenge export`, `con-leche`, `con-leche --compare`, `nanoda`, and `Lean paranoid`.
There have been 0 rejections.

`comparator`, which checks that only permitted axioms are used, is still running.
`con-ron` and `con-ron --compare` returned no verdict on the full 99.7 GB export because they hit an expression limit.
A separate check slicing out the first 69% of declarations did pass.

The key distinction here is that kernel checking and definition auditing are separate stages.
Because Mathlib does not yet define automorphic representations, motives, or functoriality, [Challenge.lean](https://github.com/constantterm/gln/blob/2e2c0bfdd88ec0fd0bc137d3b503558aeb2d7474/Challenge.lean) builds them from scratch across roughly 38,000 lines.

Passing the Lean kernel still leaves open whether hypotheses are vacuous or whether the Lean definitions capture the intended mathematical objects.
That split between kernel verification and auditing definitions is the same issue I covered in my earlier [post on leanassay](/blog/2026/e3d3ca).

By contrast, the classical Riemann Hypothesis section in [Challenge.lean](https://github.com/constantterm/gln/blob/2e2c0bfdd88ec0fd0bc137d3b503558aeb2d7474/Challenge.lean#L37637) references Mathlib's own `_root_.RiemannHypothesis` directly.
Because of that, this section needs no audit of custom definitions, leaving `comparator` completion and the soundness of the verification pipeline as the remaining questions.

Unit-circle intuition connects cubic equations, elliptic curves, and the symmetric <span class="math" data-tex="aw=="></span>-th power contradiction into a single line.
Run the Python script above on your own machine to watch <span class="math" data-tex="Mlxjb3NcdGhldGFfcA=="></span> and the infinite-product coefficients lock together prime by prime.

Got it. (I still have no idea what's going on.)

