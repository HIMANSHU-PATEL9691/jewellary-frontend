import { Layout } from "@/components/Layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { inr, useLocalState } from "@/lib/storage";
import { formatDate as formatDateUtil } from "@/lib/utils";
import {
  TrendingUp,
  Wallet,
  AlertTriangle,
  Download,
  PieChart as PieChartIcon,
  ShoppingBag,
  Calendar,
  Sparkles,
  ArrowUpRight,
  ArrowDownLeft,
  DollarSign,
  FileSpreadsheet,
  Layers,
  Search,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Label } from "@/components/ui/label";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useApi } from "@/hooks/useApi";
import { invoicesAPI, expensesAPI, supplierAPI, purchasesAPI } from "@/lib/api";

export default function ReportsPage() {
  const [authUser] = useLocalState<any>("ajms.auth", null);
  const { data: allInvoices = [], isLoading: isLoadingInv } = useApi<any[]>(["invoices"], () =>
    invoicesAPI.getAll()
  );
  const { data: expenses = [] } = useApi<any[]>(["expenses"], () => expensesAPI.getAll());
  const { data: suppliers = [] } = useApi<any[]>(["suppliers"], () => supplierAPI.getAll());
  const { data: allPurchases = [] } = useApi<any[]>(["purchases"], () => purchasesAPI.getAll());

  const isOperator = authUser?.role === "operator";
  const invoices = useMemo(
    () => allInvoices.filter((i) => (isOperator ? i.type === "GST" : i.type !== "GST")),
    [allInvoices, isOperator]
  );
  const purchases = useMemo(
    () =>
      allPurchases.filter((p) =>
        isOperator ? p.type === "GST" || p.gstPct > 0 : !(p.type === "GST" || p.gstPct > 0)
      ),
    [allPurchases, isOperator]
  );

  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [activeTab, setActiveTab] = useState<"invoices" | "expenses" | "purchases" | "dues">(
    "invoices"
  );
  const [tableSearch, setTableSearch] = useState("");
  const [pages, setPages] = useState({
    invoices: 1,
    expenses: 1,
    purchases: 1,
    dues: 1,
  });

  const formatDate = (date: string | Date) => {
    if (!date) return "";
    const d = typeof date === "string" ? new Date(date) : date;
    return isNaN(d.getTime()) ? "" : formatDateUtil(d);
  };

  // Quick Preset Handlers
  const setTodayPreset = () => {
    const today = new Date().toISOString().slice(0, 10);
    setStartDate(today);
    setEndDate(today);
  };

  const setThisMonthPreset = () => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
    const end = now.toISOString().slice(0, 10);
    setStartDate(start);
    setEndDate(end);
  };

  const dailyInvoices = useMemo(() => {
    let result =
      startDate && endDate
        ? invoices.filter(
            (i) => i.createdAt.slice(0, 10) >= startDate && i.createdAt.slice(0, 10) <= endDate
          )
        : invoices;

    if (tableSearch) {
      const q = tableSearch.toLowerCase().trim();
      result = result.filter(
        (i) =>
          (i.number || "").toLowerCase().includes(q) ||
          (i.customerName || "").toLowerCase().includes(q) ||
          (i.paymentMode || "").toLowerCase().includes(q)
      );
    }
    return result.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [invoices, startDate, endDate, tableSearch]);

  const dailyExpenses = useMemo(() => {
    let result =
      startDate && endDate
        ? expenses.filter((e) => e.date >= startDate && e.date <= endDate)
        : expenses;

    if (tableSearch) {
      const q = tableSearch.toLowerCase().trim();
      result = result.filter(
        (e) =>
          (e.category || "").toLowerCase().includes(q) ||
          (e.description || "").toLowerCase().includes(q)
      );
    }
    return result.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [expenses, startDate, endDate, tableSearch]);

  const dailyPurchases = useMemo(() => {
    let result =
      startDate && endDate
        ? purchases.filter((p) => p.date >= startDate && p.date <= endDate)
        : purchases;

    if (tableSearch) {
      const q = tableSearch.toLowerCase().trim();
      result = result.filter(
        (p) =>
          (p.billNo || "").toLowerCase().includes(q) ||
          (p.supplierName || "").toLowerCase().includes(q)
      );
    }
    return result.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [purchases, startDate, endDate, tableSearch]);

  const suppliersWithDue = useMemo(() => {
    let result = suppliers.filter((s) => (s.outstanding || 0) > 0);
    if (tableSearch) {
      const q = tableSearch.toLowerCase().trim();
      result = result.filter(
        (s) =>
          (s.name || "").toLowerCase().includes(q) || (s.mobile || "").toLowerCase().includes(q)
      );
    }
    return result.sort((a, b) => (b.outstanding || 0) - (a.outstanding || 0));
  }, [suppliers, tableSearch]);

  const stats = useMemo(() => {
    const dailyIncome = dailyInvoices.reduce((s, i) => s + i.total, 0);
    const dailyExpenseTotal = dailyExpenses.reduce((s, e) => s + e.amount, 0);
    const dailyPurchaseTotal = dailyPurchases.reduce((s, p) => s + p.total, 0);
    const totalDue = suppliers.reduce((s, sup) => s + (sup.outstanding || 0), 0);

    const net = dailyIncome - dailyExpenseTotal - dailyPurchaseTotal;

    return {
      dailyIncome,
      dailyExpenseTotal,
      dailyPurchaseTotal,
      totalDue,
      net,
      invoicesCount: dailyInvoices.length,
      expensesCount: dailyExpenses.length,
      purchasesCount: dailyPurchases.length,
      suppliersCount: suppliersWithDue.length,
    };
  }, [dailyInvoices, dailyExpenses, dailyPurchases, suppliers, suppliersWithDue]);

  const trendData = useMemo(() => {
    const arr = [];
    const end = new Date(endDate || new Date());
    for (let i = 14; i >= 0; i--) {
      const d = new Date(end);
      d.setDate(d.getDate() - i);
      const dStr = d.toDateString();
      const inc = invoices
        .filter((inv) => new Date(inv.createdAt).toDateString() === dStr)
        .reduce((s, x) => s + x.total, 0);
      const exp = expenses
        .filter((e) => new Date(e.date).toDateString() === dStr)
        .reduce((s, x) => s + x.amount, 0);
      arr.push({ date: `${d.getDate()}/${d.getMonth() + 1}`, Income: inc, Expense: exp });
    }
    return arr;
  }, [endDate, invoices, expenses]);

  const pieData = useMemo(() => {
    const monthStart = new Date(endDate || new Date());
    monthStart.setDate(1);
    const monthEnd = new Date(monthStart);
    monthEnd.setMonth(monthEnd.getMonth() + 1);

    const monthExps = expenses.filter((e) => {
      const d = new Date(e.date);
      return d >= monthStart && d < monthEnd;
    });

    const map = new Map<string, number>();
    monthExps.forEach((e) => map.set(e.category, (map.get(e.category) || 0) + e.amount));
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [endDate, expenses]);

  const COLORS = ["#10b981", "#3b82f6", "#f59e0b", "#f43f5e", "#8b5cf6", "#ec4899", "#06b6d4"];

  const formatYAxis = (tickItem: number) => {
    if (tickItem >= 100000) return `₹${(tickItem / 100000).toFixed(1)}L`;
    if (tickItem >= 1000) return `₹${(tickItem / 1000).toFixed(1)}k`;
    return `₹${tickItem}`;
  };

  const exportToExcel = async () => {
    const XLSX = await import("xlsx");
    const periodLabel = startDate && endDate ? `${startDate}_to_${endDate}` : "all_time";
    const wb = XLSX.utils.book_new();

    const summaryRows = [
      ["Business Financial Performance Report", startDate && endDate ? `From ${formatDate(startDate)} to ${formatDate(endDate)}` : "All Time"],
      [],
      ["Metric", "Amount", "Count / Details"],
      ["Total Income (Sales)", stats.dailyIncome, `${stats.invoicesCount} Invoices`],
      ["Total Operating Expenses", stats.dailyExpenseTotal, `${stats.expensesCount} Expenses`],
      ["Total Goods Purchased", stats.dailyPurchaseTotal, `${stats.purchasesCount} Purchase Bills`],
      ["Net Business Revenue / Profit", stats.net, stats.net >= 0 ? "Profit" : "Loss"],
      ["Total Supplier Dues Outstanding", stats.totalDue, `${stats.suppliersCount} Suppliers`],
    ];
    const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
    XLSX.utils.book_append_sheet(wb, wsSummary, "Summary");

    // Income Sheet
    const incRows: (string | number)[][] = [["Invoice No", "Date", "Customer", "Payment Mode", "Total Amount"]];
    dailyInvoices.forEach((i) => incRows.push([i.number, formatDate(i.createdAt), i.customerName || "Walk-in", i.paymentMode, i.total]));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(incRows), "Sales Income");

    // Expenses Sheet
    const expRows: (string | number)[][] = [["Date", "Category", "Description", "Payment Mode", "Amount"]];
    dailyExpenses.forEach((e) => expRows.push([formatDate(e.date), e.category, e.description, e.paymentMode, e.amount]));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(expRows), "Expenses");

    // Purchases Sheet
    const purRows: (string | number)[][] = [["Bill No", "Date", "Supplier", "Payment Mode", "Total"]];
    dailyPurchases.forEach((p) => purRows.push([p.billNo, formatDate(p.date), p.supplierName, p.paymentMode, p.total]));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(purRows), "Purchases");

    XLSX.writeFile(wb, `financial_report_${periodLabel}.xlsx`);
  };

  return (
    <Layout>
      {/* Modern Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-3xl font-extrabold font-display tracking-tight text-foreground">
              Financial Reports & Analytics
            </h1>
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20 shadow-xs">
              {startDate && endDate ? `${startDate} to ${endDate}` : "All Time Analytics"}
            </span>
          </div>
          <p className="text-muted-foreground text-xs mt-1">
            Real-time breakdown of sales income, operational expenses, inventory purchases, and net profit margins.
          </p>
        </div>

        <Button onClick={exportToExcel} className="h-10 px-4 gap-2 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm font-semibold text-xs">
          <Download className="w-4 h-4" /> Export Report Excel
        </Button>
      </div>

      {/* Date Filter & Preset Toolbar Card */}
      <Card className="border-border shadow-xs mb-6 bg-card">
        <CardContent className="p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-primary shrink-0" />
            <span className="text-xs font-bold text-foreground">Select Report Period:</span>
          </div>

          <div className="flex flex-wrap items-center gap-3 flex-1 justify-end">
            <div className="flex items-center gap-1.5 bg-muted/50 p-1 rounded-lg border border-border">
              <Button size="sm" variant="ghost" onClick={setTodayPreset} className="h-7 px-2.5 text-xs font-medium">
                Today
              </Button>
              <Button size="sm" variant="ghost" onClick={setThisMonthPreset} className="h-7 px-2.5 text-xs font-medium">
                This Month
              </Button>
            </div>

            <div className="flex items-center gap-2 bg-background px-3 py-1 rounded-lg border border-border shadow-xs h-9">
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

            {(startDate || endDate) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setStartDate("");
                  setEndDate("");
                }}
                className="h-9 px-2.5 text-xs text-muted-foreground hover:text-foreground"
              >
                Clear Preset
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Primary Financial Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <ReportStatCard
          label="Sales Revenue (Income)"
          value={inr(stats.dailyIncome)}
          sub={`${stats.invoicesCount} Total Invoices`}
          icon={TrendingUp}
          color="emerald"
        />
        <ReportStatCard
          label="Operating Expenses"
          value={inr(stats.dailyExpenseTotal)}
          sub={`${stats.expensesCount} Expense Entries`}
          icon={Wallet}
          color="rose"
        />
        <ReportStatCard
          label="Goods Purchased"
          value={inr(stats.dailyPurchaseTotal)}
          sub={`${stats.purchasesCount} Purchase Bills`}
          icon={ShoppingBag}
          color="blue"
        />
        <ReportStatCard
          label="Net Profit / Revenue"
          value={inr(stats.net)}
          sub={stats.net >= 0 ? "Positive Cashflow" : "Negative Margin"}
          icon={Sparkles}
          color={stats.net >= 0 ? "emerald" : "rose"}
        />
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <Card className="lg:col-span-2 border-border shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between border-b pb-3">
            <CardTitle className="font-display text-base flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-emerald-600" /> Income vs Expenses (15 Days Trend)
            </CardTitle>
          </CardHeader>
          <CardContent className="h-72 pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorInc" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorExp" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
                <XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11 }} tickFormatter={formatYAxis} />
                <RechartsTooltip
                  formatter={(val: number) => [inr(val), undefined]}
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid var(--border)",
                    backgroundColor: "var(--background)",
                    boxShadow: "0 10px 15px -3px rgba(0,0,0,0.1)",
                  }}
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12, paddingTop: "10px" }} />
                <Area type="monotone" dataKey="Income" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorInc)" />
                <Area type="monotone" dataKey="Expense" stroke="#f43f5e" strokeWidth={3} fillOpacity={1} fill="url(#colorExp)" />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="border-border shadow-xs">
          <CardHeader className="border-b pb-3">
            <CardTitle className="font-display text-base flex items-center gap-2">
              <PieChartIcon className="w-5 h-5 text-purple-600" /> Expenses by Category
            </CardTitle>
          </CardHeader>
          <CardContent className="h-72 pt-4">
            {pieData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                No expense entries for selected period.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={pieData} cx="50%" cy="50%" innerRadius={60} outerRadius={90} paddingAngle={3} dataKey="value">
                    {pieData.map((_entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <RechartsTooltip
                    formatter={(value: number) => [inr(value), "Amount"]}
                    contentStyle={{
                      borderRadius: "10px",
                      border: "1px solid var(--border)",
                      backgroundColor: "var(--background)",
                    }}
                  />
                  <Legend layout="horizontal" verticalAlign="bottom" align="center" wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Tabbed Detailed Tables */}
      <Card className="border-border shadow-xs">
        <CardHeader className="p-4 border-b flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5 bg-muted/60 p-1 rounded-xl border border-border/80">
            <button
              type="button"
              onClick={() => setActiveTab("invoices")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                activeTab === "invoices"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5" /> Invoices ({dailyInvoices.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("expenses")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                activeTab === "expenses"
                  ? "bg-rose-600 text-white shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Wallet className="w-3.5 h-3.5" /> Expenses ({dailyExpenses.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("purchases")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                activeTab === "purchases"
                  ? "bg-blue-600 text-white shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" /> Purchases ({dailyPurchases.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("dues")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                activeTab === "dues"
                  ? "bg-amber-600 text-white shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" /> Supplier Dues ({suppliersWithDue.length})
            </button>
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9 pr-3 bg-background shadow-xs h-9 text-xs w-full"
              placeholder="Search table entries..."
              value={tableSearch}
              onChange={(e) => setTableSearch(e.target.value)}
            />
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {/* Invoices Tab Table */}
          {activeTab === "invoices" && (
            <div>
              {dailyInvoices.length === 0 ? (
                <p className="text-center text-muted-foreground py-12 text-xs">No invoice records found for period.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-muted/40 text-muted-foreground uppercase font-semibold border-b">
                      <tr>
                        <th className="py-3 px-4">Invoice No</th>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Customer Name</th>
                        <th className="py-3 px-4">Payment Mode</th>
                        <th className="py-3 px-4 text-right">Total Invoice</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {dailyInvoices.slice((pages.invoices - 1) * 15, pages.invoices * 15).map((i) => (
                        <tr key={i._id || i.id} className="hover:bg-muted/30 transition-colors">
                          <td className="py-3 px-4 font-bold font-mono text-foreground">{i.number}</td>
                          <td className="py-3 px-4 text-muted-foreground">{formatDate(i.createdAt)}</td>
                          <td className="py-3 px-4 font-medium text-foreground">{i.customerName || "Walk-in Customer"}</td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-muted text-muted-foreground">
                              {i.paymentMode || "Cash"}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-extrabold text-emerald-600 text-sm font-display">{inr(i.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Expenses Tab Table */}
          {activeTab === "expenses" && (
            <div>
              {dailyExpenses.length === 0 ? (
                <p className="text-center text-muted-foreground py-12 text-xs">No expense records found for period.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-muted/40 text-muted-foreground uppercase font-semibold border-b">
                      <tr>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Category</th>
                        <th className="py-3 px-4">Description</th>
                        <th className="py-3 px-4">Payment Mode</th>
                        <th className="py-3 px-4 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {dailyExpenses.slice((pages.expenses - 1) * 15, pages.expenses * 15).map((e) => (
                        <tr key={e._id || e.id} className="hover:bg-muted/30 transition-colors">
                          <td className="py-3 px-4 text-muted-foreground">{formatDate(e.date)}</td>
                          <td className="py-3 px-4 font-bold text-foreground">{e.category}</td>
                          <td className="py-3 px-4 text-muted-foreground">{e.description || "-"}</td>
                          <td className="py-3 px-4">{e.paymentMode || "Cash"}</td>
                          <td className="py-3 px-4 text-right font-extrabold text-rose-600 text-sm font-display">{inr(e.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Purchases Tab Table */}
          {activeTab === "purchases" && (
            <div>
              {dailyPurchases.length === 0 ? (
                <p className="text-center text-muted-foreground py-12 text-xs">No purchase records found for period.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-muted/40 text-muted-foreground uppercase font-semibold border-b">
                      <tr>
                        <th className="py-3 px-4">Bill No</th>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Supplier Name</th>
                        <th className="py-3 px-4">Payment Mode</th>
                        <th className="py-3 px-4 text-right">Bill Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {dailyPurchases.slice((pages.purchases - 1) * 15, pages.purchases * 15).map((p) => (
                        <tr key={p._id || p.id} className="hover:bg-muted/30 transition-colors">
                          <td className="py-3 px-4 font-bold font-mono text-foreground">{p.billNo}</td>
                          <td className="py-3 px-4 text-muted-foreground">{formatDate(p.date)}</td>
                          <td className="py-3 px-4 font-medium text-foreground">{p.supplierName}</td>
                          <td className="py-3 px-4">{p.paymentMode || "Cash"}</td>
                          <td className="py-3 px-4 text-right font-extrabold text-blue-600 text-sm font-display">{inr(p.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Supplier Dues Tab Table */}
          {activeTab === "dues" && (
            <div>
              {suppliersWithDue.length === 0 ? (
                <p className="text-center text-muted-foreground py-12 text-xs">No supplier outstanding dues.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-muted/40 text-muted-foreground uppercase font-semibold border-b">
                      <tr>
                        <th className="py-3 px-4">Supplier Name</th>
                        <th className="py-3 px-4">Mobile</th>
                        <th className="py-3 px-4">Category</th>
                        <th className="py-3 px-4 text-right">Outstanding Due</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {suppliersWithDue.slice((pages.dues - 1) * 15, pages.dues * 15).map((s) => (
                        <tr key={s._id || s.id || s.name} className="hover:bg-muted/30 transition-colors">
                          <td className="py-3 px-4 font-bold text-foreground">{s.name}</td>
                          <td className="py-3 px-4 text-muted-foreground">{s.mobile || "-"}</td>
                          <td className="py-3 px-4 text-muted-foreground">{s.category || "General"}</td>
                          <td className="py-3 px-4 text-right font-extrabold text-amber-600 text-sm font-display">{inr(s.outstanding || 0)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </Layout>
  );
}

function ReportStatCard({
  label,
  value,
  sub,
  icon: Icon,
  color,
}: {
  label: string;
  value: string;
  sub: string;
  icon: any;
  color: "emerald" | "rose" | "blue" | "amber";
}) {
  const colorMap = {
    emerald: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
    rose: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
    blue: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20",
    amber: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
  };

  return (
    <Card className="border-border shadow-xs hover:shadow-sm transition-all">
      <CardContent className="p-4 flex items-center justify-between">
        <div>
          <div className="text-xs text-muted-foreground font-medium">{label}</div>
          <div className="text-2xl font-extrabold font-display tracking-tight text-foreground mt-1">{value}</div>
          <div className="text-[11px] text-muted-foreground mt-0.5">{sub}</div>
        </div>
        <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${colorMap[color]}`}>
          <Icon className="w-5 h-5" />
        </div>
      </CardContent>
    </Card>
  );
}