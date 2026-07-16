import { useState, useMemo } from "react";
import { Layout } from "@/components/Layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { inr, type Invoice, useLocalState } from "@/lib/storage";
import { formatDate, useDebounce } from "@/lib/utils";
import { useApi } from "@/hooks/useApi";
import { invoicesAPI } from "@/lib/api";import { Search, AlertCircle, MessageCircle, Receipt } from "lucide-react";

export default function DuesPage() {
  const [authUser] = useLocalState<any>("ajms.auth", null);
  const { data: allInvoices = [], isLoading } = useApi<Invoice[]>(["invoices"], () => invoicesAPI.getAll());
  const [q, setQ] = useState("");
  const debouncedQ = useDebounce(q, 300);
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [page, setPage] = useState(1);

  const isOperator = authUser?.role === "operator";
  const invoices = useMemo(() => allInvoices.filter(i => isOperator ? i.type === "GST" : i.type !== "GST"), [allInvoices, isOperator]);

  const dueInvoices = useMemo(() => {
    return invoices
      .filter((i) => (i.balanceDue || 0) > 0)
      .filter(
        (i) =>
          i.customerName.toLowerCase().includes(debouncedQ.toLowerCase()) ||
          i.customerMobile.includes(debouncedQ) ||
          i.number.toLowerCase().includes(debouncedQ.toLowerCase()) ||
          (i.customerAddress || "").toLowerCase().includes(debouncedQ.toLowerCase())
      )
      .filter((i) => {
        if (!startDate || !endDate) return true;
        return i.createdAt.slice(0, 10) >= startDate && i.createdAt.slice(0, 10) <= endDate;
      })
      .sort((a, b) => (a.customerName || "").localeCompare(b.customerName || ""));
  }, [invoices, debouncedQ, startDate, endDate]);

  const totalDue = dueInvoices.reduce((sum, i) => sum + (i.balanceDue || 0), 0);

  const totalPages = Math.ceil(dueInvoices.length / 15) || 1;
  const currentPage = Math.min(page, totalPages);
  const paginated = dueInvoices.slice((currentPage - 1) * 15, currentPage * 15);

  const sendWhatsApp = (inv: Invoice) => {
    let phone = inv.customerMobile.replace(/\D/g, "");
    // Default to Indian country code if standard 10 digits are provided
    if (phone.length === 10) phone = "91" + phone;
    
    const message = `*अरिहंत ज्वेलर्स*\n\nनमस्ते ${inv.customerName},\n\nयह आपके इनवॉइस नंबर: ${inv.number} (दिनांक ${formatDate(inv.createdAt)}) के लिए *${inr(inv.balanceDue || 0)}* की बकाया राशि के संबंध में एक रिमाइंडर है।\n\nकृपया जल्द से जल्द बकाया राशि का भुगतान करें।\n\nधन्यवाद!`;
    const encoded = encodeURIComponent(message);
    
    window.open(`https://wa.me/${phone}?text=${encoded}`, "_blank");
  };

  const generateExcel = async () => {
    const XLSX = await import('xlsx');
    const periodLabel = startDate && endDate ? `${startDate}_to_${endDate}` : 'all_time';
    const wb = XLSX.utils.book_new();

    const rows: (string | number)[][] = [
      ["Dues Report", startDate && endDate ? `From ${formatDate(startDate)} to ${formatDate(endDate)}` : "All Time"],
      [],
      ["Invoice No", "Date", "Customer Name", "Customer Mobile", "Total Bill", "Due Amount"]
    ];

    dueInvoices.forEach((i) => {
      rows.push([i.number, formatDate(i.createdAt), i.customerName, i.customerMobile, i.total, i.balanceDue || 0]);
    });
    const ws = XLSX.utils.aoa_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, "Dues");
    XLSX.writeFile(wb, `dues_report_${periodLabel}.xlsx`);
  };

  return (
    <Layout>
      <header className="flex items-end justify-between mb-6">
        <div>
          <h1 className="text-4xl">Customer Dues</h1>
          <p className="text-muted-foreground mt-1">Track unpaid invoices and send WhatsApp reminders.</p>
        </div>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
        <Card>
          <CardContent className="pt-6">
            <div className="text-sm text-muted-foreground flex items-center gap-1">
              <AlertCircle className="w-4 h-4 text-rose-500" /> Total Outstanding Dues
            </div>
            <div className="text-3xl font-display mt-1 text-rose-600">{inr(totalDue)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-sm text-muted-foreground">Unpaid Invoices</div>
            <div className="text-3xl font-display mt-1">{dueInvoices.length}</div>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-4 max-w-2xl">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9 bg-background" placeholder="Search customer, mobile, invoice, or address" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full sm:w-40 bg-background" />
          <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full sm:w-40 bg-background" />
          <Button onClick={generateExcel} variant="outline" className="w-full sm:w-auto" disabled={dueInvoices.length === 0}>
            <Receipt className="w-4 h-4 mr-2" />
            Export
          </Button>
          {(startDate || endDate) && (
            <Button variant="ghost" onClick={() => { setStartDate(""); setEndDate(""); }}>
              Clear
            </Button>
          )}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="font-display">Pending Dues</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <p className="text-center text-muted-foreground py-12">Loading dues...</p>
          ) : dueInvoices.length === 0 ? (
            <p className="text-center text-muted-foreground py-12">No pending dues found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-muted-foreground border-b bg-muted/20">
                  <tr>
                    <th className="py-3 px-4 font-medium">Invoice Date</th>
                    <th className="py-3 font-medium">Invoice No</th>
                    <th className="py-3 font-medium">Customer</th>
                    <th className="py-3 font-medium text-right">Total Bill</th>
                    <th className="py-3 font-medium text-right text-rose-600">Due Amount</th>
                    <th className="py-3 px-4 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
              {paginated.map((inv) => (
                    <tr key={inv._id || inv.id} className="border-b last:border-0 hover:bg-muted/40">
                      <td className="py-3 px-4">{formatDate(inv.createdAt)}</td>
                      <td className="py-3 font-medium">{inv.number}</td>
                      <td className="py-3">
                        <div className="font-medium">{inv.customerName}</div>
                        <div className="text-xs text-muted-foreground">{inv.customerMobile}</div>
                      </td>
                      <td className="py-3 text-right">{inr(inv.total)}</td>
                      <td className="py-3 text-right font-medium text-rose-600">{inr(inv.balanceDue || 0)}</td>
                      <td className="py-3 px-4 text-right">
                        <Button size="sm" variant="outline" className="border-green-200 hover:bg-green-50 hover:text-green-700" onClick={() => sendWhatsApp(inv)}>
                          <MessageCircle className="w-4 h-4 mr-2 text-green-600" /> Reminder
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
          {totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t">
              <div className="text-xs text-muted-foreground">Showing {(currentPage - 1) * 15 + 1} to {Math.min(currentPage * 15, dueInvoices.length)} of {dueInvoices.length} entries</div>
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
    </Layout>
  );
}