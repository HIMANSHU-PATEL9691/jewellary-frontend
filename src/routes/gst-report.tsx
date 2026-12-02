import { useState, useMemo } from "react";
import { Layout } from "@/components/Layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { inr, type Invoice, calcItem } from "@/lib/storage";
import { formatDate as formatDateUtil, useDebounce } from "@/lib/utils";
import { useApi } from "@/hooks/useApi";
import { invoicesAPI, purchasesAPI } from "@/lib/api";
import {
  Download,
  FileText,
  Search,
  ShoppingBag,
  Eye,
  Printer,
  Calculator,
  ArrowUpRight,
  ArrowDownLeft,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Layers,
  Building2,
  Calendar,
} from "lucide-react";
import { PaymentQr } from "@/components/PaymentQr";
import { InvoiceTerms, ShopHeader } from "@/components/InvoiceBranding";

export default function GstReportPage() {
  const { data: invoices = [], isLoading } = useApi<Invoice[]>(["invoices"], () =>
    invoicesAPI.getAll()
  );
  const { data: purchases = [], isLoading: isLoadingP } = useApi<any[]>(["purchases"], () =>
    purchasesAPI.getAll()
  );

  const [activeTab, setActiveTab] = useState<"overview" | "gstr1" | "gstr2" | "gstr3b">("overview");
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
    return [...result].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [gstInvoices, startDate, endDate, debouncedSearchQuery]);

  const filteredPurchases = useMemo(() => {
    let result = gstPurchases;
    if (debouncedSearchQuery) {
      const q = debouncedSearchQuery.toLowerCase().trim();
      result = result.filter(
        (p) =>
          (p.billNo || "").toLowerCase().includes(q) ||
          (p.supplierName || "").toLowerCase().includes(q) ||
          formatDate(p.date).toLowerCase().includes(q)
      );
    }
    if (startDate && endDate) {
      result = result.filter((p) => {
        if (!p.date) return false;
        const purchaseDate = p.date.slice(0, 10);
        return purchaseDate >= startDate && purchaseDate <= endDate;
      });
    }
    return [...result].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [gstPurchases, startDate, endDate, debouncedSearchQuery]);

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

    const netCgstPayable = Math.max(0, cgst - pCgst);
    const netSgstPayable = Math.max(0, sgst - pSgst);
    const netTotalPayable = Math.max(0, tax - pTax);
    const excessItc = Math.max(0, pTax - tax);

    return {
      taxable,
      cgst,
      sgst,
      tax,
      total,
      count: filteredInvoices.length,
      pTaxable,
      pCgst,
      pSgst,
      pTax,
      pTotal,
      pCount: filteredPurchases.length,
      netCgstPayable,
      netSgstPayable,
      netTotalPayable,
      excessItc,
    };
  }, [filteredInvoices, filteredPurchases]);

  const totalPages = Math.ceil(filteredInvoices.length / 15) || 1;
  const currentPage = Math.min(page, totalPages);
  const paginatedInvoices = filteredInvoices.slice((currentPage - 1) * 15, currentPage * 15);

  const generateExcel = async (type: "sales" | "purchases" | "gstr3b" | "both") => {
    const XLSX = await import("xlsx");
    const periodLabel = startDate && endDate ? `${startDate}_to_${endDate}` : "all_time";
    const wb = XLSX.utils.book_new();

    if (type === "sales" || type === "both") {
      const salesRows: (string | number)[][] = [
        ["GSTR-1 Outward Sales Report", startDate && endDate ? `From ${formatDate(startDate)} to ${formatDate(endDate)}` : "All Time"],
        [],
        ["Invoice No", "Date", "Customer Name", "Customer Mobile", "Taxable Value", "CGST (1.5%)", "SGST (1.5%)", "Total Tax (3%)", "Total Invoice Amount"],
      ];

      filteredInvoices.forEach((i) => {
        const invTaxable = i.subtotal - (i.discount || 0) - (i.oldGoldAmount || 0);
        salesRows.push([
          i.number,
          formatDate(i.createdAt),
          i.customerName || "Walk-in",
          i.customerMobile || "-",
          invTaxable,
          i.gstAmount / 2,
          i.gstAmount / 2,
          i.gstAmount,
          i.total,
        ]);
      });

      salesRows.push([]);
      salesRows.push(["TOTAL", "", "", "", stats.taxable, stats.cgst, stats.sgst, stats.tax, stats.total]);
      const ws = XLSX.utils.aoa_to_sheet(salesRows);
      XLSX.utils.book_append_sheet(wb, ws, "GSTR-1 Sales");
    }

    if (type === "purchases" || type === "both") {
      const purchaseRows: (string | number)[][] = [
        ["GSTR-2 Inward Purchases (ITC) Report", startDate && endDate ? `From ${formatDate(startDate)} to ${formatDate(endDate)}` : "All Time"],
        [],
        ["Bill No", "Date", "Supplier Name", "Payment Mode", "Taxable Value", "Input CGST", "Input SGST", "Total Input Tax Credit", "Total Bill Amount"],
      ];
      filteredPurchases.forEach((p) => {
        const base = p.weight * p.ratePerGram + (p.makingCharge || 0);
        const pTaxAmt = (base * (p.gstPct || 3)) / 100;
        purchaseRows.push([
          p.billNo,
          formatDate(p.date),
          p.supplierName,
          p.paymentMode,
          base,
          pTaxAmt / 2,
          pTaxAmt / 2,
          pTaxAmt,
          p.total,
        ]);
      });
      purchaseRows.push([]);
      purchaseRows.push(["TOTAL", "", "", "", stats.pTaxable, stats.pCgst, stats.pSgst, stats.pTax, stats.pTotal]);
      const ws = XLSX.utils.aoa_to_sheet(purchaseRows);
      XLSX.utils.book_append_sheet(wb, ws, "GSTR-2 Purchases");
    }

    if (type === "gstr3b" || type === "both") {
      const gstr3bRows: (string | number)[][] = [
        ["GSTR-3B Monthly Return Summary", startDate && endDate ? `From ${formatDate(startDate)} to ${formatDate(endDate)}` : "All Time"],
        [],
        ["3.1 Outward Taxable Supplies (Sales)", "Taxable Value", "CGST", "SGST", "Total Tax Liability"],
        ["Outward Taxable Sales", stats.taxable, stats.cgst, stats.sgst, stats.tax],
        [],
        ["4. Eligible Input Tax Credit (Purchases)", "Taxable Value", "Input CGST", "Input SGST", "Total ITC Available"],
        ["Inward Taxable Purchases", stats.pTaxable, stats.pCgst, stats.pSgst, stats.pTax],
        [],
        ["6.1 Payment of Tax (Net Liability after Set-off)", "", "CGST Payable", "SGST Payable", "Total Net Payable"],
        ["Net Tax Payable to Government", "", stats.netCgstPayable, stats.netSgstPayable, stats.netTotalPayable],
        ["Excess ITC Carried Forward", "", stats.excessItc / 2, stats.excessItc / 2, stats.excessItc],
      ];
      const ws3b = XLSX.utils.aoa_to_sheet(gstr3bRows);
      XLSX.utils.book_append_sheet(wb, ws3b, "GSTR-3B Summary");
    }

    XLSX.writeFile(wb, `gstr_report_${periodLabel}.xlsx`);
    setExportOpen(false);
  };

  return (
    <Layout>
      {/* Page Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-3xl font-extrabold font-display tracking-tight text-foreground">
              GST Return Reports
            </h1>
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20 shadow-xs">
              GSTR-1 · GSTR-2 · GSTR-3B
            </span>
          </div>
          <p className="text-muted-foreground text-xs mt-1">
            Automated GST filing summaries for sales outward tax, purchase input tax credit (ITC), and GSTR-3B set-offs.
          </p>
        </div>

        <div>
          <Dialog open={exportOpen} onOpenChange={setExportOpen}>
            <DialogTrigger asChild>
              <Button
                disabled={filteredInvoices.length === 0 && filteredPurchases.length === 0}
                className="h-10 px-4 gap-2 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm font-semibold text-xs"
              >
                <Download className="w-4 h-4" /> Export Excel Returns
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle className="font-display">Export GST Returns Data</DialogTitle>
                <DialogDescription>
                  Select the GST return report format you wish to download as an Excel spreadsheet.
                </DialogDescription>
              </DialogHeader>
              <div className="grid grid-cols-1 gap-3 py-4">
                <Button onClick={() => generateExcel("sales")} disabled={filteredInvoices.length === 0} className="justify-start gap-2.5">
                  <ArrowUpRight className="w-4 h-4 text-emerald-500" /> Export GSTR-1 (Sales Outward)
                </Button>
                <Button onClick={() => generateExcel("purchases")} disabled={filteredPurchases.length === 0} className="justify-start gap-2.5" variant="outline">
                  <ArrowDownLeft className="w-4 h-4 text-blue-500" /> Export GSTR-2 (Purchases ITC)
                </Button>
                <Button onClick={() => generateExcel("gstr3b")} disabled={filteredInvoices.length === 0 && filteredPurchases.length === 0} className="justify-start gap-2.5" variant="secondary">
                  <Calculator className="w-4 h-4 text-amber-500" /> Export GSTR-3B (Net Return Summary)
                </Button>
                <Button onClick={() => generateExcel("both")} disabled={filteredInvoices.length === 0 && filteredPurchases.length === 0} className="justify-start gap-2.5 bg-primary text-primary-foreground">
                  <Sparkles className="w-4 h-4" /> Export Complete GST Package (All Sheets)
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Filter & Search Toolbar Card */}
      <Card className="border-border shadow-xs mb-6 bg-card">
        <CardContent className="p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          {/* Navigation Tabs (Overview / GSTR-1 / GSTR-2 / GSTR-3B) */}
          <div className="flex flex-wrap items-center gap-1.5 bg-muted/60 p-1 rounded-xl border border-border/80">
            <button
              type="button"
              onClick={() => setActiveTab("overview")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeTab === "overview"
                  ? "bg-background text-foreground shadow-xs border border-border/50"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              📊 Overview
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("gstr1")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                activeTab === "gstr1"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5" /> GSTR-1
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("gstr2")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                activeTab === "gstr2"
                  ? "bg-blue-600 text-white shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <ArrowDownLeft className="w-3.5 h-3.5" /> GSTR-2
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("gstr3b")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                activeTab === "gstr3b"
                  ? "bg-amber-600 text-white shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Calculator className="w-3.5 h-3.5" /> GSTR-3B
            </button>
          </div>

          {/* Search & Date Controls */}
          <div className="flex flex-wrap items-center gap-3 flex-1 md:flex-initial justify-end">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9 pr-3 bg-background shadow-xs h-9 text-xs w-full"
                placeholder="Search bill no, customer, date..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="flex items-center gap-2 bg-background px-3 py-1 rounded-lg border border-border shadow-xs h-9">
              <Calendar className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="bg-transparent text-xs text-foreground focus:outline-none w-28"
                title="Start Date"
              />
              <span className="text-xs text-muted-foreground font-medium">to</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="bg-transparent text-xs text-foreground focus:outline-none w-28"
                title="End Date"
              />
            </div>

            {(startDate || endDate || searchQuery) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setStartDate("");
                  setEndDate("");
                  setSearchQuery("");
                }}
                className="h-9 px-2.5 text-xs text-muted-foreground hover:text-foreground"
              >
                Reset
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Overview Tab Content */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="border-border shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between pb-2 border-b">
                <CardTitle className="font-display text-base flex items-center gap-2">
                  <ArrowUpRight className="w-5 h-5 text-emerald-600" /> Sales Summary (GSTR-1 Outward)
                </CardTitle>
                <span className="text-xs text-muted-foreground font-mono">{stats.count} Invoices</span>
              </CardHeader>
              <CardContent className="pt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                <StatCard label="Taxable Value" value={inr(stats.taxable)} className="text-blue-600" />
                <StatCard label="CGST (1.5%)" value={inr(stats.cgst)} className="text-amber-600" />
                <StatCard label="SGST (1.5%)" value={inr(stats.sgst)} className="text-amber-600" />
                <StatCard label="Total Output Tax" value={inr(stats.tax)} className="text-emerald-600 font-bold" />
              </CardContent>
            </Card>

            <Card className="border-border shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between pb-2 border-b">
                <CardTitle className="font-display text-base flex items-center gap-2">
                  <ArrowDownLeft className="w-5 h-5 text-blue-600" /> Purchase ITC Summary (GSTR-2 Inward)
                </CardTitle>
                <span className="text-xs text-muted-foreground font-mono">{stats.pCount} Bills</span>
              </CardHeader>
              <CardContent className="pt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                <StatCard label="Taxable Value" value={inr(stats.pTaxable)} className="text-blue-600" />
                <StatCard label="Input CGST" value={inr(stats.pCgst)} className="text-purple-600" />
                <StatCard label="Input SGST" value={inr(stats.pSgst)} className="text-purple-600" />
                <StatCard label="Total Tax Credit" value={inr(stats.pTax)} className="text-indigo-600 font-bold" />
              </CardContent>
            </Card>
          </div>

          {/* GSTR-3B Quick Liability Box */}
          <Card className="border-amber-500/30 bg-gradient-to-br from-amber-500/10 via-background to-amber-500/5 shadow-md">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-700 dark:text-amber-300 grid place-items-center">
                  <Calculator className="w-4 h-4" />
                </div>
                <div>
                  <CardTitle className="font-display text-lg">GSTR-3B Net Tax Settlement</CardTitle>
                  <p className="text-xs text-muted-foreground">Output Tax Liability minus Input Tax Credit (ITC)</p>
                </div>
              </div>
              <Button size="sm" onClick={() => setActiveTab("gstr3b")} variant="outline" className="text-xs gap-1 border-amber-500/30">
                View GSTR-3B Breakdown
              </Button>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div className="p-4 rounded-xl bg-background border border-border">
                <div className="text-xs text-muted-foreground">Total Output GST (Sales)</div>
                <div className="text-2xl font-extrabold font-display text-emerald-600 mt-1">{inr(stats.tax)}</div>
              </div>
              <div className="p-4 rounded-xl bg-background border border-border">
                <div className="text-xs text-muted-foreground">Total Input Tax Credit (Purchases)</div>
                <div className="text-2xl font-extrabold font-display text-blue-600 mt-1">{inr(stats.pTax)}</div>
              </div>
              <div className="p-4 rounded-xl bg-background border border-amber-500/40">
                <div className="text-xs font-semibold text-foreground">
                  {stats.excessItc > 0 ? "Excess ITC Available" : "Net Tax Payable to Govt"}
                </div>
                <div className={`text-2xl font-extrabold font-display mt-1 ${stats.excessItc > 0 ? "text-blue-600" : "text-rose-600"}`}>
                  {stats.excessItc > 0 ? inr(stats.excessItc) : inr(stats.netTotalPayable)}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* GSTR-1 Tab Content */}
      {activeTab === "gstr1" && (
        <Card className="border-border shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between border-b pb-3">
            <div>
              <CardTitle className="font-display text-base flex items-center gap-2">
                <FileText className="w-5 h-5 text-emerald-600" /> GSTR-1: Outward Taxable Supplies (Sales)
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                Details of all GST sales invoices issued during the period
              </p>
            </div>
            <Button size="sm" onClick={() => generateExcel("sales")} className="text-xs gap-1">
              <Download className="w-3.5 h-3.5" /> Export GSTR-1 Excel
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {isLoading ? (
              <p className="text-center text-muted-foreground py-12">Loading GSTR-1 sales data...</p>
            ) : filteredInvoices.length === 0 ? (
              <p className="text-center text-muted-foreground py-12">No GST sales invoices found for selected period.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-muted-foreground uppercase border-b bg-muted/40 font-semibold">
                    <tr>
                      <th className="py-3 px-4">Invoice No</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4 text-right">Taxable Value</th>
                      <th className="py-3 px-4 text-right">CGST (1.5%)</th>
                      <th className="py-3 px-4 text-right">SGST (1.5%)</th>
                      <th className="py-3 px-4 text-right">Total Tax (3%)</th>
                      <th className="py-3 px-4 text-right">Total Invoice</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {paginatedInvoices.map((i) => {
                      const invTaxable = i.subtotal - (i.discount || 0) - (i.oldGoldAmount || 0);
                      return (
                        <tr key={i.id || i._id} className="hover:bg-muted/30 transition-colors">
                          <td className="py-3 px-4 font-bold font-mono text-foreground">{i.number}</td>
                          <td className="py-3 px-4 text-muted-foreground">{formatDate(i.createdAt)}</td>
                          <td className="py-3 px-4 font-medium text-foreground">{i.customerName || "Walk-in"}</td>
                          <td className="py-3 px-4 text-right font-medium">{inr(invTaxable)}</td>
                          <td className="py-3 px-4 text-right text-muted-foreground">{inr(i.gstAmount / 2)}</td>
                          <td className="py-3 px-4 text-right text-muted-foreground">{inr(i.gstAmount / 2)}</td>
                          <td className="py-3 px-4 text-right font-semibold text-amber-600">{inr(i.gstAmount)}</td>
                          <td className="py-3 px-4 text-right font-extrabold text-emerald-600 text-sm font-display">{inr(i.total)}</td>
                          <td className="py-3 px-4 text-right">
                            <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setViewing(i)}>
                              <Eye className="w-3.5 h-3.5" />
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {totalPages > 1 && (
                  <div className="flex items-center justify-between px-4 py-3 border-t bg-muted/20">
                    <div className="text-xs text-muted-foreground">
                      Showing {(currentPage - 1) * 15 + 1} to {Math.min(currentPage * 15, filteredInvoices.length)} of {filteredInvoices.length} entries
                    </div>
                    <div className="flex gap-1">
                      <Button size="sm" variant="outline" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={currentPage === 1}>Prev</Button>
                      <Button size="sm" variant="outline" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}>Next</Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* GSTR-2 Tab Content */}
      {activeTab === "gstr2" && (
        <Card className="border-border shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between border-b pb-3">
            <div>
              <CardTitle className="font-display text-base flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-blue-600" /> GSTR-2: Inward Taxable Supplies (Purchases / ITC)
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                Details of Input Tax Credit (ITC) claimed on GST purchase bills
              </p>
            </div>
            <Button size="sm" onClick={() => generateExcel("purchases")} variant="outline" className="text-xs gap-1">
              <Download className="w-3.5 h-3.5" /> Export GSTR-2 Excel
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {isLoadingP ? (
              <p className="text-center text-muted-foreground py-12">Loading GSTR-2 purchase data...</p>
            ) : filteredPurchases.length === 0 ? (
              <p className="text-center text-muted-foreground py-12">No GST purchase bills found for selected period.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-muted-foreground uppercase border-b bg-muted/40 font-semibold">
                    <tr>
                      <th className="py-3 px-4">Bill No</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Supplier Name</th>
                      <th className="py-3 px-4 text-right">Taxable Value</th>
                      <th className="py-3 px-4 text-right">Input CGST</th>
                      <th className="py-3 px-4 text-right">Input SGST</th>
                      <th className="py-3 px-4 text-right">Total Tax Credit (ITC)</th>
                      <th className="py-3 px-4 text-right px-4">Bill Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {filteredPurchases.map((p) => {
                      const base = p.weight * p.ratePerGram + (p.makingCharge || 0);
                      const pTaxAmt = (base * (p.gstPct || 3)) / 100;
                      return (
                        <tr key={p.id || p._id} className="hover:bg-muted/30 transition-colors">
                          <td className="py-3 px-4 font-bold font-mono text-foreground">{p.billNo}</td>
                          <td className="py-3 px-4 text-muted-foreground">{formatDate(p.date)}</td>
                          <td className="py-3 px-4 font-medium text-foreground">{p.supplierName}</td>
                          <td className="py-3 px-4 text-right font-medium">{inr(base)}</td>
                          <td className="py-3 px-4 text-right text-muted-foreground">{inr(pTaxAmt / 2)}</td>
                          <td className="py-3 px-4 text-right text-muted-foreground">{inr(pTaxAmt / 2)}</td>
                          <td className="py-3 px-4 text-right font-semibold text-purple-600">{inr(pTaxAmt)}</td>
                          <td className="py-3 px-4 text-right font-extrabold text-foreground font-display text-sm px-4">{inr(p.total)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* GSTR-3B Tab Content */}
      {activeTab === "gstr3b" && (
        <div className="space-y-6">
          <Card className="border-border shadow-sm">
            <CardHeader className="border-b pb-3">
              <CardTitle className="font-display text-lg flex items-center gap-2">
                <Calculator className="w-5 h-5 text-amber-600" /> GSTR-3B Monthly Return Summary & Tax Computation
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                Self-assessment return summary computing Net Tax Liability after set-off of Input Tax Credit (ITC).
              </p>
            </CardHeader>
            <CardContent className="pt-6 space-y-6">
              {/* Section 3.1 */}
              <div className="space-y-2">
                <h4 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center text-xs">3.1</span>
                  Details of Outward Supplies (Sales Tax Liability)
                </h4>
                <div className="border rounded-lg overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-muted/40 font-semibold text-muted-foreground uppercase border-b">
                      <tr>
                        <th className="py-2.5 px-4">Nature of Supplies</th>
                        <th className="py-2.5 px-4 text-right">Total Taxable Value</th>
                        <th className="py-2.5 px-4 text-right">Integrated Tax (IGST)</th>
                        <th className="py-2.5 px-4 text-right">Central Tax (CGST)</th>
                        <th className="py-2.5 px-4 text-right">State Tax (SGST)</th>
                        <th className="py-2.5 px-4 text-right">Total Tax Liability</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b">
                        <td className="py-3 px-4 font-semibold text-foreground">(a) Outward Taxable Supplies (Jewellery Sales)</td>
                        <td className="py-3 px-4 text-right font-medium">{inr(stats.taxable)}</td>
                        <td className="py-3 px-4 text-right text-muted-foreground">₹0</td>
                        <td className="py-3 px-4 text-right font-medium">{inr(stats.cgst)}</td>
                        <td className="py-3 px-4 text-right font-medium">{inr(stats.sgst)}</td>
                        <td className="py-3 px-4 text-right font-bold text-emerald-600 font-display">{inr(stats.tax)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Section 4 */}
              <div className="space-y-2">
                <h4 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-blue-500 text-white flex items-center justify-center text-xs">4</span>
                  Eligible Input Tax Credit (ITC Available from Purchases)
                </h4>
                <div className="border rounded-lg overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-muted/40 font-semibold text-muted-foreground uppercase border-b">
                      <tr>
                        <th className="py-2.5 px-4">Details of Credit</th>
                        <th className="py-2.5 px-4 text-right">Total Taxable Value</th>
                        <th className="py-2.5 px-4 text-right">Input IGST</th>
                        <th className="py-2.5 px-4 text-right">Input CGST</th>
                        <th className="py-2.5 px-4 text-right">Input SGST</th>
                        <th className="py-2.5 px-4 text-right">Total Available ITC</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b">
                        <td className="py-3 px-4 font-semibold text-foreground">(A) ITC Available (Inward Purchases)</td>
                        <td className="py-3 px-4 text-right font-medium">{inr(stats.pTaxable)}</td>
                        <td className="py-3 px-4 text-right text-muted-foreground">₹0</td>
                        <td className="py-3 px-4 text-right font-medium">{inr(stats.pCgst)}</td>
                        <td className="py-3 px-4 text-right font-medium">{inr(stats.pSgst)}</td>
                        <td className="py-3 px-4 text-right font-bold text-blue-600 font-display">{inr(stats.pTax)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Section 6.1 */}
              <div className="space-y-2">
                <h4 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-amber-500 text-white flex items-center justify-center text-xs">6.1</span>
                  Payment of Tax (Net Liability after Set-Off)
                </h4>
                <div className="border rounded-lg overflow-x-auto bg-amber-500/5">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-amber-500/10 font-semibold text-foreground uppercase border-b">
                      <tr>
                        <th className="py-2.5 px-4">Description</th>
                        <th className="py-2.5 px-4 text-right">Tax Payable (Output)</th>
                        <th className="py-2.5 px-4 text-right">Paid Through ITC</th>
                        <th className="py-2.5 px-4 text-right">Net Tax Payable (Cash)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      <tr>
                        <td className="py-3 px-4 font-semibold">Central Tax (CGST)</td>
                        <td className="py-3 px-4 text-right font-medium">{inr(stats.cgst)}</td>
                        <td className="py-3 px-4 text-right text-blue-600 font-medium">{inr(Math.min(stats.cgst, stats.pCgst))}</td>
                        <td className="py-3 px-4 text-right font-bold text-foreground">{inr(stats.netCgstPayable)}</td>
                      </tr>
                      <tr>
                        <td className="py-3 px-4 font-semibold">State Tax (SGST)</td>
                        <td className="py-3 px-4 text-right font-medium">{inr(stats.sgst)}</td>
                        <td className="py-3 px-4 text-right text-blue-600 font-medium">{inr(Math.min(stats.sgst, stats.pSgst))}</td>
                        <td className="py-3 px-4 text-right font-bold text-foreground">{inr(stats.netSgstPayable)}</td>
                      </tr>
                      <tr className="bg-background font-extrabold text-sm">
                        <td className="py-3 px-4 text-foreground font-display">Total Net Tax Payable</td>
                        <td className="py-3 px-4 text-right font-display">{inr(stats.tax)}</td>
                        <td className="py-3 px-4 text-right text-blue-600 font-display">{inr(Math.min(stats.tax, stats.pTax))}</td>
                        <td className={`py-3 px-4 text-right font-display ${stats.netTotalPayable > 0 ? "text-rose-600" : "text-emerald-600"}`}>
                          {inr(stats.netTotalPayable)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {viewing && <InvoiceModal inv={viewing} onClose={() => setViewing(null)} />}
    </Layout>
  );
}

function StatCard({ label, value, className }: { label: string; value: string | number; className?: string }) {
  return (
    <div className="bg-muted/30 p-3.5 rounded-xl border border-border">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`text-lg font-extrabold font-display mt-1 ${className || 'text-foreground'}`}>{value}</div>
    </div>
  );
}

function InvoiceModal({ inv, onClose }: { inv: any; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-100 bg-black/60 flex justify-center items-start p-2 sm:p-4 md:py-6 overflow-y-auto pointer-events-auto print:static print:inset-auto print:block print:w-full print:h-auto print:min-h-0 print:p-0 print:m-0 print:bg-white print:overflow-visible">
      <div
        className="bg-white w-full max-w-4xl rounded-lg shadow-xl text-slate-900 my-auto relative flex flex-col print:static print:inset-auto print:top-0 print:block print:w-full print:max-w-none print:m-0 print:my-0 print:p-0 print:shadow-none print:border-none print:h-auto print:min-h-0 printable-invoice-modal"
        data-printable="true"
      >
        <style>{`
          @media print {
            @page {
              size: A4 portrait;
              margin: 8mm;
            }
            html, body {
              background: white !important;
              color: black !important;
              width: 100% !important;
              height: auto !important;
              margin: 0 !important;
              padding: 0 !important;
              overflow: visible !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            ::-webkit-scrollbar,
            *::-webkit-scrollbar {
              display: none !important;
              width: 0 !important;
              height: 0 !important;
              background: transparent !important;
            }
            * {
              scrollbar-width: none !important;
              -ms-overflow-style: none !important;
              box-sizing: border-box !important;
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
          }
        `}</style>
        <div className="p-4 sm:p-6 bg-white w-full print:w-full print:m-0 print:min-h-[273mm] print:flex print:flex-col print:justify-between print:border print:border-slate-300 print:p-4">
          <div className="w-full">
          <ShopHeader documentLabel={inv.type === "GST" ? "Tax Invoice" : "Invoice"} compact />

          {/* Invoice Meta & Customer Details */}
          <div className="flex justify-between items-start mb-4 text-sm gap-4 w-full">
            <div className="w-1/2 pr-2">
              <div className="font-bold text-xs text-slate-500 uppercase tracking-wider mb-0.5">Billed To:</div>
              <div className="font-bold text-base text-slate-900 leading-tight break-words">{inv.customerName}</div>
              <div className="text-slate-700 leading-snug text-sm font-medium">{inv.customerMobile}</div>
              <div className="text-slate-700 leading-snug text-sm break-words">{inv.customerAddress || "Address not provided"}</div>
            </div>
            <div className="w-1/2 pl-2 flex flex-col items-end text-right">
              <div className="text-xl font-display font-bold mb-1 text-slate-900">
                {inv.type === "GST" ? "TAX INVOICE" : "INVOICE"}
              </div>
              <table className="text-slate-700 text-sm">
                <tbody>
                  <tr>
                    <td className="pr-2 py-0.5 text-right font-medium text-slate-500 whitespace-nowrap">Invoice Type:</td>
                    <td className="py-0.5 font-bold text-slate-900 text-right">{inv.type === "GST" ? "GST Invoice" : (inv.number?.startsWith("MAN-") ? "Manual Due" : "Regular Invoice")}</td>
                  </tr>
                  <tr>
                    <td className="pr-2 py-0.5 text-right font-medium text-slate-500 whitespace-nowrap">Invoice No:</td>
                    <td className="py-0.5 font-bold text-slate-900 text-right break-all">{inv.number}</td>
                  </tr>
                  <tr>
                    <td className="pr-2 py-0.5 text-right font-medium text-slate-500 whitespace-nowrap">Invoice Date:</td>
                    <td className="py-0.5 font-semibold text-slate-900 text-right whitespace-nowrap">{formatDateUtil(inv.createdAt)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Items Table */}
          <div className="w-full mb-4 overflow-visible">
            <table className="w-full text-[13px] border-collapse border border-slate-300 table-fixed">
              {inv.type === "GST" ? (
                <colgroup>
                  <col className="w-[4%]" />
                  <col className="w-[20%]" />
                  <col className="w-[8%]" />
                  <col className="w-[5%]" />
                  <col className="w-[8%]" />
                  <col className="w-[7%]" />
                  <col className="w-[8%]" />
                  <col className="w-[11%]" />
                  <col className="w-[12%]" />
                  <col className="w-[6%]" />
                  <col className="w-[11%]" />
                </colgroup>
              ) : (
                <colgroup>
                  <col className="w-[4%]" />
                  <col className="w-[24%]" />
                  <col className="w-[5%]" />
                  <col className="w-[9%]" />
                  <col className="w-[8%]" />
                  <col className="w-[9%]" />
                  <col className="w-[12%]" />
                  <col className="w-[12%]" />
                  <col className="w-[6%]" />
                  <col className="w-[11%]" />
                </colgroup>
              )}
              <thead className="bg-slate-100 text-xs">
                <tr>
                  <th className="border border-slate-300 py-1.5 px-1 text-center text-slate-600">#</th>
                  <th className="border border-slate-300 py-1.5 px-1.5 text-left text-slate-600">Description of Goods</th>
                  {inv.type === "GST" && <th className="border border-slate-300 py-1.5 px-1 text-center text-slate-600">HSN</th>}
                  <th className="border border-slate-300 py-1.5 px-1 text-right text-slate-600">Pcs</th>
                  <th className="border border-slate-300 py-1.5 px-1 text-right text-slate-600">Gross Wt</th>
                  <th className="border border-slate-300 py-1.5 px-1 text-right text-slate-600">less Wt</th>
                  <th className="border border-slate-300 py-1.5 px-1 text-right text-slate-600">Net Wt</th>
                  <th className="border border-slate-300 py-1.5 px-1 text-right text-slate-600">Rate/g</th>
                  <th className="border border-slate-300 py-1.5 px-1 text-right text-slate-600">Amount</th>
                  <th className="border border-slate-300 py-1.5 px-1 text-right text-slate-600">Making (%)</th>
                  <th className="border border-slate-300 py-1.5 px-1 text-right text-slate-600">Total</th>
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
                    <tr key={i} className="border-b border-slate-300 last:border-0">
                      <td className="border border-slate-300 py-1.5 px-1 text-center text-slate-600">{i + 1}</td>
                      <td className="border border-slate-300 py-1.5 px-1.5 break-words">
                        <div className="font-semibold text-sm leading-tight">{it.name}</div>
                        <div className="text-[11px] text-slate-500">Purity: {it.purity || "-"}</div>
                      </td>
                      {inv.type === "GST" && <td className="border border-slate-300 py-1.5 px-1 text-center text-xs">{it.hsnCode || ''}</td>}
                      <td className="border border-slate-300 py-1.5 px-1 text-right">{it.qty || 1}</td>
                      <td className="border border-slate-300 py-1.5 px-1 text-right whitespace-nowrap">{gw !== undefined ? `${gw} g` : '0 g'}</td>
                      <td className="border border-slate-300 py-1.5 px-1 text-right whitespace-nowrap">{sw ? `${sw} g` : '0 g'}</td>
                      <td className="border border-slate-300 py-1.5 px-1 text-right whitespace-nowrap">{it.netWeight !== undefined ? `${it.netWeight} g` : '0 g'}</td>
                      <td className="border border-slate-300 py-1.5 px-1 text-right font-mono text-[12.5px] whitespace-nowrap">{inr(displayRate)}</td>
                      <td className="border border-slate-300 py-1.5 px-1 text-right font-mono text-[12.5px] whitespace-nowrap">{inr(amount)}</td>
                      <td className="border border-slate-300 py-1.5 px-1 text-right whitespace-nowrap">
                        {(() => {
                          const pct = it.makingChargePct || (it.makingCharge > 0 && it.netWeight > 0 && it.ratePerGram > 0 ? (it.makingCharge / (it.netWeight * it.ratePerGram)) * 100 : 0);
                          return pct > 0 ? `${Number.isInteger(pct) ? pct : pct.toFixed(1)}%` : '0%';
                        })()}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-1 text-right font-bold font-mono text-[12.5px] whitespace-nowrap">{inr(lineTotal)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Calculations & Totals */}
          <div className="flex justify-between items-start text-sm gap-4 my-3 w-full">
            <div className="w-1/2 pr-4">
              {((inv.balanceDue || 0) <= 0) && (
                <div className="p-2.5 bg-green-50 border border-green-200 text-green-800 text-center font-bold rounded tracking-widest text-base">
                  PAYMENT DONE
                </div>
              )}
            </div>
            <div className="w-1/2 max-w-sm ml-auto">
              <table className="w-full text-sm">
                <tbody>
                  <tr><td className="py-1 text-slate-600">Subtotal</td><td className="py-1 pr-1 text-right font-semibold font-mono text-slate-900">{inr(inv.subtotal)}</td></tr>
                  {inv.discount > 0 && <tr><td className="py-1 text-slate-600">Discount</td><td className="py-1 pr-1 text-right font-semibold font-mono text-green-700">- {inr(inv.discount)}</td></tr>}
                  {inv.oldGoldAmount > 0 && <tr><td className="py-1 text-slate-600">Old Gold / Silver Exchange</td><td className="py-1 pr-1 text-right font-semibold font-mono text-green-700">- {inr(inv.oldGoldAmount)}</td></tr>}
                  {inv.type === "GST" && (
                    <>
                      <tr><td className="py-1 text-slate-600">CGST @ 1.5%</td><td className="py-1 pr-1 text-right font-semibold font-mono text-slate-900">{inr(inv.gstAmount / 2)}</td></tr>
                      <tr><td className="py-1 text-slate-600">SGST @ 1.5%</td><td className="py-1 pr-1 text-right font-semibold font-mono text-slate-900">{inr(inv.gstAmount / 2)}</td></tr>
                    </>
                  )}
                  {(() => {
                    const preRound = Math.round((inv.subtotal - inv.discount - inv.oldGoldAmount + (inv.type === "GST" ? inv.gstAmount : 0)) * 100) / 100;
                    const roundOff = Math.round((inv.total - preRound) * 100) / 100;
                    return roundOff !== 0 ? <tr><td className="py-1 text-slate-600">Round Off</td><td className="py-1 pr-1 text-right font-semibold font-mono text-slate-900">{inr(roundOff)}</td></tr> : null;
                  })()}
                  <tr className="border-t-2 border-slate-300 text-base">
                    <td className="py-1.5 font-bold text-slate-900">Grand Total</td>
                    <td className="py-1.5 pr-1 text-right font-bold font-mono text-slate-900">{inr(inv.total)}</td>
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
                            const rawMode = (p.mode || "").trim();
                            const lower = rawMode.toLowerCase();

                            if (lower === "advance" || lower.includes("advance")) {
                              advancePaid += amt;
                            } else {
                              let cleanMode = "Cash";
                              if (lower === "cash") cleanMode = "Cash";
                              else if (lower === "upi" || lower === "gpay" || lower === "phonepe" || lower === "paytm" || lower === "qr") cleanMode = "UPI";
                              else if (lower === "card" || lower === "debit card" || lower === "credit card") cleanMode = "Card";
                              else if (lower === "bank" || lower === "neft" || lower === "rtgs" || lower === "imps" || lower === "cheque") cleanMode = "Bank";
                              else if (lower === "emi" || lower.includes("finance") || lower.includes("loan")) cleanMode = "EMI";
                              else cleanMode = rawMode || "Other";

                              modeTotals[cleanMode] = (modeTotals[cleanMode] || 0) + amt;
                            }
                          });
                        } else if ((inv.amountPaid || 0) > 0) {
                          const rawMode = (inv.paymentMode || "").trim();
                          const lower = rawMode.toLowerCase();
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
                            cleanMode = rawMode || "Cash";
                          }

                          if (cleanMode) {
                            modeTotals[cleanMode] = inv.amountPaid || 0;
                          }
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

                        const distinctModesCount = sortedModes.length;
                        const hasMultiplePayments = distinctModesCount > 1 || (distinctModesCount >= 1 && advancePaid > 0);

                        return (
                          <>
                            {advancePaid > 0 && (
                              <tr className="border-t border-slate-200 text-sm">
                                <td className="py-1 text-slate-600">Advance Settled</td>
                                <td className="py-1 pr-1 text-right font-medium font-mono text-green-700">{inr(advancePaid)}</td>
                              </tr>
                            )}
                            {sortedModes.map((mode, idx) => (
                              <tr
                                key={mode}
                                className={idx === 0 && advancePaid === 0 ? "border-t border-slate-200 text-sm" : "text-sm"}
                              >
                                <td className="py-1 text-slate-600">Paid ({mode})</td>
                                <td className="py-1 pr-1 text-right font-medium font-mono text-green-700">{inr(modeTotals[mode])}</td>
                              </tr>
                            ))}
                            {hasMultiplePayments && (
                              <tr className="text-sm border-t border-slate-200 font-bold">
                                <td className="py-1 text-slate-800">Total Paid</td>
                                <td className="py-1 pr-1 text-right font-mono text-green-700">{inr(inv.amountPaid || 0)}</td>
                              </tr>
                            )}
                          </>
                        );
                      })()}
                      <tr>
                        <td className="py-1 font-bold text-base">Balance Due</td>
                        <td className="py-1 pr-1 text-right font-bold font-mono text-base text-rose-700">{inr(inv.balanceDue || 0)}</td>
                      </tr>
                    </>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          </div>

          <div className="w-full print:mt-auto pt-4">
          {/* Full-Width Barcode & Scan Block */}
          <div className="mb-2 w-full print:break-inside-avoid">
            <div className="text-xs text-slate-500 uppercase tracking-wider font-bold mb-1 text-left">
              Scan & Pay
            </div>
            <div className="w-full block">
              <PaymentQr amount={inv.balanceDue || 0} compact={false} />
            </div>
          </div>

          {/* Signatures */}
          <div className="mt-6 grid grid-cols-2 gap-8 items-end text-xs font-bold text-slate-500 uppercase tracking-wider print:break-inside-avoid">
            <div className="text-center">
              {inv.customerSignature ? (
                <img src={inv.customerSignature} alt="Customer Signature" className="h-10 mx-auto mb-1 object-contain" />
              ) : (
                <div className="w-36 border-t border-slate-400 mb-1 mx-auto"></div>
              )}
              Customer Signature
            </div>
            <div className="text-center">
              {inv.authorizedSignatory ? (
                <img src={inv.authorizedSignatory} alt="Authorized Signatory" className="h-10 mx-auto mb-1 object-contain" />
              ) : (
                <div className="w-36 border-t border-slate-400 mb-1 mx-auto"></div>
              )}
              Authorized Signatory
            </div>
          </div>
          <div className="mt-3 border-t border-slate-200 pt-2 text-center text-[11px] leading-snug text-slate-600 print:break-inside-avoid">
            <InvoiceTerms compact />
          </div>
          </div>
        </div>
        
        {/* Action Buttons */}
        <div className="bg-slate-100 p-4 border-t border-slate-200 rounded-b-lg flex justify-end gap-3 print:hidden">
          <Button variant="outline" onClick={onClose}>Close</Button>
          <Button onClick={() => window.print()}>
            <Printer className="w-4 h-4 mr-2" /> Print Bill
          </Button>
        </div>
      </div>
    </div>
  );
}