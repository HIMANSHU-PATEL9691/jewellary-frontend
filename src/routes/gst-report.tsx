import { useState, useMemo } from "react";
import { Layout } from "@/components/Layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { inr, type Invoice } from "@/lib/storage";
import { formatDate as formatDateUtil } from "@/lib/utils";
import { useApi } from "@/hooks/useApi";
import { invoicesAPI } from "@/lib/api";
import { purchasesAPI } from "@/lib/api";
import { Download, FileText, ShoppingBag } from "lucide-react";

export default function GstReportPage() {
  const { data: invoices = [], isLoading } = useApi<Invoice[]>(["invoices"], () => invoicesAPI.getAll());
  const { data: purchases = [], isLoading: isLoadingP } = useApi<any[]>(["purchases"], () => purchasesAPI.getAll());

  const today = new Date().toISOString().slice(0, 10);
  const [startDate, setStartDate] = useState<string>(today);
  const [endDate, setEndDate] = useState<string>(today);
  const [page, setPage] = useState(1);
  const [exportOpen, setExportOpen] = useState(false);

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
    result = gstInvoices.filter((i) => {
      if (!i.createdAt) return false;
      const invoiceDate = i.createdAt.slice(0, 10);
      return invoiceDate >= startDate && invoiceDate <= endDate;
    });
    return [...result].sort((a, b) => (a.customerName || "").localeCompare(b.customerName || ""));
  }, [gstInvoices, startDate, endDate]);

  const filteredPurchases = useMemo(() => {
    let result = gstPurchases;
    result = gstPurchases.filter((p) => {
      if (!p.date) return false;
      const purchaseDate = p.date.slice(0, 10);
      return purchaseDate >= startDate && purchaseDate <= endDate;
    });
    return [...result].sort((a, b) => (a.supplierName || "").localeCompare(b.supplierName || ""));
  }, [gstPurchases, startDate, endDate]);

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

  const totalPages = Math.ceil(filteredInvoices.length / 10) || 1;
  const currentPage = Math.min(page, totalPages);
  const paginated = filteredInvoices.slice((currentPage - 1) * 10, currentPage * 10);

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
                  <tr><th className="py-3 px-4">Invoice No</th><th>Date</th><th>Customer</th><th className="text-right">Taxable Val</th><th className="text-right">CGST</th><th className="text-right">SGST</th><th className="text-right px-4">Total Amount</th></tr>
                </thead>
                <tbody>
              {paginated.map(i => {
                    const invTaxable = i.subtotal - (i.discount || 0) - (i.oldGoldAmount || 0);
                    return (<tr key={i.id || i._id} className="border-b last:border-0 hover:bg-muted/40"><td className="py-3 px-4 font-medium">{i.number}</td><td>{formatDate(i.createdAt)}</td><td>{i.customerName}</td><td className="text-right">{inr(invTaxable)}</td><td className="text-right text-muted-foreground">{inr(i.gstAmount / 2)}</td><td className="text-right text-muted-foreground">{inr(i.gstAmount / 2)}</td><td className="text-right px-4 font-medium text-green-700">{inr(i.total)}</td></tr>);
                  })}
                </tbody>
              </table>
          {totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t">
              <div className="text-xs text-muted-foreground">Showing {(currentPage - 1) * 10 + 1} to {Math.min(currentPage * 10, filteredInvoices.length)} of {filteredInvoices.length} entries</div>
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