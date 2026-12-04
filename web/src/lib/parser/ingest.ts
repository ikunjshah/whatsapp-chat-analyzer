import { unzipSync } from 'fflate'

/**
 * Turns whatever the user dropped (a .txt export, a .zip export "with media",
 * or a zip shared straight from WhatsApp) into the chat text.
 */
export function decodeExport(bytes: Uint8Array, fileName = ''): { text: string; source: string } {
  const isZip = bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04
  if (isZip) {
    // Only decompress text files; media inside "with media" exports can be hundreds of MB.
    const files = unzipSync(bytes, { filter: (f) => /\.txt$/i.test(f.name) && !f.name.startsWith('__MACOSX') })
    const names = Object.keys(files)
    if (names.length === 0) throw new Error('This zip has no chat text file inside. Export the chat again from WhatsApp and choose "Without media" or "Attach media".')
    const pick = names.find((n) => /(^|\/)_chat\.txt$/i.test(n)) ?? names.sort((a, b) => files[b].length - files[a].length)[0]
    return { text: decodeText(files[pick]), source: pick }
  }
  return { text: decodeText(bytes), source: fileName }
}

function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2))
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2))
  const text = new TextDecoder('utf-8').decode(bytes)
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}
