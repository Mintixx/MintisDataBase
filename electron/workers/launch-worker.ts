/**
 * Runs in an Electron utility process so downloads/installs never block the main process and can be
 * cancelled by killing the process. It owns the only place that touches eml-lib's Launcher.
 */
import { Launcher, type Config } from 'eml-lib'
import emlUtils from 'eml-lib/lib/utils/utils.js'

export interface WorkerStart {
  config: Config
  /** Absolute path of the shared Mintis data folder (see electron/core/paths.ts). */
  gameRoot: string
}

export type WorkerMessage = { type: 'event'; name: string; payload: unknown } | { type: 'done' } | { type: 'error'; message: string }

const EVENTS = [
  'launch_compute_download', 'launch_download', 'launch_install_loader', 'launch_copy_assets', 'launch_extract_natives',
  'launch_patch_loader', 'launch_check_java', 'launch_clean', 'launch_launch', 'launch_data', 'launch_close', 'launch_debug',
  'download_progress', 'download_error', 'download_end', 'java_info', 'patch_progress', 'extract_progress', 'copy_progress'
] as const

const port = process.parentPort
const send = (m: WorkerMessage) => port.postMessage(m)

port.once('message', async (e) => {
  const { config, gameRoot } = e.data as WorkerStart
  try {
    // eml-lib derives game folders from the OS app-data dir. Redirect it so the user-chosen directory is honoured.
    emlUtils.getServerFolder = () => gameRoot
    const launcher = new Launcher(config)
    for (const name of EVENTS) (launcher as any).on(name, (payload: unknown) => send({ type: 'event', name, payload }))
    await launcher.launch()
    send({ type: 'done' })
  } catch (err) {
    send({ type: 'error', message: err instanceof Error ? err.message : String(err) })
  }
})
