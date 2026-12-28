export const builds = {
  macArm: {
    id: 'macArm',
    guide: 'mac',
    file: 'Kraj-0.4.8-arm64.dmg',
    label: 'Скачать для macOS',
    note: 'Для Mac с Apple Silicon · DMG',
  },
  winX64: {
    id: 'winX64',
    guide: 'windows',
    file: 'Kraj-0.4.8-windows-x64.exe',
    label: 'Скачать для Windows x64',
    note: 'Для процессоров Intel и AMD · EXE',
  },
  winArm: {
    id: 'winArm',
    guide: 'windows',
    file: 'Kraj-0.4.8-windows-arm64.exe',
    label: 'Скачать для Windows ARM64',
    note: 'Для устройств на ARM · EXE',
  },
}

function unsupported(note = 'Kraj пока недоступен на этом устройстве.') {
  return {
    unsupported: true,
    note,
    picker: 'Посмотреть сборки для компьютера',
  }
}

export function recommendBuild(browser, hints = {}) {
  const agent = browser.userAgent ?? ''
  const platform = hints.platform || browser.userAgentData?.platform || browser.platform || ''
  const descriptor = platform + ' ' + agent
  const touchMac = /^Mac/i.test(platform) && browser.maxTouchPoints > 1

  if (
    browser.userAgentData?.mobile ||
    touchMac ||
    /Android|iPhone|iPad|iPod|Windows Phone/i.test(descriptor)
  ) {
    return unsupported()
  }

  const architecture = hints.architecture?.toLowerCase()
  const isArm64 = architecture === 'arm64' || (architecture === 'arm' && hints.bitness === '64')
  const isX64 = architecture === 'x86_64' || (architecture === 'x86' && hints.bitness === '64')

  if (/Windows|^Win/i.test(descriptor)) {
    if (hints.bitness === '32' && !hints.wow64) {
      return unsupported('Kraj пока недоступен для 32-битной Windows.')
    }
    if (isArm64 || (!architecture && /\b(?:ARM64|AArch64)\b/i.test(agent))) {
      return builds.winArm
    }
    if (isX64) return builds.winX64
    return {
      note: 'У вас Windows. Выберите сборку x64 или ARM64.',
      picker: 'Выбрать сборку Windows',
    }
  }

  if (/^Mac|Macintosh/i.test(descriptor)) {
    if (isArm64) return builds.macArm
    if (architecture === 'x86' || isX64) {
      return unsupported('Kraj пока недоступен на Mac с Intel. Есть сборка для Apple Silicon.')
    }
    return {
      note: 'У вас macOS. Сборка доступна для компьютеров с Apple Silicon.',
      picker: 'Посмотреть сборку для Mac',
    }
  }

  if (/Linux|CrOS|Chrome\s?OS|FreeBSD|OpenBSD|NetBSD/i.test(descriptor)) {
    return unsupported('Kraj пока недоступен для вашей системы.')
  }

  return { note: 'Не удалось определить платформу. Выберите сборку вручную.' }
}

async function browserHints(browser) {
  try {
    return (
      (await browser.userAgentData?.getHighEntropyValues?.(['architecture', 'bitness', 'wow64'])) ??
      {}
    )
  } catch {
    return {}
  }
}

const button = typeof document === 'undefined' ? null : document.querySelector('#recommended')
if (button) {
  const thanksUrl = (id) => './thanks.html?build=' + id
  for (const link of document.querySelectorAll('[data-build]')) {
    link.href = thanksUrl(link.dataset.build)
    link.removeAttribute('download')
  }
  const label = button.querySelector('span')
  const icon = button.querySelector('svg')
  const note = document.querySelector('#recommendation-note')
  const update = (browser, hints) => {
    const recommendation = recommendBuild(browser, hints)
    note.textContent = recommendation.note
    button.parentElement.toggleAttribute('data-unsupported', Boolean(recommendation.unsupported))
    icon.toggleAttribute('hidden', !recommendation.file)
    if (recommendation.file) {
      button.href = thanksUrl(recommendation.id)
      label.textContent = recommendation.label
    } else {
      button.href = '#downloads'
      label.textContent = recommendation.picker ?? 'Посмотреть доступные сборки'
    }
  }

  update(navigator, {})
  void browserHints(navigator).then((hints) => update(navigator, hints))
}
