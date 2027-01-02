import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

const SHARED_INBOX_CREDENTIAL_ENCRYPTION_KEY_VERSION = 1;
const GCM_IV_BYTE_LENGTH = 12;
const GCM_AUTH_TAG_BYTE_LENGTH = 16;

@Injectable()
export class SharedInboxCredentialCryptoService {
  constructor(private readonly configService: ConfigService) {}

  encrypt(
    plaintext: string,
    sharedInboxId: number,
  ): { ciphertext: string; encryptionKeyVersion: number } {
    const key = this.encryptionKey();
    const iv = randomBytes(GCM_IV_BYTE_LENGTH);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(this.additionalAuthenticatedData(sharedInboxId));
    const encrypted = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();
    const ciphertext = Buffer.concat([iv, authTag, encrypted]).toString(
      'base64',
    );
    return {
      ciphertext,
      encryptionKeyVersion: SHARED_INBOX_CREDENTIAL_ENCRYPTION_KEY_VERSION,
    };
  }

  decrypt(ciphertext: string, sharedInboxId: number): string {
    const key = this.encryptionKey();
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
    decipher.setAAD(this.additionalAuthenticatedData(sharedInboxId));
    decipher.setAuthTag(authTag);
    return Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]).toString('utf8');
  }

  private encryptionKey(): Buffer {
    const keyMaterial = this.configService.getOrThrow<string>(
      'SHARED_INBOX_ENCRYPTION_KEY',
    );
    const key = Buffer.from(keyMaterial, 'base64');
    if (key.length !== 32) {
      throw new Error(
        'SHARED_INBOX_ENCRYPTION_KEY must be 32 bytes, base64-encoded',
      );
    }
    return key;
  }

  private additionalAuthenticatedData(sharedInboxId: number): Buffer {
    return Buffer.from(String(sharedInboxId), 'utf8');
  }
}
