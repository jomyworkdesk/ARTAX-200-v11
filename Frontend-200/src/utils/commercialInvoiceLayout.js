export const COMMERCIAL_INVOICE_SIZE = { width: 841.89, height: 595.28 };

const MARGIN = 28;
const RIGHT = COMMERCIAL_INVOICE_SIZE.width - MARGIN;
const CENTER = COMMERCIAL_INVOICE_SIZE.width / 2;
const TITLE_Y = COMMERCIAL_INVOICE_SIZE.height - 29;
const CONTINUATION_TOP = TITLE_Y - 39;
const CONTENT_BOTTOM = 48;
const INK = '#111111';
const GRAY = '#d0d0d0';
const COMMERCIAL_INVOICE_TITLE = 'COMMERCIAL INVOICE';
const FONT_SIZE = 6.8;
const LINE_HEIGHT = 8;
const TABLE_HEADER_HEIGHT = 34;
const TOTAL_LABEL_X = 553;
const TOTAL_VALUE_X = 683;
const TOTAL_VALUE_WIDTH = RIGHT - TOTAL_VALUE_X - 2;

const firstValue = (...values) => values.find((value) =>
  value !== null && value !== undefined && String(value).trim() !== ''
) ?? '';

const formatDate = (value) => {
  if (!firstValue(value)) return '';
  const isoDate = String(value).match(/^\d{4}-\d{2}-\d{2}/);
  if (isoDate) return isoDate[0];
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
};

export const getPurchasePdfOptions = (details, invoice) => {
  const typeCode = firstValue(details?.invoice_type_code, details?.InvoiceType, details?.EInvoiceType);
  const received = firstValue(details?.received_at, details?.ReceivedAt, invoice?.ReceivedAt, details?.created_at);
  const receivedDate = received === '' ? null : new Date(received);
  const receivedText = receivedDate && !Number.isNaN(receivedDate.getTime())
    ? new Intl.DateTimeFormat('en-AE', {
      timeZone: 'Asia/Dubai',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }).format(receivedDate)
    : '';
  const subtotal = {
    categoryId: firstValue(details?.vat_cat_code, details?.VatCategory),
    categoryDisplayName: firstValue(details?.VatCategoryDisplayName),
    percent: firstValue(details?.vat_cat_rate, details?.ItemVatPrice),
    taxableAmount: firstValue(details?.vat_cat_taxable_amt, details?.InvTotExcl),
    taxAmount: firstValue(details?.vat_cat_tax_amt, details?.invoice_total_tax_amt, details?.InvTotTax)
  };

  return {
    title: String(typeCode).trim() === '381' ? 'PURCHASE RETURN' : 'PURCHASE INVOICE',
    headerFields: [
      ['Received Date & Time', receivedText],
      ['Instance Identifier', firstValue(details?.InstanceIdentifier, invoice?.InstanceIdentifier)],
      ['Reference No.', firstValue(details?.ReferenceNumber, invoice?.ReferenceNumber)]
    ].filter(([, value]) => value !== ''),
    vatBreakdown: Object.values(subtotal).some((value) => value !== '') ? [subtotal] : []
  };
};

const formatNumber = (value, minimumFractionDigits = 2, maximumFractionDigits = minimumFractionDigits) => {
  if (firstValue(value) === '') return '';
  const number = Number(value);
  return Number.isFinite(number)
    ? number.toLocaleString('en-AE', { minimumFractionDigits, maximumFractionDigits })
    : String(value);
};

const smallNumbers = [
  'Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen'
];
const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const scales = ['', 'Thousand', 'Million', 'Billion', 'Trillion', 'Quadrillion'];

const integerInWords = (number) => {
  if (number < 20) return smallNumbers[number];
  if (number < 100) return [tens[Math.floor(number / 10)], number % 10 && smallNumbers[number % 10]].filter(Boolean).join(' ');
  if (number < 1000) {
    return [smallNumbers[Math.floor(number / 100)], 'Hundred', number % 100 && integerInWords(number % 100)]
      .filter(Boolean).join(' ');
  }
  const scale = Math.floor((String(number).length - 1) / 3);
  const divisor = 1000 ** scale;
  return [integerInWords(Math.floor(number / divisor)), scales[scale], number % divisor && integerInWords(number % divisor)]
    .filter(Boolean).join(' ');
};

const amountInWords = (amount, currency) => {
  if (firstValue(amount) === '' || !Number.isFinite(Number(amount))) return '';
  const number = Number(amount);
  const [major, minor] = formatNumber(Math.abs(number)).replace(/,/g, '').split('.').map(Number);
  if (!Number.isSafeInteger(major)) return '';
  const unit = currency === 'AED' ? (major === 1 ? 'Dirham' : 'Dirhams') : currency;
  const fraction = currency === 'AED' ? 'Fils' : 'Hundredths';
  return [
    number < 0 && 'Minus',
    integerInWords(major),
    unit,
    minor > 0 && `and ${integerInWords(minor)} ${fraction}`,
    'Only'
  ].filter(Boolean).join(' ');
};

const wrap = (page, value, width, font = 'F1') => {
  const lines = [];
  let line = '';
  for (const word of String(firstValue(value)).trim().split(/\s+/)) {
    const combined = line ? `${line} ${word}` : word;
    if (page.textWidth(combined, FONT_SIZE, font) <= width) {
      line = combined;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    for (const character of word) {
      if (line && page.textWidth(line + character, FONT_SIZE, font) > width) {
        lines.push(line);
        line = '';
      }
      line += character;
    }
  }
  return [...lines, line];
};

const drawLines = (page, lines, x, width, y, font = 'F1', align = 'left') => {
  lines.forEach((line, index) => {
    const baseline = y - index * LINE_HEIGHT;
    if (align === 'right') page.rightText(line, x + width, baseline, FONT_SIZE, font, INK);
    else if (align === 'center') page.centerText(line, x + width / 2, baseline, FONT_SIZE, font, INK);
    else page.text(line, x, baseline, FONT_SIZE, font, INK);
  });
};

const drawFields = (page, rows, x, width, labelWidth, y) => {
  for (const [label, value, gap = 0] of rows) {
    const labelLines = wrap(page, label, labelWidth - 4);
    const valueWidth = width - labelWidth - 4;
    const valueLines = wrap(page, value, valueWidth);
    drawLines(page, labelLines, x, labelWidth, y);
    page.text(':', x + labelWidth, y, FONT_SIZE, 'F1', INK);
    drawLines(page, valueLines, x + labelWidth + 4, valueWidth, y);
    y -= 12 + (Math.max(labelLines.length, valueLines.length) - 1) * LINE_HEIGHT + gap;
  }
  return y;
};

const drawTitle = (page, title) => {
  const titleWidth = page.textWidth(title, 15, 'F2');
  page.centerText(title, CENTER, TITLE_Y, 15, 'F2', INK);
  page.line(CENTER - titleWidth / 2, TITLE_Y - 2, CENTER + titleWidth / 2, TITLE_Y - 2, INK, 0.7);
};

const drawHeader = (page, { details, invoice, invoiceNumber, currency, title, headerFields }) => {
  const field = (...keys) => firstValue(...keys.map((key) => details?.[key]));
  const address = (prefix, aliases) => [
    field(`${prefix}_addr_line1`, `${aliases}Addressline1`),
    field(`${prefix}_addr_line2`, `${aliases}Addressline2`),
    field(`${prefix}_addr_line3`, `${aliases}Addressline3`),
    field(`${prefix}_city`, `${aliases}City`),
    field(`${prefix}_country_subdivision`, `${aliases}CountrySubdivision`),
    field(`${prefix}_post_code`, `${aliases}PostCode`),
    field(`${prefix}_country_code`, `${aliases}CountryCode`, `${aliases}Country`)
  ].filter(Boolean).join(', ');
  const electronicAddress = (prefix) => [
    field(`${prefix}_elec_scheme_id`), field(`${prefix}_elec_address`)
  ].filter(Boolean).join(' : ');
  const period = [
    formatDate(field('invoice_period_start')), formatDate(field('invoice_period_end'))
  ].filter(Boolean).join(' to ');
  const transactionCode = field('invoice_txn_type_code', 'TransactionCode');
  const transactionType = field('InvoiceTransactionTypeDisplayName') ||
    (transactionCode === '' ? '' : String(transactionCode).padStart(8, '0'));
  const top = TITLE_Y - 14;
  const leftX = MARGIN + 2;
  const rightX = 553;
  const rightWidth = RIGHT - rightX;

  drawTitle(page, title);
  page.text('SELLER:', leftX, top, FONT_SIZE, 'F2', INK);
  const sellerBottom = drawFields(page, [
    ['Name', field('seller_name', 'SellerName'), 15],
    ['Tax Registration Number (TRN)', field('seller_vat_id', 'SellerTaxIdentifier', 'SellerTaxId')],
    ['Supplier legal registration number', field('seller_legal_reg_id')],
    ['Supplier legal registration type', field('seller_legal_reg_type')],
    ['Authority Name', field('seller_authority_name')],
    ['Address', address('seller', 'Seller')],
    ['Email Address', field('seller_contact_email')],
    ['Electronic address', electronicAddress('seller')]
  ], leftX, 300, 131, top - 20);
  const identifiersBottom = drawFields(page, [
    ['Business Process type', field('business_process_type')],
    ['Specification Identifier', field('spec_identifier')],
    ...headerFields
  ], 350, 196, 72, top);
  const invoiceBottom = drawFields(page, [
    ['Invoice Number', invoiceNumber, 8],
    ['Invoice Issue Date', formatDate(field('invoice_issue_date', 'InvoiceIssueDate')), 16],
    ['Invoice Type', field('InvoiceTypeDisplayName', 'invoice_type_code')],
    ['Invoice Currency Code', currency],
    ['VAT Currency Code', field('tax_account_currency')],
    ['Payment Due Date', formatDate(field('payment_due_date', 'InvoicePaymentDueDate'))],
    ['Invoice Transaction Type', transactionType, 8],
    ['UUID', field('unique_identifier_no', 'UUID')]
  ], rightX, rightWidth, 131, top);

  const divider = Math.min(sellerBottom, identifiersBottom, invoiceBottom) + 4;
  page.line(MARGIN, divider, RIGHT, divider, INK, 0.6);
  const nextTop = divider - 13;
  page.text('BUYER:', leftX, nextTop, FONT_SIZE, 'F2', INK);
  const buyerBottom = drawFields(page, [
    ['Name', firstValue(field('buyer_name', 'BuyerName'), invoice?.Customer)],
    ['Tax Registration Number (TRN)', field('buyer_vat_id', 'BuyerTaxIdentifier', 'BuyerTaxId')],
    ['Buyer Legal Registration Number', field('buyer_legal_reg_id')],
    ['Buyer Legal Registration Type', field('buyer_legal_reg_type')],
    ['Authority name', field('buyer_authority_name')],
    ['Address', address('buyer', 'Buyer')],
    ['Contact number', field('buyer_contact_phone')],
    ['Email address', field('buyer_contact_email')],
    ['Electronic address', electronicAddress('buyer')]
  ], leftX, 300, 131, nextTop - 12);
  page.text('OTHER INFORMATION:', rightX, nextTop, FONT_SIZE, 'F2', INK);
  const otherBottom = drawFields(page, [
    ['VAT Point Date', formatDate(field('vat_tax_point_date'))],
    ['Currency Exchange Rate', field('calculation_rate')],
    ['Frequency of Billing', field('billing_frequency')],
    ['Billing Period', period]
  ], rightX, rightWidth, 131, nextTop - 12);
  page.text('PAYMENT INFORMATION', rightX, otherBottom - 12, FONT_SIZE, 'F2', INK);
  const paymentBottom = drawFields(page, [
    ['Payment Mode', field('PaymentTypeDisplayName', 'payment_means_type_code', 'PaymentType', 'payment_means_text')],
    ["Supplier's Bank Account Number", field('payment_account_id')],
    ['Payment Terms', field('payment_terms')]
  ], rightX, rightWidth, 131, otherBottom - 32);
  return Math.min(buyerBottom, paymentBottom) - 2;
};

const positionColumns = (definitions) => {
  let x = MARGIN;
  return definitions.map(([heading, width, align, currency]) => {
    const column = { heading, x, width, align, currency };
    x += width;
    return column;
  });
};

const itemColumns = (currency, details) => positionColumns([
  ['No.', 43, 'center'], ['Item Name', 61, 'center'], ['Item Description', 90, 'center'],
  ['Quantity', 57, 'right'], ['Unit of\nMeasurement', 62, 'right'],
  ['Net Price', 57, 'right', currency], ['Line Net\nAmount', 56, 'right', currency],
  ['Allowance\nAmount', 67, 'right', currency], ['Charge\nAmount', 57, 'right', currency],
  ['Tax Type', 57, 'right'], ['Tax Rate %', 45, 'right'],
  ['Tax Amount', 67, 'right', String(firstValue(details?.source_currency_code, 'AED')).trim().toUpperCase()],
  ['Gross Amount', RIGHT - MARGIN - 719, 'right', String(firstValue(details?.source_currency_code, 'AED')).trim().toUpperCase()]
]);
const vatColumns = positionColumns([
  ['Tax Type', 68, 'center'], ['Taxable Amount', 68, 'right'],
  ['Tax Rate(%)', 59, 'right'], ['VAT Amount', 60, 'right']
]);

const drawGrid = (page, columns, top, height, fill = null) => {
  const last = columns[columns.length - 1];
  const right = last.x + last.width;
  const bottom = top - height;
  if (fill) page.rect(MARGIN, bottom, right - MARGIN, height, fill);
  page.line(MARGIN, top, right, top, INK, 0.55);
  page.line(MARGIN, bottom, right, bottom, INK, 0.55);
  columns.forEach(({ x }) => page.line(x, top, x, bottom, INK, 0.55));
  page.line(right, top, right, bottom, INK, 0.55);
};

const drawItemHeader = (page, columns, top) => {
  drawGrid(page, columns, top, TABLE_HEADER_HEIGHT, GRAY);
  for (const { heading, x, width, currency } of columns) {
    const lines = heading.split('\n');
    const height = currency ? 21 : TABLE_HEADER_HEIGHT;
    drawLines(page, lines, x, width, top - (height - (lines.length - 1) * LINE_HEIGHT) / 2 - 2, 'F2', 'center');
    if (currency) {
      page.line(x, top - 21, x + width, top - 21, INK, 0.55);
      page.centerText(currency, x + width / 2, top - 30, FONT_SIZE, 'F2', INK);
    }
  }
};

const wrapCells = (page, columns, values) => values.map((value, index) =>
  wrap(page, value, columns[index].width - 6)
);
const drawCells = (page, columns, cells, y) => {
  columns.forEach(({ x, width, align }, index) => drawLines(page, cells[index], x + 3, width - 6, y, 'F1', align));
};

const getTotals = (page, details, currency) => {
  const inclusive = firstValue(details?.invoice_total_with_tax, details?.InvTotIncl);
  const payable = details?.amount_due;
  return [
    ['Total Net Amount', details?.invoice_line_net_total],
    ['(LESS): Total Document Level Allowances', details?.total_doc_allowances],
    ['ADD: Total Document Level Charges', details?.total_doc_charges],
    ['Total Excluding VAT', firstValue(details?.invoice_total_without_tax, details?.InvTotExcl), true],
    ['Total VAT Amount', firstValue(details?.invoice_total_tax_amt, details?.InvTotTax)],
    ['Total Including VAT', inclusive, true],
    ['(LESS): Paid Amount', details?.paid_amount, false, 'F1'],
    ['ADD: Rounding Amount', details?.rounding_amount, false, 'F1'],
    ['Total Payable Amount', payable, true]
  ].map(([label, amount, rule, font = 'F2']) => {
    const formatted = formatNumber(amount);
    return { label, value: formatted ? `${formatted} ${currency}` : '', rule, font };
  }).concat({ label: 'Amount in Words', value: amountInWords(payable, currency), rule: true, font: 'F2' })
    .map(({ label, value, rule, font }) => {
      const labelLines = wrap(page, label, TOTAL_VALUE_X - TOTAL_LABEL_X - 4, font);
      const valueLines = wrap(page, value, TOTAL_VALUE_WIDTH);
      const height = 12 + (Math.max(labelLines.length, valueLines.length) - 1) * LINE_HEIGHT;
      return { labelLines, valueLines, rule, font, height };
    });
};

const drawSummary = (page, top, totals, vatBreakdown, addPage) => {
  let y = top - 13;
  for (const { labelLines, valueLines, rule, font, height } of totals) {
    if (rule) page.line(TOTAL_VALUE_X, y + 6, RIGHT, y + 6, INK, 1.7);
    drawLines(page, labelLines, TOTAL_LABEL_X, TOTAL_VALUE_X - TOTAL_LABEL_X, y, font);
    drawLines(page, valueLines, TOTAL_VALUE_X, TOTAL_VALUE_WIDTH, y, 'F1', 'right');
    y -= height;
  }

  const vatHeader = () => {
    page.text('VAT BREAKDOWN', MARGIN + 2, top - 13, FONT_SIZE, 'F2', INK);
    const headerTop = top - 20;
    drawGrid(page, vatColumns, headerTop, 13, GRAY);
    vatColumns.forEach(({ heading, x: columnX }) => page.text(heading, columnX + 3, headerTop - 9, FONT_SIZE, 'F2', INK));
    return headerTop - 13;
  };

  y = vatHeader();
  for (const row of vatBreakdown) {
    const cells = wrapCells(page, vatColumns, [
      firstValue(row.categoryDisplayName, row.categoryId),
      formatNumber(row.taxableAmount), formatNumber(row.percent), formatNumber(row.taxAmount)
    ]);
    const height = Math.max(13, Math.max(...cells.map((cell) => cell.length)) * LINE_HEIGHT + 4);
    if (y - height < CONTENT_BOTTOM) {
      page = addPage();
      top = CONTINUATION_TOP;
      y = vatHeader();
    }
    drawGrid(page, vatColumns, y, height);
    drawCells(page, vatColumns, cells, y - 9);
    y -= height;
  }
};

export const buildCommercialInvoicePages = (createPage, {
  details, invoice, invoiceNumber, currency, lineItems = [], vatBreakdown = [],
  title: fallbackTitle = COMMERCIAL_INVOICE_TITLE, headerFields = []
}) => {
  const title = firstValue(details?.InvoiceTypeDisplayName, fallbackTitle);
  const pages = [createPage()];
  let page = pages[0];
  const columns = itemColumns(currency, details);
  const addPage = () => {
    page = createPage();
    pages.push(page);
    drawTitle(page, title);
    page.rightText(`Invoice Number: ${invoiceNumber}`, RIGHT, TITLE_Y - 18, FONT_SIZE, 'F1', INK);
    return page;
  };
  let y = drawHeader(page, { details, invoice, invoiceNumber, currency, title, headerFields });
  const startTable = () => {
    drawItemHeader(page, columns, y);
    y -= TABLE_HEADER_HEIGHT;
  };
  const continueTable = () => {
    addPage();
    y = CONTINUATION_TOP;
    startTable();
  };

  if (y - TABLE_HEADER_HEIGHT - 21 < CONTENT_BOTTOM) continueTable();
  else startTable();

  lineItems.forEach((line, index) => {
    const cells = wrapCells(page, columns, [
      index + 1, firstValue(line.name), firstValue(line.desc), formatNumber(line.qty, 3, 6),
      firstValue(line.unitDisplayName, line.unitName), formatNumber(line.netPrice), formatNumber(line.lineNet),
      formatNumber(line.lineAllowAmount), formatNumber(line.lineChargeAmount),
      firstValue(line.taxCatDisplayName, line.taxCat),
      formatNumber(line.taxRate), formatNumber(line.vatAmntAED), formatNumber(line.lineAmntAED)
    ]);
    const lines = Math.max(...cells.map((cell) => cell.length));
    const rowHeight = Math.max(21, lines * LINE_HEIGHT + 5);
    const continuationSpace = CONTINUATION_TOP - TABLE_HEADER_HEIGHT - CONTENT_BOTTOM;
    if (y - rowHeight < CONTENT_BOTTOM && rowHeight <= continuationSpace) continueTable();

    for (let offset = 0; offset < lines;) {
      if (y - 21 < CONTENT_BOTTOM) continueTable();
      const count = Math.min(lines - offset, Math.floor((y - CONTENT_BOTTOM - 5) / LINE_HEIGHT));
      const height = Math.max(21, count * LINE_HEIGHT + 5);
      drawGrid(page, columns, y, height);
      drawCells(page, columns, cells.map((cell) => cell.slice(offset, offset + count)), y - 9);
      y -= height;
      offset += count;
    }
  });

  const totals = getTotals(page, details, currency);
  const totalsHeight = 13 + totals.reduce((height, row) => height + row.height, 0);
  if (y - totalsHeight < CONTENT_BOTTOM) {
    addPage();
    y = CONTINUATION_TOP;
  }
  drawSummary(page, y, totals, vatBreakdown, addPage);
  pages.forEach((pdfPage, index) =>
    pdfPage.centerText(`Page ${index + 1} of ${pages.length}`, CENTER, 30, 8, 'F1', INK)
  );
  return pages;
};
