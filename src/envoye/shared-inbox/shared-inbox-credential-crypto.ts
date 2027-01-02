import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';
import { SHARED_INBOX_CREDENTIAL_ENCRYPTION_KEY_VERSION } from '@/envoye/shared-inbox/shared-inbox-connect.constants';

const GCM_IV_BYTE_LENGTH = 12;
const GCM_AUTH_TAG_BYTE_LENGTH = 16;

function encryptionKeyFromEnv(keyMaterial: string): Buffer {
  const key = Buffer.from(keyMaterial, 'base64');
  if (key.length !== 32) {
    throw new Error(
      'SHARED_INBOX_ENCRYPTION_KEY must be 32 bytes, base64-encoded',
    );
  }
  return key;
}

function additionalAuthenticatedData(sharedInboxId: number): Buffer {
  return Buffer.from(String(sharedInboxId), 'utf8');
}

export function encryptSharedInboxSecret(
  plaintext: string,
  sharedInboxId: number,
  encryptionKeyMaterial: string,
): { ciphertext: string; encryptionKeyVersion: number } {
  const key = encryptionKeyFromEnv(encryptionKeyMaterial);
  const iv = randomBytes(GCM_IV_BYTE_LENGTH);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(additionalAuthenticatedData(sharedInboxId));
  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  const ciphertext = Buffer.concat([iv, authTag, encrypted]).toString('base64');
  return {
    ciphertext,
    encryptionKeyVersion: SHARED_INBOX_CREDENTIAL_ENCRYPTION_KEY_VERSION,
  };
}

export function decryptSharedInboxSecret(
  ciphertext: string,
  sharedInboxId: number,
  encryptionKeyMaterial: string,
): string {
  const key = encryptionKeyFromEnv(encryptionKeyMaterial);
  const payload = Buffer.from(ciphertext, 'base64');
  const iv = payload.subarray(0, GCM_IV_BYTE_LENGTH);
  const authTag = payload.subarray(
    GCM_IV_BYTE_LENGTH,
    GCM_IV_BYTE_LENGTH + GCM_AUTH_TAG_BYTE_LENGTH,
  );
  const encrypted = payload.subarray(
    GCM_IV_BYTE_LENGTH + GCM_AUTH_TAG_BYTE_LENGTH,
  );
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(additionalAuthenticatedData(sharedInboxId));
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString(
    'utf8',
  );
}
