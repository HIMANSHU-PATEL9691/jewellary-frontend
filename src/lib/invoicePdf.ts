import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { Invoice } from "@/lib/storage";
import { formatDate } from "@/lib/utils";

// Format numbers in Indian number format e.g. 1,23,456.78
export function formatIndianNumber(num: number): string {
  const n = num || 0;
  return new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);
}

export function formatRs(num: number): string {
  return "Rs. " + formatIndianNumber(num);
}

export interface InvoiceGstSummary {
  taxable: number;
  cgst: number;
  sgst: number;
  totalTax: number;
  total: number;
}

export function calculateInvoiceTaxes(inv: Invoice): InvoiceGstSummary {
  const taxable = Math.max(0, (inv.subtotal || 0) - (inv.discount || 0) - (inv.oldGoldAmount || 0));
  const totalTax = inv.gstAmount || 0;
  const cgst = totalTax / 2;
  const sgst = totalTax / 2;
  const total = inv.total || 0;
  return { taxable, cgst, sgst, totalTax, total };
}

/**
 * Generates a comprehensive GSTR-1 Outward Sales Return Register PDF
 * tailored specifically for filling GST returns (GSTR-1, GSTR-3B) and CA audit.
 */
export function generateGstReportPdf(
  invoices: Invoice[],
  fromNumber: string,
  toNumber: string
): void {
  // A4 Landscape for wide table: 297mm x 210mm
  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const todayStr = formatDate(new Date());

  // Aggregate totals
  let totalTaxable = 0;
  let totalCgst = 0;
  let totalSgst = 0;
  let totalTax = 0;
  let grandTotal = 0;

  const rows = invoices.map((inv, idx) => {
    const taxes = calculateInvoiceTaxes(inv);
    totalTaxable += taxes.taxable;
    totalCgst += taxes.cgst;
    totalSgst += taxes.sgst;
    totalTax += taxes.totalTax;
    grandTotal += taxes.total;

    return [
      (idx + 1).toString(),
      inv.number || "-",
      inv.createdAt ? formatDate(inv.createdAt) : "-",
      inv.customerName || "Walk-in Customer",
      inv.customerMobile || "-",
      inv.paymentMode || "Cash",
      formatIndianNumber(taxes.taxable),
      formatIndianNumber(taxes.cgst),
      formatIndianNumber(taxes.sgst),
      formatIndianNumber(taxes.totalTax),
      formatIndianNumber(taxes.total),
    ];
  });

  // --- Header Branding ---
  doc.setFillColor(70, 52, 38); // Deep warm bronze
  doc.rect(0, 0, pageWidth, 22, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("ARIHANT JEWELLERS", 14, 10);

  doc.setFontSize(8.5);
  doc.setFont("helvetica", "normal");
  doc.text(
    "224, Maheshwar Road, Barwaha (Dist. Khargone) M.P. | Phone: 9826049083, 9926702700",
    14,
    16
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("GSTIN: 23AVHPB4250H1Z2", pageWidth - 14, 10, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text("GSTR-1 SALES RETURN REGISTER", pageWidth - 14, 16, { align: "right" });

  // --- Range & Metadata Banner ---
  doc.setTextColor(40, 40, 40);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("TAX INVOICE SALES REPORT (FOR GST RETURN FILING)", 14, 30);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(
    `Invoice Range: ${fromNumber || "First"} to ${toNumber || "Last"}   |   Total Invoices: ${invoices.length}   |   Generated: ${todayStr}`,
    14,
    35
  );

  // --- GST Filing Quick Summary Box (GSTR-3B Ready) ---
  const boxY = 38;
  const boxHeight = 15;
  doc.setFillColor(248, 246, 242);
  doc.setDrawColor(210, 195, 175);
  doc.roundedRect(14, boxY, pageWidth - 28, boxHeight, 2, 2, "FD");

  doc.setFontSize(7.5);
  doc.setTextColor(110, 90, 70);
  doc.text("GSTR-3B BOX 3.1(a) READY TOTALS:", 18, boxY + 5);

  const colWidth = (pageWidth - 40) / 5;
  const summaryY = boxY + 10;

  doc.setFont("helvetica", "normal");
  doc.text("Total Taxable Value:", 18, summaryY);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(30, 30, 30);
  doc.text(formatRs(totalTaxable), 18, summaryY + 3.5);

  doc.setFont("helvetica", "normal");
  doc.setTextColor(110, 90, 70);
  doc.text("Central Tax (CGST 1.5%):", 18 + colWidth, summaryY);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(30, 30, 30);
  doc.text(formatRs(totalCgst), 18 + colWidth, summaryY + 3.5);

  doc.setFont("helvetica", "normal");
  doc.setTextColor(110, 90, 70);
  doc.text("State Tax (SGST 1.5%):", 18 + colWidth * 2, summaryY);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(30, 30, 30);
  doc.text(formatRs(totalSgst), 18 + colWidth * 2, summaryY + 3.5);

  doc.setFont("helvetica", "normal");
  doc.setTextColor(110, 90, 70);
  doc.text("Total GST (3% Output Tax):", 18 + colWidth * 3, summaryY);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(30, 30, 30);
  doc.text(formatRs(totalTax), 18 + colWidth * 3, summaryY + 3.5);

  doc.setFont("helvetica", "normal");
  doc.setTextColor(110, 90, 70);
  doc.text("Total Invoiced Amount:", 18 + colWidth * 4, summaryY);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(22, 101, 52); // Forest green
  doc.text(formatRs(grandTotal), 18 + colWidth * 4, summaryY + 3.5);

  // --- Table of Invoices ---
  autoTable(doc, {
    startY: boxY + boxHeight + 4,
    head: [
      [
        "#",
        "Invoice No",
        "Date",
        "Customer Name",
        "Mobile",
        "Mode",
        "Taxable Value (Rs.)",
        "CGST 1.5% (Rs.)",
        "SGST 1.5% (Rs.)",
        "Total GST (Rs.)",
        "Total Amount (Rs.)",
      ],
    ],
    body: rows,
    foot: [
      [
        "TOTAL",
        "",
        "",
        `${invoices.length} Invoices`,
        "",
        "",
        formatIndianNumber(totalTaxable),
        formatIndianNumber(totalCgst),
        formatIndianNumber(totalSgst),
        formatIndianNumber(totalTax),
        formatIndianNumber(grandTotal),
      ],
    ],
    theme: "grid",
    headStyles: {
      fillColor: [70, 52, 38],
      textColor: [255, 255, 255],
      fontSize: 8,
      fontStyle: "bold",
      halign: "center",
      valign: "middle",
    },
    footStyles: {
      fillColor: [240, 235, 227],
      textColor: [30, 30, 30],
      fontSize: 8,
      fontStyle: "bold",
      valign: "middle",
    },
    bodyStyles: {
      fontSize: 7.5,
      textColor: [45, 45, 45],
      valign: "middle",
    },
    columnStyles: {
      0: { halign: "center", cellWidth: 10 },
      1: { halign: "center", fontStyle: "bold", cellWidth: 26 },
      2: { halign: "center", cellWidth: 22 },
      3: { halign: "left" },
      4: { halign: "center", cellWidth: 24 },
      5: { halign: "center", cellWidth: 18 },
      6: { halign: "right" },
      7: { halign: "right" },
      8: { halign: "right" },
      9: { halign: "right", fontStyle: "bold" },
      10: { halign: "right", fontStyle: "bold" },
    },
    margin: { left: 14, right: 14, bottom: 12 },
    didDrawPage: (data) => {
      // Footer page numbering
      const str = `Page ${data.pageNumber} of ${(doc as any).internal.getNumberOfPages()}`;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(130, 130, 130);
      doc.text(
        "Arihant Jewellers · Software Generated GST Return Document",
        14,
        doc.internal.pageSize.getHeight() - 6
      );
      doc.text(
        str,
        pageWidth - 14,
        doc.internal.pageSize.getHeight() - 6,
        { align: "right" }
      );
    },
  });

  const safeFrom = (fromNumber || "start").replace(/[^a-zA-Z0-9_-]/g, "");
  const safeTo = (toNumber || "end").replace(/[^a-zA-Z0-9_-]/g, "");
  doc.save(`GST_Sales_Report_${safeFrom}_to_${safeTo}.pdf`);
}

/**
 * Generates a combined multi-page PDF containing all selected invoices
 * with each invoice formatted on its own page(s).
 */
export function generateDetailedInvoicesPdf(
  invoices: Invoice[],
  fromNumber: string,
  toNumber: string
): void {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  invoices.forEach((inv, index) => {
    if (index > 0) {
      doc.addPage();
    }

    // Header Branding
    doc.setFillColor(248, 245, 240);
    doc.rect(0, 0, pageWidth, 28, "F");

    doc.setTextColor(60, 45, 30);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text("ARIHANT JEWELLERS", 14, 10);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(90, 80, 70);
    doc.text("224, Maheshwar Road, Barwaha (Dist. Khargone) M.P.", 14, 15);
    doc.text("Mobile: 9826049083, 9926702700", 14, 19);
    doc.text("GSTIN: 23AVHPB4250H1Z2", 14, 23);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(40, 40, 40);
    doc.text(inv.type === "GST" ? "TAX INVOICE" : "INVOICE", pageWidth - 14, 11, {
      align: "right",
    });

    doc.setFontSize(8.5);
    doc.setFont("helvetica", "normal");
    doc.text(`Invoice No: ${inv.number}`, pageWidth - 14, 17, { align: "right" });
    doc.text(
      `Date: ${inv.createdAt ? formatDate(inv.createdAt) : "-"}`,
      pageWidth - 14,
      22,
      { align: "right" }
    );

    // Customer Box
    const custY = 32;
    doc.setDrawColor(220, 215, 205);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(14, custY, pageWidth - 28, 18, 1, 1, "D");

    doc.setFontSize(7.5);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(120, 100, 80);
    doc.text("BILLED TO / CUSTOMER DETAILS:", 18, custY + 5);

    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(30, 30, 30);
    doc.text(inv.customerName || "Walk-in Customer", 18, custY + 10);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(70, 70, 70);
    doc.text(`Mobile: ${inv.customerMobile || "-"}`, 18, custY + 14.5);
    doc.text(
      `Address: ${inv.customerAddress || "Barwaha (M.P.)"}`,
      pageWidth / 2,
      custY + 14.5
    );

    // Items Table
    const itemRows = (inv.items || []).map((it: any, i: number) => {
      let gw = it.grossWeight !== undefined ? it.grossWeight : it.netWeight;
      let sw = it.stoneWeight || 0;
      if (it.productId && typeof it.productId === "string" && it.productId.includes("__GW_")) {
        const parts = it.productId.split("__GW_");
        const subParts = parts[1].split("__SW_");
        gw = Number(subParts[0]);
        sw = Number(subParts[1]);
      }
      const standardAmount = (Number(it.netWeight) || 0) * (Number(it.ratePerGram) || 0);
      const making =
        it.makingChargePct ||
        (it.makingCharge > 0 && it.netWeight > 0 && it.ratePerGram > 0
          ? (it.makingCharge / (it.netWeight * it.ratePerGram)) * 100
          : 0);
      const makingStr = making > 0 ? `${Number.isInteger(making) ? making : making.toFixed(1)}%` : "0%";
      const lineTotal = (standardAmount + (Number(it.makingCharge) || 0) + (Number(it.stoneCharge) || 0)) ||
        Number(it.total) ||
        Number(it.rate) ||
        Number(it.amount) ||
        (Array.isArray(inv.items) && inv.items.length === 1 ? Number(inv.subtotal || inv.total || 0) : 0);
      const amount = standardAmount > 0 ? standardAmount : (lineTotal - (Number(it.makingCharge) || 0) - (Number(it.stoneCharge) || 0));
      const displayRate = (Number(it.ratePerGram) || 0) > 0
        ? Number(it.ratePerGram)
        : (Number(it.rate) || 0) > 0
        ? Number(it.rate)
        : (Number(it.netWeight) || 0) > 0
        ? (amount / Number(it.netWeight))
        : lineTotal;

      return [
        (i + 1).toString(),
        `${it.name || "Item"}${it.purity ? ` (${it.purity})` : ""}`,
        it.hsnCode || "7113",
        (it.qty || 1).toString(),
        `${gw || 0}g`,
        `${sw || 0}g`,
        `${it.netWeight || 0}g`,
        formatIndianNumber(displayRate),
        formatIndianNumber(amount),
        makingStr,
        formatIndianNumber(lineTotal),
      ];
    });

    autoTable(doc, {
      startY: custY + 22,
      head: [
        [
          "#",
          "Description of Goods",
          "HSN",
          "Pcs",
          "Gross Wt",
          "Less Wt",
          "Net Wt",
          "Rate/g",
          "Amount",
          "Making",
          "Total (Rs.)",
        ],
      ],
      body: itemRows,
      theme: "grid",
      headStyles: {
        fillColor: [70, 52, 38],
        textColor: [255, 255, 255],
        fontSize: 7.5,
        fontStyle: "bold",
        halign: "center",
      },
      bodyStyles: {
        fontSize: 7,
        textColor: [40, 40, 40],
      },
      columnStyles: {
        0: { halign: "center", cellWidth: 8 },
        1: { halign: "left" },
        2: { halign: "center", cellWidth: 14 },
        3: { halign: "center", cellWidth: 10 },
        4: { halign: "right", cellWidth: 16 },
        5: { halign: "right", cellWidth: 16 },
        6: { halign: "right", cellWidth: 16 },
        7: { halign: "right", cellWidth: 18 },
        8: { halign: "right", cellWidth: 18 },
        9: { halign: "center", cellWidth: 14 },
        10: { halign: "right", fontStyle: "bold", cellWidth: 22 },
      },
      margin: { left: 14, right: 14 },
    });

    // Totals Section below table
    const finalY = (doc as any).lastAutoTable.finalY + 4;
    const totalsBoxWidth = 85;
    const totalsBoxX = pageWidth - 14 - totalsBoxWidth;

    const taxes = calculateInvoiceTaxes(inv);
    const subtotal = inv.subtotal || 0;
    const discount = inv.discount || 0;
    const oldGold = inv.oldGoldAmount || 0;
    const roundOff = Math.round((inv.total - (subtotal - discount - oldGold + (inv.type === "GST" ? inv.gstAmount || 0 : 0))) * 100) / 100;

    let curY = finalY;
    const lineSpacing = 4.2;

    doc.setFontSize(7.5);
    doc.setTextColor(80, 80, 80);

    const printRow = (label: string, value: string, isBold = false, isGreen = false) => {
      doc.setFont("helvetica", isBold ? "bold" : "normal");
      if (isGreen) doc.setTextColor(22, 101, 52);
      else if (isBold) doc.setTextColor(20, 20, 20);
      else doc.setTextColor(80, 80, 80);

      doc.text(label, totalsBoxX, curY);
      doc.text(value, pageWidth - 14, curY, { align: "right" });
      curY += lineSpacing;
    };

    printRow("Subtotal:", formatRs(subtotal));
    if (discount > 0) printRow("Discount:", `- ${formatRs(discount)}`, false, true);
    if (oldGold > 0) printRow("Old Gold / Silver Exch:", `- ${formatRs(oldGold)}`, false, true);
    if (inv.type === "GST") {
      printRow("CGST @ 1.5%:", formatRs(taxes.cgst));
      printRow("SGST @ 1.5%:", formatRs(taxes.sgst));
    }
    if (roundOff !== 0) printRow("Round Off:", formatRs(roundOff));

    doc.setDrawColor(70, 52, 38);
    doc.setLineWidth(0.4);
    doc.line(totalsBoxX, curY - 1, pageWidth - 14, curY - 1);

    printRow("Grand Total:", formatRs(inv.total), true);

    if (inv.amountPaid !== undefined) {
      const modeTotals: { [mode: string]: number } = {};
      let advPaid = 0;

      if (inv.payments && inv.payments.length > 0) {
        inv.payments.forEach((p: any) => {
          const amt = Number(p.amount) || 0;
          if (amt <= 0) return;
          const lower = (p.mode || "").trim().toLowerCase();
          if (lower === "advance" || lower.includes("advance")) advPaid += amt;
          else {
            let mName = "Cash";
            if (lower === "cash") mName = "Cash";
            else if (lower === "upi" || lower === "gpay" || lower === "phonepe" || lower === "paytm" || lower === "qr") mName = "UPI";
            else if (lower === "card" || lower === "debit card" || lower === "credit card") mName = "Card";
            else if (lower === "bank" || lower === "neft" || lower === "rtgs" || lower === "imps" || lower === "cheque") mName = "Bank";
            else if (lower === "emi" || lower.includes("finance") || lower.includes("loan")) mName = "EMI";
            else mName = (p.mode || "Other").trim();
            modeTotals[mName] = (modeTotals[mName] || 0) + amt;
          }
        });
      } else if ((inv.amountPaid || 0) > 0) {
        const lower = (inv.paymentMode || "").trim().toLowerCase();
        let mName = "Cash";
        if (lower === "cash") mName = "Cash";
        else if (lower === "upi" || lower === "gpay" || lower === "phonepe" || lower === "paytm" || lower === "qr") mName = "UPI";
        else if (lower === "card" || lower === "debit card" || lower === "credit card") mName = "Card";
        else if (lower === "bank" || lower === "neft" || lower === "rtgs" || lower === "imps" || lower === "cheque") mName = "Bank";
        else if (lower === "emi" || lower.includes("finance") || lower.includes("loan")) mName = "EMI";
        else if (lower === "advance" || lower.includes("advance")) {
          advPaid = inv.amountPaid || 0;
          mName = "";
        } else {
          mName = (inv.paymentMode || "Cash").trim();
        }
        if (mName) modeTotals[mName] = inv.amountPaid || 0;
      }

      if (advPaid > 0) {
        printRow("Advance Settled:", formatRs(advPaid));
      }
      const modeOrder = ["Cash", "UPI", "Card", "Bank", "EMI"];
      const sorted = Object.keys(modeTotals).sort((a, b) => {
        const idxA = modeOrder.indexOf(a);
        const idxB = modeOrder.indexOf(b);
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (idxA !== -1) return -1;
        if (idxB !== -1) return 1;
        return a.localeCompare(b);
      });

      sorted.forEach((m) => {
        printRow(`Paid (${m}):`, formatRs(modeTotals[m]));
      });

      if (sorted.length > 1 || (sorted.length >= 1 && advPaid > 0)) {
        printRow("Total Paid:", formatRs(inv.amountPaid), false, true);
      }
      printRow("Balance Due:", formatRs(inv.balanceDue || 0), true);
    }

    // Signatures & Terms
    const footerY = pageHeight - 24;
    doc.setFontSize(7);
    doc.setTextColor(120, 120, 120);
    doc.setFont("helvetica", "normal");
    doc.line(14, footerY, 55, footerY);
    doc.text("Customer Signature", 14, footerY + 3.5);

    doc.line(pageWidth - 55, footerY, pageWidth - 14, footerY);
    doc.text("Authorized Signatory", pageWidth - 14, footerY + 3.5, { align: "right" });

    doc.setFontSize(6.5);
    doc.setTextColor(140, 140, 140);
    doc.text(
      "Subject to Barwaha Jurisdiction · 70% advance required for rate fixing · Goods once sold will not be taken back",
      pageWidth / 2,
      pageHeight - 8,
      { align: "center" }
    );
  });

  const safeFrom = (fromNumber || "start").replace(/[^a-zA-Z0-9_-]/g, "");
  const safeTo = (toNumber || "end").replace(/[^a-zA-Z0-9_-]/g, "");
  doc.save(`Arihant_Tax_Invoices_${safeFrom}_to_${safeTo}.pdf`);
}
