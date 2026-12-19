/**
 * R2 object storage access for user uploads (product/shop images, payment proofs).
 * The bucket itself stays private — files are served through GET /api/uploads/<key>.
 */
export interface UploadRepositoryContract {
  put(key: string, data: ArrayBuffer, contentType: string): Promise<void>
  get(key: string): Promise<{ body: ArrayBuffer; contentType: string } | undefined>
}

export class UploadRepository implements UploadRepositoryContract {
  constructor(private bucket: R2Bucket) {}

  async put(key: string, data: ArrayBuffer, contentType: string): Promise<void> {
    await this.bucket.put(key, data, { httpMetadata: { contentType } })
  }

  async get(key: string): Promise<{ body: ArrayBuffer; contentType: string } | undefined> {
    const object = await this.bucket.get(key)
    if (!object) return undefined
    return {
      body: await object.arrayBuffer(),
      contentType: object.httpMetadata?.contentType ?? 'application/octet-stream',
    }
  }
}
