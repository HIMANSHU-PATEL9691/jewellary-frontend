import { useMemo } from "react";
import type { Invoice } from "@/lib/storage";
import { inr } from "@/lib/storage";
import { formatDate } from "@/lib/utils";
import { SHOP_DETAILS } from "@/components/InvoiceBranding";

interface BillingReportPrintLayoutProps {
  invoices: Invoice[];
  title?: string;
  startDate?: string;
  endDate?: string;
  searchQuery?: string;
  filterMode?: string;
}

export function BillingReportPrintLayout({
  invoices,
  title = "Billing / Invoice History",
  startDate,
  endDate,
  searchQuery,
  filterMode,
}: BillingReportPrintLayoutProps) {
  const printTimestamp = useMemo(() => {
    const now = new Date();
    return now.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  }, []);

  const todayStr = useMemo(() => new Date().toDateString(), []);

  const summary = useMemo(() => {
    let totalInvoices = invoices.length;
    let todayInvoices = 0;
    let totalRevenue = 0;
    let totalPaid = 0;
    let totalDue = 0;

    invoices.forEach((inv) => {
      const invTotal = Number(inv.total) || 0;
      const invDue = Number(inv.balanceDue) || 0;
      const invPaid = Math.max(0, invTotal - invDue);

      totalRevenue += invTotal;
      totalPaid += invPaid;
      totalDue += invDue;

      if (inv.createdAt && new Date(inv.createdAt).toDateString() === todayStr) {
        todayInvoices += 1;
      }
    });

    return {
      totalInvoices,
      todayInvoices,
      totalRevenue,
      totalPaid,
      totalDue,
    };
  }, [invoices, todayStr]);

  const dateRangeDisplay = useMemo(() => {
    if (startDate && endDate) {
      return `${formatDate(startDate)} to ${formatDate(endDate)}`;
    }
    if (startDate) return `From ${formatDate(startDate)}`;
    if (endDate) return `Up to ${formatDate(endDate)}`;
    return "All Time Records";
  }, [startDate, endDate]);

  return (
    <div className="hidden print:block w-full text-slate-900 bg-white">
      <style>{`
        @media print {
          @page {
            size: A4 landscape;
            margin: 8mm 10mm 10mm 10mm;
          }
          body {
            background: #ffffff !important;
            color: #000000 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .billing-report-table {
            width: 100% !important;
            border-collapse: collapse !important;
            table-layout: fixed !important;
          }
          .billing-report-table thead {
            display: table-header-group !important;
          }
          .billing-report-table tfoot {
            display: table-footer-group !important;
          }
          .billing-report-table tr {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
          .billing-report-table th {
            background-color: #f1f5f9 !important;
            color: #0f172a !important;
            border: 1px solid #94a3b8 !important;
            font-size: 10px !important;
            font-weight: 700 !important;
            text-transform: uppercase !important;
            letter-spacing: 0.04em !important;
            padding: 5px 6px !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .billing-report-table td {
            border: 1px solid #cbd5e1 !important;
            padding: 4px 6px !important;
            font-size: 10px !important;
            line-height: 1.3 !important;
            vertical-align: middle !important;
          }
        }
      `}</style>

      {/* 1. Professional Header: Logo, Company Info & Report Metadata */}
      <div className="border-b-2 border-slate-800 pb-3 mb-3 flex justify-between items-start print:break-inside-avoid">
        <div className="flex items-center gap-3">
          <img
            src="/logo.png"
            alt="Arihant Jewellers Logo"
            className="h-14 w-auto object-contain"
          />
          <div>
            <h1 className="text-2xl font-display font-bold uppercase tracking-wider text-slate-900 leading-none">
              {SHOP_DETAILS.name}
            </h1>
            <p className="text-xs text-slate-600 mt-1 leading-snug">
              {SHOP_DETAILS.address}
            </p>
            <p className="text-xs text-slate-700 font-medium">
              <span>Mobile: {SHOP_DETAILS.phones.join(" / ")}</span>
              {SHOP_DETAILS.gstNumber && <span className="ml-3">GSTIN: {SHOP_DETAILS.gstNumber}</span>}
            </p>
          </div>
        </div>

        <div className="text-right">
          <div className="inline-block bg-slate-900 text-white font-bold text-xs uppercase tracking-widest px-3 py-1 rounded-xs mb-1">
            {title}
          </div>
          <table className="text-xs text-slate-600 ml-auto mt-1">
            <tbody>
              <tr>
                <td className="pr-2 font-medium text-slate-500 text-right">Date Range:</td>
                <td className="font-semibold text-slate-800 text-left">{dateRangeDisplay}</td>
              </tr>
              <tr>
                <td className="pr-2 font-medium text-slate-500 text-right">Generated:</td>
                <td className="font-semibold text-slate-800 text-left">{printTimestamp}</td>
              </tr>
              {filterMode && filterMode !== "All" && (
                <tr>
                  <td className="pr-2 font-medium text-slate-500 text-right">Filter:</td>
                  <td className="font-semibold text-slate-800 text-left">{filterMode}</td>
                </tr>
              )}
              {searchQuery && (
                <tr>
                  <td className="pr-2 font-medium text-slate-500 text-right">Search:</td>
                  <td className="font-semibold text-slate-800 text-left">&quot;{searchQuery}&quot;</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2. Executive Summary Cards (Compact financial row) */}
      <div className="grid grid-cols-5 gap-2.5 mb-3 print:break-inside-avoid">
        <div className="border border-slate-300 rounded p-2 bg-slate-50">
          <div className="text-[9px] uppercase font-bold text-slate-500 tracking-wider">Total Invoices</div>
          <div className="text-base font-bold font-mono text-slate-900 mt-0.5">{summary.totalInvoices}</div>
        </div>
        <div className="border border-slate-300 rounded p-2 bg-slate-50">
          <div className="text-[9px] uppercase font-bold text-slate-500 tracking-wider">Today&apos;s Invoices</div>
          <div className="text-base font-bold font-mono text-blue-700 mt-0.5">{summary.todayInvoices}</div>
        </div>
        <div className="border border-slate-300 rounded p-2 bg-slate-50">
          <div className="text-[9px] uppercase font-bold text-slate-500 tracking-wider">Total Revenue</div>
          <div className="text-base font-bold font-mono text-slate-900 mt-0.5">{inr(summary.totalRevenue)}</div>
        </div>
        <div className="border border-slate-300 rounded p-2 bg-slate-50">
          <div className="text-[9px] uppercase font-bold text-slate-500 tracking-wider">Total Paid / Collected</div>
          <div className="text-base font-bold font-mono text-green-700 mt-0.5">{inr(summary.totalPaid)}</div>
        </div>
        <div className="border border-slate-300 rounded p-2 bg-slate-50">
          <div className="text-[9px] uppercase font-bold text-slate-500 tracking-wider">Total Outstanding Due</div>
          <div className="text-base font-bold font-mono text-rose-700 mt-0.5">{inr(summary.totalDue)}</div>
        </div>
      </div>

      {/* 3. Invoice History Table: 10 Columns with Fixed Widths & Header Repeat */}
      <table className="billing-report-table w-full">
        <colgroup>
          <col className="w-[10%]" /> {/* 1. Invoice Number */}
          <col className="w-[8%]" />  {/* 2. Date */}
          <col className="w-[17%]" /> {/* 3. Customer Name */}
          <col className="w-[7%]" />  {/* 4. Invoice Type */}
          <col className="w-[16%]" /> {/* 5. Items */}
          <col className="w-[9%]" />  {/* 6. Payment Mode */}
          <col className="w-[9%]" />  {/* 7. Total Amount */}
          <col className="w-[9%]" />  {/* 8. Paid Amount */}
          <col className="w-[9%]" />  {/* 9. Due Amount */}
          <col className="w-[6%]" />  {/* 10. Payment Status */}
        </colgroup>
        <thead>
          <tr>
            <th className="text-left">Invoice No</th>
            <th className="text-center">Date</th>
            <th className="text-left">Customer Name</th>
            <th className="text-center">Type</th>
            <th className="text-left">Items</th>
            <th className="text-center">Mode</th>
            <th className="text-right">Total Amount</th>
            <th className="text-right">Paid Amount</th>
            <th className="text-right">Due Amount</th>
            <th className="text-center">Status</th>
          </tr>
        </thead>
        <tbody>
          {invoices.length === 0 ? (
            <tr>
              <td colSpan={10} className="text-center py-8 text-slate-500 text-xs italic">
                No invoices found matching the selected criteria.
              </td>
            </tr>
          ) : (
            invoices.map((inv, idx) => {
              const invTotal = Number(inv.total) || 0;
              const invDue = Number(inv.balanceDue) || 0;
              const invPaid = Math.max(0, invTotal - invDue);

              // Derive items summary
              const itemsList = (inv.items || [])
                .map((it: any) => it.name)
                .filter(Boolean);
              const itemsText = itemsList.length > 0
                ? itemsList.join(", ")
                : (inv.number?.startsWith("MAN-") ? "Opening Balance / Due" : "—");

              // Derive payment mode string
              const paymentModeText = (() => {
                if (inv.payments && inv.payments.length > 0) {
                  const distinct = Array.from(new Set(inv.payments.map((p: any) => p.mode))).filter(Boolean);
                  if (distinct.length === 1) return distinct[0];
                  if (distinct.length > 1) return distinct.join("+");
                }
                const rawMode = (inv.paymentMode || "").trim();
                if (!rawMode) return invPaid > 0 ? "Cash" : "—";
                return rawMode;
              })();

              // Derive type
              const typeText = inv.type === "GST"
                ? "GST"
                : (inv.number?.startsWith("MAN-") ? "Manual Due" : "NON-GST");

              // Status
              const isPaid = invDue <= 0;
              const isPartial = invDue > 0 && invPaid > 0;
              const isUnpaid = invDue > 0 && invPaid <= 0;

              return (
                <tr key={inv._id || inv.id || idx}>
                  <td className="font-mono font-bold text-slate-900 whitespace-nowrap">
                    {inv.number}
                  </td>
                  <td className="text-center whitespace-nowrap text-slate-700">
                    {formatDate(inv.createdAt)}
                  </td>
                  <td className="break-words">
                    <div className="font-semibold text-slate-900 leading-tight">
                      {inv.customerName || "Walk-in Customer"}
                    </div>
                    {inv.customerMobile && (
                      <div className="text-[9px] text-slate-500 font-mono leading-none mt-0.5">
                        {inv.customerMobile}
                      </div>
                    )}
                  </td>
                  <td className="text-center whitespace-nowrap">
                    <span
                      className={`inline-block px-1 py-0.5 rounded text-[8px] font-bold uppercase ${
                        inv.type === "GST"
                          ? "bg-blue-100 text-blue-800"
                          : inv.number?.startsWith("MAN-")
                          ? "bg-amber-100 text-amber-800"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {typeText}
                    </span>
                  </td>
                  <td className="break-words text-slate-700 leading-snug">
                    <div className="line-clamp-2" title={itemsText}>
                      {itemsText}
                    </div>
                  </td>
                  <td className="text-center whitespace-nowrap text-slate-700 font-medium text-[9px]">
                    {paymentModeText}
                  </td>
                  <td className="text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                    {inr(invTotal)}
                  </td>
                  <td className="text-right font-mono font-semibold text-green-700 whitespace-nowrap">
                    {inr(invPaid)}
                  </td>
                  <td
                    className={`text-right font-mono font-semibold whitespace-nowrap ${
                      invDue > 0 ? "text-rose-700" : "text-slate-400"
                    }`}
                  >
                    {inr(invDue)}
                  </td>
                  <td className="text-center whitespace-nowrap">
                    {isPaid && (
                      <span className="inline-block bg-green-100 text-green-800 border border-green-300 font-bold px-1 py-0.5 rounded text-[8px] uppercase tracking-wider">
                        PAID
                      </span>
                    )}
                    {isPartial && (
                      <span className="inline-block bg-amber-100 text-amber-800 border border-amber-300 font-bold px-1 py-0.5 rounded text-[8px] uppercase tracking-wider">
                        PARTIAL
                      </span>
                    )}
                    {isUnpaid && (
                      <span className="inline-block bg-rose-100 text-rose-800 border border-rose-300 font-bold px-1 py-0.5 rounded text-[8px] uppercase tracking-wider">
                        DUE
                      </span>
                    )}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
        {invoices.length > 0 && (
          <tfoot>
            <tr className="bg-slate-100 font-bold border-t-2 border-slate-500">
              <td
                colSpan={6}
                className="text-right font-bold uppercase tracking-wider text-slate-800 py-1.5 px-2 text-[10px]"
              >
                Total Summary ({invoices.length} Invoices):
              </td>
              <td className="text-right font-mono font-bold text-slate-900 py-1.5 px-2 whitespace-nowrap">
                {inr(summary.totalRevenue)}
              </td>
              <td className="text-right font-mono font-bold text-green-700 py-1.5 px-2 whitespace-nowrap">
                {inr(summary.totalPaid)}
              </td>
              <td className="text-right font-mono font-bold text-rose-700 py-1.5 px-2 whitespace-nowrap">
                {inr(summary.totalDue)}
              </td>
              <td></td>
            </tr>
          </tfoot>
        )}
      </table>

      {/* 4. Report Footer */}
      <div className="mt-4 pt-2 border-t border-slate-300 flex justify-between items-center text-[9px] text-slate-500 print:break-inside-avoid">
        <div>
          Arihant Jewellers • Billing / Invoice History Audit Report
        </div>
        <div className="font-medium">
          Total Records: {invoices.length} | Generated: {printTimestamp}
        </div>
      </div>
    </div>
  );
}
