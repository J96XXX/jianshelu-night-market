import {unpackBytes} from './bytes.js'
import {COLORMAPS} from './kenneyData.js'
export {COLORMAPS,WEAPON_GLBS,VEHICLE_GLBS,VEHICLE_FINISH} from './kenneyData.js'

const _enc = new TextEncoder(), _dec = new TextDecoder()
export function unpackKenneyGLB(b64, kit) {
  const raw = unpackBytes(b64)
  const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength)
  const jLen = dv.getUint32(12, true)
  const gltf = JSON.parse(_dec.decode(raw.subarray(20, 20 + jLen)))
  const uri = COLORMAPS[kit]
  if (gltf.images && uri) for (const img of gltf.images) if (img.uri && !img.uri.startsWith('data:')) img.uri = uri
  const jBytes = _enc.encode(JSON.stringify(gltf))
  const pad = (4 - (jBytes.length % 4)) % 4
  const padded = jBytes.length + pad
  const rest = raw.subarray(20 + jLen)
  const out = new Uint8Array(20 + padded + rest.length)
  out.set(raw.subarray(0, 12), 0)
  const odv = new DataView(out.buffer)
  odv.setUint32(8, out.length, true)
  odv.setUint32(12, padded, true)
  odv.setUint32(16, 0x4E4F534A, true)
  out.set(jBytes, 20)
  for (let i = 0; i < pad; i++) out[20 + jBytes.length + i] = 0x20
  out.set(rest, 20 + padded)
  return out.buffer
}
