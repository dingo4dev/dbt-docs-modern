import React, { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { createApp } from 'vue'
import '@astryxdesign/core/reset.css'
import '@astryxdesign/core/astryx.css'
import { Theme } from '@astryxdesign/core/theme'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { themes, defaultThemeSlug } from './astryx-themes'
import 'open-props/sizes'
import '@xyflow/vue/style.css'
import './theme.css'
import styles from './workspace.module.css'
import App from './App.vue'

type Scope = {
  host: HTMLElement
  options: Record<string, string>
  value: string
  change: (key: string) => void
}

// Vue owns the project, navigation and graph. A portal keeps the toolbar
// control inside the same React theme when the user switches views.
function Docs() {
  const workspace = useRef<HTMLElement>(null)
  const [scope, setScope] = useState<Scope | null>(null)
  const [mode, setMode] = useState<'light' | 'dark' | 'system'>('system')
  useLayoutEffect(() => {
    const app = createApp(App)
    app.provide('scopeControl', setScope)
    app.provide('dialogHost', workspace.current)
    app.provide('setMode', setMode)
    app.mount(workspace.current!)
    return () => app.unmount()
  }, [])

  return (
    <Theme theme={themes[defaultThemeSlug]} mode={mode}>
      <section ref={workspace} className={styles.workspace} aria-label="dbt documentation" />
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
