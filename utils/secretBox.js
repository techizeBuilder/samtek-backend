// Feature 66 (15 Dec 2026): a reversible box for integration secrets kept in the database (the ERP's Google Ads key).
// AES-256-GCM. The key comes from INTEGRATION_SECRET, else JWT_SECRET: if that ever changes, a saved value can't be
// opened any more and has to be pasted again (open() says so).
import crypto from 'crypto';

const keyOf = () => crypto.createHash('sha256').update(String(process.env.INTEGRATION_SECRET || process.env.JWT_SECRET || 'samtek-integration-secret')).digest();

export class SecretBoxError extends Error {}

/** text → "v1:<iv>:<tag>:<data>" (base64). */
export function seal(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyOf(), iv);
  const data = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), data.toString('base64')].join(':');
}

/** The sealed text back; throws SecretBoxError when it can't be opened (another server secret, or damaged). */
export function open(sealed) {
  try {
    const [v, iv, tag, data] = String(sealed || '').split(':');
    if (v !== 'v1' || !iv || !tag || !data) throw new Error('not sealed');
    const decipher = crypto.createDecipheriv('aes-256-gcm', keyOf(), Buffer.from(iv, 'base64'));
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
  } catch {
    throw new SecretBoxError('The saved key can\'t be read any more (the server\'s secret changed): paste the key again.');
  }
}
