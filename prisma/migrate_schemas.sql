-- Idempotent PostgreSQL Multi-Schema Migration
-- Memindahkan tabel dari schema `public` ke `labita`, `gorong_gorong`, dan `sulam`.
-- Tabel bersama (`User`, `MasterStatusLokasi`) tetap berada di schema `public`.
-- Aman dijalankan ulang: hanya memindahkan tabel yang masih berada di `public` dan belum ada di schema tujuan.

BEGIN;

CREATE SCHEMA IF NOT EXISTS "labita";
CREATE SCHEMA IF NOT EXISTS "gorong_gorong";
CREATE SCHEMA IF NOT EXISTS "sulam";

DO $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN
    SELECT * FROM (VALUES
      -- Labita (9 tabel)
      ('Land', 'labita'),
      ('LandActivity', 'labita'),
      ('MonthlySummary', 'labita'),
      ('SeedSummary', 'labita'),
      ('StageStockSummary', 'labita'),
      ('LandStageStock', 'labita'),
      ('Planting', 'labita'),
      ('PlantingDetail', 'labita'),
      ('StokLahanMaster', 'labita'),
      -- Gorong-Gorong (10 tabel)
      ('MasterWaterlogging', 'gorong_gorong'),
      ('MasterSapGorongGorong', 'gorong_gorong'),
      ('TransaksiGorongGorong', 'gorong_gorong'),
      ('LokasiOrderGorongGorong', 'gorong_gorong'),
      ('LokasiBelumOrderGorongGorong', 'gorong_gorong'),
      ('MasterDataOrderGorongGorong', 'gorong_gorong'),
      ('MasterDataDropGorongGorong', 'gorong_gorong'),
      ('MasterDataPasangManual', 'gorong_gorong'),
      ('MasterDataPindahGorongGorong', 'gorong_gorong'),
      ('GorongPriorityConfig', 'gorong_gorong'),
      -- Sulam (11 tabel)
      ('MasterSpekBibitSulam', 'sulam'),
      ('ListSulam', 'sulam'),
      ('MasterDataOrderSulam', 'sulam'),
      ('MasterDataDropBibitSulam', 'sulam'),
      ('MasterDataRealSulam', 'sulam'),
      ('FormTiketOrderSulam', 'sulam'),
      ('FormExceptionLetterSulam', 'sulam'),
      ('FormDropSulam', 'sulam'),
      ('FormRealisasiSulam', 'sulam'),
      ('SulamPriorityConfig', 'sulam'),
      ('SulamWaApprovalToken', 'sulam')
    ) AS t(tbl_name, target_schema)
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = rec.tbl_name
    ) AND NOT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = rec.target_schema AND table_name = rec.tbl_name
    ) THEN
      EXECUTE format('ALTER TABLE public.%I SET SCHEMA %I', rec.tbl_name, rec.target_schema);
    END IF;
  END LOOP;
END $$;

COMMIT;
