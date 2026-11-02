const ExcelJS = require('exceljs');

/**
 * Generate a clean, simple, and professional Excel workbook for publications
 */
async function generateScholarExcel(scholar) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Scholar Citations';
  workbook.created = new Date();

  // Primary Sheet: Publications
  const pubSheet = workbook.addWorksheet('Publications', {
    views: [{ showGridLines: true, freezePanes: { ySplit: 1 } }]
  });

  // Simple Column Definitions
  pubSheet.columns = [
    { header: 'Sl No', key: 'slNo', width: 8 },
    { header: 'Paper Title', key: 'title', width: 45 },
    { header: 'Authors', key: 'authors', width: 32 },
    { header: 'Venue / Journal', key: 'venue', width: 30 },
    { header: 'Year', key: 'year', width: 10 },
    { header: 'Citations', key: 'citations', width: 12 },
    { header: 'Scopus', key: 'scopus', width: 12 },
    { header: 'SCIE', key: 'scie', width: 12 },
    { header: 'First conference paper or general papers', key: 'paperType', width: 38 },
    { header: 'Others', key: 'others', width: 22 },
    { header: 'Scholar Link', key: 'url', width: 35 }
  ];

  // Clean, simple header styling
  const headerRow = pubSheet.getRow(1);
  headerRow.height = 26;
  headerRow.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1F4E79' } // Simple classic Excel Navy Blue
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'center' };

  // Border style
  const simpleBorder = {
    top: { style: 'thin', color: { argb: 'FFD1D5DB' } },
    left: { style: 'thin', color: { argb: 'FFD1D5DB' } },
    bottom: { style: 'thin', color: { argb: 'FFD1D5DB' } },
    right: { style: 'thin', color: { argb: 'FFD1D5DB' } }
  };

  // Auto-filter
  pubSheet.autoFilter = 'A1:K1';

  // Alignments
  pubSheet.getColumn('slNo').alignment = { horizontal: 'center', vertical: 'middle' };
  pubSheet.getColumn('year').alignment = { horizontal: 'center', vertical: 'middle' };
  pubSheet.getColumn('citations').alignment = { horizontal: 'right', vertical: 'middle' };
  pubSheet.getColumn('citations').numFmt = '#,##0';
  pubSheet.getColumn('scopus').alignment = { horizontal: 'center', vertical: 'middle' };
  pubSheet.getColumn('scie').alignment = { horizontal: 'center', vertical: 'middle' };
  pubSheet.getColumn('paperType').alignment = { horizontal: 'center', vertical: 'middle' };
  pubSheet.getColumn('others').alignment = { horizontal: 'center', vertical: 'middle' };

  if (scholar.publications && scholar.publications.length > 0) {
    scholar.publications.forEach((pub, index) => {
      const row = pubSheet.addRow({
        slNo: index + 1,
        title: pub.title || 'Untitled',
        authors: pub.authors || '-',
        venue: pub.venue || '-',
        year: pub.year || '-',
        citations: Number(pub.citations) || 0,
        scopus: pub.scopus || 'No',
        scie: pub.scie || 'No',
        paperType: pub.paperType || 'General Paper',
        others: pub.others || '-',
        url: pub.url ? { text: 'View Paper', hyperlink: pub.url } : '-'
      });

      row.height = 20;
      row.alignment = { vertical: 'middle' };

      // Apply simple thin border to all cells in the row
      for (let i = 1; i <= 11; i++) {
        const cell = row.getCell(i);
        cell.border = simpleBorder;
        if (i === 11 && pub.url) {
          cell.font = { color: { argb: 'FF0563C1' }, underline: true };
        }
      }
    });
  }

  // Simple Sheet 2: Scholar Summary
  const summarySheet = workbook.addWorksheet('Author Summary', {
    views: [{ showGridLines: true }]
  });

  summarySheet.columns = [
    { width: 25 },
    { width: 45 }
  ];

  const sumHeader = summarySheet.getRow(1);
  sumHeader.getCell(1).value = 'Field';
  sumHeader.getCell(2).value = 'Details';
  sumHeader.height = 24;
  sumHeader.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sumHeader.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E79' } };

  const summaryData = [
    ['Author Name', scholar.name || 'N/A'],
    ['Affiliation', scholar.affiliation || 'N/A'],
    ['Total Citations', scholar.stats?.citations?.all || 0],
    ['Recent Citations', scholar.stats?.citations?.recent || 0],
    ['h-index', scholar.stats?.hIndex?.all || 0],
    ['i10-index', scholar.stats?.i10Index?.all || 0],
    ['Total Publications', scholar.publications ? scholar.publications.length : 0],
    ['Exported Date', new Date().toLocaleDateString()]
  ];

  summaryData.forEach(([k, v]) => {
    const r = summarySheet.addRow([k, v]);
    r.height = 20;
    r.getCell(1).font = { bold: true };
    r.getCell(1).border = simpleBorder;
    r.getCell(2).border = simpleBorder;
  });

  return workbook;
}

/**
 * Generate simple CSV text for publications
 */
function generatePublicationsCsv(scholar) {
  const headers = [
    'Sl No',
    'Paper Title',
    'Authors',
    'Venue / Journal',
    'Year',
    'Citations',
    'Scopus',
    'SCIE',
    'First conference paper or general papers',
    'Others',
    'Scholar Link'
  ];
  const rows = [headers];

  if (scholar.publications) {
    scholar.publications.forEach((p, idx) => {
      rows.push([
        idx + 1,
        `"${(p.title || '').replace(/"/g, '""')}"`,
        `"${(p.authors || '').replace(/"/g, '""')}"`,
        `"${(p.venue || '').replace(/"/g, '""')}"`,
        p.year || '',
        p.citations || 0,
        `"${p.scopus || 'No'}"`,
        `"${p.scie || 'No'}"`,
        `"${(p.paperType || 'General Paper').replace(/"/g, '""')}"`,
        `"${(p.others || '-').replace(/"/g, '""')}"`,
        `"${(p.url || '').replace(/"/g, '""')}"`
      ]);
    });
  }

  return rows.map(r => r.join(',')).join('\n');
}

module.exports = {
  generateScholarExcel,
  generatePublicationsCsv
};
