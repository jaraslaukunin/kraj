import { useCallback } from 'react'
import { translate } from '../../shared/text'
import { useBrowser } from './store'

export function useText() {
  const language = useBrowser((ui) => ui.state?.settings.chrome.language)
  return useCallback((label: string) => translate(language ?? 'en', label), [language])
}
