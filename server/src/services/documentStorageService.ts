import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';

const STORAGE_ROOT = path.resolve(process.cwd(), 'storage', 'encrypted_docs');

function getEncryptionKey(): Buffer {
  const raw = (process.env.DOCUMENT_ENCRYPTION_KEY || process.env.JWT_SECRET || 'electropathy_dev_doc_key').trim();
  return crypto.createHash('sha256').update(raw).digest(); // 32 bytes for AES-256
}

export class DocumentStorageService {
  async ensureStorageDir(): Promise<void> {
    await fs.mkdir(STORAGE_ROOT, { recursive: true });
  }

  /**
   * Encrypts uploaded file buffer with AES-256-GCM and stores outside webroot.
   */
  async saveEncryptedFile(buffer: Buffer, originalName: string): Promise<{
    fileKey: string;
    fileName: string;
    checksum: string;
    encryptionIv: string;
    fileSize: number;
  }> {
    await this.ensureStorageDir();

    const safeBase = path
      .basename(originalName)
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 120);
    const fileKey = `${Date.now()}-${crypto.randomUUID()}-${safeBase}.enc`;
    const filePath = path.join(STORAGE_ROOT, fileKey);

    const checksum = crypto.createHash('sha256').update(buffer).digest('hex');
    const iv = crypto.randomBytes(12);
    const key = getEncryptionKey();

    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]);
    const authTag = cipher.getAuthTag();

    // Store authTag (16 bytes) + ciphertext
    const payload = Buffer.concat([authTag, encrypted]);
    await fs.writeFile(filePath, payload);

    return {
      fileKey,
      fileName: safeBase,
      checksum,
      encryptionIv: iv.toString('hex'),
      fileSize: buffer.length,
    };
  }

  /**
   * Decrypts stored clinical document buffer for authorized Doctor streaming.
   */
  async readDecryptedFile(fileKey: string, encryptionIvHex: string): Promise<Buffer> {
    const safeKey = path.basename(fileKey);
    const filePath = path.join(STORAGE_ROOT, safeKey);
    const payload = await fs.readFile(filePath);

    if (payload.length < 16) {
      throw new Error('Corrupted encrypted document payload.');
    }

    const authTag = payload.subarray(0, 16);
    const ciphertext = payload.subarray(16);
    const iv = Buffer.from(encryptionIvHex, 'hex');
    const key = getEncryptionKey();

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);

    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  }
}

export const documentStorageService = new DocumentStorageService();
