import { ipcRenderer } from 'electron'
import { guestCredentialsChannel } from '../shared/guest-credentials'

const sensitive =
  /(?:one[-_ ]?time|(?:^|[^a-z0-9])(?:otp|pin|mfa|2fa|cv[cv])(?:$|[^a-z0-9])|otp[-_ ]?code|pass[-_ ]?code|pin[-_ ]?code|3[-_ ]?d[-_ ]?secure|3ds|payment|card[-_ ]?(?:number|verification)|(?:security|verification)[-_ ]?code)/i

function tokens(input: HTMLElement) {
  return (input.getAttribute('autocomplete') ?? '').toLowerCase().trim().split(/\s+/)
}

function eligible(form: HTMLFormElement, submitter?: HTMLElement | null) {
  const target = form.target || document.querySelector('base[target]')?.getAttribute('target')
  if (
    document.visibilityState !== 'visible' ||
    form.method.toLowerCase() !== 'post' ||
    (target && target.toLowerCase() !== '_self') ||
    form.autocomplete.toLowerCase() === 'off' ||
    sensitive.test(document.title) ||
    sensitive.test(form.getAttribute('aria-label') ?? '')
  )
    return

  for (const button of submitter
    ? [submitter]
    : form.querySelectorAll('button, input[type="submit"], input[type="image"]')) {
    if (['formaction', 'formmethod', 'formtarget'].some((attr) => button.hasAttribute(attr))) return
  }

  let action
  try {
    action = new URL(form.action, location.href)
  } catch {
    return
  }
  if (action.origin !== location.origin || action.username || action.password) return

  const controls = Array.from(form.elements).filter(
    (control): control is HTMLElement => control instanceof HTMLElement,
  )
  if (
    controls.length > 30 ||
    controls.some(
      (control) =>
        !form.contains(control) ||
        tokens(control).some((token) => /^(?:cc-|one-time-code$|new-password$|off$)/.test(token)) ||
        ['name', 'id', 'placeholder', 'aria-label', 'inputmode'].some((attr) =>
          sensitive.test(control.getAttribute(attr) ?? ''),
        ) ||
        control.getAttribute('inputmode') === 'numeric',
    )
  )
    return

  const usernames = controls.filter(
    (control): control is HTMLInputElement =>
      control instanceof HTMLInputElement &&
      ['text', 'email', 'tel'].includes(control.type) &&
      tokens(control).at(-1) === 'username',
  )
  const passwords = controls.filter(
    (control): control is HTMLInputElement =>
      control instanceof HTMLInputElement && control.type === 'password',
  )
  if (
    usernames.length !== 1 ||
    passwords.length !== 1 ||
    tokens(passwords[0]).at(-1) !== 'current-password'
  )
    return

  const [username] = usernames
  const [password] = passwords
  if (
    [username, password].some(
      (input) =>
        input.form !== form ||
        input.matches(':disabled') ||
        input.readOnly ||
        !!input.closest('[inert], [hidden], [aria-hidden=true]') ||
        !input.getClientRects().length ||
        getComputedStyle(input).visibility !== 'visible' ||
        getComputedStyle(input).opacity === '0' ||
        Array.from(input.labels ?? []).some((label) => sensitive.test(label.textContent ?? '')),
    )
  )
    return
  return { username, password }
}

function listen() {
  let intent: { form: HTMLFormElement; time: number } | undefined
  let filling = false

  document.addEventListener(
    'pointerdown',
    (event) => {
      if (!event.isTrusted || event.button !== 0 || !(event.target instanceof Element)) return
      const button = event.target.closest('button, input')
      if (
        (button instanceof HTMLButtonElement || button instanceof HTMLInputElement) &&
        ['submit', 'image'].includes(button.type) &&
        button.form
      ) {
        intent = { form: button.form, time: performance.now() }
      }
    },
    true,
  )

  document.addEventListener(
    'keydown',
    (event) => {
      if (
        !event.isTrusted ||
        event.isComposing ||
        event.repeat ||
        !(event.target instanceof HTMLInputElement)
      )
        return
      const form = event.target.form
      if (!form) return
      if (event.key === 'Enter' && !event.altKey && !event.ctrlKey && !event.metaKey)
        intent = { form, time: performance.now() }
      if (
        !event.altKey ||
        !event.shiftKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.code !== 'KeyL' ||
        filling
      )
        return

      const fields = eligible(form)
      if (
        !fields ||
        fields.password.value ||
        (event.target !== fields.password && event.target !== fields.username)
      )
        return
      const address = location.href
      const username = fields.username.value
      event.preventDefault()
      filling = true
      void ipcRenderer
        .invoke(guestCredentialsChannel, { type: 'fill', origin: location.origin, username })
        .then((result: { username: string; password: string } | undefined) => {
          if (!result || location.href !== address || !document.hasFocus()) return
          const current = eligible(form)
          if (
            !current ||
            current.username !== fields.username ||
            current.password !== fields.password ||
            current.username.value !== username ||
            current.password.value ||
            (username && username !== result.username)
          )
            return
          const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
          if (!setValue) return
          setValue.call(current.username, result.username)
          const verify = eligible(form)
          if (
            !verify ||
            verify.username !== current.username ||
            verify.password !== current.password ||
            verify.password.value
          )
            return
          setValue.call(verify.password, result.password)
          for (const input of [verify.username, verify.password]) {
            input.dispatchEvent(new Event('input', { bubbles: true }))
            input.dispatchEvent(new Event('change', { bubbles: true }))
          }
        })
        .catch(() => {})
        .finally(() => {
          filling = false
        })
    },
    true,
  )

  document.addEventListener(
    'submit',
    (event) => {
      const form = event.target
      if (
        !event.isTrusted ||
        !(form instanceof HTMLFormElement) ||
        intent?.form !== form ||
        performance.now() - intent.time > 1600
      )
        return
      intent = undefined
      const fields = eligible(form, event.submitter)
      if (!fields?.username.value || !fields.password.value) return
      void ipcRenderer
        .invoke(guestCredentialsChannel, {
          type: 'save',
          origin: location.origin,
          username: fields.username.value,
          password: fields.password.value,
        })
        .catch(() => {})
    },
    true,
  )
}

if (process.isMainFrame && location.protocol === 'https:') listen()
