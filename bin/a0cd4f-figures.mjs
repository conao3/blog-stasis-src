#!/usr/bin/env node
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { mathjax } from "mathjax-full/js/mathjax.js";
import { TeX } from "mathjax-full/js/input/tex.js";
import { SVG } from "mathjax-full/js/output/svg.js";
import { liteAdaptor } from "mathjax-full/js/adaptors/liteAdaptor.js";
import { RegisterHTMLHandler } from "mathjax-full/js/handlers/html.js";
import { AllPackages } from "mathjax-full/js/input/tex/AllPackages.js";

const adaptor = liteAdaptor();
RegisterHTMLHandler(adaptor);
const doc = mathjax.document("", {
  InputJax: new TeX({ packages: AllPackages }),
  OutputJax: new SVG({ fontCache: "none" }),
});

const IMG_DIR = join(process.cwd(), "resources/public/img");
const FONT_EN = "'Helvetica Neue', 'Arial', 'Noto Sans', sans-serif";
const INK = "#0f172a";
const SUB = "#1e293b";
const MUTED = "#334155";

function tex(src, color = INK, ex = 10.6) {
  const node = doc.convert(src, { display: false });
  const svg = adaptor.firstChild(node);
  const w = parseFloat(adaptor.getAttribute(svg, "width")) * ex;
  const h = parseFloat(adaptor.getAttribute(svg, "height")) * ex;
  const style = adaptor.getAttribute(svg, "style") || "";
  const valign = parseFloat((style.match(/vertical-align:\s*(-?[\d.]+)ex/) || [0, 0])[1]) * ex;
  const viewBox = adaptor.getAttribute(svg, "viewBox");
  const inner = adaptor.innerHTML(svg).replaceAll("currentColor", color);
  const place = (x, baseline) => {
    const y = baseline - (h + valign);
    return `<svg x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" viewBox="${viewBox}" overflow="visible">${inner}</svg>`;
  };
  return {
    w,
    h,
    ascent: h + valign,
    place,
    center: (cx, baseline) => place(cx - w / 2, baseline),
    right: (rx, baseline) => place(rx - w, baseline),
  };
}

function wrapSvg(w, h, body, extraDefs = "") {
  const out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" fill="${INK}">
<defs>
  <style>
    text {
      font-family: ${FONT_EN};
      font-variant-ligatures: none;
      font-feature-settings: "liga" 0, "clig" 0;
      text-rendering: geometricPrecision;
    }
  </style>
${extraDefs}
</defs>
<rect width="${w}" height="${h}" fill="#ffffff"/>
${body}
</svg>
`;
  for (const bad of ["\u00b7", "\u30fb", "\u2014"]) {
    if (out.includes(bad)) throw new Error(`Forbidden character ${bad} found`);
  }
  return out;
}

// =========================================================
// 1. a0cd4f-ladder.svg
// =========================================================
{
  const W = 1100;
  const H = 930;
  const defs = `  <marker id="arr-r" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">
    <path d="M 1 1 L 9 5 L 1 9 z" fill="#1e293b"/>
  </marker>
  <marker id="arr-l" viewBox="0 0 10 10" refX="2" refY="5" markerWidth="7" markerHeight="7" orient="auto">
    <path d="M 9 1 L 1 5 L 9 9 z" fill="#1e293b"/>
  </marker>
  <marker id="arr-down" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">
    <path d="M 1 1 L 9 5 L 1 9 z" fill="#334155"/>
  </marker>`;

  const keyFormula = tex("2\\cos\\theta = e^{i\\theta} + e^{-i\\theta}", "#1d4ed8", 11.4);
  const keySub1 = tex("z = e^{i\\theta}", "#1e293b", 10.2);
  const keySub2 = tex("z^k", "#1d4ed8", 10.4);

  const rows = [
    { y: 264, h: 138, bg: "#f0f9ff", stroke: "#0284c7", accent: "#0369a1" },
    { y: 422, h: 138, bg: "#f0fdfa", stroke: "#0d9488", accent: "#0f766e" },
    { y: 580, h: 142, bg: "#eff6ff", stroke: "#2563eb", accent: "#1d4ed8" },
    { y: 742, h: 150, bg: "#fff7ed", stroke: "#ea580c", accent: "#c2410c" },
  ];

  const parts = [];
  parts.push(`<text x="24" y="44" font-size="24" font-weight="700" fill="${INK}">From Trigonometry to Langlands: Equations and Waves</text>`);
  parts.push(`<text x="24" y="76" font-size="20" fill="${SUB}">Reading unit-circle angles as cosines runs from class field theory to general rank reciprocity</text>`);

  // Key Idea Banner
  parts.push(`<rect x="24" y="96" width="1062" height="88" rx="8" ry="8" fill="#f8fafc" stroke="#64748b" stroke-width="1.6"/>`);
  parts.push(`<rect x="38" y="114" width="142" height="52" rx="6" ry="6" fill="#e2e8f0"/>`);
  parts.push(`<text x="109" y="147" font-size="20" font-weight="700" text-anchor="middle" fill="${INK}">Core Idea</text>`);
  parts.push(keyFormula.place(200, 134));
  parts.push(`<text x="${(200 + keyFormula.w + 14).toFixed(1)}" y="134" font-size="20" font-weight="700" fill="${INK}">is the trace of a complex unit-circle rotation</text>`);
  parts.push(`<text x="200" y="169" font-size="20" fill="${SUB}">Trig identities look messy, yet with</text>`);
  parts.push(keySub1.place(508, 169));
  parts.push(`<text x="${(508 + keySub1.w + 10).toFixed(1)}" y="169" font-size="20" fill="${SUB}">angle scaling becomes powers</text>`);
  parts.push(keySub2.place(508 + keySub1.w + 294, 169));

  // Headers
  parts.push(`<rect x="34" y="204" width="212" height="42" rx="6" ry="6" fill="#e2e8f0"/>`);
  parts.push(`<text x="140" y="232" font-size="20" font-weight="700" text-anchor="middle" fill="${INK}">Reading Order</text>`);
  parts.push(`<rect x="256" y="204" width="308" height="42" rx="6" ry="6" fill="#e2e8f0"/>`);
  parts.push(`<text x="410" y="232" font-size="20" font-weight="700" text-anchor="middle" fill="${INK}">Equations (Galois Side)</text>`);
  parts.push(`<rect x="572" y="204" width="188" height="42" rx="6" ry="6" fill="#f1f5f9"/>`);
  parts.push(`<text x="666" y="232" font-size="20" font-weight="700" text-anchor="middle" fill="${INK}">Matching Data</text>`);
  parts.push(`<rect x="768" y="204" width="318" height="42" rx="6" ry="6" fill="#dbeafe"/>`);
  parts.push(`<text x="927" y="232" font-size="20" font-weight="700" text-anchor="middle" fill="#1e3a8a">Waves (Automorphic Side)</text>`);

  parts.push(`<line x1="18" y1="274" x2="18" y2="878" stroke="#334155" stroke-width="2.5" marker-end="url(#arr-down)"/>`);

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const cy = r.y + r.h / 2;
    const sw = i === 3 ? "2.5" : "1.6";

    // Tag col
    parts.push(`<rect x="34" y="${r.y}" width="212" height="${r.h}" rx="8" ry="8" fill="${r.bg}" stroke="${r.stroke}" stroke-width="${sw}"/>`);
    if (i === 0) {
      parts.push(`<text x="140" y="${r.y + 52}" font-size="20" font-weight="700" text-anchor="middle" fill="${r.accent}">Rank 1 (Abelian)</text>`);
      const dt = tex("\\mathrm{GL}_1", INK, 10.4);
      parts.push(dt.place(46, r.y + 98));
      parts.push(`<text x="${(46 + dt.w + 8).toFixed(1)}" y="${r.y + 98}" font-size="20" fill="${INK}">Class field thm.</text>`);
    } else if (i === 1) {
      parts.push(`<text x="140" y="${r.y + 52}" font-size="20" font-weight="700" text-anchor="middle" fill="${r.accent}">Rank 2 (Non-ab.)</text>`);
      const dt = tex("\\mathrm{GL}_2", INK, 10.4);
      parts.push(dt.place(46, r.y + 98));
      parts.push(`<text x="${(46 + dt.w + 8).toFixed(1)}" y="${r.y + 98}" font-size="20" fill="${INK}">Weight 1 (thm.)</text>`);
    } else if (i === 2) {
      parts.push(`<text x="140" y="${r.y + 52}" font-size="20" font-weight="700" text-anchor="middle" fill="${r.accent}">Rank 2 (Curves)</text>`);
      const dt = tex("\\mathrm{GL}_2", INK, 10.4);
      parts.push(dt.place(46, r.y + 98));
      parts.push(`<text x="${(46 + dt.w + 8).toFixed(1)}" y="${r.y + 98}" font-size="20" fill="${INK}">Modularity thm.</text>`);
    } else {
      const nt = tex("n", r.accent, 11.0);
      parts.push(`<text x="128" y="${r.y + 52}" font-size="20" font-weight="700" text-anchor="middle" fill="${r.accent}">Any rank</text>`);
      parts.push(nt.place(176, r.y + 52));
      const dt = tex("\\mathrm{GL}_n", INK, 10.4);
      parts.push(dt.place(48, r.y + 98));
      parts.push(`<text x="${(48 + dt.w + 8).toFixed(1)}" y="${r.y + 98}" font-size="20" fill="${INK}">Conjecture</text>`);
    }

    // Left col
    parts.push(`<rect x="256" y="${r.y}" width="308" height="${r.h}" rx="8" ry="8" fill="${r.bg}" stroke="${r.stroke}" stroke-width="${sw}"/>`);
    if (i === 0) {
      const lt = tex("x^2 + 1 \\equiv 0 \\pmod p", INK, 10.8);
      const st = tex("p = u^2 + v^2", SUB, 10.2);
      parts.push(lt.center(410, r.y + 54));
      parts.push(`<text x="272" y="${r.y + 102}" font-size="20" fill="${SUB}">Odd prime:</text>`);
      parts.push(st.place(386, r.y + 102));
    } else if (i === 1) {
      const lt = tex("x^3 - 2 \\equiv 0 \\pmod p", INK, 10.8);
      const s3 = tex("S_3", SUB, 10.4);
      parts.push(lt.center(410, r.y + 54));
      parts.push(s3.place(272, r.y + 102));
      parts.push(`<text x="${(272 + s3.w + 6).toFixed(1)}" y="${r.y + 102}" font-size="20" fill="${SUB}">: no congruence rule</text>`);
    } else if (i === 2) {
      const lt2 = tex("a_p = 2\\sqrt{p}\\cos\\theta_p", "#1d4ed8", 11.2);
      parts.push(`<text x="410" y="${r.y + 52}" font-size="20" font-weight="700" text-anchor="middle" fill="${INK}">Elliptic curve counts</text>`);
      parts.push(lt2.center(410, r.y + 106));
    } else {
      const nt = tex("n", SUB, 10.6);
      parts.push(`<text x="410" y="${r.y + 56}" font-size="20" font-weight="700" text-anchor="middle" fill="${INK}">Irreducible geometric</text>`);
      parts.push(nt.place(298, r.y + 104));
      parts.push(`<text x="${(298 + nt.w + 2).toFixed(1)}" y="${r.y + 104}" font-size="20" fill="${SUB}">-dim Galois rep.</text>`);
    }

    // Mid arrow & labels
    parts.push(`<line x1="574" y1="${cy + 2}" x2="758" y2="${cy + 2}" stroke="#1e293b" stroke-width="2.2" marker-start="url(#arr-l)" marker-end="url(#arr-r)"/>`);
    if (i === 0) {
      parts.push(`<text x="666" y="${r.y + 44}" font-size="20" font-weight="700" text-anchor="middle" fill="${r.accent}">Sign ±1 match</text>`);
      parts.push(`<text x="666" y="${r.y + 106}" font-size="20" text-anchor="middle" fill="${SUB}">Dirichlet L</text>`);
    } else if (i === 1) {
      const ap = tex("= a_p", r.accent, 10.4);
      parts.push(`<text x="676" y="${r.y + 44}" font-size="20" font-weight="700" text-anchor="end" fill="${r.accent}">#roots - 1</text>`);
      parts.push(ap.place(682, r.y + 44));
      const pg3 = tex("p > 3", SUB, 10.2);
      parts.push(`<text x="614" y="${r.y + 106}" font-size="20" text-anchor="end" fill="${SUB}">All</text>`);
      parts.push(pg3.place(622, r.y + 106));
    } else if (i === 2) {
      const tht = tex("\\theta_p", r.accent, 10.8);
      parts.push(`<text x="634" y="${r.y + 44}" font-size="20" font-weight="700" text-anchor="end" fill="${r.accent}">Angle</text>`);
      parts.push(tht.place(642, r.y + 44));
      parts.push(`<text x="${(642 + tht.w + 6).toFixed(1)}" y="${r.y + 44}" font-size="20" font-weight="700" fill="${r.accent}">match</text>`);
      parts.push(`<text x="666" y="${r.y + 106}" font-size="20" text-anchor="middle" fill="${SUB}">Hasse-Weil L</text>`);
    } else {
      parts.push(`<text x="666" y="${r.y + 46}" font-size="20" font-weight="700" text-anchor="middle" fill="${r.accent}">All good primes</text>`);
      parts.push(`<text x="666" y="${r.y + 110}" font-size="20" text-anchor="middle" fill="${SUB}">Algebraic 1-to-1</text>`);
    }

    // Right col
    parts.push(`<rect x="768" y="${r.y}" width="318" height="${r.h}" rx="8" ry="8" fill="${r.bg}" stroke="${r.stroke}" stroke-width="${sw}"/>`);
    if (i === 0) {
      const rt = tex("\\chi_{-4}(p) = \\sin(\\pi p / 2)", INK, 10.8);
      parts.push(rt.center(927, r.y + 54));
      parts.push(`<text x="927" y="${r.y + 102}" font-size="20" text-anchor="middle" fill="${SUB}">Period-4 character</text>`);
    } else if (i === 1) {
      const rt = tex("\\eta(6z)\\eta(18z)", INK, 11.2);
      const rst = tex("a_7 = -1,\\; a_{31} = 2", SUB, 10.6);
      parts.push(rt.center(927, r.y + 54));
      parts.push(rst.center(927, r.y + 104));
    } else if (i === 2) {
      const g0 = tex("\\Gamma_0(N)", INK, 10.4);
      const tp = tex("T_p", SUB, 10.4);
      parts.push(`<text x="886" y="${r.y + 52}" font-size="20" font-weight="700" text-anchor="middle" fill="${INK}">Wt. 2 newform</text>`);
      parts.push(g0.place(964, r.y + 52));
      parts.push(`<text x="844" y="${r.y + 104}" font-size="20" text-anchor="end" fill="${SUB}">Hecke</text>`);
      parts.push(tp.place(852, r.y + 104));
      parts.push(`<text x="${(852 + tp.w + 8).toFixed(1)}" y="${r.y + 104}" font-size="20" fill="${SUB}">eigenform</text>`);
    } else {
      const gln = tex("\\mathrm{GL}_n", INK, 10.8);
      parts.push(`<text x="794" y="${r.y + 56}" font-size="20" font-weight="700" fill="${INK}">Algebraic</text>`);
      parts.push(gln.place(892, r.y + 56));
      parts.push(`<text x="${(892 + gln.w + 8).toFixed(1)}" y="${r.y + 56}" font-size="20" font-weight="700" fill="${INK}">cusp rep.</text>`);
      parts.push(`<text x="927" y="${r.y + 104}" font-size="20" text-anchor="middle" fill="${SUB}">Joint Hecke eigenwave</text>`);
    }
  }

  writeFileSync(join(IMG_DIR, "a0cd4f-ladder.svg"), wrapSvg(W, H, parts.join("\n"), defs));
}

// =========================================================
// 2. a0cd4f-chi4-and-s3.svg
// =========================================================
{
  const W = 1100;
  const H = 640;
  const lx0 = 78, lx1 = 514, lyMid = 340, lyAmp = 96, xmax = 14.5;
  const lmx = (x) => lx0 + (x / xmax) * (lx1 - lx0);
  const lmy = (y) => lyMid - y * lyAmp;

  const sinePts = [];
  for (let i = 0; i <= 145; i++) {
    const xv = i * 0.1;
    sinePts.push(`${lmx(xv).toFixed(1)},${lmy(Math.sin(Math.PI * xv / 2)).toFixed(1)}`);
  }

  const parts = [];
  parts.push(`<text x="20" y="42" font-size="24" font-weight="700" fill="${INK}">Rank-1 Sine Wave vs. Rank-2 Unit-Circle Eigenvalues</text>`);
  parts.push(`<text x="20" y="74" font-size="20" fill="${SUB}">Abelian quadratics follow a period-4 wave; non-abelian cubics need 2x2 unit-circle pairs</text>`);

  // Left Panel
  parts.push(`<rect x="20" y="96" width="522" height="522" rx="10" ry="10" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.5"/>`);
  parts.push(`<text x="150" y="134" font-size="20" font-weight="700" text-anchor="end" fill="${INK}">Rank 1:</text>`);
  parts.push(tex("x^2 + 1 \\equiv 0 \\pmod p", INK, 11.0).place(162, 134));
  parts.push(tex("\\chi_{-4}(p) = \\sin(\\pi p / 2)", "#1d4ed8", 10.6).center(281, 174));

  parts.push(`<line x1="${lx0}" y1="${lmy(1).toFixed(1)}" x2="${lx1}" y2="${lmy(1).toFixed(1)}" stroke="#cbd5e1" stroke-width="1.2" stroke-dasharray="5,4"/>`);
  parts.push(`<line x1="${lx0}" y1="${lmy(0).toFixed(1)}" x2="${lx1}" y2="${lmy(0).toFixed(1)}" stroke="#475569" stroke-width="1.8"/>`);
  parts.push(`<line x1="${lx0}" y1="${lmy(-1).toFixed(1)}" x2="${lx1}" y2="${lmy(-1).toFixed(1)}" stroke="#cbd5e1" stroke-width="1.2" stroke-dasharray="5,4"/>`);
  parts.push(`<line x1="${lx0}" y1="${lmy(1.35).toFixed(1)}" x2="${lx0}" y2="${lmy(-1.35).toFixed(1)}" stroke="#475569" stroke-width="1.8"/>`);
  parts.push(`<text x="${lx0 - 10}" y="${(lmy(1) + 7).toFixed(1)}" font-size="20" text-anchor="end" fill="#0f766e">+1</text>`);
  parts.push(`<text x="${lx0 - 10}" y="${(lmy(0) + 7).toFixed(1)}" font-size="20" text-anchor="end" fill="#334155">0</text>`);
  parts.push(`<text x="${lx0 - 10}" y="${(lmy(-1) + 7).toFixed(1)}" font-size="20" text-anchor="end" fill="#c2410c">-1</text>`);
  parts.push(`<polyline points="${sinePts.join(" ")}" fill="none" stroke="#2563eb" stroke-width="2.4"/>`);

  for (const [p, val] of [[3, -1], [5, 1], [7, -1], [11, -1], [13, 1]]) {
    const px = lmx(p), py = lmy(val);
    const col = val === 1 ? "#0f766e" : "#c2410c";
    parts.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="7.5" fill="${col}" stroke="#ffffff" stroke-width="1.8"/>`);
    parts.push(tex(`p=${p}`, col, 10.2).center(px, val === 1 ? py - 18 : py + 28));
  }

  parts.push(`<rect x="38" y="498" width="486" height="100" rx="6" ry="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.3"/>`);
  const l1 = tex("p \\equiv 1 \\pmod 4", "#0f766e", 9.8);
  const l1b = tex("p = u^2 + v^2", "#0f766e", 9.8);
  parts.push(`<text x="50" y="534" font-size="20" font-weight="700" fill="#0f766e">Peak:</text>`);
  parts.push(l1.place(110, 534));
  parts.push(`<text x="${(110 + l1.w + 8).toFixed(1)}" y="534" font-size="20" fill="#0f766e">2 roots,</text>`);
  parts.push(l1b.place(110 + l1.w + 84, 534));

  const l2 = tex("p \\equiv 3 \\pmod 4", "#c2410c", 9.8);
  parts.push(`<text x="50" y="576" font-size="20" font-weight="700" fill="#c2410c">Trough:</text>`);
  parts.push(l2.place(130, 576));
  parts.push(`<text x="${(130 + l2.w + 8).toFixed(1)}" y="576" font-size="20" fill="#c2410c">0 roots</text>`);

  // Right Panel
  parts.push(`<rect x="558" y="96" width="522" height="522" rx="10" ry="10" fill="#ffffff" stroke="#94a3b8" stroke-width="1.5"/>`);
  parts.push(`<text x="692" y="134" font-size="20" font-weight="700" text-anchor="end" fill="${INK}">Rank 2:</text>`);
  parts.push(tex("x^3 - 2 \\equiv 0 \\pmod p", INK, 11.0).place(704, 134));
  parts.push(`<text x="819" y="172" font-size="20" text-anchor="middle" fill="${SUB}">2x2 eigenvalue pairs (sum = #roots - 1)</text>`);

  const rcx = 819, rcy = 332, rrad = 98;
  const w1x = rcx + rrad * Math.cos((120 * Math.PI) / 180);
  const w1y = rcy - rrad * Math.sin((120 * Math.PI) / 180);
  const w2x = rcx + rrad * Math.cos((240 * Math.PI) / 180);
  const w2y = rcy - rrad * Math.sin((240 * Math.PI) / 180);

  parts.push(`<line x1="${rcx - 128}" y1="${rcy}" x2="${rcx + 128}" y2="${rcy}" stroke="#64748b" stroke-width="1.5"/>`);
  parts.push(`<line x1="${rcx}" y1="${rcy - 122}" x2="${rcx}" y2="${rcy + 122}" stroke="#64748b" stroke-width="1.5"/>`);
  parts.push(`<circle cx="${rcx}" cy="${rcy}" r="${rrad}" fill="#f0fdfa" fill-opacity="0.6" stroke="#0d9488" stroke-width="2.4"/>`);

  parts.push(`<circle cx="${rcx + rrad}" cy="${rcy}" r="8" fill="#0f766e" stroke="#ffffff" stroke-width="1.8"/>`);
  parts.push(tex("1", "#0f766e", 11.2).place(rcx + rrad + 14, rcy - 10));
  parts.push(`<circle cx="${rcx - rrad}" cy="${rcy}" r="7.5" fill="#1d4ed8" stroke="#ffffff" stroke-width="1.8"/>`);
  parts.push(tex("-1", "#1d4ed8", 11.2).right(rcx - rrad - 14, rcy - 10));
  parts.push(`<line x1="${w1x.toFixed(1)}" y1="${w1y.toFixed(1)}" x2="${w2x.toFixed(1)}" y2="${w2y.toFixed(1)}" stroke="#c2410c" stroke-width="1.6" stroke-dasharray="4,3"/>`);
  parts.push(`<circle cx="${w1x.toFixed(1)}" cy="${w1y.toFixed(1)}" r="7.5" fill="#c2410c" stroke="#ffffff" stroke-width="1.8"/>`);
  parts.push(`<circle cx="${w2x.toFixed(1)}" cy="${w2y.toFixed(1)}" r="7.5" fill="#c2410c" stroke="#ffffff" stroke-width="1.8"/>`);
  parts.push(tex("\\omega", "#c2410c", 11.4).right(w1x - 14, w1y - 4));
  parts.push(tex("\\omega^2", "#c2410c", 11.4).right(w2x - 14, w2y + 20));

  parts.push(`<rect x="576" y="476" width="486" height="122" rx="6" ry="6" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.3"/>`);
  const s3Rows = [
    ["(1, 1) \\to +2", "3 roots", "p = 31, 43", "#0f766e", 510],
    ["(1, -1) \\to 0", "1 root", "p = 5", "#1d4ed8", 546],
    ["(\\omega, \\omega^2) \\to -1", "0 roots", "p = 7, 13, 19", "#c2410c", 582],
  ];
  for (const [t1, midTxt, t2, col, y] of s3Rows) {
    const m1 = tex(t1, col, 10.2);
    const m2 = tex(t2, SUB, 10.0);
    parts.push(m1.place(592, y));
    parts.push(`<text x="762" y="${y}" font-size="20" font-weight="700" fill="${col}">${midTxt}</text>`);
    parts.push(m2.place(860, y));
  }

  writeFileSync(join(IMG_DIR, "a0cd4f-chi4-and-s3.svg"), wrapSvg(W, H, parts.join("\n")));
}

// =========================================================
// 3. a0cd4f-frobenius-angles.svg
// =========================================================
{
  const W = 1100;
  const H = 640;
  const bcx = 278, bcy = 348, brad = 148;
  const parts = [];

  parts.push(`<text x="20" y="42" font-size="24" font-weight="700" fill="${INK}">Elliptic Curve Frobenius Angles and Unit-Circle Powers</text>`);
  const subEq = tex("E: y^2 + y = x^3 - x^2", SUB, 10.4);
  parts.push(subEq.place(20, 74));
  parts.push(`<text x="${(20 + subEq.w + 14).toFixed(1)}" y="74" font-size="20" fill="${SUB}">projects each prime angle onto cosine; powers set higher coefficients</text>`);

  // Left panel
  parts.push(`<rect x="20" y="96" width="522" height="522" rx="10" ry="10" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.5"/>`);
  parts.push(`<text x="281" y="134" font-size="21" font-weight="700" text-anchor="middle" fill="${INK}">Measured Angles on the Unit Circle</text>`);

  parts.push(`<line x1="${bcx - 188}" y1="${bcy}" x2="${bcx + 188}" y2="${bcy}" stroke="#475569" stroke-width="2"/>`);
  parts.push(`<line x1="${bcx}" y1="${bcy - 172}" x2="${bcx}" y2="${bcy + 8}" stroke="#64748b" stroke-width="1.5"/>`);
  parts.push(`<path d="M ${bcx - brad} ${bcy} A ${brad} ${brad} 0 0 1 ${bcx + brad} ${bcy}" fill="#eff6ff" fill-opacity="0.65" stroke="#1e293b" stroke-width="2.4"/>`);
  parts.push(`<path d="M ${bcx - brad} ${bcy} A ${brad} ${brad} 0 0 0 ${bcx + brad} ${bcy}" fill="none" stroke="#cbd5e1" stroke-width="1.4" stroke-dasharray="4,4"/>`);

  parts.push(`<text x="${bcx - brad - 10}" y="${bcy + 28}" font-size="20" text-anchor="middle" fill="#334155">-1</text>`);
  parts.push(`<text x="${bcx}" y="${bcy + 28}" font-size="20" text-anchor="middle" fill="#334155">0</text>`);
  parts.push(`<text x="${bcx + brad + 10}" y="${bcy + 28}" font-size="20" text-anchor="middle" fill="#334155">+1</text>`);

  parts.push(`<rect x="82" y="388" width="398" height="58" rx="6" ry="6" fill="#f8fafc"/>`);
  const projTex = tex("\\cos\\theta_p = \\dfrac{a_p}{2\\sqrt{p}}", INK, 10.6);
  parts.push(`<text x="100" y="426" font-size="20" fill="${INK}">Real projection:</text>`);
  parts.push(projTex.place(254, 426));

  const ptsE = [
    [13, 4, "#0f766e", "p=13\\;(56^\\circ)", 12, -8, "left"],
    [5, 1, "#2563eb", "p=5\\;(77^\\circ)", 16, -12, "left"],
    [19, 0, "#475569", "p=19\\;(90^\\circ)", -14, -22, "right"],
    [2, -2, "#c2410c", "p=2\\;(135^\\circ)", -14, -10, "right"],
  ];
  for (const [p, ap, col, tlbl, dx, dy, align] of ptsE) {
    const ang = Math.acos(ap / (2 * Math.sqrt(p)));
    const px = bcx + brad * Math.cos(ang);
    const py = bcy - brad * Math.sin(ang);
    parts.push(`<line x1="${px.toFixed(1)}" y1="${py.toFixed(1)}" x2="${px.toFixed(1)}" y2="${bcy}" stroke="${col}" stroke-width="1.8" stroke-dasharray="4,3"/>`);
    parts.push(`<line x1="${bcx}" y1="${bcy}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}" stroke="${col}" stroke-width="1.6" stroke-opacity="0.6"/>`);
    parts.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="7.5" fill="${col}" stroke="#ffffff" stroke-width="1.8"/>`);
    parts.push(`<circle cx="${px.toFixed(1)}" cy="${bcy}" r="4.5" fill="${col}"/>`);
    const m = tex(tlbl, col, 9.8);
    parts.push(align === "right" ? m.right(px + dx, py + dy) : m.place(px + dx, py + dy));
  }

  parts.push(`<rect x="38" y="498" width="486" height="100" rx="6" ry="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.3"/>`);
  parts.push(tex("p=2:\\; a_2 = -2 \\implies \\cos\\theta_2 = -1/\\sqrt{2}\\;(135^\\circ)", INK, 10.0).place(54, 534));
  parts.push(tex("p=5:\\; a_5 = +1 \\implies \\cos\\theta_5 = 1/(2\\sqrt{5})\\;(77^\\circ)", INK, 10.0).place(54, 578));

  // Right panel: z^k rotation for p=5
  parts.push(`<rect x="558" y="96" width="522" height="522" rx="10" ry="10" fill="#ffffff" stroke="#94a3b8" stroke-width="1.5"/>`);
  const p5t = tex("p = 5", INK, 10.8);
  parts.push(`<text x="904" y="132" font-size="21" font-weight="700" text-anchor="end" fill="${INK}">Powers Set Higher Terms (</text>`);
  parts.push(p5t.place(908, 132));
  parts.push(`<text x="${(908 + p5t.w + 2).toFixed(1)}" y="132" font-size="21" font-weight="700" fill="${INK}">)</text>`);
  parts.push(tex("\\dfrac{a_{p^k}}{p^{k/2}} = \\dfrac{\\sin((k+1)\\theta_p)}{\\sin\\theta_p}", "#1d4ed8", 10.2).center(819, 180));

  const rcx2 = 819, rcy2 = 344, rrad2 = 114;
  const th5 = Math.acos(1 / (2 * Math.sqrt(5)));
  parts.push(`<line x1="${rcx2 - 144}" y1="${rcy2}" x2="${rcx2 + 144}" y2="${rcy2}" stroke="#64748b" stroke-width="1.5"/>`);
  parts.push(`<line x1="${rcx2}" y1="${rcy2 - 134}" x2="${rcx2}" y2="${rcy2 + 134}" stroke="#64748b" stroke-width="1.5"/>`);
  parts.push(`<circle cx="${rcx2}" cy="${rcy2}" r="${rrad2}" fill="#f8fafc" stroke="#334155" stroke-width="2.2"/>`);

  const rotPts = [
    [1, "#2563eb", "z\\;(77^\\circ)", 16, -6, "left"],
    [2, "#c2410c", "z^2\\;(154^\\circ)", -14, -8, "right"],
    [3, "#7c3aed", "z^3\\;(231^\\circ)", -14, 22, "right"],
  ];
  for (const [k, col, tlbl, dx, dy, align] of rotPts) {
    const a = k * th5;
    const px = rcx2 + rrad2 * Math.cos(a);
    const py = rcy2 - rrad2 * Math.sin(a);
    parts.push(`<line x1="${rcx2}" y1="${rcy2}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}" stroke="${col}" stroke-width="2.2"/>`);
    parts.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="7.5" fill="${col}" stroke="#ffffff" stroke-width="1.8"/>`);
    const m = tex(tlbl, col, 10.2);
    parts.push(align === "right" ? m.right(px + dx, py + dy) : m.place(px + dx, py + dy));
  }

  parts.push(`<rect x="576" y="498" width="486" height="100" rx="6" ry="6" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.3"/>`);
  parts.push(tex("k=1:\\; a_5/\\sqrt{5} = +0.447\\;(= 2\\cos\\theta_5)", "#2563eb", 10.2).place(594, 534));
  const mK2 = tex("k=2:\\; a_{25}/5 = -4/5 = -0.800", "#c2410c", 10.0);
  parts.push(mK2.place(594, 578));
  parts.push(`<text x="${(594 + mK2.w + 10).toFixed(1)}" y="578" font-size="20" font-weight="700" fill="#c2410c">(matches)</text>`);

  writeFileSync(join(IMG_DIR, "a0cd4f-frobenius-angles.svg"), wrapSvg(W, H, parts.join("\n")));
}

// =========================================================
// 4. a0cd4f-gln-scope.svg
// =========================================================
{
  const W = 1100;
  const H = 570;
  const defs = `  <marker id="arr-r-c" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="8" markerHeight="8" orient="auto">
    <path d="M 1 1 L 9 5 L 1 9 z" fill="#1d4ed8"/>
  </marker>
  <marker id="arr-l-c" viewBox="0 0 10 10" refX="2" refY="5" markerWidth="8" markerHeight="8" orient="auto">
    <path d="M 9 1 L 1 5 L 9 9 z" fill="#1d4ed8"/>
  </marker>
  <marker id="arr-g-c" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">
    <path d="M 1 1 L 9 5 L 1 9 z" fill="#475569"/>
  </marker>`;

  const parts = [];
  parts.push(`<text x="20" y="42" font-size="24" font-weight="700" fill="${INK}">Exact Scope of the 1-to-1 Correspondence and Beyond</text>`);
  parts.push(`<text x="20" y="74" font-size="20" fill="${SUB}">Isogenous curves merge into one representation; Maass cusp forms lie outside the dictionary</text>`);

  // Far Left: Equations
  parts.push(`<rect x="20" y="108" width="218" height="236" rx="10" ry="10" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.6"/>`);
  parts.push(`<text x="129" y="144" font-size="20" font-weight="700" text-anchor="middle" fill="${INK}">Individual Curves</text>`);
  parts.push(`<rect x="36" y="164" width="186" height="44" rx="6" ry="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.3"/>`);
  parts.push(`<text x="129" y="193" font-size="20" text-anchor="middle" fill="${SUB}">Curve 11.a1</text>`);
  parts.push(`<rect x="36" y="218" width="186" height="44" rx="6" ry="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.3"/>`);
  parts.push(`<text x="129" y="247" font-size="20" text-anchor="middle" fill="${SUB}">Curve 11.a2</text>`);
  parts.push(`<rect x="36" y="272" width="186" height="44" rx="6" ry="6" fill="#eff6ff" stroke="#2563eb" stroke-width="1.6"/>`);
  parts.push(`<text x="129" y="301" font-size="20" font-weight="700" text-anchor="middle" fill="#1d4ed8">Curve 11.a3</text>`);

  parts.push(`<line x1="238" y1="186" x2="294" y2="230" stroke="#475569" stroke-width="2" marker-end="url(#arr-g-c)"/>`);
  parts.push(`<line x1="238" y1="240" x2="294" y2="240" stroke="#475569" stroke-width="2" marker-end="url(#arr-g-c)"/>`);
  parts.push(`<line x1="238" y1="294" x2="294" y2="250" stroke="#475569" stroke-width="2" marker-end="url(#arr-g-c)"/>`);
  parts.push(`<text x="129" y="380" font-size="20" text-anchor="middle" fill="${MUTED}">3 isogenous curves</text>`);
  parts.push(`<text x="129" y="408" font-size="20" text-anchor="middle" fill="${MUTED}">map to the same one</text>`);

  // Middle-Left: Galois side
  parts.push(`<rect x="302" y="108" width="276" height="236" rx="10" ry="10" fill="#eff6ff" stroke="#2563eb" stroke-width="2.2"/>`);
  parts.push(`<text x="440" y="146" font-size="21" font-weight="700" text-anchor="middle" fill="#1d4ed8">Equations (Galois Side)</text>`);
  parts.push(`<rect x="320" y="168" width="240" height="156" rx="8" ry="8" fill="#ffffff" stroke="#3b82f6" stroke-width="1.6"/>`);
  parts.push(`<text x="440" y="206" font-size="20" font-weight="700" text-anchor="middle" fill="${INK}">Irreducible geometric</text>`);
  const nt = tex("n", INK, 11.0);
  parts.push(nt.place(356, 238));
  parts.push(`<text x="${(356 + nt.w + 2).toFixed(1)}" y="238" font-size="20" font-weight="700" fill="${INK}">-dim Galois rep.</text>`);
  parts.push(`<text x="440" y="276" font-size="20" text-anchor="middle" fill="${MUTED}">Indecomposable matrices</text>`);
  parts.push(`<text x="440" y="306" font-size="20" text-anchor="middle" fill="${MUTED}">Unramified almost all p</text>`);

  // Bidirectional 1-to-1 arrow
  parts.push(`<line x1="586" y1="242" x2="710" y2="242" stroke="#1d4ed8" stroke-width="3" marker-start="url(#arr-l-c)" marker-end="url(#arr-r-c)"/>`);
  parts.push(`<text x="648" y="218" font-size="20" font-weight="700" text-anchor="middle" fill="#1d4ed8">1-to-1</text>`);
  parts.push(`<text x="648" y="276" font-size="20" text-anchor="middle" fill="#1e3a8a">(Reciprocity)</text>`);

  // Right: Automorphic side
  parts.push(`<rect x="718" y="108" width="362" height="438" rx="10" ry="10" fill="#fff7ed" stroke="#ea580c" stroke-width="2.2"/>`);
  const glnH = tex("\\mathrm{GL}_n", "#c2410c", 11.0);
  parts.push(`<text x="742" y="146" font-size="21" font-weight="700" fill="#c2410c">All</text>`);
  parts.push(glnH.place(776, 146));
  parts.push(`<text x="${(776 + glnH.w + 8).toFixed(1)}" y="146" font-size="21" font-weight="700" fill="#c2410c">Automorphic Reps.</text>`);

  parts.push(`<rect x="738" y="168" width="322" height="156" rx="8" ry="8" fill="#eff6ff" stroke="#2563eb" stroke-width="2"/>`);
  parts.push(`<text x="899" y="206" font-size="20" font-weight="700" text-anchor="middle" fill="#1d4ed8">Algebraic Cuspidal Reps.</text>`);
  parts.push(`<text x="899" y="242" font-size="20" text-anchor="middle" fill="${INK}">Waves with integral parameters</text>`);
  parts.push(`<text x="899" y="276" font-size="20" text-anchor="middle" fill="${MUTED}">Holomorphic forms (wt. ≥ 1)</text>`);
  const lamEq = tex("\\lambda = 1/4", MUTED, 10.2);
  parts.push(`<text x="774" y="308" font-size="20" fill="${MUTED}">Maass forms with</text>`);
  parts.push(lamEq.place(944, 308));

  parts.push(`<rect x="738" y="346" width="322" height="178" rx="8" ry="8" fill="#ffffff" stroke="#ea580c" stroke-width="1.8" stroke-dasharray="6,4"/>`);
  parts.push(`<text x="899" y="384" font-size="20" font-weight="700" text-anchor="middle" fill="#c2410c">Outside: Maass Cusp Forms</text>`);
  const lamGt = tex("\\lambda > 1/4", "#7c2d12", 10.4);
  parts.push(`<text x="758" y="422" font-size="20" fill="#7c2d12">Laplacian eigenvalue</text>`);
  parts.push(lamGt.place(956, 422));
  parts.push(`<text x="899" y="460" font-size="20" text-anchor="middle" fill="${SUB}">No Galois partner</text>`);
  const symK = tex("\\mathrm{Sym}^k", "#991b1b", 10.4);
  parts.push(`<text x="760" y="498" font-size="20" font-weight="700" fill="#991b1b">Target of</text>`);
  parts.push(symK.place(856, 498));
  parts.push(`<text x="${(856 + symK.w + 8).toFixed(1)}" y="498" font-size="20" font-weight="700" fill="#991b1b">functoriality</text>`);

  writeFileSync(join(IMG_DIR, "a0cd4f-gln-scope.svg"), wrapSvg(W, H, parts.join("\n"), defs));
}

// =========================================================
// 5. a0cd4f-functoriality.svg
// =========================================================
{
  const W = 1100;
  const H = 700;
  const defs = `  <marker id="arr-lift" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="8" markerHeight="8" orient="auto">
    <path d="M 1 1 L 9 5 L 1 9 z" fill="#1d4ed8"/>
  </marker>`;

  const rVal = 1.10, pVal = 101, boundVal = Math.sqrt(pVal), kMax = 32, yMax = 20.0;
  const cx = 196, cy = 390, radU = 94;
  const th = (135 * Math.PI) / 180;
  const nx1 = cx + radU * Math.cos(th), ny1 = cy - radU * Math.sin(th);
  const nx2 = cx + radU * Math.cos(th), ny2 = cy + radU * Math.sin(th);
  const vxOut = cx + radU * rVal, vxIn = cx + radU / rVal;

  const px0 = 616, px1 = 1062, py0 = 568, py1 = 206;
  const mapX = (k) => px0 + (k / kMax) * (px1 - px0);
  const mapY = (v) => py0 - (v / yMax) * (py0 - py1);

  const ptsGuide = [];
  for (let s = 0; s <= 64; s++) {
    const k = s * (kMax / 64);
    const v = Math.pow(rVal, k);
    if (v <= yMax) ptsGuide.push(`${mapX(k).toFixed(1)},${mapY(v).toFixed(1)}`);
  }
  const kTop = Math.log(yMax) / Math.log(rVal);
  if (kTop <= kMax) ptsGuide.push(`${mapX(kTop).toFixed(1)},${mapY(yMax).toFixed(1)}`);

  const dotsSvg = [];
  for (let k = 1; k <= kMax; k++) {
    const v = Math.pow(rVal, k);
    if (v <= yMax) {
      const xk = mapX(k), yk = mapY(v);
      if (k === 25) {
        dotsSvg.push(`<circle cx="${xk.toFixed(1)}" cy="${yk.toFixed(1)}" r="8" fill="#991b1b" stroke="#ffffff" stroke-width="2"/>`);
      } else if (k === 4) {
        dotsSvg.push(`<circle cx="${xk.toFixed(1)}" cy="${yk.toFixed(1)}" r="6" fill="#1d4ed8" stroke="#ffffff" stroke-width="1.4"/>`);
      } else {
        const col = v > boundVal ? "#991b1b" : "#c2410c";
        dotsSvg.push(`<circle cx="${xk.toFixed(1)}" cy="${yk.toFixed(1)}" r="3.8" fill="${col}"/>`);
      }
    }
  }

  const x25 = mapX(25), y25 = mapY(Math.pow(rVal, 25));
  const yBound = mapY(boundVal), x4 = mapX(4);

  const parts = [];
  parts.push(`<text x="16" y="42" font-size="24" font-weight="700" fill="${INK}">Symmetric-Power Contradiction (Ramanujan for Maass Forms)</text>`);
  parts.push(`<text x="16" y="74" font-size="20" fill="${SUB}">Holomorphic forms (wt. ≥ 2) are proved; Maass forms stay open beyond</text>`);
  const kle4 = tex("k \\le 4", SUB, 10.6);
  parts.push(kle4.place(668, 74));

  // Left panel
  parts.push(`<rect x="16" y="96" width="358" height="584" rx="10" ry="10" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.5"/>`);
  const apbp = tex("\\alpha_p\\beta_p = 1", INK, 10.6);
  parts.push(`<text x="150" y="132" font-size="20" font-weight="700" text-anchor="end" fill="${INK}">Two roots,</text>`);
  parts.push(apbp.place(160, 132));
  parts.push(tex("X^2 - \\lambda_p X + 1 = 0", SUB, 10.4).center(195, 168));

  const epm = tex("e^{\\pm i\\theta_p}", "#0f766e", 10.6);
  parts.push(`<text x="116" y="212" font-size="20" font-weight="700" text-anchor="end" fill="#0f766e">Goal:</text>`);
  parts.push(epm.place(126, 212));
  parts.push(`<text x="${(126 + epm.w + 8).toFixed(1)}" y="212" font-size="20" font-weight="700" fill="#0f766e">on unit circle</text>`);
  parts.push(tex("\\lambda_p = 2\\cos\\theta_p\\;(|\\lambda_p| \\le 2)", SUB, 10.0).center(195, 246));

  parts.push(`<line x1="${cx - 122}" y1="${cy}" x2="${cx + 128}" y2="${cy}" stroke="#64748b" stroke-width="1.6"/>`);
  parts.push(`<line x1="${cx}" y1="${cy - 108}" x2="${cx}" y2="${cy + 108}" stroke="#64748b" stroke-width="1.6"/>`);
  parts.push(`<text x="${cx + 134}" y="${cy + 7}" font-size="20" fill="#334155">Re</text>`);
  parts.push(`<text x="${cx + 10}" y="${cy - 94}" font-size="20" fill="#334155">Im</text>`);
  parts.push(`<circle cx="${cx}" cy="${cy}" r="${radU}" fill="#eff6ff" fill-opacity="0.55" stroke="#0f766e" stroke-width="2.2"/>`);

  parts.push(`<line x1="${nx1.toFixed(1)}" y1="${ny1.toFixed(1)}" x2="${nx2.toFixed(1)}" y2="${ny2.toFixed(1)}" stroke="#0f766e" stroke-width="1.5" stroke-dasharray="4,3"/>`);
  parts.push(`<circle cx="${nx1.toFixed(1)}" cy="${ny1.toFixed(1)}" r="6.2" fill="#0f766e"/>`);
  parts.push(`<circle cx="${nx2.toFixed(1)}" cy="${ny2.toFixed(1)}" r="6.2" fill="#0f766e"/>`);
  parts.push(tex("e^{+i\\theta}", "#0f766e", 10.4).right(nx1 - 8, ny1 - 8));
  parts.push(tex("e^{-i\\theta}", "#0f766e", 10.4).right(nx2 - 8, ny2 + 24));

  parts.push(`<circle cx="${vxIn.toFixed(1)}" cy="${cy}" r="4.8" fill="#c2410c" stroke="#ffffff" stroke-width="1.2"/>`);
  parts.push(`<circle cx="${vxOut.toFixed(1)}" cy="${cy}" r="5.2" fill="#991b1b" stroke="#ffffff" stroke-width="1.2"/>`);

  parts.push(`<line x1="${vxOut.toFixed(1)}" y1="${cy + 8}" x2="${vxOut.toFixed(1)}" y2="546" stroke="#991b1b" stroke-width="1.6"/>`);
  parts.push(`<line x1="${vxIn.toFixed(1)}" y1="${cy + 8}" x2="${vxIn.toFixed(1)}" y2="546" stroke="#c2410c" stroke-width="1.6" stroke-dasharray="3,2"/>`);
  parts.push(`<rect x="28" y="548" width="334" height="114" rx="6" ry="6" fill="#fff7ed" stroke="#ea580c" stroke-width="1.5"/>`);
  parts.push(`<text x="195" y="580" font-size="20" font-weight="700" text-anchor="middle" fill="#991b1b">Suppose real reciprocal pair</text>`);
  parts.push(tex("r = 1.10,\\; 1/r \\approx 0.91\\;(\\cos \\to \\cosh)", "#7c2d12", 8.8).center(195, 614));
  parts.push(`<text x="195" y="646" font-size="20" text-anchor="middle" fill="${SUB}">One inside forces one outside</text>`);

  // Center bridge
  parts.push(`<rect x="384" y="232" width="160" height="104" rx="6" ry="6" fill="#eff6ff" stroke="#2563eb" stroke-width="1.6"/>`);
  parts.push(`<text x="464" y="262" font-size="20" font-weight="700" text-anchor="middle" fill="#1d4ed8">Sym. power</text>`);
  parts.push(tex("\\mathrm{Sym}^k", "#1e3a8a", 11.2).center(464, 294));
  parts.push(tex("\\mathrm{GL}_2 \\to \\mathrm{GL}_{k+1}", INK, 9.6).center(464, 324));
  parts.push(`<line x1="394" y1="364" x2="532" y2="364" stroke="#1d4ed8" stroke-width="3.2" marker-end="url(#arr-lift)"/>`);
  parts.push(tex("\\alpha^k,\\dots,\\beta^k", INK, 10.6).center(464, 402));
  parts.push(`<text x="464" y="434" font-size="20" text-anchor="middle" fill="${SUB}">Cuspidal sum</text>`);

  // Right panel
  parts.push(`<rect x="554" y="96" width="532" height="584" rx="10" ry="10" fill="#ffffff" stroke="#94a3b8" stroke-width="1.5"/>`);
  const rkTitle = tex("r^k\\;(p = 101,\\; r = 1.10)", INK, 10.6);
  parts.push(`<text x="734" y="132" font-size="20" font-weight="700" text-anchor="end" fill="${INK}">Max parameter</text>`);
  parts.push(rkTitle.place(744, 132));
  const ksRef = tex("101^{7/64} \\approx 1.66", SUB, 10.2);
  parts.push(`<text x="756" y="168" font-size="20" text-anchor="end" fill="${SUB}">Violation below</text>`);
  parts.push(ksRef.place(766, 168));

  for (const yv of [0, 5, 10, 15, 20]) {
    parts.push(`<line x1="${px0}" y1="${mapY(yv).toFixed(1)}" x2="${px1}" y2="${mapY(yv).toFixed(1)}" stroke="#e2e8f0" stroke-width="1.2"/>`);
    parts.push(`<text x="${px0 - 12}" y="${(mapY(yv) + 7).toFixed(1)}" font-size="20" text-anchor="end" fill="${SUB}">${yv}</text>`);
  }
  for (const xv of [0, 8, 16, 24, 32]) {
    parts.push(`<line x1="${mapX(xv).toFixed(1)}" y1="${py0}" x2="${mapX(xv).toFixed(1)}" y2="${py0 + 7}" stroke="#334155" stroke-width="1.6"/>`);
    parts.push(`<text x="${mapX(xv).toFixed(1)}" y="${py0 + 30}" font-size="20" text-anchor="middle" fill="${SUB}">${xv}</text>`);
  }
  parts.push(`<line x1="${px0}" y1="${py0}" x2="${px1}" y2="${py0}" stroke="${SUB}" stroke-width="2"/>`);
  parts.push(`<line x1="${px0}" y1="${py0}" x2="${px0}" y2="${py1}" stroke="${SUB}" stroke-width="2"/>`);
  parts.push(`<text x="${((px0 + px1) / 2).toFixed(1)}" y="${py0 + 74}" font-size="20" text-anchor="middle" fill="${INK}">Symmetric power k (integer, rank k + 1)</text>`);

  parts.push(`<rect x="${px0}" y="${py1}" width="${px1 - px0}" height="${(yBound - py1).toFixed(1)}" fill="#fee2e2" fill-opacity="0.45"/>`);
  parts.push(`<line x1="${px0}" y1="${yBound.toFixed(1)}" x2="${px1}" y2="${yBound.toFixed(1)}" stroke="#991b1b" stroke-width="2.4" stroke-dasharray="7,5"/>`);
  parts.push(`<text x="${px0 + 10}" y="${(yBound - 12).toFixed(1)}" font-size="20" font-weight="700" fill="#991b1b">Uniform bound</text>`);
  parts.push(tex("\\sqrt{p} \\approx 10.05", "#991b1b", 10.6).place(px0 + 162, yBound - 12));

  parts.push(`<rect x="${px0 + 10}" y="${py1 + 14}" width="322" height="78" rx="6" ry="6" fill="#ffffff" stroke="#dc2626" stroke-width="1.5"/>`);
  const k25t = tex("k = 25", "#991b1b", 10.6);
  parts.push(`<text x="${px0 + 22}" y="${py1 + 45}" font-size="20" font-weight="700" fill="#991b1b">Contradiction at</text>`);
  parts.push(k25t.place(px0 + 188, py1 + 45));
  parts.push(tex("1.10^{25} \\approx 10.83 > \\sqrt{101}", "#7c2d12", 10.2).place(px0 + 22, py1 + 79));
  parts.push(`<line x1="${px0 + 332}" y1="${py1 + 58}" x2="${(x25 - 9).toFixed(1)}" y2="${(y25 - 5).toFixed(1)}" stroke="#991b1b" stroke-width="1.8"/>`);

  parts.push(`<line x1="${px0}" y1="${mapY(1).toFixed(1)}" x2="${px1}" y2="${mapY(1).toFixed(1)}" stroke="#0f766e" stroke-width="3"/>`);
  const normEq = tex("|\\alpha_p| = 1 \\to 1^k = 1", "#0f766e", 9.6);
  parts.push(`<text x="${mapX(14.8).toFixed(1)}" y="${mapY(2.0).toFixed(1)}" font-size="20" font-weight="700" fill="#0f766e">Thus:</text>`);
  parts.push(normEq.place(mapX(14.8) + 60, mapY(2.0)));

  parts.push(`<line x1="${x4.toFixed(1)}" y1="${py0}" x2="${x4.toFixed(1)}" y2="${mapY(5.8).toFixed(1)}" stroke="#1d4ed8" stroke-width="1.5" stroke-dasharray="4,3"/>`);
  const k4t = tex("k \\le 4", "#1d4ed8", 10.6);
  parts.push(k4t.place(x4 + 10, mapY(6.2)));
  parts.push(`<text x="${(x4 + 10 + k4t.w + 6).toFixed(1)}" y="${mapY(6.2).toFixed(1)}" font-size="20" font-weight="700" fill="#1d4ed8">proved</text>`);
  parts.push(`<text x="${(x4 + 10).toFixed(1)}" y="${mapY(4.7).toFixed(1)}" font-size="20" fill="#1e3a8a">(Kim 2003)</text>`);

  parts.push(`<polyline points="${ptsGuide.join(" ")}" fill="none" stroke="#c2410c" stroke-width="1.8" stroke-dasharray="4,3"/>`);
  parts.push(dotsSvg.join("\n"));

  writeFileSync(join(IMG_DIR, "a0cd4f-functoriality.svg"), wrapSvg(W, H, parts.join("\n"), defs));
}

// =========================================================
// 6. a0cd4f-ramanujan-history.svg
// =========================================================
{
  const W = 1100;
  const H = 580;
  const hx0 = 110, hx1 = 1044, hy0 = 468, hy1 = 152;
  const hmy = (v) => hy0 - (v / 0.55) * (hy0 - hy1);

  const stages = [
    { topTex: "\\tfrac{1}{2} = 0.500", lbl: "Trivial", lblTex: null, auth: "Base bound", val: 0.5, col: "#64748b" },
    { topTex: "\\tfrac{1}{4} = 0.250", lbl: "(1978)", lblTex: "\\mathrm{Sym}^2", auth: "Gelbart-Jacquet", val: 0.25, col: "#2563eb" },
    { topTex: "\\tfrac{5}{34} \\approx 0.147", lbl: "(2002)", lblTex: "\\mathrm{Sym}^3", auth: "Kim-Shahidi", val: 5 / 34, col: "#0d9488" },
    { topTex: "\\tfrac{7}{64} \\approx 0.109", lbl: "(2003)", lblTex: "\\mathrm{Sym}^4", auth: "Kim-Sarnak", val: 7 / 64, col: "#c2410c" },
    { topTex: "0", lbl: "(target)", lblTex: "\\mathrm{Sym}^k", auth: "Ramanujan conj.", val: 0.0, col: "#0f766e" },
  ];

  const barW = 128;
  const xs = stages.map((_, i) => hx0 + 50 + i * 190);
  const parts = [];

  const titleTheta = tex("|\\alpha_p| \\le p^\\vartheta", INK, 11.4);
  parts.push(`<text x="20" y="42" font-size="24" font-weight="700" fill="${INK}">History of the Upper Exponent</text>`);
  parts.push(titleTheta.place(378, 42));
  parts.push(`<text x="${(378 + titleTheta.w + 10).toFixed(1)}" y="42" font-size="24" font-weight="700" fill="${INK}">for Maass Forms</text>`);
  parts.push(`<text x="20" y="76" font-size="20" fill="${SUB}">Symmetric powers plus analytic refinements lowered the ceiling from 1/2 to 7/64 (target: 0)</text>`);

  for (const yv of [0.0, 0.1, 0.2, 0.3, 0.4, 0.5]) {
    parts.push(`<line x1="${hx0}" y1="${hmy(yv).toFixed(1)}" x2="${hx1}" y2="${hmy(yv).toFixed(1)}" stroke="#e2e8f0" stroke-width="1.3"/>`);
    parts.push(`<text x="${hx0 - 14}" y="${(hmy(yv) + 7).toFixed(1)}" font-size="20" text-anchor="end" fill="${SUB}">${yv.toFixed(1)}</text>`);
  }
  parts.push(`<line x1="${hx0}" y1="${hy0}" x2="${hx1}" y2="${hy0}" stroke="${SUB}" stroke-width="2.2"/>`);
  parts.push(`<line x1="${hx0}" y1="${hy0}" x2="${hx0}" y2="${hy1}" stroke="${SUB}" stroke-width="2.2"/>`);
  parts.push(`<text x="22" y="136" font-size="20" font-weight="700" fill="${INK}">Exp.</text>`);
  parts.push(tex("\\vartheta", INK, 11.4).place(72, 136));

  for (let i = 0; i < stages.length; i++) {
    const s = stages[i];
    const x = xs[i];
    const cx = x + barW / 2;
    const yt = hmy(s.val);
    const bh = hy0 - yt;
    if (bh > 2) {
      parts.push(`<rect x="${x}" y="${yt.toFixed(1)}" width="${barW}" height="${bh.toFixed(1)}" fill="${s.col}" fill-opacity="0.88"/>`);
      parts.push(tex(s.topTex, s.col, 10.6).center(cx, yt - 12));
    } else {
      parts.push(`<line x1="${x}" y1="${hy0}" x2="${x + barW}" y2="${hy0}" stroke="${s.col}" stroke-width="6"/>`);
      parts.push(`<circle cx="${cx}" cy="${hy0}" r="8" fill="${s.col}" stroke="#ffffff" stroke-width="2"/>`);
      const zeroT = tex("0", s.col, 11.0);
      parts.push(zeroT.place(cx - 64, hy0 - 18));
      parts.push(`<text x="${(cx - 64 + zeroT.w + 6).toFixed(1)}" y="${hy0 - 18}" font-size="20" font-weight="700" fill="${s.col}">(unit circle)</text>`);
    }
    if (s.lblTex) {
      const lt = tex(s.lblTex, INK, 10.4);
      const totalW = lt.w + 6 + 68;
      const sx = cx - totalW / 2;
      parts.push(lt.place(sx, hy0 + 36));
      parts.push(`<text x="${(sx + lt.w + 6).toFixed(1)}" y="${hy0 + 36}" font-size="20" font-weight="700" fill="${INK}">${s.lbl}</text>`);
    } else {
      parts.push(`<text x="${cx}" y="${hy0 + 36}" font-size="20" font-weight="700" text-anchor="middle" fill="${INK}">${s.lbl}</text>`);
    }
    parts.push(`<text x="${cx}" y="${hy0 + 68}" font-size="20" text-anchor="middle" fill="${MUTED}">${s.auth}</text>`);
  }

  writeFileSync(join(IMG_DIR, "a0cd4f-ramanujan-history.svg"), wrapSvg(W, H, parts.join("\n")));
}

console.log("Generated all 6 English TeX-embedded SVGs!");
