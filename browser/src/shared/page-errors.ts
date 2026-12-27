export function navigationError(code: number) {
  if (code <= -200 && code >= -219) return 'The site’s certificate could not be verified.'
  switch (code) {
    case -106:
      return 'No internet connection'
    case -105:
    case -137:
      return 'Site address could not be resolved'
    case -7:
    case -118:
      return 'The site took too long to respond'
    case -102:
      return 'The site refused the connection'
    case -130:
    case -111:
      return 'The proxy could not connect'
    default:
      return 'The page could not be loaded.'
  }
}
