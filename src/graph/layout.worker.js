import { arrange } from './layout'

self.onmessage = ({ data }) => {
  try {
    self.postMessage({ result: arrange(data) })
  } catch (error) {
    self.postMessage({ error: error.message || 'Layout failed.' })
  }
}
