import { Link } from "react-router-dom";
import { Layout } from "@/components/Layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { inr, useLocalState } from "@/lib/storage";
import {
  Package,
  Receipt,
  TrendingUp,
  Star,
  UserCheck,
  CalendarRange,
  Wallet,
  AlertTriangle,
  Wrench,
  ShoppingBag,
  CheckCircle,
  Clock,
  BellRing,
  Plus,
  ArrowUpRight,
  Coins,
  Scale,
  Sparkles,
  ShieldCheck,
  ChevronRight,
  RefreshCw,
} from "lucide-react";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/utils";
import { useEffect, useState, useMemo } from "react";
import { useApi } from "@/hooks/useApi";
import {
  inventoryAPI,
  customerAPI,
  invoicesAPI,
  expensesAPI,
  repairsAPI,
  purchasesAPI,
  supplierAPI,
  goldRatesAPI,
  ordersAPI,
} from "@/lib/api";

const LOYAL_THRESHOLD = 3;
const defaultRates: any = {
  updatedAt: new Date().toISOString(),
  gold24: 7850,
  gold22: 7200,
  gold18: 5890,
  silver: 98,
};

export default function Dashboard() {
  const [authUser] = useLocalState<any>("ajms.auth", null);
  const { data: rawProducts = [] } = useApi<any[]>(["inventory"], () => inventoryAPI.getAll());
  const products = useMemo(
    () =>
      rawProducts.filter(
        (p: any) =>
          !p.loanNo &&
          !p.loanAmount &&
          !p.orderNo &&
          !p.ticketNo &&
          !p.billNo &&
          !p.customerName &&
          (p.category || "").toLowerCase().trim() !== "girvi" &&
          !String(p.name || "").toLowerCase().includes("girvi") &&
          !String(p.note || "").toLowerCase().includes("girvi")
      ),
    [rawProducts]
  );
  const { data: customers = [] } = useApi<any[]>(["customers"], () => customerAPI.getAll());
  const { data: allInvoices = [] } = useApi<any[]>(["invoices"], () => invoicesAPI.getAll());
  const { data: expenses = [] } = useApi<any[]>(["expenses"], () => expensesAPI.getAll());
  const { data: repairs = [] } = useApi<any[]>(["repairs"], () => repairsAPI.getAll());
  const { data: purchases = [] } = useApi<any[]>(["purchases"], () => purchasesAPI.getAll());
  const { data: suppliers = [] } = useApi<any[]>(["suppliers"], () => supplierAPI.getAll());
  const { data: ratesList = [] } = useApi<any[]>(["goldRates"], () => goldRatesAPI.getAll());
  const { data: orders = [] } = useApi<any[]>(["orders"], () => ordersAPI.getAll());

  const isOperator = authUser?.role === "operator";
  const invoices = useMemo(
    () => allInvoices.filter((i) => (isOperator ? i.type === "GST" : i.type !== "GST")),
    [allInvoices, isOperator]
  );
  const rolePurchases = useMemo(
    () =>
      purchases.filter((p) =>
        isOperator ? p.type === "GST" || p.gstPct > 0 : !(p.type === "GST" || p.gstPct > 0)
      ),
    [purchases, isOperator]
  );

  const rates = ratesList[0] || defaultRates;

  const displayRates = {
    gold24: rates.gold24 ?? defaultRates.gold24,
    gold22: rates.gold22 ?? defaultRates.gold22,
    gold18: rates.gold18 ?? defaultRates.gold18,
    silver: rates.silver ?? defaultRates.silver,
    updatedAt: rates.updatedAt ?? defaultRates.updatedAt,
  };

  const now = new Date();
  const today = now.toDateString();
  const monthKey = `${now.getFullYear()}-${now.getMonth()}`;
  const inMonth = (iso: string) => {
    const d = new Date(iso);
    return `${d.getFullYear()}-${d.getMonth()}` === monthKey;
  };

  const todayInvoices = invoices.filter((i) => new Date(i.createdAt).toDateString() === today);
  const monthInvoices = invoices.filter((i) => inMonth(i.createdAt));
  const todaySales = todayInvoices.reduce((s, i) => s + i.total, 0);
  const totalSell = invoices.reduce((s, i) => s + i.total, 0);
  const monthRevenue = monthInvoices.reduce((s, i) => s + i.total, 0);
  const todayExpense = expenses
    .filter((e) => new Date(e.date).toDateString() === today)
    .reduce((s, e) => s + e.amount, 0);
  const monthExpense = expenses.filter((e) => inMonth(e.date)).reduce((s, e) => s + e.amount, 0);
  const totalDue = suppliers.reduce((s, sup) => s + (sup.outstanding || 0), 0);
  const purchaseAmount = rolePurchases.reduce((s, p) => s + p.total, 0);
  const todayCustomers = new Set(
    todayInvoices.map((i) => i.customerId || i.customerMobile || i.customerName)
  ).size;

  const counts = new Map<string, number>();
  invoices.forEach((i) => {
    if (i.customerId) counts.set(i.customerId, (counts.get(i.customerId) || 0) + 1);
  });
  const loyal = customers.filter((c) => (counts.get(c._id || c.id) || 0) >= LOYAL_THRESHOLD).length;

  const stockValue = products.reduce((s, p) => s + p.netWeight * p.ratePerGram, 0);
  const goldGrams = products
    .filter((p) => p.category === "Gold")
    .reduce((s, p) => s + p.netWeight, 0);
  const silverGrams = products
    .filter((p) => p.category === "Silver")
    .reduce((s, p) => s + p.netWeight, 0);

  // 7-day trend
  const days: { label: string; Sales: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const lbl = `${d.getDate().toString().padStart(2, "0")}/${(d.getMonth() + 1)
      .toString()
      .padStart(2, "0")}`;
    const total = invoices
      .filter((inv) => new Date(inv.createdAt).toDateString() === d.toDateString())
      .reduce((s, x) => s + x.total, 0);
    days.push({ label: lbl, Sales: total });
  }

  // 6-month trend
  const sixMonthsData = useMemo(() => {
    const arr = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      const mKey = `${d.getFullYear()}-${d.getMonth()}`;
      const rev = invoices
        .filter((inv) => {
          const id = new Date(inv.createdAt);
          return `${id.getFullYear()}-${id.getMonth()}` === mKey;
        })
        .reduce((s, x) => s + x.total, 0);
      const exp = expenses
        .filter((e) => {
          const ed = new Date(e.date);
          return `${ed.getFullYear()}-${ed.getMonth()}` === mKey;
        })
        .reduce((s, x) => s + x.amount, 0);
      arr.push({ name: d.toLocaleString("default", { month: "short" }), Revenue: rev, Expense: exp });
    }
    return arr;
  }, [invoices, expenses]);

  const formatYAxis = (tickItem: number) => {
    if (tickItem >= 100000) return `₹${(tickItem / 100000).toFixed(1)}L`;
    if (tickItem >= 1000) return `₹${(tickItem / 1000).toFixed(1)}k`;
    return `₹${tickItem}`;
  };

  const lowStock = products.filter((p) => p.stock <= 2).length;
  const pendingRepairs = repairs.filter((r) => r.status !== "Delivered").length;
  const pendingOrders = orders.filter(
    (o) => o.status !== "Delivered" && o.status !== "Cancelled"
  ).length;

  const todayIso = new Date().toISOString().slice(0, 10);
  const readyOrders = orders.filter((o) => o.status === "Ready").length;
  const readyRepairs = repairs.filter((r) => r.status === "Ready").length;
  const dueOrders = orders.filter(
    (o) => o.dueDate && o.dueDate <= todayIso && !["Delivered", "Cancelled"].includes(o.status)
  ).length;
  const dueRepairs = repairs.filter(
    (r) => r.deliveryDate && r.deliveryDate <= todayIso && r.status !== "Delivered"
  ).length;
  const unpaidInvoices = invoices.filter((i) => (i.balanceDue || 0) > 0).length;

  const recent = [...invoices].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6);
  const [dateString, setDateString] = useState("");
  useEffect(() => {
    const d = new Date();
    setDateString(
      d.toLocaleDateString("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    );
  }, []);

  return (
    <Layout>
      {/* Modern Hero Header Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-900 via-zinc-900 to-amber-950 p-6 md:p-8 text-white shadow-xl mb-8 border border-amber-500/20">
        <div className="absolute right-0 top-0 -mr-16 -mt-16 w-64 h-64 rounded-full bg-amber-500/10 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                <Sparkles className="w-3.5 h-3.5" /> Jewellery Management Suite
              </span>
              <span className="text-xs text-zinc-400 font-mono">· {dateString}</span>
            </div>
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-white font-display">
              Welcome back, <span className="text-amber-400">{authUser?.name || "Jeweller"}</span>
            </h1>
            <p className="text-zinc-300 text-sm max-w-xl">
              Here is your store's live financial summary, inventory valuation, active orders, and market metal rates.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link to="/billing">
              <Button size="lg" className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold shadow-lg shadow-amber-500/20 gap-2">
                <Plus className="w-5 h-5" /> New Invoice <span className="text-xs opacity-75 font-mono">(F2)</span>
              </Button>
            </Link>
            <Link to="/inventory">
              <Button size="lg" variant="outline" className="border-zinc-700 bg-zinc-800/80 text-white hover:bg-zinc-700 gap-2">
                <Package className="w-4 h-4 text-amber-400" /> View Stock
              </Button>
            </Link>
          </div>
        </div>

        {/* Dynamic Quick Status Pill Bar */}
        <div className="mt-6 pt-4 border-t border-zinc-800/80 flex flex-wrap items-center justify-between gap-4 text-xs text-zinc-300">
          <div className="flex items-center gap-6">
            <span className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
              </span>
              Store System Active
            </span>
            <span className="hidden sm:inline-block text-zinc-600">|</span>
            <span className="hidden sm:flex items-center gap-1.5">
              <Coins className="w-4 h-4 text-amber-400" />
              Stock Gold Weight: <strong className="text-white">{goldGrams.toFixed(2)} g</strong>
            </span>
            <span className="hidden sm:inline-block text-zinc-600">|</span>
            <span className="hidden sm:flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-slate-300" />
              Stock Silver Weight: <strong className="text-white">{silverGrams.toFixed(2)} g</strong>
            </span>
          </div>
          <div className="flex items-center gap-2 text-amber-300/90 font-medium">
            <Clock className="w-3.5 h-3.5" />
            Last Rates Updated: {formatDate(displayRates.updatedAt) || "Today"}
          </div>
        </div>
      </div>

      {/* Live Metal Rates Banner */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Coins className="w-5 h-5 text-amber-500" />
            <h2 className="text-lg font-bold font-display text-foreground">Today's Live Metal Rates</h2>
          </div>
          <Link to="/gold-rates" className="text-xs font-semibold text-primary hover:underline flex items-center gap-1">
            Update Rates <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <ModernRateCard title="24K Gold Rate" value={displayRates.gold24} unit="/g" accent="gold" />
          <ModernRateCard title="22K Gold Rate" value={displayRates.gold22} unit="/g" accent="yellow" />
          <ModernRateCard title="18K Gold Rate" value={displayRates.gold18} unit="/g" accent="amber" />
          <ModernRateCard title="Silver Rate" value={displayRates.silver} unit="/g" accent="silver" />
        </div>
      </div>

      {/* Primary KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
        <ModernMetricCard
          title="Today's Sales"
          value={inr(todaySales)}
          subtitle={`${todayInvoices.length} Invoices Billed Today`}
          icon={TrendingUp}
          gradient="from-emerald-500 to-teal-600"
          to="/sales"
        />
        <ModernMetricCard
          title="Monthly Revenue"
          value={inr(monthRevenue)}
          subtitle={`${monthInvoices.length} Invoices This Month`}
          icon={CalendarRange}
          gradient="from-blue-500 to-indigo-600"
          to="/sales"
        />
        <ModernMetricCard
          title="Inventory Stock Value"
          value={inr(stockValue)}
          subtitle={`${products.length} Products (${goldGrams.toFixed(1)}g Gold)`}
          icon={Package}
          gradient="from-amber-500 to-orange-600"
          to="/inventory"
        />
        <ModernMetricCard
          title="Monthly Net Income"
          value={inr(monthRevenue - monthExpense)}
          subtitle={`Expenses: ${inr(monthExpense)}`}
          icon={Wallet}
          gradient="from-violet-500 to-purple-600"
          to="/reports"
        />
      </div>

      {/* Secondary Metrics Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-8">
        <MiniMetric label="Total Sell" val={inr(totalSell)} icon={TrendingUp} to="/sales" />
        <MiniMetric label="Purchases" val={inr(purchaseAmount)} icon={ShoppingBag} to="/purchases" />
        <MiniMetric label="Supplier Due" val={inr(totalDue)} icon={AlertTriangle} badgeColor="bg-rose-500/10 text-rose-600" to="/suppliers" />
        <MiniMetric label="Loyal Customers" val={loyal} icon={Star} badgeColor="bg-amber-500/10 text-amber-600" to="/customers" />
        <MiniMetric label="Active Orders" val={pendingOrders} icon={ShoppingBag} badgeColor="bg-blue-500/10 text-blue-600" to="/orders" />
        <MiniMetric label="Pending Repairs" val={pendingRepairs} icon={Wrench} badgeColor="bg-orange-500/10 text-orange-600" to="/repairs" />
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <Card className="border-border shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="font-display text-lg">Sales Trend (Last 7 Days)</CardTitle>
              <p className="text-xs text-muted-foreground">Daily sales performance trajectory</p>
            </div>
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 grid place-items-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </CardHeader>
          <CardContent className="h-72 pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={days} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorSalesModern" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} tickFormatter={formatYAxis} />
                <RechartsTooltip
                  formatter={(value: number) => [inr(value), "Revenue"]}
                  contentStyle={{
                    backgroundColor: "hsl(var(--popover))",
                    borderColor: "hsl(var(--border))",
                    borderRadius: "12px",
                    boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.1)",
                    color: "hsl(var(--popover-foreground))",
                  }}
                />
                <Area type="monotone" dataKey="Sales" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorSalesModern)" />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="border-border shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="font-display text-lg">Revenue vs Expenses (6 Months)</CardTitle>
              <p className="text-xs text-muted-foreground">Monthly cashflow comparison</p>
            </div>
            <div className="w-8 h-8 rounded-lg bg-indigo-500/10 text-indigo-600 grid place-items-center">
              <CalendarRange className="w-4 h-4" />
            </div>
          </CardHeader>
          <CardContent className="h-72 pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sixMonthsData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} tickFormatter={formatYAxis} />
                <RechartsTooltip
                  formatter={(value: number) => [inr(value), undefined]}
                  contentStyle={{
                    backgroundColor: "hsl(var(--popover))",
                    borderColor: "hsl(var(--border))",
                    borderRadius: "12px",
                    boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.1)",
                    color: "hsl(var(--popover-foreground))",
                  }}
                  cursor={{ fill: "hsl(var(--muted) / 0.3)" }}
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12, paddingTop: 10 }} />
                <Bar dataKey="Revenue" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={32} />
                <Bar dataKey="Expense" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Tables & Alerts Bottom Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Invoices Table */}
        <Card className="lg:col-span-2 border-border shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between border-b pb-4">
            <div>
              <CardTitle className="font-display text-lg">Recent Transactions</CardTitle>
              <p className="text-xs text-muted-foreground">Latest invoices generated across your store</p>
            </div>
            <Link to="/sales">
              <Button variant="ghost" size="sm" className="text-xs gap-1">
                View All <ArrowUpRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="pt-4">
            {recent.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground space-y-2">
                <Receipt className="w-10 h-10 mx-auto stroke-1 text-muted-foreground/50" />
                <p className="text-sm">No recent sales records found.</p>
                <Link to="/billing">
                  <Button size="sm" className="mt-2">Create First Invoice</Button>
                </Link>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="text-muted-foreground uppercase border-b bg-muted/30">
                    <tr>
                      <th className="py-2.5 px-3 text-left">Invoice No</th>
                      <th className="py-2.5 px-3 text-left">Customer</th>
                      <th className="py-2.5 px-3 text-left">Type</th>
                      <th className="py-2.5 px-3 text-left">Payment Mode</th>
                      <th className="py-2.5 px-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {recent.map((i) => (
                      <tr key={i._id || i.id} className="hover:bg-muted/40 transition-colors">
                        <td className="py-3 px-3 font-semibold text-foreground font-mono">
                          <Link to="/sales" className="hover:text-primary underline">
                            {i.number}
                          </Link>
                        </td>
                        <td className="py-3 px-3 font-medium text-foreground">
                          {i.customerName || "Walk-in Customer"}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              i.type === "GST"
                                ? "bg-blue-500/10 text-blue-600 border border-blue-500/20"
                                : "bg-purple-500/10 text-purple-600 border border-purple-500/20"
                            }`}
                          >
                            {i.type}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span className="px-2 py-0.5 rounded bg-muted text-muted-foreground font-medium text-[11px]">
                            {i.paymentMode}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-foreground font-display text-sm">
                          {inr(i.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Reminders & Action Center */}
        <Card className="border-border shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between border-b pb-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-600 grid place-items-center">
                <BellRing className="w-4 h-4" />
              </div>
              <div>
                <CardTitle className="font-display text-lg">Alerts & Reminders</CardTitle>
                <p className="text-xs text-muted-foreground">Tasks requiring store attention</p>
              </div>
            </div>
            <Link to="/notifications">
              <Button variant="ghost" size="sm" className="h-7 text-xs px-2 border">
                View All
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="pt-4 space-y-2.5">
            {readyOrders > 0 && (
              <ModernAlertRow
                icon={CheckCircle}
                label="Orders Ready for Delivery"
                value={readyOrders}
                to="/orders"
                color="emerald"
              />
            )}
            {readyRepairs > 0 && (
              <ModernAlertRow
                icon={CheckCircle}
                label="Repairs Ready for Delivery"
                value={readyRepairs}
                to="/repairs"
                color="teal"
              />
            )}
            {dueOrders > 0 && (
              <ModernAlertRow
                icon={Clock}
                label="Due / Overdue Orders"
                value={dueOrders}
                to="/orders"
                color="rose"
              />
            )}
            {dueRepairs > 0 && (
              <ModernAlertRow
                icon={Clock}
                label="Due / Overdue Repairs"
                value={dueRepairs}
                to="/repairs"
                color="rose"
              />
            )}
            {unpaidInvoices > 0 && (
              <ModernAlertRow
                icon={Wallet}
                label="Unpaid Customer Invoices"
                value={unpaidInvoices}
                to="/dues"
                color="amber"
              />
            )}
            {lowStock > 0 && (
              <ModernAlertRow
                icon={Package}
                label="Low Stock Items (≤2)"
                value={lowStock}
                to="/inventory"
                color="amber"
              />
            )}
            <ModernAlertRow
              icon={ShoppingBag}
              label="Pending Custom Orders"
              value={pendingOrders}
              to="/orders"
              color="indigo"
            />
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}

// Subcomponents for Modern UI
function ModernRateCard({
  title,
  value,
  unit,
  accent,
}: {
  title: string;
  value: number;
  unit: string;
  accent: "gold" | "yellow" | "amber" | "silver";
}) {
  const styles = {
    gold: "from-amber-500/15 via-yellow-500/5 to-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400",
    yellow: "from-yellow-500/15 via-amber-500/5 to-yellow-500/10 border-yellow-500/30 text-yellow-700 dark:text-yellow-400",
    amber: "from-orange-500/15 via-amber-500/5 to-orange-500/10 border-orange-500/30 text-orange-700 dark:text-orange-400",
    silver: "from-slate-500/15 via-zinc-500/5 to-slate-500/10 border-slate-400/30 text-slate-700 dark:text-slate-300",
  };

  return (
    <div className={`p-4 rounded-xl border bg-gradient-to-br ${styles[accent]} shadow-xs relative overflow-hidden`}>
      <div className="text-xs font-semibold text-muted-foreground">{title}</div>
      <div className="text-2xl font-extrabold font-display mt-1 tracking-tight">
        {inr(value)}
        <span className="text-xs font-normal text-muted-foreground ml-1">{unit}</span>
      </div>
    </div>
  );
}

function ModernMetricCard({
  title,
  value,
  subtitle,
  icon: Icon,
  gradient,
  to,
}: {
  title: string;
  value: string | number;
  subtitle: string;
  icon: any;
  gradient: string;
  to: string;
}) {
  return (
    <Link to={to} className="block group">
      <Card className="border-border shadow-sm group-hover:shadow-lg transition-all duration-200 group-hover:-translate-y-0.5 overflow-hidden relative">
        <CardContent className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{title}</p>
              <h3 className="text-2xl font-extrabold font-display mt-1 text-foreground tracking-tight">{value}</h3>
              <p className="text-xs text-muted-foreground mt-1 truncate">{subtitle}</p>
            </div>
            <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${gradient} text-white grid place-items-center shadow-md shrink-0`}>
              <Icon className="w-6 h-6" />
            </div>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

function MiniMetric({
  label,
  val,
  icon: Icon,
  badgeColor,
  to,
}: {
  label: string;
  val: string | number;
  icon: any;
  badgeColor?: string;
  to: string;
}) {
  return (
    <Link
      to={to}
      className="p-3 rounded-xl border border-border bg-card hover:bg-accent/50 transition-colors block text-left"
    >
      <div className="flex items-center justify-between mb-1">
        <span className="text-[11px] font-medium text-muted-foreground truncate">{label}</span>
        <Icon className="w-3.5 h-3.5 text-muted-foreground/70" />
      </div>
      <div className="text-sm font-bold font-display text-foreground truncate">{val}</div>
    </Link>
  );
}

function ModernAlertRow({
  icon: Icon,
  label,
  value,
  to,
  color,
}: {
  icon: any;
  label: string;
  value: number;
  to: string;
  color: "emerald" | "teal" | "rose" | "amber" | "indigo";
}) {
  const styles = {
    emerald: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20 hover:bg-emerald-500/15",
    teal: "bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/20 hover:bg-teal-500/15",
    rose: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20 hover:bg-rose-500/15",
    amber: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20 hover:bg-amber-500/15",
    indigo: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/20 hover:bg-indigo-500/15",
  };

  return (
    <Link
      to={to}
      className={`flex items-center justify-between rounded-lg border px-3 py-2.5 transition-colors ${styles[color]}`}
    >
      <div className="flex items-center gap-2.5">
        <Icon className="w-4 h-4 shrink-0" />
        <span className="text-xs font-semibold">{label}</span>
      </div>
      <span className="font-extrabold font-display text-sm bg-background/80 px-2 py-0.5 rounded shadow-2xs">
        {value}
      </span>
    </Link>
  );
}
