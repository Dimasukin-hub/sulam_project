'use client';

import React from 'react';
import { Printer, X } from 'lucide-react';

export interface PrintableOrderItem {
  lokasi: string;
  wilayah: string;
  usiaDisplay: string;
  kelasBibit: string;
  ritCD: number;
  ritFuso?: number;
  keterangan: string;
}

export interface GeneratedFormDoc {
  items?: PrintableOrderItem[];
  lokasi: string;
  wilayah: string;
  usiaDisplay: string;
  kelasBibit: string;
  ritCD: number;
  ritFuso?: number;
  keterangan: string;
  dateStr: string;
  pemohonName?: string | null;
  kasbunApprovedByName?: string | null;
  kaDivApprovedByName?: string | null;
  kaBagPlantingApprovedByName?: string | null;
  managerPmApprovedByName?: string | null;
}

interface SulamPrintFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  doc: GeneratedFormDoc | null;
}

function formatKebutuhanRit(cd?: number | string, fuso?: number | string) {
  const numCD = Number(cd) || 0;
  const numFuso = Number(fuso) || 0;
  const parts: string[] = [];
  if (numCD > 0) parts.push(`${numCD} Rit CD`);
  if (numFuso > 0) parts.push(`${numFuso} Rit Fuso`);
  return parts.length > 0 ? parts.join(', ') : '-';
}

function renderStamp(label: string, name?: string | null, stampKey = 'stamp') {
  if (!name) return null;
  const uid = stampKey.replace(/[^a-zA-Z0-9_-]/g, '');
  const dotPatternId = `stampDots-${uid}`;
  const topArcId = `stampTopArc-${uid}`;
  const bottomArcId = `stampBottomArc-${uid}`;
  const centerText = label.toUpperCase() === 'APPROVE' ? 'APPROVED' : label.toUpperCase();

  return (
    <div className="flex flex-col items-center justify-center gap-0.5">
      <svg
        viewBox="0 0 120 120"
        className="w-[78px] h-[78px] -rotate-12 select-none overflow-visible"
        aria-label={centerText}
      >
        <defs>
          <pattern id={dotPatternId} width="4" height="4" patternUnits="userSpaceOnUse">
            <circle cx="1.6" cy="1.6" r="0.85" fill="#059669" fillOpacity="0.28" />
          </pattern>
          {/* Lingkaran teks melengkung atas (searah jarum jam) */}
          <path id={topArcId} d="M 24,60 A 36,36 0 1,1 96,60" />
          {/* Lingkaran teks melengkung bawah (kiri ke kanan, menghadap tegak) */}
          <path id={bottomArcId} d="M 19,63 A 41,41 0 0,0 101,63" />
        </defs>

        {/* Isi tekstur titik bagian dalam */}
        <circle cx="60" cy="60" r="30" fill={`url(#${dotPatternId})`} />

        {/* Ring luar ganda & ring dalam sesuai desain cap */}
        <circle cx="60" cy="60" r="50" fill="none" stroke="#059669" strokeWidth="3.2" />
        <circle cx="60" cy="60" r="45.5" fill="none" stroke="#059669" strokeWidth="1.2" />
        <circle cx="60" cy="60" r="31.5" fill="none" stroke="#059669" strokeWidth="1.3" />

        {/* Teks atas & bawah */}
        <text
          fill="#047857"
          fontSize="8.8"
          fontWeight="800"
          letterSpacing="1.2"
          fontFamily="Arial, Helvetica, sans-serif"
        >
          <textPath href={`#${topArcId}`} startOffset="50%" textAnchor="middle">
            ESTATE PG1
          </textPath>
        </text>
        <text
          fill="#047857"
          fontSize="7.5"
          fontWeight="800"
          letterSpacing="0.8"
          fontFamily="Arial, Helvetica, sans-serif"
        >
          <textPath href={`#${bottomArcId}`} startOffset="50%" textAnchor="middle">
            GREAT GIANT FOODS
          </textPath>
        </text>

        {/* Pita tengah APPROVED dengan latar putih & garis atas-bawah */}
        <rect
          x="3"
          y="46"
          width="114"
          height="28"
          rx="2.5"
          fill="#ffffff"
          fillOpacity="0.96"
        />
        <line x1="4" y1="47.5" x2="116" y2="47.5" stroke="#059669" strokeWidth="2.4" />
        <line x1="4" y1="72.5" x2="116" y2="72.5" stroke="#059669" strokeWidth="2.4" />
        <text
          x="60"
          y="64.5"
          textAnchor="middle"
          fill="#047857"
          fontSize={centerText.length > 8 ? '12.5' : '15.5'}
          fontWeight="900"
          letterSpacing="1.1"
          fontFamily="Arial, Helvetica, sans-serif"
        >
          {centerText}
        </text>
      </svg>
      <span className="text-[9.5px] font-bold text-slate-800 max-w-[140px] truncate">{name}</span>
    </div>
  );
}

/**
 * Shared printable modal for F/NS/PLT/PL.06 used by both Form Order Sulam and Approval Order.
 */
export default function SulamPrintFormModal({ isOpen, onClose, doc }: SulamPrintFormModalProps) {
  if (!isOpen || !doc) return null;

  const rows: PrintableOrderItem[] =
    doc.items && doc.items.length > 0
      ? doc.items
      : [
          {
            lokasi: doc.lokasi,
            wilayah: doc.wilayah,
            usiaDisplay: doc.usiaDisplay,
            kelasBibit: doc.kelasBibit,
            ritCD: doc.ritCD,
            ritFuso: doc.ritFuso,
            keterangan: doc.keterangan,
          },
        ];

  const totalTableRows = Math.max(10, rows.length);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto animate-in fade-in duration-200">
      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #printable-form-order,
          #printable-form-order * {
            visibility: visible !important;
          }
          #printable-form-order {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            padding: 10mm !important;
            box-shadow: none !important;
            border: none !important;
            background: white !important;
            color: black !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>
      <div className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full my-auto overflow-hidden border border-slate-200">
        <div className="no-print flex items-center justify-between px-6 py-4 bg-slate-100 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Printer className="w-5 h-5 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-800">
              Pratinjau Dokumen Cetak Form Order Bibit Sulam (F/NS/PLT/PL.06)
            </h3>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs shadow-xs transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak / Simpan PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
              title="Tutup Pratinjau"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 sm:p-10 bg-white text-black overflow-x-auto">
          <div id="printable-form-order" className="min-w-[760px] mx-auto bg-white text-black font-sans leading-tight">
            <div className="border-2 border-black grid grid-cols-12 items-center">
              <div className="col-span-4 p-2.5 flex items-center gap-2.5 border-r-2 border-black h-full">
                <img
                  src="/assets/Logo GGP.png"
                  alt="Logo Great Giant Pineapple"
                  className="w-12 h-12 object-contain shrink-0"
                />
                <div>
                  <div className="text-[12px] font-black uppercase tracking-tight leading-tight">
                    PT. GREAT GIANT PINEAPPLE
                  </div>
                  <div className="text-[10px] font-semibold text-slate-800 leading-tight">
                    Plantation Group Dept
                  </div>
                </div>
              </div>

              <div className="col-span-5 p-2.5 text-center border-r-2 border-black h-full flex items-center justify-center">
                <h2 className="text-[13px] sm:text-[14px] font-black tracking-wider uppercase text-black">
                  FORM ORDER BIBIT UNTUK SULAM
                </h2>
              </div>

              <div className="col-span-3 text-[9.5px] h-full flex flex-col justify-center divide-y divide-black">
                <div className="flex px-2 py-0.5">
                  <span className="w-20 font-bold">No. Dokumen</span>
                  <span className="font-mono font-bold">: F/NS/PLT/PL.06</span>
                </div>
                <div className="flex px-2 py-0.5">
                  <span className="w-20 font-bold">Rev</span>
                  <span className="font-mono">: 0</span>
                </div>
                <div className="flex px-2 py-0.5">
                  <span className="w-20 font-bold">Page</span>
                  <span className="font-mono">: 1 of 1</span>
                </div>
                <div className="flex px-2 py-0.5">
                  <span className="w-20 font-bold">Date Issue</span>
                  <span className="font-mono">: </span>
                </div>
              </div>
            </div>

            <table className="w-full border-collapse border-2 border-black border-t-0 text-[11px] text-black">
              <thead>
                <tr className="bg-slate-100 text-center font-bold border-b-2 border-black">
                  <th className="border border-black px-1.5 py-2 w-9">No</th>
                  <th className="border border-black px-2 py-2 w-14">Wilayah</th>
                  <th className="border border-black px-2 py-2 w-16">Lokasi</th>
                  <th className="border border-black px-2 py-2 w-16">Plot</th>
                  <th className="border border-black px-2 py-2 w-20">Luas Sulam</th>
                  <th className="border border-black px-2 py-2 w-32">Kelas Bibit</th>
                  <th className="border border-black px-2 py-2 w-36">Kebutuhan Bibit (rit)</th>
                  <th className="border border-black px-2 py-2 w-28">Umur Tanaman</th>
                  <th className="border border-black px-3 py-2">Keterangan</th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: totalTableRows }).map((_, idx) => {
                  const rowNo = idx + 1;
                  const item = rows[idx];
                  return (
                    <tr key={`form-row-${rowNo}`} className="h-8 border-b border-black">
                      <td className="border border-black text-center font-bold px-1">{rowNo}</td>
                      <td className="border border-black text-center font-semibold px-1">
                        {item ? item.wilayah || '' : ''}
                      </td>
                      <td className="border border-black text-center font-black px-1">
                        {item ? item.lokasi || '' : ''}
                      </td>
                      <td className="border border-black text-center px-1"></td>
                      <td className="border border-black text-center px-1"></td>
                      <td className="border border-black text-center font-medium px-1">
                        {item ? item.kelasBibit || '' : ''}
                      </td>
                      <td className="border border-black text-center font-bold px-1">
                        {item ? formatKebutuhanRit(item.ritCD, item.ritFuso) : ''}
                      </td>
                      <td className="border border-black text-center px-1">
                        {item ? item.usiaDisplay || '' : ''}
                      </td>
                      <td className="border border-black text-center px-2 text-[10.5px]">
                        {item ? item.keterangan || '' : ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div className="mt-5 text-right text-[11px] font-medium pr-4">
              <span>Terbanggi Besar, {doc.dateStr}</span>
            </div>

            {/* Header Keterangan Tanda Tangan: Diajukan | Disetujui (1x di tengah Ka Wil & Ka Bag) | Mengetahui */}
            <div className="grid grid-cols-4 gap-6 mt-6 text-center text-[11px]">
              <div className="col-span-1 font-medium text-slate-800">Diajukan,</div>
              <div className="col-span-2 font-medium text-slate-800">Disetujui,</div>
              <div className="col-span-1 font-medium text-slate-800">Mengetahui,</div>
            </div>

            {/* 4 Kolom Tanda Tangan + Stempel Approve */}
            <div className="grid grid-cols-4 gap-6 mt-1 text-center text-[11px]">
              <div className="flex flex-col items-center">
                <div className="h-24 w-full flex flex-col items-center justify-center">
                  {doc.kasbunApprovedByName ? (
                    renderStamp('APPROVED', doc.kasbunApprovedByName, 'kasbun')
                  ) : doc.pemohonName ? (
                    <span className="text-[10px] font-bold text-slate-700 px-2 py-0.5">
                      {doc.pemohonName}
                    </span>
                  ) : null}
                </div>
                <div className="border-b border-black w-32 sm:w-36 mb-1"></div>
                <span className="font-bold text-slate-900">Kasbun Wil</span>
              </div>

              <div className="flex flex-col items-center">
                <div className="h-24 w-full flex flex-col items-center justify-center">
                  {renderStamp('APPROVED', doc.kaDivApprovedByName, 'kawil')}
                </div>
                <div className="border-b border-black w-32 sm:w-36 mb-1"></div>
                <span className="font-bold text-slate-900">Ka Wil</span>
              </div>

              <div className="flex flex-col items-center">
                <div className="h-24 w-full flex flex-col items-center justify-center">
                  {renderStamp('APPROVED', doc.kaBagPlantingApprovedByName, 'kabag')}
                </div>
                <div className="border-b border-black w-32 sm:w-36 mb-1"></div>
                <span className="font-bold text-slate-900">Ka Bag Planting PG</span>
              </div>

              <div className="flex flex-col items-center">
                <div className="h-24 w-full flex flex-col items-center justify-center">
                  {renderStamp('MENGETAHUI', doc.managerPmApprovedByName, 'manager')}
                </div>
                <div className="border-b border-black w-32 sm:w-36 mb-1"></div>
                <span className="font-bold text-slate-900">Manager FE</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
