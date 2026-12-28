import ExcelJS from 'exceljs';

export interface CenteredExcelColumn {
  header: string;
  key: string;
  width: number;
  numFmt?: string;
}

export interface BuildCenteredExcelParams {
  sheetName: string;
  headerBgArgb: string;
  columns: CenteredExcelColumn[];
  rows: Array<Record<string, string | number | null | undefined>>;
}

/**
 * Build an ExcelJS workbook buffer with center-aligned headers and cells.
 */
export async function buildCenteredExcelBuffer({
  sheetName,
  headerBgArgb,
  columns,
  rows,
}: BuildCenteredExcelParams): Promise<ArrayBuffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'PT GGP - PG1 Monitoring System';
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet(sheetName, {
    views: [{ showGridLines: true }],
  });

  worksheet.columns = columns.map((col) => ({
    header: col.header,
    key: col.key,
    width: col.width,
  }));

  const headerRow = worksheet.getRow(1);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: headerBgArgb },
    };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFD1D5DB' } },
      bottom: { style: 'medium', color: { argb: 'FF9CA3AF' } },
      left: { style: 'thin', color: { argb: 'FFD1D5DB' } },
      right: { style: 'thin', color: { argb: 'FFD1D5DB' } },
    };
  });

  for (const rowData of rows) {
    const row = worksheet.addRow(rowData);
    row.height = 21;
    row.eachCell((cell, colNumber) => {
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.font = { size: 10 };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        left: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        right: { style: 'thin', color: { argb: 'FFE5E7EB' } },
      };
      const fmt = columns[colNumber - 1]?.numFmt;
      if (fmt && typeof cell.value === 'number') {
        cell.numFmt = fmt;
      }
    });
  }

  return workbook.xlsx.writeBuffer();
}
