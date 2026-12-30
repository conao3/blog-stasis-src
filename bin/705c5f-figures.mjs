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
const FONT_JA = "'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Noto Sans JP', 'Yu Gothic', sans-serif";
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
      font-family: ${FONT_JA};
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
// 1. 705c5f-ladder.svg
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
    {
      y: 264, h: 138,
      tag: "階数 1 (可換)", dimTex: "\\mathrm{GL}_1", dimNote: "類体論 (定理)",
      leftTex: "x^2 + 1 \\equiv 0 \\pmod p",
      leftSubPre: "奇素数で解 ⇔", leftSubTex: "p = u^2 + v^2",
      midTop: "符号 ±1 一致", midTex: "\\text{Dirichlet } L",
      rightTex: "\\chi_{-4}(p) = \\sin(\\pi p / 2)",
      rightSub: "周期 4 の乗法指標",
      bg: "#f0f9ff", stroke: "#0284c7", accent: "#0369a1",
    },
    {
      y: 422, h: 138,
      tag: "階数 2 (非可換)", dimTex: "\\mathrm{GL}_2", dimNote: "重み 1 (定理)",
      leftTex: "x^3 - 2 \\equiv 0 \\pmod p",
      leftSubPre: "非可換群", leftSubTex: "S_3", leftSubPost: ": 合同条件で分類不可",
      midTopTex: "(\\text{根の数}) - 1 = a_p", midSub: "p > 3 の全素数",
      rightTex: "\\eta(6z)\\eta(18z)",
      rightSubTex: "a_7 = -1,\\; a_{31} = 2",
      bg: "#f0fdfa", stroke: "#0d9488", accent: "#0f766e",
    },
    {
      y: 580, h: 142,
      tag: "階数 2 (幾何)", dimTex: "\\mathrm{GL}_2", dimNote: "保型性 (定理)",
      leftTop: "楕円曲線の解の個数 (良素数)",
      leftTex2: "a_p = 2\\sqrt{p}\\cos\\theta_p",
      midTopPre: "角度", midTopTexInline: "\\theta_p", midTopPost: "が一致", midSub: "Hasse-Weil L",
      rightTop: "重み 2 新形式",
      rightTex2: "\\Gamma_0(N)\\text{ 商上の } T_p\\text{ 固有波}",
      rightSubManual: true,
      bg: "#eff6ff", stroke: "#2563eb", accent: "#1d4ed8",
    },
    {
      y: 742, h: 150,
      tag: "任意階数", tagTex: "n", dimTex: "\\mathrm{GL}_n", dimNote: "(数体、予想)",
      leftTop: "既約で幾何的な行列データ",
      leftSubManual: "n 次元ガロア表現",
      midTop: "全良素数で一致", midSub: "代数的範囲 1 対 1",
      rightTop: "代数的な尖点保型表現",
      rightSubManual2: "全素数で同時固有な波",
      bg: "#fff7ed", stroke: "#ea580c", accent: "#c2410c",
    },
  ];

  const parts = [];
  parts.push(`<text x="24" y="44" font-size="24" font-weight="700" fill="${INK}">三角関数からラングランズ予想へ: 方程式の言語と波の言語</text>`);
  parts.push(`<text x="24" y="76" font-size="20" fill="${SUB}">複素単位円の角度を余弦で読む発想が、類体論から楕円曲線、一般階数の相互律まで貫く</text>`);

  // Key Idea Banner
  parts.push(`<rect x="24" y="96" width="1062" height="88" rx="8" ry="8" fill="#f8fafc" stroke="#64748b" stroke-width="1.6"/>`);
  parts.push(`<rect x="38" y="114" width="160" height="52" rx="6" ry="6" fill="#e2e8f0"/>`);
  parts.push(`<text x="118" y="147" font-size="20" font-weight="700" text-anchor="middle" fill="${INK}">鍵となる発想</text>`);
  parts.push(keyFormula.place(218, 134));
  parts.push(`<text x="${(218 + keyFormula.w + 14).toFixed(1)}" y="134" font-size="20" font-weight="700" fill="${INK}">は複素単位円上の回転固有値の和 (トレース)</text>`);
  parts.push(`<text x="218" y="169" font-size="20" fill="${SUB}">実数の余弦では複雑な累乗則が、複素固有値</text>`);
  parts.push(keySub1.place(628, 169));
  parts.push(`<text x="${(628 + keySub1.w + 10).toFixed(1)}" y="169" font-size="20" fill="${SUB}">なら単純な掛け算</text>`);
  parts.push(keySub2.place(628 + keySub1.w + 178, 169));
  parts.push(`<text x="${(628 + keySub1.w + 178 + keySub2.w + 8).toFixed(1)}" y="169" font-size="20" fill="${SUB}">になる</text>`);

  // Headers
  parts.push(`<rect x="34" y="204" width="196" height="42" rx="6" ry="6" fill="#e2e8f0"/>`);
  parts.push(`<text x="132" y="232" font-size="20" font-weight="700" text-anchor="middle" fill="${INK}">例を読む順</text>`);
  parts.push(`<rect x="242" y="204" width="320" height="42" rx="6" ry="6" fill="#e2e8f0"/>`);
  parts.push(`<text x="402" y="232" font-size="20" font-weight="700" text-anchor="middle" fill="${INK}">方程式の言語 (ガロア側)</text>`);
  parts.push(`<rect x="570" y="204" width="192" height="42" rx="6" ry="6" fill="#f1f5f9"/>`);
  parts.push(`<text x="666" y="232" font-size="20" font-weight="700" text-anchor="middle" fill="${INK}">一致データ</text>`);
  parts.push(`<rect x="770" y="204" width="316" height="42" rx="6" ry="6" fill="#dbeafe"/>`);
  parts.push(`<text x="928" y="232" font-size="20" font-weight="700" text-anchor="middle" fill="#1e3a8a">波の言語 (保型側)</text>`);

  parts.push(`<line x1="18" y1="274" x2="18" y2="878" stroke="#334155" stroke-width="2.5" marker-end="url(#arr-down)"/>`);

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const cy = r.y + r.h / 2;
    const sw = i === 3 ? "2.5" : "1.6";

    // Tag col
    parts.push(`<rect x="34" y="${r.y}" width="196" height="${r.h}" rx="8" ry="8" fill="${r.bg}" stroke="${r.stroke}" stroke-width="${sw}"/>`);
    if (r.tagTex) {
      const tt = tex(r.tagTex, r.accent, 11.0);
      parts.push(`<text x="118" y="${r.y + 52}" font-size="20" font-weight="700" text-anchor="middle" fill="${r.accent}">${r.tag}</text>`);
      parts.push(tt.place(164, r.y + 52));
    } else {
      parts.push(`<text x="132" y="${r.y + 52}" font-size="20" font-weight="700" text-anchor="middle" fill="${r.accent}">${r.tag}</text>`);
    }
    const dt = tex(r.dimTex, INK, 10.6);
    parts.push(dt.place(46, r.y + 98));
    parts.push(`<text x="${(46 + dt.w + 8).toFixed(1)}" y="${r.y + 98}" font-size="20" fill="${INK}">${r.dimNote}</text>`);

    // Left col
    parts.push(`<rect x="242" y="${r.y}" width="320" height="${r.h}" rx="8" ry="8" fill="${r.bg}" stroke="${r.stroke}" stroke-width="${sw}"/>`);
    if (i === 0) {
      const lt = tex(r.leftTex, INK, 11.0);
      const st = tex(r.leftSubTex, SUB, 10.4);
      parts.push(lt.center(402, r.y + 54));
      parts.push(`<text x="258" y="${r.y + 102}" font-size="20" fill="${SUB}">${r.leftSubPre}</text>`);
      parts.push(st.place(392, r.y + 102));
    } else if (i === 1) {
      const lt = tex(r.leftTex, INK, 11.0);
      const s3 = tex("S_3", SUB, 10.4);
      parts.push(lt.center(402, r.y + 54));
      parts.push(s3.place(258, r.y + 102));
      parts.push(`<text x="${(258 + s3.w + 6).toFixed(1)}" y="${r.y + 102}" font-size="20" fill="${SUB}">: 合同条件で分類不可</text>`);
    } else if (i === 2) {
      const lt2 = tex(r.leftTex2, "#1d4ed8", 11.2);
      parts.push(`<text x="402" y="${r.y + 52}" font-size="20" font-weight="700" text-anchor="middle" fill="${INK}">${r.leftTop}</text>`);
      parts.push(lt2.center(402, r.y + 106));
    } else {
      const nt = tex("n", SUB, 10.6);
      parts.push(`<text x="402" y="${r.y + 56}" font-size="20" font-weight="700" text-anchor="middle" fill="${INK}">${r.leftTop}</text>`);
      parts.push(nt.place(298, r.y + 104));
      parts.push(`<text x="${(298 + nt.w + 6).toFixed(1)}" y="${r.y + 104}" font-size="20" fill="${SUB}">次元ガロア表現</text>`);
    }

    // Mid arrow & labels
    parts.push(`<line x1="572" y1="${cy + 2}" x2="760" y2="${cy + 2}" stroke="#1e293b" stroke-width="2.2" marker-start="url(#arr-l)" marker-end="url(#arr-r)"/>`);
    if (i === 0) {
      parts.push(`<text x="666" y="${r.y + 44}" font-size="20" font-weight="700" text-anchor="middle" fill="${r.accent}">符号 ±1 一致</text>`);
      parts.push(`<text x="666" y="${r.y + 106}" font-size="20" text-anchor="middle" fill="${SUB}">Dirichlet L</text>`);
    } else if (i === 1) {
      const ap = tex("= a_p", r.accent, 10.6);
      parts.push(`<text x="676" y="${r.y + 44}" font-size="20" font-weight="700" text-anchor="end" fill="${r.accent}">根の数-1</text>`);
      parts.push(ap.place(682, r.y + 44));
      const pg3 = tex("p > 3", SUB, 10.2);
      parts.push(pg3.place(592, r.y + 106));
      parts.push(`<text x="${(592 + pg3.w + 6).toFixed(1)}" y="${r.y + 106}" font-size="20" fill="${SUB}">で一致</text>`);
    } else if (i === 2) {
      const tht = tex("\\theta_p", r.accent, 10.8);
      parts.push(`<text x="638" y="${r.y + 44}" font-size="20" font-weight="700" text-anchor="end" fill="${r.accent}">角度</text>`);
      parts.push(tht.place(644, r.y + 44));
      parts.push(`<text x="${(644 + tht.w + 6).toFixed(1)}" y="${r.y + 44}" font-size="20" font-weight="700" fill="${r.accent}">一致</text>`);
      parts.push(`<text x="666" y="${r.y + 106}" font-size="20" text-anchor="middle" fill="${SUB}">Hasse-Weil L</text>`);
    } else {
      parts.push(`<text x="666" y="${r.y + 46}" font-size="20" font-weight="700" text-anchor="middle" fill="${r.accent}">全良素数で一致</text>`);
      parts.push(`<text x="666" y="${r.y + 110}" font-size="20" text-anchor="middle" fill="${SUB}">代数的範囲 1対1</text>`);
    }

    // Right col
    parts.push(`<rect x="770" y="${r.y}" width="316" height="${r.h}" rx="8" ry="8" fill="${r.bg}" stroke="${r.stroke}" stroke-width="${sw}"/>`);
    if (i === 0) {
      const rt = tex(r.rightTex, INK, 10.8);
      parts.push(rt.center(928, r.y + 54));
      parts.push(`<text x="928" y="${r.y + 102}" font-size="20" text-anchor="middle" fill="${SUB}">${r.rightSub}</text>`);
    } else if (i === 1) {
      const rt = tex(r.rightTex, INK, 11.2);
      const rst = tex(r.rightSubTex, SUB, 10.6);
      parts.push(rt.center(928, r.y + 54));
      parts.push(rst.center(928, r.y + 104));
    } else if (i === 2) {
      const g0 = tex("\\Gamma_0(N)", INK, 10.6);
      const tp = tex("T_p", SUB, 10.6);
      parts.push(`<text x="890" y="${r.y + 52}" font-size="20" font-weight="700" text-anchor="middle" fill="${INK}">重み 2 新形式</text>`);
      parts.push(g0.place(962, r.y + 52));
      parts.push(`<text x="790" y="${r.y + 104}" font-size="20" fill="${SUB}">ヘッケ作用素</text>`);
      parts.push(tp.place(918, r.y + 104));
      parts.push(`<text x="${(918 + tp.w + 6).toFixed(1)}" y="${r.y + 104}" font-size="20" fill="${SUB}">の固有波</text>`);
    } else {
      const gln = tex("\\mathrm{GL}_n", INK, 11.0);
      parts.push(gln.place(792, r.y + 56));
      parts.push(`<text x="${(792 + gln.w + 8).toFixed(1)}" y="${r.y + 56}" font-size="20" font-weight="700" fill="${INK}">の代数的保型表現</text>`);
      parts.push(`<text x="928" y="${r.y + 104}" font-size="20" text-anchor="middle" fill="${SUB}">全素数で同時固有な波</text>`);
    }
  }

  writeFileSync(join(IMG_DIR, "705c5f-ladder.svg"), wrapSvg(W, H, parts.join("\n"), defs));
}

// =========================================================
// 2. 705c5f-chi4-and-s3.svg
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
  parts.push(`<text x="20" y="42" font-size="24" font-weight="700" fill="${INK}">階数 1 のサイン波と、階数 2 (非可換) の単位円固有値</text>`);
  parts.push(`<text x="20" y="74" font-size="20" fill="${SUB}">可換な 2 次方程式は周期 4 のサイン波だけで決まり、非可換な 3 次方程式は単位円上の 3 組の和になる</text>`);

  // Left Panel
  parts.push(`<rect x="20" y="96" width="522" height="522" rx="10" ry="10" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.5"/>`);
  parts.push(`<text x="148" y="134" font-size="20" font-weight="700" text-anchor="end" fill="${INK}">階数 1:</text>`);
  parts.push(tex("x^2 + 1 \\equiv 0 \\pmod p", INK, 11.0).place(160, 134));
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
  const l1 = tex("p \\equiv 1 \\pmod 4", "#0f766e", 10.2);
  const l1b = tex("p = u^2 + v^2", "#0f766e", 10.2);
  parts.push(`<text x="52" y="534" font-size="20" font-weight="700" fill="#0f766e">山:</text>`);
  parts.push(l1.place(88, 534));
  parts.push(`<text x="${(88 + l1.w + 8).toFixed(1)}" y="534" font-size="20" fill="#0f766e">→ 解 2 個、</text>`);
  parts.push(l1b.place(88 + l1.w + 114, 534));

  const l2 = tex("p \\equiv 3 \\pmod 4", "#c2410c", 10.2);
  parts.push(`<text x="52" y="576" font-size="20" font-weight="700" fill="#c2410c">谷:</text>`);
  parts.push(l2.place(88, 576));
  parts.push(`<text x="${(88 + l2.w + 8).toFixed(1)}" y="576" font-size="20" fill="#c2410c">→ 解 0 個</text>`);

  // Right Panel
  parts.push(`<rect x="558" y="96" width="522" height="522" rx="10" ry="10" fill="#ffffff" stroke="#94a3b8" stroke-width="1.5"/>`);
  parts.push(`<text x="692" y="134" font-size="20" font-weight="700" text-anchor="end" fill="${INK}">階数 2:</text>`);
  parts.push(tex("x^3 - 2 \\equiv 0 \\pmod p", INK, 11.0).place(704, 134));
  parts.push(`<text x="819" y="172" font-size="20" text-anchor="middle" fill="${SUB}">2 次行列の固有値ペア (和 = 根の数 - 1)</text>`);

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
    ["(1, 1) \\to +2", "根 3 個", "p = 31, 43", "#0f766e", 510],
    ["(1, -1) \\to 0", "根 1 個", "p = 5", "#1d4ed8", 546],
    ["(\\omega, \\omega^2) \\to -1", "根 0 個", "p = 7, 13, 19", "#c2410c", 582],
  ];
  for (const [t1, midTxt, t2, col, y] of s3Rows) {
    const m1 = tex(t1, col, 10.4);
    const m2 = tex(t2, SUB, 10.0);
    parts.push(m1.place(592, y));
    parts.push(`<text x="762" y="${y}" font-size="20" font-weight="700" fill="${col}">→ ${midTxt}</text>`);
    parts.push(m2.place(882, y));
  }

  writeFileSync(join(IMG_DIR, "705c5f-chi4-and-s3.svg"), wrapSvg(W, H, parts.join("\n")));
}

// =========================================================
// 3. 705c5f-frobenius-angles.svg
// =========================================================
{
  const W = 1100;
  const H = 640;
  const bcx = 278, bcy = 348, brad = 148;
  const parts = [];

  parts.push(`<text x="20" y="42" font-size="24" font-weight="700" fill="${INK}">楕円曲線のフロベニウス角と複素単位円の累乗</text>`);
  const subEq = tex("E: y^2 + y = x^3 - x^2", SUB, 10.4);
  parts.push(subEq.place(20, 74));
  parts.push(`<text x="${(20 + subEq.w + 14).toFixed(1)}" y="74" font-size="20" fill="${SUB}">の各素数の角度を実軸へ落とすと余弦になり、累乗が高次係数を決める</text>`);

  // Left panel
  parts.push(`<rect x="20" y="96" width="522" height="522" rx="10" ry="10" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.5"/>`);
  parts.push(`<text x="281" y="134" font-size="21" font-weight="700" text-anchor="middle" fill="${INK}">実測した角度の単位円プロット</text>`);

  parts.push(`<line x1="${bcx - 188}" y1="${bcy}" x2="${bcx + 188}" y2="${bcy}" stroke="#475569" stroke-width="2"/>`);
  parts.push(`<line x1="${bcx}" y1="${bcy - 172}" x2="${bcx}" y2="${bcy + 8}" stroke="#64748b" stroke-width="1.5"/>`);
  parts.push(`<path d="M ${bcx - brad} ${bcy} A ${brad} ${brad} 0 0 1 ${bcx + brad} ${bcy}" fill="#eff6ff" fill-opacity="0.65" stroke="#1e293b" stroke-width="2.4"/>`);
  parts.push(`<path d="M ${bcx - brad} ${bcy} A ${brad} ${brad} 0 0 0 ${bcx + brad} ${bcy}" fill="none" stroke="#cbd5e1" stroke-width="1.4" stroke-dasharray="4,4"/>`);

  parts.push(`<text x="${bcx - brad - 10}" y="${bcy + 28}" font-size="20" text-anchor="middle" fill="#334155">-1</text>`);
  parts.push(`<text x="${bcx}" y="${bcy + 28}" font-size="20" text-anchor="middle" fill="#334155">0</text>`);
  parts.push(`<text x="${bcx + brad + 10}" y="${bcy + 28}" font-size="20" text-anchor="middle" fill="#334155">+1</text>`);

  // Clean projection formula box over dashed lower semicircle
  parts.push(`<rect x="86" y="388" width="390" height="58" rx="6" ry="6" fill="#f8fafc"/>`);
  const projTex = tex("\\cos\\theta_p = \\dfrac{a_p}{2\\sqrt{p}}", INK, 10.6);
  parts.push(`<text x="104" y="426" font-size="20" fill="${INK}">実軸への射影:</text>`);
  parts.push(projTex.place(252, 426));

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
  parts.push(`<text x="904" y="132" font-size="21" font-weight="700" text-anchor="end" fill="${INK}">累乗が高次係数を決める (</text>`);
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
  const mK2 = tex("k=2:\\; a_{25}/5 = -4/5 = -0.800", "#c2410c", 10.2);
  parts.push(mK2.place(594, 578));
  parts.push(`<text x="${(594 + mK2.w + 10).toFixed(1)}" y="578" font-size="20" font-weight="700" fill="#c2410c">(検算一致)</text>`);

  writeFileSync(join(IMG_DIR, "705c5f-frobenius-angles.svg"), wrapSvg(W, H, parts.join("\n")));
}

// =========================================================
// 4. 705c5f-gln-scope.svg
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
  parts.push(`<text x="20" y="42" font-size="24" font-weight="700" fill="${INK}">1 対 1 対応が成り立つ正確な範囲と、その外側に広がる世界</text>`);
  parts.push(`<text x="20" y="74" font-size="20" fill="${SUB}">方程式側は同種曲線が 1 つの表現へ合流し、波側は Maass 尖点形式が辞書の外へ広がる</text>`);

  // Far Left: Equations
  parts.push(`<rect x="20" y="108" width="218" height="236" rx="10" ry="10" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.6"/>`);
  parts.push(`<text x="129" y="144" font-size="20" font-weight="700" text-anchor="middle" fill="${INK}">個々の方程式</text>`);
  parts.push(`<rect x="36" y="164" width="186" height="44" rx="6" ry="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.3"/>`);
  parts.push(`<text x="129" y="193" font-size="20" text-anchor="middle" fill="${SUB}">曲線 11.a1</text>`);
  parts.push(`<rect x="36" y="218" width="186" height="44" rx="6" ry="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.3"/>`);
  parts.push(`<text x="129" y="247" font-size="20" text-anchor="middle" fill="${SUB}">曲線 11.a2</text>`);
  parts.push(`<rect x="36" y="272" width="186" height="44" rx="6" ry="6" fill="#eff6ff" stroke="#2563eb" stroke-width="1.6"/>`);
  parts.push(`<text x="129" y="301" font-size="20" font-weight="700" text-anchor="middle" fill="#1d4ed8">曲線 11.a3</text>`);

  parts.push(`<line x1="238" y1="186" x2="294" y2="230" stroke="#475569" stroke-width="2" marker-end="url(#arr-g-c)"/>`);
  parts.push(`<line x1="238" y1="240" x2="294" y2="240" stroke="#475569" stroke-width="2" marker-end="url(#arr-g-c)"/>`);
  parts.push(`<line x1="238" y1="294" x2="294" y2="250" stroke="#475569" stroke-width="2" marker-end="url(#arr-g-c)"/>`);
  parts.push(`<text x="129" y="380" font-size="20" text-anchor="middle" fill="${MUTED}">同種な 3 曲線が</text>`);
  parts.push(`<text x="129" y="408" font-size="20" text-anchor="middle" fill="${MUTED}">同じ 1 つへ合流</text>`);

  // Middle-Left: Galois side
  parts.push(`<rect x="302" y="108" width="276" height="236" rx="10" ry="10" fill="#eff6ff" stroke="#2563eb" stroke-width="2.2"/>`);
  parts.push(`<text x="440" y="146" font-size="21" font-weight="700" text-anchor="middle" fill="#1d4ed8">方程式の言語 (ガロア側)</text>`);
  parts.push(`<rect x="320" y="168" width="240" height="156" rx="8" ry="8" fill="#ffffff" stroke="#3b82f6" stroke-width="1.6"/>`);
  parts.push(`<text x="440" y="206" font-size="20" font-weight="700" text-anchor="middle" fill="${INK}">既約で幾何的な</text>`);
  const nt = tex("n", INK, 11.0);
  parts.push(nt.place(356, 238));
  parts.push(`<text x="${(356 + nt.w + 6).toFixed(1)}" y="238" font-size="20" font-weight="700" fill="${INK}">次元ガロア表現</text>`);
  parts.push(`<text x="440" y="276" font-size="20" text-anchor="middle" fill="${MUTED}">分解できない行列データ</text>`);
  parts.push(`<text x="440" y="306" font-size="20" text-anchor="middle" fill="${MUTED}">ほぼ全素数で不分岐</text>`);

  // Bidirectional 1-to-1 arrow
  parts.push(`<line x1="586" y1="242" x2="710" y2="242" stroke="#1d4ed8" stroke-width="3" marker-start="url(#arr-l-c)" marker-end="url(#arr-r-c)"/>`);
  parts.push(`<text x="648" y="218" font-size="20" font-weight="700" text-anchor="middle" fill="#1d4ed8">1 対 1</text>`);
  parts.push(`<text x="648" y="276" font-size="20" text-anchor="middle" fill="#1e3a8a">(相互律)</text>`);

  // Right: Automorphic side
  parts.push(`<rect x="718" y="108" width="362" height="438" rx="10" ry="10" fill="#fff7ed" stroke="#ea580c" stroke-width="2.2"/>`);
  const glnH = tex("\\mathrm{GL}_n", "#c2410c", 11.0);
  parts.push(`<text x="748" y="146" font-size="21" font-weight="700" fill="#c2410c">波の言語 (</text>`);
  parts.push(glnH.place(846, 146));
  parts.push(`<text x="${(846 + glnH.w + 6).toFixed(1)}" y="146" font-size="21" font-weight="700" fill="#c2410c">保型表現全体)</text>`);

  parts.push(`<rect x="738" y="168" width="322" height="156" rx="8" ry="8" fill="#eff6ff" stroke="#2563eb" stroke-width="2"/>`);
  parts.push(`<text x="899" y="206" font-size="20" font-weight="700" text-anchor="middle" fill="#1d4ed8">代数的な尖点保型表現</text>`);
  parts.push(`<text x="899" y="242" font-size="20" text-anchor="middle" fill="${INK}">整数的な条件を満たす波</text>`);
  parts.push(`<text x="899" y="276" font-size="20" text-anchor="middle" fill="${MUTED}">正則モジュラー形式 (重み ≥ 1)</text>`);
  const lamEq = tex("\\lambda = 1/4", MUTED, 10.2);
  parts.push(lamEq.place(772, 308));
  parts.push(`<text x="${(772 + lamEq.w + 6).toFixed(1)}" y="308" font-size="20" fill="${MUTED}">の Maass 形式 など</text>`);

  parts.push(`<rect x="738" y="346" width="322" height="178" rx="8" ry="8" fill="#ffffff" stroke="#ea580c" stroke-width="1.8" stroke-dasharray="6,4"/>`);
  parts.push(`<text x="899" y="384" font-size="20" font-weight="700" text-anchor="middle" fill="#c2410c">辞書の外: Maass 尖点形式</text>`);
  const lamGt = tex("\\lambda > 1/4", "#7c2d12", 10.4);
  parts.push(`<text x="764" y="422" font-size="20" fill="#7c2d12">ラプラシアン固有値</text>`);
  parts.push(lamGt.place(950, 422));
  parts.push(`<text x="899" y="460" font-size="20" text-anchor="middle" fill="${SUB}">ガロア表現の相棒を持たない</text>`);
  const symK = tex("\\mathrm{Sym}^k", "#991b1b", 10.6);
  parts.push(`<text x="764" y="498" font-size="20" font-weight="700" fill="#991b1b">→ 次節の</text>`);
  parts.push(symK.place(856, 498));
  parts.push(`<text x="${(856 + symK.w + 6).toFixed(1)}" y="498" font-size="20" font-weight="700" fill="#991b1b">関手性が本丸</text>`);

  writeFileSync(join(IMG_DIR, "705c5f-gln-scope.svg"), wrapSvg(W, H, parts.join("\n"), defs));
}

// =========================================================
// 5. 705c5f-functoriality.svg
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
  parts.push(`<text x="16" y="42" font-size="24" font-weight="700" fill="${INK}">対称べき関手性による背理法 (Maass 形式のラマヌジャン予想)</text>`);
  parts.push(`<text x="16" y="74" font-size="20" fill="${SUB}">正則形式 (重み ≥ 2) は証明済み。未解決の本丸は Maass 形式で、現在は</text>`);
  const kle4 = tex("k \\le 4", SUB, 10.6);
  parts.push(kle4.place(678, 74));
  parts.push(`<text x="${(678 + kle4.w + 8).toFixed(1)}" y="74" font-size="20" fill="${SUB}">まで定理</text>`);

  // Left panel
  parts.push(`<rect x="16" y="96" width="358" height="584" rx="10" ry="10" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.5"/>`);
  const apbp = tex("\\alpha_p\\beta_p = 1", INK, 10.8);
  parts.push(`<text x="148" y="132" font-size="20" font-weight="700" text-anchor="end" fill="${INK}">元の波の 2 根</text>`);
  parts.push(apbp.place(160, 132));
  parts.push(tex("X^2 - \\lambda_p X + 1 = 0", SUB, 10.4).center(195, 168));

  const epm = tex("e^{\\pm i\\theta_p}", "#0f766e", 10.6);
  parts.push(`<text x="108" y="212" font-size="20" font-weight="700" text-anchor="end" fill="#0f766e">結論:</text>`);
  parts.push(epm.place(116, 212));
  parts.push(`<text x="${(116 + epm.w + 8).toFixed(1)}" y="212" font-size="20" font-weight="700" fill="#0f766e">が単位円上</text>`);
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
  parts.push(`<text x="195" y="580" font-size="20" font-weight="700" text-anchor="middle" fill="#991b1b">仮定: 実軸上の逆数ペア</text>`);
  parts.push(tex("r = 1.10,\\; 1/r \\approx 0.91\\;(\\cos \\to \\cosh)", "#7c2d12", 8.8).center(195, 614));
  parts.push(`<text x="195" y="646" font-size="20" text-anchor="middle" fill="${SUB}">片方が円内なら他方が円外</text>`);

  // Center bridge
  parts.push(`<rect x="384" y="232" width="160" height="104" rx="6" ry="6" fill="#eff6ff" stroke="#2563eb" stroke-width="1.6"/>`);
  parts.push(`<text x="464" y="262" font-size="20" font-weight="700" text-anchor="middle" fill="#1d4ed8">対称べき</text>`);
  parts.push(tex("\\mathrm{Sym}^k", "#1e3a8a", 11.2).center(464, 294));
  parts.push(tex("\\mathrm{GL}_2 \\to \\mathrm{GL}_{k+1}", INK, 9.6).center(464, 324));
  parts.push(`<line x1="394" y1="364" x2="532" y2="364" stroke="#1d4ed8" stroke-width="3.2" marker-end="url(#arr-lift)"/>`);
  parts.push(tex("\\alpha^k,\\dots,\\beta^k", INK, 10.6).center(464, 402));
  parts.push(`<text x="464" y="434" font-size="20" text-anchor="middle" fill="${SUB}">尖点波の直和</text>`);

  // Right panel
  parts.push(`<rect x="554" y="96" width="532" height="584" rx="10" ry="10" fill="#ffffff" stroke="#94a3b8" stroke-width="1.5"/>`);
  const rkTitle = tex("r^k\\;(p = 101,\\; r = 1.10)", INK, 10.6);
  parts.push(`<text x="726" y="132" font-size="20" font-weight="700" text-anchor="end" fill="${INK}">高次元での最大値</text>`);
  parts.push(rkTitle.place(736, 132));
  const ksRef = tex("101^{7/64} \\approx 1.66", SUB, 10.2);
  parts.push(`<text x="676" y="168" font-size="20" text-anchor="end" fill="${SUB}">既存記録</text>`);
  parts.push(ksRef.place(686, 168));
  parts.push(`<text x="${(686 + ksRef.w + 8).toFixed(1)}" y="168" font-size="20" fill="${SUB}">未満の仮想違反</text>`);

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
  parts.push(`<text x="${((px0 + px1) / 2).toFixed(1)}" y="${py0 + 74}" font-size="20" text-anchor="middle" fill="${INK}">対称べきの次数 k (整数、階数 k + 1)</text>`);

  parts.push(`<rect x="${px0}" y="${py1}" width="${px1 - px0}" height="${(yBound - py1).toFixed(1)}" fill="#fee2e2" fill-opacity="0.45"/>`);
  parts.push(`<line x1="${px0}" y1="${yBound.toFixed(1)}" x2="${px1}" y2="${yBound.toFixed(1)}" stroke="#991b1b" stroke-width="2.4" stroke-dasharray="7,5"/>`);
  parts.push(`<text x="${px0 + 10}" y="${(yBound - 12).toFixed(1)}" font-size="20" font-weight="700" fill="#991b1b">一様上限</text>`);
  parts.push(tex("\\sqrt{p} \\approx 10.05", "#991b1b", 10.8).place(px0 + 102, yBound - 12));

  parts.push(`<rect x="${px0 + 10}" y="${py1 + 14}" width="322" height="78" rx="6" ry="6" fill="#ffffff" stroke="#dc2626" stroke-width="1.5"/>`);
  const k25t = tex("k = 25", "#991b1b", 10.6);
  parts.push(`<text x="${px0 + 22}" y="${py1 + 45}" font-size="20" font-weight="700" fill="#991b1b">整数</text>`);
  parts.push(k25t.place(px0 + 68, py1 + 45));
  parts.push(`<text x="${(px0 + 68 + k25t.w + 6).toFixed(1)}" y="${py1 + 45}" font-size="20" font-weight="700" fill="#991b1b">で上限突破 → 矛盾</text>`);
  parts.push(tex("1.10^{25} \\approx 10.83 > \\sqrt{101}", "#7c2d12", 10.2).place(px0 + 22, py1 + 79));
  parts.push(`<line x1="${px0 + 332}" y1="${py1 + 58}" x2="${(x25 - 9).toFixed(1)}" y2="${(y25 - 5).toFixed(1)}" stroke="#991b1b" stroke-width="1.8"/>`);

  parts.push(`<line x1="${px0}" y1="${mapY(1).toFixed(1)}" x2="${px1}" y2="${mapY(1).toFixed(1)}" stroke="#0f766e" stroke-width="3"/>`);
  const normEq = tex("|\\alpha_p| = 1 \\to 1^k = 1", "#0f766e", 9.6);
  parts.push(`<text x="${mapX(15.0).toFixed(1)}" y="${mapY(2.0).toFixed(1)}" font-size="20" font-weight="700" fill="#0f766e">結論:</text>`);
  parts.push(normEq.place(mapX(15.0) + 54, mapY(2.0)));

  parts.push(`<line x1="${x4.toFixed(1)}" y1="${py0}" x2="${x4.toFixed(1)}" y2="${mapY(5.8).toFixed(1)}" stroke="#1d4ed8" stroke-width="1.5" stroke-dasharray="4,3"/>`);
  const k4t = tex("k \\le 4", "#1d4ed8", 10.6);
  parts.push(k4t.place(x4 + 10, mapY(6.2)));
  parts.push(`<text x="${(x4 + 10 + k4t.w + 6).toFixed(1)}" y="${mapY(6.2).toFixed(1)}" font-size="20" font-weight="700" fill="#1d4ed8">定理</text>`);
  parts.push(`<text x="${(x4 + 10).toFixed(1)}" y="${mapY(4.7).toFixed(1)}" font-size="20" fill="#1e3a8a">(Kim 2003)</text>`);

  parts.push(`<polyline points="${ptsGuide.join(" ")}" fill="none" stroke="#c2410c" stroke-width="1.8" stroke-dasharray="4,3"/>`);
  parts.push(dotsSvg.join("\n"));

  writeFileSync(join(IMG_DIR, "705c5f-functoriality.svg"), wrapSvg(W, H, parts.join("\n"), defs));
}

// =========================================================
// 6. 705c5f-ramanujan-history.svg
// =========================================================
{
  const W = 1100;
  const H = 580;
  const hx0 = 110, hx1 = 1044, hy0 = 468, hy1 = 152;
  const hmy = (v) => hy0 - (v / 0.55) * (hy0 - hy1);

  const stages = [
    { topTex: "\\tfrac{1}{2} = 0.500", lbl: "自明上限", lblTex: null, auth: "基礎評価", val: 0.5, col: "#64748b" },
    { topTex: "\\tfrac{1}{4} = 0.250", lbl: "(1978)", lblTex: "\\mathrm{Sym}^2", auth: "Gelbart と Jacquet", val: 0.25, col: "#2563eb" },
    { topTex: "\\tfrac{5}{34} \\approx 0.147", lbl: "(2002)", lblTex: "\\mathrm{Sym}^3", auth: "Kim と Shahidi", val: 5 / 34, col: "#0d9488" },
    { topTex: "\\tfrac{7}{64} \\approx 0.109", lbl: "(2003)", lblTex: "\\mathrm{Sym}^4", auth: "Kim と Sarnak", val: 7 / 64, col: "#c2410c" },
    { topTex: "0", lbl: "(目標)", lblTex: "\\mathrm{Sym}^k", auth: "ラマヌジャン予想", val: 0.0, col: "#0f766e" },
  ];

  const barW = 128;
  const xs = stages.map((_, i) => hx0 + 50 + i * 190);
  const parts = [];

  const titleTheta = tex("|\\alpha_p| \\le p^\\vartheta", INK, 11.4);
  parts.push(`<text x="20" y="42" font-size="24" font-weight="700" fill="${INK}">Maass 形式の上限指数</text>`);
  parts.push(titleTheta.place(278, 42));
  parts.push(`<text x="${(278 + titleTheta.w + 10).toFixed(1)}" y="42" font-size="24" font-weight="700" fill="${INK}">が下がってきた研究史</text>`);
  parts.push(`<text x="20" y="76" font-size="20" fill="${SUB}">対称べきの進展に解析的改良を重ね、上限は 1/2 から 7/64 まで押し下げられた (目標は 0)</text>`);

  for (const yv of [0.0, 0.1, 0.2, 0.3, 0.4, 0.5]) {
    parts.push(`<line x1="${hx0}" y1="${hmy(yv).toFixed(1)}" x2="${hx1}" y2="${hmy(yv).toFixed(1)}" stroke="#e2e8f0" stroke-width="1.3"/>`);
    parts.push(`<text x="${hx0 - 14}" y="${(hmy(yv) + 7).toFixed(1)}" font-size="20" text-anchor="end" fill="${SUB}">${yv.toFixed(1)}</text>`);
  }
  parts.push(`<line x1="${hx0}" y1="${hy0}" x2="${hx1}" y2="${hy0}" stroke="${SUB}" stroke-width="2.2"/>`);
  parts.push(`<line x1="${hx0}" y1="${hy0}" x2="${hx0}" y2="${hy1}" stroke="${SUB}" stroke-width="2.2"/>`);
  parts.push(`<text x="26" y="136" font-size="20" font-weight="700" fill="${INK}">指数</text>`);
  parts.push(tex("\\vartheta", INK, 11.4).place(72, 136));

  for (let i = 0; i < stages.length; i++) {
    const st = stages[i];
    const bx = xs[i];
    const bcx = bx + barW / 2;
    const topY = hmy(st.val);
    if (st.val > 0) {
      parts.push(`<rect x="${bx}" y="${topY.toFixed(1)}" width="${barW}" height="${(hy0 - topY).toFixed(1)}" fill="${st.col}" fill-opacity="0.88"/>`);
      parts.push(tex(st.topTex, st.col, 11.0).center(bcx, topY - 12));
    } else {
      parts.push(`<line x1="${bx}" y1="${hy0}" x2="${bx + barW}" y2="${hy0}" stroke="${st.col}" stroke-width="6"/>`);
      parts.push(`<circle cx="${bcx.toFixed(1)}" cy="${hy0}" r="8" fill="${st.col}" stroke="#ffffff" stroke-width="2"/>`);
      const m0 = tex("0", st.col, 11.4);
      parts.push(m0.place(bcx - 56, hy0 - 20));
      parts.push(`<text x="${(bcx - 56 + m0.w + 8).toFixed(1)}" y="${hy0 - 20}" font-size="20" font-weight="700" fill="${st.col}">(単位円上)</text>`);
    }
    if (st.lblTex) {
      const lt = tex(st.lblTex, INK, 10.6);
      const totalApprox = lt.w + 6 + 64;
      const startX = bcx - totalApprox / 2;
      parts.push(lt.place(startX, hy0 + 36));
      parts.push(`<text x="${(startX + lt.w + 6).toFixed(1)}" y="${hy0 + 36}" font-size="20" font-weight="700" fill="${INK}">${st.lbl}</text>`);
    } else {
      parts.push(`<text x="${bcx.toFixed(1)}" y="${hy0 + 36}" font-size="20" font-weight="700" text-anchor="middle" fill="${INK}">${st.lbl}</text>`);
    }
    parts.push(`<text x="${bcx.toFixed(1)}" y="${hy0 + 68}" font-size="20" text-anchor="middle" fill="${MUTED}">${st.auth}</text>`);
  }

  writeFileSync(join(IMG_DIR, "705c5f-ramanujan-history.svg"), wrapSvg(W, H, parts.join("\n")));
}

console.log("Generated all 6 TeX-embedded SVGs!");
