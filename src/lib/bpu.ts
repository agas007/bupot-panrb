import { formatDateOnly, getDatePartsInTimezone } from "./pph21.ts";
import { normalizeRecipientName } from "./excel.ts";

export const BPU_ACCOUNT_CODES = ["411122", "411124", "411128"] as const;
export type BpuAccountCode = typeof BPU_ACCOUNT_CODES[number];

export const BPU_ACCOUNT_LABELS: Record<BpuAccountCode, string> = {
  "411122": "PPh Pasal 22",
  "411124": "PPh Pasal 23",
  "411128": "PPh Final Pasal 4 ayat 2",
};

export const BPU_DEFAULT_TIN = "0001861061012000";
export const BPU_DEFAULT_ID_TKU = "0001861061012000000000";

export const BPU_TAX_CERTIFICATES = [
  { code: "N/A", label: "Tanpa Fasilitas" },
  { code: "TaxExAr22", label: "Surat Keterangan Bebas (SKB) Pemotongan PPh Pasal 22" },
  { code: "TaxExAr23", label: "Surat Keterangan Bebas (SKB) Pemotongan PPh Pasal 23" },
  { code: "TaxExIntDep", label: "Surat Keterangan Bebas (SKB) Pemotongan PPh atas Bunga Deposito/Tabungan" },
  { code: "TaxExIntPhtb", label: "Surat Keterangan Bebas (SKB) Pemotongan PPh atas Pengalihan Hak Tanah/Bangunan" },
  { code: "DTP", label: "PPh Ditanggung Pemerintah (DTP)" },
  { code: "PP23", label: "Surat Keterangan PP 23/2018" },
  { code: "ETC", label: "Fasilitas Lainnya" },
] as const;

export const BPU_GOV_TREASURER_OPTS = [
  { code: "Direct", label: "Pembayaran Langsung (LS / SP2D)" },
  { code: "Imprest", label: "Uang Persediaan (UP)" },
  { code: "N/A", label: "N/A" },
] as const;

export const BPU_DOCUMENTS = [
  { code: "PaymentProof", label: "Bukti Pembayaran (PaymentProof)" },
  { code: "CommercialInvoice", label: "Surat Tagihan (CommercialInvoice)" },
  { code: "TaxInvoice", label: "Faktur Pajak (TaxInvoice)" },
  { code: "Contract", label: "Kontrak (Contract)" },
  { code: "StatementLetter", label: "Surat Pernyataan (StatementLetter)" },
  { code: "Announcement", label: "Pengumuman (Announcement)" },
  { code: "CurrentAccount", label: "Jasa Giro (CurrentAccount)" },
  { code: "Decree", label: "Decree (Decree)" },
  { code: "DeedOfEngagement", label: "Akta Perjanjian (DeedOfEngagement)" },
  { code: "DeedOfGeneral", label: "Akta RUPS (DeedOfGeneral)" },
  { code: "Other", label: "Lainnya (Other)" },
  { code: "OtherFacilityDoc", label: "Dokumen Fasilitas Lainnya (OtherFacilityDoc)" },
  { code: "TaxRegulationDoc", label: "Dokumen Perpajakan (TaxRegulationDoc)" },
  { code: "TradeConfirmation", label: "Trade Confirmation (TradeConfirmation)" },
] as const;

export type BpuTaxObjectItem = {
  code: string;
  label: string;
  rate: number;
  accountCode: BpuAccountCode;
};

// Official DJP Coretax BPPU REF table (prioritizing common government treasurer codes first per account).
export const BPU_TAX_OBJECTS: readonly BpuTaxObjectItem[] = [
  // PPh Pasal 22 (411122)
  { code: "22-910-01", label: "Pemungutan oleh Bendaharawan", rate: 1.5, accountCode: "411122" },
  { code: "22-900-01", label: "Pembayaran atas Pembelian Barang/Bahan oleh BUMN/Badan Usaha Tertentu", rate: 1.5, accountCode: "411122" },
  { code: "22-101-01", label: "Penjualan Barang/Jasa/Sewa melalui SIPP Pihak Lain (Tidak Final)", rate: 0.5, accountCode: "411122" },
  { code: "22-101-02", label: "Penjualan Barang/Jasa/Sewa melalui SIPP Pihak Lain (Final)", rate: 0.5, accountCode: "411122" },
  { code: "22-102-01", label: "Penjualan Barang/Jasa/Sewa melalui PMSE (Tidak Final)", rate: 0.5, accountCode: "411122" },
  { code: "22-102-02", label: "Penjualan Barang/Jasa/Sewa melalui PMSE (Final)", rate: 0.5, accountCode: "411122" },
  { code: "22-100-07", label: "Penjualan Hasil Produksi Industri Semen kepada Distributor DN", rate: 0.25, accountCode: "411122" },
  { code: "22-100-08", label: "Penjualan Hasil Produksi Industri Baja kepada Distributor DN", rate: 0.3, accountCode: "411122" },
  { code: "22-100-09", label: "Penjualan Hasil Produksi Industri Otomotif kepada Distributor DN", rate: 0.45, accountCode: "411122" },
  { code: "22-100-10", label: "Penjualan Hasil Produksi Industri Farmasi kepada Distributor DN", rate: 0.3, accountCode: "411122" },
  { code: "22-100-11", label: "Penjualan Hasil Produksi Industri Kertas kepada Distributor DN", rate: 0.1, accountCode: "411122" },
  { code: "22-100-12", label: "Penjualan Kendaraan Bermotor DN oleh ATPM/APM/Importir Umum", rate: 0.45, accountCode: "411122" },
  { code: "22-100-13", label: "Pembelian Komoditas Tambang Batubara/Mineral dari Pemegang IUP", rate: 1.5, accountCode: "411122" },
  { code: "22-100-14", label: "Penjualan Emas Batangan di Dalam Negeri oleh Badan Usaha", rate: 0.45, accountCode: "411122" },
  { code: "22-100-15", label: "Pembelian Bahan Hasil Kehutanan Belum Manufaktur", rate: 0.25, accountCode: "411122" },
  { code: "22-100-16", label: "Pembelian Bahan Hasil Perkebunan Belum Manufaktur", rate: 0.25, accountCode: "411122" },
  { code: "22-100-17", label: "Pembelian Bahan Hasil Pertanian Belum Manufaktur", rate: 0.25, accountCode: "411122" },
  { code: "22-100-18", label: "Pembelian Bahan Hasil Peternakan Belum Manufaktur", rate: 0.25, accountCode: "411122" },
  { code: "22-100-19", label: "Pembelian Bahan Hasil Perikanan Belum Manufaktur", rate: 0.25, accountCode: "411122" },
  { code: "22-100-20", label: "Penjualan BBM oleh Pertamina selain SPBU/Agen/Penyalur (Tidak Final)", rate: 0.3, accountCode: "411122" },
  { code: "22-100-21", label: "Penjualan BBM oleh Selain Pertamina selain SPBU/Agen (Tidak Final)", rate: 0.3, accountCode: "411122" },
  { code: "22-100-22", label: "Penjualan Pelumas oleh Importir/Produsen", rate: 0.3, accountCode: "411122" },
  { code: "22-100-23", label: "Penjualan Pulsa dan Kartu Perdana oleh Distribusi Tingkat Kedua", rate: 0.5, accountCode: "411122" },
  { code: "22-100-24", label: "Penjualan BBG selain SPBU/Agen/Penyalur (Tidak Final)", rate: 0.3, accountCode: "411122" },
  { code: "22-100-25", label: "Penjualan Emas Batangan oleh Pengusaha Emas Perhiasan", rate: 0.25, accountCode: "411122" },
  { code: "22-100-26", label: "Penjualan Emas Perhiasan oleh Pengusaha Emas Perhiasan", rate: 0.25, accountCode: "411122" },
  { code: "22-100-27", label: "Penjualan Perhiasan Selain Emas/Batu Permata", rate: 0.25, accountCode: "411122" },
  { code: "22-100-28", label: "Pembelian Emas Batangan oleh LJK Penyelenggara Bulion", rate: 0.25, accountCode: "411122" },
  { code: "22-401-01", label: "Penjualan BBM oleh Pertamina kepada SPBU (Final)", rate: 0.25, accountCode: "411122" },
  { code: "22-401-02", label: "Penjualan BBM oleh Selain Pertamina kepada SPBU/Agen (Final)", rate: 0.3, accountCode: "411122" },
  { code: "22-401-03", label: "Penjualan BBG kepada SPBU/Agen/Penyalur (Final)", rate: 0.3, accountCode: "411122" },
  { code: "22-401-04", label: "Penjualan BBM Pertamina kepada Agen/Penyalur selain SPBU (Final)", rate: 0.3, accountCode: "411122" },
  { code: "22-401-05", label: "Penjualan BBM Proyek Pemerintah Hibah/Pinjaman LN (Final)", rate: 0.3, accountCode: "411122" },
  { code: "22-403-01", label: "Penjualan Barang Sangat Mewah Selain Rumah/Apartemen", rate: 5, accountCode: "411122" },
  { code: "22-403-02", label: "Penjualan Barang Sangat Mewah Rumah/Apartemen/Kondominium", rate: 1, accountCode: "411122" },
  { code: "22-404-01", label: "Ekspor Komoditas Tambang Batubara/Mineral", rate: 1.5, accountCode: "411122" },
  { code: "22-405-01", label: "Aset Kripto oleh Pedagang Fisik Aset Kripto", rate: 0.1, accountCode: "411122" },
  { code: "22-405-02", label: "Aset Kripto oleh Bukan Pedagang Fisik Aset Kripto", rate: 0.2, accountCode: "411122" },
  { code: "22-405-04", label: "Aset Kripto oleh PPMSE DN Pedagang Aset Keuangan Digital", rate: 0.21, accountCode: "411122" },
  { code: "22-405-05", label: "Aset Kripto oleh PPMSE Luar Negeri", rate: 1, accountCode: "411122" },
  { code: "22-406-01", label: "PPh 22 Kontraktor Utama Proyek Pemerintah Hibah/Pinjaman LN", rate: 0, accountCode: "411122" },

  // PPh Pasal 23 (411124)
  { code: "24-104-65", label: "Jasa Selain Jasa-Jasa Tersebut di Atas yang Pembayarannya Dibebankan pada APBN/APBD", rate: 2, accountCode: "411124" },
  { code: "24-100-02", label: "Sewa dan Penghasilan Lain Sehubungan Penggunaan Harta (kecuali Tanah/Bangunan)", rate: 2, accountCode: "411124" },
  { code: "24-104-01", label: "Jasa Teknik", rate: 2, accountCode: "411124" },
  { code: "24-104-02", label: "Jasa Manajemen", rate: 2, accountCode: "411124" },
  { code: "24-104-03", label: "Jasa Konsultan", rate: 2, accountCode: "411124" },
  { code: "24-104-04", label: "Jasa Penilai (Appraisal)", rate: 2, accountCode: "411124" },
  { code: "24-104-05", label: "Jasa Aktuaris", rate: 2, accountCode: "411124" },
  { code: "24-104-06", label: "Jasa Akuntansi, Pembukuan, dan Atestasi Laporan Keuangan", rate: 2, accountCode: "411124" },
  { code: "24-104-07", label: "Jasa Hukum", rate: 2, accountCode: "411124" },
  { code: "24-104-08", label: "Jasa Arsitektur", rate: 2, accountCode: "411124" },
  { code: "24-104-09", label: "Jasa Perencanaan Kota dan Arsitektur Landscape", rate: 2, accountCode: "411124" },
  { code: "24-104-10", label: "Jasa Perancang (Design)", rate: 2, accountCode: "411124" },
  { code: "24-104-11", label: "Jasa Pengeboran (Drilling) Migas (kecuali BUT)", rate: 2, accountCode: "411124" },
  { code: "24-104-12", label: "Jasa Penunjang Usaha Panas Bumi dan Migas", rate: 2, accountCode: "411124" },
  { code: "24-104-13", label: "Jasa Penambangan dan Penunjang Selain Panas Bumi/Migas", rate: 2, accountCode: "411124" },
  { code: "24-104-14", label: "Jasa Penunjang di Bidang Penerbangan dan Bandar Udara", rate: 2, accountCode: "411124" },
  { code: "24-104-15", label: "Jasa Penebangan Hutan", rate: 2, accountCode: "411124" },
  { code: "24-104-16", label: "Jasa Pengolahan Limbah", rate: 2, accountCode: "411124" },
  { code: "24-104-17", label: "Jasa Penyedia Tenaga Kerja dan/atau Tenaga Ahli (Outsourcing)", rate: 2, accountCode: "411124" },
  { code: "24-104-18", label: "Jasa Perantara dan/atau Keagenan", rate: 2, accountCode: "411124" },
  { code: "24-104-19", label: "Jasa Perdagangan Surat Berharga (kecuali BEI/KSEI/KPEI)", rate: 2, accountCode: "411124" },
  { code: "24-104-20", label: "Jasa Kustodian/Penyimpanan/Penitipan (kecuali KSEI)", rate: 2, accountCode: "411124" },
  { code: "24-104-21", label: "Jasa Pengisian Suara (Dubbing) dan/atau Sulih Suara", rate: 2, accountCode: "411124" },
  { code: "24-104-22", label: "Jasa Mixing Film", rate: 2, accountCode: "411124" },
  { code: "24-104-23", label: "Jasa Pembuatan Sarana Promosi Film, Iklan, Poster, Banner, Baliho, dll.", rate: 2, accountCode: "411124" },
  { code: "24-104-24", label: "Jasa Software, Hardware, atau Sistem Komputer (Perawatan/Perbaikan)", rate: 2, accountCode: "411124" },
  { code: "24-104-25", label: "Jasa Pembuatan dan/atau Pengelolaan Website", rate: 2, accountCode: "411124" },
  { code: "24-104-26", label: "Jasa Internet Termasuk Sambungannya", rate: 2, accountCode: "411124" },
  { code: "24-104-27", label: "Jasa Penyimpanan, Pengolahan, dan/atau Penyaluran Data/Program", rate: 2, accountCode: "411124" },
  { code: "24-104-28", label: "Jasa Instalasi/Pemasangan Mesin, Listrik, Air, Gas, AC, TV Kabel (non-konstruksi)", rate: 2, accountCode: "411124" },
  { code: "24-104-29", label: "Jasa Perawatan/Perbaikan Mesin, Listrik, Air, Gas, AC, TV Kabel (non-konstruksi)", rate: 2, accountCode: "411124" },
  { code: "24-104-30", label: "Jasa Perawatan Kendaraan dan/atau Alat Transportasi", rate: 2, accountCode: "411124" },
  { code: "24-104-31", label: "Jasa Maklon", rate: 2, accountCode: "411124" },
  { code: "24-104-32", label: "Jasa Penyelidikan dan Keamanan", rate: 2, accountCode: "411124" },
  { code: "24-104-33", label: "Jasa Penyelenggara Kegiatan atau Event Organizer", rate: 2, accountCode: "411124" },
  { code: "24-104-34", label: "Jasa Penyediaan Tempat/Waktu Media & Jasa Periklanan", rate: 2, accountCode: "411124" },
  { code: "24-104-35", label: "Jasa Pembasmian Hama", rate: 2, accountCode: "411124" },
  { code: "24-104-36", label: "Jasa Kebersihan atau Cleaning Service", rate: 2, accountCode: "411124" },
  { code: "24-104-37", label: "Jasa Sedot Septic Tank", rate: 2, accountCode: "411124" },
  { code: "24-104-38", label: "Jasa Pemeliharaan Kolam", rate: 2, accountCode: "411124" },
  { code: "24-104-39", label: "Jasa Katering atau Tata Boga", rate: 2, accountCode: "411124" },
  { code: "24-104-40", label: "Jasa Freight Forwarding", rate: 2, accountCode: "411124" },
  { code: "24-104-41", label: "Jasa Logistik", rate: 2, accountCode: "411124" },
  { code: "24-104-42", label: "Jasa Pengurusan Dokumen", rate: 2, accountCode: "411124" },
  { code: "24-104-43", label: "Jasa Pengepakan", rate: 2, accountCode: "411124" },
  { code: "24-104-44", label: "Jasa Loading dan Unloading", rate: 2, accountCode: "411124" },
  { code: "24-104-45", label: "Jasa Laboratorium dan/atau Pengujian", rate: 2, accountCode: "411124" },
  { code: "24-104-46", label: "Jasa Pengelolaan Parkir", rate: 2, accountCode: "411124" },
  { code: "24-104-47", label: "Jasa Penyondiran Tanah", rate: 2, accountCode: "411124" },
  { code: "24-104-48", label: "Jasa Penyiapan dan/atau Pengolahan Lahan", rate: 2, accountCode: "411124" },
  { code: "24-104-49", label: "Jasa Pembibitan dan/atau Penanaman Bibit", rate: 2, accountCode: "411124" },
  { code: "24-104-50", label: "Jasa Pemeliharaan Tanaman", rate: 2, accountCode: "411124" },
  { code: "24-104-51", label: "Jasa Pemanenan", rate: 2, accountCode: "411124" },
  { code: "24-104-52", label: "Jasa Pengolahan Hasil Pertanian/Perkebunan/Perikanan/Peternakan/Kehutanan", rate: 2, accountCode: "411124" },
  { code: "24-104-53", label: "Jasa Dekorasi", rate: 2, accountCode: "411124" },
  { code: "24-104-54", label: "Jasa Pencetakan/Penerbitan", rate: 2, accountCode: "411124" },
  { code: "24-104-55", label: "Jasa Penerjemahan", rate: 2, accountCode: "411124" },
  { code: "24-104-56", label: "Jasa Pengangkutan/Ekspedisi (kecuali Pasal 15)", rate: 2, accountCode: "411124" },
  { code: "24-104-57", label: "Jasa Pelayanan Pelabuhan", rate: 2, accountCode: "411124" },
  { code: "24-104-58", label: "Jasa Pengangkutan Melalui Jalur Pipa", rate: 2, accountCode: "411124" },
  { code: "24-104-59", label: "Jasa Pengelolaan Penitipan Anak", rate: 2, accountCode: "411124" },
  { code: "24-104-60", label: "Jasa Pelatihan dan/atau Kursus", rate: 2, accountCode: "411124" },
  { code: "24-104-61", label: "Jasa Pengiriman dan Pengisian Uang ke ATM", rate: 2, accountCode: "411124" },
  { code: "24-104-62", label: "Jasa Sertifikasi", rate: 2, accountCode: "411124" },
  { code: "24-104-63", label: "Jasa Survey", rate: 2, accountCode: "411124" },
  { code: "24-104-64", label: "Jasa Tester", rate: 2, accountCode: "411124" },
  { code: "24-104-66", label: "Jasa Layanan Transaksi Pembayaran Distribusi Token", rate: 2, accountCode: "411124" },
  { code: "24-104-67", label: "Jasa Pemasaran dengan Media Voucer", rate: 2, accountCode: "411124" },
  { code: "24-104-68", label: "Jasa Layanan Transaksi Pembayaran Distribusi Voucer", rate: 2, accountCode: "411124" },
  { code: "24-104-69", label: "Jasa Penyelenggaraan Program Loyalitas & Reward Pelanggan", rate: 2, accountCode: "411124" },
  { code: "24-100-01", label: "Hadiah, Penghargaan, Bonus selain yang Dipotong PPh 21", rate: 15, accountCode: "411124" },
  { code: "24-101-01", label: "Dividen", rate: 15, accountCode: "411124" },
  { code: "24-102-01", label: "Bunga Selain yang Dikenakan PPh Pasal 4 ayat (2)", rate: 15, accountCode: "411124" },
  { code: "24-103-01", label: "Royalti", rate: 15, accountCode: "411124" },
  { code: "24-103-02", label: "Royalti WP OP Dalam Negeri (NPPN)", rate: 6, accountCode: "411124" },
  { code: "24-105-01", label: "Bunga Pinjaman Berbasis Teknologi Informasi (P2P Lending)", rate: 15, accountCode: "411124" },
  { code: "24-106-01", label: "PPh 23 Kontraktor Utama Proyek Pemerintah Hibah/Pinjaman LN", rate: 0, accountCode: "411124" },

  // PPh Final Pasal 4 ayat (2) (411128)
  { code: "28-403-02", label: "Persewaan Tanah dan/atau Bangunan", rate: 10, accountCode: "411128" },
  { code: "28-423-01", label: "Penjualan Barang/Penyerahan Jasa oleh WP UMKM (PP 23/2018 atau PP 55/2022)", rate: 0.5, accountCode: "411128" },
  { code: "28-423-02", label: "Transaksi Pembelian oleh WP UMKM (PP 55/2022)", rate: 0.5, accountCode: "411128" },
  { code: "28-423-03", label: "Penjualan Barang/Jasa oleh WP OP UMKM Omzet s.d. Rp500 Juta (PP 55/2022)", rate: 0.5, accountCode: "411128" },
  { code: "28-409-22", label: "Pekerjaan Konstruksi (SBU Kualifikasi Kecil / SKK OP)", rate: 1.75, accountCode: "411128" },
  { code: "28-409-23", label: "Pekerjaan Konstruksi (Tanpa SBU / SKK)", rate: 4, accountCode: "411128" },
  { code: "28-409-24", label: "Pekerjaan Konstruksi (SBU Selain Kualifikasi Kecil)", rate: 2.65, accountCode: "411128" },
  { code: "28-409-25", label: "Pekerjaan Konstruksi Terintegrasi (Dengan SBU)", rate: 2.65, accountCode: "411128" },
  { code: "28-409-26", label: "Pekerjaan Konstruksi Terintegrasi (Tanpa SBU)", rate: 4, accountCode: "411128" },
  { code: "28-409-27", label: "Jasa Konsultansi Konstruksi (Dengan SBU / SKK)", rate: 3.5, accountCode: "411128" },
  { code: "28-409-28", label: "Jasa Konsultansi Konstruksi (Tanpa SBU / SKK)", rate: 6, accountCode: "411128" },
  { code: "28-402-01", label: "Pengalihan Hak atas Tanah dan/atau Bangunan", rate: 2.5, accountCode: "411128" },
  { code: "28-402-02", label: "Pengalihan Rumah Sederhana & Rumah Susun Sederhana", rate: 1, accountCode: "411128" },
  { code: "28-402-03", label: "Pengalihan Tanah/Bangunan Kepentingan Umum kepada Pemerintah/BUMN/BUMD", rate: 0, accountCode: "411128" },
  { code: "28-403-04", label: "Persewaan Tanah/Bangunan Proyek Pemerintah Hibah/Pinjaman LN", rate: 10, accountCode: "411128" },
  { code: "28-405-01", label: "Hadiah Undian", rate: 25, accountCode: "411128" },
  { code: "28-409-43", label: "Pekerjaan Konstruksi Kecil Proyek Pemerintah Hibah/Pinjaman LN", rate: 1.75, accountCode: "411128" },
  { code: "28-409-44", label: "Pekerjaan Konstruksi Tanpa SBU Proyek Pemerintah Hibah/Pinjaman LN", rate: 4, accountCode: "411128" },
  { code: "28-409-45", label: "Pekerjaan Konstruksi Non-Kecil Proyek Pemerintah Hibah/Pinjaman LN", rate: 2.65, accountCode: "411128" },
  { code: "28-409-46", label: "Pekerjaan Konstruksi Terintegrasi (SBU) Hibah/Pinjaman LN", rate: 2.65, accountCode: "411128" },
  { code: "28-409-47", label: "Pekerjaan Konstruksi Terintegrasi (Tanpa SBU) Hibah/Pinjaman LN", rate: 4, accountCode: "411128" },
  { code: "28-409-48", label: "Jasa Konsultansi Konstruksi (SBU) Hibah/Pinjaman LN", rate: 3.5, accountCode: "411128" },
  { code: "28-409-49", label: "Jasa Konsultansi Konstruksi (Tanpa SBU) Hibah/Pinjaman LN", rate: 6, accountCode: "411128" },
  { code: "28-423-12", label: "PPh UMKM di IKN Penjualan Barang/Jasa (0%)", rate: 0, accountCode: "411128" },
  { code: "28-423-13", label: "PPh UMKM di IKN Transaksi Pembelian (0%)", rate: 0, accountCode: "411128" },
  { code: "28-423-14", label: "PPh UMKM Proyek Pemerintah Hibah/Pinjaman LN", rate: 0.5, accountCode: "411128" },
  { code: "28-423-15", label: "PPh UMKM IKN Proyek Pemerintah Hibah/Pinjaman LN (0%)", rate: 0, accountCode: "411128" },
];

export function isBpuAccountCode(value: string): value is BpuAccountCode {
  return (BPU_ACCOUNT_CODES as readonly string[]).includes(value);
}

export function getDefaultBpuTaxObjectCode(accountCode: string): string {
  if (accountCode === "411122") return "22-910-01";
  if (accountCode === "411124") return "24-104-65";
  if (accountCode === "411128") return "28-403-02";
  return "24-104-65";
}

export function findBpuTaxObject(code: string) {
  return BPU_TAX_OBJECTS.find((item) => item.code === code);
}

export function getBpuTaxObjectsForAccount(accountCode?: string | null) {
  if (accountCode && isBpuAccountCode(accountCode)) {
    return BPU_TAX_OBJECTS.filter((item) => item.accountCode === accountCode);
  }
  return BPU_TAX_OBJECTS;
}

export function normalizeTin(value: unknown) {
  return String(value ?? "").replace(/\D/g, "");
}

export function normalizeRecipientTkuId(value: unknown, tin: string) {
  const digits = normalizeTin(value);
  if (digits) return digits;
  return tin ? `${tin}000000` : "";
}

export function calculateBpuTax(taxBase: number, rate: number) {
  return Math.round(taxBase * (rate / 100));
}

export function calculateBpuTaxBase(deductionAmount: number, rate: number) {
  if (!Number.isFinite(deductionAmount) || deductionAmount < 0 || !Number.isFinite(rate) || rate <= 0) {
    return 0;
  }
  return Math.round(deductionAmount / (rate / 100));
}

export function findBpuRecipient<T extends { tin: string; name: string }>(
  recipients: T[],
  value: string,
  field: "tin" | "name",
) {
  const normalize = (text: string) => text.trim().toLowerCase().replace(/\s+/g, " ");
  const query = field === "tin" ? normalizeTin(value) : normalize(value);
  if (!query) return undefined;
  const matches = recipients.filter((recipient) => (field === "tin" ? recipient.tin : normalize(recipient.name)) === query);
  return matches.length === 1 ? matches[0] : undefined;
}

export type BpuLineInput = {
  tin: string;
  name: string;
  recipientTkuId?: string | null;
  taxCertificate?: string | null;
  taxObjectCode: string;
  taxBase: number | string;
  rate: number | string;
  document?: string | null;
  documentNumber?: string | null;
  documentDate?: string | null;
  govTreasurerOpt?: string | null;
  sp2dNumber?: string | null;
};

export function normalizeBpuLines(
  lines: BpuLineInput[],
  defaults: {
    sp2dNumber?: string | null;
    sp2dDate?: Date | string | null;
  } = {},
) {
  if (!Array.isArray(lines) || lines.length === 0) {
    throw new Error("Minimal satu rincian penerima BPU wajib diisi.");
  }

  const defaultDocNumber = String(defaults.sp2dNumber || "").trim();
  const defaultDocDate = defaults.sp2dDate ? formatDateOnly(defaults.sp2dDate) : "";

  return lines.map((line, index) => {
    const rowNum = index + 1;
    const tin = normalizeTin(line.tin);
    const name = normalizeRecipientName(line.name);
    const recipientTkuId = normalizeRecipientTkuId(line.recipientTkuId, tin);
    const taxCertificate = String(line.taxCertificate || "N/A").trim() || "N/A";
    const taxObjectCode = String(line.taxObjectCode || "").trim();
    const taxBase = Number(line.taxBase);
    const rate = Number(line.rate);
    const document = String(line.document || "PaymentProof").trim() || "PaymentProof";
    const documentNumber = String(line.documentNumber ?? defaultDocNumber).trim();
    const documentDateRaw = String(line.documentDate ?? defaultDocDate).trim();
    const sp2dNumber = String(line.sp2dNumber ?? defaultDocNumber).trim();
    const govTreasurerOpt = String(line.govTreasurerOpt || (sp2dNumber ? "Direct" : "N/A")).trim() || "N/A";

    if (tin && !/^\d{15,16}$/.test(tin)) {
      throw new Error(`NPWP/NIK baris ${rowNum} harus 15 atau 16 digit.`);
    }
    if (!name) {
      throw new Error(`Nama rekanan baris ${rowNum} wajib diisi.`);
    }
    if (!taxObjectCode || !/^\d{2}-\d{3}-\d{2}$/.test(taxObjectCode)) {
      throw new Error(`Kode objek pajak baris ${rowNum} wajib berformat XX-XXX-XX.`);
    }
    if (!Number.isFinite(taxBase) || taxBase < 0 || !Number.isInteger(taxBase)) {
      throw new Error(`DPP (TaxBase) baris ${rowNum} harus berupa rupiah bulat non-negatif.`);
    }
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      throw new Error(`Tarif baris ${rowNum} harus antara 0% sampai 100%.`);
    }
    if (!documentNumber) {
      throw new Error(`Nomor dokumen referensi baris ${rowNum} wajib diisi.`);
    }
    if (!documentDateRaw) {
      throw new Error(`Tanggal dokumen referensi baris ${rowNum} wajib diisi.`);
    }
    const documentDate = new Date(documentDateRaw);
    if (Number.isNaN(documentDate.getTime())) {
      throw new Error(`Tanggal dokumen referensi baris ${rowNum} tidak valid.`);
    }
    if (govTreasurerOpt === "Direct" && !sp2dNumber) {
      throw new Error(`Nomor SP2D baris ${rowNum} wajib diisi bila opsi pembayaran = Direct.`);
    }

    return {
      tin,
      name,
      recipientTkuId,
      taxCertificate,
      taxObjectCode,
      taxBase,
      rate,
      calculatedTax: calculateBpuTax(taxBase, rate),
      document,
      documentNumber,
      documentDate,
      govTreasurerOpt,
      sp2dNumber: sp2dNumber || null,
    };
  });
}

function normalizeFileNamePart(value: string) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-+/g, "-");
}

export function buildBpuExportFileName(
  records: Array<{ spmNumber: string; sp2dNumber?: string | null; accountCode?: string }>,
  exportedByName: string,
  now = new Date(),
) {
  if (!records.length) {
    throw new Error("Minimal satu record wajib dipilih.");
  }

  const firstRecord = records[0];
  const uniqueAccounts = Array.from(new Set(records.map((r) => r.accountCode).filter(Boolean)));
  let prefix = "Bupot_BPU";
  if (uniqueAccounts.length === 1) {
    if (uniqueAccounts[0] === "411122") prefix = "Bupot_PPh22";
    else if (uniqueAccounts[0] === "411124") prefix = "Bupot_PPh23";
    else if (uniqueAccounts[0] === "411128") prefix = "Bupot_PPh4_2";
  }

  const spmNumber = normalizeFileNamePart(firstRecord.spmNumber) || "SPM";
  const sp2dNumber = normalizeFileNamePart(firstRecord.sp2dNumber || "") || "SP2D";
  const exporterName = normalizeFileNamePart(exportedByName) || "petugas";
  const timestamp = now.toISOString().replace(/[:.]/g, "-");
  const batchSuffix = records.length > 1 ? `_x${records.length}` : "";

  return `${prefix}_${spmNumber}_${sp2dNumber}_${exporterName}${batchSuffix}_${timestamp}.xml`;
}

function escapeXml(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function formatXmlRate(rate: number) {
  return Number.isInteger(rate) ? String(rate) : String(Number(rate.toFixed(4)));
}

export type BpuXmlBatch = {
  withholdingDate: Date;
  record: { sp2dNumber: string | null; sp2dDate: Date | null };
  withholdings: Array<{
    recipient: { tin: string; tkuId?: string | null };
    recipientTkuId?: string | null;
    taxCertificate: string;
    taxObjectCode: string;
    taxBase: number;
    rate: number;
    document: string;
    documentNumber: string;
    documentDate: Date;
    govTreasurerOpt: string;
    sp2dNumber: string | null;
  }>;
};

export function buildBpuXml(batches: BpuXmlBatch[]) {
  const rows = batches.flatMap((batch) => {
    if (!batch.record.sp2dNumber || !batch.record.sp2dDate || !batch.withholdingDate) {
      throw new Error("Nomor SP2D, tanggal SP2D, dan tanggal potong wajib tersedia.");
    }
    const sp2dDateParts = getDatePartsInTimezone(batch.record.sp2dDate);
    const withholdingDateFormatted = formatDateOnly(batch.withholdingDate);

    return batch.withholdings.map((line) => {
      const recipientTku = normalizeRecipientTkuId(line.recipientTkuId || line.recipient.tkuId, line.recipient.tin);
      const docDateFormatted = formatDateOnly(line.documentDate || batch.record.sp2dDate!);
      const sp2dTag = line.sp2dNumber
        ? `      <SP2DNumber>${escapeXml(line.sp2dNumber)}</SP2DNumber>`
        : "      <SP2DNumber />";

      return [
        "    <Bpu>",
        `      <TaxPeriodMonth>${sp2dDateParts.month}</TaxPeriodMonth>`,
        `      <TaxPeriodYear>${sp2dDateParts.year}</TaxPeriodYear>`,
        `      <CounterpartTin>${escapeXml(line.recipient.tin)}</CounterpartTin>`,
        `      <IDPlaceOfBusinessActivityOfIncomeRecipient>${escapeXml(recipientTku)}</IDPlaceOfBusinessActivityOfIncomeRecipient>`,
        `      <TaxCertificate>${escapeXml(line.taxCertificate || "N/A")}</TaxCertificate>`,
        `      <TaxObjectCode>${escapeXml(line.taxObjectCode)}</TaxObjectCode>`,
        `      <TaxBase>${Math.round(line.taxBase)}</TaxBase>`,
        `      <Rate>${formatXmlRate(line.rate)}</Rate>`,
        `      <Document>${escapeXml(line.document || "PaymentProof")}</Document>`,
        `      <DocumentNumber>${escapeXml(line.documentNumber)}</DocumentNumber>`,
        `      <DocumentDate>${docDateFormatted}</DocumentDate>`,
        `      <IDPlaceOfBusinessActivity>${BPU_DEFAULT_ID_TKU}</IDPlaceOfBusinessActivity>`,
        `      <GovTreasurerOpt>${escapeXml(line.govTreasurerOpt || "N/A")}</GovTreasurerOpt>`,
        sp2dTag,
        `      <WithholdingDate>${withholdingDateFormatted}</WithholdingDate>`,
        "    </Bpu>",
      ].join("\n");
    });
  });

  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<BpuBulk xsi:noNamespaceSchemaLocation="schema.xsd" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">',
    `  <TIN>${BPU_DEFAULT_TIN}</TIN>`,
    "  <ListOfBpu>",
    ...rows,
    "  </ListOfBpu>",
    "</BpuBulk>",
  ].join("\n");
}
