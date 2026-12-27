import { useEffect, useState } from 'react'
import type { CardSummary } from '../../shared/cards'
import { run } from './store'
import { useText } from './text'

export function CardSettings() {
  const t = useText()
  const [cards, setCards] = useState<CardSummary[]>([])
  const [visible, setVisible] = useState<{ id: string; number: string }>()
  const [status, setStatus] = useState('')
  useEffect(() => {
    void run({ type: 'listCards' }).then((result) => result && setCards(result))
    const hide = () => setVisible(undefined)
    window.addEventListener('blur', hide)
    return () => window.removeEventListener('blur', hide)
  }, [])

  return (
    <section className="settings-group">
      <h2>{t('Saved cards')}</h2>
      <p className="muted" style={{ margin: '0 0 10px 3px' }}>
        {t('Encrypted on this device. Cards are never filled on websites.')}
      </p>
      <div className="settings-card">
        <form
          onSubmit={(event) => {
            event.preventDefault()
            const form = event.currentTarget
            const data = new FormData(form)
            const label = String(data.get('label')).trim()
            const number = String(data.get('number')).replace(/[ -]/g, '')
            const expiration = String(data.get('expiration')).trim()
            if (
              !label ||
              !/^\d{12,19}$/.test(number) ||
              !/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiration)
            ) {
              setStatus(t('Enter a valid card number and expiration date.'))
              return
            }
            setStatus('')
            form.reset()
            void run({ type: 'saveCard', value: { label, number, expiration } }).then(
              (result) => result && setCards(result),
            )
          }}
        >
          <label className="setting-row">
            <span>
              <strong>{t('Card label')}</strong>
            </span>
            <span className="setting-control">
              <input name="label" maxLength={64} required />
            </span>
          </label>
          <label className="setting-row">
            <span>
              <strong>{t('Card number')}</strong>
            </span>
            <span className="setting-control">
              <input
                name="number"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={24}
                required
              />
            </span>
          </label>
          <label className="setting-row">
            <span>
              <strong>{t('Expiration (MM/YY)')}</strong>
            </span>
            <span className="setting-control">
              <input
                name="expiration"
                placeholder="MM/YY"
                autoComplete="off"
                maxLength={5}
                required
              />
            </span>
          </label>
          <div className="settings-actions" style={{ paddingBottom: cards.length ? 12 : 14 }}>
            <button className="button primary">{t('Save card')}</button>
            {status && <span role="status">{status}</span>}
          </div>
        </form>
        {cards.map(({ label, id, last4, expiration }) => (
          <div className="setting-row" key={id}>
            <div>
              <strong>{label}</strong>
              <small>
                {visible?.id === id ? visible.number : '•••• ' + last4} · {expiration}
              </small>
            </div>
            <div className="setting-control">
              <button
                type="button"
                className="button"
                onClick={() => {
                  if (visible?.id === id) return setVisible(undefined)
                  void run({ type: 'revealCard', id }).then((result) => {
                    if (result?.number && document.hasFocus())
                      setVisible({ id, number: result.number })
                  })
                }}
              >
                {t(visible?.id === id ? 'Hide card number' : 'Show card number')}
              </button>
              <button
                type="button"
                className="button"
                onClick={() => {
                  setVisible(undefined)
                  void run({ type: 'deleteCard', id }).then((result) => result && setCards(result))
                }}
              >
                {t('Delete card')}
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
