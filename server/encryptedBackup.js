import crypto from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(crypto.scrypt);

export const encryptedBackupFormat = "azurekiln-ai-hub-encrypted-backup";
export const encryptedBackupVersion = 1;
export const fullBackupFormat = "azurekiln-ai-hub-full-backup";
export const fullBackupVersion = 1;

const scryptOptions = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export function validateBackupPassphrase(value) {
  const passphrase = String(value || "");
  if (passphrase.length < 12) throw new Error("备份密码至少需要 12 个字符");
  if (passphrase.length > 200) throw new Error("备份密码不能超过 200 个字符");
  return passphrase;
}

export async function encryptBackup(payload, value) {
  const passphrase = validateBackupPassphrase(value);
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = await deriveKey(passphrase, salt);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), "utf8");
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);

  return {
    format: encryptedBackupFormat,
    version: encryptedBackupVersion,
    cipher: "AES-256-GCM",
    kdf: "scrypt",
    kdfParams: { N: scryptOptions.N, r: scryptOptions.r, p: scryptOptions.p },
    salt: salt.toString("base64"),
    iv: iv.toString("base64"),
    authTag: cipher.getAuthTag().toString("base64"),
    ciphertext: ciphertext.toString("base64")
  };
}

export async function decryptBackup(envelope, value) {
  const passphrase = validateBackupPassphrase(value);
  validateEnvelope(envelope);

  try {
    const salt = decodeBase64(envelope.salt, 16, "salt");
    const iv = decodeBase64(envelope.iv, 12, "iv");
    const authTag = decodeBase64(envelope.authTag, 16, "authTag");
    const ciphertext = decodeBase64(envelope.ciphertext, null, "ciphertext");
    const key = await deriveKey(passphrase, salt);
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(authTag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
    return JSON.parse(plaintext);
  } catch {
    throw new Error("备份密码错误，或备份文件已损坏");
  }
}

function validateEnvelope(envelope) {
  if (!envelope || typeof envelope !== "object" || Array.isArray(envelope)) {
    throw new Error("加密备份文件格式无效");
  }
  if (envelope.format !== encryptedBackupFormat || envelope.version !== encryptedBackupVersion) {
    throw new Error("不是受支持的 AzureKiln 加密备份");
  }
  if (envelope.cipher !== "AES-256-GCM" || envelope.kdf !== "scrypt") {
    throw new Error("加密备份使用了不受支持的加密算法");
  }
}

function decodeBase64(value, expectedLength, field) {
  if (typeof value !== "string" || !value.length || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
    throw new Error(`${field} 格式无效`);
  }
  const buffer = Buffer.from(value, "base64");
  if (expectedLength && buffer.length !== expectedLength) throw new Error(`${field} 长度无效`);
  return buffer;
}

async function deriveKey(passphrase, salt) {
  return scrypt(passphrase, salt, 32, scryptOptions);
}
