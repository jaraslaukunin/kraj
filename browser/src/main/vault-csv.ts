import { loginFieldsSchema, type LoginFields } from '../shared/vault'
import { maxLogins } from '../shared/vault-limits'

export const maxPasswordCsvBytes = 16 * 1024 * 1024
const maxCsvColumns = 40
const maxCsvRows = maxLogins * 2

export class PasswordCsvError extends Error {
  constructor(readonly kind: 'size' | 'format') {
    super(
      kind === 'size'
        ? 'The password CSV is too large.'
        : 'Use a CSV file with url, username and password columns.',
    )
  }
}

function csvRows(text: string) {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  let closedQuote = false
  function saveField() {
    row.push(field)
    if (row.length > maxCsvColumns) throw new PasswordCsvError('size')
    field = ''
    closedQuote = false
  }
  function saveRow() {
    saveField()
    if (row.length !== 1 || row[0].trim()) {
      rows.push(row)
      if (rows.length > maxCsvRows + 1) throw new PasswordCsvError('size')
    }
    row = []
  }
  for (let cursor = 0; cursor < text.length; cursor++) {
    const character = text[cursor]
    if (inQuotes) {
      if (character !== '"') {
        field += character
      } else if (text[cursor + 1] === '"') {
        field += '"'
        cursor++
      } else {
        inQuotes = false
        closedQuote = true
      }
    } else if (character === ',') {
      saveField()
    } else if (character === '\n' || character === '\r') {
      if (character === '\r' && text[cursor + 1] === '\n') cursor++
      saveRow()
    } else if (closedQuote) {
      throw new PasswordCsvError('format')
    } else if (character === '"') {
      if (field) throw new PasswordCsvError('format')
      inQuotes = true
    } else {
      field += character
    }
  }
  if (inQuotes) throw new PasswordCsvError('format')
  if (field || row.length || closedQuote) saveRow()
  return rows
}

export function importPasswordCsv(text: string) {
  if (Buffer.byteLength(text) > maxPasswordCsvBytes) throw new PasswordCsvError('size')
  const [header, ...rows] = csvRows(text.replace(/^\uFEFF/, ''))
  const columns = header?.map((cell) => cell.trim().toLowerCase()) ?? []
  const url = columns.indexOf('url')
  const username = columns.indexOf('username')
  const password = columns.indexOf('password')
  if ([url, username, password].includes(-1) || new Set(columns).size !== columns.length)
    throw new PasswordCsvError('format')

  const logins: LoginFields[] = []
  let skipped = 0
  for (const row of rows) {
    if (row.length !== columns.length) {
      skipped++
      continue
    }
    const result = loginFieldsSchema.safeParse({
      url: row[url],
      username: row[username],
      password: row[password],
    })
    if (result.success) logins.push(result.data)
    else skipped++
  }
  return { logins, skipped }
}

export function exportPasswordCsv(logins: LoginFields[]) {
  const quote = (value: string) => '"' + value.replaceAll('"', '""') + '"'
  const rows = logins.map(({ url, username, password }) =>
    [url, username, password].map(quote).join(','),
  )
  return ['url,username,password', ...rows].join('\r\n') + '\r\n'
}
