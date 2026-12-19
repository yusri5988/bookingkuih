export class ProductChangedError extends Error {
  constructor(public productName: string) {
    super(`Maklumat produk ${productName} telah berubah. Sila muat semula halaman.`)
    this.name = 'ProductChangedError'
  }
}
