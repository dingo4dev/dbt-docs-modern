import React, { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { createApp } from 'vue'
import '@astryxdesign/core/reset.css'
import '@astryxdesign/core/astryx.css'
import { Theme } from '@astryxdesign/core/theme'
import { ResizeHandle, useResizable } from '@astryxdesign/core/Resizable'
import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { themes, defaultThemeSlug } from './astryx-themes'
import 'open-props/sizes'
import '@xyflow/vue/style.css'
import './theme.css'
import styles from './workspace.module.css'
import App from './App.vue'

type Scope = {
  host: HTMLElement
  fields: HTMLElement
  options: Record<string, string>
  value: string
  change: (key: string) => void
  select: string
  exclude: string
  apply: (select: string, exclude: string) => string
}

function Selectors({ scope }: { scope: Scope }) {
  const [select, setSelect] = useState(scope.select)
  const [exclude, setExclude] = useState(scope.exclude)
  const [error, setError] = useState('')
  const clear = () => {
    setSelect('')
    setExclude('')
    setError(scope.apply('', ''))
  }
  return (
    <form aria-label="dbt selectors" className={styles.selectors} onSubmit={event => {
      event.preventDefault()
      setError(scope.apply(select.trim(), exclude.trim()))
    }}>
      <code aria-hidden="true">--select</code>
      <TextInput label="--select" isLabelHidden value={select} onChange={value => { setSelect(value); setError('') }}
        placeholder="+fct_orders" autoCapitalize="none" hasSpellCheck={false} />
      <code aria-hidden="true">--exclude</code>
      <TextInput label="--exclude" isLabelHidden value={exclude} onChange={value => { setExclude(value); setError('') }}
        placeholder="tag:deprecated" autoCapitalize="none" hasSpellCheck={false} />
      <footer>
        <Button label="Apply" type="submit" />
        <Button label="Clear selectors" variant="ghost" onClick={clear}
          isDisabled={!select && !exclude && !scope.select && !scope.exclude && !error}>Clear</Button>
      </footer>
      {error && <p role="alert">{error}</p>}
    </form>
  )
}

function TreeDivider({ host }: { host: HTMLElement }) {
  const containerRef = useRef(host.parentElement)
  const tree = useResizable({
    containerRef, defaultSize: 290, minSize: 215, maxSize: '40%',
    autoSaveId: 'dbt-docs-tree-width',
  })
  useLayoutEffect(() => {
    containerRef.current?.style.setProperty('--tree-width', tree.size + 'px')
  }, [tree.size])
  return <ResizeHandle direction="horizontal" hasDivider label="Resize project tree" resizable={tree.props} />
}

// Vue owns the project, navigation and graph. A portal keeps the toolbar
// control inside the same React theme when the user switches views.
function Docs() {
  const workspace = useRef<HTMLElement>(null)
  const [scope, setScope] = useState<Scope | null>(null)
  const [divider, setDivider] = useState<HTMLElement | null>(null)
  const [mode, setMode] = useState<'light' | 'dark' | 'system'>('system')
  useLayoutEffect(() => {
    const app = createApp(App)
    app.provide('scopeControl', setScope)
    app.provide('treeHandle', setDivider)
    app.provide('dialogHost', workspace.current)
    app.provide('setMode', setMode)
    app.mount(workspace.current!)
    return () => app.unmount()
  }, [])

  return (
    <Theme theme={themes[defaultThemeSlug]} mode={mode}>
      <section ref={workspace} className={styles.workspace} aria-label="dbt documentation" />
      {divider && createPortal(<TreeDivider host={divider} />, divider)}
      {scope && createPortal(
        <Selectors key={JSON.stringify([scope.select, scope.exclude])} scope={scope} />, scope.fields
      )}
      {scope && createPortal(
        <SegmentedControl value={scope.value} onChange={scope.change} label="Lineage scope" size="sm" layout="fill">
          {Object.entries(scope.options).map(([key, label]) =>
            <SegmentedControlItem key={key} value={key} label={label} />)}
        </SegmentedControl>, scope.host
      )}
    </Theme>
  )
}

createRoot(document.getElementById('app')!).render(<Docs />)
