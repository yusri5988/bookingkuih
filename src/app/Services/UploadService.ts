import type { UploadRepositoryContract } from '@/app/Repositories/UploadRepository'
import { ValidationException } from '@/app/Exceptions/ValidationException'

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024

const ALLOWED_TYPES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
}

export type UploadResult = { key: string; url: string }

export class UploadService {
  constructor(private uploadRepository: UploadRepositoryContract) {}

  async uploadImage(file: File, scope: 'merchant' | 'proofs', ownerKey: string): Promise<UploadResult> {
    const extension = ALLOWED_TYPES[file.type]
    if (!extension) {
      throw new ValidationException({ file: ['Only JPG, PNG or WebP images are allowed.'] })
    }
    if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
      throw new ValidationException({ file: ['Image must be between 1 byte and 5 MB.'] })
    }
    const safeOwner = ownerKey.replace(/[^a-zA-Z0-9_-]/g, '_') || 'public'
    const key = `${scope}/${safeOwner}/${crypto.randomUUID()}${extension}`
    await this.uploadRepository.put(key, await file.arrayBuffer(), file.type)
    return { key, url: `/api/uploads/${key}` }
  }

  async getImage(key: string): Promise<{ body: ArrayBuffer; contentType: string } | undefined> {
    return this.uploadRepository.get(key)
  }
}
