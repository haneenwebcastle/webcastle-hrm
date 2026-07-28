import type { StateStorage } from "zustand/middleware"

// Obfuscates what sits in localStorage (hides plaintext values from casual
// inspection, browser extensions that don't execute page JS, screenshots of
// devtools, etc.) — this is NOT a security boundary. The key is derived from
// a passphrase that ships in this file's own JS bundle, so any code that can
// already run on this origin can derive the same key and decrypt; it can't
// protect against an attacker capable of executing JS on the page (XSS),
// which is an inherent limitation of any client-side "encryption" of local
// data, not a bug in this implementation.
const PASSPHRASE = "webcastle-hrm-client-storage-v1"

let cachedKeyPromise: Promise<CryptoKey> | null = null

function getKey(): Promise<CryptoKey> {
  cachedKeyPromise ??= (async () => {
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(PASSPHRASE)
    )
    return crypto.subtle.importKey("raw", digest, "AES-GCM", false, [
      "encrypt",
      "decrypt",
    ])
  })()
  return cachedKeyPromise
}

function bufferToBase64(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  let binary = ""
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

async function encrypt(plaintext: string): Promise<string> {
  const key = await getKey()
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(plaintext)
  )
  return JSON.stringify({
    iv: bufferToBase64(iv),
    data: bufferToBase64(ciphertext),
  })
}

async function decrypt(payload: string): Promise<string | null> {
  try {
    const { iv, data } = JSON.parse(payload) as { iv: string; data: string }
    const key = await getKey()
    const plainBuffer = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: base64ToBytes(iv) },
      key,
      base64ToBytes(data)
    )
    return new TextDecoder().decode(plainBuffer)
  } catch {
    // Malformed/foreign/corrupted value — treat as absent rather than throw,
    // so a bad localStorage entry can't break the store's hydration.
    return null
  }
}

/**
 * A Zustand `persist` `storage` implementation that AES-GCM encrypts values
 * before writing them to `localStorage`, and decrypts on read. See the
 * `PASSPHRASE` comment above for what this does and doesn't protect against.
 */
export const encryptedLocalStorage: StateStorage = {
  getItem: async (name) => {
    if (typeof window === "undefined") return null
    const raw = window.localStorage.getItem(name)
    if (!raw) return null
    return decrypt(raw)
  },
  setItem: async (name, value) => {
    if (typeof window === "undefined") return
    window.localStorage.setItem(name, await encrypt(value))
  },
  removeItem: async (name) => {
    if (typeof window === "undefined") return
    window.localStorage.removeItem(name)
  },
}
