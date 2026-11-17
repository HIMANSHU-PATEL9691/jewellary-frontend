import { Link } from "react-router-dom";
import { useState, useMemo } from "react";
import { Layout } from "@/components/Layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { inr, type Invoice, useLocalState } from "@/lib/storage";
import { formatDate, useDebounce, formatDate as formatDateUtil } from "@/lib/utils";
import {
  Receipt,
  Trash2,
  TrendingUp,
  Search,
  Download,
  Plus,
  Calendar,
  Filter,
  DollarSign,
  User,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  Sparkles,
  X,
  FileText,
  Eye,
} from "lucide-react";
import { ExportInvoicesPdfModal } from "@/components/ExportInvoicesPdfModal";
import { BatchInvoicePrintModal } from "@/components/BatchInvoicePrintModal";
import { useApi, useApiMutation } from "@/hooks/useApi";
import { invoicesAPI, inventoryAPI } from "@/lib/api";
import { toast } from "sonner";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
} from "recharts";

export default function SalesPage() {
  const [authUser] = useLocalState<any>("ajms.auth", null);
  const { data: allInvoices = [] } = useApi<Invoice[]>(["invoices"], () => invoicesAPI.getAll());
  const { data: products = [] } = useApi<any[]>(["inventory"], () => inventoryAPI.getAll());
  const deleteMutation = useApiMutation((id: string) => invoicesAPI.delete(id), ["invoices", "inventory"]);
  const updateProductMutation = useApiMutation(
    (data: { id: string; body: any }) => inventoryAPI.update(data.id, data.body),
    ["inventory"]
  );

  const isOperator = authUser?.role === "operator";
  const invoices = useMemo(
    () => allInvoices.filter((i) => (isOperator ? i.type === "GST" : i.type !== "GST")),
    [allInvoices, isOperator]
  );

  const [q, setQ] = useState("");
  const debouncedQ = useDebounce(q, 300);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [pages, setPages] = useState<Record<number, number>>({});
  const [exportPdfModalOpen, setExportPdfModalOpen] = useState(false);
  const [batchPrintInvoices, setBatchPrintInvoices] = useState<Invoice[] | null>(null);
  const [viewingInvoice, setViewingInvoice] = useState<Invoice | null>(null);

  const filtered = useMemo(() => {
    let list = invoices.filter((i) =>
      (i.number + (i.customerName || "") + (i.customerMobile || "") + (i.customerAddress || ""))
        .toLowerCase()
        .includes(debouncedQ.toLowerCase())
    );
    if (startDate) {
      list = list.filter((i) => (i.createdAt ? i.createdAt.slice(0, 10) >= startDate : true));
    }
    if (endDate) {
      list = list.filter((i) => (i.createdAt ? i.createdAt.slice(0, 10) <= endDate : true));
    }
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [invoices, debouncedQ, startDate, endDate]);

  const total = filtered.reduce((s, i) => s + i.total, 0);
  const totalDue = filtered.reduce((s, i) => s + (i.balanceDue || 0), 0);
  const paidInvoicesCount = filtered.filter((i) => (i.balanceDue || 0) <= 0).length;

  const last30Days = useMemo(() => {
    const arr = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dStr = d.toDateString();
      const dayTotal = filtered
        .filter((inv) => new Date(inv.createdAt).toDateString() === dStr)
        .reduce((s, x) => s + x.total, 0);
      arr.push({ date: `${d.getDate()}/${d.getMonth() + 1}`, Sales: dayTotal });
    }
    return arr;
  }, [filtered]);

  const formatYAxis = (tickItem: number) => {
    if (tickItem >= 100000) return `₹${(tickItem / 100000).toFixed(1)}L`;
    if (tickItem >= 1000) return `₹${(tickItem / 1000).toFixed(1)}k`;
    return `₹${tickItem}`;
  };

  const removeInvoice = async (invoice: Invoice) => {
    if (
      window.confirm(
        `Are you sure you want to delete Invoice ${invoice.number}? This will also add the sold items back to your inventory.`
      )
    ) {
      try {
        // Add stock back to inventory
        for (const item of invoice.items) {
          const actualPid = item.productId ? item.productId.split("__GW_")[0] : item.productId;
          const p = products.find((x) => (x.id || x._id) === actualPid);
          if (p) {
            const newStock = (p.stock || 0) + (item.qty || 1);
            await updateProductMutation.mutateAsync({ id: p._id || p.id, body: { ...p, stock: newStock } });
          }
        }
        await deleteMutation.mutateAsync(invoice._id || invoice.id || "");
        toast.success("Invoice deleted and stock restored.");
      } catch (e) {
        toast.error("Failed to delete invoice.");
      }
    }
  };

  const generateExcel = async () => {
    const XLSX = await import("xlsx");
    const periodLabel = startDate && endDate ? `${startDate}_to_${endDate}` : "all_time";
    const wb = XLSX.utils.book_new();

    const rows: (string | number)[][] = [
      ["Sales Report", startDate && endDate ? `From ${formatDateUtil(startDate)} to ${formatDateUtil(endDate)}` : "All Time"],
      [],
      ["Invoice No", "Date", "Customer Name", "Customer Mobile", "Payment Mode", "Total", "Due", "Status"],
    ];

    filtered.forEach((i) => {
      rows.push([
        i.number,
        formatDate(i.createdAt),
        i.customerName || "Walk-in Customer",
        i.customerMobile || "-",
        i.paymentMode,
        i.total,
        i.balanceDue || 0,
        (i.balanceDue || 0) <= 0 ? "Paid" : "Due",
      ]);
    });

    rows.push([]);
    rows.push(["TOTAL", "", "", "", "", total, totalDue, ""]);
    const ws = XLSX.utils.aoa_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, "Sales");

    XLSX.writeFile(wb, `sales_report_${periodLabel}.xlsx`);
  };

  const resetFilters = () => {
    setQ("");
    setStartDate("");
    setEndDate("");
  };

  return (
    <Layout>
      {/* Modern Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-extrabold font-display tracking-tight text-foreground">
              Sales & Invoices
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20">
              {filtered.length} {filtered.length === 1 ? "Invoice" : "Invoices"}
            </span>
          </div>
          <p className="text-muted-foreground text-xs mt-1">
            Track customer invoices, payment status, revenue trends, and billing history.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            onClick={() => setExportPdfModalOpen(true)}
            disabled={invoices.length === 0}
            className="gap-2 border-primary/40 hover:border-primary hover:bg-primary/5 text-foreground font-semibold shadow-xs"
          >
            <FileText className="w-4 h-4 text-primary" /> Export PDF (GST)
          </Button>
          <Button variant="outline" onClick={generateExcel} disabled={filtered.length === 0} className="gap-2">
            <Download className="w-4 h-4 text-emerald-600" /> Export Excel
          </Button>
          <Link to="/billing">
            <Button size="lg" className="gap-2 shadow-md">
              <Plus className="w-4 h-4" /> New Invoice <span className="text-xs opacity-75 font-mono">(F2)</span>
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <ModernStatCard
          label="Total Invoices"
          value={invoices.length}
          sub={`${paidInvoicesCount} Fully Paid`}
          icon={Receipt}
          badgeBg="bg-blue-500/10 text-blue-600"
        />
        <ModernStatCard
          label="Filtered Revenue"
          value={inr(total)}
          sub={`Avg: ${inr(filtered.length ? total / filtered.length : 0)}`}
          icon={TrendingUp}
          badgeBg="bg-emerald-500/10 text-emerald-600"
        />
        <ModernStatCard
          label="Average Invoice Value"
          value={inr(filtered.length ? total / filtered.length : 0)}
          sub={`From ${filtered.length} Invoices`}
          icon={DollarSign}
          badgeBg="bg-purple-500/10 text-purple-600"
        />
        <ModernStatCard
          label="Total Balance Due"
          value={inr(totalDue)}
          sub={`${filtered.filter((i) => (i.balanceDue || 0) > 0).length} Unpaid Invoices`}
          icon={Clock}
          badgeBg="bg-rose-500/10 text-rose-600"
        />
      </div>

      {/* Sales Trend Chart */}
      <Card className="mb-8 border-border shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between border-b pb-3">
          <div>
            <CardTitle className="font-display text-base flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-600" /> 30-Day Revenue Trend
            </CardTitle>
            <p className="text-xs text-muted-foreground">Daily sales performance trajectory</p>
          </div>
        </CardHeader>
        <CardContent className="h-64 pt-4">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={last30Days} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
              <defs>
                <linearGradient id="colorSalesArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
              <XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
              <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} tickFormatter={formatYAxis} />
              <RechartsTooltip
                formatter={(value: number) => [inr(value), "Sales"]}
                contentStyle={{
                  backgroundColor: "hsl(var(--popover))",
                  borderColor: "hsl(var(--border))",
                  borderRadius: "12px",
                  boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.1)",
                  color: "hsl(var(--popover-foreground))",
                }}
              />
              <Area type="monotone" dataKey="Sales" stroke="#3b82f6" strokeWidth={3} fillOpacity={1} fill="url(#colorSalesArea)" />
            </AreaChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Interactive Search & Date Filter Bar */}
      <Card className="mb-6 border-border shadow-sm p-4 bg-card">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
          <div className="relative flex-1 min-w-[280px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            <Input
              placeholder="Search invoice no, customer name, mobile, address..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="pl-9 pr-8 bg-background shadow-sm h-10"
            />
            {q && (
              <button
                type="button"
                onClick={() => setQ("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 bg-muted/40 p-1 rounded-lg border border-border">
              <Calendar className="w-4 h-4 text-muted-foreground ml-2" />
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-8 bg-background border-none shadow-none text-xs"
                title="Start Date"
                aria-label="Start Date"
              />
              <span className="text-xs text-muted-foreground">to</span>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-8 bg-background border-none shadow-none text-xs"
                title="End Date"
                aria-label="End Date"
              />
            </div>

            {(q || startDate || endDate) && (
              <Button variant="ghost" size="sm" onClick={resetFilters} className="text-xs text-muted-foreground">
                Reset Filters
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Invoice History Table */}
      {[
        { title: isOperator ? "GST Invoice History" : "NON-GST Invoice History", data: filtered },
      ].map((table, index) => {
        const totalPages = Math.ceil(table.data.length / 15) || 1;
        const currentPage = Math.min(pages[index] || 1, totalPages);
        const paginated = table.data.slice((currentPage - 1) * 15, currentPage * 15);

        return (
          <Card key={table.title} className="shadow-sm border-border overflow-hidden flex flex-col">
            <CardHeader className="bg-muted/30 border-b border-border py-3 px-5 flex flex-row items-center justify-between">
              <CardTitle className="text-base font-semibold font-display flex items-center gap-2">
                <Receipt className="w-4 h-4 text-primary" /> {table.title}
              </CardTitle>
              <span className="text-xs text-muted-foreground font-mono">
                Showing {table.data.length} records
              </span>
            </CardHeader>
            <CardContent className="p-0">
              {table.data.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-muted-foreground space-y-2">
                  <Receipt className="w-12 h-12 stroke-1 text-muted-foreground/40" />
                  <p className="text-sm font-medium">No sales invoices found matching your criteria.</p>
                  <p className="text-xs text-muted-foreground">Try clearing search filters or create a new invoice.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="bg-muted/40 text-muted-foreground font-semibold uppercase tracking-wider border-b border-border">
                      <tr>
                        <th className="py-3 px-4">Invoice No</th>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Customer</th>
                        <th className="py-3 px-4">Payment Mode</th>
                        <th className="py-3 px-4 text-center">Items</th>
                        <th className="py-3 px-4 text-right">Total Amount</th>
                        <th className="py-3 px-4 text-center">Status</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {paginated.map((i) => (
                        <tr key={i._id || i.id} className="hover:bg-muted/30 transition-colors">
                          <td className="py-3.5 px-4 font-bold font-mono text-foreground">
                            {i.number}
                          </td>
                          <td className="py-3.5 px-4 text-muted-foreground">
                            {formatDate(i.createdAt)}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-medium text-foreground">{i.customerName || "Walk-in Customer"}</div>
                            {i.customerMobile && (
                              <div className="text-[11px] text-muted-foreground font-mono">{i.customerMobile}</div>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="px-2 py-0.5 rounded bg-muted text-muted-foreground font-medium text-[11px]">
                              {i.paymentMode}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center font-medium">
                            <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary font-bold">
                              {i.items.length}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right font-extrabold text-foreground font-display text-sm">
                            {inr(i.total)}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            {(i.balanceDue || 0) <= 0 ? (
                              <span className="bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" /> Paid
                              </span>
                            ) : (
                              <span className="bg-rose-500/10 text-rose-600 border border-rose-500/20 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" /> Due ({inr(i.balanceDue || 0)})
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 w-8 p-0 text-muted-foreground hover:text-primary hover:bg-primary/10 mr-1"
                              onClick={() => setViewingInvoice(i)}
                              title="View / Print Invoice PDF"
                            >
                              <Eye className="w-4 h-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 w-8 p-0 text-muted-foreground hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                              onClick={() => removeInvoice(i)}
                              title="Delete Invoice"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {totalPages > 1 && (
                    <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-muted/20">
                      <div className="text-xs text-muted-foreground">
                        Showing {(currentPage - 1) * 15 + 1} to {Math.min(currentPage * 15, table.data.length)} of{" "}
                        {table.data.length} entries
                      </div>
                      <div className="flex gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setPages((p) => ({ ...p, [index]: Math.max(1, currentPage - 1) }))}
                          disabled={currentPage === 1}
                        >
                          Prev
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setPages((p) => ({ ...p, [index]: Math.min(totalPages, currentPage + 1) }))}
                          disabled={currentPage === totalPages}
                        >
                          Next
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}

      {/* Export Invoices to PDF / GST Return Modal */}
      {exportPdfModalOpen && (
        <ExportInvoicesPdfModal
          open={exportPdfModalOpen}
          onOpenChange={setExportPdfModalOpen}
          allInvoices={invoices}
          currentFilteredInvoices={filtered}
          onOpenBatchPrint={(selected) => setBatchPrintInvoices(selected)}
        />
      )}

      {/* Batch Invoices Printable Document View */}
      {batchPrintInvoices && (
        <BatchInvoicePrintModal
          invoices={batchPrintInvoices}
          title={`Invoices (${batchPrintInvoices[0]?.number || "Start"} to ${
            batchPrintInvoices[batchPrintInvoices.length - 1]?.number || "End"
          })`}
          onClose={() => setBatchPrintInvoices(null)}
        />
      )}

      {/* Single Invoice Printable / View Modal */}
      {viewingInvoice && (
        <BatchInvoicePrintModal
          invoices={[viewingInvoice]}
          title={`Invoice ${viewingInvoice.number}`}
          onClose={() => setViewingInvoice(null)}
        />
      )}
    </Layout>
  );
}

function ModernStatCard({
  label,
  value,
  sub,
  icon: Icon,
  badgeBg,
}: {
  label: string;
  value: string | number;
  sub: string;
  icon: any;
  badgeBg: string;
}) {
  return (
    <Card className="border-border shadow-sm hover:shadow-md transition-shadow">
      <CardContent className="p-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{label}</p>
            <h3 className="text-2xl font-extrabold font-display mt-1 text-foreground tracking-tight">{value}</h3>
            <p className="text-xs text-muted-foreground mt-1">{sub}</p>
          </div>
          <div className={`w-10 h-10 rounded-xl ${badgeBg} grid place-items-center shrink-0`}>
            <Icon className="w-5 h-5" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
