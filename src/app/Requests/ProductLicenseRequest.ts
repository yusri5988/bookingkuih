import { z } from 'zod'
import { requestValidator } from '@/app/Requests/RequestValidator'

export const registerWithLicenseRequest = requestValidator(
  'json',
  z.object({
    code: z
      .string()
      .trim()
      .min(3, 'Kod lesen diperlukan.')
      .max(128, 'Kod lesen terlalu panjang.'),
    name: z
      .string()
      .trim()
      .min(1, 'Nama penuh diperlukan.')
      .max(100, 'Nama penuh terlalu panjang.'),
    email: z.string().trim().email('Masukkan alamat e-mel yang sah.'),
    password: z.string().min(6, 'Kata laluan mesti sekurang-kurangnya 6 aksara.'),
  }),
)
