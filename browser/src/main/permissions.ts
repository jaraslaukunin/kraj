import { dialog, type BrowserWindow, type Session, type WebContents } from 'electron'
import type { Language } from '../shared/appearance'
import { translate } from '../shared/text'

type Capability = 'video' | 'audio' | 'geolocation' | 'notifications'
const descriptions: Record<Capability, string> = {
  video: 'use your camera',
  audio: 'use your microphone',
  geolocation: 'access your location',
  notifications: 'send notifications',
}

function capability(permission: string, mediaType?: string): Capability | undefined {
  if (permission === 'media' && (mediaType === 'audio' || mediaType === 'video')) return mediaType
  if (permission === 'geolocation' || permission === 'notifications') return permission
}

function secureOrigin(url?: string) {
  if (!url) return
  try {
    const target = new URL(url)
    return target.protocol === 'https:' ? target.origin : undefined
  } catch {
    return undefined
  }
}

export class PermissionManager {
  private decisions = new Map<string, boolean>()
  private pending = new Map<string, Promise<boolean>>()
  private generation = 0

  constructor(
    private session: Session,
    window: BrowserWindow,
    enabled: () => boolean,
    isActive: (contents: WebContents) => boolean,
    language: () => Language,
  ) {
    const keyFor = (origin: string, action: Capability) => origin + '|' + action
    session.setPermissionCheckHandler((contents, permission, originURL, details) => {
      const origin = secureOrigin(details.securityOrigin ?? originURL)
      const action = capability(permission, details.mediaType)
      if (!enabled() || !origin || !action || details.embeddingOrigin) return false
      if (contents && (!details.isMainFrame || origin !== secureOrigin(contents.getURL())))
        return false
      if (!contents && action !== 'notifications') return false
      return this.decisions.get(keyFor(origin, action)) === true
    })
    session.setPermissionRequestHandler((contents, permission, respond, details) => {
      const origin = secureOrigin(details.requestingUrl)
      const mediaTypes = 'mediaTypes' in details ? details.mediaTypes : undefined
      const requested =
        permission === 'media' && Array.isArray(mediaTypes) && mediaTypes.length
          ? [...new Set(mediaTypes.map((mediaType) => capability(permission, mediaType)))]
          : [capability(permission)]
      const actions = requested.filter((action): action is Capability => action !== undefined)
      if (
        !enabled() ||
        !origin ||
        !actions.length ||
        actions.length !== requested.length ||
        !details.isMainFrame ||
        origin !== secureOrigin(contents.getURL()) ||
        window.isDestroyed()
      ) {
        respond(false)
        return
      }
      const keys = actions.map((action) => keyFor(origin, action))
      const existing = keys.map((key) => this.decisions.get(key))
      if (existing.includes(false) || existing.every((value) => value === true)) {
        respond(existing.every((value) => value === true))
        return
      }
      if (!window.isFocused() || !isActive(contents)) {
        respond(false)
        return
      }
      const pendingActions = actions.filter((_, index) => existing[index] === undefined).sort()
      const requestKey = pendingActions.map((action) => keyFor(origin, action)).join(',')
      let request = this.pending.get(requestKey)
      const generation = this.generation
      if (!request) {
        const locale = language()
        const t = (text: string) => translate(locale, text)
        const allowed = new Intl.ListFormat(locale).format(
          pendingActions.map((action) => t(descriptions[action])),
        )
        request = dialog
          .showMessageBox(window, {
            type: 'question',
            message: t('Allow {site} to {actions}?')
              .replace('{site}', () => origin)
              .replace('{actions}', () => allowed),
            buttons: [t('Deny'), t('Allow for this window')],
            defaultId: 0,
            cancelId: 0,
            noLink: true,
          })
          .then(({ response }) => {
            if (
              generation !== this.generation ||
              contents.isDestroyed() ||
              origin !== secureOrigin(contents.getURL()) ||
              !enabled()
            )
              return false
            for (const action of pendingActions)
              this.decisions.set(keyFor(origin, action), response === 1)
            return response === 1
          })
          .catch(() => false)
          .finally(() => {
            if (generation === this.generation) this.pending.delete(requestKey)
          })
        this.pending.set(requestKey, request)
      }
      void request.then((approved) =>
        respond(
          approved &&
            enabled() &&
            !contents.isDestroyed() &&
            origin === secureOrigin(contents.getURL()),
        ),
      )
    })
    session.setDevicePermissionHandler(() => false)
    session.setDisplayMediaRequestHandler((_request, callback) => callback({}))
    session.on('select-hid-device', this.denyHid)
    session.on('select-serial-port', this.denySerial)
  }

  dispose() {
    this.session.removeListener('select-hid-device', this.denyHid)
    this.session.removeListener('select-serial-port', this.denySerial)
    // The persistent session may outlive its last window.
    this.session.setPermissionRequestHandler((_contents, _permission, respond) => respond(false))
    this.session.setPermissionCheckHandler(() => false)
    this.clear()
  }

  clear() {
    this.generation++
    this.decisions.clear()
    this.pending.clear()
  }

  private denyHid = (
    event: Electron.Event,
    _details: unknown,
    callback: (id?: string | null) => void,
  ) => {
    event.preventDefault()
    callback()
  }

  private denySerial = (
    event: Electron.Event,
    _details: unknown,
    _contents: unknown,
    callback: (id: string) => void,
  ) => {
    event.preventDefault()
    callback('')
  }
}
