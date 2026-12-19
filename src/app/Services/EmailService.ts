import type { AppEnv } from '@/app/Env'
import { emailConfig } from '@/config/app'

type EmailBinding = AppEnv['Bindings']['EMAIL']

export class EmailService {
  constructor(private binding: EmailBinding) {}

  async sendPasswordResetEmail(to: string, resetUrl: string): Promise<void> {
    const safeUrl = this.escapeHtml(resetUrl)
    await this.binding.send({
      to,
      from: emailConfig.passwordResetFrom,
      subject: 'Tetapkan semula kata laluan BookingKuih',
      text: [
        'Kami menerima permintaan untuk menetapkan semula kata laluan BookingKuih anda.',
        `Gunakan pautan ini dalam masa 30 minit: ${resetUrl}`,
        'Jika anda tidak membuat permintaan ini, abaikan e-mel ini.',
      ].join('\n\n'),
      html: [
        '<!doctype html>',
        '<html lang="ms"><body style="margin:0;padding:32px;background:#f6f5ef;font-family:Arial,sans-serif;color:#26332a">',
        '<main style="max-width:520px;margin:0 auto;padding:28px;background:#fff;border-radius:16px">',
        '<h1 style="font-size:22px">Tetapkan semula kata laluan</h1>',
        '<p>Kami menerima permintaan untuk menetapkan semula kata laluan BookingKuih anda.</p>',
        `<p><a href="${safeUrl}" style="display:inline-block;padding:12px 18px;background:#315c43;color:#fff;text-decoration:none;border-radius:8px">Tetapkan kata laluan baharu</a></p>`,
        '<p>Pautan ini sah selama 30 minit dan hanya boleh digunakan sekali.</p>',
        '<p>Jika anda tidak membuat permintaan ini, abaikan e-mel ini.</p>',
        '</main></body></html>',
      ].join(''),
    })
  }

  private escapeHtml(value: string): string {
    return value
      .replaceAll('&', '&amp;')
      .replaceAll('"', '&quot;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
  }
}
