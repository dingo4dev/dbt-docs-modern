// A conservative reader for SELECT projections. Resolve against the model's
// declared parents only. No SQL, macros or artifact text are executed.
class Unsupported extends Error {}
function requireMatch(value) {
  if (!value) throw new Unsupported()
  return value
}

function tokens(sql) {
  const scan = /\s+|--[^\n]*|\/\*[\s\S]*?\*\/|'(?:''|[^'])*'|"(?:""|[^"])*"|`[^`]*`|\{\{[^{}]*\}\}|[a-z_][\w$]*|\d+(?:\.\d+)?(?:e[+-]?\d+)?|<>|!=|>=|<=|\|\||[-.,;()*/+%<>=]/iy
  const root = [], stack = [root]
  let i = 0
  while (i < sql.length) {
    const match = requireMatch(scan.exec(sql))
    const raw = match[0]
    i = scan.lastIndex
    if (/^\s|^--|^\/\*/.test(raw)) continue
    const parent = stack.at(-1)
    if (raw === ')') {
      requireMatch(stack.length > 1)
      stack.pop()
      stack.at(-1).at(-1).end = i
      continue
    }
    const token = { raw, word: raw.toLowerCase(), start: match.index, end: i }
    parent.push(token)
    if (raw === '(') {
      requireMatch(stack.length < 64)
      stack.push(token.inner = [])
    } else if (/^["`]/.test(raw)) {
      token.name = raw.slice(1, -1).replaceAll('""', '"')
    } else if (/^[a-z_]/i.test(raw)) token.name = raw
  }
  requireMatch(stack.length === 1)
  if (root.at(-1)?.raw === ';') root.pop()
  requireMatch(!root.some(t => t.raw === ';'))
  return root
}

function table(fields, open) {
  const columns = new Map()
  for (const field of fields) {
    const key = field.name.toLowerCase()
    columns.set(key, columns.has(key) ? null : field)
  }
  return { columns, open }
}

function parentTable(item) {
  const physical = item.columns.filter(c => c.physical)
  const columns = physical.length ? physical : item.graphColumns || item.columns
  return table(columns.map(c => ({ name: c.name, refs: [{ id: item.id, name: c.name }] })),
    columns.length ? null : item.id)
}

function parentFor(path, parents) {
  const raw = path[0]
  let candidates
  if (raw.startsWith('{{')) {
    // Only simple literal dbt calls are safe to resolve without compiling.
    const ref = requireMatch(raw.match(/^\{\{\s*(ref|source)\s*\(\s*['"]([\w.-]+)['"](?:\s*,\s*['"]([\w.-]+)['"])?\s*\)\s*\}\}$/i))
    const [, fn, first, second] = ref
    candidates = parents.filter(p => fn.toLowerCase() === 'source'
      ? p.kind === 'source' && p.name === first + '.' + second
      : p.kind !== 'source' && p.name.replace(/ v[^ ]+$/, '') === (second || first) && (!second || p.package === first))
  } else {
    const qualified = path.join('.').toLowerCase()
    candidates = parents.filter(p => {
      const relation = p.relation || [p.database, p.schema, p.alias || p.name].filter(Boolean).join('.')
      const name = relation.replace(/["`]/g, '').toLowerCase()
      return name === qualified || name.endsWith('.' + qualified)
    })
  }
  requireMatch(candidates.length === 1)
  return parentTable(candidates[0])
}

const endsFrom = new Set(['where', 'group', 'having', 'order', 'limit', 'offset', 'qualify', 'window'])
const joins = new Set(['inner', 'left', 'right', 'full', 'outer', 'cross'])
const keywords = new Set(['case', 'when', 'then', 'else', 'end', 'null', 'true', 'false', 'distinct',
  'is', 'not', 'in', 'between', 'and', 'or', 'like', 'as'])

function sources(parts, ctes, parents) {
  const scope = new Map()
  let i = 0
  while (i < parts.length && !endsFrom.has(parts[i].word)) {
    const first = parts[i++]
    const path = [requireMatch(first.name || (first.raw.startsWith('{{') && first.raw))]
    while (parts[i]?.raw === '.') {
      path.push(requireMatch(parts[i + 1]?.name))
      i += 2
    }
    let alias = path.at(-1).toLowerCase()
    const source = path.length === 1 && ctes.has(alias) ? ctes.get(alias) : parentFor(path, parents)
    if (parts[i]?.word === 'as') i++
    const word = parts[i]?.word
    if (parts[i]?.name && !joins.has(word) && !endsFrom.has(word) && !['join', 'on', 'using'].includes(word)) {
      alias = parts[i++].name.toLowerCase()
    }
    requireMatch(!scope.has(alias))
    scope.set(alias, source)
    // ON and USING determine which rows join. They do not project values.
    if (['on', 'using'].includes(parts[i]?.word)) {
      while (parts[i] && !endsFrom.has(parts[i].word) && !['join', ','].includes(parts[i].word)) i++
    }
    while (joins.has(parts[i]?.word)) i++
    if (!parts[i] || endsFrom.has(parts[i].word)) break
    requireMatch(['join', ','].includes(parts[i++].word))
  }
  requireMatch(scope.size)
  return scope
}

function resolve(scope, key, qualifier) {
  const candidates = qualifier ? [requireMatch(scope.get(qualifier))] : [...scope.values()]
  const name = key.toLowerCase()
  const matches = candidates.filter(t => t.open || t.columns.has(name))
  requireMatch(matches.length === 1)
  const source = matches[0]
  if (source.open) return [{ id: source.open, name: key }]
  return requireMatch(requireMatch(source.columns.get(name)).refs)
}

function references(expr, scope) {
  const refs = []
  for (let i = 0; i < expr.length; i++) {
    const t = expr[i]
    if (t.inner) {
      refs.push(...references(t.inner, scope))
    } else if (t.name && expr[i + 1]?.raw === '.') {
      const field = requireMatch(expr[i + 2]?.name)
      refs.push(...resolve(scope, field, t.name.toLowerCase()))
      i += 2
    } else if (t.name && expr[i + 1]?.inner) {
      const args = expr[++i].inner
      if (['cast', 'try_cast', 'safe_cast'].includes(t.word)) {
        const as = args.findIndex(a => a.word === 'as')
        requireMatch(as > 0)
        refs.push(...references(args.slice(0, as), scope))
      } else refs.push(...references(args, scope))
    } else if (t.name && !keywords.has(t.word)) {
      requireMatch(!['select', 'from', 'over', 'filter', 'within'].includes(t.word))
      refs.push(...resolve(scope, t.name))
    } else requireMatch(!t.raw.startsWith('{{') && !['.', ';'].includes(t.raw))
  }
  return refs
}

function projection(sql, parts, scope) {
  if (parts.at(-1)?.raw === '*' && (parts.length === 1 || (parts.length === 3 && parts[1].raw === '.'))) {
    const input = parts.length === 1 ? (scope.size === 1 && [...scope.values()][0])
      : scope.get(parts[0].name?.toLowerCase())
    return requireMatch(input)
  }
  const as = parts.findIndex(t => t.word === 'as')
  const expr = as > 0 ? parts.slice(0, as) : parts
  const name = parts.at(-1)?.name
  const plain = parts.length === 1 || (parts.length === 3 && parts[1].raw === '.')
  if (!name || !(plain || (as > 0 && as === parts.length - 2))) return table([])
  let refs
  try { refs = references(expr, scope) }
  catch (e) {
    if (e instanceof Unsupported) {
      // An explicit rename contradicts a same-name guess, even if the
      // original field is missing from the catalog.
      const identifier = expr.length === 1 || (expr.length === 3 && expr[1].raw === '.')
      const input = identifier && expr.at(-1)?.name
      if (input && input.toLowerCase() !== name.toLowerCase()) return table([])
      return table([{ name, refs: null }])
    }
    throw e
  }
  const expression = sql.slice(parts[0].start, parts.at(-1).end).trim()
  return table([{ name, refs, expression }])
}

function query(sql, parts, parents, inherited = new Map()) {
  const ctes = new Map(inherited)
  let i = 0
  if (parts[i]?.word === 'with') {
    do {
      i++
      const alias = requireMatch(parts[i++]?.name).toLowerCase()
      requireMatch(parts[i++]?.word === 'as')
      const body = requireMatch(parts[i++]?.inner)
      // dbt inlines ephemeral parents. Keep the dbt model boundary instead
      // of silently skipping over a resource in the dependency graph.
      const ephemeral = parents.filter(p => p.mat === 'ephemeral' &&
        '__dbt__cte__' + (p.alias || p.name).toLowerCase() === alias)
      if (ephemeral.length === 1) ctes.set(alias, parentTable(ephemeral[0]))
      else ctes.set(alias, query(sql, body, parents, ctes))
    } while (parts[i]?.raw === ',')
  }
  requireMatch(parts[i++]?.word === 'select')
  requireMatch(!parts.some(t => ['union', 'except', 'intersect', 'minus'].includes(t.word)))
  if (['distinct', 'all'].includes(parts[i]?.word)) i++
  const source = parts.findIndex(t => t.word === 'from')
  const from = source < 0 ? parts.length : source
  requireMatch(from > i)
  const scope = source < 0 ? new Map() : sources(parts.slice(from + 1), ctes, parents)
  const outputs = []
  for (let j = i; j <= from; j++) {
    if (j !== from && parts[j].raw !== ',') continue
    const value = projection(sql, parts.slice(i, j), scope)
    if (value.open) {
      requireMatch(j === from && !outputs.length)
      return value
    }
    for (const col of value.columns.values()) if (col) outputs.push(col)
    i = j + 1
  }
  return table(outputs)
}

// null means unknown. A parsed projection with an empty refs list (for
// example a literal) is positive evidence that it has no column input.
export function projections(item) {
  const sql = item.compiled || item.code
  if (!item.up.length || !['model', 'analysis', 'snapshot'].includes(item.kind)) return []
  if (!sql || (item.language && item.language !== 'sql') || sql.length > 500000) return null
  try {
    return [...query(sql, tokens(sql), item.up).columns.values()].filter(Boolean)
  } catch (e) {
    if (e instanceof Unsupported) return null
    throw e
  }
}
