import { Layout } from "@/components/Layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { inr, type Scheme, type Customer } from "@/lib/storage";
import { formatDate } from "@/lib/utils";
import { useApi, useApiMutation } from "@/hooks/useApi";
import { schemesAPI, customerAPI } from "@/lib/api";
import { useMemo, useState } from "react";
import { Plus, Trash2, Search, Award } from "lucide-react";
import { toast } from "sonner";

export default function SchemesPage() {
  const { data: schemes = [], isLoading } = useApi<Scheme[]>(["schemes"], () => schemesAPI.getAll());
  const { data: customers = [] } = useApi<Customer[]>(["customers"], () => customerAPI.getAll());

  const createMutation = useApiMutation((data: Scheme) => schemesAPI.create(data), ["schemes"]);
  const updateMutation = useApiMutation((data: { id: string; body: Partial<Scheme> }) => schemesAPI.update(data.id, data.body), ["schemes"]);
  const deleteMutation = useApiMutation((id: string) => schemesAPI.delete(id), ["schemes"]);
  const createCustomerMutation = useApiMutation((data: any) => customerAPI.create(data), ["customers"]);

  const [open, setOpen] = useState(false);
  const [searchCust, setSearchCust] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [newCust, setNewCust] = useState({ name: "", phone: "", phone2: "", address: "" });
  const [dateFocused, setDateFocused] = useState(false);
  const [form, setForm] = useState({
    schemeNo: `SCH-${Date.now().toString().slice(-6)}`,
    date: new Date().toISOString().slice(0, 10),
    customerId: "",
    customerName: "",
    customerMobile: "",
    planName: "11+1 Monthly Gold Scheme",
    monthlyAmount: 1000,
    tenureMonths: 12,
    paidMonths: 1,
  });

  const totals = useMemo(() => {
    const active = schemes.filter((s) => s.status === "Active");
    return {
      activeCount: active.length,
      totalCollected: schemes.reduce((sum, s) => sum + (s.totalPaid || 0), 0),
      maturedCount: schemes.filter((s) => s.status === "Matured").length,
    };
  }, [schemes]);

  async function addScheme() {
    if (!form.monthlyAmount || form.monthlyAmount <= 0) {
      toast.error("Please enter a valid monthly amount");
      return;
    }
    if (form.customerId !== "NEW" && !form.customerName) {
      toast.error("Please select or create a customer");
      return;
    }

    let custName = form.customerName;
    let custMobile = form.customerMobile;

    if (form.customerId === "NEW") {
      if (!newCust.name || !newCust.address) {
        toast.error("Customer name and address are required.");
        return;
      }
      try {
        const created = await createCustomerMutation.mutateAsync(newCust);
        custName = created.name;
        custMobile = created.phone || created.mobile || "";
      } catch {
        toast.error("Failed to create new customer");
        return;
      }
    }

    const startDate = new Date(form.date);
    const maturity = new Date(startDate);
    maturity.setMonth(maturity.getMonth() + form.tenureMonths);

    const totalPaid = form.monthlyAmount * form.paidMonths;
    const payload: Scheme = {
      schemeNo: form.schemeNo || `SCH-${Date.now().toString().slice(-6)}`,
      date: form.date,
      customerName: custName,
      customerMobile: custMobile,
      planName: form.planName,
      monthlyAmount: form.monthlyAmount,
      tenureMonths: form.tenureMonths,
      paidMonths: form.paidMonths,
      totalPaid,
      maturityDate: maturity.toISOString().slice(0, 10),
      status: form.paidMonths >= form.tenureMonths ? "Matured" : "Active",
    };

    try {
      await createMutation.mutateAsync(payload);
      toast.success("Scheme created successfully");
      setForm({
        schemeNo: `SCH-${Date.now().toString().slice(-6)}`,
        date: new Date().toISOString().slice(0, 10),
        customerId: "",
        customerName: "",
        customerMobile: "",
        planName: "11+1 Monthly Gold Scheme",
        monthlyAmount: 1000,
        tenureMonths: 12,
        paidMonths: 1,
      });
      setNewCust({ name: "", phone: "", phone2: "", address: "" });
      setOpen(false);
    } catch (error: any) {
      toast.error(error?.message || "Failed to save scheme");
    }
  }

  async function incrementPaidMonths(scheme: Scheme) {
    const id = scheme._id || scheme.id;
    if (!id) return;
    const nextPaid = (scheme.paidMonths || 0) + 1;
    const newTotalPaid = nextPaid * scheme.monthlyAmount;
    const newStatus = nextPaid >= scheme.tenureMonths ? "Matured" : scheme.status;

    try {
      await updateMutation.mutateAsync({
        id,
        body: { paidMonths: nextPaid, totalPaid: newTotalPaid, status: newStatus },
      });
      toast.success(`Payment recorded! Total paid: ${inr(newTotalPaid)} (${nextPaid}/${scheme.tenureMonths})`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to update payment");
    }
  }

  async function updateSchemeStatus(id: string, status: Scheme["status"]) {
    try {
      await updateMutation.mutateAsync({ id, body: { status } });
      toast.success("Status updated");
    } catch (err: any) {
      toast.error(err?.message || "Failed to update status");
    }
  }

  async function removeScheme(id: string) {
    try {
      await deleteMutation.mutateAsync(id);
      toast.success("Scheme deleted");
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete scheme");
    }
  }

  const filtered = schemes.filter(
    (s) =>
      (s.schemeNo || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (s.customerName || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (s.customerMobile || "").includes(searchQuery) ||
      (s.planName || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  const sorted = [...filtered].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const totalPages = Math.ceil(sorted.length / 15) || 1;
  const currentPage = Math.min(page, totalPages);
  const paginated = sorted.slice((currentPage - 1) * 15, currentPage * 15);

  return (
    <Layout>
      <header className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-4xl font-display">Gold Savings Schemes</h1>
          <p className="text-muted-foreground mt-1">
            Manage customer monthly gold installment plans and maturity tracking.
          </p>
        </div>

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button
              size="lg"
              className="w-full sm:w-auto"
              onClick={() => {
                setForm({
                  schemeNo: `SCH-${Date.now().toString().slice(-6)}`,
                  date: new Date().toISOString().slice(0, 10),
                  customerId: "",
                  customerName: "",
                  customerMobile: "",
                  planName: "11+1 Monthly Gold Scheme",
                  monthlyAmount: 1000,
                  tenureMonths: 12,
                  paidMonths: 1,
                });
                setNewCust({ name: "", phone: "", phone2: "", address: "" });
                setSearchCust("");
              }}
            >
              <Plus className="w-4 h-4 mr-2" /> New Scheme Plan
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto" aria-describedby={undefined}>
            <DialogHeader>
              <DialogTitle>New Gold Scheme Account</DialogTitle>
            </DialogHeader>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Scheme No.</Label>
                  <Input value={form.schemeNo} onChange={(e) => setForm({ ...form, schemeNo: e.target.value })} />
                </div>
                <div>
                  <Label>Start Date</Label>
                  {(() => {
                    let displayValue = form.date;
                    if (!dateFocused && form.date) {
                      const parts = form.date.split('-');
                      if (parts.length === 3) displayValue = `${parts[2]}/${parts[1]}/${parts[0]}`;
                    }
                    return (
                      <Input
                        type={dateFocused ? "date" : "text"}
                        placeholder="DD/MM/YYYY"
                        value={displayValue}
                        onChange={(e) => setForm({ ...form, date: e.target.value })}
                        onFocus={() => setDateFocused(true)}
                        onBlur={() => setDateFocused(false)}
                      />
                    );
                  })()}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">Search Customer</Label>
                  <Input
                    placeholder="Search name or phone..."
                    value={searchCust}
                    onChange={(e) => setSearchCust(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-xs">Customer *</Label>
                  <Select
                    value={form.customerId || ""}
                    onValueChange={(val) => {
                      if (val === "NEW") {
                        setForm({ ...form, customerId: "NEW", customerName: "", customerMobile: "" });
                      } else {
                        const match = customers.find((c) => (c._id || c.id) === val);
                        if (match)
                          setForm({
                            ...form,
                            customerId: val,
                            customerName: match.name,
                            customerMobile: match.mobile || (match as any).phone || "",
                          });
                      }
                    }}
                  >
                    <SelectTrigger><SelectValue placeholder="Select customer" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NEW" className="font-semibold text-primary">+ Create New Customer</SelectItem>
                      {customers
                        .filter((c) =>
                          c.name.toLowerCase().includes(searchCust.toLowerCase()) ||
                          (c.mobile || (c as any).phone || "").includes(searchCust)
                        )
                        .map((c) => (
                          <SelectItem key={(c as any)._id || c.id} value={(c as any)._id || c.id}>
                            {c.name} · {c.mobile || (c as any).phone}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {form.customerId === "NEW" && (
                <div className="p-3 rounded-md bg-primary/5 border border-primary/20 text-sm space-y-3">
                  <div className="space-y-1"><Label className="text-xs">Full Name *</Label><Input value={newCust.name} onChange={(e) => setNewCust({ ...newCust, name: e.target.value })} className="h-8 bg-background" /></div>
                  <div className="space-y-1"><Label className="text-xs">Mobile No</Label><Input value={newCust.phone} onChange={(e) => setNewCust({ ...newCust, phone: e.target.value })} className="h-8 bg-background" /></div>
                  <div className="space-y-1"><Label className="text-xs">Address *</Label><Input value={newCust.address} onChange={(e) => setNewCust({ ...newCust, address: e.target.value })} className="h-8 bg-background" /></div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Plan Name</Label>
                  <Select value={form.planName} onValueChange={(v) => setForm({ ...form, planName: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="11+1 Monthly Gold Scheme">11+1 Monthly Gold Scheme</SelectItem>
                      <SelectItem value="6 Months Savings Plan">6 Months Savings Plan</SelectItem>
                      <SelectItem value="Custom Installment Plan">Custom Installment Plan</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Monthly Amount (₹)</Label>
                  <Input type="number" value={form.monthlyAmount} onChange={(e) => setForm({ ...form, monthlyAmount: +e.target.value })} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Tenure (Months)</Label>
                  <Input type="number" value={form.tenureMonths} onChange={(e) => setForm({ ...form, tenureMonths: +e.target.value })} />
                </div>
                <div>
                  <Label>Initial Paid Months</Label>
                  <Input type="number" min={1} max={form.tenureMonths} value={form.paidMonths} onChange={(e) => setForm({ ...form, paidMonths: +e.target.value })} />
                </div>
              </div>

              <div className="p-3 rounded-md bg-secondary text-sm">
                Expected Total Collection: <strong>{inr(form.monthlyAmount * form.tenureMonths)}</strong> over {form.tenureMonths} months.
              </div>

              <Button className="w-full" onClick={addScheme}>Create Scheme</Button>
            </div>
          </DialogContent>
        </Dialog>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <KPI label="Active Schemes" value={totals.activeCount} />
        <KPI label="Total Savings Collected" value={inr(totals.totalCollected)} />
        <KPI label="Matured Accounts" value={totals.maturedCount} />
      </div>

      <div className="relative mb-4">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search scheme no, customer name, mobile..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-9 bg-background max-w-md"
        />
      </div>

      <Card>
        <CardHeader><CardTitle className="font-display">All Scheme Subscriptions</CardTitle></CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <p className="text-sm text-muted-foreground py-8 text-center">Loading schemes...</p>
          ) : sorted.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">No scheme records found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-muted-foreground border-b bg-muted/20">
                  <tr>
                    <th className="p-3 font-medium">Scheme #</th>
                    <th className="font-medium">Date</th>
                    <th className="font-medium">Customer</th>
                    <th className="font-medium">Plan</th>
                    <th className="text-right font-medium">Monthly</th>
                    <th className="text-center font-medium">Progress</th>
                    <th className="text-right font-medium">Total Paid</th>
                    <th className="text-center font-medium">Status</th>
                    <th className="text-right pr-4 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginated.map((s) => {
                    const sid = s._id || s.id || "";
                    const isMatured = s.paidMonths >= s.tenureMonths || s.status === "Matured";
                    return (
                      <tr key={sid} className="border-b last:border-0 hover:bg-muted/40">
                        <td className="p-3 font-medium">{s.schemeNo}</td>
                        <td>{formatDate(s.date)}</td>
                        <td>
                          <div className="font-medium">{s.customerName}</div>
                          <div className="text-xs text-muted-foreground">{s.customerMobile}</div>
                        </td>
                        <td className="text-xs">{s.planName}</td>
                        <td className="text-right font-medium">{inr(s.monthlyAmount)}</td>
                        <td className="text-center">
                          <span className="font-semibold">{s.paidMonths}</span> / {s.tenureMonths}
                        </td>
                        <td className="text-right font-medium text-green-600">{inr(s.totalPaid)}</td>
                        <td className="text-center">
                          <Select value={s.status} onValueChange={(v) => updateSchemeStatus(sid, v as Scheme["status"])}>
                            <SelectTrigger className="h-7 text-xs w-28 mx-auto"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Active">Active</SelectItem>
                              <SelectItem value="Matured">Matured</SelectItem>
                              <SelectItem value="Closed">Closed</SelectItem>
                              <SelectItem value="Cancelled">Cancelled</SelectItem>
                            </SelectContent>
                          </Select>
                        </td>
                        <td className="text-right pr-4">
                          <div className="flex justify-end gap-1">
                            {!isMatured && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 text-xs gap-1"
                                onClick={() => incrementPaidMonths(s)}
                                title="Pay Next Month Installment"
                              >
                                <Award className="w-3.5 h-3.5 text-primary" /> +1 Month
                              </Button>
                            )}
                            <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => removeScheme(sid)}>
                              <Trash2 className="w-4 h-4 text-rose-500" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {totalPages > 1 && (
                <div className="flex items-center justify-between px-4 py-3 border-t">
                  <div className="text-xs text-muted-foreground">
                    Showing {(currentPage - 1) * 15 + 1} to {Math.min(currentPage * 15, sorted.length)} of {sorted.length} entries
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
    </Layout>
  );
}

function KPI({ label, value }: { label: string; value: string | number }) {
  return (
    <Card>
      <CardContent className="pt-6">
        <div className="text-sm text-muted-foreground">{label}</div>
        <div className="text-2xl font-display mt-1">{value}</div>
      </CardContent>
    </Card>
  );
}
