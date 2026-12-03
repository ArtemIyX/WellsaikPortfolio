const reservedDomain =
  /(?:^|\.)(?:example\.(?:com|org|net)|example|test|invalid|localhost|local|home\.arpa)$/u
const localV4 =
  /^(?:0|10|127)\.|^(?:100\.(?:6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])|169\.254|172\.(?:1[6-9]|2[0-9]|3[01])|192\.(?:0\.2|168)|198\.(?:18|19|51\.100)|203\.0\.113)\./u
const reservedV6 = /^\[(?:::|f[cd]|fe[89ab]|ff|2001:db8:)/u

export function isProductionOrigin(origin: string) {
  const url = new URL(origin)
  const host = url.hostname.toLowerCase().replace(/\.$/u, '')
  if (url.protocol !== 'https:' || reservedDomain.test(host)) return false
  if (host.startsWith('[')) return !reservedV6.test(host)

  if (!host.includes('.')) return false
  if (/^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/u.test(host)) {
    const first = Number(host.split('.')[0])
    return first < 224 && !localV4.test(host)
  }
  return true
}
