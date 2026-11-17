import { useState, useMemo, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { inr, type Invoice } from "@/lib/storage";
import { formatDate } from "@/lib/utils";
import {
  FileText,
  Printer,
  Download,
  Calendar,
  Layers,
  ArrowRight,
  Receipt,
  FileSpreadsheet,
  AlertCircle,
  Eye,
  CheckCircle2,
} from "lucide-react";
import {
  generateGstReportPdf,
  generateDetailedInvoicesPdf,
  calculateInvoiceTaxes,
} from "@/lib/invoicePdf";

interface ExportInvoicesPdfModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  allInvoices: Invoice[];
  currentFilteredInvoices?: Invoice[];
  onOpenBatchPrint: (selectedInvoices: Invoice[]) => void;
}

export function ExportInvoicesPdfModal({
  open,
  onOpenChange,
  allInvoices,
  currentFilteredInvoices = [],
  onOpenBatchPrint,
}: ExportInvoicesPdfModalProps) {
  // Sort invoices in chronological order (oldest to newest) for sequence selection
  const sortedInvoices = useMemo(() => {
    return [...allInvoices].sort((a, b) => {
      const dateA = new Date(a.createdAt || 0).getTime();
      const dateB = new Date(b.createdAt || 0).getTime();
      if (dateA !== dateB) return dateA - dateB;
      return (a.number || "").localeCompare(b.number || "", undefined, { numeric: true });
    });
  }, [allInvoices]);

  // Default selection: from first to last of filtered or all invoices
  const [fromInvoice, setFromInvoice] = useState<string>("");
  const [toInvoice, setToInvoice] = useState<string>("");
  const [activeTab, setActiveTab] = useState<"export" | "preview">("export");
  const [filterSearch, setFilterSearch] = useState("");

  // Initialize or reset when dialog opens
  useEffect(() => {
    if (open && sortedInvoices.length > 0) {
      const sourceList =
        currentFilteredInvoices.length > 0
          ? [...currentFilteredInvoices].sort(
              (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
            )
          : sortedInvoices;

      setFromInvoice(sourceList[0]?.number || sortedInvoices[0]?.number || "");
      setToInvoice(sourceList[sourceList.length - 1]?.number || sortedInvoices[sortedInvoices.length - 1]?.number || "");
    }
  }, [open, sortedInvoices, currentFilteredInvoices]);

  // Extract selected invoices in range between fromInvoice and toInvoice
  const selectedInvoices = useMemo(() => {
    if (!sortedInvoices.length) return [];
    if (!fromInvoice && !toInvoice) return sortedInvoices;

    const fromIdx = sortedInvoices.findIndex(
      (i) => (i.number || "").trim().toLowerCase() === fromInvoice.trim().toLowerCase()
    );
    const toIdx = sortedInvoices.findIndex(
      (i) => (i.number || "").trim().toLowerCase() === toInvoice.trim().toLowerCase()
    );

    // If both exact invoice numbers are found in sequence
    if (fromIdx !== -1 && toIdx !== -1) {
      const start = Math.min(fromIdx, toIdx);
      const end = Math.max(fromIdx, toIdx);
      return sortedInvoices.slice(start, end + 1);
    }

    // Fallback: If user typed partial or custom numeric range (e.g. numeric match)
    const fromNum = parseInt(fromInvoice.replace(/\D/g, ""), 10);
    const toNum = parseInt(toInvoice.replace(/\D/g, ""), 10);

    if (!isNaN(fromNum) && !isNaN(toNum)) {
      const minN = Math.min(fromNum, toNum);
      const maxN = Math.max(fromNum, toNum);
      const matches = sortedInvoices.filter((i) => {
        const n = parseInt(i.number.replace(/\D/g, ""), 10);
        return !isNaN(n) && n >= minN && n <= maxN;
      });
      if (matches.length > 0) return matches;
    }

    // Default fallback to all if no match found
    return sortedInvoices;
  }, [sortedInvoices, fromInvoice, toInvoice]);

  // Aggregate stats of selected range
  const rangeStats = useMemo(() => {
    let taxable = 0;
    let cgst = 0;
    let sgst = 0;
    let totalTax = 0;
    let total = 0;

    selectedInvoices.forEach((inv) => {
      const t = calculateInvoiceTaxes(inv);
      taxable += t.taxable;
      cgst += t.cgst;
      sgst += t.sgst;
      totalTax += t.totalTax;
      total += t.total;
    });

    const dates = selectedInvoices
      .map((i) => i.createdAt)
      .filter(Boolean)
      .sort();
    const startDate = dates.length > 0 ? formatDate(dates[0]) : "-";
    const endDate = dates.length > 0 ? formatDate(dates[dates.length - 1]) : "-";

    return {
      taxable,
      cgst,
      sgst,
      totalTax,
      total,
      count: selectedInvoices.length,
      startDate,
      endDate,
    };
  }, [selectedInvoices]);

  // Quick preset selection handlers
  const handleSelectAll = () => {
    if (sortedInvoices.length === 0) return;
    setFromInvoice(sortedInvoices[0].number);
    setToInvoice(sortedInvoices[sortedInvoices.length - 1].number);
  };

  const handleSelectFiltered = () => {
    if (currentFilteredInvoices.length === 0) return;
    const sorted = [...currentFilteredInvoices].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
    setFromInvoice(sorted[0].number);
    setToInvoice(sorted[sorted.length - 1].number);
  };

  const handleSelectLastN = (n: number) => {
    if (sortedInvoices.length === 0) return;
    const startIdx = Math.max(0, sortedInvoices.length - n);
    setFromInvoice(sortedInvoices[startIdx].number);
    setToInvoice(sortedInvoices[sortedInvoices.length - 1].number);
  };

  // Export handlers
  const handleDownloadGstReport = () => {
    if (selectedInvoices.length === 0) return;
    generateGstReportPdf(selectedInvoices, fromInvoice, toInvoice);
    onOpenChange(false);
  };

  const handleDownloadAllBillsPdf = () => {
    if (selectedInvoices.length === 0) return;
    generateDetailedInvoicesPdf(selectedInvoices, fromInvoice, toInvoice);
    onOpenChange(false);
  };

  const handleLaunchPrintView = () => {
    if (selectedInvoices.length === 0) return;
    onOpenChange(false);
    onOpenBatchPrint(selectedInvoices);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[92vh] overflow-hidden flex flex-col p-0 gap-0">
        <DialogHeader className="p-5 border-b border-border bg-muted/20">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary grid place-items-center">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="font-display text-xl font-bold text-foreground">
                Export Invoices to PDF / GST Return
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                Select from which invoice to which invoice you want to save as PDF or generate GST filing reports.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Range Selection Card */}
          <div className="bg-muted/30 p-4 rounded-xl border border-border space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Receipt className="w-3.5 h-3.5 text-primary" /> Select Invoice Range
              </Label>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] text-muted-foreground">Quick Presets:</span>
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="px-2 py-0.5 text-[11px] font-semibold bg-background hover:bg-muted text-foreground border rounded-md transition-colors"
                >
                  All ({sortedInvoices.length})
                </button>
                {currentFilteredInvoices.length > 0 &&
                  currentFilteredInvoices.length !== sortedInvoices.length && (
                    <button
                      type="button"
                      onClick={handleSelectFiltered}
                      className="px-2 py-0.5 text-[11px] font-semibold bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 rounded-md transition-colors"
                    >
                      Current Filtered ({currentFilteredInvoices.length})
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() => handleSelectLastN(50)}
                  className="px-2 py-0.5 text-[11px] font-semibold bg-background hover:bg-muted text-foreground border rounded-md transition-colors"
                >
                  Last 50
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectLastN(20)}
                  className="px-2 py-0.5 text-[11px] font-semibold bg-background hover:bg-muted text-foreground border rounded-md transition-colors"
                >
                  Last 20
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div>
                <Label className="text-xs text-foreground font-medium mb-1.5 block">
                  From Invoice No.
                </Label>
                <div className="relative">
                  <Input
                    list="from-invoices-list"
                    value={fromInvoice}
                    onChange={(e) => setFromInvoice(e.target.value)}
                    placeholder="e.g. GST-0001"
                    className="h-9 font-mono text-xs uppercase"
                  />
                  <datalist id="from-invoices-list">
                    {sortedInvoices.map((inv) => (
                      <option key={`from-${inv.id || inv._id || inv.number}`} value={inv.number}>
                        {inv.number} - {inv.customerName || "Walk-in"} ({formatDate(inv.createdAt)})
                      </option>
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <Label className="text-xs text-foreground font-medium mb-1.5 block">
                  To Invoice No.
                </Label>
                <div className="relative">
                  <Input
                    list="to-invoices-list"
                    value={toInvoice}
                    onChange={(e) => setToInvoice(e.target.value)}
                    placeholder="e.g. GST-0482"
                    className="h-9 font-mono text-xs uppercase"
                  />
                  <datalist id="to-invoices-list">
                    {sortedInvoices.map((inv) => (
                      <option key={`to-${inv.id || inv._id || inv.number}`} value={inv.number}>
                        {inv.number} - {inv.customerName || "Walk-in"} ({formatDate(inv.createdAt)})
                      </option>
                    ))}
                  </datalist>
                </div>
              </div>
            </div>

            {/* Selection info feedback */}
            <div className="flex items-center justify-between text-xs text-muted-foreground pt-1 border-t border-border/60">
              <div className="flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>
                  Range: <span className="font-mono font-bold text-foreground">{fromInvoice || "Start"}</span> to{" "}
                  <span className="font-mono font-bold text-foreground">{toInvoice || "End"}</span>
                </span>
              </div>
              <div>
                Date span: <span className="font-medium text-foreground">{rangeStats.startDate}</span> to{" "}
                <span className="font-medium text-foreground">{rangeStats.endDate}</span>
              </div>
            </div>
          </div>

          {/* Live GST & Revenue Summary KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-background p-3 rounded-xl border border-border shadow-xs">
              <div className="text-[11px] font-medium text-muted-foreground uppercase">Selected Invoices</div>
              <div className="text-xl font-extrabold font-display mt-0.5 text-foreground">
                {rangeStats.count}
              </div>
              <div className="text-[10px] text-muted-foreground mt-0.5">Ready for PDF Export</div>
            </div>

            <div className="bg-background p-3 rounded-xl border border-border shadow-xs">
              <div className="text-[11px] font-medium text-muted-foreground uppercase">Taxable Value</div>
              <div className="text-xl font-extrabold font-display mt-0.5 text-blue-600">
                {inr(rangeStats.taxable)}
              </div>
              <div className="text-[10px] text-muted-foreground mt-0.5">GSTR-3B Box 3.1</div>
            </div>

            <div className="bg-background p-3 rounded-xl border border-border shadow-xs">
              <div className="text-[11px] font-medium text-muted-foreground uppercase">Output GST (3%)</div>
              <div className="text-xl font-extrabold font-display mt-0.5 text-amber-600">
                {inr(rangeStats.totalTax)}
              </div>
              <div className="text-[10px] text-muted-foreground mt-0.5">
                CGST: {inr(rangeStats.cgst)} | SGST: {inr(rangeStats.sgst)}
              </div>
            </div>

            <div className="bg-background p-3 rounded-xl border border-border shadow-xs">
              <div className="text-[11px] font-medium text-muted-foreground uppercase">Grand Invoice Total</div>
              <div className="text-xl font-extrabold font-display mt-0.5 text-emerald-600">
                {inr(rangeStats.total)}
              </div>
              <div className="text-[10px] text-muted-foreground mt-0.5">Customer Gross Total</div>
            </div>
          </div>

          {/* Toggle between Export Options & List Preview */}
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <button
              type="button"
              onClick={() => setActiveTab("export")}
              className={`px-3 py-1 text-xs font-bold rounded-lg transition-colors ${
                activeTab === "export"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              🚀 PDF Export Options
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("preview")}
              className={`px-3 py-1 text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 ${
                activeTab === "preview"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Eye className="w-3.5 h-3.5" /> Preview Selected ({rangeStats.count})
            </button>
          </div>

          {activeTab === "export" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
              {/* Option 1: GST Filing PDF Table */}
              <div className="border border-emerald-500/20 bg-emerald-500/5 hover:bg-emerald-500/10 transition-colors p-4 rounded-xl flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="p-1.5 rounded-lg bg-emerald-600 text-white">
                      <FileSpreadsheet className="w-4 h-4" />
                    </span>
                    <h4 className="font-display font-bold text-base text-foreground">
                      GSTR-1 Return Report PDF
                    </h4>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Download a clean, official A4 landscape PDF summary register with Taxable Values, CGST (1.5%), SGST (1.5%), and GSTR-3B Box 3.1 totals ready to fill on the GST portal or send to your CA.
                  </p>
                </div>
                <Button
                  onClick={handleDownloadGstReport}
                  disabled={rangeStats.count === 0}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs gap-1.5 shadow-sm"
                >
                  <Download className="w-4 h-4" /> Download GST Filing Report (PDF)
                </Button>
              </div>

              {/* Option 2: Print / Save All Full Bills */}
              <div className="border border-primary/30 bg-primary/5 hover:bg-primary/10 transition-colors p-4 rounded-xl flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="p-1.5 rounded-lg bg-primary text-primary-foreground">
                      <Printer className="w-4 h-4" />
                    </span>
                    <h4 className="font-display font-bold text-base text-foreground">
                      Print / Save All Invoices as PDF
                    </h4>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Opens all {rangeStats.count} complete Tax Invoices with logo, items table, weights, and signatures. Select &ldquo;Save as PDF&rdquo; in the print dialog to save the entire bill book as a single PDF.
                  </p>
                </div>
                <Button
                  onClick={handleLaunchPrintView}
                  disabled={rangeStats.count === 0}
                  className="w-full font-semibold text-xs gap-1.5 shadow-sm"
                >
                  <Printer className="w-4 h-4" /> Print / Save Invoices (PDF)
                </Button>
              </div>

              {/* Option 3: Direct Download All Bills PDF */}
              <div className="sm:col-span-2 border border-blue-500/20 bg-blue-500/5 hover:bg-blue-500/10 transition-colors p-4 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="p-1.5 rounded-lg bg-blue-600 text-white">
                      <FileText className="w-4 h-4" />
                    </span>
                    <h4 className="font-display font-bold text-sm text-foreground">
                      Direct Download Full Invoices PDF
                    </h4>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Instant 1-click download of all selected customer bills formatted with full jewellery item specifications.
                  </p>
                </div>
                <Button
                  variant="outline"
                  onClick={handleDownloadAllBillsPdf}
                  disabled={rangeStats.count === 0}
                  className="shrink-0 text-xs font-semibold gap-1.5 border-blue-300 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                >
                  <Download className="w-3.5 h-3.5" /> Direct Download PDF
                </Button>
              </div>
            </div>
          ) : (
            /* Selected Invoices Table Preview */
            <div className="space-y-2">
              <div className="max-h-64 overflow-y-auto border rounded-lg">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-muted/60 text-muted-foreground sticky top-0 border-b">
                    <tr>
                      <th className="py-2 px-3">#</th>
                      <th className="py-2 px-3">Invoice No</th>
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3">Customer</th>
                      <th className="py-2 px-3 text-right">Taxable</th>
                      <th className="py-2 px-3 text-right">GST (3%)</th>
                      <th className="py-2 px-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {selectedInvoices.map((inv, i) => {
                      const t = calculateInvoiceTaxes(inv);
                      return (
                        <tr key={inv.id || inv._id || i} className="hover:bg-muted/30">
                          <td className="py-2 px-3 text-muted-foreground font-mono">{i + 1}</td>
                          <td className="py-2 px-3 font-bold font-mono text-foreground">{inv.number}</td>
                          <td className="py-2 px-3 text-muted-foreground">
                            {inv.createdAt ? formatDate(inv.createdAt) : "-"}
                          </td>
                          <td className="py-2 px-3">
                            <div className="font-medium text-foreground">{inv.customerName || "Walk-in"}</div>
                            {inv.customerMobile && (
                              <div className="text-[10px] text-muted-foreground font-mono">
                                {inv.customerMobile}
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right font-mono">{inr(t.taxable)}</td>
                          <td className="py-2 px-3 text-right font-mono text-amber-600 font-medium">
                            {inr(t.totalTax)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-foreground">
                            {inr(inv.total)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-border bg-muted/20 flex items-center justify-between">
          <div className="text-xs text-muted-foreground">
            {rangeStats.count} {rangeStats.count === 1 ? "invoice" : "invoices"} selected ({inr(rangeStats.total)})
          </div>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
