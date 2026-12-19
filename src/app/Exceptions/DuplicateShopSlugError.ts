export class DuplicateShopSlugError extends Error {
  constructor() {
    super('A shop with this link (slug) already exists.')
    this.name = 'DuplicateShopSlugError'
  }
}
