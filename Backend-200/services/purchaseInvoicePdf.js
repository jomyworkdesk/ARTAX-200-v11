const {
  buildCommercialInvoicePages, COMMERCIAL_INVOICE_SIZE, getPurchasePdfOptions
} = require('./purchaseInvoiceLayout');

const HELVETICA_WIDTH_OVERRIDES = {
  ':': [0.278, 0.333], '/': [0.278, 0.278],
  I: [0.278, 0.278], J: [0.500, 0.556], L: [0.556, 0.611],
  M: [0.833, 0.833], O: [0.778, 0.778], W: [0.944, 0.944],
  f: [0.278, 0.333], i: [0.222, 0.278], j: [0.222, 0.278],
  l: [0.222, 0.278], m: [0.833, 0.889], r: [0.333, 0.389],
  t: [0.278, 0.333], w: [0.722, 0.778]
};

const hasValue = (value) => value !== null && value !== undefined && value !== '';

const cleanText = (value) => {
  if (!hasValue(value)) return '';
  return String(value)
    .replace(/[^\x00-\x7F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const escapePdfText = (value) => cleanText(value)
  .replace(/\\/g, '\\\\')
  .replace(/\(/g, '\\(')
  .replace(/\)/g, '\\)');

const safeFilenamePart = (value, fallback) => {
  const safe = cleanText(value)
    .replace(/[<>:"/\\|?*]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return safe || fallback;
};

const getAttachmentFilename = (target) => {
  const invoiceNo = safeFilenamePart(target.invoice_no, 'Invoice');
  const sellerName = safeFilenamePart(target.seller_name, 'Seller');
  return `${invoiceNo} - ${sellerName}.pdf`;
};

const createPage = () => {
  const commands = [];

  const setColor = (hex) => {
    const clean = hex.replace('#', '');
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    commands.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`);
    commands.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG`);
  };

  const text = (value, x, y, size = 10, font = 'F1', color = '#111827') => {
    if (!hasValue(value)) return;
    setColor(color);
    commands.push('BT');
    commands.push(`/${font} ${size} Tf`);
    commands.push(`${x.toFixed(2)} ${y.toFixed(2)} Td`);
    commands.push(`(${escapePdfText(value)}) Tj`);
    commands.push('ET');
  };

  const textWidth = (value, size = 10, font = 'F1') => {
    const str = cleanText(value);
    const isBold = font === 'F2';
    let width = 0;
    for (let i = 0; i < str.length; i += 1) {
      const c = str.charCodeAt(i);
      const override = HELVETICA_WIDTH_OVERRIDES[str[i]];
      if (override) width += override[isBold ? 1 : 0];
      else if (c >= 48 && c <= 57) width += 0.556;
      else if (c === 46 || c === 44 || c === 32) width += 0.278;
      else if (c === 45) width += 0.333;
      else if (c >= 65 && c <= 90) width += isBold ? 0.7 : 0.667;
      else if (c >= 97 && c <= 122) width += isBold ? 0.6 : 0.5;
      else width += isBold ? 0.6 : 0.556;
    }
    return width * size;
  };

  const rightText = (value, rightX, y, size = 10, font = 'F1', color = '#111827') => {
    if (!hasValue(value)) return;
    text(value, rightX - textWidth(value, size, font), y, size, font, color);
  };

  const centerText = (value, centerX, y, size = 10, font = 'F1', color = '#111827') => {
    if (!hasValue(value)) return;
    text(value, centerX - (textWidth(value, size, font) / 2), y, size, font, color);
  };

  const rect = (x, y, width, height, fillColor) => {
    setColor(fillColor);
    commands.push(`${x.toFixed(2)} ${y.toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re`);
    commands.push('f');
  };

  const line = (x1, y1, x2, y2, color = '#d1d5db', width = 0.6) => {
    setColor(color);
    commands.push(`${width.toFixed(2)} w`);
    commands.push(`${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);
  };

  return { commands, text, textWidth, rightText, centerText, rect, line };
};

const buildPdfBuffer = (pages, { width, height }) => {
  const objects = [];
  const pageObjectNumbers = [];
  const fontRegularObjectNumber = 3;
  const fontBoldObjectNumber = 4;

  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = '';
  objects[fontRegularObjectNumber] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  objects[fontBoldObjectNumber] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>';

  pages.forEach((page) => {
    const pageObjectNumber = objects.length;
    const contentObjectNumber = pageObjectNumber + 1;
    pageObjectNumbers.push(pageObjectNumber);
    const stream = page.commands.join('\n');
    objects[pageObjectNumber] = [
      '<< /Type /Page',
      '/Parent 2 0 R',
      `/MediaBox [0 0 ${width} ${height}]`,
      `/Resources << /Font << /F1 ${fontRegularObjectNumber} 0 R /F2 ${fontBoldObjectNumber} 0 R >> >>`,
      `/Contents ${contentObjectNumber} 0 R`,
      '>>'
    ].join(' ');
    objects[contentObjectNumber] = `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`;
  });

  objects[2] = `<< /Type /Pages /Kids [${pageObjectNumbers.map((number) => `${number} 0 R`).join(' ')}] /Count ${pageObjectNumbers.length} >>`;

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let index = 1; index < objects.length; index += 1) {
    offsets[index] = Buffer.byteLength(pdf, 'latin1');
    pdf += `${index} 0 obj\n${objects[index]}\nendobj\n`;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length}\n`;
  pdf += '0000000000 65535 f \n';
  for (let index = 1; index < objects.length; index += 1) {
    pdf += `${String(offsets[index]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return Buffer.from(pdf, 'latin1');
};

const createPurchaseInvoicePdf = (target) => {
  const rows = Array.isArray(target.purchaseRows) && target.purchaseRows.length
    ? target.purchaseRows
    : [target];
  const firstRow = rows[0];
  const details = {
    ...firstRow,
    ...target,
    invoice_no: firstRow.invoice_no || target.invoice_no || target.InvoiceNo,
    invoice_type_code: firstRow.invoice_type_code || target.invoice_type_code || target.InvoiceType,
    received_at: target.received_at || target.ReceivedAt || firstRow.received_at || firstRow.created_at,
    InstanceIdentifier: target.InstanceIdentifier || firstRow.InstanceIdentifier
  };
  const lineItems = rows.map((row) => ({
    name: row.item_name,
    desc: row.item_description,
    qty: row.invoiced_qty,
    unitName: row.invoiced_qty_uom_code,
    unitDisplayName: row.UnitDisplayName,
    netPrice: row.item_net_price,
    lineNet: row.invoice_line_net_amt,
    lineAllowAmount: row.line_allow_amount,
    lineChargeAmount: row.line_charge_amount,
    taxCat: row.item_vat_cat_code,
    taxCatDisplayName: row.ItemVatCategoryDisplayName,
    taxRate: row.item_vat_rate,
    vatAmntAED: row.vat_line_amt_aed,
    lineAmntAED: row.invoice_line_amt_aed
  }));
  const pages = buildCommercialInvoicePages(createPage, {
    details,
    invoiceNumber: details.invoice_no || '',
    currency: cleanText(details.invoice_currency_code).toUpperCase() || 'AED',
    lineItems,
    ...getPurchasePdfOptions(details)
  });

  return {
    filename: getAttachmentFilename(details),
    content: buildPdfBuffer(pages, COMMERCIAL_INVOICE_SIZE)
  };
};

module.exports = {
  createPurchaseInvoicePdf,
  getAttachmentFilename
};
