// Renders the page template with Preact. The template is written in the Design canvas format:
// {{ dotted.lookups }} into renderVals(), <sc-for list as>, <sc-if value> and on* handlers.
// It is compiled once into render functions; subtrees with no {{ holes }} are built once and
// reused, so Preact skips them on every update.
import { h, render } from './vendor/preact.module.js';

const HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
const ONLY = /^\{\{\s*([^}]+?)\s*\}\}$/;

function getter(expr) {
  if (expr === 'true') return () => true;
  if (expr === 'false') return () => false;
  const parts = expr.split('.');
  return (scope) => {
    let o = scope[parts[0]];
    for (let i = 1; i < parts.length; i++) {
      if (o == null) return undefined;
      o = o[parts[i]];
    }
    return o;
  };
}

// A string with holes: a whole-hole value keeps its type (functions, booleans), a mixed one is text.
function stringFn(str) {
  const only = ONLY.exec(str);
  if (only) return getter(only[1]);
  const parts = [];
  let last = 0;
  let m;
  HOLE.lastIndex = 0;
  while ((m = HOLE.exec(str))) {
    if (m.index > last) parts.push(str.slice(last, m.index));
    parts.push(getter(m[1]));
    last = m.index + m[0].length;
  }
  if (last < str.length) parts.push(str.slice(last));
  return (scope) => parts.map((p) => {
    if (typeof p === 'string') return p;
    const v = p(scope);
    return v == null ? '' : String(v);
  }).join('');
}

const holeOf = (attr) => getter(ONLY.exec(attr.trim())[1]);

// Compiles a node into { fn(scope), dynamic }.
function compile(node) {
  if (node.nodeType === 3) {
    const t = node.nodeValue;
    if (!t.includes('{{')) return { fn: () => t, dynamic: false };
    return { fn: stringFn(t), dynamic: true };
  }
  if (node.nodeType !== 1) return null;
  const tag = node.localName;
  if (tag === 'sc-for') {
    const list = holeOf(node.getAttribute('list'));
    const as = node.getAttribute('as');
    const body = compileKids(node);
    return {
      fn: (scope) => (list(scope) || []).map((item) => body.fn(Object.assign({}, scope, { [as]: item }))),
      dynamic: true,
    };
  }
  if (tag === 'sc-if') {
    const test = holeOf(node.getAttribute('value'));
    const body = compileKids(node);
    return { fn: (scope) => (test(scope) ? body.fn(scope) : null), dynamic: true };
  }
  const fixed = {};
  const live = [];
  for (const a of node.attributes) {
    if (a.value.includes('{{')) live.push([a.name, stringFn(a.value)]);
    else fixed[a.name] = a.value;
  }
  const kids = compileKids(node);
  if (!live.length && !kids.dynamic) {
    const vnode = h(tag, fixed, kids.fn(null));
    return { fn: () => vnode, dynamic: false };
  }
  return {
    fn: (scope) => {
      const p = Object.assign({}, fixed);
      for (const [name, f] of live) p[name] = f(scope);
      return h(tag, p, kids.fn(scope));
    },
    dynamic: true,
  };
}

function compileKids(node) {
  const parts = [];
  node.childNodes.forEach((c) => {
    const k = compile(c);
    if (k) parts.push(k);
  });
  return {
    fn: (scope) => {
      const out = [];
      for (const k of parts) {
        const v = k.fn(scope);
        if (v !== null && v !== undefined) out.push(v);
      }
      return out;
    },
    dynamic: parts.some((k) => k.dynamic),
  };
}

let schedule = () => {};

export class DCLogic {
  constructor(props) {
    this.props = props;
    this.state = null;
  }

  setState(p) {
    this.state = Object.assign({}, this.state || {}, typeof p === 'function' ? p(this.state) : p);
    schedule();
  }
}

export function start(Component, props) {
  const root = document.getElementById('root');
  const page = compileKids(document.getElementById('page').content);
  const inst = new Component(props);
  let queued = false;
  let mounted = false;
  const draw = () => {
    queued = false;
    render(page.fn(inst.renderVals()), root);
    if (!mounted) {
      mounted = true;
      if (inst.componentDidMount) inst.componentDidMount();
    } else if (inst.componentDidUpdate) inst.componentDidUpdate();
  };
  schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(draw);
  };
  draw();
}
