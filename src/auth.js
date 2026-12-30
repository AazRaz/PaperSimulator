// Accounts. The browser turns the password into a key with 600,000 rounds of PBKDF2 before sending it,
// so the server never sees the password. The server salts and hashes that key again before storing it.
const enc = new TextEncoder(), hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
export const random = n => hex(crypto.getRandomValues(new Uint8Array(n)));
export const sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
export async function hash(secret, salt) { const k = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveBits']); return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 1000 }, k, 256)); }
export const same = (a, b) => { if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; };
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const recovery = () => { const b = crypto.getRandomValues(new Uint8Array(64)); let s = ''; for (const x of b) { if (x < 248 && s.length < 20) s += ABC[x % 31]; } return s.match(/.{5}/g).join('-'); };
export const cookie = (v, age, secure) => `sim=${v}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure ? '; Secure' : ''}`;
export const NAME = /^[a-z0-9_]{3,20}$/, KEY = /^[0-9a-f]{64}$/;
