import { useState, useMemo, useRef, useEffect } from "react";
import { Layout } from "@/components/Layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { useApi, useApiMutation } from "@/hooks/useApi";
import {
  customerAPI,
  expensesAPI,
  invoicesAPI,
  ordersAPI,
  repairsAPI,
  purchasesAPI,
  advancesAPI,
  girviAPI,
  transactionsAPI,
  bankAccountsAPI,
  ledgerSettingsAPI,
} from "@/lib/api";
import {
  inr,
  type Customer,
  type Expense,
  type Invoice,
  type Order,
  type Repair,
  type Purchase,
  type Advance,
  type Girvi,
  type FinancialTransaction,
  type BankAccount,
  type LedgerSettings,
  useLocalState,
} from "@/lib/storage";
import { formatDate as formatDateUtil } from "@/lib/utils";
import { toast } from "sonner";
import {
  BookOpen,
  ArrowDownLeft,
  ArrowUpRight,
  Users,
  Wrench,
  ShoppingBag,
  Receipt,
  Wallet,
  Download,
  Plus,
  ArrowLeftRight,
  Building2,
  Landmark,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Search,
  Calendar,
  Printer,
  CreditCard,
  QrCode,
  Settings,
  RefreshCw,
  FileSpreadsheet,
  Trash2,
  ExternalLink,
  Eye,
} from "lucide-react";

// Predefined transaction categories
const DEFAULT_IN_CATEGORIES = [
  "Customer Payment",
  "Sales Receipt",
  "Advance Payment",
  "Old Gold Purchase Return / Adjustment",
  "Loan Repayment",
  "Other Income",
];

const DEFAULT_OUT_CATEGORIES = [
  "Supplier Payment",
  "Purchase Payment",
  "Shop Expenses",
  "Salary",
  "Rent",
  "Electricity",
  "Transport",
  "Refund",
  "Bank Charges",
  "Other Expenses",
];

export interface UnifiedLedgerEntry {
  id: string;
  date: string;
  time: string;
  timeMs?: number;
  txnId: string;
  type: "IN" | "OUT" | "TRANSFER";
  methodCategory: "Cash" | "Online" | "Bank" | "EMI" | "Advance";
  specificMethod: string;
  category: string;
  partyName: string;
  partyType?: string;
  desc: string;
  refNo?: string;
  invoiceNumber?: string;
  bankAccountId?: string;
  bankAccountName?: string;
  targetBankAccountId?: string;
  targetBankAccountName?: string;
  transferType?: string;
  isInternalTransfer: boolean;
  in: number;
  out: number;
  runningBalance?: number;
  runningCashBalance?: number;
  runningOnlineBalance?: number;
  runningBankBalance?: number;
  sourceModule: string;
  sourceId?: string;
  isCustomTxn?: boolean;
  rawSource?: any;
}

export default function LedgerPage() {
  const [authUser] = useLocalState<any>("ajms.auth", null);
  const isOperator = authUser?.role === "operator";

  // Date Filters
  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [startDate, setStartDate] = useState<string>(todayStr);
  const [endDate, setEndDate] = useState<string>(todayStr);
  const [datePreset, setDatePreset] = useState<string>("today");

  // Tab & Sub-filters
  const [activeTab, setActiveTab] = useState<string>("overview");
  const [bankFilter, setBankFilter] = useState<string>("all");
  const [onlineSubFilter, setOnlineSubFilter] = useState<"all" | "upi" | "card">("all");
  const [billStatusFilter, setBillStatusFilter] = useState<string>("all");
  const [billTypeFilter, setBillTypeFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");

  // Dialog states
  const [addTxnOpen, setAddTxnOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [addBankOpen, setAddBankOpen] = useState(false);
  const [openingBalancesOpen, setOpeningBalancesOpen] = useState(false);
  const [viewingInvoice, setViewingInvoice] = useState<Invoice | null>(null);
  const [recordBillPaymentModal, setRecordBillPaymentModal] = useState<{
    invoice?: Invoice;
    purchase?: Purchase;
  } | null>(null);

  // Form states for Add Transaction
  const [txnForm, setTxnForm] = useState({
    type: "IN" as "IN" | "OUT",
    method: "Cash" as "Cash" | "UPI" | "Online" | "Bank" | "Cheque",
    category: "Customer Payment",
    amount: "",
    date: new Date().toISOString().slice(0, 16),
    personName: "",
    personType: "Customer" as "Customer" | "Supplier" | "Employee" | "Bank" | "Other",
    billNumber: "",
    bankAccountId: "",
    referenceNo: "",
    description: "",
    customCategoryInput: "",
  });

  // Form states for Transfer
  const [transferForm, setTransferForm] = useState({
    transferType: "Cash to Bank" as "Cash to Bank" | "Bank to Cash" | "Bank to Bank" | "Cash to Online",
    fromBankAccountId: "",
    toBankAccountId: "",
    amount: "",
    date: new Date().toISOString().slice(0, 16),
    referenceNo: "",
    remarks: "",
  });

  // Form states for Bank Account
  const [bankForm, setBankForm] = useState({
    accountName: "",
    accountNumber: "",
    bankName: "",
    ifscCode: "",
    branch: "",
    openingBalance: "0",
  });

  // Form states for Record Bill Payment (Supports Single or Split Payment)
  const [billPaymentForm, setBillPaymentForm] = useState({
    splitMode: false,
    cashAmount: "",
    onlineAmount: "",
    onlineMode: "UPI",
    amount: "",
    mode: "Cash",
    date: new Date().toISOString().slice(0, 10),
    note: "",
  });

  // Opening Balance state for Settings / Quick Balances
  const [settingsForm, setSettingsForm] = useState({
    cashOpeningBalance: "0",
    onlineOpeningBalance: "0",
    newCategory: "",
  });

  // Fetch all necessary data
  const { data: allInvoices = [], isLoading: loadingInvoices, refetch: refetchInvoices } = useApi<Invoice[]>(
    ["invoices"],
    () => invoicesAPI.getAll()
  );
  const { data: expenses = [], isLoading: loadingExpenses } = useApi<Expense[]>(
    ["expenses"],
    () => expensesAPI.getAll()
  );
  const { data: orders = [], isLoading: loadingOrders } = useApi<Order[]>(
    ["orders"],
    () => ordersAPI.getAll()
  );
  const { data: repairs = [], isLoading: loadingRepairs } = useApi<Repair[]>(
    ["repairs"],
    () => repairsAPI.getAll()
  );
  const { data: purchases = [], isLoading: loadingPurchases, refetch: refetchPurchases } = useApi<Purchase[]>(
    ["purchases"],
    () => purchasesAPI.getAll()
  );
  const { data: advances = [], isLoading: loadingAdvances } = useApi<Advance[]>(
    ["advances"],
    () => advancesAPI.getAll()
  );
  const { data: girvis = [], isLoading: loadingGirvi } = useApi<Girvi[]>(
    ["girvi"],
    () => girviAPI.getAll()
  );
  const { data: customTransactions = [], isLoading: loadingTxns, refetch: refetchTxns } = useApi<FinancialTransaction[]>(
    ["transactions"],
    () => transactionsAPI.getAll()
  );
  const { data: bankAccounts = [], isLoading: loadingBankAccounts, refetch: refetchBankAccounts } = useApi<BankAccount[]>(
    ["bank-accounts"],
    () => bankAccountsAPI.getAll()
  );
  const { data: ledgerSettings, refetch: refetchSettings } = useApi<LedgerSettings>(
    ["ledger-settings"],
    () => ledgerSettingsAPI.get()
  );

  useEffect(() => {
    if (ledgerSettings) {
      setSettingsForm((prev) => ({
        ...prev,
        cashOpeningBalance: String(ledgerSettings.cashOpeningBalance || 0),
        onlineOpeningBalance: String(ledgerSettings.onlineOpeningBalance || 0),
      }));
    }
  }, [ledgerSettings]);

  // Mutations
  const createTxnMutation = useApiMutation((data: any) => transactionsAPI.create(data), ["transactions"]);
  const deleteTxnMutation = useApiMutation((id: string) => transactionsAPI.delete(id), ["transactions"]);
  const createBankMutation = useApiMutation((data: any) => bankAccountsAPI.create(data), ["bank-accounts"]);
  const updateSettingsMutation = useApiMutation((data: any) => ledgerSettingsAPI.update(data), ["ledger-settings"]);
  const updateInvoiceMutation = useApiMutation((payload: { id: string; body: any }) => invoicesAPI.update(payload.id, payload.body), ["invoices"]);
  const updatePurchaseMutation = useApiMutation((payload: { id: string; body: any }) => purchasesAPI.update(payload.id, payload.body), ["purchases"]);

  const isLoading =
    loadingInvoices ||
    loadingExpenses ||
    loadingOrders ||
    loadingRepairs ||
    loadingPurchases ||
    loadingAdvances ||
    loadingGirvi ||
    loadingTxns ||
    loadingBankAccounts;

  // Role filtering for GST vs NON-GST invoices/purchases
  const invoices = useMemo(
    () => allInvoices.filter((i) => (isOperator ? i.type === "GST" : i.type === "NON-GST")),
    [allInvoices, isOperator]
  );
  const rolePurchases = useMemo(
    () =>
      purchases.filter((p) =>
        isOperator ? p.type === "GST" || (p as any).gstPct > 0 : p.type !== "GST" && (!(p as any).gstPct || (p as any).gstPct === 0)
      ),
    [purchases, isOperator]
  );

  // Date Preset Helpers
  const applyPreset = (preset: string) => {
    setDatePreset(preset);
    const now = new Date();
    if (preset === "today") {
      setStartDate(todayStr);
      setEndDate(todayStr);
    } else if (preset === "yesterday") {
      const y = new Date();
      y.setDate(y.getDate() - 1);
      const yStr = y.toISOString().slice(0, 10);
      setStartDate(yStr);
      setEndDate(yStr);
    } else if (preset === "week") {
      const day = now.getDay();
      const diff = now.getDate() - day + (day === 0 ? -6 : 1); // Monday
      const monday = new Date(now.setDate(diff));
      setStartDate(monday.toISOString().slice(0, 10));
      setEndDate(todayStr);
    } else if (preset === "month") {
      const firstDay = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
      setStartDate(firstDay);
      setEndDate(todayStr);
    } else if (preset === "prevMonth") {
      const prevM = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const lastDayOfPrevM = new Date(now.getFullYear(), now.getMonth(), 0);
      setStartDate(prevM.toISOString().slice(0, 10));
      setEndDate(lastDayOfPrevM.toISOString().slice(0, 10));
    } else if (preset === "all") {
      setStartDate("");
      setEndDate("");
    }
  };

  // Helper to extract YYYY-MM-DD from various date representations (optimized fast-path)
  const toYMD = (val: string | number | Date | null | undefined): string => {
    if (!val) return "";
    if (typeof val === "string") {
      if (val.length >= 10 && val[4] === "-" && val[7] === "-") {
        return val.slice(0, 10);
      }
      if (/^\d{4}-\d{2}-\d{2}/.test(val)) {
        return val.slice(0, 10);
      }
    }
    const d = new Date(val);
    if (isNaN(d.getTime())) return "";
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const toTimeMs = (val: string | number | Date | null | undefined): number => {
    if (!val) return 0;
    if (typeof val === "number") return val;
    if (typeof val === "string") {
      const parsed = Date.parse(val);
      if (!isNaN(parsed)) return parsed;
    }
    const d = new Date(val);
    return isNaN(d.getTime()) ? 0 : d.getTime();
  };

  // Check if a date falls in current date filter
  const isDateInRange = (val: string | number | Date | null | undefined): boolean => {
    if (!val) return false;
    const ymd = toYMD(val);
    if (!ymd) return false;
    const effStart = startDate && endDate && startDate > endDate ? endDate : startDate;
    const effEnd = startDate && endDate && startDate > endDate ? startDate : endDate;
    if (effStart && ymd < effStart) return false;
    if (effEnd && ymd > effEnd) return false;
    return true;
  };

  // Payment Method Normalizer & Classifier
  const normalizePaymentMode = (mode: string | undefined): "Cash" | "UPI" | "Card" | "Bank" | "EMI" | "Advance" | "Other" => {
    if (!mode) return "Cash";
    const m = mode.trim().toLowerCase();
    if (m === "cash") return "Cash";
    if (m === "upi" || m === "gpay" || m === "phonepe" || m === "paytm" || m === "qr" || m === "online" || m.includes("upi")) return "UPI";
    if (m === "card" || m === "debit card" || m === "credit card" || m === "pos") return "Card";
    if (m === "bank" || m.includes("bank") || m === "neft" || m === "rtgs" || m === "imps" || m === "cheque" || m === "bank transfer") return "Bank";
    if (m === "emi" || m.includes("finance") || m.includes("bajaj") || m === "loan") return "EMI";
    if (m === "advance" || m.includes("advance")) return "Advance";
    return "Other";
  };

  const getMethodCategory = (mode: string | undefined): "Cash" | "Online" | "Bank" | "EMI" | "Advance" => {
    const norm = normalizePaymentMode(mode);
    if (norm === "Cash") return "Cash";
    if (norm === "UPI" || norm === "Card") return "Online";
    if (norm === "Bank") return "Bank";
    if (norm === "EMI") return "EMI";
    if (norm === "Advance") return "Advance";
    return "Cash";
  };

  // 1. Consolidate All System & Manual Transactions Chronologically
  const allSystemEntries = useMemo(() => {
    const list: UnifiedLedgerEntry[] = [];

    // A. Sales Invoices & Actual Received Payments (Split-Payment Aware)
    invoices.forEach((i) => {
      const invId = i.id || (i as any)._id || "";
      const createdYmd = toYMD(i.createdAt);

      if (Array.isArray(i.payments) && i.payments.length > 0) {
        // Iterate through each exact payment received on this invoice
        i.payments.forEach((p, pIdx) => {
          const pAmount = Number(p.amount) || 0;
          if (pAmount <= 0) return;

          const pYmd = toYMD(p.date) || createdYmd;
          const pMode = p.mode || "Cash";
          const isInitial = pYmd === createdYmd;
          const isAdvance = pMode === "Advance" || pMode === "Order Advance";

          list.push({
            id: `inv-pmt-${invId}-${p.date || createdYmd}-${pIdx}`,
            date: pYmd,
            time: p.date || i.createdAt,
            txnId: isAdvance ? `ADV-ADJ-${i.number}` : `INV-PAY-${i.number}-${pIdx + 1}`,
            invoiceNumber: i.number,
            type: "IN",
            methodCategory: getMethodCategory(pMode),
            specificMethod: pMode,
            category: isAdvance
              ? "Advance Adjustment"
              : isInitial
              ? "Sales Receipt"
              : "Customer Payment",
            partyName: i.customerName || "Walk-in Customer",
            partyType: "Customer",
            desc: isAdvance
              ? `Advance adjusted for Invoice ${i.number} (${p.note || "Order/Repair Advance"})`
              : isInitial
              ? `Invoice ${i.number}: ${pMode} received - ${i.customerName || "Customer"}`
              : `Due Payment for ${i.number} via ${pMode} - ${i.customerName || "Customer"}${p.note ? ` (${p.note})` : ""}`,
            refNo: i.number,
            isInternalTransfer: false,
            // Advance was already received at Order/Repair booking, so not new money in
            in: isAdvance ? 0 : pAmount,
            out: 0,
            sourceModule: "Sales",
            sourceId: invId,
            rawSource: i,
          });
        });
      } else if ((i.amountPaid || 0) > 0) {
        // Legacy fallback: invoice has amountPaid but no payments array
        const pMode = i.paymentMode || "Cash";
        list.push({
          id: `inv-${invId}`,
          date: createdYmd,
          time: i.createdAt,
          txnId: `SALE-${i.number}`,
          invoiceNumber: i.number,
          type: "IN",
          methodCategory: getMethodCategory(pMode),
          specificMethod: pMode,
          category: "Sales Receipt",
          partyName: i.customerName || "Walk-in Customer",
          partyType: "Customer",
          desc: `Sale: ${i.number} (${i.items?.length || 1} items) - ${i.customerName || "Customer"}`,
          refNo: i.number,
          isInternalTransfer: false,
          in: i.amountPaid || 0,
          out: 0,
          sourceModule: "Sales",
          sourceId: invId,
          rawSource: i,
        });
      }
      // If invoice is fully unpaid (amountPaid === 0 and no payments),
      // we NEVER record the unpaid balance as received money!
      // It only appears in the Bills tab as UNPAID with outstanding balance.
    });

    // B. Purchases
    rolePurchases.forEach((p) => {
      const pId = p.id || (p as any)._id || "";
      const pDateYmd = toYMD(p.date);
      const isCredit = p.paymentMode === "Credit" || !p.paymentMode;
      const paidOut = isCredit ? 0 : p.total || 0;

      if (paidOut > 0) {
        list.push({
          id: `purch-${pId}`,
          date: pDateYmd,
          time: p.date,
          txnId: `PURCH-${p.billNo}`,
          type: "OUT",
          methodCategory: getMethodCategory(p.paymentMode),
          specificMethod: p.paymentMode || "Cash",
          category: "Purchase Payment",
          partyName: p.supplierName,
          partyType: "Supplier",
          desc: `Purchase: ${p.billNo} - ${p.supplierName} (${p.metal} ${p.weight || 0}g)`,
          refNo: p.billNo,
          isInternalTransfer: false,
          in: 0,
          out: paidOut,
          sourceModule: "Purchase",
          sourceId: pId,
          rawSource: p,
        });
      }
    });

    // C. Expenses
    expenses.forEach((e) => {
      const eId = e.id || (e as any)._id || "";
      list.push({
        id: `exp-${eId}`,
        date: toYMD(e.date),
        time: e.date,
        txnId: `EXP-${eId.slice(-6).toUpperCase()}`,
        type: "OUT",
        methodCategory: getMethodCategory(e.paymentMode),
        specificMethod: e.paymentMode || "Cash",
        category: e.category || "Shop Expenses",
        partyName: e.category || "Shop Expense",
        partyType: "Other",
        desc: `${e.category}: ${e.description}${e.notes ? ` (${e.notes})` : ""}`,
        isInternalTransfer: false,
        in: 0,
        out: e.amount || 0,
        sourceModule: "Expense",
        sourceId: eId,
        rawSource: e,
      });
    });

    // D. Order Advances
    orders.forEach((o) => {
      const oId = o.id || (o as any)._id || "";
      if ((o.advancePaid || 0) > 0) {
        list.push({
          id: `ord-adv-${oId}`,
          date: toYMD(o.date),
          time: o.date,
          txnId: `ORD-${o.orderNo}`,
          type: "IN",
          methodCategory: "Cash",
          specificMethod: "Cash",
          category: "Advance Payment",
          partyName: o.customerName,
          partyType: "Customer",
          desc: `Order Advance: ${o.orderNo} - ${o.customerName} (${o.itemDescription})`,
          refNo: o.orderNo,
          isInternalTransfer: false,
          in: o.advancePaid || 0,
          out: 0,
          sourceModule: "Order",
          sourceId: oId,
          rawSource: o,
        });
      }
    });

    // E. Repair Advances
    repairs.forEach((r) => {
      const rId = r.id || (r as any)._id || "";
      if ((r.advance || 0) > 0) {
        list.push({
          id: `rep-adv-${rId}`,
          date: toYMD(r.date),
          time: r.date,
          txnId: `REP-${r.ticketNo}`,
          type: "IN",
          methodCategory: "Cash",
          specificMethod: "Cash",
          category: "Advance Payment",
          partyName: r.customerName,
          partyType: "Customer",
          desc: `Repair Advance: #${r.ticketNo} - ${r.customerName} (${r.itemDescription})`,
          refNo: r.ticketNo,
          isInternalTransfer: false,
          in: r.advance || 0,
          out: 0,
          sourceModule: "Repair",
          sourceId: rId,
          rawSource: r,
        });
      }
    });

    // F. Customer Gold Advances
    advances.forEach((a) => {
      const aId = a.id || (a as any)._id || "";
      if ((a.amount || 0) > 0) {
        list.push({
          id: `adv-${aId}`,
          date: toYMD(a.date),
          time: a.date,
          txnId: `ADV-${aId.slice(-6).toUpperCase()}`,
          type: "IN",
          methodCategory: "Cash",
          specificMethod: "Cash",
          category: "Advance Payment",
          partyName: a.customerName,
          partyType: "Customer",
          desc: `Advance Deposit: ${a.customerName} (${a.weightLocked}g ${a.metal} locked)`,
          isInternalTransfer: false,
          in: a.amount || 0,
          out: 0,
          sourceModule: "Advance",
          sourceId: aId,
          rawSource: a,
        });
      }
    });

    // G. Girvi (Gold Loans)
    girvis.forEach((g) => {
      const gId = g.id || (g as any)._id || "";
      // Loan disbursed (Cash Out)
      if ((g.loanAmount || 0) > 0) {
        list.push({
          id: `girvi-disb-${gId}`,
          date: toYMD(g.date),
          time: g.date,
          txnId: `GIRVI-${g.loanNo}`,
          type: "OUT",
          methodCategory: "Cash",
          specificMethod: "Cash",
          category: "Loan Disbursed",
          partyName: g.customerName,
          partyType: "Customer",
          desc: `Girvi Loan Disbursed: #${g.loanNo} - ${g.customerName}`,
          refNo: g.loanNo,
          isInternalTransfer: false,
          in: 0,
          out: g.loanAmount || 0,
          sourceModule: "Girvi",
          sourceId: gId,
          rawSource: g,
        });
      }
      // Loan repayment when Closed
      if (g.status === "Closed" && (g.loanAmount || 0) > 0) {
        list.push({
          id: `girvi-repay-${gId}`,
          date: toYMD((g as any).updatedAt || g.date),
          time: (g as any).updatedAt || g.date,
          txnId: `GIRVI-REPAY-${g.loanNo}`,
          type: "IN",
          methodCategory: "Cash",
          specificMethod: "Cash",
          category: "Loan Repayment",
          partyName: g.customerName,
          partyType: "Customer",
          desc: `Girvi Loan Repayment: #${g.loanNo} - ${g.customerName}`,
          refNo: g.loanNo,
          isInternalTransfer: false,
          in: g.loanAmount || 0,
          out: 0,
          sourceModule: "Girvi",
          sourceId: gId,
          rawSource: g,
        });
      }
    });

    // H. Custom Manual Financial Transactions & Internal Transfers
    customTransactions.forEach((t) => {
      const tId = t.id || (t as any)._id || "";
      const isTransfer = t.type === "TRANSFER" || t.isInternalTransfer;

      list.push({
        id: `custom-${tId}`,
        date: toYMD(t.date),
        time: t.date,
        txnId: t.transactionId || `TXN-${tId.slice(-6).toUpperCase()}`,
        type: t.type,
        methodCategory: getMethodCategory(t.method),
        specificMethod: t.method || "Cash",
        category: t.category || (isTransfer ? "Internal Transfer" : t.type === "IN" ? "Other Income" : "Other Expenses"),
        partyName: t.personName || "—",
        partyType: t.personType || "Other",
        desc: t.description || `${t.category} - ${t.personName}`,
        refNo: t.referenceNo || t.billNumber,
        bankAccountId: t.bankAccountId,
        bankAccountName: t.bankAccountName,
        targetBankAccountId: t.targetBankAccountId,
        targetBankAccountName: t.targetBankAccountName,
        transferType: t.transferType,
        isInternalTransfer: isTransfer,
        in: t.type === "IN" ? t.amount || 0 : 0,
        out: t.type === "OUT" ? t.amount || 0 : 0,
        sourceModule: "Manual",
        sourceId: tId,
        isCustomTxn: true,
        rawSource: t,
      });
    });

    // Sort chronologically ascending to calculate running balances (using fast numeric timeMs)
    for (let i = 0; i < list.length; i++) {
      if (!list[i].timeMs) list[i].timeMs = toTimeMs(list[i].time);
    }
    return list.sort((a, b) => (a.timeMs || 0) - (b.timeMs || 0));
  }, [invoices, rolePurchases, expenses, orders, repairs, advances, girvis, customTransactions]);

  // 2. Compute Running Balances (Opening Balance + In - Out) Across All Time
  const processedWithRunningBalances = useMemo(() => {
    let rCash = ledgerSettings?.cashOpeningBalance || 0;
    let rOnline = ledgerSettings?.onlineOpeningBalance || 0;
    let rBank = bankAccounts.reduce((acc, b) => acc + (b.openingBalance || 0), 0);
    let rTotal = rCash + rOnline + rBank;

    const perBankMap: Record<string, number> = {};
    bankAccounts.forEach((b) => {
      const bId = b.id || (b as any)._id;
      if (bId) perBankMap[bId] = b.openingBalance || 0;
    });

    return allSystemEntries.map((e) => {
      if (e.isInternalTransfer) {
        const amt = (e.rawSource as FinancialTransaction)?.amount || e.in || e.out || 0;
        const tt = e.transferType;

        if (tt === "Cash to Bank") {
          rCash -= amt;
          rBank += amt;
          if (e.bankAccountId && perBankMap[e.bankAccountId] !== undefined) {
            perBankMap[e.bankAccountId] += amt;
          }
        } else if (tt === "Bank to Cash") {
          rBank -= amt;
          rCash += amt;
          if (e.bankAccountId && perBankMap[e.bankAccountId] !== undefined) {
            perBankMap[e.bankAccountId] -= amt;
          }
        } else if (tt === "Bank to Bank") {
          if (e.bankAccountId && perBankMap[e.bankAccountId] !== undefined) {
            perBankMap[e.bankAccountId] -= amt;
          }
          if (e.targetBankAccountId && perBankMap[e.targetBankAccountId] !== undefined) {
            perBankMap[e.targetBankAccountId] += amt;
          }
        } else if (tt === "Cash to Online") {
          rCash -= amt;
          rOnline += amt;
        }
        // Total liquid assets remain unchanged in internal transfer
      } else {
        const delta = e.in - e.out;
        if (e.methodCategory === "Cash") {
          rCash += delta;
        } else if (e.methodCategory === "Online") {
          rOnline += delta;
        } else if (e.methodCategory === "Bank") {
          rBank += delta;
          if (e.bankAccountId && perBankMap[e.bankAccountId] !== undefined) {
            perBankMap[e.bankAccountId] += delta;
          }
        }
        rTotal += delta;
      }

      return {
        ...e,
        runningBalance: rTotal,
        runningCashBalance: rCash,
        runningOnlineBalance: rOnline,
        runningBankBalance: rBank,
      };
    });
  }, [allSystemEntries, ledgerSettings, bankAccounts]);

  // Current Live Liquid Balances (As of right now)
  const currentBalances = useMemo(() => {
    if (processedWithRunningBalances.length === 0) {
      const c = ledgerSettings?.cashOpeningBalance || 0;
      const o = ledgerSettings?.onlineOpeningBalance || 0;
      const b = bankAccounts.reduce((acc, x) => acc + (x.openingBalance || 0), 0);
      return { cash: c, online: o, bank: b, total: c + o + b };
    }
    const last = processedWithRunningBalances[processedWithRunningBalances.length - 1];
    return {
      cash: last.runningCashBalance || 0,
      online: last.runningOnlineBalance || 0,
      bank: last.runningBankBalance || 0,
      total: last.runningBalance || 0,
    };
  }, [processedWithRunningBalances, ledgerSettings, bankAccounts]);

  // 3. Filter Entries for the Selected Date Range & Filter Settings
  const filteredEntries = useMemo(() => {
    return processedWithRunningBalances.filter((e) => {
      // Date filter
      if (!isDateInRange(e.date)) return false;

      // Method category filter (if on specific tab)
      if (activeTab === "cash" && e.methodCategory !== "Cash" && !e.transferType?.includes("Cash")) {
        return false;
      }
      if (activeTab === "online") {
        if (e.methodCategory !== "Online" && e.transferType !== "Cash to Online") return false;
        const norm = normalizePaymentMode(e.specificMethod);
        if (onlineSubFilter === "upi" && norm !== "UPI") return false;
        if (onlineSubFilter === "card" && norm !== "Card") return false;
      }
      if (activeTab === "bank") {
        const isBankTxn = e.methodCategory === "Bank" || e.transferType?.includes("Bank");
        if (!isBankTxn) return false;
        if (bankFilter !== "all" && e.bankAccountId !== bankFilter && e.targetBankAccountId !== bankFilter) {
          return false;
        }
      }
      if (activeTab === "emi" && e.methodCategory !== "EMI") {
        return false;
      }

      // Dropdown type filter
      if (typeFilter !== "all") {
        if (typeFilter === "IN" && e.type !== "IN") return false;
        if (typeFilter === "OUT" && e.type !== "OUT") return false;
        if (typeFilter === "TRANSFER" && !e.isInternalTransfer) return false;
      }

      // Dropdown category filter
      if (categoryFilter !== "all" && e.category !== categoryFilter) return false;

      // Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matches =
          (e.partyName || "").toLowerCase().includes(q) ||
          (e.desc || "").toLowerCase().includes(q) ||
          (e.txnId || "").toLowerCase().includes(q) ||
          (e.refNo || "").toLowerCase().includes(q) ||
          (e.invoiceNumber || "").toLowerCase().includes(q) ||
          (e.category || "").toLowerCase().includes(q) ||
          (e.specificMethod || "").toLowerCase().includes(q);
        if (!matches) return false;
      }

      return true;
    });
  }, [processedWithRunningBalances, startDate, endDate, activeTab, onlineSubFilter, bankFilter, typeFilter, categoryFilter, searchQuery]);

  // Reverse filtered entries for UI display (newest first, fast numeric sort)
  const displayEntries = useMemo(() => {
    return [...filteredEntries].sort((a, b) => (b.timeMs || 0) - (a.timeMs || 0));
  }, [filteredEntries]);

  // 4. Calculate the Financial KPI Cards for the Date Range
  const financialMetrics = useMemo(() => {
    // Only transactions in the current date range
    const inRange = processedWithRunningBalances.filter((e) => isDateInRange(e.date));

    let cashIn = 0;
    let cashOut = 0;
    let upiIn = 0;
    let cardIn = 0;
    let onlineIn = 0;
    let onlineOut = 0;
    let bankIn = 0;
    let bankOut = 0;
    let emiIn = 0;
    let totalMoneyIn = 0;
    let totalMoneyOut = 0;

    inRange.forEach((e) => {
      if (e.isInternalTransfer) {
        const amt = (e.rawSource as FinancialTransaction)?.amount || e.in || e.out || 0;
        const tt = e.transferType;
        if (tt === "Cash to Bank") {
          cashOut += amt;
          bankIn += amt;
        } else if (tt === "Bank to Cash") {
          bankOut += amt;
          cashIn += amt;
        } else if (tt === "Bank to Bank") {
          // Internal bank-to-bank movement
        } else if (tt === "Cash to Online") {
          cashOut += amt;
          onlineIn += amt;
        }
      } else {
        const norm = normalizePaymentMode(e.specificMethod);
        if (e.methodCategory === "Cash") {
          cashIn += e.in;
          cashOut += e.out;
        } else if (e.methodCategory === "Online") {
          onlineIn += e.in;
          onlineOut += e.out;
          if (norm === "Card") cardIn += e.in;
          else upiIn += e.in;
        } else if (e.methodCategory === "Bank") {
          bankIn += e.in;
          bankOut += e.out;
        } else if (e.methodCategory === "EMI") {
          emiIn += e.in;
        }

        totalMoneyIn += e.in;
        totalMoneyOut += e.out;
      }
    });

    return {
      totalCashIn: cashIn,
      totalCashOut: cashOut,
      totalOnlineIn: onlineIn,
      totalOnlineOut: onlineOut,
      totalUpiIn: upiIn,
      totalCardIn: cardIn,
      totalBankIn: bankIn,
      totalBankOut: bankOut,
      totalEmiIn: emiIn,
      totalMoneyIn: totalMoneyIn,
      totalMoneyOut: totalMoneyOut,
      netBalance: totalMoneyIn - totalMoneyOut,
      totalTransactions: inRange.length,
    };
  }, [processedWithRunningBalances, startDate, endDate]);

  // 5. Dedicated Bills & Payments Model
  const allBills = useMemo(() => {
    const list: Array<{
      id: string;
      billNo: string;
      date: string;
      type: "Sales Invoice" | "Purchase Bill";
      partyName: string;
      partyMobile?: string;
      desc: string;
      total: number;
      paid: number;
      remaining: number;
      method: string;
      status: "PAID" | "PARTIALLY PAID" | "UNPAID" | "OVERDUE";
      dueDate?: string;
      payments: any[];
      rawInvoice?: Invoice;
      rawPurchase?: Purchase;
    }> = [];

    // Sales Invoices
    invoices.forEach((i) => {
      const total = i.total || 0;
      const paid = i.amountPaid || (i.payments || []).reduce((s, p) => s + (p.amount || 0), 0);
      const remaining = i.balanceDue !== undefined ? i.balanceDue : Math.max(0, total - paid);

      let status: "PAID" | "PARTIALLY PAID" | "UNPAID" | "OVERDUE" = "UNPAID";
      if (remaining <= 0) {
        status = "PAID";
      } else if (paid > 0 && remaining > 0) {
        status = "PARTIALLY PAID";
      } else {
        status = "UNPAID";
      }

      list.push({
        id: `bill-inv-${i.id || (i as any)._id}`,
        billNo: i.number,
        date: i.createdAt,
        type: "Sales Invoice",
        partyName: i.customerName || "Walk-in Customer",
        partyMobile: i.customerMobile,
        desc: `${i.items?.length || 1} item(s): ${i.items?.map((it) => it.name).join(", ") || "Jewellery"}`,
        total,
        paid,
        remaining,
        method: i.paymentMode || "Cash",
        status,
        payments: i.payments || [],
        rawInvoice: i,
      });
    });

    // Purchase Bills
    rolePurchases.forEach((p) => {
      const isCredit = p.paymentMode === "Credit";
      const total = p.total || 0;
      const paid = isCredit ? 0 : total;
      const remaining = isCredit ? total : 0;
      const status = isCredit ? "UNPAID" : "PAID";

      list.push({
        id: `bill-purch-${p.id || (p as any)._id}`,
        billNo: p.billNo,
        date: p.date,
        type: "Purchase Bill",
        partyName: p.supplierName,
        desc: `${p.metal} ${p.purity || ""} (${p.weight || 0}g)`,
        total,
        paid,
        remaining,
        method: p.paymentMode || "Cash",
        status,
        payments: isCredit ? [] : [{ date: p.date, amount: total, mode: p.paymentMode }],
        rawPurchase: p,
      });
    });

    const billsWithMs = list.map((b) => ({ ...b, dateMs: toTimeMs(b.date) }));
    return billsWithMs.sort((a, b) => b.dateMs - a.dateMs);
  }, [invoices, rolePurchases]);

  const filteredBills = useMemo(() => {
    return allBills.filter((b) => {
      if (billTypeFilter === "sales" && b.type !== "Sales Invoice") return false;
      if (billTypeFilter === "purchases" && b.type !== "Purchase Bill") return false;
      if (billStatusFilter !== "all" && b.status !== billStatusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matches =
          b.billNo.toLowerCase().includes(q) ||
          b.partyName.toLowerCase().includes(q) ||
          (b.partyMobile || "").includes(q) ||
          b.desc.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [allBills, billTypeFilter, billStatusFilter, searchQuery]);

  // Handlers for Add Transaction
  const handleSaveTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(txnForm.amount);
    if (isNaN(amt) || amt <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }
    if (!txnForm.personName.trim()) {
      toast.error("Please enter Person / Party name");
      return;
    }

    const finalCategory =
      txnForm.category === "CUSTOM" ? txnForm.customCategoryInput.trim() || "Custom" : txnForm.category;

    const selectedBank = bankAccounts.find((b) => (b.id || (b as any)._id) === txnForm.bankAccountId);

    try {
      await createTxnMutation.mutateAsync({
        type: txnForm.type,
        method: txnForm.method,
        category: finalCategory,
        amount: amt,
        date: new Date(txnForm.date).toISOString(),
        personName: txnForm.personName.trim(),
        personType: txnForm.personType,
        billNumber: txnForm.billNumber.trim() || undefined,
        bankAccountId: txnForm.bankAccountId || undefined,
        bankAccountName: selectedBank?.accountName || undefined,
        referenceNo: txnForm.referenceNo.trim() || undefined,
        description: txnForm.description.trim() || undefined,
        sourceModule: "Manual",
      });

      // If user added custom category, persist to settings
      if (
        txnForm.category === "CUSTOM" &&
        txnForm.customCategoryInput.trim() &&
        !ledgerSettings?.customCategories?.includes(txnForm.customCategoryInput.trim())
      ) {
        const updatedCats = [...(ledgerSettings?.customCategories || []), txnForm.customCategoryInput.trim()];
        await updateSettingsMutation.mutateAsync({ customCategories: updatedCats });
      }

      toast.success("Transaction recorded successfully!");
      setAddTxnOpen(false);
      setTxnForm({
        type: "IN",
        method: "Cash",
        category: "Customer Payment",
        amount: "",
        date: new Date().toISOString().slice(0, 16),
        personName: "",
        personType: "Customer",
        billNumber: "",
        bankAccountId: "",
        referenceNo: "",
        description: "",
        customCategoryInput: "",
      });
      refetchTxns();
    } catch (err: any) {
      toast.error(err.message || "Failed to create transaction");
    }
  };

  // Handlers for Internal Transfer
  const handleSaveTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(transferForm.amount);
    if (isNaN(amt) || amt <= 0) {
      toast.error("Please enter a valid transfer amount");
      return;
    }

    const fromBank = bankAccounts.find((b) => (b.id || (b as any)._id) === transferForm.fromBankAccountId);
    const toBank = bankAccounts.find((b) => (b.id || (b as any)._id) === transferForm.toBankAccountId);

    if (transferForm.transferType === "Cash to Bank" && !transferForm.toBankAccountId) {
      toast.error("Please select destination Bank Account");
      return;
    }
    if (transferForm.transferType === "Bank to Cash" && !transferForm.fromBankAccountId) {
      toast.error("Please select source Bank Account");
      return;
    }
    if (transferForm.transferType === "Bank to Bank") {
      if (!transferForm.fromBankAccountId || !transferForm.toBankAccountId) {
        toast.error("Please select both source and destination Bank Accounts");
        return;
      }
      if (transferForm.fromBankAccountId === transferForm.toBankAccountId) {
        toast.error("Source and destination bank accounts cannot be the same");
        return;
      }
    }

    try {
      await createTxnMutation.mutateAsync({
        type: "TRANSFER",
        method: transferForm.transferType.includes("Cash") ? "Cash" : "Bank",
        category: "Internal Transfer",
        amount: amt,
        date: new Date(transferForm.date).toISOString(),
        personName:
          transferForm.transferType === "Cash to Bank"
            ? `Cash -> ${toBank?.accountName || "Bank"}`
            : transferForm.transferType === "Bank to Cash"
            ? `${fromBank?.accountName || "Bank"} -> Cash`
            : `${fromBank?.accountName} -> ${toBank?.accountName}`,
        personType: "Bank",
        bankAccountId: transferForm.fromBankAccountId || transferForm.toBankAccountId || undefined,
        bankAccountName: fromBank?.accountName || toBank?.accountName || undefined,
        targetBankAccountId: transferForm.toBankAccountId || undefined,
        targetBankAccountName: toBank?.accountName || undefined,
        transferType: transferForm.transferType,
        isInternalTransfer: true,
        referenceNo: transferForm.referenceNo.trim() || undefined,
        description: transferForm.remarks.trim() || `Internal Transfer: ${transferForm.transferType}`,
        sourceModule: "Manual",
      });

      toast.success("Internal transfer recorded successfully!");
      setTransferOpen(false);
      setTransferForm({
        transferType: "Cash to Bank",
        fromBankAccountId: "",
        toBankAccountId: "",
        amount: "",
        date: new Date().toISOString().slice(0, 16),
        referenceNo: "",
        remarks: "",
      });
      refetchTxns();
    } catch (err: any) {
      toast.error(err.message || "Failed to record transfer");
    }
  };

  // Handlers for Bank Account Creation
  const handleSaveBankAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankForm.accountName.trim() || !bankForm.accountNumber.trim()) {
      toast.error("Account Name and Number are required");
      return;
    }

    try {
      await createBankMutation.mutateAsync({
        accountName: bankForm.accountName.trim(),
        accountNumber: bankForm.accountNumber.trim(),
        bankName: bankForm.bankName.trim() || "Bank",
        ifscCode: bankForm.ifscCode.trim() || undefined,
        branch: bankForm.branch.trim() || undefined,
        openingBalance: parseFloat(bankForm.openingBalance) || 0,
        isActive: true,
      });

      toast.success("Bank account added successfully!");
      setAddBankOpen(false);
      setBankForm({
        accountName: "",
        accountNumber: "",
        bankName: "",
        ifscCode: "",
        branch: "",
        openingBalance: "0",
      });
      refetchBankAccounts();
    } catch (err: any) {
      toast.error(err.message || "Failed to add bank account");
    }
  };

  // Handlers for Recording Bill Payment (Single or Split Mode)
  const handleRecordBillPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recordBillPaymentModal) return;

    try {
      if (recordBillPaymentModal.invoice) {
        const inv = recordBillPaymentModal.invoice;
        const currentPaid = inv.amountPaid || (inv.payments || []).reduce((s, p) => s + (p.amount || 0), 0);
        const pmtDate = new Date(billPaymentForm.date).toISOString();

        if (billPaymentForm.splitMode) {
          const cAmt = parseFloat(billPaymentForm.cashAmount) || 0;
          const oAmt = parseFloat(billPaymentForm.onlineAmount) || 0;
          if (cAmt <= 0 && oAmt <= 0) {
            toast.error("Please enter a valid Cash or Online payment amount");
            return;
          }
          const totalPmt = cAmt + oAmt;
          const newPaid = currentPaid + totalPmt;
          const newDue = Math.max(0, (inv.total || 0) - newPaid);

          const newPayments = [...(inv.payments || [])];
          if (cAmt > 0) {
            newPayments.push({
              date: pmtDate,
              amount: cAmt,
              mode: "Cash",
              note: billPaymentForm.note || `Balance Cash Payment for ${inv.number}`,
            });
          }
          if (oAmt > 0) {
            newPayments.push({
              date: pmtDate,
              amount: oAmt,
              mode: billPaymentForm.onlineMode,
              note: billPaymentForm.note || `Balance ${billPaymentForm.onlineMode} Payment for ${inv.number}`,
            });
          }

          await updateInvoiceMutation.mutateAsync({
            id: inv.id || (inv as any)._id,
            body: {
              ...inv,
              amountPaid: newPaid,
              balanceDue: newDue,
              payments: newPayments,
            },
          });

          toast.success(`Payment of ${inr(totalPmt)} recorded for ${inv.number}!`);
        } else {
          const pmtAmt = parseFloat(billPaymentForm.amount);
          if (isNaN(pmtAmt) || pmtAmt <= 0) {
            toast.error("Please enter a valid payment amount");
            return;
          }
          const newPaid = currentPaid + pmtAmt;
          const newDue = Math.max(0, (inv.total || 0) - newPaid);

          const newPaymentObj = {
            date: pmtDate,
            amount: pmtAmt,
            mode: billPaymentForm.mode,
            note: billPaymentForm.note || `Payment for Invoice ${inv.number}`,
          };

          await updateInvoiceMutation.mutateAsync({
            id: inv.id || (inv as any)._id,
            body: {
              ...inv,
              amountPaid: newPaid,
              balanceDue: newDue,
              payments: [...(inv.payments || []), newPaymentObj],
            },
          });

          toast.success(`Payment of ${inr(pmtAmt)} recorded for ${inv.number}!`);
        }
        refetchInvoices();
      } else if (recordBillPaymentModal.purchase) {
        const pur = recordBillPaymentModal.purchase;
        await updatePurchaseMutation.mutateAsync({
          id: pur.id || (pur as any)._id,
          body: {
            ...pur,
            paymentMode: billPaymentForm.mode,
            note: `${pur.note || ""} [Paid on ${billPaymentForm.date} via ${billPaymentForm.mode}]`.trim(),
          },
        });

        toast.success(`Purchase Bill ${pur.billNo} marked as paid!`);
        refetchPurchases();
      }

      setRecordBillPaymentModal(null);
      setBillPaymentForm({
        splitMode: false,
        cashAmount: "",
        onlineAmount: "",
        onlineMode: "UPI",
        amount: "",
        mode: "Cash",
        date: new Date().toISOString().slice(0, 10),
        note: "",
      });
    } catch (err: any) {
      toast.error(err.message || "Failed to record payment");
    }
  };

  // Delete manual transaction
  const handleDeleteTxn = async (txn: UnifiedLedgerEntry) => {
    if (!txn.isCustomTxn || !txn.sourceId) {
      toast.error("System-generated transactions must be modified from their respective modules.");
      return;
    }
    if (window.confirm(`Are you sure you want to delete transaction ${txn.txnId}?`)) {
      try {
        await deleteTxnMutation.mutateAsync(txn.sourceId);
        toast.success("Transaction marked as deleted.");
        refetchTxns();
      } catch (err: any) {
        toast.error(err.message || "Failed to delete transaction");
      }
    }
  };

  // Excel Export: Multi-sheet Comprehensive Report
  const generateExcelReport = async () => {
    const XLSX = await import("xlsx");
    const wb = XLSX.utils.book_new();
    const periodLabel = startDate && endDate ? `${startDate}_to_${endDate}` : "All_Time";

    // Sheet 1: Executive Financial Summary
    const summaryRows = [
      ["ARIHANT JEWELLERY - FINANCIAL LEDGER AUDIT REPORT"],
      [
        "Period:",
        startDate && endDate
          ? startDate === endDate
            ? `Date: ${formatDateUtil(startDate)}`
            : `From ${formatDateUtil(startDate)} To ${formatDateUtil(endDate)}`
          : "All Time",
      ],
      [],
      ["FINANCIAL KPI METRICS", "AMOUNT (INR)", "REMARKS / DETAILS"],
      ["Total Cash Inflow", financialMetrics.totalCashIn, "Physical cash collected from customers, sales & advances"],
      ["Total Cash Outflow", financialMetrics.totalCashOut, "Cash spent on expenses, purchases & supplier payouts"],
      ["Total Online Inflow", financialMetrics.totalOnlineIn, "UPI, QR, GPay, PhonePe, Paytm & Card receipts"],
      ["Total Online Outflow", financialMetrics.totalOnlineOut, "Digital payouts & merchant payments"],
      ["Total Bank Inflow", financialMetrics.totalBankIn, "Bank deposits, NEFT, RTGS & Cheque clearances"],
      ["Total Bank Outflow", financialMetrics.totalBankOut, "Bank transfers, debits & cheque issues"],
      ["--------------------------------", "-------------", "------------------------------------------"],
      ["TOTAL BUSINESS MONEY IN", financialMetrics.totalMoneyIn, "Total external business income"],
      ["TOTAL BUSINESS MONEY OUT", financialMetrics.totalMoneyOut, "Total business operational outflows"],
      ["NET OPERATING BALANCE", financialMetrics.netBalance, "Net profit / cashflow for period"],
      ["TOTAL TRANSACTIONS COUNT", financialMetrics.totalTransactions, "Total financial entries"],
      [],
      ["LIVE CURRENT LIQUID BALANCES", "CURRENT BALANCE (INR)"],
      ["Cash in Hand", currentBalances.cash],
      ["Online / Digital Wallets", currentBalances.online],
      ["Bank Accounts", currentBalances.bank],
      ["TOTAL BUSINESS LIQUIDITY", currentBalances.total],
    ];

    const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
    XLSX.utils.book_append_sheet(wb, wsSummary, "Financial Summary");

    // Sheet 2: Consolidated Ledger
    const allRows = [
      ["Consolidated Financial Ledger"],
      ["Date", "Txn ID", "Type", "Method", "Category", "Party Name", "Description", "Ref / Bill No", "In (+)", "Out (-)", "Running Balance"],
    ];
    displayEntries.forEach((e) => {
      allRows.push([
        formatDateUtil(e.time),
        e.txnId,
        e.type,
        e.specificMethod,
        e.category,
        e.partyName,
        e.desc,
        e.refNo || "-",
        e.in > 0 ? (e.in as any) : "",
        e.out > 0 ? (e.out as any) : "",
        e.runningBalance as any,
      ]);
    });
    const wsAll = XLSX.utils.aoa_to_sheet(allRows);
    XLSX.utils.book_append_sheet(wb, wsAll, "All Transactions");

    // Sheet 3: Cash Ledger
    const cashRows = [
      ["Cash Ledger (Physical Cash Book)"],
      ["Date", "Txn ID", "Category", "Party Name", "Description", "Cash In (+)", "Cash Out (-)", "Running Cash Balance"],
    ];
    displayEntries
      .filter((e) => e.methodCategory === "Cash" || e.transferType?.includes("Cash"))
      .forEach((e) => {
        cashRows.push([
          formatDateUtil(e.time),
          e.txnId,
          e.category,
          e.partyName,
          e.desc,
          e.in > 0 ? (e.in as any) : "",
          e.out > 0 ? (e.out as any) : "",
          e.runningCashBalance as any,
        ]);
      });
    const wsCash = XLSX.utils.aoa_to_sheet(cashRows);
    XLSX.utils.book_append_sheet(wb, wsCash, "Cash Ledger");

    // Sheet 4: Online Ledger
    const onlineRows = [
      ["Online Ledger (UPI, Cards & Digital)"],
      ["Date", "Txn ID", "Method", "Party Name", "Description", "Ref / UPI ID", "Online In (+)", "Online Out (-)", "Running Online Balance"],
    ];
    displayEntries
      .filter((e) => e.methodCategory === "Online" || e.transferType === "Cash to Online")
      .forEach((e) => {
        onlineRows.push([
          formatDateUtil(e.time),
          e.txnId,
          e.specificMethod,
          e.partyName,
          e.desc,
          e.refNo || "-",
          e.in > 0 ? (e.in as any) : "",
          e.out > 0 ? (e.out as any) : "",
          e.runningOnlineBalance as any,
        ]);
      });
    const wsOnline = XLSX.utils.aoa_to_sheet(onlineRows);
    XLSX.utils.book_append_sheet(wb, wsOnline, "Online Ledger");

    // Sheet 5: Bank Ledger
    const bankRows = [
      ["Bank Ledger (Bank Statements & Transfers)"],
      ["Date", "Txn ID", "Bank Account", "Cheque / Ref No", "Party Name", "Description", "Bank Credit In (+)", "Bank Debit Out (-)", "Running Bank Balance"],
    ];
    displayEntries
      .filter((e) => e.methodCategory === "Bank" || e.transferType?.includes("Bank"))
      .forEach((e) => {
        bankRows.push([
          formatDateUtil(e.time),
          e.txnId,
          e.bankAccountName || "Bank",
          e.refNo || "-",
          e.partyName,
          e.desc,
          e.in > 0 ? (e.in as any) : "",
          e.out > 0 ? (e.out as any) : "",
          e.runningBankBalance as any,
        ]);
      });
    const wsBank = XLSX.utils.aoa_to_sheet(bankRows);
    XLSX.utils.book_append_sheet(wb, wsBank, "Bank Ledger");

    // Sheet 6: Bills & Payments Status
    const billRows = [
      ["Bills & Outstanding Ledger"],
      ["Bill No", "Date", "Bill Type", "Customer / Supplier", "Total Bill", "Paid Amount", "Remaining Balance", "Payment Method", "Status"],
    ];
    allBills.forEach((b) => {
      billRows.push([
        b.billNo,
        formatDateUtil(b.date),
        b.type,
        b.partyName,
        b.total as any,
        b.paid as any,
        b.remaining as any,
        b.method,
        b.status,
      ]);
    });
    const wsBills = XLSX.utils.aoa_to_sheet(billRows);
    XLSX.utils.book_append_sheet(wb, wsBills, "Bills Status");

    XLSX.writeFile(wb, `Arihant_Financial_Ledger_${periodLabel}.xlsx`);
    toast.success("Complete Financial Ledger Report exported to Excel!");
  };

  // Print Report Handler
  const handlePrint = () => {
    window.print();
  };

  return (
    <Layout>
      {/* Top Header */}
      <header className="flex flex-col xl:flex-row items-start xl:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-display tracking-tight text-foreground">Financial Ledger Management</h1>
            <Badge variant="outline" className="text-xs border-amber-600/30 text-amber-700 bg-amber-50">
              Arihant Books
            </Badge>
          </div>
          <p className="text-muted-foreground text-sm mt-0.5">
            Complete Cash, Online, Bank & Bills double-entry audit system.
          </p>
        </div>

        {/* Global Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5 w-full xl:w-auto">
          <Button
            onClick={() => setAddTxnOpen(true)}
            size="sm"
            className="h-9 gap-1.5 shadow-sm bg-amber-700 hover:bg-amber-800 text-white"
          >
            <Plus className="w-4 h-4" /> Add Transaction
          </Button>
          <Button
            onClick={() => setTransferOpen(true)}
            variant="outline"
            size="sm"
            className="h-9 gap-1.5 border-border shadow-xs"
          >
            <ArrowLeftRight className="w-4 h-4 text-primary" /> Transfer Money
          </Button>
          <Button
            onClick={() => setOpeningBalancesOpen(true)}
            variant="outline"
            size="sm"
            className="h-9 gap-1.5 border-border shadow-xs"
          >
            <Settings className="w-4 h-4 text-primary" /> Balances
          </Button>
          <Button onClick={generateExcelReport} variant="outline" size="sm" className="h-9 gap-1.5 border-border shadow-xs">
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Export Excel
          </Button>
          <Button onClick={handlePrint} variant="ghost" size="sm" className="h-9 gap-1.5 text-muted-foreground hover:text-foreground">
            <Printer className="w-4 h-4" /> Print
          </Button>
        </div>
      </header>

      {/* Live Liquid Balances Bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
        <Card className="border-border bg-emerald-50/40 shadow-xs">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <div className="text-xs text-muted-foreground flex items-center gap-1 font-medium">
                <Wallet className="w-3.5 h-3.5 text-emerald-600" /> Cash in Hand
              </div>
              <div className="text-xl font-display font-semibold mt-0.5 text-emerald-700">
                {inr(currentBalances.cash)}
              </div>
            </div>
            <Badge variant="secondary" className="text-[10px] bg-emerald-100 text-emerald-800 border-none">
              Physical
            </Badge>
          </CardContent>
        </Card>

        <Card className="border-border bg-blue-50/40 shadow-xs">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <div className="text-xs text-muted-foreground flex items-center gap-1 font-medium">
                <QrCode className="w-3.5 h-3.5 text-blue-600" /> Online / UPI
              </div>
              <div className="text-xl font-display font-semibold mt-0.5 text-blue-700">
                {inr(currentBalances.online)}
              </div>
            </div>
            <Badge variant="secondary" className="text-[10px] bg-blue-100 text-blue-800 border-none">
              Digital
            </Badge>
          </CardContent>
        </Card>

        <Card className="border-border bg-purple-50/40 shadow-xs">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <div className="text-xs text-muted-foreground flex items-center gap-1 font-medium">
                <Building2 className="w-3.5 h-3.5 text-purple-600" /> Bank Balance
              </div>
              <div className="text-xl font-display font-semibold mt-0.5 text-purple-700">
                {inr(currentBalances.bank)}
              </div>
            </div>
            <Badge variant="secondary" className="text-[10px] bg-purple-100 text-purple-800 border-none">
              {bankAccounts.length} A/C
            </Badge>
          </CardContent>
        </Card>

        <Card className="border-border bg-amber-50/40 shadow-xs">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <div className="text-xs text-muted-foreground flex items-center gap-1 font-medium">
                <Landmark className="w-3.5 h-3.5 text-amber-700" /> Total Liquid Assets
              </div>
              <div className="text-xl font-display font-semibold mt-0.5 text-amber-800">
                {inr(currentBalances.total)}
              </div>
            </div>
            <Badge variant="secondary" className="text-[10px] bg-amber-100 text-amber-900 border-none">
              Total
            </Badge>
          </CardContent>
        </Card>
      </div>

      {/* Date Range & Filter Controls Card */}
      <Card className="border-border shadow-xs mb-6 bg-card">
        <CardContent className="p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
          {/* Quick Date Range Presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-muted-foreground mr-1">Period:</span>
            <Button
              type="button"
              size="sm"
              variant={datePreset === "today" ? "secondary" : "ghost"}
              onClick={() => applyPreset("today")}
              className="h-8 text-xs font-medium"
            >
              Today
            </Button>
            <Button
              type="button"
              size="sm"
              variant={datePreset === "yesterday" ? "secondary" : "ghost"}
              onClick={() => applyPreset("yesterday")}
              className="h-8 text-xs font-medium"
            >
              Yesterday
            </Button>
            <Button
              type="button"
              size="sm"
              variant={datePreset === "week" ? "secondary" : "ghost"}
              onClick={() => applyPreset("week")}
              className="h-8 text-xs font-medium"
            >
              This Week
            </Button>
            <Button
              type="button"
              size="sm"
              variant={datePreset === "month" ? "secondary" : "ghost"}
              onClick={() => applyPreset("month")}
              className="h-8 text-xs font-medium"
            >
              This Month
            </Button>
            <Button
              type="button"
              size="sm"
              variant={datePreset === "prevMonth" ? "secondary" : "ghost"}
              onClick={() => applyPreset("prevMonth")}
              className="h-8 text-xs font-medium"
            >
              Last Month
            </Button>
            <Button
              type="button"
              size="sm"
              variant={datePreset === "all" ? "secondary" : "ghost"}
              onClick={() => applyPreset("all")}
              className="h-8 text-xs font-medium"
            >
              All Time
            </Button>
          </div>

          {/* Custom Date Pickers */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-muted/30 border border-border px-2 py-1 rounded-md">
              <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setDatePreset("custom");
                }}
                className="bg-transparent text-xs text-foreground focus:outline-none w-28"
                title="Start Date"
              />
              <span className="text-xs text-muted-foreground">to</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setDatePreset("custom");
                }}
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
                  setDatePreset("all");
                }}
                className="h-8 text-xs text-muted-foreground hover:text-foreground"
              >
                Clear
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Financial KPI Metrics Grid (12-Card Comprehensive Breakdown) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
        {/* 1. Cash In */}
        <Card className="border-border shadow-xs">
          <CardContent className="p-3">
            <div className="text-xs text-muted-foreground flex items-center justify-between">
              <span className="flex items-center gap-1 font-medium">
                <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600" /> Cash In
              </span>
              <Badge variant="outline" className="text-[9px] px-1 py-0 h-4 border-emerald-300 text-emerald-700">Cash</Badge>
            </div>
            <div className="text-base font-display font-semibold mt-1 text-emerald-600">
              {inr(financialMetrics.totalCashIn)}
            </div>
          </CardContent>
        </Card>

        {/* 2. Cash Out */}
        <Card className="border-border shadow-xs">
          <CardContent className="p-3">
            <div className="text-xs text-muted-foreground flex items-center justify-between">
              <span className="flex items-center gap-1 font-medium">
                <ArrowUpRight className="w-3.5 h-3.5 text-rose-500" /> Cash Out
              </span>
              <Badge variant="outline" className="text-[9px] px-1 py-0 h-4 border-rose-300 text-rose-700">Cash</Badge>
            </div>
            <div className="text-base font-display font-semibold mt-1 text-rose-600">
              {inr(financialMetrics.totalCashOut)}
            </div>
          </CardContent>
        </Card>

        {/* 3. UPI In */}
        <Card className="border-border shadow-xs">
          <CardContent className="p-3">
            <div className="text-xs text-muted-foreground flex items-center justify-between">
              <span className="flex items-center gap-1 font-medium">
                <QrCode className="w-3.5 h-3.5 text-blue-600" /> UPI In
              </span>
              <Badge variant="outline" className="text-[9px] px-1 py-0 h-4 border-blue-300 text-blue-700">UPI</Badge>
            </div>
            <div className="text-base font-display font-semibold mt-1 text-blue-600">
              {inr(financialMetrics.totalUpiIn)}
            </div>
          </CardContent>
        </Card>

        {/* 4. Card In */}
        <Card className="border-border shadow-xs">
          <CardContent className="p-3">
            <div className="text-xs text-muted-foreground flex items-center justify-between">
              <span className="flex items-center gap-1 font-medium">
                <CreditCard className="w-3.5 h-3.5 text-indigo-600" /> Card In
              </span>
              <Badge variant="outline" className="text-[9px] px-1 py-0 h-4 border-indigo-300 text-indigo-700">Card</Badge>
            </div>
            <div className="text-base font-display font-semibold mt-1 text-indigo-600">
              {inr(financialMetrics.totalCardIn)}
            </div>
          </CardContent>
        </Card>

        {/* 5. Online Out */}
        <Card className="border-border shadow-xs">
          <CardContent className="p-3">
            <div className="text-xs text-muted-foreground flex items-center justify-between">
              <span className="flex items-center gap-1 font-medium">
                <ArrowUpRight className="w-3.5 h-3.5 text-rose-500" /> Online Out
              </span>
              <Badge variant="outline" className="text-[9px] px-1 py-0 h-4 border-rose-300 text-rose-700">UPI/Card</Badge>
            </div>
            <div className="text-base font-display font-semibold mt-1 text-rose-600">
              {inr(financialMetrics.totalOnlineOut)}
            </div>
          </CardContent>
        </Card>

        {/* 6. Bank In */}
        <Card className="border-border shadow-xs">
          <CardContent className="p-3">
            <div className="text-xs text-muted-foreground flex items-center justify-between">
              <span className="flex items-center gap-1 font-medium">
                <ArrowDownLeft className="w-3.5 h-3.5 text-purple-600" /> Bank In
              </span>
              <Badge variant="outline" className="text-[9px] px-1 py-0 h-4 border-purple-300 text-purple-700">Bank</Badge>
            </div>
            <div className="text-base font-display font-semibold mt-1 text-purple-600">
              {inr(financialMetrics.totalBankIn)}
            </div>
          </CardContent>
        </Card>

        {/* 7. Bank Out */}
        <Card className="border-border shadow-xs">
          <CardContent className="p-3">
            <div className="text-xs text-muted-foreground flex items-center justify-between">
              <span className="flex items-center gap-1 font-medium">
                <ArrowUpRight className="w-3.5 h-3.5 text-rose-500" /> Bank Out
              </span>
              <Badge variant="outline" className="text-[9px] px-1 py-0 h-4 border-rose-300 text-rose-700">Bank</Badge>
            </div>
            <div className="text-base font-display font-semibold mt-1 text-rose-600">
              {inr(financialMetrics.totalBankOut)}
            </div>
          </CardContent>
        </Card>

        {/* 8. EMI Collections */}
        <Card className="border-border shadow-xs">
          <CardContent className="p-3">
            <div className="text-xs text-muted-foreground flex items-center justify-between">
              <span className="flex items-center gap-1 font-medium">
                <CreditCard className="w-3.5 h-3.5 text-amber-600" /> EMI Received
              </span>
              <Badge variant="outline" className="text-[9px] px-1 py-0 h-4 border-amber-300 text-amber-700">EMI</Badge>
            </div>
            <div className="text-base font-display font-semibold mt-1 text-amber-700">
              {inr(financialMetrics.totalEmiIn)}
            </div>
          </CardContent>
        </Card>

        {/* 9. Total Money In */}
        <Card className="border-border shadow-xs bg-emerald-500/5">
          <CardContent className="p-3">
            <div className="text-xs text-muted-foreground flex items-center justify-between">
              <span className="flex items-center gap-1 font-semibold text-emerald-800">
                <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-700" /> Total Money In
              </span>
            </div>
            <div className="text-base font-display font-bold mt-1 text-emerald-700">
              {inr(financialMetrics.totalMoneyIn)}
            </div>
          </CardContent>
        </Card>

        {/* 10. Total Money Out */}
        <Card className="border-border shadow-xs bg-rose-500/5">
          <CardContent className="p-3">
            <div className="text-xs text-muted-foreground flex items-center justify-between">
              <span className="flex items-center gap-1 font-semibold text-rose-800">
                <ArrowUpRight className="w-3.5 h-3.5 text-rose-700" /> Total Money Out
              </span>
            </div>
            <div className="text-base font-display font-bold mt-1 text-rose-700">
              {inr(financialMetrics.totalMoneyOut)}
            </div>
          </CardContent>
        </Card>

        {/* 11. Net Balance */}
        <Card className="border-border shadow-xs bg-amber-500/5">
          <CardContent className="p-3">
            <div className="text-xs text-muted-foreground flex items-center justify-between">
              <span className="flex items-center gap-1 font-semibold text-foreground">
                <BookOpen className="w-3.5 h-3.5 text-primary" /> Net Cashflow
              </span>
            </div>
            <div
              className={`text-base font-display font-bold mt-1 ${
                financialMetrics.netBalance >= 0 ? "text-emerald-700" : "text-rose-700"
              }`}
            >
              {inr(financialMetrics.netBalance)}
            </div>
          </CardContent>
        </Card>

        {/* 12. Total Transactions */}
        <Card className="border-border shadow-xs">
          <CardContent className="p-3">
            <div className="text-xs text-muted-foreground flex items-center justify-between">
              <span className="flex items-center gap-1 font-medium">
                <Users className="w-3.5 h-3.5" /> Total Txns
              </span>
            </div>
            <div className="text-base font-display font-semibold mt-1 text-foreground">
              {financialMetrics.totalTransactions} entries
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Ledger Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        {/* Full-width Responsive Navigation Tabs Bar */}
        <div className="w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden mb-4">
          <TabsList className="bg-muted/50 dark:bg-stone-900/60 p-1.5 border border-border/80 rounded-xl h-auto flex flex-nowrap w-max min-w-full lg:w-full items-center justify-start lg:justify-between gap-1 shadow-2xs">
            <TabsTrigger
              value="overview"
              className="text-xs sm:text-sm font-medium px-4 py-2 rounded-lg gap-2 whitespace-nowrap data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:font-semibold data-[state=active]:shadow-xs transition-all flex items-center shrink-0 lg:flex-1 lg:justify-center"
            >
              <BookOpen className="w-4 h-4 text-stone-600 dark:text-stone-300" />
              <span>All Transactions</span>
            </TabsTrigger>
            <TabsTrigger
              value="cash"
              className="text-xs sm:text-sm font-medium px-4 py-2 rounded-lg gap-2 whitespace-nowrap data-[state=active]:bg-background data-[state=active]:text-emerald-900 dark:data-[state=active]:text-emerald-100 data-[state=active]:font-semibold data-[state=active]:shadow-xs transition-all flex items-center shrink-0 lg:flex-1 lg:justify-center"
            >
              <Wallet className="w-4 h-4 text-emerald-600" />
              <span>Cash Ledger</span>
            </TabsTrigger>
            <TabsTrigger
              value="online"
              className="text-xs sm:text-sm font-medium px-4 py-2 rounded-lg gap-2 whitespace-nowrap data-[state=active]:bg-background data-[state=active]:text-blue-900 dark:data-[state=active]:text-blue-100 data-[state=active]:font-semibold data-[state=active]:shadow-xs transition-all flex items-center shrink-0 lg:flex-1 lg:justify-center"
            >
              <QrCode className="w-4 h-4 text-blue-600" />
              <span>Online Ledger</span>
            </TabsTrigger>
            <TabsTrigger
              value="bank"
              className="text-xs sm:text-sm font-medium px-4 py-2 rounded-lg gap-2 whitespace-nowrap data-[state=active]:bg-background data-[state=active]:text-purple-900 dark:data-[state=active]:text-purple-100 data-[state=active]:font-semibold data-[state=active]:shadow-xs transition-all flex items-center shrink-0 lg:flex-1 lg:justify-center"
            >
              <Building2 className="w-4 h-4 text-purple-600" />
              <span>Bank Ledger</span>
            </TabsTrigger>
            <TabsTrigger
              value="emi"
              className="text-xs sm:text-sm font-medium px-4 py-2 rounded-lg gap-2 whitespace-nowrap data-[state=active]:bg-background data-[state=active]:text-amber-900 dark:data-[state=active]:text-amber-100 data-[state=active]:font-semibold data-[state=active]:shadow-xs transition-all flex items-center shrink-0 lg:flex-1 lg:justify-center"
            >
              <CreditCard className="w-4 h-4 text-amber-600" />
              <span>EMI / Finance</span>
            </TabsTrigger>
            <TabsTrigger
              value="bills"
              className="text-xs sm:text-sm font-medium px-4 py-2 rounded-lg gap-2 whitespace-nowrap data-[state=active]:bg-background data-[state=active]:text-amber-950 dark:data-[state=active]:text-amber-200 data-[state=active]:font-semibold data-[state=active]:shadow-xs transition-all flex items-center shrink-0 lg:flex-1 lg:justify-center"
            >
              <Receipt className="w-4 h-4 text-amber-700" />
              <span>Bills & Payments</span>
            </TabsTrigger>
            <TabsTrigger
              value="settings"
              className="text-xs sm:text-sm font-medium px-4 py-2 rounded-lg gap-2 whitespace-nowrap data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:font-semibold data-[state=active]:shadow-xs transition-all flex items-center shrink-0 lg:flex-1 lg:justify-center"
            >
              <Settings className="w-4 h-4 text-stone-600 dark:text-stone-300" />
              <span>Bank & Balances</span>
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Dedicated Filter & Search Toolbar */}
        <div className="bg-card border border-border/80 rounded-xl p-3 shadow-xs mb-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Left: Tab-specific contextual controls */}
          <div className="flex flex-wrap items-center gap-2">
            {activeTab === "bank" && (
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200/80 dark:border-purple-800 rounded-lg text-xs font-semibold text-purple-900 dark:text-purple-200">
                  <Building2 className="w-3.5 h-3.5 text-purple-600" />
                  <span>Account:</span>
                </div>
                <select
                  value={bankFilter}
                  onChange={(e) => setBankFilter(e.target.value)}
                  className="h-9 text-xs bg-background border border-border/90 rounded-lg px-3 focus:outline-none focus:ring-1 focus:ring-primary shadow-2xs font-medium cursor-pointer"
                >
                  <option value="all">All Bank Accounts ({bankAccounts.length})</option>
                  {bankAccounts.map((b) => (
                    <option key={b.id || (b as any)._id} value={b.id || (b as any)._id}>
                      {b.accountName} {b.accountNumber ? `(•${b.accountNumber.slice(-4)})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {activeTab === "online" && (
              <div className="flex items-center gap-1 bg-muted/50 p-1 rounded-lg border border-border">
                <Button
                  size="sm"
                  type="button"
                  variant={onlineSubFilter === "all" ? "secondary" : "ghost"}
                  onClick={() => setOnlineSubFilter("all")}
                  className={`h-7 text-xs px-3 rounded-md font-medium transition-all ${
                    onlineSubFilter === "all" ? "bg-white shadow-2xs font-semibold text-blue-900" : ""
                  }`}
                >
                  All Online
                </Button>
                <Button
                  size="sm"
                  type="button"
                  variant={onlineSubFilter === "upi" ? "secondary" : "ghost"}
                  onClick={() => setOnlineSubFilter("upi")}
                  className={`h-7 text-xs px-3 rounded-md font-medium transition-all ${
                    onlineSubFilter === "upi" ? "bg-white shadow-2xs font-semibold text-blue-900" : ""
                  }`}
                >
                  UPI Only
                </Button>
                <Button
                  size="sm"
                  type="button"
                  variant={onlineSubFilter === "card" ? "secondary" : "ghost"}
                  onClick={() => setOnlineSubFilter("card")}
                  className={`h-7 text-xs px-3 rounded-md font-medium transition-all ${
                    onlineSubFilter === "card" ? "bg-white shadow-2xs font-semibold text-blue-900" : ""
                  }`}
                >
                  Card Only
                </Button>
              </div>
            )}

            {activeTab === "bills" && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={billTypeFilter}
                  onChange={(e) => setBillTypeFilter(e.target.value)}
                  className="h-9 text-xs bg-background border border-border/90 rounded-lg px-3 focus:outline-none focus:ring-1 focus:ring-primary shadow-2xs font-medium cursor-pointer"
                >
                  <option value="all">All Bill Types</option>
                  <option value="sales">Sales Invoices</option>
                  <option value="purchases">Purchase Bills</option>
                </select>
                <select
                  value={billStatusFilter}
                  onChange={(e) => setBillStatusFilter(e.target.value)}
                  className="h-9 text-xs bg-background border border-border/90 rounded-lg px-3 focus:outline-none focus:ring-1 focus:ring-primary shadow-2xs font-medium cursor-pointer"
                >
                  <option value="all">All Statuses</option>
                  <option value="UNPAID">Unpaid Only</option>
                  <option value="PARTIALLY PAID">Partially Paid</option>
                  <option value="PAID">Paid Only</option>
                </select>
              </div>
            )}

            {activeTab === "cash" && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800 rounded-lg text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                <Wallet className="w-3.5 h-3.5 text-emerald-600" />
                <span>Physical Cash Book</span>
              </div>
            )}

            {activeTab === "overview" && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-stone-100 dark:bg-stone-800 border border-border rounded-lg text-xs font-semibold text-foreground">
                <BookOpen className="w-3.5 h-3.5 text-primary" />
                <span>Consolidated Inflows & Outflows</span>
              </div>
            )}

            {activeTab === "emi" && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800 rounded-lg text-xs font-semibold text-amber-900 dark:text-amber-200">
                <CreditCard className="w-3.5 h-3.5 text-amber-600" />
                <span>EMI & Finance Provider Records</span>
              </div>
            )}

            {activeTab === "settings" && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-stone-100 dark:bg-stone-800 border border-border rounded-lg text-xs font-semibold text-foreground">
                <Settings className="w-3.5 h-3.5 text-stone-600" />
                <span>Bank Accounts & Opening Balances</span>
              </div>
            )}
          </div>

          {/* Right: Global filters & Search (Only shown on ledger tabs, not on settings) */}
          {activeTab !== "settings" && (
            <div className="flex flex-wrap items-center gap-2 sm:justify-end">
              {activeTab !== "bills" && (
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="h-9 text-xs bg-background border border-border/90 rounded-lg px-3 focus:outline-none focus:ring-1 focus:ring-primary shadow-2xs font-medium w-full sm:w-auto cursor-pointer"
                >
                  <option value="all">All Transaction Types</option>
                  <option value="IN">Money In (+)</option>
                  <option value="OUT">Money Out (-)</option>
                  <option value="TRANSFER">Internal Transfers</option>
                </select>
              )}

              {/* Search Input with Clear Button */}
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                <Input
                  placeholder={activeTab === "bills" ? "Search bill #, party, phone..." : "Search party, bill, ref, desc..."}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-9 pl-9 pr-8 w-full bg-background text-xs rounded-lg border-border/90 shadow-2xs focus-visible:ring-1 focus-visible:ring-primary"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-xs p-0.5 rounded-full hover:bg-muted"
                    title="Clear search"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* TAB 1: ALL TRANSACTIONS (CONSOLIDATED) */}
        <TabsContent value="overview">
          <Card className="border-border shadow-xs overflow-hidden">
            <CardHeader className="py-4 px-5 sm:px-6 border-b border-border bg-gradient-to-r from-stone-50/80 via-stone-50/30 to-background dark:from-stone-900/40 dark:to-transparent flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300 shadow-2xs">
                  <BookOpen className="w-5 h-5 text-amber-700" />
                </div>
                <div>
                  <CardTitle className="text-base sm:text-lg font-bold font-display text-foreground tracking-tight">
                    Consolidated Financial Ledger
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground mt-0.5">
                    Showing {displayEntries.length} chronological entries with live running business balance.
                  </CardDescription>
                </div>
              </div>
              <div className="sm:text-right bg-white/70 dark:bg-stone-900/70 sm:bg-transparent p-2.5 sm:p-0 rounded-lg sm:rounded-none border border-border sm:border-0 w-full sm:w-auto">
                <span className="text-[11px] font-semibold tracking-wider uppercase text-muted-foreground">
                  Period Net Cashflow
                </span>
                <div className={`text-xl sm:text-2xl font-bold font-display tracking-tight mt-0.5 ${
                  financialMetrics.netBalance >= 0 ? "text-emerald-700" : "text-rose-700"
                }`}>
                  {inr(financialMetrics.netBalance)}
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <TransactionTable
                entries={displayEntries}
                isLoading={isLoading}
                showRunningBalance="total"
                onDeleteTxn={handleDeleteTxn}
                onViewInvoice={setViewingInvoice}
                emptyTitle="No Financial Transactions Found"
                emptyDescription="No transactions recorded for the selected date range and filter criteria. Try adjusting your date picker or clearing filters."
                emptyIcon="overview"
                onResetFilters={() => {
                  setTypeFilter("all");
                  setSearchQuery("");
                }}
                hasActiveFilters={typeFilter !== "all" || Boolean(searchQuery.trim())}
              />
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: CASH LEDGER */}
        <TabsContent value="cash">
          <Card className="border-border shadow-xs overflow-hidden">
            <CardHeader className="py-4 px-5 sm:px-6 border-b border-border bg-gradient-to-r from-emerald-50/80 via-emerald-50/30 to-background dark:from-emerald-950/20 dark:to-transparent flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300 shadow-2xs">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <CardTitle className="text-base sm:text-lg font-bold font-display text-emerald-950 dark:text-emerald-100 tracking-tight">
                    Physical Cash Ledger
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground mt-0.5">
                    Physical cash counter in, cash out, customer payments, cash expenses & ATM deposits.
                  </CardDescription>
                </div>
              </div>
              <div className="sm:text-right bg-white/70 dark:bg-stone-900/70 sm:bg-transparent p-2.5 sm:p-0 rounded-lg sm:rounded-none border border-emerald-100 sm:border-0 w-full sm:w-auto">
                <span className="text-[11px] font-semibold tracking-wider uppercase text-emerald-700/80 dark:text-emerald-300">
                  Running Cash Balance
                </span>
                <div className="text-xl sm:text-2xl font-bold font-display text-emerald-700 dark:text-emerald-300 tracking-tight mt-0.5">
                  {inr(currentBalances.cash)}
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <TransactionTable
                entries={displayEntries}
                isLoading={isLoading}
                showRunningBalance="cash"
                onDeleteTxn={handleDeleteTxn}
                onViewInvoice={setViewingInvoice}
                emptyTitle="No Cash Transactions Recorded"
                emptyDescription="There are no cash counter receipts, cash payments, or ATM deposits recorded for this period."
                emptyIcon="cash"
                onResetFilters={() => {
                  setTypeFilter("all");
                  setSearchQuery("");
                }}
                hasActiveFilters={typeFilter !== "all" || Boolean(searchQuery.trim())}
              />
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: ONLINE LEDGER */}
        <TabsContent value="online">
          <Card className="border-border shadow-xs overflow-hidden">
            <CardHeader className="py-4 px-5 sm:px-6 border-b border-border bg-gradient-to-r from-blue-50/80 via-blue-50/30 to-background dark:from-blue-950/20 dark:to-transparent flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300 shadow-2xs">
                  <QrCode className="w-5 h-5" />
                </div>
                <div>
                  <CardTitle className="text-base sm:text-lg font-bold font-display text-blue-950 dark:text-blue-100 tracking-tight">
                    Online & UPI Digital Ledger
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground mt-0.5">
                    UPI, PhonePe, GPay, Paytm, QR scan receipts, Card swipes & online settlements.
                  </CardDescription>
                </div>
              </div>
              <div className="sm:text-right bg-white/70 dark:bg-stone-900/70 sm:bg-transparent p-2.5 sm:p-0 rounded-lg sm:rounded-none border border-blue-100 sm:border-0 w-full sm:w-auto">
                <span className="text-[11px] font-semibold tracking-wider uppercase text-blue-700/80 dark:text-blue-300">
                  Running Online Balance
                </span>
                <div className="text-xl sm:text-2xl font-bold font-display text-blue-700 dark:text-blue-300 tracking-tight mt-0.5">
                  {inr(currentBalances.online)}
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <TransactionTable
                entries={displayEntries}
                isLoading={isLoading}
                showRunningBalance="online"
                onDeleteTxn={handleDeleteTxn}
                onViewInvoice={setViewingInvoice}
                emptyTitle="No Online or UPI Transactions"
                emptyDescription="No UPI, QR scan, or card transactions were found for the selected date range and sub-filter."
                emptyIcon="online"
                onResetFilters={() => {
                  setOnlineSubFilter("all");
                  setTypeFilter("all");
                  setSearchQuery("");
                }}
                hasActiveFilters={onlineSubFilter !== "all" || typeFilter !== "all" || Boolean(searchQuery.trim())}
              />
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: BANK LEDGER */}
        <TabsContent value="bank">
          <Card className="border-border shadow-xs overflow-hidden">
            <CardHeader className="py-4 px-5 sm:px-6 border-b border-border bg-gradient-to-r from-purple-50/80 via-purple-50/30 to-background dark:from-purple-950/20 dark:to-transparent flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300 shadow-2xs">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <CardTitle className="text-base sm:text-lg font-bold font-display text-purple-950 dark:text-purple-100 tracking-tight">
                    Bank Accounts Ledger
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground mt-0.5">
                    NEFT, RTGS, IMPS, Cheques, Cash deposits & withdrawals across registered bank accounts.
                  </CardDescription>
                </div>
              </div>
              <div className="sm:text-right bg-white/70 dark:bg-stone-900/70 sm:bg-transparent p-2.5 sm:p-0 rounded-lg sm:rounded-none border border-purple-100 sm:border-0 w-full sm:w-auto">
                <span className="text-[11px] font-semibold tracking-wider uppercase text-purple-700/80 dark:text-purple-300">
                  Total Bank Balance
                </span>
                <div className="text-xl sm:text-2xl font-bold font-display text-purple-700 dark:text-purple-300 tracking-tight mt-0.5">
                  {inr(currentBalances.bank)}
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <TransactionTable
                entries={displayEntries}
                isLoading={isLoading}
                showRunningBalance="bank"
                onDeleteTxn={handleDeleteTxn}
                onViewInvoice={setViewingInvoice}
                emptyTitle="No Bank Transactions Recorded"
                emptyDescription="No deposits, withdrawals, NEFT/RTGS transfers or cheque transactions were found for the selected bank account or date range."
                emptyIcon="bank"
                onResetFilters={() => {
                  setBankFilter("all");
                  setTypeFilter("all");
                  setSearchQuery("");
                }}
                hasActiveFilters={bankFilter !== "all" || typeFilter !== "all" || Boolean(searchQuery.trim())}
              />
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 5: EMI / FINANCE LEDGER */}
        <TabsContent value="emi">
          <Card className="border-border shadow-xs overflow-hidden">
            <CardHeader className="py-4 px-5 sm:px-6 border-b border-border bg-gradient-to-r from-amber-50/80 via-amber-50/30 to-background dark:from-amber-950/20 dark:to-transparent flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300 shadow-2xs">
                  <CreditCard className="w-5 h-5" />
                </div>
                <div>
                  <CardTitle className="text-base sm:text-lg font-bold font-display text-amber-950 dark:text-amber-100 tracking-tight">
                    EMI & Finance Settlements Ledger
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground mt-0.5">
                    EMI transactions, finance provider settlements and customer financing.
                  </CardDescription>
                </div>
              </div>
              <div className="sm:text-right bg-white/70 dark:bg-stone-900/70 sm:bg-transparent p-2.5 sm:p-0 rounded-lg sm:rounded-none border border-amber-100 sm:border-0 w-full sm:w-auto">
                <span className="text-[11px] font-semibold tracking-wider uppercase text-amber-700/80 dark:text-amber-300">
                  Total EMI Received
                </span>
                <div className="text-xl sm:text-2xl font-bold font-display text-amber-700 dark:text-amber-300 tracking-tight mt-0.5">
                  {inr(financialMetrics.totalEmiIn)}
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <TransactionTable
                entries={displayEntries}
                isLoading={isLoading}
                showRunningBalance="total"
                onDeleteTxn={handleDeleteTxn}
                onViewInvoice={setViewingInvoice}
                emptyTitle="No EMI or Finance Transactions"
                emptyDescription="No customer EMI collections or finance provider settlements were recorded for this period."
                emptyIcon="emi"
                onResetFilters={() => {
                  setTypeFilter("all");
                  setSearchQuery("");
                }}
                hasActiveFilters={typeFilter !== "all" || Boolean(searchQuery.trim())}
              />
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 6: BILLS & PAYMENT LEDGER */}
        <TabsContent value="bills">
          <Card className="border-border shadow-xs overflow-hidden">
            <CardHeader className="py-4 px-5 sm:px-6 border-b border-border bg-gradient-to-r from-amber-50/80 via-amber-50/30 to-background dark:from-amber-950/20 dark:to-transparent flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300 shadow-2xs">
                  <Receipt className="w-5 h-5 text-amber-700" />
                </div>
                <div>
                  <CardTitle className="text-base sm:text-lg font-bold font-display text-amber-950 dark:text-amber-100 tracking-tight">
                    Bills & Invoices Outstanding Ledger
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground mt-0.5">
                    Track full, partial, unpaid and overdue bills. Record customer and supplier payments directly.
                  </CardDescription>
                </div>
              </div>
              <div className="sm:text-right bg-white/70 dark:bg-stone-900/70 sm:bg-transparent p-2.5 sm:p-0 rounded-lg sm:rounded-none border border-amber-100 sm:border-0 w-full sm:w-auto">
                <span className="text-[11px] font-semibold tracking-wider uppercase text-muted-foreground">
                  Bills Count
                </span>
                <div className="text-xl sm:text-2xl font-bold font-display text-foreground tracking-tight mt-0.5">
                  {filteredBills.length} <span className="text-xs font-normal text-muted-foreground">bills</span>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/20 border-b border-border text-xs text-muted-foreground text-left">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Bill #</th>
                      <th className="py-2.5 font-medium">Date</th>
                      <th className="py-2.5 font-medium">Party / Customer / Supplier</th>
                      <th className="py-2.5 font-medium">Type</th>
                      <th className="py-2.5 text-right font-medium">Total Bill</th>
                      <th className="py-2.5 text-right font-medium text-emerald-700">Paid</th>
                      <th className="py-2.5 text-right font-medium text-rose-700">Remaining</th>
                      <th className="py-2.5 px-3 font-medium text-center">Status</th>
                      <th className="py-2.5 px-4 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {filteredBills.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-16 px-4">
                          <div className="flex flex-col items-center justify-center text-center">
                            <div className="w-14 h-14 rounded-2xl bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-center justify-center mb-3.5 shadow-2xs">
                              <Receipt className="w-7 h-7 text-amber-700" />
                            </div>
                            <h3 className="text-base font-semibold font-display text-foreground tracking-tight">
                              No Bills or Invoices Found
                            </h3>
                            <p className="text-xs sm:text-sm text-muted-foreground max-w-md mt-1.5 leading-relaxed">
                              No sales invoices or purchase bills match your selected filters and search query.
                            </p>
                            {(billTypeFilter !== "all" || billStatusFilter !== "all" || Boolean(searchQuery.trim())) && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setBillTypeFilter("all");
                                  setBillStatusFilter("all");
                                  setSearchQuery("");
                                }}
                                className="mt-4 h-8 text-xs font-medium border-border/90 shadow-2xs gap-1.5"
                              >
                                Reset Bill Filters
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ) : (
                      filteredBills.map((b) => (
                        <tr key={b.id} className="hover:bg-muted/30 transition-colors">
                          <td className="py-3 px-4 font-mono font-medium text-xs text-primary">
                            {b.rawInvoice ? (
                              <button
                                type="button"
                                onClick={() => setViewingInvoice(b.rawInvoice!)}
                                className="font-mono font-medium text-xs text-primary hover:underline flex items-center gap-1"
                                title="Click to view full invoice"
                              >
                                <Receipt className="w-3.5 h-3.5 text-amber-700" />
                                {b.billNo}
                              </button>
                            ) : (
                              <span>{b.billNo}</span>
                            )}
                          </td>
                          <td className="py-3 text-xs text-muted-foreground whitespace-nowrap">
                            {formatDateUtil(b.date)}
                          </td>
                          <td className="py-3">
                            <div className="font-medium text-xs">{b.partyName}</div>
                            {b.partyMobile && <div className="text-[11px] text-muted-foreground">{b.partyMobile}</div>}
                          </td>
                          <td className="py-3 text-xs">
                            <Badge variant="outline" className="text-[10px] py-0">
                              {b.type}
                            </Badge>
                          </td>
                          <td className="py-3 text-right font-semibold text-xs">{inr(b.total)}</td>
                          <td className="py-3 text-right text-xs text-emerald-700 font-medium">{inr(b.paid)}</td>
                          <td className="py-3 text-right text-xs text-rose-700 font-bold">
                            {b.remaining > 0 ? inr(b.remaining) : "—"}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <Badge
                              className={`text-[10px] py-0 ${
                                b.status === "PAID"
                                  ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                                  : b.status === "PARTIALLY PAID"
                                  ? "bg-amber-100 text-amber-800 border-amber-200"
                                  : "bg-rose-100 text-rose-800 border-rose-200"
                              }`}
                              variant="outline"
                            >
                              {b.status}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {b.rawInvoice && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setViewingInvoice(b.rawInvoice!)}
                                  className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                                  title="View Invoice Details"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </Button>
                              )}
                              {b.remaining > 0 ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setRecordBillPaymentModal({
                                      invoice: b.rawInvoice,
                                      purchase: b.rawPurchase,
                                    });
                                    setBillPaymentForm({
                                      splitMode: false,
                                      cashAmount: "",
                                      onlineAmount: "",
                                      onlineMode: "UPI",
                                      amount: String(b.remaining),
                                      mode: "Cash",
                                      date: new Date().toISOString().slice(0, 10),
                                      note: `Payment for ${b.billNo}`,
                                    });
                                  }}
                                  className="h-7 text-xs px-2 gap-1 bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-200"
                                >
                                  <Plus className="w-3 h-3" /> Record Payment
                                </Button>
                              ) : (
                                <span className="text-[11px] text-emerald-600 font-medium flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3" /> Cleared
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 6: BANK ACCOUNTS & SETTINGS */}
        <TabsContent value="settings">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Bank Accounts Configuration */}
            <Card className="border-border shadow-xs">
              <CardHeader className="flex flex-row items-center justify-between pb-3">
                <div>
                  <CardTitle className="text-base font-display flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-primary" /> Bank Accounts Management
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Configure multiple shop bank accounts with opening balances.
                  </CardDescription>
                </div>
                <Button size="sm" onClick={() => setAddBankOpen(true)} className="h-8 gap-1 text-xs">
                  <Plus className="w-3.5 h-3.5" /> Add Bank A/C
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {bankAccounts.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground text-xs">
                    No bank accounts configured yet. Click "Add Bank A/C" to register one.
                  </div>
                ) : (
                  bankAccounts.map((b) => (
                    <div
                      key={b.id || (b as any)._id}
                      className="border border-border p-3 rounded-lg flex items-center justify-between hover:bg-muted/20 transition-colors"
                    >
                      <div>
                        <div className="font-semibold text-sm text-foreground">{b.accountName}</div>
                        <div className="text-xs text-muted-foreground font-mono">
                          {b.bankName} - A/C: {b.accountNumber} {b.ifscCode ? `(IFSC: ${b.ifscCode})` : ""}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs text-muted-foreground">Opening Balance</div>
                        <div className="font-semibold text-sm text-primary">{inr(b.openingBalance || 0)}</div>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Opening Balances & Settings */}
            <Card className="border-border shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-display flex items-center gap-2">
                  <Settings className="w-4 h-4 text-primary" /> Cash & Online Opening Balances
                </CardTitle>
                <CardDescription className="text-xs">
                  Set baseline starting balances for accurate running ledger calculations.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Cash Opening Balance</Label>
                    <Input
                      type="number"
                      placeholder="0.00"
                      value={settingsForm.cashOpeningBalance || String(ledgerSettings?.cashOpeningBalance || 0)}
                      onChange={(e) => setSettingsForm({ ...settingsForm, cashOpeningBalance: e.target.value })}
                      className="h-9 bg-background text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Online Opening Balance</Label>
                    <Input
                      type="number"
                      placeholder="0.00"
                      value={settingsForm.onlineOpeningBalance || String(ledgerSettings?.onlineOpeningBalance || 0)}
                      onChange={(e) => setSettingsForm({ ...settingsForm, onlineOpeningBalance: e.target.value })}
                      className="h-9 bg-background text-sm"
                    />
                  </div>
                </div>

                <Button
                  onClick={async () => {
                    try {
                      await updateSettingsMutation.mutateAsync({
                        cashOpeningBalance: parseFloat(settingsForm.cashOpeningBalance) || 0,
                        onlineOpeningBalance: parseFloat(settingsForm.onlineOpeningBalance) || 0,
                      });
                      toast.success("Opening balances updated successfully!");
                      refetchSettings();
                    } catch (err: any) {
                      toast.error(err.message || "Failed to update opening balances");
                    }
                  }}
                  className="w-full h-9 text-xs"
                >
                  Save Opening Balances
                </Button>

                {/* Custom Categories Section */}
                <div className="pt-4 border-t border-border">
                  <Label className="text-xs font-semibold mb-2 block">Custom Transaction Categories</Label>
                  <div className="flex flex-wrap gap-1.5 mb-3">
                    {(ledgerSettings?.customCategories || []).length === 0 ? (
                      <span className="text-xs text-muted-foreground">No custom categories added yet.</span>
                    ) : (
                      ledgerSettings?.customCategories?.map((c) => (
                        <Badge key={c} variant="secondary" className="text-xs gap-1 py-1 px-2">
                          {c}
                        </Badge>
                      ))
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      {/* MODAL 1: ADD TRANSACTION */}
      <Dialog open={addTxnOpen} onOpenChange={setAddTxnOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-lg">Add Financial Transaction</DialogTitle>
            <DialogDescription className="text-xs">
              Record a direct Money In or Money Out entry to update the corresponding ledger.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveTransaction} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Type</Label>
                <div className="flex rounded-md border border-border p-0.5 bg-muted/40">
                  <button
                    type="button"
                    onClick={() => setTxnForm({ ...txnForm, type: "IN", category: "Customer Payment" })}
                    className={`flex-1 py-1 text-xs font-semibold rounded ${
                      txnForm.type === "IN" ? "bg-emerald-600 text-white shadow-xs" : "text-muted-foreground"
                    }`}
                  >
                    Money In (+)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTxnForm({ ...txnForm, type: "OUT", category: "Shop Expenses" })}
                    className={`flex-1 py-1 text-xs font-semibold rounded ${
                      txnForm.type === "OUT" ? "bg-rose-600 text-white shadow-xs" : "text-muted-foreground"
                    }`}
                  >
                    Money Out (-)
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Payment Method</Label>
                <select
                  value={txnForm.method}
                  onChange={(e) => setTxnForm({ ...txnForm, method: e.target.value as any })}
                  className="w-full h-8 text-xs bg-background border border-border rounded px-2 focus:outline-none"
                >
                  <option value="Cash">Cash Counter</option>
                  <option value="UPI">UPI (GPay / PhonePe / QR)</option>
                  <option value="Online">Online / Net Banking</option>
                  <option value="Bank">Bank Deposit / Transfer</option>
                  <option value="Cheque">Cheque</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Amount (₹)</Label>
                <Input
                  type="number"
                  placeholder="0.00"
                  required
                  value={txnForm.amount}
                  onChange={(e) => setTxnForm({ ...txnForm, amount: e.target.value })}
                  className="h-8 text-xs font-semibold"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Date & Time</Label>
                <Input
                  type="datetime-local"
                  required
                  value={txnForm.date}
                  onChange={(e) => setTxnForm({ ...txnForm, date: e.target.value })}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Category</Label>
                <select
                  value={txnForm.category}
                  onChange={(e) => setTxnForm({ ...txnForm, category: e.target.value })}
                  className="w-full h-8 text-xs bg-background border border-border rounded px-2 focus:outline-none"
                >
                  {(txnForm.type === "IN" ? DEFAULT_IN_CATEGORIES : DEFAULT_OUT_CATEGORIES).map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                  {(ledgerSettings?.customCategories || []).map((cat) => (
                    <option key={cat} value={cat}>
                      {cat} (Custom)
                    </option>
                  ))}
                  <option value="CUSTOM">+ Add New Custom Category...</option>
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Person / Party Type</Label>
                <select
                  value={txnForm.personType}
                  onChange={(e) => setTxnForm({ ...txnForm, personType: e.target.value as any })}
                  className="w-full h-8 text-xs bg-background border border-border rounded px-2 focus:outline-none"
                >
                  <option value="Customer">Customer</option>
                  <option value="Supplier">Supplier</option>
                  <option value="Employee">Employee</option>
                  <option value="Bank">Bank</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            {txnForm.category === "CUSTOM" && (
              <div className="space-y-1">
                <Label className="text-xs">New Category Name</Label>
                <Input
                  placeholder="e.g. Workshop Tools, Tea & Snacks"
                  value={txnForm.customCategoryInput}
                  onChange={(e) => setTxnForm({ ...txnForm, customCategoryInput: e.target.value })}
                  className="h-8 text-xs"
                />
              </div>
            )}

            <div className="space-y-1">
              <Label className="text-xs">Party / Person Name</Label>
              <Input
                placeholder="Customer or Supplier name"
                required
                value={txnForm.personName}
                onChange={(e) => setTxnForm({ ...txnForm, personName: e.target.value })}
                className="h-8 text-xs"
              />
            </div>

            {(txnForm.method === "Bank" || txnForm.method === "Cheque") && (
              <div className="space-y-1">
                <Label className="text-xs">Target Bank Account</Label>
                <select
                  value={txnForm.bankAccountId}
                  onChange={(e) => setTxnForm({ ...txnForm, bankAccountId: e.target.value })}
                  className="w-full h-8 text-xs bg-background border border-border rounded px-2 focus:outline-none"
                >
                  <option value="">Select Bank Account...</option>
                  {bankAccounts.map((b) => (
                    <option key={b.id || (b as any)._id} value={b.id || (b as any)._id}>
                      {b.accountName} - {b.accountNumber}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Ref / UTR / Cheque # (optional)</Label>
                <Input
                  placeholder="e.g. UTR-987654"
                  value={txnForm.referenceNo}
                  onChange={(e) => setTxnForm({ ...txnForm, referenceNo: e.target.value })}
                  className="h-8 text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Related Bill # (optional)</Label>
                <Input
                  placeholder="e.g. INV-0012"
                  value={txnForm.billNumber}
                  onChange={(e) => setTxnForm({ ...txnForm, billNumber: e.target.value })}
                  className="h-8 text-xs font-mono"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Description / Remarks</Label>
              <Input
                placeholder="Remarks, reason, or details..."
                value={txnForm.description}
                onChange={(e) => setTxnForm({ ...txnForm, description: e.target.value })}
                className="h-8 text-xs"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setAddTxnOpen(false)} className="h-8 text-xs">
                Cancel
              </Button>
              <Button type="submit" size="sm" className="h-8 text-xs bg-amber-700 hover:bg-amber-800 text-white">
                Save Transaction
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL 2: TRANSFER MONEY */}
      <Dialog open={transferOpen} onOpenChange={setTransferOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-lg flex items-center gap-1.5">
              <ArrowLeftRight className="w-4 h-4 text-primary" /> Internal Money Transfer
            </DialogTitle>
            <DialogDescription className="text-xs">
              Move funds between Cash, Bank, and Online accounts without affecting business revenue or profit.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveTransfer} className="space-y-3.5">
            <div className="space-y-1">
              <Label className="text-xs">Transfer Type</Label>
              <select
                value={transferForm.transferType}
                onChange={(e) => setTransferForm({ ...transferForm, transferType: e.target.value as any })}
                className="w-full h-8 text-xs bg-background border border-border rounded px-2 focus:outline-none"
              >
                <option value="Cash to Bank">Cash Counter → Bank Deposit</option>
                <option value="Bank to Cash">Bank Withdrawal → Cash Counter</option>
                <option value="Bank to Bank">Bank Account → Another Bank Account</option>
                <option value="Cash to Online">Cash Counter → Online Wallet</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Amount (₹)</Label>
                <Input
                  type="number"
                  placeholder="0.00"
                  required
                  value={transferForm.amount}
                  onChange={(e) => setTransferForm({ ...transferForm, amount: e.target.value })}
                  className="h-8 text-xs font-semibold"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Date & Time</Label>
                <Input
                  type="datetime-local"
                  required
                  value={transferForm.date}
                  onChange={(e) => setTransferForm({ ...transferForm, date: e.target.value })}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            {(transferForm.transferType === "Bank to Cash" || transferForm.transferType === "Bank to Bank") && (
              <div className="space-y-1">
                <Label className="text-xs">Source Bank Account</Label>
                <select
                  value={transferForm.fromBankAccountId}
                  onChange={(e) => setTransferForm({ ...transferForm, fromBankAccountId: e.target.value })}
                  className="w-full h-8 text-xs bg-background border border-border rounded px-2 focus:outline-none"
                  required
                >
                  <option value="">Select Source Bank...</option>
                  {bankAccounts.map((b) => (
                    <option key={b.id || (b as any)._id} value={b.id || (b as any)._id}>
                      {b.accountName} ({b.bankName})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {(transferForm.transferType === "Cash to Bank" || transferForm.transferType === "Bank to Bank") && (
              <div className="space-y-1">
                <Label className="text-xs">Destination Bank Account</Label>
                <select
                  value={transferForm.toBankAccountId}
                  onChange={(e) => setTransferForm({ ...transferForm, toBankAccountId: e.target.value })}
                  className="w-full h-8 text-xs bg-background border border-border rounded px-2 focus:outline-none"
                  required
                >
                  <option value="">Select Destination Bank...</option>
                  {bankAccounts.map((b) => (
                    <option key={b.id || (b as any)._id} value={b.id || (b as any)._id}>
                      {b.accountName} ({b.bankName})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1">
              <Label className="text-xs">Reference / UTR / Slip # (optional)</Label>
              <Input
                placeholder="e.g. Deposit Slip 4521"
                value={transferForm.referenceNo}
                onChange={(e) => setTransferForm({ ...transferForm, referenceNo: e.target.value })}
                className="h-8 text-xs font-mono"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Remarks</Label>
              <Input
                placeholder="Reason or notes..."
                value={transferForm.remarks}
                onChange={(e) => setTransferForm({ ...transferForm, remarks: e.target.value })}
                className="h-8 text-xs"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setTransferOpen(false)} className="h-8 text-xs">
                Cancel
              </Button>
              <Button type="submit" size="sm" className="h-8 text-xs bg-amber-700 hover:bg-amber-800 text-white">
                Execute Transfer
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL 3: ADD BANK ACCOUNT */}
      <Dialog open={addBankOpen} onOpenChange={setAddBankOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-lg flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-primary" /> Add Bank Account
            </DialogTitle>
            <DialogDescription className="text-xs">
              Register a business bank account to track deposits, withdrawals and balances.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveBankAccount} className="space-y-3.5">
            <div className="space-y-1">
              <Label className="text-xs">Account Label / Name</Label>
              <Input
                placeholder="e.g. SBI Current Account"
                required
                value={bankForm.accountName}
                onChange={(e) => setBankForm({ ...bankForm, accountName: e.target.value })}
                className="h-8 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Bank Name</Label>
                <Input
                  placeholder="e.g. State Bank of India"
                  required
                  value={bankForm.bankName}
                  onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })}
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Account Number</Label>
                <Input
                  placeholder="e.g. 30894561234"
                  required
                  value={bankForm.accountNumber}
                  onChange={(e) => setBankForm({ ...bankForm, accountNumber: e.target.value })}
                  className="h-8 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">IFSC Code (optional)</Label>
                <Input
                  placeholder="SBIN0001234"
                  value={bankForm.ifscCode}
                  onChange={(e) => setBankForm({ ...bankForm, ifscCode: e.target.value })}
                  className="h-8 text-xs font-mono"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Opening Balance (₹)</Label>
                <Input
                  type="number"
                  placeholder="0.00"
                  value={bankForm.openingBalance}
                  onChange={(e) => setBankForm({ ...bankForm, openingBalance: e.target.value })}
                  className="h-8 text-xs font-semibold"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Branch Name (optional)</Label>
              <Input
                placeholder="e.g. Main Market Branch"
                value={bankForm.branch}
                onChange={(e) => setBankForm({ ...bankForm, branch: e.target.value })}
                className="h-8 text-xs"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setAddBankOpen(false)} className="h-8 text-xs">
                Cancel
              </Button>
              <Button type="submit" size="sm" className="h-8 text-xs bg-amber-700 hover:bg-amber-800 text-white">
                Save Account
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL 4: RECORD BILL PAYMENT */}
      <Dialog open={!!recordBillPaymentModal} onOpenChange={(open) => !open && setRecordBillPaymentModal(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-lg">Record Bill Payment</DialogTitle>
            <DialogDescription className="text-xs">
              Add payment against {recordBillPaymentModal?.invoice?.number || recordBillPaymentModal?.purchase?.billNo}.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleRecordBillPayment} className="space-y-3.5">
            <div className="bg-muted/40 p-3 rounded-lg border border-border space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Party:</span>
                <span className="font-semibold text-foreground">
                  {recordBillPaymentModal?.invoice?.customerName || recordBillPaymentModal?.purchase?.supplierName}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Total Bill:</span>
                <span className="font-semibold text-foreground">
                  {inr(recordBillPaymentModal?.invoice?.total || recordBillPaymentModal?.purchase?.total || 0)}
                </span>
              </div>
              <div className="flex justify-between text-rose-700 font-bold border-t border-border pt-1">
                <span>Remaining Due:</span>
                <span>
                  {inr(
                    recordBillPaymentModal?.invoice?.balanceDue || recordBillPaymentModal?.purchase?.total || 0
                  )}
                </span>
              </div>
            </div>

            {/* Split Mode Checkbox (Only for invoices) */}
            {recordBillPaymentModal?.invoice && (
              <div className="flex items-center gap-2 p-2 bg-amber-50/70 rounded border border-amber-200">
                <input
                  type="checkbox"
                  id="splitPaymentCheckbox"
                  checked={billPaymentForm.splitMode}
                  onChange={(e) => setBillPaymentForm({ ...billPaymentForm, splitMode: e.target.checked })}
                  className="rounded text-amber-700 focus:ring-amber-500 h-4 w-4 cursor-pointer"
                />
                <label htmlFor="splitPaymentCheckbox" className="text-xs font-semibold cursor-pointer text-amber-950">
                  Split Payment (Cash + Online / Bank)
                </label>
              </div>
            )}

            {billPaymentForm.splitMode ? (
              <div className="space-y-2.5 p-3 rounded-lg border border-border bg-muted/20">
                <div className="space-y-1">
                  <Label className="text-xs">Cash Amount (₹)</Label>
                  <Input
                    type="number"
                    min="0"
                    placeholder="0.00"
                    value={billPaymentForm.cashAmount}
                    onChange={(e) => setBillPaymentForm({ ...billPaymentForm, cashAmount: e.target.value })}
                    className="h-8 text-xs font-semibold"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Online / Bank (₹)</Label>
                    <Input
                      type="number"
                      min="0"
                      placeholder="0.00"
                      value={billPaymentForm.onlineAmount}
                      onChange={(e) => setBillPaymentForm({ ...billPaymentForm, onlineAmount: e.target.value })}
                      className="h-8 text-xs font-semibold"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Online Mode</Label>
                    <select
                      value={billPaymentForm.onlineMode}
                      onChange={(e) => setBillPaymentForm({ ...billPaymentForm, onlineMode: e.target.value })}
                      className="w-full h-8 text-xs bg-background border border-border rounded px-2 focus:outline-none"
                    >
                      <option value="UPI">UPI / GPay / PhonePe</option>
                      <option value="Card">Card</option>
                      <option value="Bank">Bank Transfer</option>
                      <option value="EMI">EMI / Finance</option>
                    </select>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Payment Amount (₹)</Label>
                  <Input
                    type="number"
                    required
                    min="0"
                    placeholder="0.00"
                    value={billPaymentForm.amount}
                    onChange={(e) => setBillPaymentForm({ ...billPaymentForm, amount: e.target.value })}
                    className="h-8 text-xs font-semibold"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Payment Mode</Label>
                  <select
                    value={billPaymentForm.mode}
                    onChange={(e) => setBillPaymentForm({ ...billPaymentForm, mode: e.target.value })}
                    className="w-full h-8 text-xs bg-background border border-border rounded px-2 focus:outline-none"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI / GPay / PhonePe</option>
                    <option value="Card">Card</option>
                    <option value="Bank">Bank Transfer</option>
                    <option value="EMI">EMI / Finance</option>
                  </select>
                </div>
              </div>
            )}

            <div className="space-y-1">
              <Label className="text-xs">Payment Date</Label>
              <Input
                type="date"
                required
                value={billPaymentForm.date}
                onChange={(e) => setBillPaymentForm({ ...billPaymentForm, date: e.target.value })}
                className="h-8 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Note / Remarks (optional)</Label>
              <Input
                placeholder="e.g. Part payment received via PhonePe"
                value={billPaymentForm.note}
                onChange={(e) => setBillPaymentForm({ ...billPaymentForm, note: e.target.value })}
                className="h-8 text-xs"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRecordBillPaymentModal(null)}
                className="h-8 text-xs"
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" className="h-8 text-xs bg-amber-700 hover:bg-amber-800 text-white">
                Submit Payment
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL 5: VIEW INVOICE & PAYMENT HISTORY */}
      <Dialog open={!!viewingInvoice} onOpenChange={(open) => !open && setViewingInvoice(null)}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          {viewingInvoice && (
            <div className="space-y-4">
              <DialogHeader>
                <div className="flex items-center justify-between">
                  <DialogTitle className="font-display text-xl flex items-center gap-2">
                    Invoice #{viewingInvoice.number}
                    <Badge variant="outline" className="text-xs bg-amber-50 text-amber-800 border-amber-300">
                      {viewingInvoice.type || "Sales Invoice"}
                    </Badge>
                  </DialogTitle>
                  <Badge
                    variant="secondary"
                    className={`text-xs ${
                      (viewingInvoice.balanceDue || 0) <= 0
                        ? "bg-emerald-100 text-emerald-800"
                        : (viewingInvoice.amountPaid || 0) > 0
                        ? "bg-blue-100 text-blue-800"
                        : "bg-rose-100 text-rose-800"
                    }`}
                  >
                    {(viewingInvoice.balanceDue || 0) <= 0
                      ? "PAID"
                      : (viewingInvoice.amountPaid || 0) > 0
                      ? "PARTIALLY PAID"
                      : "UNPAID"}
                  </Badge>
                </div>
                <DialogDescription className="text-xs">
                  Issued on {formatDateUtil(viewingInvoice.createdAt)} for {viewingInvoice.customerName}
                </DialogDescription>
              </DialogHeader>

              {/* Customer & Billing Info */}
              <div className="grid grid-cols-2 gap-3 p-3 bg-muted/40 rounded-lg text-xs">
                <div>
                  <span className="text-muted-foreground block">Customer Name:</span>
                  <span className="font-semibold text-foreground">{viewingInvoice.customerName}</span>
                  {viewingInvoice.customerMobile && (
                    <span className="text-muted-foreground block">Phone: {viewingInvoice.customerMobile}</span>
                  )}
                  {viewingInvoice.customerAddress && (
                    <span className="text-muted-foreground block">Address: {viewingInvoice.customerAddress}</span>
                  )}
                </div>
                <div className="text-right">
                  <span className="text-muted-foreground block">Invoice Payment Mode:</span>
                  <span className="font-semibold text-foreground">{viewingInvoice.paymentMode || "Cash"}</span>
                  <span className="text-muted-foreground block mt-1">Invoice Date:</span>
                  <span className="font-semibold">{toYMD(viewingInvoice.createdAt)}</span>
                </div>
              </div>

              {/* Items List */}
              <div className="border rounded-md overflow-hidden">
                <div className="bg-muted/30 px-3 py-1.5 text-xs font-semibold border-b">Billed Items</div>
                <table className="w-full text-xs">
                  <thead className="bg-muted/10 text-muted-foreground border-b text-left">
                    <tr>
                      <th className="p-2">Item</th>
                      <th className="p-2">Purity</th>
                      <th className="p-2 text-right">Net Wt (g)</th>
                      <th className="p-2 text-right">Rate</th>
                      <th className="p-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {(viewingInvoice.items || []).map((it, idx) => {
                      const itemRate = it.rate || it.ratePerGram || 0;
                      const itemTotal =
                        it.total !== undefined
                          ? it.total
                          : (it.netWeight || it.grossWeight || 0) * itemRate +
                            (it.makingCharge || 0) +
                            (it.stoneCharge || 0);
                      return (
                        <tr key={idx}>
                          <td className="p-2 font-medium">{it.name}</td>
                          <td className="p-2">{it.purity || "—"}</td>
                          <td className="p-2 text-right">{it.netWeight || it.grossWeight || 0}g</td>
                          <td className="p-2 text-right">{inr(itemRate)}</td>
                          <td className="p-2 text-right font-medium">{inr(itemTotal)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Financial Totals */}
              <div className="bg-muted/30 p-3 rounded-lg border space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Subtotal:</span>
                  <span>{inr(viewingInvoice.subtotal || 0)}</span>
                </div>
                {(viewingInvoice.discount || 0) > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount:</span>
                    <span>-{inr(viewingInvoice.discount || 0)}</span>
                  </div>
                )}
                {(viewingInvoice.oldGoldAmount || 0) > 0 && (
                  <div className="flex justify-between text-amber-700">
                    <span>Old Gold Exchange:</span>
                    <span>-{inr(viewingInvoice.oldGoldAmount || 0)}</span>
                  </div>
                )}
                {((viewingInvoice.gstAmount || viewingInvoice.tax || 0) > 0) && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">GST (3%):</span>
                    <span>{inr(viewingInvoice.gstAmount || viewingInvoice.tax || 0)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-sm border-t pt-1">
                  <span>Grand Total:</span>
                  <span>{inr(viewingInvoice.total || 0)}</span>
                </div>
                <div className="flex justify-between text-emerald-700 font-semibold border-t pt-1">
                  <span>Total Amount Paid:</span>
                  <span>{inr(viewingInvoice.amountPaid || 0)}</span>
                </div>
                <div className="flex justify-between text-rose-700 font-bold">
                  <span>Balance Due:</span>
                  <span>{inr(viewingInvoice.balanceDue || 0)}</span>
                </div>
              </div>

              {/* Recorded Payment Breakdown (Daily Ledger Audit) */}
              <div className="border rounded-md overflow-hidden">
                <div className="bg-muted/30 px-3 py-1.5 text-xs font-semibold border-b flex justify-between items-center">
                  <span>Payments Breakdown ({viewingInvoice.payments?.length || 0})</span>
                  <span className="text-[11px] text-muted-foreground">Automatic Daily Ledger Entries</span>
                </div>
                {viewingInvoice.payments && viewingInvoice.payments.length > 0 ? (
                  <table className="w-full text-xs">
                    <thead className="bg-muted/10 text-muted-foreground border-b text-left">
                      <tr>
                        <th className="p-2">Date</th>
                        <th className="p-2">Payment Mode</th>
                        <th className="p-2">Description / Notes</th>
                        <th className="p-2 text-right">Amount Received</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {viewingInvoice.payments.map((p, idx) => (
                        <tr key={idx}>
                          <td className="p-2 whitespace-nowrap">{formatDateUtil(p.date)}</td>
                          <td className="p-2">
                            <Badge
                              variant="secondary"
                              className={`text-[10px] ${
                                p.mode === "Cash"
                                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                  : p.mode === "UPI"
                                  ? "bg-blue-50 text-blue-800 border-blue-200"
                                  : p.mode === "Card"
                                  ? "bg-indigo-50 text-indigo-800 border-indigo-200"
                                  : p.mode === "Bank"
                                  ? "bg-purple-50 text-purple-800 border-purple-200"
                                  : p.mode === "EMI"
                                  ? "bg-amber-50 text-amber-800 border-amber-200"
                                  : "bg-muted text-muted-foreground"
                              }`}
                            >
                              {p.mode}
                            </Badge>
                          </td>
                          <td className="p-2 text-muted-foreground">{p.note || "—"}</td>
                          <td className="p-2 text-right font-semibold text-emerald-700">{inr(p.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="p-4 text-center text-xs text-muted-foreground">
                    No payment breakdown recorded for this invoice yet.
                  </div>
                )}
              </div>

              <DialogFooter className="pt-2 flex justify-between sm:justify-between items-center">
                <div className="text-xs text-muted-foreground font-mono">
                  ID: {viewingInvoice.id || (viewingInvoice as any)._id}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setViewingInvoice(null)}
                  className="h-8 text-xs"
                >
                  Close
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* MODAL 6: QUICK OPENING BALANCES CONFIG */}
      <Dialog open={openingBalancesOpen} onOpenChange={setOpeningBalancesOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-lg">Initial Opening Balances</DialogTitle>
            <DialogDescription className="text-xs">
              Set starting cash in hand and online wallet balances for accurate running totals.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await updateSettingsMutation.mutateAsync({
                  cashOpeningBalance: parseFloat(settingsForm.cashOpeningBalance) || 0,
                  onlineOpeningBalance: parseFloat(settingsForm.onlineOpeningBalance) || 0,
                });
                toast.success("Opening balances updated successfully!");
                refetchSettings();
                setOpeningBalancesOpen(false);
              } catch (err: any) {
                toast.error(err.message || "Failed to update balances");
              }
            }}
            className="space-y-3.5"
          >
            <div className="space-y-1">
              <Label className="text-xs">Cash in Hand Opening Balance (₹)</Label>
              <Input
                type="number"
                placeholder="0.00"
                value={settingsForm.cashOpeningBalance}
                onChange={(e) => setSettingsForm({ ...settingsForm, cashOpeningBalance: e.target.value })}
                className="h-8 text-xs font-semibold"
              />
              <p className="text-[10px] text-muted-foreground">
                Starting physical cash in the shop safe or drawer.
              </p>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Online / UPI Opening Balance (₹)</Label>
              <Input
                type="number"
                placeholder="0.00"
                value={settingsForm.onlineOpeningBalance}
                onChange={(e) => setSettingsForm({ ...settingsForm, onlineOpeningBalance: e.target.value })}
                className="h-8 text-xs font-semibold"
              />
              <p className="text-[10px] text-muted-foreground">
                Starting merchant / digital account balance.
              </p>
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setOpeningBalancesOpen(false)}
                className="h-8 text-xs"
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" className="h-8 text-xs bg-amber-700 hover:bg-amber-800 text-white">
                Save Balances
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Layout>
  );
}

// Sub-component: Clean Transaction Table with Running Balance
function TransactionTable({
  entries,
  isLoading,
  showRunningBalance,
  onDeleteTxn,
  onViewInvoice,
  emptyTitle,
  emptyDescription,
  emptyIcon = "overview",
  onResetFilters,
  hasActiveFilters,
}: {
  entries: UnifiedLedgerEntry[];
  isLoading: boolean;
  showRunningBalance: "total" | "cash" | "online" | "bank";
  onDeleteTxn: (txn: UnifiedLedgerEntry) => void;
  onViewInvoice?: (invoice: Invoice) => void;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyIcon?: "overview" | "cash" | "online" | "bank" | "emi" | "bills";
  onResetFilters?: () => void;
  hasActiveFilters?: boolean;
}) {
  if (isLoading) {
    return (
      <div className="py-20 px-4 flex flex-col items-center justify-center text-center">
        <div className="w-12 h-12 rounded-xl bg-muted/60 border border-border flex items-center justify-center mb-3 text-muted-foreground animate-spin">
          <RefreshCw className="w-6 h-6 text-primary" />
        </div>
        <p className="text-xs sm:text-sm font-medium text-foreground">Loading financial ledger data...</p>
        <p className="text-xs text-muted-foreground mt-0.5">Calculating running balances and journal entries</p>
      </div>
    );
  }

  if (entries.length === 0) {
    return (
      <div className="py-16 sm:py-20 px-4 flex flex-col items-center justify-center text-center">
        <div className="w-14 h-14 rounded-2xl bg-muted/60 border border-border/80 flex items-center justify-center mb-3.5 shadow-2xs">
          {emptyIcon === "bank" ? (
            <Building2 className="w-7 h-7 text-purple-600" />
          ) : emptyIcon === "cash" ? (
            <Wallet className="w-7 h-7 text-emerald-600" />
          ) : emptyIcon === "online" ? (
            <QrCode className="w-7 h-7 text-blue-600" />
          ) : emptyIcon === "emi" ? (
            <CreditCard className="w-7 h-7 text-amber-600" />
          ) : emptyIcon === "bills" ? (
            <Receipt className="w-7 h-7 text-amber-700" />
          ) : (
            <BookOpen className="w-7 h-7 text-amber-700" />
          )}
        </div>
        <h3 className="text-base font-semibold font-display text-foreground tracking-tight">
          {emptyTitle || "No Transactions Recorded"}
        </h3>
        <p className="text-xs sm:text-sm text-muted-foreground max-w-md mt-1.5 leading-relaxed">
          {emptyDescription || "No transactions recorded for the selected criteria and date range."}
        </p>
        {hasActiveFilters && onResetFilters && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onResetFilters}
            className="mt-4 h-8 text-xs font-medium border-border/90 shadow-2xs gap-1.5"
          >
            Reset Filters
          </Button>
        )}
      </div>
    );
  }

  const getRunningBalanceValue = (e: UnifiedLedgerEntry) => {
    if (showRunningBalance === "cash") return e.runningCashBalance;
    if (showRunningBalance === "online") return e.runningOnlineBalance;
    if (showRunningBalance === "bank") return e.runningBankBalance;
    return e.runningBalance;
  };

  const getMethodBadgeClass = (category: string, method: string) => {
    if (method === "Cash" || category === "Cash") return "bg-emerald-50 text-emerald-800 border-emerald-200";
    if (method === "UPI" || method.includes("UPI") || method === "GPay" || method === "PhonePe" || method === "Paytm" || method === "QR") {
      return "bg-blue-50 text-blue-800 border-blue-200";
    }
    if (method === "Card") return "bg-indigo-50 text-indigo-800 border-indigo-200";
    if (method === "Bank" || category === "Bank") return "bg-purple-50 text-purple-800 border-purple-200";
    if (method === "EMI" || category === "EMI") return "bg-amber-50 text-amber-800 border-amber-200";
    if (method === "Advance" || category === "Advance") return "bg-cyan-50 text-cyan-800 border-cyan-200";
    return "bg-muted text-muted-foreground border-border";
  };

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-muted/20 border-b border-border text-xs text-muted-foreground text-left">
          <tr>
            <th className="py-2.5 px-4 font-medium">Date & Time</th>
            <th className="py-2.5 font-medium">Txn ID</th>
            <th className="py-2.5 font-medium">Invoice / Bill #</th>
            <th className="py-2.5 font-medium">Party / Source</th>
            <th className="py-2.5 font-medium">Description</th>
            <th className="py-2.5 font-medium">Method</th>
            <th className="py-2.5 text-right font-medium text-emerald-700">Money In (+)</th>
            <th className="py-2.5 text-right font-medium text-rose-700">Money Out (-)</th>
            <th className="py-2.5 px-4 text-right font-medium">Running Balance</th>
            <th className="py-2.5 px-3 text-center font-medium">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {entries.map((e) => {
            const bal = getRunningBalanceValue(e);
            const isInvoiceLinked = e.sourceModule === "Sales" && e.rawSource;
            return (
              <tr key={e.id} className="hover:bg-muted/30 transition-colors">
                <td className="py-3 px-4 text-xs text-muted-foreground whitespace-nowrap">
                  {formatDateUtil(e.time)}
                </td>
                <td className="py-3 font-mono text-[11px] font-semibold text-primary">{e.txnId}</td>
                <td className="py-3 font-mono text-xs whitespace-nowrap">
                  {e.invoiceNumber ? (
                    <button
                      type="button"
                      onClick={() => isInvoiceLinked && onViewInvoice?.(e.rawSource)}
                      className={`font-semibold flex items-center gap-1 ${
                        isInvoiceLinked
                          ? "text-amber-800 hover:text-amber-950 hover:underline cursor-pointer"
                          : "text-foreground"
                      }`}
                      title={isInvoiceLinked ? "Click to view full Invoice details & payments" : undefined}
                    >
                      {e.invoiceNumber}
                    </button>
                  ) : e.refNo ? (
                    <span className="text-muted-foreground text-[11px]">{e.refNo}</span>
                  ) : (
                    <span className="text-muted-foreground/50">—</span>
                  )}
                </td>
                <td className="py-3">
                  <div className="font-medium text-xs text-foreground">{e.partyName}</div>
                  <div className="text-[10px] text-muted-foreground">{e.category}</div>
                </td>
                <td className="py-3 max-w-xs truncate text-xs text-foreground" title={e.desc}>
                  {e.isInternalTransfer && (
                    <Badge variant="outline" className="text-[9px] mr-1 px-1 py-0 border-purple-300 text-purple-700">
                      Transfer
                    </Badge>
                  )}
                  {e.desc}
                </td>
                <td className="py-3 text-xs whitespace-nowrap">
                  <Badge
                    variant="outline"
                    className={`text-[10px] py-0 font-medium ${getMethodBadgeClass(e.methodCategory, e.specificMethod)}`}
                  >
                    {e.specificMethod}
                  </Badge>
                </td>
                <td className="py-3 text-right font-medium text-xs text-emerald-700">
                  {e.in > 0 ? inr(e.in) : "—"}
                </td>
                <td className="py-3 text-right font-medium text-xs text-rose-700">
                  {e.out > 0 ? inr(e.out) : "—"}
                </td>
                <td className="py-3 px-4 text-right font-semibold text-xs font-mono text-foreground">
                  {bal !== undefined ? inr(bal) : "—"}
                </td>
                <td className="py-3 px-3 text-center">
                  <div className="flex items-center justify-center gap-1">
                    {isInvoiceLinked && (
                      <button
                        type="button"
                        onClick={() => onViewInvoice?.(e.rawSource)}
                        title="View Invoice & Payments Breakdown"
                        className="text-amber-700 hover:text-amber-900 transition-colors p-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {e.isCustomTxn && (
                      <button
                        type="button"
                        onClick={() => onDeleteTxn(e)}
                        title="Delete Manual Transaction"
                        className="text-muted-foreground hover:text-rose-600 transition-colors p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {!isInvoiceLinked && !e.isCustomTxn && (
                      <span className="text-[10px] text-muted-foreground/60">—</span>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
