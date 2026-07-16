import { useState, useMemo } from "react";
import { Layout } from "@/components/Layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { inr, type Invoice, calcItem } from "@/lib/storage";
import { formatDate as formatDateUtil, useDebounce } from "@/lib/utils";
import { useApi } from "@/hooks/useApi";
import { invoicesAPI } from "@/lib/api";
import { purchasesAPI } from "@/lib/api";
import { Download, FileText, Search, ShoppingBag, Eye, Printer } from "lucide-react";
import { PaymentQr } from "@/components/PaymentQr";
import { InvoiceTerms, ShopHeader } from "@/components/InvoiceBranding";

export default function GstReportPage() {
  const { data: invoices = [], isLoading } = useApi<Invoice[]>(["invoices"], () => invoicesAPI.getAll());
  const { data: purchases = [], isLoading: isLoadingP } = useApi<any[]>(["purchases"], () => purchasesAPI.getAll());

  const [viewing, setViewing] = useState<Invoice | null>(null);
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [page, setPage] = useState(1);
  const [exportOpen, setExportOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearchQuery = useDebounce(searchQuery, 300);

  const formatDate = (date: string | Date) => {
    if (!date) return "";
    const d = typeof date === "string" ? new Date(date) : date;
    return isNaN(d.getTime()) ? "" : formatDateUtil(d);
  };

  const gstInvoices = useMemo(() => {
    return invoices.filter((i) => i.type === "GST");
  }, [invoices]);

  const gstPurchases = useMemo(() => {
    return purchases.filter((p) => p.type === "GST" || p.gstPct > 0);
  }, [purchases]);

  const filteredInvoices = useMemo(() => {
    let result = gstInvoices;
    if (debouncedSearchQuery) {
      const q = debouncedSearchQuery.toLowerCase().trim();
      result = result.filter(
        (i) =>
          (i.number || "").toLowerCase().includes(q) ||
          (i.customerName || "").toLowerCase().includes(q) ||
          formatDate(i.createdAt).toLowerCase().includes(q)
      );
    }
    if (startDate && endDate) {
      result = result.filter((i) => {
        if (!i.createdAt) return false;
        const invoiceDate = new Date(i.createdAt).toISOString().slice(0, 10);
        return invoiceDate >= startDate && invoiceDate <= endDate;
      });
    }
    return [...result].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }, [gstInvoices, startDate, endDate, debouncedSearchQuery, formatDate]);

  const filteredPurchases = useMemo(() => {
    let result = gstPurchases;
    if (debouncedSearchQuery) {
      const q = debouncedSearchQuery.toLowerCase().trim();
      result = result.filter((p) => (p.billNo || "").toLowerCase().includes(q) || (p.supplierName || "").toLowerCase().includes(q) || formatDate(p.date).toLowerCase().includes(q));
    }
    if (startDate && endDate) {
      result = result.filter((p) => {
        if (!p.date) return false;
        const purchaseDate = p.date.slice(0, 10);
        return purchaseDate >= startDate && purchaseDate <= endDate;
      });
    }
    return [...result].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [gstPurchases, startDate, endDate, debouncedSearchQuery, formatDate]);

  const stats = useMemo(() => {
    let taxable = 0;
    let cgst = 0;
    let sgst = 0;
    let tax = 0;
    let total = 0;

    filteredInvoices.forEach((i) => {
      const invTaxable = i.subtotal - (i.discount || 0) - (i.oldGoldAmount || 0);
      taxable += invTaxable;
      tax += i.gstAmount;
      cgst += i.gstAmount / 2;
      sgst += i.gstAmount / 2;
      total += i.total;
    });

    let pTaxable = 0;
    let pCgst = 0;
    let pSgst = 0;
    let pTax = 0;
    let pTotal = 0;

    filteredPurchases.forEach((p) => {
      const base = p.weight * p.ratePerGram + (p.makingCharge || 0);
      const pTaxAmt = (base * (p.gstPct || 3)) / 100;
      pTaxable += base;
      pTax += pTaxAmt;
      pCgst += pTaxAmt / 2;
      pSgst += pTaxAmt / 2;
      pTotal += p.total;
    });

    return { taxable, cgst, sgst, tax, total, count: filteredInvoices.length, pTaxable, pCgst, pSgst, pTax, pTotal, pCount: filteredPurchases.length };
  }, [filteredInvoices, filteredPurchases]);

  const totalPages = Math.ceil(filteredInvoices.length / 15) || 1;
  const currentPage = Math.min(page, totalPages);
  const paginated = filteredInvoices.slice((currentPage - 1) * 15, currentPage * 15);

  const generateExcel = async (type: 'sales' | 'purchases' | 'both') => {
    const XLSX = await import('xlsx');
    const periodLabel = `${startDate}_to_${endDate}`;
    const wb = XLSX.utils.book_new();

    if (type === 'sales' || type === 'both') {
      const salesRows: (string | number)[][] = [
        ["GST Sales Report", `From ${formatDate(startDate)} to ${formatDate(endDate)}`],
        [],
        ["Invoice No", "Date", "Customer Name", "Customer Mobile", "Taxable Value", "CGST", "SGST", "Total Tax", "Total Amount"]
      ];

      filteredInvoices.forEach((i) => {
        const invTaxable = i.subtotal - (i.discount || 0) - (i.oldGoldAmount || 0);
        salesRows.push([
          i.number,
          formatDate(i.createdAt),
          i.customerName,
          i.customerMobile,
          invTaxable,
          i.gstAmount / 2,
          i.gstAmount / 2,
          i.gstAmount,
          i.total
        ]);
      });

      salesRows.push([]);
      salesRows.push(["TOTAL", "", "", "", stats.taxable, stats.cgst, stats.sgst, stats.tax, stats.total]);
      const ws = XLSX.utils.aoa_to_sheet(salesRows);
      XLSX.utils.book_append_sheet(wb, ws, "GST Sales");
    }

    if (type === 'purchases' || type === 'both') {
      const purchaseRows: (string | number)[][] = [
        ["GST Purchases Report", `From ${formatDate(startDate)} to ${formatDate(endDate)}`],
        [],
        ["Bill No", "Date", "Supplier Name", "Payment Mode", "Taxable Value", "CGST", "SGST", "Total Tax", "Total Amount"]
      ];
      filteredPurchases.forEach((p) => {
        const base = p.weight * p.ratePerGram + (p.makingCharge || 0);
        const pTaxAmt = (base * (p.gstPct || 3)) / 100;
        purchaseRows.push([p.billNo, formatDate(p.date), p.supplierName, p.paymentMode, base, pTaxAmt / 2, pTaxAmt / 2, pTaxAmt, p.total]);
      });
      purchaseRows.push([]);
      purchaseRows.push(["TOTAL", "", "", "", stats.pTaxable, stats.pCgst, stats.pSgst, stats.pTax, stats.pTotal]);
      const ws = XLSX.utils.aoa_to_sheet(purchaseRows);
      XLSX.utils.book_append_sheet(wb, ws, "GST Purchases");
    }

    XLSX.writeFile(wb, `gst_report_${periodLabel}.xlsx`);
    setExportOpen(false);
  };

  return (
    <Layout>
      <header className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="text-4xl">GST Report</h1>
          <p className="text-muted-foreground mt-1">Daily and monthly summary of GST invoices.</p>
        </div>
        <div className="relative w-full sm:max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9 w-full bg-background border-border shadow-sm h-9" placeholder="Search invoice, name, or date..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
        </div>
        <div className="flex flex-col sm:flex-row items-start sm:items-end w-full sm:w-auto gap-4">
          <div className="space-y-1.5 w-full sm:w-auto">
            <Label className="text-xs">Start Date</Label>
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full sm:w-40 bg-background h-9" />
          </div>
          <div className="space-y-1.5 w-full sm:w-auto">
            <Label className="text-xs">End Date</Label>
            <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full sm:w-40 bg-background h-9" />
          </div>
          <Dialog open={exportOpen} onOpenChange={setExportOpen}>
            <DialogTrigger asChild>
              <Button disabled={filteredInvoices.length === 0 && filteredPurchases.length === 0} variant="outline" className="h-9 w-full sm:w-auto">
                <Download className="w-4 h-4 mr-2" /> Export
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Export GST Report</DialogTitle>
                <DialogDescription>
                  Choose which data you would like to export to an Excel file.
                </DialogDescription>
              </DialogHeader>
              <div className="grid grid-cols-1 gap-4 py-4">
                <Button onClick={() => generateExcel('sales')} disabled={filteredInvoices.length === 0}>Export Sales Only</Button>
                <Button onClick={() => generateExcel('purchases')} disabled={filteredPurchases.length === 0}>Export Purchases Only</Button>
                <Button onClick={() => generateExcel('both')} disabled={filteredInvoices.length === 0 && filteredPurchases.length === 0}>Export Both Sales & Purchases</Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <Card>
          <CardHeader><CardTitle className="font-display flex items-center gap-2 text-base"><FileText className="w-5 h-5 text-primary"/>Sales Summary (Outward)</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <StatCard label="Invoices" value={stats.count} />
            <StatCard label="Taxable Value" value={inr(stats.taxable)} className="text-blue-600" />
            <StatCard label="GST Collected" value={inr(stats.tax)} className="text-amber-600" />
            <StatCard label="Total Sales" value={inr(stats.total)} className="text-green-600" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="font-display flex items-center gap-2 text-base"><ShoppingBag className="w-5 h-5 text-primary"/>Purchases Summary (Inward)</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <StatCard label="Bills" value={stats.pCount} />
            <StatCard label="Taxable Value" value={inr(stats.pTaxable)} className="text-blue-600" />
            <StatCard label="GST Paid (ITC)" value={inr(stats.pTax)} className="text-amber-600" />
            <StatCard label="Total Purchases" value={inr(stats.pTotal)} className="text-rose-600" />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="font-display flex items-center gap-2"><FileText className="w-5 h-5"/> GST Sales (Outward)</CardTitle></CardHeader>
        <CardContent className="p-0">
          {isLoading || isLoadingP ? (
            <p className="text-center text-muted-foreground py-12">Loading data...</p>
          ) : filteredInvoices.length === 0 ? (
            <p className="text-center text-muted-foreground py-12">No GST invoices found for the selected period.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-muted-foreground border-b bg-muted/20">
                  <tr><th className="py-3 px-4">Invoice No</th><th>Date</th><th>Customer</th><th className="text-right">Taxable Val</th><th className="text-right">CGST</th><th className="text-right">SGST</th><th className="text-right">Total Amount</th><th className="text-right px-4">Action</th></tr>
                </thead>
                <tbody>
              {paginated.map(i => {
                    const invTaxable = i.subtotal - (i.discount || 0) - (i.oldGoldAmount || 0);
                    return (
                      <tr key={i.id || i._id} className="border-b last:border-0 hover:bg-muted/40">
                        <td className="py-3 px-4 font-medium">{i.number}</td><td>{formatDate(i.createdAt)}</td><td>{i.customerName}</td><td className="text-right">{inr(invTaxable)}</td><td className="text-right text-muted-foreground">{inr(i.gstAmount / 2)}</td><td className="text-right text-muted-foreground">{inr(i.gstAmount / 2)}</td><td className="text-right font-medium text-green-700">{inr(i.total)}</td>
                        <td className="py-3 px-4 text-right"><Button size="sm" variant="ghost" onClick={() => setViewing(i)}><Eye className="w-4 h-4" /></Button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
          {totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t">
              <div className="text-xs text-muted-foreground">Showing {(currentPage - 1) * 15 + 1} to {Math.min(currentPage * 15, filteredInvoices.length)} of {filteredInvoices.length} entries</div>
              <div className="flex gap-1">
                <Button size="sm" variant="outline" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={currentPage === 1}>Prev</Button>
                <Button size="sm" variant="outline" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}>Next</Button>
              </div>
            </div>
          )}
            </div>
          )}
        </CardContent>
      </Card>
      
      <Card className="mt-6">
        <CardHeader><CardTitle className="font-display flex items-center gap-2"><ShoppingBag className="w-5 h-5"/> GST Purchases (Inward)</CardTitle></CardHeader>
        <CardContent className="p-0">
          {isLoading || isLoadingP ? (
            <p className="text-center text-muted-foreground py-12">Loading data...</p>
          ) : filteredPurchases.length === 0 ? (
            <p className="text-center text-muted-foreground py-12">No GST purchases found for the selected period.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-muted-foreground border-b bg-muted/20">
                  <tr><th className="py-3 px-4">Bill No</th><th>Date</th><th>Supplier</th><th className="text-right">Taxable Val</th><th className="text-right">CGST</th><th className="text-right">SGST</th><th className="text-right px-4">Total Amount</th></tr>
                </thead>
                <tbody>
                  {filteredPurchases.map(p => {
                    const base = p.weight * p.ratePerGram + (p.makingCharge || 0);
                    const pTaxAmt = (base * (p.gstPct || 3)) / 100;
                    return (<tr key={p.id || p._id} className="border-b last:border-0 hover:bg-muted/40"><td className="py-3 px-4 font-medium">{p.billNo}</td><td>{formatDate(p.date)}</td><td>{p.supplierName}</td><td className="text-right">{inr(base)}</td><td className="text-right text-muted-foreground">{inr(pTaxAmt / 2)}</td><td className="text-right text-muted-foreground">{inr(pTaxAmt / 2)}</td><td className="text-right px-4 font-medium text-rose-700">{inr(p.total)}</td></tr>);
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {viewing && <InvoiceModal inv={viewing} onClose={() => setViewing(null)} />}
    </Layout>
  );
}

function StatCard({ label, value, className }: { label: string; value: string | number; className?: string }) {
  return (
    <div className="bg-muted/40 p-4 rounded-lg">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`text-lg font-display mt-1 ${className}`}>{value}</div>
    </div>
  );
}

function InvoiceModal({ inv, onClose }: { inv: any; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-100 bg-black/50 flex justify-center items-start p-2 sm:p-4 print:bg-white print:p-0 overflow-y-auto pointer-events-auto">
      <div className="bg-white w-full max-w-4xl rounded-lg shadow-xl print:shadow-none print:max-w-none text-slate-900 my-auto relative flex flex-col max-h-[95vh] print:max-h-none print:block">
        <style>{`@media print { @page { margin: 4mm; } body { zoom: 0.9; } }`}</style>
        <div className="p-4 sm:p-6 print:p-2 border-2 border-transparent print:border-none m-2 print:m-0 bg-white overflow-y-auto flex-1 print:overflow-visible">
          
          <ShopHeader documentLabel={inv.type === "GST" ? "Tax Invoice" : "Invoice"} compact rightElement={<PaymentQr amount={inv.balanceDue || 0} compact />} />

          {/* Invoice Meta & Customer Details */}
          <div className="flex justify-between items-start mb-3 text-sm">
            <div>
              <div className="font-bold text-[10px] text-slate-500 uppercase tracking-wider mb-0.5">Billed To:</div>
              <div className="font-bold text-base leading-tight">{inv.customerName}</div>
              <div className="text-slate-700 text-xs">{inv.customerMobile}</div>
              <div className="max-w-62.5 text-slate-700 text-xs">{inv.customerAddress || "Address not provided"}</div>
            </div>
            <div className="text-right">
              <div className="text-xl font-display font-bold mb-1 text-slate-900">{inv.type === "GST" ? "TAX INVOICE" : "INVOICE"}</div>
              <table className="ml-auto text-left text-slate-700 text-xs">
                <tbody>
                  <tr><td className="pr-3 py-0.5 text-right font-medium text-slate-500">Invoice No:</td><td className="font-semibold text-slate-900">{inv.number}</td></tr>
                  <tr><td className="pr-3 py-0.5 text-right font-medium text-slate-500">Date:</td><td className="font-semibold text-slate-900">{formatDateUtil(inv.createdAt)}</td></tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Items Table */}
          <div className="overflow-x-auto w-full mb-3">
            <table className="w-full text-xs border-collapse border border-slate-300 min-w-150 print:min-w-full">
              <thead className="bg-slate-100">
                <tr>
                  <th className="border border-slate-300 py-1 px-1.5 text-center w-8 text-slate-600">#</th>
                  <th className="border border-slate-300 py-1 px-1.5 text-left text-slate-600">Description of Goods</th>
                {inv.type === "GST" && <th className="border border-slate-300 py-1 px-1.5 text-left text-slate-600">HSN</th>}
                  <th className="border border-slate-300 py-1 px-1.5 text-right text-slate-600">Pcs</th>
                  <th className="border border-slate-300 py-1 px-1.5 text-right text-slate-600">Gross Wt</th>
                  <th className="border border-slate-300 py-1 px-1.5 text-right text-slate-600">less Wt</th>
                  <th className="border border-slate-300 py-1 px-1.5 text-right text-slate-600">Net Wt</th>
                  <th className="border border-slate-300 py-1 px-1.5 text-right text-slate-600">Rate/g</th>
                  <th className="border border-slate-300 py-1 px-1.5 text-right text-slate-600">Amount</th>
                  <th className="border border-slate-300 py-1 px-1.5 text-right text-slate-600">Making (%)</th>
                  <th className="border border-slate-300 py-1 px-1.5 text-right text-slate-600">Total</th>
                </tr>
              </thead>
              <tbody>
                {inv.items.map((it: any, i: number) => {
                  let gw = it.grossWeight !== undefined ? it.grossWeight : it.netWeight;
                  let sw = it.stoneWeight || 0;
                  if (it.productId && typeof it.productId === 'string' && it.productId.includes("__GW_")) {
                    const parts = it.productId.split("__GW_");
                    const subParts = parts[1].split("__SW_");
                    gw = Number(subParts[0]);
                    sw = Number(subParts[1]);
                  }
                  const c = calcItem(it, inv.type === "GST");
                  const amount = it.netWeight * it.ratePerGram;
                  return (
                    <tr key={i} className="border-b border-slate-300 last:border-0">
                      <td className="border border-slate-300 py-1 px-1.5 text-center text-slate-600">{i + 1}</td>
                      <td className="border border-slate-300 py-1 px-1.5">
                        <div className="font-semibold leading-tight">{it.name}</div>
                        <div className="text-[10px] text-slate-500">Purity: {it.purity}</div>
                      </td>
                      {inv.type === "GST" && <td className="border border-slate-300 py-1 px-1.5 text-left">{it.hsnCode || ''}</td>}
                      <td className="border border-slate-300 py-1 px-1.5 text-right">{it.qty}</td>
                      <td className="border border-slate-300 py-1 px-1.5 text-right">{gw} g</td>
                      <td className="border border-slate-300 py-1 px-1.5 text-right">{sw} g</td>
                      <td className="border border-slate-300 py-1 px-1.5 text-right">{it.netWeight} g</td>
                      <td className="border border-slate-300 py-1 px-1.5 text-right">{inr(it.ratePerGram)}</td>
                      <td className="border border-slate-300 py-1 px-1.5 text-right">{inr(amount)}</td>
                      <td className="border border-slate-300 py-1 px-1.5 text-right">
                        {(() => {
                          const pct = it.makingChargePct || (it.makingCharge > 0 && it.netWeight > 0 && it.ratePerGram > 0 ? (it.makingCharge / (it.netWeight * it.ratePerGram)) * 100 : 0);
                          return pct > 0 ? `${Number.isInteger(pct) ? pct : pct.toFixed(2)}%` : '0%';
                        })()}
                      </td>
                      <td className="border border-slate-300 py-1 px-1.5 text-right font-bold">{inr(c.line)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Calculations & Totals */}
          <div className="flex flex-col sm:flex-row justify-between items-start text-xs gap-4">
            <div className="w-full sm:w-1/2 sm:pr-8 order-2 sm:order-1">
              {((inv.balanceDue || 0) <= 0) && (
                <div className="p-1.5 bg-green-50 border border-green-200 text-green-800 text-center font-bold rounded tracking-widest text-base">
                  PAYMENT DONE
                </div>
              )}
            </div>
            <div className="w-full sm:w-1/2 max-w-sm order-1 sm:order-2">
              <table className="w-full">
                <tbody>
                  <tr><td className="py-0.5 text-slate-600">Subtotal</td><td className="py-0.5 text-right font-semibold">{inr(inv.subtotal)}</td></tr>
                  {inv.discount > 0 && <tr><td className="py-0.5 text-slate-600">Discount</td><td className="py-0.5 text-right font-semibold text-green-600">- {inr(inv.discount)}</td></tr>}
                  {inv.oldGoldAmount > 0 && <tr><td className="py-0.5 text-slate-600">Old Gold / Silver Exchange</td><td className="py-0.5 text-right font-semibold text-green-600">- {inr(inv.oldGoldAmount)}</td></tr>}
                  {inv.type === "GST" && (
                    <>
                      <tr><td className="py-0.5 text-slate-600">CGST @ 1.5%</td><td className="py-0.5 text-right font-semibold">{inr(inv.gstAmount / 2)}</td></tr>
                      <tr><td className="py-0.5 text-slate-600">SGST @ 1.5%</td><td className="py-0.5 text-right font-semibold">{inr(inv.gstAmount / 2)}</td></tr>
                    </>
                  )}
                  {(() => {
                    const preRound = Math.round((inv.subtotal - inv.discount - inv.oldGoldAmount + (inv.type === "GST" ? inv.gstAmount : 0)) * 100) / 100;
                    const roundOff = Math.round((inv.total - preRound) * 100) / 100;
                    return roundOff !== 0 ? <tr><td className="py-0.5 text-slate-600">Round Off</td><td className="py-0.5 text-right font-semibold">{inr(roundOff)}</td></tr> : null;
                  })()}
                  <tr className="border-t-2 border-slate-300 text-sm">
                    <td className="py-1 font-bold text-slate-900">Grand Total</td>
                    <td className="py-1 text-right font-bold text-slate-900">{inr(inv.total)}</td>
                  </tr>
                  {inv.amountPaid !== undefined && (
                    <>
                      {(() => {
                        if (inv.payments && inv.payments.length > 0) {
                          const cashPaid = inv.payments.filter((p: any) => p.mode === "Cash").reduce((s: number, p: any) => s + p.amount, 0);
                          const onlinePaid = inv.payments.filter((p: any) => p.mode !== "Cash" && p.mode !== "Advance" && p.mode !== "Order Advance").reduce((s: number, p: any) => s + p.amount, 0);
                          const advancePaid = inv.payments.filter((p: any) => p.mode === "Advance" || p.mode === "Order Advance").reduce((s: number, p: any) => s + p.amount, 0);
                          return (
                            <>
                              {advancePaid > 0 && (
                                <tr className="border-t border-slate-200 text-xs">
                                  <td className="py-0.5 text-slate-600">Advance Settled</td>
                                  <td className="py-0.5 text-right font-medium text-green-700">{inr(advancePaid)}</td>
                                </tr>
                              )}
                              {cashPaid > 0 && (
                                <tr className={advancePaid > 0 ? "text-xs" : "border-t border-slate-200 text-xs"}>
                                  <td className="py-0.5 text-slate-600">Paid (Cash)</td>
                                  <td className="py-0.5 text-right font-medium text-green-700">{inr(cashPaid)}</td>
                                </tr>
                              )}
                              {onlinePaid > 0 && (
                                <tr className={(cashPaid > 0 || advancePaid > 0) ? "text-xs" : "border-t border-slate-200 text-xs"}>
                                  <td className="py-0.5 text-slate-600">Paid (Online)</td>
                                  <td className="py-0.5 text-right font-medium text-green-700">{inr(onlinePaid)}</td>
                                </tr>
                              )}
                            {(cashPaid > 0 || onlinePaid > 0 || advancePaid > 0) && (
                                <tr className="text-xs">
                                  <td className="py-0.5 font-bold text-slate-800">Total Paid</td>
                                  <td className="py-0.5 text-right font-bold text-green-700">{inr(inv.amountPaid)}</td>
                                </tr>
                              )}
                            </>
                          );
                        }
                        return (
                          <tr className="border-t border-slate-200 text-xs">
                            <td className="py-0.5 text-slate-600">Amount Paid {inv.paymentMode && !inv.paymentMode.includes("+") ? `(${inv.paymentMode})` : ""}</td>
                            <td className="py-0.5 text-right font-semibold text-green-700">{inr(inv.amountPaid)}</td>
                          </tr>
                        );
                      })()}
                      <tr>
                        <td className="py-0.5 font-bold text-sm">Balance Due</td>
                        <td className="py-0.5 text-right font-bold text-sm text-rose-700">{inr(inv.balanceDue || 0)}</td>
                      </tr>
                    </>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Signatures */}
          <div className="mt-12 print:mt-6 grid grid-cols-1 sm:grid-cols-2 gap-8 items-end text-[10px] font-bold text-slate-500 uppercase tracking-wider print:break-inside-avoid">
            <div className="text-center">
              {inv.customerSignature ? (
                <img src={inv.customerSignature} alt="Customer Signature" className="h-10 mx-auto mb-1 object-contain" />
              ) : (
                <div className="w-32 border-t border-slate-300 mb-1 mx-auto"></div>
              )}
              Customer Signature
            </div>
            <div className="text-center">
              {inv.authorizedSignatory ? (
                <img src={inv.authorizedSignatory} alt="Authorized Signatory" className="h-10 mx-auto mb-1 object-contain" />
              ) : (
                <div className="w-32 border-t border-slate-300 mb-1 mx-auto"></div>
              )}
              Authorized Signatory
            </div>
          </div>
          <div className="mt-4 print:mt-2 border-t border-slate-200 pt-2 print:pt-1 text-center text-[10px] normal-case tracking-normal font-normal text-slate-600 print:break-inside-avoid">
            <InvoiceTerms compact />
          </div>
        </div>
        
        {/* Action Buttons */}
        <div className="shrink-0 bg-slate-100 p-4 border-t border-slate-200 rounded-b-lg flex justify-end gap-3 print:hidden">
          <Button variant="outline" onClick={onClose}>Close</Button>
          <Button onClick={() => window.print()}>
            <Printer className="w-4 h-4 mr-2" /> Print Bill
          </Button>
        </div>
      </div>
    </div>
  );
}