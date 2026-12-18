const ExcelJS = require('exceljs');

/**
 * Generate a clean, simple, and professional Excel workbook for publications & indexing
 */
async function generateScholarExcel(scholar) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Scholar Citations';
  workbook.created = new Date();

  const pubSheet = workbook.addWorksheet('Publications', {
    views: [{ showGridLines: true, freezePanes: { ySplit: 1 } }]
  });

  pubSheet.columns = [
    { header: 'Sl No', key: 'slNo', width: 8 },
    { header: 'Paper Title', key: 'title', width: 45 },
    { header: 'Authors', key: 'authors', width: 32 },
    { header: 'Venue / Journal', key: 'venue', width: 34 },
    { header: 'ISSN', key: 'issn', width: 14 },
    { header: 'Publisher', key: 'publisher', width: 20 },
    { header: 'Year', key: 'year', width: 10 },
    { header: 'Citations', key: 'citations', width: 12 },
    { header: 'Scopus', key: 'scopus', width: 10 },
    { header: 'SCIE', key: 'scie', width: 10 },
    { header: 'Quartile', key: 'quartile', width: 10 },
    { header: 'Paper Type', key: 'paperType', width: 22 },
    { header: 'Verification Source', key: 'indexingStatus', width: 26 },
    { header: 'Scholar Link', key: 'url', width: 35 }
  ];

  const headerRow = pubSheet.getRow(1);
  headerRow.height = 26;
  headerRow.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1F4E79' }
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'center' };

  const simpleBorder = {
    top: { style: 'thin', color: { argb: 'FFD1D5DB' } },
    left: { style: 'thin', color: { argb: 'FFD1D5DB' } },
    bottom: { style: 'thin', color: { argb: 'FFD1D5DB' } },
    right: { style: 'thin', color: { argb: 'FFD1D5DB' } }
  };

  pubSheet.autoFilter = 'A1:N1';

  pubSheet.getColumn('slNo').alignment = { horizontal: 'center', vertical: 'middle' };
  pubSheet.getColumn('issn').alignment = { horizontal: 'center', vertical: 'middle' };
  pubSheet.getColumn('year').alignment = { horizontal: 'center', vertical: 'middle' };
  pubSheet.getColumn('citations').alignment = { horizontal: 'right', vertical: 'middle' };
  pubSheet.getColumn('citations').numFmt = '#,##0';
  pubSheet.getColumn('scopus').alignment = { horizontal: 'center', vertical: 'middle' };
  pubSheet.getColumn('scie').alignment = { horizontal: 'center', vertical: 'middle' };
  pubSheet.getColumn('quartile').alignment = { horizontal: 'center', vertical: 'middle' };
  pubSheet.getColumn('paperType').alignment = { horizontal: 'center', vertical: 'middle' };
  pubSheet.getColumn('indexingStatus').alignment = { horizontal: 'center', vertical: 'middle' };

  const pubs = Array.isArray(scholar.publications) ? scholar.publications : [];

  pubs.forEach((pub, index) => {
    const row = pubSheet.addRow({
      slNo: index + 1,
      title: pub.title || 'Untitled',
      authors: pub.authors || '-',
      venue: pub.fullVenue || pub.venue || '-',
      issn: pub.issn || '-',
      publisher: pub.publisher || '-',
      year: pub.year || '-',
      citations: Number(pub.citations) || 0,
      scopus: pub.scopus || 'No',
      scie: pub.scie || 'No',
      quartile: pub.quartile || '-',
      paperType: pub.paperType || 'Others',
      indexingStatus: pub.indexingStatus || 'Heuristic Estimate',
      url: pub.url ? { text: 'View Paper', hyperlink: pub.url } : '-'
    });

    row.height = 20;
    row.alignment = { vertical: 'middle' };

    for (let i = 1; i <= 14; i++) {
      const cell = row.getCell(i);
      cell.border = simpleBorder;
      if (i === 14 && pub.url) {
        cell.font = { color: { argb: 'FF0563C1' }, underline: true };
      }
    }
  });

  // Sheet 2: Scholar & Indexing Summary
  const summarySheet = workbook.addWorksheet('Author Summary', {
    views: [{ showGridLines: true }]
  });

  summarySheet.columns = [
    { width: 28 },
    { width: 45 }
  ];

  const sumHeader = summarySheet.getRow(1);
  sumHeader.getCell(1).value = 'Field';
  sumHeader.getCell(2).value = 'Details';
  sumHeader.height = 24;
  sumHeader.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sumHeader.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E79' } };

  const scopusCount = pubs.filter(p => p.scopus === 'Yes').length;
  const scieCount = pubs.filter(p => p.scie === 'Yes').length;
  const confCount = pubs.filter(p => p.paperType === 'Conference Paper').length;

  const summaryData = [
    ['Author Name', scholar.name || 'N/A'],
    ['Affiliation', scholar.affiliation || 'N/A'],
    ['Data Source', scholar.source || 'Google Scholar'],
    ['Total Citations', scholar.stats?.citations?.all || 0],
    ['Recent Citations', scholar.stats?.citations?.recent || 0],
    ['h-index', scholar.stats?.hIndex?.all || 0],
    ['i10-index', scholar.stats?.i10Index?.all || 0],
    ['Total Publications', pubs.length],
    ['Scopus Indexed Papers', scopusCount],
    ['SCIE Indexed Papers', scieCount],
    ['Conference Papers', confCount],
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
 * Generate CSV text for publications including SCIE/Scopus metadata
 */
function generatePublicationsCsv(scholar) {
  const headers = [
    'Sl No',
    'Paper Title',
    'Authors',
    'Venue / Journal',
    'ISSN',
    'Publisher',
    'Year',
    'Citations',
    'Scopus',
    'SCIE',
    'Quartile',
    'Paper Type',
    'Verification Source',
    'Scholar Link'
  ];
  const rows = [headers];

  if (scholar.publications) {
    scholar.publications.forEach((p, idx) => {
      rows.push([
        idx + 1,
        `"${(p.title || '').replace(/"/g, '""')}"`,
        `"${(p.authors || '').replace(/"/g, '""')}"`,
        `"${(p.fullVenue || p.venue || '').replace(/"/g, '""')}"`,
        `"${(p.issn || '-').replace(/"/g, '""')}"`,
        `"${(p.publisher || '-').replace(/"/g, '""')}"`,
        p.year || '',
        p.citations || 0,
        `"${p.scopus || 'No'}"`,
        `"${p.scie || 'No'}"`,
        `"${p.quartile || '-'}"`,
        `"${(p.paperType || 'Others').replace(/"/g, '""')}"`,
        `"${(p.indexingStatus || 'Heuristic Estimate').replace(/"/g, '""')}"`,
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
