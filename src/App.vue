<script setup>
import { ref, shallowRef, onMounted } from 'vue'
import Workspace from './Workspace.vue'
import Modal from './components/Modal.vue'
import Icon from './components/Icon.vue'
import { buildProject, dateLabel } from './lib/project'
import { startProject, fromFiles, downloadProject, canExport, licenses } from './lib/portable'

const project = shallowRef(null)
const serial = ref(0)
const busy = ref(true)
const error = ref('')
const catalogWarning = ref('')
const localFile = location.protocol === 'file:'
const manage = ref(false)
const picker = ref()

onMounted(async () => {
  try {
    const { data, warning } = await startProject()
    if (data) project.value = buildProject(data)
    catalogWarning.value = warning || data?.catalogWarning || ''
  } catch (e) {
    error.value = e.message
  } finally { busy.value = false }
})

async function load(files) {
  if (!files.length || busy.value) return
  error.value = ''
  busy.value = true
  try {
    const next = buildProject(await fromFiles(files))
    project.value = next
    catalogWarning.value = next.data.catalogWarning || ''
    serial.value++
    manage.value = false
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
    picker.value.value = ''
  }
}
</script>

<template>
  <input ref="picker" class="sr" type="file" accept=".json,application/json" multiple hidden
         aria-label="Choose dbt files" @change="load(Array.from($event.target.files))">
  <Workspace v-if="project" :key="serial" :project="project" :reset="serial > 0"
             @manage="manage = true; error = ''" />
  <main v-else :class="$style.welcome" @dragover.prevent @drop.prevent="load(Array.from($event.dataTransfer.files))">
    <Icon name="logo" :size="42" />
    <h1>dbtv</h1>
    <p v-if="busy">Opening project…</p>
    <template v-else>
      <p v-if="localFile">To load the dbt files automatically, serve this folder over HTTP. When opening the HTML from disk, choose the files below.</p>
      <p>Select or drop <code>manifest.json</code> (or <code>metadata.json</code>) and the optional <code>catalog.json</code> together. Your files stay in this browser.</p>
      <p v-if="error" role="alert" :class="$style.error">{{ error }}</p>
      <button class="btn primary" @click="picker.click()"><Icon name="folder" /> Open project</button>
    </template>
  </main>
  <Modal v-if="manage && project" title="Project files" @close="manage = false">
    <div :class="$style.manage" @dragover.prevent @drop.prevent="load(Array.from($event.dataTransfer.files))">
      <h3 class="mono">{{ project.data.project }}</h3>
      <p>{{ project.items.length }} resources · {{ project.edges.length }} dependencies</p>
      <p v-if="project.data.generated">Generated {{ dateLabel(project.data.generated) }}
        <span v-if="project.data.version"> · dbt {{ project.data.version }}</span>
        <span v-if="project.data.adapter"> · {{ project.data.adapter }}</span>
      </p>
      <p>{{ project.data.catalog ? 'Catalog included' : 'Manifest only. Database metadata may be unavailable.' }}</p>
      <p v-if="catalogWarning" role="status" :class="$style.error">{{ catalogWarning }}</p>
      <p v-if="project.unresolved" :class="$style.error">{{ project.unresolved }} unresolved dependencies. See each resource’s Dependencies tab.</p>
      <div class="separator"></div>
      <h3>Open another project</h3>
      <p>Select or drop <code>manifest.json</code> with its optional <code>catalog.json</code>. The files stay on this device.</p>
      <button class="btn outline" :disabled="busy" @click="picker.click()"><Icon name="upload" />{{ busy ? 'Reading…' : 'Choose files' }}</button>
      <p v-if="error" role="alert" :class="$style.error">{{ error }}</p>
      <div class="separator"></div>
      <h3>Standalone HTML</h3>
      <p>Anyone with this file can read the embedded SQL, test definitions and metadata, including hidden resources.</p>
      <button v-if="canExport" class="btn primary" @click="downloadProject(project.data)"><Icon name="download" /> Save HTML</button>
      <p v-else>Run the production build to enable portable downloads.</p>
      <details v-if="licenses"><summary>Third-party notices</summary><pre>{{ licenses }}</pre></details>
    </div>
  </Modal>
</template>

<style module>
.welcome { display: grid; align-content: center; justify-items: start; gap: 16px; max-width: 470px; padding: 25px; margin: auto; min-height: 92dvh; }
.manage { padding: 20px; display: grid; gap: 9px; justify-items: start; font-size: .9rem; overflow-wrap: anywhere; }
.manage > div { width: 100%; }
.manage p, .welcome p, .manage details { color: var(--soft); }
.manage pre { white-space: pre-wrap; font-size: 12px; margin-top: 10px; }
.manage details { margin: 10px 0; min-width: 0; }
p.error { color: var(--warn); }
</style>
