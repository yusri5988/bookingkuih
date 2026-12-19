# Sistem SaaS Order Kuih

## 1. Konsep dan role pengguna

Sistem multi-tenant SaaS yang membolehkan setiap peniaga mempunyai kedai online sendiri untuk menerima tempahan kuih. Semua kedai diurus melalui satu platform, dengan data setiap peniaga diasingkan.

Contoh link kedai:
- `namasaas.com/kuihbyaisyah`
- `namasaas.com/dapurmama`
- `namasaas.com/kuihrayasedap`

Customer tidak perlu memuat turun aplikasi atau mendaftar akaun untuk membuat tempahan.

| Role | Fungsi |
|---|---|
| Admin Global | Mengurus keseluruhan platform SaaS |
| Admin Peniaga | Mengurus kedai, produk, tempahan dan jualan sendiri |
| Customer | Melihat produk, membuat tempahan dan menyemak status tempahan tanpa akaun |

## 2. Flow keseluruhan sistem

```mermaid
flowchart TD
    A[Admin Global] --> B[Admin Peniaga A]
    A --> C[Admin Peniaga B]
    A --> D[Admin Peniaga C]
    B --> E[Kedai Online A]
    C --> F[Kedai Online B]
    D --> G[Kedai Online C]
    E --> H[Customer buat order]
    F --> I[Customer buat order]
    G --> J[Customer buat order]
```

1. Admin Global mengurus akaun peniaga.
2. Peniaga menyediakan profil kedai, produk dan kempen jualan.
3. Sistem menyediakan link unik bagi setiap kedai.
4. Peniaga berkongsi link melalui WhatsApp, media sosial atau QR.
5. Customer membuka link kedai dan membuat tempahan.
6. Peniaga menerima tempahan, menyemak bayaran dan menyediakan produk.
7. Customer mengambil tempahan atau menerima penghantaran.
8. Peniaga menandakan tempahan selesai.

## 3. Admin Global

- Dashboard keseluruhan platform.
- Pengurusan akaun peniaga.
- Pengurusan pakej dan bayaran langganan.
- Mengaktifkan atau suspend kedai.
- Statistik jumlah peniaga.
- Statistik jumlah transaksi.
- Pengurusan announcement.
- Pengurusan kod promosi langganan.
- Customer support.

## 4. Admin Peniaga

### 4.1 Pengurusan kedai

- Nama kedai.
- Logo dan banner.
- Link unik kedai.
- Nombor WhatsApp.
- Alamat kedai.
- Maklumat akaun bank.
- Tarikh tutup tempahan.
- Buka atau tutup tempahan secara manual.

### 4.2 Pengurusan produk

- Nama kuih.
- Gambar produk.
- Penerangan produk.
- Kategori.
- Harga.
- Bilangan biji setiap balang.
- Kuantiti maksimum tempahan.
- Status ketersediaan.
- Variasi saiz atau pembungkusan.
- Harga promosi.

### 4.3 Pengurusan order

- Senarai tempahan.
- Semak bayaran.
- Kemaskini status tempahan.
- Tambah order secara manual (contohnya order melalui WhatsApp).
- Carian customer.
- Cetak invois dan resit.
- Export Excel.
- Hubungi customer melalui WhatsApp.

### 4.4 Pengurusan pickup dan penghantaran

- Self pickup.
- COD.
- Pos atau courier.
- Caj penghantaran.
- Tarikh pickup.
- Slot masa pickup.
- Kawasan penghantaran.

## 5. Storefront dan flow customer

### 5.1 Paparan kedai

Customer boleh melihat:

- Nama kedai, logo dan banner.
- Nama kempen jualan, contohnya Tempahan Kuih Raya 2027.
- Status tempahan dibuka atau ditutup.
- Senarai kategori dan produk.
- Gambar, harga, penerangan dan bilangan biji setiap balang.
- Ketersediaan produk.
- Pilihan kuantiti dan troli.

Contoh paparan produk:

| Produk | Kandungan | Harga |
|---|---|---:|
| Tart Nenas | 50 biji / balang | RM28.00 |
| Almond London | 40 biji / balang | RM30.00 |
| Kuih Semperit | 50 biji / balang | RM25.00 |

### 5.2 Flow tempahan

1. Customer membuka link kedai.
2. Memilih kuih dan kuantiti.
3. Memasukkan produk ke dalam cart.
4. Mengisi nama dan nombor telefon.
5. Memilih kaedah penerimaan.
6. Mengisi alamat penghantaran atau memilih tarikh dan slot pickup, jika berkaitan.
7. Memilih kaedah pembayaran.
8. Menyemak jumlah bayaran dan mengesahkan order.
9. Menerima nombor order dan link tracking.
10. Menyemak status bayaran dan tempahan melalui link tracking tanpa perlu login.

```mermaid
flowchart TD
    A[Buka link kedai] --> B[Pilih produk dan kuantiti]
    B --> C[Cart]
    C --> D[Maklumat customer]
    D --> E[Pilih pickup atau penghantaran]
    E --> F[Pilih pembayaran]
    F --> G[Confirm order]
    G --> H[Nombor order dan link tracking]
```

## 6. Status order

Status bayaran dan status tempahan diasingkan supaya peniaga dapat mengurus kedua-duanya secara berasingan.

| Status bayaran | Status tempahan |
|---|---|
| Belum bayar | Order diterima |
| Deposit dibayar | Order disahkan |
| Menunggu semakan | Dalam penyediaan |
| Bayaran penuh | Sedia untuk pickup |
| Refund | Dalam penghantaran |
| — | Selesai |
| — | Dibatalkan |

Contoh: order boleh berstatus Dalam penyediaan walaupun customer baru membayar deposit.

## 7. Pengurusan pembayaran

Peniaga boleh memilih kaedah pembayaran yang ingin ditawarkan:

- Manual bank transfer.
- DuitNow QR.
- Payment gateway.
- Bayaran semasa pickup.
- Bayaran deposit.
- Bayaran penuh.

Untuk pembayaran manual, customer boleh menghantar bukti pembayaran dan peniaga menyemaknya sebelum mengesahkan status bayaran.

Duit customer terus masuk ke akaun peniaga. Platform SaaS tidak perlu memegang duit hasil jualan peniaga.

## 8. Production Planner

Production Planner membantu peniaga mengira jumlah kuih yang perlu disediakan berdasarkan tempahan customer.

### 8.1 Ringkasan pengeluaran

| Produk | Tempahan (balang) | Dah siap | Baki belum siap |
|---|---:|---:|---:|
| Tart Nenas | 250 | 150 | 100 |
| Almond London | 180 | 60 | 120 |
| Semperit | 120 | 90 | 30 |
| Bangkit Cheese | 100 | 20 | 80 |
| Jumlah | 650 | 320 | 330 |

### 8.2 Flow pengeluaran

1. Sistem mengumpulkan kuantiti produk daripada order yang layak untuk diproses.
2. Peniaga menyemak jumlah tempahan bagi setiap produk.
3. Peniaga mengemaskini jumlah balang yang telah siap.
4. Sistem mengira baki balang yang perlu disediakan.
5. Peniaga menyediakan order customer berdasarkan tarikh pickup atau penghantaran.

### 8.3 Kawalan kapasiti

- Peniaga menetapkan kapasiti maksimum bagi setiap produk.
- Sistem menunjukkan jumlah tempahan dan baki kapasiti.
- Apabila kapasiti penuh, sistem menutup tempahan produk berkenaan secara automatik.
- Peniaga boleh mengubah kapasiti atau membuka semula tempahan apabila perlu.

Contoh: jika kapasiti Tart Nenas ialah 500 balang, produk berhenti menerima tempahan baru apabila kapasiti itu dicapai.

## 9. Dashboard peniaga

### 9.1 Ringkasan jualan

Contoh dashboard musim Raya 2027:

| Metrik | Nilai |
|---|---:|
| Jumlah jualan | RM18,450 |
| Jumlah order | 185 |
| Bayaran diterima | RM15,200 |
| Baki bayaran | RM3,250 |

### 9.2 Produk paling laris

| Produk | Kuantiti balang ditempah |
|---|---:|
| Tart Nenas | 250 |
| Almond London | 180 |
| Semperit | 120 |
| Bangkit | 100 |

Dashboard membantu peniaga melihat prestasi jualan, jumlah tempahan, bayaran diterima, baki belum dibayar dan produk paling laris.

## 10. Pengurusan musim jualan (Sales Campaign)

Sistem tidak terhad kepada Hari Raya sahaja. Peniaga boleh mencipta kempen jualan berasingan seperti:

- Hari Raya Aidilfitri 2027.
- Hari Raya Aidiladha 2027.
- Chinese New Year 2028.
- Tempahan kuih harian.
- Tempahan doorgift.
- Tempahan kenduri.

Setiap kempen mempunyai:

- Nama kempen.
- Produk yang ditawarkan.
- Harga produk.
- Kapasiti tempahan.
- Tarikh mula tempahan.
- Tarikh tutup tempahan.

Peniaga boleh mengurus tempahan dan prestasi jualan mengikut kempen.

## 11. MVP versi pertama

Fokus awal kepada sembilan modul berikut:

1. Authentication dan pengurusan peniaga.
2. Langganan SaaS.
3. Pengurusan kedai.
4. Pengurusan produk.
5. Pengurusan kempen.
6. Storefront customer.
7. Pengurusan order dan bayaran.
8. Production Planner.
9. Pickup dan penghantaran.

## Kesimpulan

Sistem ini bukan sekadar website e-commerce. Fokus utama adalah menyelesaikan masalah sebenar peniaga kuih:

- Terlebih menerima tempahan melebihi kapasiti pengeluaran.
- Kesukaran mengira jumlah kuih yang perlu dibuat.
- Rekod tempahan dan bayaran yang bersepah.
- Kesukaran mengurus baki bayaran customer.
- Kesukaran menyusun pickup dan penghantaran.
- Keperluan mempunyai link kedai sendiri yang memudahkan customer membuat tempahan.

Dokumen ini memfokuskan konsep, modul dan flow sistem tanpa menentukan technology stack.
