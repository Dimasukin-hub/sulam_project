import type { PlaybookDocument } from './playbookTypes';

export const SULAM_PLAYBOOK: PlaybookDocument = {
  portal: 'sulam',
  unitLabel: 'FIELD ESTABLISHMENT • PLANTATION GROUP 1',
  title: 'Playbook Dashboard Sulam',
  subtitle: 'Petunjuk penggunaan aplikasi pemantauan sulam, order & Exception Letter, approval, drop, dan realisasi PG 1',
  version: 'Versi 2026.12',
  accentHex: '#059669',
  pdfFileName: 'Playbook_Dashboard_Sulam_PG1.pdf',
  pdfDownloadUrl: '/playbook/Playbook_Dashboard_Sulam_PG1.pdf',
  introParagraph:
    'Panduan ini menjelaskan cara menggunakan aplikasi Dashboard Sulam PG 1 dari pemantauan daftar kebutuhan sulam, pengajuan Form Order dan Exception Letter (EL), pencatatan kedatangan bibit (Drop) dan penanaman (Realisasi), persetujuan berjenjang (Approval), ringkasan wilayah Timur/Barat, hingga pengelolaan Master Data dan Manajemen User. Menu yang muncul menyesuaikan peran akun Anda—yaitu Monitoring Sulam, Form Input, Approval Order, Planting Monitoring, Master Data, Manajemen User, dan Panduan Pengguna.',
  roles: [
    {
      id: 'all',
      label: 'Semua Peran',
      description: 'Panduan lengkap seluruh alur kerja Dashboard Sulam dari pengajuan Order hingga pelaporan realisasi.',
      matchedRoles: [],
      accessibleMenus: ['Monitoring Sulam', 'Form Input', 'Approval Order', 'Planting Monitoring', 'Master Data', 'Manajemen User', 'Panduan Pengguna'],
    },
    {
      id: 'admin',
      label: 'Admin & Super Admin',
      description: 'Akses penuh seluruh menu termasuk koreksi/pembatalan approval, kelola Master Data & Spek Bibit, serta Manajemen User.',
      matchedRoles: ['super_admin', 'admin'],
      accessibleMenus: ['Monitoring Sulam (Edit)', 'Form Input (Edit)', 'Approval Order (Edit)', 'Planting Monitoring (Edit)', 'Master Data (Edit)', 'Manajemen User (Edit)', 'Panduan Pengguna'],
      introParagraph:
        'Panduan ini menjelaskan cara menggunakan aplikasi Dashboard Sulam PG 1 sesuai hak akses Admin & Super Admin, meliputi pemantauan daftar kebutuhan sulam, pengajuan Form Order dan Exception Letter (EL), pencatatan kedatangan bibit (Drop) dan penanaman (Realisasi), persetujuan maupun koreksi/pembatalan Approval, pemantauan Planting Monitoring, pengelolaan Master Data & Spek Bibit, Manajemen User, serta Panduan Pengguna. Menu yang dapat diakses—yaitu Monitoring Sulam (Edit), Form Input (Edit), Approval Order (Edit), Planting Monitoring (Edit), Master Data (Edit), Manajemen User (Edit), dan Panduan Pengguna.',
    },
    {
      id: 'approver',
      label: 'Approval (Ka.Wil / Ka.Bag / Manajer)',
      description: 'Meninjau Monitoring Sulam & Planting Monitoring serta menyetujui, merevisi, atau menolak tiket Order Sulam dan Form EL.',
      matchedRoles: ['kepala_wilayah', 'kasbun_wil', 'ka_bag_planting_pg', 'manajer_fe', 'manajer_fm', 'senior_manager'],
      accessibleMenus: ['Monitoring Sulam (View)', 'Form Input (Edit)', 'Approval Order (Edit)', 'Planting Monitoring (View)', 'Panduan Pengguna'],
      introParagraph:
        'Panduan ini menjelaskan cara menggunakan aplikasi Dashboard Sulam PG 1 sesuai hak akses Approval (Ka.Wil / Ka.Bag / Manajer), meliputi pemantauan Monitoring Sulam (View), pengelolaan transaksi Form Input (Edit), peninjauan dan persetujuan tiket Order Sulam & Exception Letter pada Approval Order (Edit), pemantauan ringkasan wilayah pada Planting Monitoring (View), serta Panduan Pengguna. Menu yang dapat diakses—yaitu Monitoring Sulam (View), Form Input (Edit), Approval Order (Edit), Planting Monitoring (View), dan Panduan Pengguna.',
    },
    {
      id: 'field',
      label: 'Penginput & Operasional Lapangan',
      description: 'Mengajukan Form Order Sulam (+ Form EL bila > F-5), mencatat Drop Bibit, menginput Realisasi Sulam, serta memantau Planting Monitoring.',
      matchedRoles: ['user_wilayah', 'user', 'user_planting', 'kasie_tanam', 'kasie_pembibitan', 'kasie_transport_bibit', 'mandor_transport_bibit'],
      accessibleMenus: ['Form Input (Edit)', 'Planting Monitoring (View)', 'Panduan Pengguna'],
      introParagraph:
        'Panduan ini menjelaskan cara menggunakan aplikasi Dashboard Sulam PG 1 sesuai hak akses Penginput & Operasional Lapangan, meliputi pengajuan Form Order dan Exception Letter (EL) serta pencatatan Drop Bibit dan Realisasi Sulam pada Form Input (Edit), pemantauan ringkasan progres wilayah pada Planting Monitoring (View), serta penggunaan Panduan Pengguna. Menu yang dapat diakses—yaitu Form Input (Edit), Planting Monitoring (View), dan Panduan Pengguna.',
    },
  ],
  chapters: [
    {
      id: 'bab-1-masuk-wa-navigasi',
      number: '1',
      title: 'Masuk, tautan WhatsApp, dan navigasi umum',
      summary: 'Masuk lewat halaman login maupun tautan otomatis notifikasi WhatsApp (?wa_token=...), serta navigasi portal dan profil.',
      roleTabIds: ['all', 'admin', 'approver', 'field'],
      accessByRoleTab: {
        admin: 'Semua Peran',
        approver: 'Semua Peran',
        field: 'Semua Peran',
      },
      sections: [
        {
          id: 'bab-1-1',
          number: '1.1',
          title: 'Masuk melalui halaman Login atau Link WA Approval',
          intro: [
            'Pengguna dapat masuk ke Dashboard Sulam secara manual melalui halaman login, atau langsung membuka tautan persetujuan yang dikirimkan oleh sistem melalui pesan WhatsApp.',
          ],
          stepsTitle: 'Cara menggunakan:',
          steps: [
            'Untuk masuk reguler, isi **Username / Email** dan **Kata Sandi** pada halaman **Masuk ke Sistem**, lalu tekan **Login / Masuk**.',
            'Untuk pejabat penyetuju (**Ka.Wil**, **Ka.Bag Planting PG**, **Manager FM**) yang menerima pesan notifikasi WhatsApp, cukup klik tautan `?wa_token=...` yang tertera pada pesan.',
          ],
          results: [
            'Login reguler membawa Anda ke menu default peran (**Monitoring Sulam** untuk Admin/Pejabat atau **Form Input** untuk penginput lapangan).',
            'Tautan **Link WA Approval** memverifikasi token secara otomatis, masuk ke sesi akun penanggung jawab terkait, dan langsung membuka tiket Order/EL pada **Approval Order**. Jika tautan sudah kedaluwarsa atau pernah dipakai, muncul pemberitahuan untuk masuk melalui halaman login.',
          ],
          screenshots: [
            {
              src: '/playbook/sulam/sulam-login.png',
              caption: 'Halaman login sistem Dashboard Sulam PG 1',
            },
          ],
        },
        {
          id: 'bab-1-2',
          number: '1.2',
          title: 'Navigasi menu, berpindah portal, dan pengaturan profil',
          intro: [
            'Bilah atas (**Header**) dan panel kiri (**Sidebar**) menyediakan akses cepat ke seluruh menu dan pengaturan akun Anda.',
          ],
          stepsTitle: 'Cara menggunakan:',
          steps: [
            'Klik tombol **Menu** di kiri atas untuk memilih menu utama **Dashboard Sulam** atau gunakan tab submenu di bagian tengah **Header** (seperti pada **Form Input** dan **Master Data**).',
            'Klik **Portal Utama** di kanan atas untuk berpindah ke **Dashboard Gorong-Gorong** atau **Dashboard Labita** sesuai izin akun.',
            'Klik foto/inisial profil di pojok kanan atas untuk mengganti/menghapus foto profil, membuka **Panduan Pengguna**, mengatur **Mode Terang / Gelap**, atau **Logout**.',
          ],
          results: [
            'Setiap menu yang tampil mengikuti izin akun di **Manajemen User** dan secara otomatis mengunci data ke **Wilayah Tugas** Anda bila bukan akun lintas wilayah.',
          ],
          screenshots: [
            {
              src: '/playbook/sulam/sulam-header-sidebar.png',
              caption: 'Header navigasi, tab submenu, dan panel daftar menu Dashboard Sulam',
            },
            {
              src: '/playbook/sulam/sulam-profile-menu.png',
              caption: 'Menu Profil kanan atas dengan akses Panduan Pengguna, tema layar, dan Logout',
            },
          ],
        },
      ],
    },
    {
      id: 'bab-2-monitoring-sulam',
      number: '2',
      title: 'Membaca Monitoring Sulam (List Sulam)',
      summary: 'Memantau KPI dan 4 grafik utama, menyaring umur forcing -17..0, mengubah status proses, dan melihat detail 6 kolom lokasi.',
      roleTabIds: ['all', 'admin', 'approver'],
      accessByRoleTab: {
        admin: 'Akses Penuh (Edit & Ekspor)',
        approver: 'Pemantauan & Ekspor',
      },
      sections: [
        {
          id: 'bab-2-1',
          number: '2.1',
          title: 'Membaca KPI, 4 grafik utama, dan ekspor laporan',
          intro: [
            'Menu **Monitoring Sulam** menyajikan rekap kebutuhan bibit sulam, kedatangan (Drop), realisasi tanam sulam, jumlah tenaga kerja (**TK**), rasio **Jumlah Bibit/TK**, serta grafik progres lintas wilayah.',
          ],
          stepsTitle: 'Cara menggunakan:',
          steps: [
            'Atur filter **Status Proses** (**Proses**, **Selesai**, atau **Semua**) serta **Periode Bulan** pada banner hijau di bagian atas.',
            'Periksa 6 kartu KPI (**Order**, **Drop**, **Real Sulam**, **% Drop**, **% Sulam**, dan **Jumlah Bibit/TK**).',
            'Amati 4 grafik analitik di bawah KPI: **Sebaran Kebutuhan Bibit / Kelas**, **Distribusi Kebutuhan Bibit Sulam**, **Distribusi / Umur Tanaman**, serta **%Drop vs %Sulam & Progres Drop % Sulam Per Wilayah**.',
            'Klik tombol **Ekspor Excel** di pojok kanan atas banner hijau untuk mengunduh tabel **List Sulam** terfilter ke berkas `.xlsx` (termasuk kolom **TK** dan **Jumlah Bibit/TK**).',
          ],
          results: [
            'Seluruh angka KPI, grafik sebaran kelas, distribusi umur forcing, dan file unduhan Excel otomatis mengikuti filter status dan bulan yang aktif.',
          ],
          screenshots: [
            {
              src: '/playbook/sulam/sulam-monitor-top.png',
              caption: 'Halaman Monitoring List Sulam dengan filter status/bulan, 6 kartu KPI, dan grafik analitik utama',
            },
          ],
        },
        {
          id: 'bab-2-2',
          number: '2.2',
          title: 'Slider Umur Forcing (-17..0), detail lokasi, dan status Proses/Selesai',
          intro: [
            'Tabel **List Sulam** dilengkapi penggeser rentang umur forcing dan panel detail riwayat per petak agar prioritas penyulaman mudah dilacak.',
          ],
          stepsTitle: 'Cara menggunakan:',
          steps: [
            'Geser **Slider Umur Forcing (-17..0)** untuk membatasi baris lokasi berdasarkan sisa bulan menuju/melewati forcing.',
            'Gunakan filter **Prioritas**, **Spek Bibit**, **Alasan Sulam**, **Wilayah**, dan kolom **Cari Lokasi**.',
            'Klik **kode lokasi** pada tabel untuk membuka panel samping **Detail Sulam Lokasi** yang memuat kartu **Status per Lokasi** (Jenis, Kelas, Umur Forcing, Spek), badge **Prioritas**, serta tabel riwayat **6 kolom rata tengah** (**Tanggal, Keterangan, Ritase, Jenis Rit, Jumlah Batang, Jenis Bibit**).',
            'Ubah dropdown pada kolom **Keterangan Proses** bila ingin mengganti status baris antara **Proses** dan **Selesai** (khusus akun berizin Edit).',
          ],
          results: [
            'Panel detail menampilkan seluruh alur transaksi Order, Drop, dan Sulam secara kronologis untuk lokasi tersebut.',
          ],
          screenshots: [
            {
              src: '/playbook/sulam/sulam-monitor-table.png',
              caption: 'Slider Umur Forcing (-17..0), baris filter tabel, dan daftar lokasi List Sulam',
            },
            {
              src: '/playbook/sulam/sulam-lokasi-detail.png',
              caption: 'Panel Detail Sulam Lokasi dengan status bibit/umur dan tabel riwayat 6 kolom rata tengah',
            },
          ],
        },
      ],
    },
    {
      id: 'bab-3-prioritas-sulam',
      number: '3',
      title: 'Mengatur prioritas sulam (Atur Prioritas)',
      summary: 'Mengonfigurasi kriteria Prioritas 1–5 berdasarkan rentang umur forcing (-17..0), alasan sulam, spek bibit, dan sort tabel.',
      roleTabIds: ['all', 'admin', 'approver'],
      accessByRoleTab: {
        admin: 'Dapat Mengubah & Menyimpan',
        approver: 'Pengaturan Tampilan',
      },
      sections: [
        {
          id: 'bab-3-1',
          number: '3.1',
          title: 'Konfigurasi Prioritas 1–5 pada Monitoring Sulam',
          intro: [
            'Tombol **Atur Prioritas** di atas tabel **List Sulam** digunakan untuk menentukan tingkat urgensi penanganan penyulaman dari **Prioritas 1** hingga **Prioritas 5**.',
          ],
          stepsTitle: 'Cara menggunakan:',
          steps: [
            'Klik tombol **Atur Prioritas** di sisi kanan atas tabel **List Sulam**.',
            'Pilih salah satu tab **Prioritas 1** sampai **Prioritas 5**.',
            'Atur **Rentang Umur Forcing (-17 s/d 0 bulan)** menggunakan slider batas bawah dan batas atas.',
            'Centang daftar **Alasan Sulam** (mis. *Mati Phytoptora, Mati Dickeya, Mati Kering, Pemenuhan Populasi*) dan **Spek Bibit** yang masuk ke prioritas tersebut.',
            'Sesuaikan urutan sort di bagian bawah modal, lalu klik **Simpan** (atau **Reset** untuk kembali default, **Batal** untuk menutup).',
          ],
          results: [
            'Badge **Prioritas** dan pengurutan baris pada tabel **List Sulam** serta panel **Detail Sulam Lokasi** otomatis mengikuti aturan terbaru.',
          ],
          screenshots: [
            {
              src: '/playbook/sulam/sulam-prioritas-modal.png',
              caption: 'Modal Atur Prioritas 1–5 dengan slider rentang umur (-17..0) dan checklist alasan serta spek bibit',
            },
          ],
        },
      ],
    },
    {
      id: 'bab-4-order-el',
      number: '4',
      title: 'Mengajukan Order Sulam dan Form Exception Letter (EL)',
      summary: 'Mengisi kebutuhan bibit sulam, mengisi Form EL (F/QAP/03.02) bila umur forcing > F-5, dan mencetak formulir fisik.',
      roleTabIds: ['all', 'admin', 'approver', 'field'],
      accessByRoleTab: {
        admin: 'Akses Penuh',
        approver: 'Pengajuan & Lihat',
        field: 'Pengajuan Order & EL',
      },
      sections: [
        {
          id: 'bab-4-1',
          number: '4.1',
          title: 'Mengisi Form Order Sulam dan mencetak Form Fisik',
          intro: [
            'Submenu **Form Input → Form Order Sulam** dipakai untuk mengajukan permintaan bibit sulam per petak sebelum masuk ke antrean persetujuan berjenjang.',
          ],
          beforeStart: [
            'Pastikan lokasi sudah terdaftar di **Master Status Lokasi**. Saat memilih lokasi, **Wilayah** dan **Usia (Umur Forcing)** terisi otomatis.',
          ],
          stepsTitle: 'Cara mengisi:',
          steps: [
            'Buka **Form Input → Form Order Sulam**.',
            'Pilih **Lokasi**, **Tanggal Order**, **Kelas Bibit** (dari 9 standar spek bibit), jumlah **Rit CD**, dan **Alasan Sulam**.',
            'Klik **+ Tambah Lokasi** jika ingin mengajukan lebih dari satu petak dalam satu nomor tiket (`SLM-YYYYMM-XXXX`).',
            'Klik **Ajukan Order Sulam** untuk mengirim tiket ke antrean **Approval Order** (tahap awal **Submitted**).',
            'Gunakan tombol **Generate Form Fisik** untuk melihat pratinjau cetak dokumen `F/NS/PLT/PL.06`. Pada daftar tiket di bagian bawah, Anda juga dapat mencetak tiket, melihat EL terkait, mengedit, atau menghapus tiket sesuai hak akses.',
          ],
          results: [
            'Tiket order tercatat dengan nomor otomatis, masuk ke antrean **Approval Order** di **Level 1 (Ka.Wil)**, dan notifikasi WhatsApp terkirim ke pejabat terkait.',
          ],
          screenshots: [
            {
              src: '/playbook/sulam/sulam-form-order.png',
              caption: 'Halaman Form Order Sulam beserta alur persetujuan dan kartu input multi-lokasi',
            },
          ],
        },
        {
          id: 'bab-4-2',
          number: '4.2',
          title: 'Mengisi Form Exception Letter (F/QAP/03.02) untuk umur forcing > F-5',
          intro: [
            'Apabila petak yang dipilih memiliki **umur forcing melewati batas F-5** (misal `-4`, `-3`, `-2`, atau lebih dekat ke forcing) dan belum memiliki EL disetujui, sistem mewajibkan pengisian **Form Exception Letter (EL)** terlebih dahulu.',
          ],
          beforeStart: [
            'Saat memilih lokasi berumur forcing > F-5, sistem menampilkan **Tutorial Interaktif Form EL** yang menyorot tombol **Isi Form EL**.',
          ],
          stepsTitle: 'Cara mengisi:',
          steps: [
            'Klik tombol **Isi Form EL** untuk membuka modal **Pengisian Form Exception Letter (F/QAP/03.02)**.',
            'Periksa nomor surat otomatis (`EL-YYYYMM-XXXX`), tanggal, serta data **Lokasi**, **Wilayah**, **Jenis Ketidaksesuaian**, dan **Quantity** yang otomatis tertarik dari Form Order.',
            'Lengkapi **Alasan Digunakan** dan **Catatan** bila diperlukan. Gunakan **+ Tambah Lokasi** (maksimal **10 lokasi** per dokumen EL) jika terdapat beberapa petak sekaligus.',
            'Klik **Pratinjau Cetak / PDF** lalu **Cetak / Simpan PDF** apabila memerlukan salinan dokumen PDF.',
            'Klik **Ajukan Form EL** untuk mengirim dokumen ke antrean **Approval Order**.',
          ],
          results: [
            'Dokumen EL masuk ke persetujuan berjenjang. Setelah **Form EL berstatus APPROVED**, lokasi tersebut terbuka dan **Ajukan Order Sulam** dapat dikirimkan.',
          ],
          screenshots: [
            {
              src: '/playbook/sulam/sulam-form-el.png',
              caption: 'Modal Pengisian Form Exception Letter (F/QAP/03.02) dengan nomor EL otomatis dan tombol Ajukan Form EL',
            },
          ],
        },
      ],
    },
    {
      id: 'bab-5-drop-realisasi',
      number: '5',
      title: 'Mencatat Drop Sulam, Realisasi, dan Export Excel',
      summary: 'Mencatat kedatangan bibit per unit CD/Fuso, realisasi tanam harian (TK & batang), serta mengekspor tabel riwayat ke Excel.',
      roleTabIds: ['all', 'admin', 'approver', 'field'],
      accessByRoleTab: {
        admin: 'Input, Edit, Hapus & Ekspor',
        approver: 'Lihat & Ekspor',
        field: 'Input Transaksi & Ekspor',
      },
      sections: [
        {
          id: 'bab-5-1',
          number: '5.1',
          title: 'Mencatat kedatangan bibit pada Form Drop Sulam',
          intro: [
            'Submenu **Form Input → Form Drop Sulam** digunakan untuk mencatat kedatangan bibit sulam ke petak kebun berdasarkan unit angkutan **CD** dan **Fuso**.',
          ],
          stepsTitle: 'Cara mengisi:',
          steps: [
            'Buka **Form Input → Form Drop Sulam**.',
            'Pilih **Lokasi** (wilayah dan petunjuk spek berlabel *Ada order* tampil otomatis), lalu pilih **Tanggal** dan **Jenis Bibit Order**.',
            'Masukkan jumlah **Rit CD** dan/atau **Rit Fuso** (mendukung angka desimal). Bila mengisi **Rit Fuso**, sistem otomatis menghitung konversi total rit CD sesuai kapasitas pada **Master Spek Bibit Sulam**.',
            'Klik **Tambah Lokasi** untuk menambahkan kartu lokasi lain bila diperlukan, lalu klik **Simpan**.',
            'Pada kartu **Riwayat Transaksi Form Drop Sulam** di bagian bawah, klik tombol **Export Excel** di **pojok kanan atas header riwayat** untuk mengunduh seluruh riwayat drop ke `.xlsx` dengan kolom dan alignment rata tengah sesuai tabel UI. Akun berizin Edit/Hapus juga dapat memakai tombol **Edit** dan **Hapus**.',
          ],
          results: [
            'Riwayat drop tersimpan lengkap dengan kolom **Nama Penginput**, saldo drop di **Monitoring Sulam** dan **Master Data Drop** otomatis terbarui, dan **Export Excel** menghasilkan berkas `.xlsx` rapi sejajar.',
          ],
          screenshots: [
            {
              src: '/playbook/sulam/sulam-form-drop.png',
              caption: 'Form Drop Sulam dan tabel riwayat lengkap dengan tombol Export Excel di pojok kanan atas',
            },
          ],
        },
        {
          id: 'bab-5-2',
          number: '5.2',
          title: 'Mencatat penanaman harian pada Form Realisasi Sulam',
          intro: [
            'Submenu **Form Input → Form Realisasi Sulam** digunakan untuk melaporkan realisasi penanaman harian beserta jumlah tenaga kerja (**TK**) dan memantau sisa saldo bibit di lokasi.',
          ],
          stepsTitle: 'Cara mengisi:',
          steps: [
            'Buka **Form Input → Form Realisasi Sulam**.',
            'Pilih **Lokasi**, **Tanggal**, dan **Jenis Bibit Drop**. Sistem langsung menampilkan banner informasi **Drop**, **Terpakai**, dan **Sisa Saldo (Btg)** untuk lokasi dan jenis bibit tersebut.',
            'Isi **Jumlah Tenaga Kerja (TK)** (orang) dan **Jumlah Bibit (Batang)**. Jika jumlah bibit melebihi sisa saldo, sistem memberi peringatan namun data tetap dapat disimpan bila memang kondisi lapangan demikian.',
            'Klik **Simpan** untuk merekam transaksi (gunakan **Tambah Lokasi** untuk input multi-petak).',
            'Pada kartu **Riwayat Transaksi Form Realisasi Sulam**, klik tombol **Export Excel** di **pojok kanan atas header riwayat** untuk mengunduh seluruh riwayat realisasi dengan kolom sesuai versi UI dan perataan rata tengah yang sejajar.',
          ],
          results: [
            'Realisasi tanam, rasio **Jumlah Bibit/TK**, dan pengurangan **Sisa Saldo** otomatis tersinkronisasi ke **Monitoring Sulam**, **Planting Monitoring**, dan **Master Data Real Sulam**.',
          ],
          screenshots: [
            {
              src: '/playbook/sulam/sulam-form-realisasi.png',
              caption: 'Form Realisasi Sulam dengan indikator saldo bibit dan tombol Export Excel di pojok kanan atas riwayat',
            },
          ],
        },
      ],
    },
    {
      id: 'bab-6-approval',
      number: '6',
      title: 'Meninjau dan menyetujui tiket di Approval Order',
      summary: 'Proses persetujuan berjenjang Order Sulam dan Form EL, filter antrean, revisi/penolakan, notifikasi WA, dan cetak berstempel.',
      roleTabIds: ['all', 'admin', 'approver'],
      accessByRoleTab: {
        admin: 'Akses Penuh (+ Pembatalan Batal)',
        approver: 'Approve / Revisi / Tolak Sesuai Level',
      },
      sections: [
        {
          id: 'bab-6-1',
          number: '6.1',
          title: 'Menyaring antrean dan memproses persetujuan berjenjang',
          intro: [
            'Menu **Approval Order** merupakan pusat peninjauan dan tanda tangan berjenjang untuk tiket **Order Sulam** (**Ka.Wil → Ka.Bag Planting PG → Manager FM**) serta dokumen **Form Exception Letter (EL)** (**Ka.Wil → Ka.Bag Planting PG → Manager FM + opsi Sn. Manager tanpa notifikasi WA**).',
          ],
          stepsTitle: 'Cara menggunakan:',
          steps: [
            'Buka menu **Approval Order**. Amati 3 kartu KPI di bagian atas: **Jumlah Order**, **Proses Approval**, dan **Order Approved**.',
            'Saring antrean tiket atau EL menggunakan tab status (**Semua**, **Submitted**, **Proses Approved**, **Revisi**, **Ditolak**, **Approved**), filter **Periode Bulan**, **Wilayah Order**, **PIC Approval**, **Nama Signature PIC**, atau kolom pencarian tiket/lokasi.',
            'Pada kartu tiket yang menunggu giliran Anda, periksa rincian petak, tanggal, usia tanaman, kelas bibit, ritase, dan alasan sulam.',
            'Klik **Approve / Mengetahui** untuk menyetujui tahap berjalan, **Revisi** (dengan catatan) untuk mengembalikan ke pemohon, atau **Tolak** (dengan alasan penolakan). Khusus **Super Admin** tersedia tombol **Batal** untuk membatalkan tahap persetujuan yang sudah berjalan.',
            'Klik **Form Cetak** untuk membuka pratinjau dokumen cetak lengkap dengan **stempel digital APPROVED**.',
          ],
          results: [
            'Setelah **Approve** pada satu tahap, sistem otomatis mengirimkan notifikasi WhatsApp ke penanggung jawab tahap berikutnya.',
            'Ketika tiket Order Sulam mencapai persetujuan penuh, data order otomatis masuk ke **Master Data Order** dan tampil di **Monitoring Sulam**.',
          ],
          screenshots: [
            {
              src: '/playbook/sulam/sulam-approval-order.png',
              caption: 'Halaman Approval Order dengan KPI antrean dan filter status/PIC approval',
            },
            {
              src: '/playbook/sulam/sulam-approval-cards.png',
              caption: 'Kartu tiket Approval Order lengkap dengan progres tanda tangan Level 1–3 dan tombol aksi',
            },
          ],
        },
      ],
    },
    {
      id: 'bab-7-planting-monitoring',
      number: '7',
      title: 'Memantau ringkasan Timur/Barat di Planting Monitoring',
      summary: 'Perbandingan operasional Area Timur (AW01–AW04) dan Area Barat (AW05–AW07), drop harian, dan daftar lokasi W01–W07.',
      roleTabIds: ['all', 'admin', 'approver', 'field'],
      accessByRoleTab: {
        admin: 'Akses Penuh',
        approver: 'Pemantauan Lintas / Wilayah',
        field: 'Pemantauan Wilayah',
      },
      sections: [
        {
          id: 'bab-7-1',
          number: '7.1',
          title: 'Membaca progres Timur/Barat dan grafik distribusi kebutuhan bibit',
          intro: [
            'Menu **Planting Monitoring** merangkum posisi operasional sulam antara **Area Timur (AW01–AW04)** dan **Area Barat (AW05–AW07)** dalam satu tampilan terpadu.',
          ],
          stepsTitle: 'Cara menggunakan:',
          steps: [
            'Buka **Planting Monitoring** dan atur filter **Wilayah** serta status (**Proses** / **Selesai**) di kanan atas.',
            'Bandingkan ringkasan **Progress Drop & Sulam** dan grafik donat **Distribusi Kebutuhan Bibit** (sisa ritase & persentase per spek bibit) antara sisi kiri (**Timur**) dan sisi kanan (**Barat**).',
          ],
          results: [
            'Komposisi sisa kebutuhan bibit per kelas bibit dan persentase realisasi tiap area langsung terlihat tanpa perlu membuka tabel detail satu per satu.',
          ],
          screenshots: [
            {
              src: '/playbook/sulam/sulam-planting-top.png',
              caption: 'Ringkasan Progress Drop & Sulam serta grafik donat Distribusi Kebutuhan Bibit Timur dan Barat',
            },
          ],
        },
        {
          id: 'bab-7-2',
          number: '7.2',
          title: 'Memantau Realisasi Drop Harian, List Order (0 s/d -17), dan List Lokasi W01–W07',
          intro: [
            'Bagian tengah dan bawah **Planting Monitoring** membantu mengecek pengiriman harian serta antrean order paling mendesak.',
          ],
          stepsTitle: 'Cara menggunakan:',
          steps: [
            'Pada widget **Realisasi Drop Sulam Harian**, pilih periode cepat **Hari Ini**, **H-1**, atau **Rentang Periode** untuk memeriksa grafik proporsi drop, grafik batang per wilayah, dan daftar transaksi drop harian.',
            'Pada bagian **List Order Bibit Sulam**, gunakan **Slider Umur Forcing (-17..0)** di sisi kanan judul untuk memantau antrean order Timur dan Barat yang sudah terurut dari umur `0` ke `-17` bulan.',
            'Gulir ke bawah ke bagian **List Lokasi Sulam** untuk melihat tabel ringkas **Order, Drop, Deviasi, Sulam, dan Saldo** per wilayah **W01–W04** (Timur) dan **W05–W07** (Barat).',
          ],
          results: [
            'Petugas kebun dapat segera mengetahui petak mana yang paling mendekati masa forcing tetapi realisasi drop-nya masih tertinggal.',
          ],
          screenshots: [
            {
              src: '/playbook/sulam/sulam-planting-drop.png',
              caption: 'Realisasi Drop Sulam Harian (Hari Ini, H-1, Rentang Periode) dan slider List Order',
            },
            {
              src: '/playbook/sulam/sulam-planting-lists.png',
              caption: 'Tabel List Order Bibit Sulam (urut 0 s/d -17) dan List Lokasi Sulam W01–W07',
            },
          ],
        },
      ],
    },
    {
      id: 'bab-8-master-user',
      number: '8',
      title: 'Mengelola Master Data (5 Submenu) dan Manajemen User',
      summary: 'Pemeliharaan data induk lokasi & transaksi massal, 9 standar spek bibit CD/Fuso, serta pengelolaan akun peran Sulam.',
      roleTabIds: ['all', 'admin'],
      accessByRoleTab: {
        admin: 'Akses Administrator',
      },
      sections: [
        {
          id: 'bab-8-1',
          number: '8.1',
          title: 'Mengelola 5 submenu Master Data dan Master Spek Bibit Sulam',
          intro: [
            'Menu **Master Data** pada Dashboard Sulam terdiri dari 5 submenu referensi dan pemeliharaan massal yang tersinkronisasi otomatis dengan **Form Input** dan **Monitoring Sulam**.',
          ],
          stepsTitle: 'Cara menggunakan:',
          steps: [
            'Pilih tab submenu di bagian atas: **Master Status Lokasi** (tabel induk petak kebun resmi), **Master Data Order Sulam**, **Master Data Drop Bibit**, **Master Data Real Sulam**, atau **Master Data Spek Bibit Sulam**.',
            'Pada tabel transaksi Order, Drop, dan Real Sulam, gunakan filter **Wilayah**, **Nama Penginput**, dan **Rentang Bulan**, lalu manfaatkan tombol **Upload Excel**, **Export**, **Template**, atau **Hapus**.',
            'Pada **Master Data Spek Bibit Sulam**, atur 9 standar spek bibit beserta kapasitas batang per rit untuk unit **CD** dan **Fuso** (**Tambah Spek**, **Edit**, **Hapus**, **Upload**, dan **Export**).',
          ],
          results: [
            'Pengunggahan maupun penghapusan baris di tabel Master Data otomatis menyinkronkan data pada riwayat **Form Input** dan kalkulasi **Monitoring Sulam**.',
            'Perubahan kapasitas CD/Fuso di **Master Spek Bibit Sulam** langsung dipakai sebagai acuan konversi ritase pada **Form Drop Sulam**.',
          ],
          screenshots: [
            {
              src: '/playbook/sulam/sulam-master-data.png',
              caption: 'Menu Master Data Sulam dengan 5 tab submenu, filter Wilayah/Penginput/Bulan, dan aksi Excel',
            },
            {
              src: '/playbook/sulam/sulam-master-spek.png',
              caption: 'Master Data Spek Bibit Sulam berisi 9 standar spek bibit serta kapasitas CD dan Fuso',
            },
          ],
        },
        {
          id: 'bab-8-2',
          number: '8.2',
          title: 'Mengelola akun pengguna dan peran Sulam di Manajemen User',
          intro: [
            'Menu **Manajemen User** mengatur seluruh peran operasional dan persetujuan Dashboard Sulam beserta pembatasan wilayah tugas dan level izin menu.',
          ],
          stepsTitle: 'Cara menggunakan:',
          steps: [
            'Buka menu **Manajemen User** untuk melihat statistik jumlah pengguna per role serta filter/pencarian akun.',
            'Klik **+ Tambah Pengguna Baru** untuk mendaftarkan akun dengan peran Sulam yang sesuai (seperti **Kasie Tanam**, **Kasie Pembibitan**, **Kasbun Wil**, **Kepala Wilayah**, **Ka Bag Planting PG**, **Manajer FM**, atau **Senior Manager**).',
            'Gunakan tombol **Edit** untuk mengatur **Wilayah Tugas** (**AW01–AW07** / **Semua Wilayah**), izin menu per portal (**Edit** vs **View**), serta izin edit/hapus transaksi.',
          ],
          results: [
            'Akun pengguna hanya dapat melihat menu, tombol aksi, dan wilayah kebun yang telah diberikan oleh Administrator.',
          ],
          screenshots: [
            {
              src: '/playbook/sulam/sulam-manajemen-user.png',
              caption: 'Halaman Manajemen User Sulam dengan statistik peran, filter role, dan tombol Edit/Reset/Hapus',
            },
          ],
        },
      ],
    },
    {
      id: 'bab-9-panduan-pengguna',
      number: '9',
      title: 'Membuka Panduan Pengguna di aplikasi',
      summary: 'Membaca panduan per peran, mencari topik dengan sorotan hasil, memperbesar gambar, dan mengunduh PDF langsung di aplikasi.',
      roleTabIds: ['all', 'admin', 'approver', 'field'],
      accessByRoleTab: {
        admin: 'Semua Peran',
        approver: 'Semua Peran',
        field: 'Semua Peran',
      },
      sections: [
        {
          id: 'bab-9-1',
          number: '9.1',
          title: 'Menggunakan fitur Panduan Pengguna dan mengunduh PDF',
          intro: [
            'Seluruh isi playbook ini terintegrasi di dalam Dashboard Sulam agar mudah diakses kapan saja oleh tim kebun maupun pejabat penyetuju.',
          ],
          stepsTitle: 'Cara menggunakan:',
          steps: [
            'Klik foto/inisial akun Anda di pojok kanan atas **Header**, lalu pilih **Panduan Pengguna**.',
            'Pilih tab peran di bagian atas (**Semua Peran**, **Admin & Super Admin**, **Approval**, atau **Penginput & Operasional Lapangan**). Secara bawaan sistem langsung membuka tab yang sesuai dengan peran akun Anda.',
            'Gunakan **Cari panduan** untuk menemukan topik atau tombol tertentu—hasil pencarian menampilkan cuplikan teks yang disorot dan tombol **Kembali ke hasil pencarian**.',
            'Gunakan dropdown **Daftar topik**, tombol **Sebelumnya** / **Berikutnya**, atau **Lihat panduan lengkap** untuk membaca seluruh bab.',
            'Klik gambar untuk memperbesarnya dan klik **Unduh PDF** untuk mengunduh versi PDF lengkap Dashboard Sulam.',
          ],
          results: [
            'Anda dapat membaca panduan secara interaktif per topik maupun mengunduh salinan resmi `.pdf` untuk dibagikan atau dicetak.',
          ],
          screenshots: [
            {
              src: '/playbook/sulam/sulam-panduan-app.png',
              caption: 'Halaman Panduan Pengguna di dalam Dashboard Sulam dengan tab peran, pencarian, dan Unduh PDF',
            },
          ],
        },
      ],
    },
  ],
};
