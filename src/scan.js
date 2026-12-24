// Document scanning, all in the browser. Nothing is saved until staff confirm the form.
async function toCanvas(file, max = 1600) {
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); return c
}

export async function readText(file, onProgress) {
  const { createWorker } = await import('tesseract.js')
  const w = await createWorker('eng', 1, { logger: m => m.status === 'recognizing text' && onProgress?.(Math.round(m.progress * 100)) })
  const c = await toCanvas(file, 1800)
  const { data } = await w.recognize(c); await w.terminate(); return data.text
}

export function parseMRZ(text) {
  const ls = text.toUpperCase().split('\n').map(l => l.replace(/\s/g, '')).filter(l => l.length >= 38 && l.includes('<'))
  const i = ls.findIndex(l => /^P.?<?[A-Z<]{3}/.test(l)); if (i < 0 || !ls[i + 1]) return null
  const l1 = ls[i].padEnd(44, '<'), l2 = ls[i + 1].padEnd(44, '<')
  const [sur, given = ''] = l1.slice(5).split('<<'), cl = s => s.replace(/</g, ' ').replace(/\s+/g, ' ').trim()
  const nat = l2.slice(10, 13).replace(/</g, '')
  return { doc_type: 'Passport', doc_number: l2.slice(0, 9).replace(/</g, ''), nationality: nat === 'NPL' ? 'Nepali' : nat, full_name: cl(given + ' ' + sur) }
}

export function parseText(text) {
  const mrz = parseMRZ(text); if (mrz) return mrz
  const out = {}, t = text.toUpperCase()
  if (/DRIVING|LICEN[CS]E/.test(t)) out.doc_type = 'Driving License'
  else if (/CITIZENSHIP/.test(t)) out.doc_type = 'Citizenship'
  else if (/NATIONAL\s+(IDENTITY|ID)|\bNID\b/.test(t)) out.doc_type = 'NID'
  const num = text.match(/\b\d{2}-\d{2}-\d{2}-\d{3,6}\b/) || text.match(/\b\d{2}-\d{2}-\d{5,8}\b/) || text.match(/\b\d{9,13}\b/)
  if (num) out.doc_number = num[0]
  const ph = text.match(/(?:\+?977[- ]?)?\b9[78]\d{8}\b/); if (ph) out.phone = ph[0].replace(/\D/g, '').slice(-10)
  const nm = text.match(/\bname\s*[:.\-]?\s*([A-Za-z][A-Za-z .]{2,40})/i); if (nm) out.full_name = nm[1].trim()
  return out
}
