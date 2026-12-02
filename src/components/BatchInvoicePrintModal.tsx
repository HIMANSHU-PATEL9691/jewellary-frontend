import { Printer, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inr, calcItem, type Invoice } from "@/lib/storage";
import { formatDate as formatDateUtil } from "@/lib/utils";
import { InvoiceTerms, ShopHeader } from "@/components/InvoiceBranding";
import { PaymentQr } from "@/components/PaymentQr";

interface BatchInvoicePrintModalProps {
  invoices: Invoice[];
  title?: string;
  onClose: () => void;
}

export function BatchInvoicePrintModal({
  invoices,
  title = "Invoices Printable Document",
  onClose,
}: BatchInvoicePrintModalProps) {
  if (!invoices || invoices.length === 0) return null;

  return (
    <div className="fixed inset-0 z-100 bg-black/60 flex flex-col justify-start items-center p-2 sm:p-4 print:p-0 print:bg-white overflow-y-auto pointer-events-auto print:static print:inset-auto print:block print:w-full print:h-auto print:min-h-0 print:m-0 print:overflow-visible">
      {/* Sticky Top Control Toolbar (Hidden on Print) */}
      <div className="sticky top-2 z-10 w-full max-w-4xl bg-slate-900/90 text-white backdrop-blur-md px-4 py-3 rounded-xl shadow-2xl flex flex-wrap items-center justify-between gap-3 print:hidden mb-4 border border-white/10">
        <div>
          <h3 className="font-display font-bold text-base text-white flex items-center gap-2">
            <span>🖨️</span> {title}
          </h3>
          <p className="text-xs text-slate-300">
            {invoices.length} {invoices.length === 1 ? "invoice" : "invoices"} ready to print or save as PDF.
            Select &ldquo;Save as PDF&rdquo; in the print dialog.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={() => window.print()}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5 shadow-md"
          >
            <Printer className="w-4 h-4" /> Print / Save as PDF
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={onClose}
            className="bg-white/10 hover:bg-white/20 text-white border-white/20 gap-1"
          >
            <X className="w-4 h-4" /> Close
          </Button>
        </div>
      </div>

      {/* Printable Invoices Container */}
      <div id="printable-batch-invoices" className="w-full max-w-4xl print:max-w-none text-slate-900 print:static print:inset-auto print:block print:w-full print:p-0 print:m-0 printable-invoice-modal" data-printable="true">
        <style>{`
          @media print {
            @page {
              size: A4 portrait;
              margin: 8mm;
            }
            ::-webkit-scrollbar {
              display: none !important;
              width: 0 !important;
              height: 0 !important;
            }
            * {
              scrollbar-width: none !important;
              -ms-overflow-style: none !important;
            }
            body {
              background: white !important;
              color: black !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .printable-invoice-modal,
            .printable-invoice-modal *,
            [data-printable="true"],
            [data-printable="true"] * {
              overflow: visible !important;
              overflow-x: visible !important;
              overflow-y: visible !important;
              max-height: none !important;
            }
            .batch-invoice-page {
              page-break-after: always !important;
              break-after: page !important;
              page-break-inside: avoid !important;
              break-inside: avoid !important;
              min-height: 273mm !important;
              display: flex !important;
              flex-direction: column !important;
              justify-content: space-between !important;
              padding: 16px !important;
              margin: 0 !important;
              border: 1px solid #cbd5e1 !important;
              box-shadow: none !important;
            }
            .batch-invoice-page:last-child {
              page-break-after: auto !important;
              break-after: auto !important;
            }
          }
        `}</style>

        {invoices.map((inv, idx) => {
          const taxes = (() => {
            const taxable = Math.max(0, (inv.subtotal || 0) - (inv.discount || 0) - (inv.oldGoldAmount || 0));
            const totalTax = inv.gstAmount || 0;
            const cgst = totalTax / 2;
            const sgst = totalTax / 2;
            return { taxable, cgst, sgst, totalTax };
          })();

          return (
            <div
              key={inv._id || inv.id || `${inv.number}-${idx}`}
              className="batch-invoice-page bg-white w-full rounded-lg shadow-xl print:shadow-none p-6 print:p-0 mb-6 print:mb-0 relative border border-slate-200 print:border-none print:m-0"
            >
              <div>
                {/* Shop Header */}
                <ShopHeader
                  documentLabel={inv.type === "GST" ? "Tax Invoice" : "Invoice"}
                  compact
                  rightElement={<PaymentQr amount={inv.balanceDue || 0} compact />}
                />

                {/* Invoice Meta & Customer Details */}
                <div className="flex justify-between items-start mb-3 text-sm">
                  <div>
                    <div className="font-bold text-[10px] text-slate-500 uppercase tracking-wider mb-0.5">
                      Billed To:
                    </div>
                    <div className="font-bold text-base leading-tight text-slate-900">
                      {inv.customerName || "Walk-in Customer"}
                    </div>
                    {inv.customerMobile && (
                      <div className="text-slate-700 text-xs font-mono">{inv.customerMobile}</div>
                    )}
                    <div className="max-w-64 text-slate-600 text-xs mt-0.5">
                      {inv.customerAddress || "Barwaha (Dist. Khargone) M.P."}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xl font-display font-bold mb-1 text-slate-900">
                      {inv.type === "GST" ? "TAX INVOICE" : "INVOICE"}
                    </div>
                    <table className="ml-auto text-left text-slate-700 text-xs">
                      <tbody>
                        <tr>
                          <td className="pr-3 py-0.5 text-right font-medium text-slate-500">Invoice No:</td>
                          <td className="font-semibold text-slate-900 font-mono">{inv.number}</td>
                        </tr>
                        <tr>
                          <td className="pr-3 py-0.5 text-right font-medium text-slate-500">Date:</td>
                          <td className="font-semibold text-slate-900">
                            {inv.createdAt ? formatDateUtil(inv.createdAt) : "-"}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Items Table */}
                <div className="w-full mb-3 overflow-visible">
                  <table className="w-full text-xs border-collapse border border-slate-300 table-fixed">
                    {inv.type === "GST" ? (
                      <colgroup>
                        <col className="w-[4%]" />
                        <col className="w-[22%]" />
                        <col className="w-[7%]" />
                        <col className="w-[5%]" />
                        <col className="w-[9%]" />
                        <col className="w-[8%]" />
                        <col className="w-[9%]" />
                        <col className="w-[11%]" />
                        <col className="w-[11%]" />
                        <col className="w-[5%]" />
                        <col className="w-[9%]" />
                      </colgroup>
                    ) : (
                      <colgroup>
                        <col className="w-[4%]" />
                        <col className="w-[26%]" />
                        <col className="w-[5%]" />
                        <col className="w-[9%]" />
                        <col className="w-[8%]" />
                        <col className="w-[9%]" />
                        <col className="w-[12%]" />
                        <col className="w-[11%]" />
                        <col className="w-[5%]" />
                        <col className="w-[11%]" />
                      </colgroup>
                    )}
                    <thead className="bg-slate-100 text-slate-700">
                      <tr>
                        <th className="border border-slate-300 py-1 px-1 text-center w-8">#</th>
                        <th className="border border-slate-300 py-1 px-1.5 text-left">Description of Goods</th>
                        {inv.type === "GST" && (
                          <th className="border border-slate-300 py-1 px-1 text-center">HSN</th>
                        )}
                        <th className="border border-slate-300 py-1 px-1 text-right">Pcs</th>
                        <th className="border border-slate-300 py-1 px-1 text-right">Gross Wt</th>
                        <th className="border border-slate-300 py-1 px-1 text-right">Less Wt</th>
                        <th className="border border-slate-300 py-1 px-1 text-right">Net Wt</th>
                        <th className="border border-slate-300 py-1 px-1 text-right">Rate/g</th>
                        <th className="border border-slate-300 py-1 px-1 text-right">Amount</th>
                        <th className="border border-slate-300 py-1 px-1 text-right">Making (%)</th>
                        <th className="border border-slate-300 py-1 px-1 text-right font-bold">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(inv.items || []).map((it: any, i: number) => {
                        let gw = it.grossWeight !== undefined ? it.grossWeight : it.netWeight;
                        let sw = it.stoneWeight || 0;
                        if (it.productId && typeof it.productId === "string" && it.productId.includes("__GW_")) {
                          const parts = it.productId.split("__GW_");
                          const subParts = parts[1].split("__SW_");
                          gw = Number(subParts[0]);
                          sw = Number(subParts[1]);
                        }
                        const c = calcItem(it, inv.type === "GST");
                        const standardAmount = (Number(it.netWeight) || 0) * (Number(it.ratePerGram) || 0);

                        // Safe fallback if netWeight * ratePerGram is 0 but item/invoice has a total (e.g. Manual Due or fixed amount item)
                        const lineTotal = c.line > 0
                          ? c.line
                          : (Number(it.total) || Number(it.rate) || Number((it as any).amount) || (Array.isArray(inv.items) && inv.items.length === 1 ? Number(inv.subtotal || inv.total || 0) : 0));

                        const amount = standardAmount > 0
                          ? standardAmount
                          : (lineTotal - (Number(it.makingCharge) || 0) - (Number(it.stoneCharge) || 0));

                        const displayRate = (Number(it.ratePerGram) || 0) > 0
                          ? Number(it.ratePerGram)
                          : (Number(it.rate) || 0) > 0
                          ? Number(it.rate)
                          : (Number(it.netWeight) || 0) > 0
                          ? (amount / Number(it.netWeight))
                          : lineTotal;

                        return (
                          <tr key={i} className="border-b border-slate-300 last:border-0 hover:bg-slate-50/50">
                            <td className="border border-slate-300 py-1 px-1 text-center text-slate-500">
                              {i + 1}
                            </td>
                            <td className="border border-slate-300 py-1 px-1.5 break-words">
                              <div className="font-semibold leading-tight text-slate-900">{it.name}</div>
                              <div className="text-[10px] text-slate-500">Purity: {it.purity || "-"}</div>
                            </td>
                            {inv.type === "GST" && (
                              <td className="border border-slate-300 py-1 px-1 text-center font-mono text-[11px]">
                                {it.hsnCode || "7113"}
                              </td>
                            )}
                            <td className="border border-slate-300 py-1 px-1 text-right">{it.qty || 1}</td>
                            <td className="border border-slate-300 py-1 px-1 text-right font-mono whitespace-nowrap">{gw !== undefined ? `${gw} g` : '0 g'}</td>
                            <td className="border border-slate-300 py-1 px-1 text-right font-mono whitespace-nowrap">{sw ? `${sw} g` : '0 g'}</td>
                            <td className="border border-slate-300 py-1 px-1 text-right font-mono font-semibold whitespace-nowrap">
                              {it.netWeight !== undefined ? `${it.netWeight} g` : '0 g'}
                            </td>
                            <td className="border border-slate-300 py-1 px-1 text-right font-mono text-[11px] whitespace-nowrap">
                              {inr(displayRate)}
                            </td>
                            <td className="border border-slate-300 py-1 px-1 text-right font-mono text-[11px] whitespace-nowrap">
                              {inr(amount)}
                            </td>
                            <td className="border border-slate-300 py-1 px-1 text-right font-mono whitespace-nowrap">
                              {(() => {
                                const pct =
                                  it.makingChargePct ||
                                  (it.makingCharge > 0 && it.netWeight > 0 && it.ratePerGram > 0
                                    ? (it.makingCharge / (it.netWeight * it.ratePerGram)) * 100
                                    : 0);
                                return pct > 0
                                  ? `${Number.isInteger(pct) ? pct : pct.toFixed(1)}%`
                                  : "0%";
                              })()}
                            </td>
                            <td className="border border-slate-300 py-1 px-1 text-right font-bold font-mono text-[11px] whitespace-nowrap">
                              {inr(lineTotal)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Calculations & Totals */}
                <div className="flex flex-col sm:flex-row justify-between items-start text-xs gap-4">
                  <div className="w-full sm:w-1/2 sm:pr-8 order-2 sm:order-1">
                    {(inv.balanceDue || 0) <= 0 ? (
                      <div className="p-1.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-center font-bold rounded tracking-widest text-sm">
                        ✓ PAYMENT FULLY RECEIVED
                      </div>
                    ) : (
                      <div className="p-1.5 bg-amber-50 border border-amber-200 text-amber-800 text-center font-bold rounded tracking-wider text-xs">
                        BALANCE DUE: {inr(inv.balanceDue || 0)}
                      </div>
                    )}
                  </div>
                  <div className="w-full sm:w-1/2 max-w-sm order-1 sm:order-2">
                    <table className="w-full">
                      <tbody>
                        <tr>
                          <td className="py-0.5 text-slate-600">Subtotal</td>
                          <td className="py-0.5 text-right font-semibold font-mono">{inr(inv.subtotal)}</td>
                        </tr>
                        {inv.discount > 0 && (
                          <tr>
                            <td className="py-0.5 text-slate-600">Discount</td>
                            <td className="py-0.5 text-right font-semibold text-emerald-600 font-mono">
                              - {inr(inv.discount)}
                            </td>
                          </tr>
                        )}
                        {inv.oldGoldAmount > 0 && (
                          <tr>
                            <td className="py-0.5 text-slate-600">Old Gold / Silver Exchange</td>
                            <td className="py-0.5 text-right font-semibold text-emerald-600 font-mono">
                              - {inr(inv.oldGoldAmount)}
                            </td>
                          </tr>
                        )}
                        {inv.type === "GST" && (
                          <>
                            <tr>
                              <td className="py-0.5 text-slate-600">CGST @ 1.5%</td>
                              <td className="py-0.5 text-right font-semibold font-mono">
                                {inr(taxes.cgst)}
                              </td>
                            </tr>
                            <tr>
                              <td className="py-0.5 text-slate-600">SGST @ 1.5%</td>
                              <td className="py-0.5 text-right font-semibold font-mono">
                                {inr(taxes.sgst)}
                              </td>
                            </tr>
                          </>
                        )}
                        {(() => {
                          const preRound =
                            Math.round(
                              (inv.subtotal -
                                inv.discount -
                                inv.oldGoldAmount +
                                (inv.type === "GST" ? inv.gstAmount : 0)) *
                                100
                            ) / 100;
                          const roundOff = Math.round((inv.total - preRound) * 100) / 100;
                          return roundOff !== 0 ? (
                            <tr>
                              <td className="py-0.5 text-slate-600">Round Off</td>
                              <td className="py-0.5 text-right font-semibold font-mono">
                                {inr(roundOff)}
                              </td>
                            </tr>
                          ) : null;
                        })()}
                        <tr className="border-t-2 border-slate-300 text-sm">
                          <td className="py-1 font-bold text-slate-900">Grand Total</td>
                          <td className="py-1 text-right font-bold text-slate-900 font-display text-base">
                            {inr(inv.total)}
                          </td>
                        </tr>
                        {inv.amountPaid !== undefined && (
                          <>
                            {(() => {
                              const modeTotals: { [mode: string]: number } = {};
                              let advancePaid = 0;

                              if (inv.payments && inv.payments.length > 0) {
                                inv.payments.forEach((p: any) => {
                                  const amt = Number(p.amount) || 0;
                                  if (amt <= 0) return;
                                  const lower = (p.mode || "").trim().toLowerCase();
                                  if (lower === "advance" || lower.includes("advance")) advancePaid += amt;
                                  else {
                                    let cleanMode = "Cash";
                                    if (lower === "cash") cleanMode = "Cash";
                                    else if (lower === "upi" || lower === "gpay" || lower === "phonepe" || lower === "paytm" || lower === "qr") cleanMode = "UPI";
                                    else if (lower === "card" || lower === "debit card" || lower === "credit card") cleanMode = "Card";
                                    else if (lower === "bank" || lower === "neft" || lower === "rtgs" || lower === "imps" || lower === "cheque") cleanMode = "Bank";
                                    else if (lower === "emi" || lower.includes("finance") || lower.includes("loan")) cleanMode = "EMI";
                                    else cleanMode = (p.mode || "Other").trim();
                                    modeTotals[cleanMode] = (modeTotals[cleanMode] || 0) + amt;
                                  }
                                });
                              } else if ((inv.amountPaid || 0) > 0) {
                                const lower = (inv.paymentMode || "").trim().toLowerCase();
                                let cleanMode = "Cash";
                                if (lower === "cash") cleanMode = "Cash";
                                else if (lower === "upi" || lower === "gpay" || lower === "phonepe" || lower === "paytm" || lower === "qr") cleanMode = "UPI";
                                else if (lower === "card" || lower === "debit card" || lower === "credit card") cleanMode = "Card";
                                else if (lower === "bank" || lower === "neft" || lower === "rtgs" || lower === "imps" || lower === "cheque") cleanMode = "Bank";
                                else if (lower === "emi" || lower.includes("finance") || lower.includes("loan")) cleanMode = "EMI";
                                else if (lower === "advance" || lower.includes("advance")) {
                                  advancePaid = inv.amountPaid || 0;
                                  cleanMode = "";
                                } else {
                                  cleanMode = (inv.paymentMode || "Cash").trim();
                                }
                                if (cleanMode) modeTotals[cleanMode] = inv.amountPaid || 0;
                              }

                              const modeOrder = ["Cash", "UPI", "Card", "Bank", "EMI"];
                              const sortedModes = Object.keys(modeTotals).sort((a, b) => {
                                const idxA = modeOrder.indexOf(a);
                                const idxB = modeOrder.indexOf(b);
                                if (idxA !== -1 && idxB !== -1) return idxA - idxB;
                                if (idxA !== -1) return -1;
                                if (idxB !== -1) return 1;
                                return a.localeCompare(b);
                              });

                              const hasMultiple = sortedModes.length > 1 || (sortedModes.length >= 1 && advancePaid > 0);

                              return (
                                <>
                                  {advancePaid > 0 && (
                                    <tr className="border-t border-slate-200 text-xs">
                                      <td className="py-0.5 text-slate-600">Advance Settled</td>
                                      <td className="py-0.5 text-right font-semibold text-emerald-700 font-mono">{inr(advancePaid)}</td>
                                    </tr>
                                  )}
                                  {sortedModes.map((mode, idx) => (
                                    <tr
                                      key={mode}
                                      className={idx === 0 && advancePaid === 0 ? "border-t border-slate-200 text-xs" : "text-xs"}
                                    >
                                      <td className="py-0.5 text-slate-600">Paid ({mode})</td>
                                      <td className="py-0.5 text-right font-semibold text-emerald-700 font-mono">{inr(modeTotals[mode])}</td>
                                    </tr>
                                  ))}
                                  {hasMultiple && (
                                    <tr className="text-xs border-t border-slate-200 font-bold">
                                      <td className="py-0.5 text-slate-800">Total Paid</td>
                                      <td className="py-0.5 text-right font-semibold text-emerald-700 font-mono">{inr(inv.amountPaid || 0)}</td>
                                    </tr>
                                  )}
                                </>
                              );
                            })()}
                            <tr>
                              <td className="py-0.5 font-bold text-xs">Balance Due</td>
                              <td className="py-0.5 text-right font-bold text-xs text-rose-700 font-mono">
                                {inr(inv.balanceDue || 0)}
                              </td>
                            </tr>
                          </>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Signatures & Terms */}
              <div className="mt-8 print:mt-auto pt-4">
                <div className="grid grid-cols-2 gap-8 items-end text-[10px] font-bold text-slate-500 uppercase tracking-wider print:break-inside-avoid">
                  <div className="text-center">
                    {inv.customerSignature ? (
                      <img
                        src={inv.customerSignature}
                        alt="Customer Signature"
                        className="h-9 mx-auto mb-1 object-contain"
                      />
                    ) : (
                      <div className="w-32 border-t border-slate-300 mb-1 mx-auto"></div>
                    )}
                    Customer Signature
                  </div>
                  <div className="text-center">
                    {inv.authorizedSignatory ? (
                      <img
                        src={inv.authorizedSignatory}
                        alt="Authorized Signatory"
                        className="h-9 mx-auto mb-1 object-contain"
                      />
                    ) : (
                      <div className="w-32 border-t border-slate-300 mb-1 mx-auto"></div>
                    )}
                    Authorized Signatory
                  </div>
                </div>
                <div className="mt-3 print:mt-2 border-t border-slate-200 pt-2 print:pt-1 text-center text-[10px] normal-case tracking-normal font-normal text-slate-600 print:break-inside-avoid">
                  <InvoiceTerms compact />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
