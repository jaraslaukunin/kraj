import { app } from 'electron'
import type { TabManager } from './tabs'
import type { Diagnostics, Settings } from '../shared/model'

export class MemoryManager {
  private timer: ReturnType<typeof setInterval>
  private working = false

  constructor(tabs: TabManager, preferences: () => Settings, downloading: (id: number) => boolean) {
    this.timer = setInterval(() => {
      if (this.working) return
      const { unloadMinutes, liveTabTarget } = preferences()
      this.working = true
      void tabs
        .suspendInactive(unloadMinutes, liveTabTarget, downloading)
        .catch(console.error)
        .finally(() => {
          this.working = false
        })
    }, 30_000)
    this.timer.unref()
  }

  dispose() {
    clearInterval(this.timer)
  }

  static diagnostics(tabs: TabManager, startupMs: number): Diagnostics {
    return {
      tabs: tabs.count,
      live: tabs.liveCount,
      sleeping: tabs.sleepingCount,
      startupMs,
      processes: app.getAppMetrics().map((entry) => ({
        pid: entry.pid,
        type: entry.type,
        memory: entry.memory.workingSetSize * 1024,
        cpu: entry.cpu.percentCPUUsage,
      })),
    }
  }
}
