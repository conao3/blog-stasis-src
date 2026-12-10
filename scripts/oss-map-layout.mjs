import ELK from 'elkjs/lib/elk.bundled.js';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const NODE_WIDTH = 208, NODE_HEIGHT = 72, GAP = 16, PADDING = 20, HEADER = 48, LABEL_HEIGHT = 18, MAX_WIDTH = 1140;
const NAME_WIDTH = NODE_WIDTH - 2 - 20, NAME_SIZE = 14, DESCRIPTION_SIZE = 12;

const textWidth = text => [...text].reduce((width, c) => width + (c.codePointAt(0) > 0x2e80 ? 12 : 6.8), 0);
const charWidth = c => c.codePointAt(0) > 0x2e80 ? 1 : /[ijl.,:;'|!]/.test(c) ? 0.3 : /[ frt()\/-]/.test(c) ? 0.4 : /[A-Zmw]/.test(c) ? 0.8 : 0.58;
const fontWidth = (text, size, scale) => [...text].reduce((width, c) => width + size * (c.codePointAt(0) > 0x2e80 ? 1 : scale * charWidth(c)), 0);
const textLines = (text, size, ascii) => {
  let lines = 1, line = 0;
  for (const word of text.split(/(?<=[\u2e80-\uffff])|(?=[\u2e80-\uffff])|(?<= )/u)) {
    const width = fontWidth(word, size, ascii);
    if (line && line + width - fontWidth(word.trimEnd() === word ? '' : ' ', size, ascii) > NAME_WIDTH) { lines++; line = 0; }
    line += width;
  }
  return lines;
};
const PORTFOLIO_SOURCE = 'resources/oss-map/source.json';
const round = n => Math.round(n * 10) / 10;

function readNodes(source, fit) {
  return Object.fromEntries(Object.entries(source.nodes).map(([id, node]) => {
    const { ja, en, label, url, post, section } = Array.isArray(node) ? { ja: node[0], en: node[1] } : node;
    if (typeof ja !== 'string' || typeof en !== 'string') throw new Error(`missing description: ${id}`);
    const labels = label === undefined ? [id] : typeof label === 'string' ? [label] : [label.ja, label.en];
    for (const name of labels) if (textLines(name, NAME_SIZE, 1.05) > 1) fit(`label does not fit in one line: ${id}: ${name}`);
    for (const text of [ja, en]) if (textLines(text, DESCRIPTION_SIZE, 1) > 2) fit(`description does not fit in two lines: ${id}: ${text}`);
    return [id, { ja, en, url: url ?? `https://github.com/conao3/${id}`, label, post, section }];
  }));
}

function check(source, nodes, edges) {
  const ids = source.groups.flatMap(g => g.nodes);
  for (const id of ids) if (!nodes[id]) throw new Error(`missing description: ${id}`);
  for (const id of Object.keys(nodes)) if (!ids.includes(id)) throw new Error(`node without group: ${id}`);
  if (new Set(ids).size !== ids.length) throw new Error('node listed in more than one group');
  for (const e of edges) if (!nodes[e.from] || !nodes[e.to]) throw new Error(`edge with unknown node: ${e.from} -> ${e.to}`);
}

function nodeEntry(id, group, node, x, y) {
  const entry = { id, group, ja: node.ja, en: node.en, url: node.url };
  if (node.label !== undefined) entry.label = node.label;
  if (node.post !== undefined) entry.post = node.post;
  if (node.section !== undefined) entry.section = node.section;
  return { ...entry, x: round(x), y: round(y) };
}

function edgeLabel(e) {
  return { text: e.ja, width: Math.max(textWidth(e.ja), textWidth(e.en)) + 8, height: LABEL_HEIGHT };
}

async function groupedLayout(elk, source, nodes, edges) {
  const groups = [];
  for (const group of source.groups) {
    const linked = group.nodes.filter(id => edges.some(e => e.from === id || e.to === id));
    const single = group.nodes.filter(id => !linked.includes(id));
    const graph = linked.length ? await elk.layout({
      id: 'group',
      layoutOptions: {
        'elk.algorithm': 'layered',
        'elk.direction': 'RIGHT',
        'elk.edgeRouting': 'ORTHOGONAL',
        'elk.padding': '[top=0,left=0,bottom=0,right=0]',
        'elk.spacing.nodeNode': String(GAP),
        'elk.layered.spacing.nodeNodeBetweenLayers': '28',
        'elk.layered.spacing.edgeNodeBetweenLayers': '12',
        'elk.spacing.edgeLabel': '2',
        'elk.edgeLabels.inline': 'true',
        'elk.separateConnectedComponents': 'true',
        'elk.aspectRatio': '0.2',
        'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      },
      children: linked.map(id => ({ id, width: NODE_WIDTH, height: NODE_HEIGHT })),
      edges: edges.flatMap((e, i) => linked.includes(e.from) ? [{
        id: String(i), sources: [e.from], targets: [e.to], labels: [edgeLabel(e)],
      }] : []),
    }) : { width: 0, height: 0, children: [], edges: [] };
    const columns = Math.floor((MAX_WIDTH - 2 * PADDING + GAP) / (NODE_WIDTH + GAP));
    const top = graph.height ? graph.height + 24 : 0;
    const placed = graph.children.map(n => ({ id: n.id, x: n.x, y: n.y }));
    single.forEach((id, k) => placed.push({ id, x: (k % columns) * (NODE_WIDTH + GAP), y: top + Math.floor(k / columns) * (NODE_HEIGHT + GAP) }));
    const rows = Math.ceil(single.length / columns);
    groups.push({
      ja: group.ja, en: group.en, nodes: placed,
      width: Math.max(graph.width, Math.min(single.length, columns) * (NODE_WIDTH + GAP) - GAP) + 2 * PADDING,
      height: top + (rows ? rows * (NODE_HEIGHT + GAP) - GAP : 0) + HEADER + PADDING,
      edges: graph.edges.map(e => ({
        index: Number(e.id),
        points: e.sections.flatMap(s => [s.startPoint, ...(s.bendPoints ?? []), s.endPoint]),
        label: { x: e.labels[0].x + e.labels[0].width / 2, y: e.labels[0].y + e.labels[0].height / 2 },
      })),
    });
  }

  const width = Math.max(...groups.map(g => g.width));
  const map = { width, height: 0, nodeWidth: NODE_WIDTH, nodeHeight: NODE_HEIGHT, groups: [], nodes: [], edges: [] };
  let y = 0;
  for (const group of groups) {
    const ox = PADDING, oy = y + HEADER;
    map.groups.push({ ja: group.ja, en: group.en, x: 0, y, width, height: group.height });
    for (const n of group.nodes) map.nodes.push(nodeEntry(n.id, map.groups.length - 1, nodes[n.id], ox + n.x, oy + n.y));
    for (const e of group.edges) {
      map.edges[e.index] = { ...edges[e.index], points: e.points.map(p => [round(ox + p.x), round(oy + p.y)]), label: [round(ox + e.label.x), round(oy + e.label.y)] };
    }
    y += group.height + GAP;
  }
  map.height = y - GAP;
  return map;
}

async function compoundLayout(elk, source, nodes, edges) {
  const linked = id => edges.some(e => e.from === id || e.to === id);
  const groupIds = source.groups.map((group, g) => g);
  const connected = groupIds.filter(g => source.groups[g].nodes.some(linked));
  const free = groupIds.filter(g => !connected.includes(g));
  const titleWidth = group => Math.max(textWidth(group.ja), textWidth(group.en)) * 16 / 12 + 2 * PADDING + 8;
  const graph = await elk.layout({
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.padding': '[top=0,left=0,bottom=0,right=0]',
      'elk.spacing.nodeNode': '32',
      'elk.spacing.edgeNode': '20',
      'elk.spacing.edgeEdge': '16',
      'elk.spacing.edgeLabel': '4',
      'elk.spacing.componentComponent': '32',
      'elk.layered.spacing.nodeNodeBetweenLayers': '48',
      'elk.layered.spacing.edgeNodeBetweenLayers': '24',
      'elk.layered.spacing.edgeEdgeBetweenLayers': '16',
      'elk.edgeLabels.inline': 'true',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      'elk.layered.crossingMinimization.forceNodeModelOrder': 'true',
      'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
      'elk.layered.compaction.postCompaction.strategy': 'LEFT',
    },
    children: connected.map(g => ({
      id: `group-${g}`,
      layoutOptions: {
        'elk.padding': `[top=${HEADER},left=${PADDING},bottom=${PADDING},right=${PADDING}]`,
        'elk.nodeSize.constraints': 'MINIMUM_SIZE',
        'elk.nodeSize.minimum': `(${titleWidth(source.groups[g])}, 0)`,
      },
      children: source.groups[g].nodes.map(id => ({ id, width: NODE_WIDTH, height: NODE_HEIGHT })),
    })),
    edges: edges.map((e, i) => ({ id: String(i), sources: [e.from], targets: [e.to], labels: [edgeLabel(e)] })),
  });

  const offsets = new Map([['root', { x: 0, y: 0 }]]);
  for (const group of graph.children) offsets.set(group.id, { x: group.x, y: group.y });
  const groupOf = new Map(source.groups.flatMap((group, g) => group.nodes.map(id => [id, `group-${g}`])));
  const minX = Math.min(...graph.children.map(g => g.x)), minY = Math.min(...graph.children.map(g => g.y));
  const graphWidth = Math.max(...graph.children.map(g => g.x + g.width)) - minX;
  const graphHeight = Math.max(...graph.children.map(g => g.y + g.height)) - minY;

  const groups = [], placed = [];
  let top = 0, width = graphWidth;
  for (const g of free) {
    const ids = source.groups[g].nodes;
    const columns = Math.max(1, Math.min(ids.length, Math.floor((Math.max(graphWidth, NODE_WIDTH + 2 * PADDING) - 2 * PADDING + GAP) / (NODE_WIDTH + GAP))));
    const rows = Math.ceil(ids.length / columns);
    const groupWidth = Math.max(columns * (NODE_WIDTH + GAP) - GAP + 2 * PADDING, titleWidth(source.groups[g]));
    groups[g] = { x: 0, y: top, width: groupWidth, height: rows * (NODE_HEIGHT + GAP) - GAP + HEADER + PADDING };
    ids.forEach((id, k) => placed.push({ id, group: g, x: PADDING + (k % columns) * (NODE_WIDTH + GAP), y: top + HEADER + Math.floor(k / columns) * (NODE_HEIGHT + GAP) }));
    width = Math.max(width, groupWidth);
    top += groups[g].height + 32;
  }
  const ox = -minX, oy = top - minY;
  for (const group of graph.children) {
    const g = Number(group.id.slice('group-'.length));
    groups[g] = { x: group.x + ox, y: group.y + oy, width: group.width, height: group.height };
    const children = group.children.map(n => ({ id: n.id, group: g, x: group.x + n.x + ox, y: group.y + n.y + oy }));
    const loose = children.filter(n => !linked(n.id));
    const slots = loose.map(n => [n.x, n.y]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    const order = source.groups[g].nodes.filter(id => !linked(id));
    order.forEach((id, k) => Object.assign(loose.find(n => n.id === id), { x: slots[k][0], y: slots[k][1] }));
    placed.push(...children);
  }
  const routed = graph.edges.map(e => {
    const container = e.container ?? (groupOf.get(e.sources[0]) === groupOf.get(e.targets[0]) ? groupOf.get(e.sources[0]) : 'root');
    const o = offsets.get(container);
    if (!o) throw new Error(`unknown edge container: ${container}`);
    const label = e.labels[0];
    return {
      index: Number(e.id),
      points: e.sections.flatMap(s => [s.startPoint, ...(s.bendPoints ?? []), s.endPoint]).map(p => ({ x: o.x + p.x + ox, y: o.y + p.y + oy })),
      label: { x: o.x + label.x + label.width / 2 + ox, y: o.y + label.y + label.height / 2 + oy, width: label.width, height: label.height },
    };
  });

  const map = { width: round(width), height: round(top + graphHeight), nodeWidth: NODE_WIDTH, nodeHeight: NODE_HEIGHT, groups: [], nodes: [], edges: [] };
  groups.forEach((group, g) => map.groups.push({
    ja: source.groups[g].ja, en: source.groups[g].en,
    x: round(group.x), y: round(group.y), width: round(group.width), height: round(group.height),
  }));
  const rank = new Map(source.groups.flatMap(group => group.nodes).map((id, k) => [id, k]));
  placed.sort((a, b) => rank.get(a.id) - rank.get(b.id));
  for (const n of placed) map.nodes.push(nodeEntry(n.id, n.group, nodes[n.id], n.x, n.y));
  for (const e of routed) {
    map.edges[e.index] = {
      ...edges[e.index],
      points: e.points.map(p => [round(p.x), round(p.y)]),
      label: [round(e.label.x), round(e.label.y)],
    };
  }
  verify(map, routed.map(e => e.label));
  return map;
}


function verify(map, labels) {
  const W = map.nodeWidth, H = map.nodeHeight, EPS = 2;
  const box = n => ({ x: n.x, y: n.y, width: W, height: H });
  const overlaps = (a, b, margin = 0) => a.x < b.x + b.width + margin && b.x < a.x + a.width + margin && a.y < b.y + b.height + margin && b.y < a.y + a.height + margin;
  const onBorder = ([px, py], n) => px >= n.x - EPS && px <= n.x + W + EPS && py >= n.y - EPS && py <= n.y + H + EPS
    && (Math.abs(px - n.x) <= EPS || Math.abs(px - n.x - W) <= EPS || Math.abs(py - n.y) <= EPS || Math.abs(py - n.y - H) <= EPS);
  const byId = new Map(map.nodes.map(n => [n.id, n]));
  const inside = (p, r) => p[0] >= -EPS && p[1] >= -EPS && p[0] <= r.width + EPS && p[1] <= r.height + EPS;
  for (const [i, a] of map.nodes.entries()) {
    const group = map.groups[a.group];
    if (a.x < group.x + PADDING - EPS || a.y < group.y + HEADER - EPS || a.x + W > group.x + group.width - PADDING + EPS || a.y + H > group.y + group.height - PADDING + EPS)
      throw new Error(`node outside its group body: ${a.id}`);
    for (const b of map.nodes.slice(i + 1)) if (overlaps(box(a), box(b))) throw new Error(`nodes overlap: ${a.id} ${b.id}`);
  }
  for (const [i, a] of map.groups.entries()) for (const b of map.groups.slice(i + 1)) if (overlaps(a, b)) throw new Error(`groups overlap: ${a.en} ${b.en}`);
  map.edges.forEach((e, i) => {
    if (!e) throw new Error(`edge ${i} was not routed`);
    if (!onBorder(e.points[0], byId.get(e.from))) throw new Error(`edge does not start at its source: ${e.from} -> ${e.to}`);
    if (!onBorder(e.points.at(-1), byId.get(e.to))) throw new Error(`edge does not end at its target: ${e.from} -> ${e.to}`);
    for (const p of e.points) if (!inside(p, map)) throw new Error(`edge leaves the map: ${e.from} -> ${e.to}`);
    const l = labels[i], rect = { x: l.x - l.width / 2, y: l.y - l.height / 2, width: l.width, height: l.height };
    for (const n of map.nodes) if (overlaps(rect, box(n))) throw new Error(`edge label overlaps node: ${e.from} -> ${e.to} / ${n.id}`);
    for (const g of map.groups) {
      const header = { x: g.x, y: g.y, width: g.width, height: HEADER - 8 };
      if (overlaps(rect, header)) throw new Error(`edge label overlaps group header: ${e.from} -> ${e.to} / ${g.en}`);
    }
    for (let k = 1; k < e.points.length; k++) {
      const [ax, ay] = e.points[k - 1], [bx, by] = e.points[k];
      const segment = { x: Math.min(ax, bx), y: Math.min(ay, by), width: Math.abs(bx - ax), height: Math.abs(by - ay) };
      for (const n of map.nodes) {
        const inner = { x: n.x + EPS, y: n.y + EPS, width: W - 2 * EPS, height: H - 2 * EPS };
        if (overlaps(segment, inner)) throw new Error(`edge crosses node: ${e.from} -> ${e.to} / ${n.id}`);
      }
    }
  });
}

async function build(sourcePath, output, strict = sourcePath !== PORTFOLIO_SOURCE) {
  const source = JSON.parse(readFileSync(sourcePath, 'utf8'));
  const nodes = readNodes(source, message => {
    if (strict) throw new Error(message);
    console.warn(`warning: ${message}`);
  });
  const edges = source.edges.map(([from, to, ja, en]) => ({ from, to, ja, en }));
  check(source, nodes, edges);
  const groupIndex = id => source.groups.findIndex(g => g.nodes.includes(id));
  const crossing = edges.some(e => groupIndex(e.from) !== groupIndex(e.to));
  const elk = new ELK();
  const map = crossing ? await compoundLayout(elk, source, nodes, edges) : await groupedLayout(elk, source, nodes, edges);
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, JSON.stringify(map, null, 1) + '\n');
  console.log(`${output}: ${map.nodes.length} projects, ${map.edges.length} relationships, ${map.width}x${map.height}${crossing ? ' (compound)' : ''}`);
}

const args = process.argv.slice(2);
if (args.length % 2) throw new Error('usage: node scripts/oss-map-layout.mjs [<source.json> <output.json>]...');
const jobs = [];
if (args.length) {
  for (let i = 0; i < args.length; i += 2) jobs.push([args[i], args[i + 1]]);
} else {
  jobs.push([PORTFOLIO_SOURCE, 'resources/public/assets/oss-map.json']);
  const maps = 'resources/maps';
  if (existsSync(maps)) {
    for (const name of readdirSync(maps).sort()) {
      if (!/^[a-z0-9-]+$/.test(name)) throw new Error(`invalid map name: ${name}`);
      jobs.push([join(maps, name, 'source.json'), `resources/public/assets/maps/${name}.json`]);
    }
  }
}
for (const [sourcePath, output] of jobs) await build(sourcePath, output);
