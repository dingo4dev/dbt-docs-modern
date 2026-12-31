import { gzipSync } from 'node:zlib'
import postcss from 'postcss'

// Astryx ships a stylesheet for the whole component library. Its compiled
// StyleX classes are literal strings in the client chunk, including the
// variants that only appear on hover, focus, or a change of theme.
function usedStyles(source, script) {
  const classes = new Set(script.match(/\bx[a-z0-9]+\b/g))
  const css = postcss.parse(source)
  css.walkAtRules('layer', layer => {
    if (layer.params !== 'astryx-base') return
    layer.walkRules(rule => {
      // Keep the entire rule if any branch can match without an unused
      // atomic class. Never drop global rules, tokens or font definitions.
      if (rule.selectors.every(selector => {
        const name = /^\.(x[a-z0-9]{5,})(?![\w-])/.exec(selector)?.[1]
        return name && !classes.has(name)
      })) rule.remove()
    })
  })
  return css.toString()
}

// This small loader runs after the HTML is parsed. Leave only the packed
// script in the document when the viewer clones itself for Save HTML.
async function startViewer(encoded) {
  try {
    const bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(encoded)
      : Uint8Array.from(atob(encoded), c => c.charCodeAt(0))
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    const script = document.createElement('script')
    script.type = 'module'
    script.textContent = await new Response(stream).text()
    document.head.append(script)
    script.remove()
  } catch (error) {
    document.getElementById('app').textContent =
      'Unable to unpack the viewer. Open this file in a browser with DecompressionStream support.'
    console.error(error)
  }
}

export function compactViewer(html) {
  const scripts = [...html.matchAll(/<script type="module"[^>]*>([\s\S]*?)<\/script>/g)]
  if (scripts.length !== 1 || !scripts[0][1]) throw new Error('Expected one inline viewer module.')
  const [tag, script] = scripts[0]
  const payload = gzipSync(script, { level: 9 }).toString('base64')
  return html.replace(tag, () => '<script type="module">(' + startViewer + ')("' + payload + '")</script>')
    .replace(/(<style\b[^>]*>)([\s\S]*?)<\/style>/g, (_, start, source) =>
      start + usedStyles(source, script) + '</style>')
}
