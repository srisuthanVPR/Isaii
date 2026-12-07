// Zero-dependency printable PDF exporter using browser print-to-PDF dialog.
const esc = (v) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function openPrintableDocument({ title, subtitle, metaRows = [], tableHeaders = [], tableRows = [], totals = [], footerNote = '' }) {
  const win = window.open('', '_blank', 'width=860,height=740');
  if (!win) {
    window.print();
    return;
  }

  const metaHtml = metaRows
    .map(
      ([k, v]) =>
        `<div><span style="color:#64748b;font-size:11px;">${esc(k)}:</span> <strong style="font-size:12px;">${esc(v)}</strong></div>`
    )
    .join('');

  const headerHtml = tableHeaders.map((h) => `<th style="text-align:left;padding:8px;border-bottom:2px solid #cbd5e1;">${esc(h)}</th>`).join('');
  const bodyHtml = tableRows
    .map(
      (row) =>
        `<tr>${row
          .map((cell) => `<td style="padding:8px;border-bottom:1px solid #e2e8f0;font-size:12px;">${esc(cell)}</td>`)
          .join('')}</tr>`
    )
    .join('');

  const totalsHtml = totals
    .map(
      ([k, v, bold]) =>
        `<div style="display:flex;justify-content:space-between;padding:4px 0;font-size:${bold ? '14px' : '12px'};font-weight:${bold ? '700' : '500'};">
          <span>${esc(k)}</span><span>${esc(v)}</span>
        </div>`
    )
    .join('');

  win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${esc(title)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; margin: 32px; }
    .header { display:flex; justify-content:space-between; align-items:flex-start; border-bottom: 2px solid #14532d; padding-bottom: 14px; margin-bottom: 18px; }
    .brand { color:#14532d; font-size:20px; font-weight:800; }
    .meta { display:grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap:8px; margin-bottom:18px; padding:12px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; }
    table { width:100%; border-collapse:collapse; margin-bottom:18px; }
    .totals { max-width:300px; margin-left:auto; padding:12px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; }
    .footer { margin-top:28px; font-size:11px; color:#64748b; border-top:1px solid #e2e8f0; padding-top:10px; }
    .actions { margin-bottom:16px; }
    @media print { .actions { display:none; } body { margin:16px; } }
  </style>
</head>
<body>
  <div class="actions">
    <button onclick="window.print()" style="background:#14532d;color:#fff;border:none;padding:8px 14px;border-radius:6px;cursor:pointer;font-weight:600;">Print / Save as PDF</button>
  </div>
  <div class="header">
    <div>
      <div class="brand">GramaForge AI ERP</div>
      <div style="font-size:12px;color:#475569;">Rural Cooperative Manufacturing Operations</div>
    </div>
    <div style="text-align:right;">
      <div style="font-size:16px;font-weight:700;">${esc(title)}</div>
      <div style="font-size:12px;color:#64748b;">${esc(subtitle || '')}</div>
    </div>
  </div>
  <div class="meta">${metaHtml}</div>
  <table>
    <thead><tr>${headerHtml}</tr></thead>
    <tbody>${bodyHtml}</tbody>
  </table>
  <div class="totals">${totalsHtml}</div>
  ${footerNote ? `<div class="footer">${esc(footerNote)}</div>` : ''}
</body>
</html>`);
  win.document.close();
}

export function exportInvoicePdf(inv) {
  openPrintableDocument({
    title: `Tax Invoice — ${inv.invoiceNumber || ''}`,
    subtitle: `Status: ${inv.status || 'issued'}`,
    metaRows: [
      ['Invoice Number', inv.invoiceNumber || '-'],
      ['Order Number', inv.orderId?.orderNumber || '-'],
      ['Issued Date', inv.createdAt ? new Date(inv.createdAt).toLocaleDateString('en-IN') : new Date().toLocaleDateString('en-IN')],
      ['Payment Status', inv.status || 'issued'],
    ],
    tableHeaders: ['Description', 'Quantity', 'Tax Rate', 'Subtotal (INR)'],
    tableRows: [
      [
        inv.orderId?.productName || 'Handcrafted Cooperative Goods',
        inv.orderId?.quantity || '-',
        `${inv.taxRatePercent ?? 5}%`,
        `₹${Number(inv.subtotal || 0).toLocaleString('en-IN')}`,
      ],
    ],
    totals: [
      ['Subtotal', `₹${Number(inv.subtotal || 0).toLocaleString('en-IN')}`],
      [`Tax (${inv.taxRatePercent ?? 5}%)`, `₹${Number(inv.taxAmount || 0).toLocaleString('en-IN')}`],
      ['Grand Total', `₹${Number(inv.totalAmount || 0).toLocaleString('en-IN')}`, true],
    ],
    footerNote: 'Generated from verified GramaForge AI ERP order & billing records.',
  });
}

export function exportQuotationPdf(q) {
  openPrintableDocument({
    title: `Quotation — ${q.quotationCode || ''}`,
    subtitle: `${q.productName || ''} (${q.quantity || 0} units)`,
    metaRows: [
      ['Quotation Code', q.quotationCode || '-'],
      ['Product', q.productName || '-'],
      ['Quantity', `${q.quantity || 0} units`],
      ['Approval Status', q.approvalStatus || 'pending_approval'],
      ['Selected Tier', q.selectedOptionLabel || 'Option B'],
      ['Target Deadline', `${q.targetDeadlineDays || '-'} days`],
    ],
    tableHeaders: ['Option', 'Delivery (Days)', 'Unit Price (INR)', 'Total Quote (INR)', 'Margin (%)', 'Notes'],
    tableRows: (q.options || []).map((o) => [
      o.optionLabel,
      o.deliveryDays,
      `₹${o.recommendedSellingPricePerUnit}`,
      `₹${Number(o.totalQuoteAmountInr || 0).toLocaleString('en-IN')}`,
      `${o.profitMarginPercent}%`,
      o.notes || '',
    ]),
    totals: [
      ['Artisan Wage Preserved / Unit', `₹${q.agreedArtisanWagePerUnit || 0}`],
      ['Single Cluster Feasible', q.feasibleInSingleCluster ? 'Yes' : 'Partner Cluster Needed', true],
    ],
    footerNote: 'Deterministic BOM, wage, and logistics quotation generated by GramaForge AI ERP.',
  });
}

export function exportPayslipPdf(p) {
  openPrintableDocument({
    title: `Artisan Wage Payslip — ${p.paymentNumber || ''}`,
    subtitle: `Period: ${p.periodLabel || '-'}`,
    metaRows: [
      ['Payslip Number', p.paymentNumber || '-'],
      ['Recipient', p.artisanId?.fullName || p.recipientName || 'Artisan'],
      ['Pay Period', p.periodLabel || '-'],
      ['Wage Method', p.wageType || 'piece_rate'],
      ['Status', p.status || 'pending_approval'],
    ],
    tableHeaders: ['Units Completed', 'Days / Hours Worked', 'Base Wage (INR)', 'Bonus (INR)', 'Deductions (INR)', 'Net Payable (INR)'],
    tableRows: [
      [
        p.unitsCompleted ?? 0,
        `${p.daysWorked ?? 0}d / ${p.hoursWorked ?? 0}h`,
        `₹${Number(p.baseAmount || 0).toLocaleString('en-IN')}`,
        `₹${Number(p.bonusAmount || 0).toLocaleString('en-IN')}`,
        `₹${Number(p.deductions || 0).toLocaleString('en-IN')}`,
        `₹${Number(p.totalAmount || 0).toLocaleString('en-IN')}`,
      ],
    ],
    totals: [
      ['Base Wage', `₹${Number(p.baseAmount || 0).toLocaleString('en-IN')}`],
      ['Quality / Output Bonus', `₹${Number(p.bonusAmount || 0).toLocaleString('en-IN')}`],
      ['Deductions', `- ₹${Number(p.deductions || 0).toLocaleString('en-IN')}`],
      ['Net Payable Amount', `₹${Number(p.totalAmount || 0).toLocaleString('en-IN')}`, true],
    ],
    footerNote: 'Deterministic wage breakdown calculated directly from verified attendance and production logs.',
  });
}
