import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const inputs = {
  'color-palette': ['color-palette'],
  'semantic-color-palette': ['semantic-color-palette'],
  'color-aliases': ['color-aliases'],
  layout: ['layout'],
  typography: ['typography', 'heading', 'body', 'code', 'title', 'detail'],
};

const fontWeights = new Map([
  ['light', '300'],
  ['regular', '400'],
  ['medium', '500'],
  ['bold', '700'],
  ['extra-bold', '800'],
  ['black', '900'],
]);
const shadowFields = ['x', 'y', 'blur', 'spread', 'color'];

function scalarValue(value) {
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value).replace(/\{([\w-]+)\}/g, 'var(--$1)');
  }
}

function unwrap(token) {
  if (token?.sets) {
    return unwrap(token.sets.dark ?? token.sets.desktop);
  }
  return token?.value ?? token;
}

function compileValue(name, token) {
  const value = unwrap(token);
  if (Array.isArray(value)) {
    return value.map((layer) => shadowFields.map((field) => {
      const part = scalarValue(unwrap(layer[field]));
      if (part === undefined) {
        throw new Error(`Invalid ${field} in shadow token ${name}`);
      }
      return part;
    }).join(' ')).join(', ');
  }
  return name.endsWith('-font-weight') && fontWeights.has(value)
    ? fontWeights.get(value)
    : scalarValue(value);
}

const generated = new Map();
const emitted = new Map();
for (const [output, sources] of Object.entries(inputs)) {
  const declarations = [];
  for (const source of sources) {
    const tokens = JSON.parse(readFileSync(`resources/spectrum/${source}.json`, 'utf8'));
    for (const [name, token] of Object.entries(tokens)) {
      const value = compileValue(name, token);
      if (value === undefined) continue;
      if (emitted.has(name)) {
        throw new Error(`Duplicate token --${name} in ${emitted.get(name)}.json and ${source}.json`);
      }
      if (!/^[\w-]+$/.test(name) || /[;\r\n]/.test(value)) {
        throw new Error(`Invalid CSS declaration for token ${name} in ${source}.json`);
      }
      emitted.set(name, source);
      declarations.push(`--${name}: ${value};`);
    }
  }
  const path = `generated/spectrum/${output}.css`;
  generated.set(path, `:root {\n${declarations.sort().join('\n')}\n}\n`);
}

const stylesheets = new Map(generated);
const siteStylesheet = 'resources/public/assets/index.css';
stylesheets.set(siteStylesheet, readFileSync(siteStylesheet, 'utf8'));
const definitions = new Set();
for (const [path, css] of stylesheets) {
  const contents = css.replace(/\/\*[\s\S]*?\*\//g, '');
  stylesheets.set(path, contents);
  for (const [, name] of contents.matchAll(/(?:^|[;{])\s*--([\w-]+)\s*:/gm)) {
    definitions.add(name);
  }
}

for (const file of readdirSync('resources/public/assets')) {
  if (!file.endsWith('.js')) continue;
  const script = readFileSync(`resources/public/assets/${file}`, 'utf8');
  for (const [, name] of script.matchAll(/setProperty\(\s*['"]--([\w-]+)['"]/g)) {
    definitions.add(name);
  }
}

const unresolved = new Set();
for (const [path, css] of stylesheets) {
  for (const [, name] of css.matchAll(/\bvar\(\s*--([\w-]+)/g)) {
    if (!definitions.has(name)) unresolved.add(`${path}: --${name}`);
  }
}
if (unresolved.size) {
  throw new Error(`Unresolved CSS variables:\n${[...unresolved].sort().join('\n')}`);
}

mkdirSync('generated/spectrum', { recursive: true });
for (const [path, css] of generated) {
  writeFileSync(path, css);
}
