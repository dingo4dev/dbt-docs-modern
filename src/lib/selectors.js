// Match '*' and '?' literally as glob operators. Selector input is never
// executed as a regular expression, even for long, user-supplied patterns.
function glob(pattern, value) {
  if (!value) return false
  let i = 0, j = 0, star = -1, retry = 0
  while (j < value.length) {
    if (pattern[i] === '*') {
      star = i++
      retry = j
    } else if (pattern[i] === '?' || pattern[i] === value[j]) {
      i++
      j++
    } else if (star >= 0) {
      i = star + 1
      j = ++retry
    } else return false
  }
  while (pattern[i] === '*') i++
  return i === pattern.length
}

function matcher(method, value) {
  const matches = name => glob(value, name)
  switch (method) {
    case 'tag': return item => item.tags.some(matches)
    case 'package': return item => matches(item.package)
    case 'source': return item => item.kind === 'source' &&
      [item.source, item.name, item.package + '.' + item.name].some(matches)
    case 'path': {
      const path = value.replaceAll('\\', '/').replace(/^\.\//, '').replace(/\/$/, '')
      return item => item.path && (glob(path, item.path) || glob(path + '/*', item.path))
    }
    case 'fqn': return item => {
      const name = item.rawName || item.name
      if (matches(name) || matches(item.name) || matches(item.id)) return true
      if (item.version && (matches(name + '.v' + item.version) || matches(name + '_v' + item.version))) return true
      const fqn = item.fqn || [item.package, name]
      // A namespace or folder also matches the resources beneath it.
      return [fqn, fqn.slice(1)].some(parts => parts.some((_, i) => matches(parts.slice(0, i + 1).join('.'))))
    }
    default: throw new Error('Unsupported selector method “' + method + '”. Try tag, path, source, package or fqn.')
  }
}

// Expand all starting points together so a depth limit is measured from
// the closest match. A visited set also bounds traversal on cyclic input.
function expand(start, direction, depth = Infinity) {
  const found = new Set(start)
  let level = [...start]
  while (level.length && depth-- > 0) {
    const next = []
    for (const item of level) {
      for (const linked of item[direction]) {
        if (found.has(linked)) continue
        found.add(linked)
        next.push(linked)
      }
    }
    level = next
  }
  return found
}

function term(project, text) {
  const parts = /^(@)?(?:(\d*)\+)?(?:([\w.]+):)?([^@+:,]+?)(?:\+(\d*))?$/.exec(text)
  if (!parts || (parts[1] && parts[5] !== undefined)) {
    throw new Error('Invalid selector “' + text + '”. Try +model_name or tag:hourly.')
  }
  const [, at, parents, method, value, children] = parts
  const path = /[\\/]/.test(value)
  const matches = project.items.filter(matcher(method || (path ? 'path' : 'fqn'), value))
  if (at) return expand(expand(matches, 'down'), 'up')
  const selected = parents === undefined ? new Set(matches) : expand(matches, 'up', Number(parents || Infinity))
  if (children !== undefined) {
    for (const item of expand(matches, 'down', Number(children || Infinity))) selected.add(item)
  }
  return selected
}

function expression(project, input) {
  const ids = new Set()
  for (const group of input.trim().replace(/\s*,\s*/g, ',').split(/\s+/)) {
    const terms = group.split(',')
    if (terms.includes('')) throw new Error('Add a selector on each side of the comma.')
    const [first, ...rest] = terms.map(text => term(project, text))
    for (const item of first) {
      if (rest.every(set => set.has(item))) ids.add(item.id)
    }
  }
  return ids
}

export function selectNodes(project, select, exclude) {
  const ids = select.trim() ? expression(project, select) : new Set(project.byId.keys())
  const excluded = exclude.trim() ? expression(project, exclude) : new Set()
  for (const id of excluded) ids.delete(id)
  return { ids, excluded }
}

// A context action must target just the clicked resource. Prefer a short
// readable name, falling back to the unique ID for versions and duplicates.
export function resourceSelector(project, item) {
  for (const value of [item.name, item.id]) {
    if (!value || /[\s*?+@:,\\/]/.test(value)) continue
    const ids = expression(project, value)
    if (ids.size === 1 && ids.has(item.id)) return value
  }
  return null
}

// Turning a preset into a custom exclusion must not add unrelated models.
export function scopeSelector(ws) {
  if (ws.selection) return ws.selection.select
  if (ws.scope === 'project') return ''
  const focus = resourceSelector(ws.project, ws.project.byId.get(ws.focus))
  if (!focus) return null
  return ws.scope === 'direct' ? '1+' + focus + '+1' : '+' + focus + '+'
}
