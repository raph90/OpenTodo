/** A typed signed amount ("+14", "-2.5", "1,200"); null when it is not a number. */
export function readSigned(text: string): number | null {
  const s = text.trim().replace(/[−–]/, '-').replace(/^\+/, '').replace(/(\d),(\d{3})(?!\d)/g, '$1$2').replace(',', '.')
  if (!/^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(s)) return null
  return Number(s)
}
