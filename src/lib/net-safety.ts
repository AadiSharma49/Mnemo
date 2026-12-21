/** Addresses a server must never be tricked into calling (loopback, private networks, cloud metadata). */

/** Turns "::ffff:7f00:1" or "::ffff:127.0.0.1" into "127.0.0.1"; other input is returned unchanged. */
function unmapIPv4(ip: string): string {
  const m = /^::ffff:(?:(\d+\.\d+\.\d+\.\d+)|([0-9a-f]{1,4}):([0-9a-f]{1,4}))$/.exec(ip)
  if (!m) return ip
  if (m[1]) return m[1]
  const hi = parseInt(m[2], 16)
  const lo = parseInt(m[3], 16)
  return `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`
}

export function isPrivateAddress(ip: string): boolean {
  const v = unmapIPv4(ip.toLowerCase().replace(/^\[|\]$/g, ""))
  if (v.includes(":")) {
    // IPv6: loopback, unspecified, link-local (fe80::/10), unique-local (fc00::/7), multicast (ff00::/8)
    return v === "::1" || v === "::" || /^fe[89ab]/.test(v) || /^f[cd]/.test(v) || v.startsWith("ff")
  }
  const parts = v.split(".").map(Number)
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true // not a clean address: refuse
  const [a, b] = parts
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  )
}
