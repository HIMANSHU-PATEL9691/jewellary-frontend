import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, Printer, Receipt, Pencil, Search, Calendar, User, Package, X } from "lucide-react";
import {
  inr,
  calcItem,
  type Invoice,
  type InvoiceItem,
  useLocalState,
} from "@/lib/storage";
import { formatDate, useDebounce } from "@/lib/utils";
import { useApi, useApiMutation } from "@/hooks/useApi";
import { useQueryClient } from "@tanstack/react-query";


import { invoicesAPI, inventoryAPI, customerAPI, goldRatesAPI, ordersAPI, repairsAPI } from "@/lib/api";
import { toast } from "sonner";
import { PaymentQr } from "@/components/PaymentQr";
import { InvoiceTerms, ShopHeader } from "@/components/InvoiceBranding";
import { BillingReportPrintLayout } from "@/components/BillingReportPrintLayout";

export default function BillingPage() {

  const queryClient = useQueryClient();
  const [authUser] = useLocalState<any>("ajms.auth", null);
  const { data: invoices = [] } = useApi<Invoice[]>(["invoices"], () => invoicesAPI.getAll());
  const { data: rawProducts = [] } = useApi<any[]>(["inventory"], () => inventoryAPI.getAll());
  const { data: customers = [] } = useApi<any[]>(["customers"], () => customerAPI.getAll());
  const { data: ratesList = [] } = useApi<any[]>(["goldRates"], () => goldRatesAPI.getAll());
  const { data: orders = [] } = useApi<any[]>(["orders"], () => ordersAPI.getAll());
  const { data: repairs = [] } = useApi<any[]>(["repairs"], () => repairsAPI.getAll());
  const latestRates = ratesList[0];
  
  const createCustomerMutation = useApiMutation((data: any) => customerAPI.create(data), ["customers"]);
  const createMutation = useApiMutation((data: any) => invoicesAPI.create(data), ["invoices", "inventory"]);
  const deleteMutation = useApiMutation((id: string) => invoicesAPI.delete(id), ["invoices", "inventory"]);
  const updateMutation = useApiMutation((data: { id: string; body: any }) => invoicesAPI.update(data.id, data.body), ["invoices", "inventory"]);

  // NOTE: date update from table was removed because it was not reliably working.
  // Backend endpoint exists: PUT /api/invoices/:id/date
  // If needed later, re-add with correct mutation options.
  const updateInvoiceDateMutation = useApiMutation(
    (data: { id: string; createdAt: string }) => invoicesAPI.updateDate(data.id, data.createdAt),
    ["invoices"]
  );

  const updateOrderMutation = useApiMutation((data: { id: string; body: any }) => ordersAPI.update(data.id, data.body), ["orders"]);
  const updateRepairMutation = useApiMutation((data: { id: string; body: any }) => repairsAPI.update(data.id, data.body), ["repairs"]);


  const [viewing, setViewing] = useState<Invoice | null>(null);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [dateEditOpen, setDateEditOpen] = useState(false);
  const [dateEditingId, setDateEditingId] = useState<string | null>(null);
  const [dateEditingValue, setDateEditingValue] = useState(new Date().toISOString().slice(0, 10));


  const [type, setType] = useState<"GST" | "NON-GST">("GST");
  const [customerId, setCustomerId] = useState<string>("");
  const [searchCust, setSearchCust] = useState("");
  const [showCustDropdown, setShowCustDropdown] = useState(false);
  const [custHighlightIndex, setCustHighlightIndex] = useState(-1);
  const debouncedSearchCust = useDebounce(searchCust, 300);
  const [searchProd, setSearchProd] = useState("");
  const [showProdDropdown, setShowProdDropdown] = useState(false);
  const [prodHighlightIndex, setProdHighlightIndex] = useState(-1);
  const debouncedSearchProd = useDebounce(searchProd, 300);
  const [items, setItems] = useState<InvoiceItem[]>([]);
  const [discount, setDiscount] = useState<number | "">("");
  const [oldGoldAmount, setOldGoldAmount] = useState<number | "">("");
  const [cashAmount, setCashAmount] = useState<number | "">("");
  const [onlineAmount, setOnlineAmount] = useState<number | "">("");
  const [onlineMode, setOnlineMode] = useState<"UPI" | "Card" | "Bank" | "EMI">("UPI");
  const [isMultiMode, setIsMultiMode] = useState<boolean>(false);
  const [multiPayments, setMultiPayments] = useState<{ UPI: number | ""; Card: number | ""; Bank: number | ""; EMI: number | "" }>({
    UPI: "",
    Card: "",
    Bank: "",
    EMI: "",
  });
  const [customerSignature, setCustomerSignature] = useState<string>("");
  const [authorizedSignatory, setAuthorizedSignatory] = useState<string>("");
  const [pages, setPages] = useState<Record<number, number>>({});
  const [linkedOrderId, setLinkedOrderId] = useState<string>("");
  const [nonGstFilter, setNonGstFilter] = useState<"All" | "INV" | "MAN">("All");
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearchQuery = useDebounce(searchQuery, 300);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [startDateFocused, setStartDateFocused] = useState(false);
  const [endDateFocused, setEndDateFocused] = useState(false);
  const [newCust, setNewCust] = useState({ name: "", phone: "", phone2: "", address: "" });
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  
  const [openCustomItemDialog, setOpenCustomItemDialog] = useState(false);
  const [customItemSearch, setCustomItemSearch] = useState("");
  const debouncedCustomItemSearch = useDebounce(customItemSearch, 300);

  const isOperator = authUser?.role === 'operator';
  const isGst = type === "GST";

  const products = useMemo(() => {
    const baseFilter = rawProducts.filter((p: any) => 
        !p.loanNo && 
        !p.loanAmount && 
        !p.orderNo && 
        !p.ticketNo && 
        !p.billNo && 
        !p.customerName &&
        (p.category || "").toLowerCase().trim() !== "girvi" &&
        !String(p.name || "").toLowerCase().includes("girvi") &&
        !String(p.note || "").toLowerCase().includes("girvi")
    );
    if (isGst) {
      return baseFilter.filter(p => p.type === "GST");
    }
    return baseFilter.filter(p => p.type !== "GST");
  }, [rawProducts, isGst]);

  const addProduct = (pid: string) => {
    const p = products.find((x) => (x.id || x._id) === pid);
    if (!p) return;

    if (p.stock <= 0) {
      toast.error(`Cannot add "${p.name}". It is currently out of stock.`);
      return;
    }

    let currentRate = p.ratePerGram;
    if (latestRates && p.category !== "Diamond" && p.category !== "Other") {
      const purityUpper = (p.purity || "").toUpperCase();
      if (purityUpper.includes("24K") && latestRates.gold24) currentRate = latestRates.gold24;
      else if (purityUpper.includes("22K") && latestRates.gold22) currentRate = latestRates.gold22;
      else if (purityUpper.includes("18K") && latestRates.gold18) currentRate = latestRates.gold18;
      else if ((p.category === "Silver" || purityUpper.includes("SILVER") || purityUpper.includes("925")) && latestRates.silver) currentRate = latestRates.silver;
    }

    let itemName = p.name;
    if (p.huid) {
      itemName += ` (HUID: ${p.huid})`;
    } else if (p.barcode && !p.barcode.startsWith("AJ-") && !p.barcode.startsWith("CAT-")) {
      itemName += ` (BC: ${p.barcode})`;
    }

    setItems((prev) => [
      ...prev,
      {
        productId: (p._id || p.id).toString(),
        name: itemName,
        hsnCode: p.hsnCode,
        purity: p.purity,
        netWeight: 0,
        grossWeight: 0,
        stoneWeight: 0,
        ratePerGram: 0,
        makingCharge: 0,
        makingChargePct: 0,
        stoneCharge: 0,
        gstPct: p.gstPct,
        qty: 1,
      } as any,
    ]);
  };

  const addCustomItem = () => {
    setCustomItemSearch("");
    setOpenCustomItemDialog(true);
  };

  const addCustomItemFromDialog = (product?: any) => {
    if (product) {
      addProduct(product._id || product.id);
    } else {
      setItems((prev) => [
        ...prev,
        {
          productId: "manual-" + Date.now(),
          name: "",
          purity: "",
          netWeight: 0,
          grossWeight: 0,
          stoneWeight: 0,
          ratePerGram: 0,
          makingCharge: 0,
          makingChargePct: 0,
          stoneCharge: 0,
          gstPct: type === "GST" ? 3 : 0,
          qty: 1,
        } as any,
      ]);
    }
    setOpenCustomItemDialog(false);
    setCustomItemSearch("");
  };

  const updateItem = (idx: number, patch: Partial<InvoiceItem>) => {
    setItems((prev) => {
      const updated = [...prev];
      const item = updated[idx];
      if (!item) return prev;

      if (patch.name !== undefined && item.productId.startsWith("manual-")) {
        const nameToSearch = patch.name.toLowerCase().trim();
        if (nameToSearch !== "") {
          const matchedProduct = products.find(
            (p) =>
              (p.name || "").toLowerCase() === nameToSearch ||
              (p.barcode || "").toLowerCase() === nameToSearch ||
              (p.huid || "").toLowerCase() === nameToSearch
          );

          if (matchedProduct) {
            let currentRate = matchedProduct.ratePerGram;
            if (latestRates && matchedProduct.category !== "Diamond" && matchedProduct.category !== "Other") {
              const purityUpper = (matchedProduct.purity || "").toUpperCase();
              if (purityUpper.includes("24K") && latestRates.gold24) currentRate = latestRates.gold24;
              else if (purityUpper.includes("22K") && latestRates.gold22) currentRate = latestRates.gold22;
              else if (purityUpper.includes("18K") && latestRates.gold18) currentRate = latestRates.gold18;
              else if ((matchedProduct.category === "Silver" || purityUpper.includes("SILVER") || purityUpper.includes("925")) && latestRates.silver) currentRate = latestRates.silver;
            }

            updated[idx] = {
              ...item,
              ...patch,
              hsnCode: matchedProduct.hsnCode,
              purity: matchedProduct.purity,
              netWeight: 0,
              grossWeight: 0,
              stoneWeight: 0,
              ratePerGram: 0,
              makingCharge: 0,
              makingChargePct: 0,
              gstPct: matchedProduct.gstPct,
            };
            return updated;
          }
        }
      }

      updated[idx] = { ...item, ...patch };
      return updated;
    });
  };

  const removeItem = (idx: number) =>
    setItems((prev) => prev.filter((_, i) => i !== idx));

  const totals = useMemo(() => {
    let subtotal = 0;
    let gst = 0;

    items.forEach((it) => {
      const c = calcItem(it, isGst);
      subtotal += c.line;
      gst += c.gst;
    });

    const preRound = subtotal + gst - (Number(discount) || 0) - (Number(oldGoldAmount) || 0);
    const gTotal = Math.round(preRound);
    const roundOff = Math.round((gTotal - preRound) * 100) / 100;

    const cgst = gst / 2;
    const sgst = gst / 2;

    return { subtotal, gst, cgst, sgst, preRound, roundOff, gTotal };
  }, [items, discount, oldGoldAmount, isGst]);

  const selectedCust = useMemo(() => customers.find((c) => (c._id || c.id) === customerId), [customers, customerId]);
  const customerOrdersAndRepairs = useMemo(() => {
    if (!selectedCust) return [];
    const o = orders.filter(o => 
      (o.customerMobile === selectedCust.mobile || (selectedCust.phone && o.customerMobile === selectedCust.phone)) && 
      o.status !== "Delivered" && 
      o.status !== "Cancelled"
    ).map(o => ({ type: 'order', id: `order_${o._id || o.id}`, originalId: o._id || o.id, desc: `${o.orderNo} - ${o.itemDescription}`, advance: o.advancePaid || 0, item: o }));

    const r = repairs.filter(r => 
      (r.customerMobile === selectedCust.mobile || (selectedCust.phone && r.customerMobile === selectedCust.phone)) && 
      r.status !== "Delivered"
    ).map(r => ({ type: 'repair', id: `repair_${r._id || r.id}`, originalId: r._id || r.id, desc: `${r.ticketNo} - ${r.itemDescription}`, advance: r.advance || 0, item: r }));

    return [...o, ...r];
  }, [orders, repairs, selectedCust]);

  const reset = () => {
    setEditingId(null);
    setItems([]);
    setDiscount("");
    setOldGoldAmount("");
    setCustomerId("");
    setCashAmount("");
    setOnlineAmount("");
    setOnlineMode("UPI");
    setIsMultiMode(false);
    setMultiPayments({ UPI: "", Card: "", Bank: "", EMI: "" });
    setCustomerSignature("");
    setAuthorizedSignatory("");
    setLinkedOrderId("");
    setSearchCust("");
    setSearchProd("");
    setCustomItemSearch("");
    setInvoiceDate(new Date().toISOString().slice(0, 10));
    setOpenCustomItemDialog(false);
    setNewCust({ name: "", phone: "", phone2: "", address: "" });
  };

  useEffect(() => {
    if (isOperator) {
      setType("GST");
    } else {
      setType("NON-GST");
    }
  }, [isOperator]);

  const editInvoice = (inv: any) => {
    setEditingId(inv._id || inv.id);
    setType(inv.type);
    setCustomerId(inv.customerId);
    setInvoiceDate(new Date(inv.createdAt).toISOString().slice(0, 10));
    setSearchCust(inv.customerName || "");
    const parsedItems = (inv.items || []).map((it: any) => {
      let pid = it.productId;
      let gw = it.netWeight;
      let sw = 0;
      if (pid && typeof pid === "string" && pid.includes("__GW_")) {
        const parts = pid.split("__GW_");
        pid = parts[0];
        const subParts = parts[1].split("__SW_");
        gw = Number(subParts[0]);
        sw = Number(subParts[1]);
      }
      return { ...it, productId: pid, grossWeight: gw, stoneWeight: sw };
    });
    setItems(parsedItems);
    setDiscount(inv.discount || "");
    setOldGoldAmount(inv.oldGoldAmount || "");
    
    let cAmt = 0;
    let oAmt = 0;
    let oMode = "UPI";
    const multi = { UPI: "" as number | "", Card: "" as number | "", Bank: "" as number | "", EMI: "" as number | "" };
    let distinctOnlineModes = 0;

    if (inv.payments && inv.payments.length > 0) {
      inv.payments.forEach((p: any) => {
        if (p.mode === "Cash") {
          cAmt += p.amount;
        } else if (p.mode === "Advance" || p.mode === "Order Advance") {
          // Do not bleed advance amounts into general online amount inputs
        } else {
          oAmt += p.amount;
          oMode = p.mode;
          if (p.mode in multi) {
            multi[p.mode as keyof typeof multi] = (Number(multi[p.mode as keyof typeof multi]) || 0) + p.amount;
            distinctOnlineModes++;
          }
        }
      });
    } else {
      const paid = inv.amountPaid !== undefined ? inv.amountPaid : inv.total;
      if (inv.paymentMode === "Cash") { cAmt = paid; }
      else { oAmt = paid; oMode = inv.paymentMode || "UPI"; }
    }
    
    if (cAmt === 0 && oAmt === 0) {
      setCashAmount(0);
      setOnlineAmount("");
    } else {
      setCashAmount(cAmt > 0 ? cAmt : "");
      setOnlineAmount(oAmt > 0 ? oAmt : "");
    }
    setOnlineMode((["UPI", "Card", "Bank", "EMI"].includes(oMode) ? oMode : "UPI") as any);
    if (distinctOnlineModes > 1) {
      setIsMultiMode(true);
      setMultiPayments(multi);
    } else {
      setIsMultiMode(false);
      setMultiPayments({ UPI: "", Card: "", Bank: "", EMI: "" });
    }
    
    setCustomerSignature(inv.customerSignature || "");
    setAuthorizedSignatory(inv.authorizedSignatory || "");
    setLinkedOrderId(inv.linkedOrderId || "");
    setOpen(true);
  };

  const save = async () => {
    if (items.length === 0 || !customerId) {
      toast.error("Please select a customer and add at least one item.");
      return;
    }

    let finalCustomerId = customerId;
    let custName = "";
    let custMobile = "";
    let custAddress = "";

    if (customerId === "NEW") {
      if (!newCust.name) {
        toast.error("Customer name is required for a new customer.");
        return;
      }
      if (!newCust.address) {
        toast.error("Customer address is required for a new customer.");
        return;
      }
      try {
        const created = await createCustomerMutation.mutateAsync(newCust);
        finalCustomerId = created._id || created.id;
        custName = created.name;
        custMobile = created.phone || created.mobile || "";
        custAddress = created.address || "";
      } catch (e) {
        toast.error("Failed to create new customer");
        return;
      }
    } else {
      const cust = customers.find((c) => (c._id || c.id) === finalCustomerId);
      if (!cust) {
        toast.error("Selected customer not found.");
        return;
      }
      custName = cust.name;
      custMobile = cust.mobile || cust.phone || "";
      custAddress = cust.address || "";
    }

    const existingInv = editingId ? invoices.find(i => (i._id || i.id) === editingId) : null;

    const newInvoiceDate = invoiceDate ? new Date(invoiceDate).toISOString() : new Date().toISOString();

    const cAmt = Number(cashAmount) || 0;
    const oAmt = Number(onlineAmount) || 0;
    const linkedOrder = orders.find(o => (o._id || o.id) === linkedOrderId || `order_${o._id || o.id}` === linkedOrderId);
    const linkedRepair = repairs.find(r => `repair_${r._id || r.id}` === linkedOrderId);
    const orderAdvanceAmount = linkedOrder ? (linkedOrder.advancePaid || 0) : linkedRepair ? (linkedRepair.advance || 0) : 0;
    const advanceNote = linkedOrder ? `Order ${linkedOrder.orderNo} Advance` : linkedRepair ? `Repair ${linkedRepair.ticketNo} Advance` : "Advance";

    const initialPayment: any[] = [];
    if (orderAdvanceAmount > 0) {
      initialPayment.push({ date: newInvoiceDate, amount: orderAdvanceAmount, mode: "Advance", note: advanceNote });
    }
    if (cAmt > 0) {
      initialPayment.push({ date: newInvoiceDate, amount: cAmt, mode: "Cash", note: "Initial Cash Payment" });
    }

    let totalOnlinePaid = 0;
    const activeModes: string[] = [];
    if (cAmt > 0) activeModes.push("Cash");

    if (isMultiMode) {
      (["UPI", "Card", "Bank", "EMI"] as const).forEach((m) => {
        const amt = Number(multiPayments[m]) || 0;
        if (amt > 0) {
          totalOnlinePaid += amt;
          activeModes.push(m);
          initialPayment.push({ date: newInvoiceDate, amount: amt, mode: m, note: `Initial ${m} Payment` });
        }
      });
    } else {
      if (oAmt > 0) {
        totalOnlinePaid = oAmt;
        activeModes.push(onlineMode);
        initialPayment.push({ date: newInvoiceDate, amount: oAmt, mode: onlineMode, note: `Initial ${onlineMode} Payment` });
      }
    }

    let finalPaymentMode: "Cash" | "UPI" | "Card" | "Bank" | "EMI" | "Split" | "Advance" = "Cash";
    if (activeModes.length > 1) {
      finalPaymentMode = "Split";
    } else if (activeModes.length === 1) {
      finalPaymentMode = activeModes[0] as any;
    } else if (orderAdvanceAmount > 0) {
      finalPaymentMode = "Advance";
    } else {
      finalPaymentMode = "Cash";
    }

    const safeActualPaid = cAmt + totalOnlinePaid + orderAdvanceAmount;
    const balanceDue = Math.max(0, totals.gTotal - safeActualPaid);

    const cleanItems = items.map((it: any) => {
      const { _id, id, grossWeight, stoneWeight, hsnCode, ...rest } = it;
      const gw = grossWeight !== undefined ? grossWeight : rest.netWeight;
      const sw = stoneWeight || 0;
      return {
        ...rest,
        hsnCode,
        grossWeight: gw,
        stoneWeight: sw,
        productId: `${rest.productId}__GW_${gw}__SW_${sw}`
      };
    });

    let cleanPayments = initialPayment;
    const oldPaid = existingInv?.amountPaid || 0;
    if (existingInv) {
      if (safeActualPaid === oldPaid) {
        cleanPayments = (existingInv.payments || []).map(p => ({ ...p, date: p.date || newInvoiceDate }));
      } else if (Array.isArray(existingInv.payments) && existingInv.payments.length > 0) {
        const oldFirstDate = newInvoiceDate;
        initialPayment.forEach(p => p.date = oldFirstDate);
        cleanPayments = initialPayment;
      }
    }

    let newNumber = existingInv ? existingInv.number : "";
    if (!newNumber) { // This will be true for new invoices
      const prefix = type === "GST" ? "GST-" : "INV-";
      // Find the highest number for the given prefix and increment it
      const relevantInvoices = invoices.filter(i => i.number?.startsWith(prefix));
      const maxNum = relevantInvoices.reduce((max, i) => Math.max(max, parseInt(i.number.split('-')[1]) || 0), 0);
      newNumber = prefix + (maxNum + 1).toString().padStart(4, "0");
    }

    const inv: any = {
      number: newNumber,
      type,
      customerId: finalCustomerId,
      customerName: custName,
      customerMobile: custMobile,
      customerAddress: custAddress,
      items: cleanItems,
      discount: Number(discount) || 0,
      oldGoldAmount: Number(oldGoldAmount) || 0,
      paymentMode: finalPaymentMode,
      subtotal: totals.subtotal,
      gstAmount: totals.gst,
      total: totals.gTotal,
      amountPaid: safeActualPaid,
      balanceDue,
      payments: cleanPayments,
      customerSignature,
      createdAt: newInvoiceDate,
      authorizedSignatory,
      linkedOrderId: linkedOrderId || undefined,
    };

    try {
      if (editingId) {
        await updateMutation.mutateAsync({ id: editingId, body: inv });
        toast.success("Invoice updated successfully");
      } else {
        const saved = await createMutation.mutateAsync(inv);
        
        if (linkedOrderId) {
          if (linkedOrder) {
            await updateOrderMutation.mutateAsync({
              id: linkedOrder._id || linkedOrder.id,
              body: { ...linkedOrder, status: "Delivered" }
            });
          } else if (linkedRepair) {
            await updateRepairMutation.mutateAsync({
              id: linkedRepair._id || linkedRepair.id,
              body: { ...linkedRepair, status: "Delivered" }
            });
          }
        }
        
        setViewing(saved);
        toast.success("Invoice generated successfully");
      }
      reset();
      setOpen(false);
    } catch (e) {
      toast.error("Failed to save invoice");
    }
  };

  // Global Keyboard Shortcuts (F2 = New Invoice, F8 / Ctrl+S = Save Invoice)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F2" || (e.altKey && e.key.toLowerCase() === "n")) {
        e.preventDefault();
        reset();
        setOpen(true);
      }
      if ((e.ctrlKey && e.key.toLowerCase() === "s") || e.key === "F8") {
        if (open) {
          e.preventDefault();
          save();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, save, reset]);

  const removeInvoice = async (invoice: Invoice) => {
    if (window.confirm(`Are you sure you want to delete Invoice ${invoice.number}? This will also add the sold items back to your inventory.`)) {
      try {        
        await deleteMutation.mutateAsync(invoice._id || invoice.id || "");
        toast.success("Invoice deleted and stock restored.");
      } catch (e) { toast.error("Failed to delete invoice."); }
    }
  };

  const today = new Date().toDateString();
  const roleInvoices = invoices.filter(i => i.type === type);
  const todayInvoices = roleInvoices.filter(i => new Date(i.createdAt).toDateString() === today);
  const todayRevenue = todayInvoices.reduce((s, i) => s + i.total, 0);

  const openDateEditor = (inv: any) => {
    const id = inv._id || inv.id;
    if (!id) {
      return;
    }
    setDateEditingId(id);
    setDateEditingValue(new Date(inv.createdAt).toISOString().slice(0, 10));
    setDateEditOpen(true);
  };

  const saveInvoiceDate = async () => {
    if (!dateEditingId) {
      return;
    }

    // invoiceDate input uses YYYY-MM-DD; backend expects any parsable date
    // To avoid timezone issues, create date in UTC from YYYY-MM-DD parts
    const [year, month, day] = dateEditingValue.split('-').map(Number);
    const parsed = new Date(Date.UTC(year, month - 1, day));

    if (Number.isNaN(parsed.getTime())) {
      toast.error("Invalid invoice date");
      return;
    }
    
    try {
      await updateInvoiceDateMutation.mutateAsync({
        id: dateEditingId,
        createdAt: parsed.toISOString(),
      });

      // Optimistically update the local cache for an immediate UI update
      queryClient.setQueryData(['invoices'], (oldData: Invoice[] | undefined) => {
        if (!oldData) return [];
        return oldData.map(invoice => 
          (invoice._id || invoice.id) === dateEditingId 
            ? { ...invoice, createdAt: parsed.toISOString() } 
            : invoice
        );
      });

      // Invalidate to ensure data consistency in the background without blocking UI
      queryClient.invalidateQueries({ queryKey: ["invoices"] });

      toast.success("Invoice date updated");
      setDateEditOpen(false);
      setDateEditingId(null);
    } catch (e: any) {
      toast.error(e?.message || "Failed to update invoice date");
    }
  };







  const gstInvoices = useMemo(() => {
    let list = invoices.filter((i) => i.type === "GST");
    if (debouncedSearchQuery) {
      const q = debouncedSearchQuery.toLowerCase().trim();
      list = list.filter((i) => (i.number || "").toLowerCase().includes(q) || (i.customerName || "").toLowerCase().includes(q) || (i.customerMobile || "").includes(q) || (i.customerAddress || "").toLowerCase().includes(q));
    }
    if (startDate && endDate) {
      list = list.filter(i => {
        if (!i.createdAt) return false;
        const invoiceDate = i.createdAt.slice(0, 10);
        return invoiceDate >= startDate && invoiceDate <= endDate;
      });
    }
    return list.sort((a, b) => {
      // A temporary numeric ID means it's a new item, so it should be on top.
      const isANew = a._id && /^\d+$/.test(a._id);
      const isBNew = b._id && /^\d+$/.test(b._id);
      if (isANew && !isBNew) return -1;
      if (!isANew && isBNew) return 1;
      return (b.number || "").localeCompare(a.number || "");
    });
  }, [invoices, debouncedSearchQuery, startDate, endDate]);

  const nonGstInvoices = useMemo(() => {
    let list = invoices.filter((i) => i.type === "NON-GST");
    if (debouncedSearchQuery) {
      const q = debouncedSearchQuery.toLowerCase().trim();
      list = list.filter((i) => (i.number || "").toLowerCase().includes(q) || (i.customerName || "").toLowerCase().includes(q) || (i.customerMobile || "").includes(q) || (i.customerAddress || "").toLowerCase().includes(q));
    }
    if (startDate && endDate) {
      list = list.filter(i => {
        if (!i.createdAt) return false;
        const invoiceDate = i.createdAt.slice(0, 10);
        return invoiceDate >= startDate && invoiceDate <= endDate;
      });
    }
    if (nonGstFilter === "INV") {
      list = list.filter((i) => !i.number?.startsWith("MAN-"));
    }
    if (nonGstFilter === "MAN") {
      list = list.filter((i) => i.number?.startsWith("MAN-"));
    }
    return list.sort((a, b) => {
      // A temporary numeric ID means it's a new item, so it should be on top.
      const isANew = a._id && /^\d+$/.test(a._id);
      const isBNew = b._id && /^\d+$/.test(b._id);
      if (isANew && !isBNew) return -1;
      if (!isANew && isBNew) return 1;
      return (b.number || "").localeCompare(a.number || "");});
  }, [invoices, debouncedSearchQuery, startDate, endDate, nonGstFilter]);

  return (
    <Layout>
      <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 print:hidden">
        <div>
          <h1 className="text-4xl">Billing & Invoices</h1>
          <p className="text-muted-foreground mt-1">Manage sales invoices and point-of-sale.</p>
        </div>
        <div className="flex flex-col items-start sm:items-end gap-2 w-full sm:w-auto">
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <Button
              variant="outline"
              size="lg"
              className="w-full sm:w-auto shadow-xs gap-2 border-border"
              onClick={() => window.print()}
              title="Print Billing / Invoice History Report"
            >
              <Printer className="w-4 h-4 text-muted-foreground" />
              Print Report
            </Button>
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button size="lg" className="w-full sm:w-auto shadow-md" onClick={() => reset()}>
                  <Plus className="w-4 h-4 mr-2" /> New Invoice <span className="ml-2 text-xs opacity-80 font-mono">(F2)</span>
                </Button>
              </DialogTrigger>
            <DialogContent className="max-w-[95vw] lg:max-w-5xl max-h-[90vh] overflow-y-auto print:hidden" aria-describedby={undefined} onInteractOutside={(e) => e.preventDefault()}>
              <DialogHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-3">
                <DialogTitle className="text-2xl font-display">{editingId ? "Edit Invoice" : "Create Invoice"}</DialogTitle>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-muted-foreground bg-muted/60 px-2.5 py-1 rounded-md border">
                  <span className="text-primary font-semibold">⚡ Key Shortcuts:</span>
                  <span className="font-mono bg-background px-1.5 py-0.5 rounded border">F2 / Alt+N: New</span>
                  <span className="font-mono bg-background px-1.5 py-0.5 rounded border">↑ ↓ ← →: Arrow Navigate</span>
                  <span className="font-mono bg-background px-1.5 py-0.5 rounded border">Enter: Select</span>
                  <span className="font-mono bg-background px-1.5 py-0.5 rounded border">F8 / Ctrl+S: Save</span>
                </div>
              </DialogHeader>
            <form className="space-y-6 mt-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
              
              {/* 1. Invoice Details */}
              <div className="p-5 border rounded-lg bg-muted/10 space-y-4">
                <h3 className="font-semibold text-primary flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs">1</span>
                  Invoice Details
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-foreground">Search Customer</Label>
                    <div className="relative">
                      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                      <Input
                        className="pl-9 pr-8 bg-background shadow-sm h-10 focus-visible:ring-primary"
                        placeholder="Search name, mobile, address..."
                        value={searchCust}
                        onChange={(e) => {
                          const v = e.target.value;
                          setSearchCust(v);
                          setShowCustDropdown(true);
                          setCustHighlightIndex(-1);

                          if (v.trim() !== "") {
                            const query = v.toLowerCase().trim();
                            const match = customers.find(
                              (c) =>
                                c.name.toLowerCase().includes(query) ||
                                (c.mobile || c.phone || "").includes(query) ||
                                (c.address || "").toLowerCase().includes(query)
                            );
                            if (match) {
                              setCustomerId(match._id || match.id);
                              if (match._id !== customerId && match.id !== customerId) setLinkedOrderId("");
                            }
                          }
                        }}
                        onFocus={() => setShowCustDropdown(true)}
                        onKeyDown={(e) => {
                          const query = searchCust.toLowerCase().trim();
                          const matches = customers.filter(
                            (c) =>
                              c.name.toLowerCase().includes(query) ||
                              (c.mobile || c.phone || "").includes(query) ||
                              (c.address || "").toLowerCase().includes(query)
                          );

                          if (e.key === "ArrowDown") {
                            e.preventDefault();
                            if (!showCustDropdown) setShowCustDropdown(true);
                            if (matches.length > 0) {
                              setCustHighlightIndex((prev) => (prev < matches.length - 1 ? prev + 1 : 0));
                            }
                          } else if (e.key === "ArrowUp") {
                            e.preventDefault();
                            if (!showCustDropdown) setShowCustDropdown(true);
                            if (matches.length > 0) {
                              setCustHighlightIndex((prev) => (prev > 0 ? prev - 1 : matches.length - 1));
                            }
                          } else if (e.key === "Enter") {
                            e.preventDefault();
                            if (showCustDropdown && custHighlightIndex >= 0 && custHighlightIndex < matches.length) {
                              const sel = matches[custHighlightIndex];
                              setCustomerId(sel._id || sel.id);
                              if (sel._id !== customerId && sel.id !== customerId) setLinkedOrderId("");
                              setSearchCust(sel.name);
                              setShowCustDropdown(false);
                              setCustHighlightIndex(-1);
                            } else if (searchCust.trim() !== "") {
                              const match = matches[0];
                              if (match) {
                                setCustomerId(match._id || match.id);
                                if (match._id !== customerId && match.id !== customerId) setLinkedOrderId("");
                                setSearchCust(match.name);
                                setShowCustDropdown(false);
                                setCustHighlightIndex(-1);
                              }
                            }
                          } else if (e.key === "Escape") {
                            setShowCustDropdown(false);
                            setCustHighlightIndex(-1);
                          }
                        }}
                      />
                      {searchCust && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchCust("");
                            setShowCustDropdown(false);
                            setCustHighlightIndex(-1);
                          }}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {/* Live Customer Suggestions Dropdown */}
                      {showCustDropdown && searchCust.trim() !== "" && (
                        <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-popover border border-border rounded-lg shadow-xl overflow-hidden max-h-60 overflow-y-auto">
                          {(() => {
                            const query = searchCust.toLowerCase().trim();
                            const matches = customers.filter(
                              (c) =>
                                c.name.toLowerCase().includes(query) ||
                                (c.mobile || c.phone || "").includes(query) ||
                                (c.address || "").toLowerCase().includes(query)
                            );
                            if (matches.length === 0) {
                              return (
                                <div className="p-3 text-xs text-muted-foreground text-center">
                                  No matching customers found
                                </div>
                              );
                            }
                            return matches.map((c, idx) => {
                              const isHighlighted = idx === custHighlightIndex;
                              return (
                                <button
                                  key={c._id || c.id}
                                  type="button"
                                  onClick={() => {
                                    setCustomerId(c._id || c.id);
                                    if (c._id !== customerId && c.id !== customerId) setLinkedOrderId("");
                                    setSearchCust(c.name);
                                    setShowCustDropdown(false);
                                    setCustHighlightIndex(-1);
                                  }}
                                  className={`w-full text-left px-3.5 py-2.5 text-xs flex items-center justify-between transition-colors border-b last:border-b-0 ${
                                    isHighlighted ? "bg-primary/15 text-primary font-bold border-l-4 border-primary" : "hover:bg-accent text-foreground"
                                  }`}
                                >
                                  <div className="truncate">
                                    <span className="font-semibold">{c.name}</span>
                                    <span className="text-muted-foreground ml-2">
                                      · {c.mobile || c.phone || "No phone"}
                                    </span>
                                  </div>
                                  {c.address && (
                                    <span className="text-[11px] text-muted-foreground ml-2 truncate max-w-[120px]">
                                      {c.address}
                                    </span>
                                  )}
                                </button>
                              );
                            });
                          })()}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="space-y-3 md:col-span-2">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-medium text-foreground">Customer</Label>
                        <Select value={customerId} onValueChange={(val) => {
                          setCustomerId(val);
                          setLinkedOrderId("");
                        }}>
                          <SelectTrigger className="bg-background shadow-sm h-10">
                            <div className="flex items-center gap-2 truncate">
                              <User className="w-4 h-4 text-muted-foreground shrink-0" />
                              <SelectValue placeholder="Select customer" />
                            </div>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="NEW" className="font-semibold text-primary">+ Create New Customer</SelectItem>
                            {customers
                              .filter(
                                (c) =>
                                  c.name.toLowerCase().includes(debouncedSearchCust.toLowerCase()) ||
                                  (c.mobile || c.phone || "").includes(debouncedSearchCust) ||
                                  (c.address || "").toLowerCase().includes(debouncedSearchCust.toLowerCase())
                              )
                              .sort((a, b) => (a.name || "").localeCompare(b.name || ""))
                              .map((c) => (
                                <SelectItem key={c._id || c.id} value={c._id || c.id}>
                                  {c.name} · {c.mobile || (c as any).phone}
                                </SelectItem>
                              ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs font-medium text-foreground">Invoice Date</Label>
                        <div className="relative">
                          <Input type="date" value={invoiceDate} onChange={e => setInvoiceDate(e.target.value || new Date().toISOString().slice(0, 10))} className="bg-background shadow-sm h-10" />
                        </div>
                      </div>
                    </div>

                    {customerId === "NEW" && (
                      <div className="p-3 rounded-md bg-primary/5 border border-primary/20 text-sm space-y-3 mt-2">
                        <div className="space-y-1.5"><Label className="text-xs">Full Name *</Label><Input value={newCust.name} onChange={e => setNewCust({...newCust, name: e.target.value})} className="h-8 bg-background" /></div>
                        <div className="space-y-1.5"><Label className="text-xs">Mobile No (optional)</Label><Input value={newCust.phone} onChange={e => setNewCust({...newCust, phone: e.target.value})} className="h-8 bg-background" /></div>
                        {/* <div className="space-y-1.5"><Label className="text-xs">Mobile No 2 (optional)</Label><Input value={newCust.phone2} onChange={e => setNewCust({...newCust, phone2: e.target.value})} className="h-8 bg-background" /></div> */}
                        <div className="space-y-1.5"><Label className="text-xs">Address *</Label><Input value={newCust.address} onChange={e => setNewCust({...newCust, address: e.target.value})} className="h-8 bg-background" /></div>
                      </div>
                    )}

                    {customerId && customerId !== "NEW" && (
                      <div className="p-3 rounded-md bg-background border border-border text-sm">
                        {(() => {
                          if (!selectedCust) return null;
                          return (
                            <div className="grid grid-cols-2 gap-2 text-muted-foreground">
                              <div>
                                <strong className="text-foreground">Name:</strong> {selectedCust.name}
                              </div>
                              <div>
                                <strong className="text-foreground">Mobile:</strong>{" "}
                                {selectedCust.mobile || selectedCust.phone}
                              </div>
                              <div className="col-span-2">
                                <strong className="text-foreground">Address:</strong>{" "}
                                {selectedCust.address || "—"}
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    )}
                    {customerId && customerId !== "NEW" && customerOrdersAndRepairs.length > 0 && !editingId && (
                      <div className="mt-2 space-y-1.5 p-3 rounded-md bg-primary/5 border border-primary/20">
                        <Label className="text-xs text-primary font-semibold">Link Active Order / Repair (Apply Advance)</Label>
                        <Select value={linkedOrderId || "none"} onValueChange={(v) => {
                          const newLinkedId = v === "none" ? "" : v;
                          const oldLinkedId = linkedOrderId;
                          setLinkedOrderId(newLinkedId);
                          
                          setItems(prev => {
                            let updated = [...prev];
                            if (oldLinkedId) {
                               updated = updated.filter(it => it.productId !== `linked-${oldLinkedId}`);
                            }
                            
                            if (newLinkedId) {
                              const isOrder = newLinkedId.startsWith("order_") || orders.find(o => (o._id || o.id) === newLinkedId);
                              if (isOrder) {
                                const linkedOrder = orders.find(o => `order_${o._id || o.id}` === newLinkedId || (o._id || o.id) === newLinkedId);
                                if (linkedOrder) {
                                  let currentRate = 0;
                                  if (latestRates && linkedOrder.metal !== "Diamond" && linkedOrder.metal !== "Other") {
                                    const purityUpper = (linkedOrder.purity || "").toUpperCase();
                                    if (purityUpper.includes("24K") && latestRates.gold24) currentRate = latestRates.gold24;
                                    else if (purityUpper.includes("22K") && latestRates.gold22) currentRate = latestRates.gold22;
                                    else if (purityUpper.includes("18K") && latestRates.gold18) currentRate = latestRates.gold18;
                                    else if ((linkedOrder.metal === "Silver" || purityUpper.includes("SILVER") || purityUpper.includes("925")) && latestRates.silver) currentRate = latestRates.silver;
                                  }
                                  updated.push({
                                    productId: `linked-${newLinkedId}`,
                                    name: linkedOrder.itemDescription,
                                    purity: linkedOrder.purity || "",
                                    netWeight: 0,
                                    grossWeight: 0,
                                    stoneWeight: 0,
                                    ratePerGram: currentRate,
                                    makingCharge: 0,
                                    makingChargePct: 0,
                                    stoneCharge: 0,
                                    gstPct: type === "GST" ? 3 : 0,
                                    qty: 1,
                                  } as any);
                                }
                              } else {
                                const linkedRepair = repairs.find(r => `repair_${r._id || r.id}` === newLinkedId);
                                if (linkedRepair) {
                                  updated.push({
                                    productId: `linked-${newLinkedId}`,
                                    name: `Repair: ${linkedRepair.itemDescription}`,
                                    purity: "-",
                                    netWeight: 0,
                                    grossWeight: 0,
                                    stoneWeight: 0,
                                    ratePerGram: 0,
                                    makingCharge: 0,
                                    makingChargePct: 0,
                                    stoneCharge: 0,
                                    gstPct: type === "GST" ? 3 : 0,
                                    qty: 1,
                                  } as any);
                                }
                              }
                            }
                            return updated;
                          });
                        }}>
                          <SelectTrigger className="bg-background">
                            <SelectValue placeholder="Select an order or repair" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">None</SelectItem>
                            {customerOrdersAndRepairs.map((item) => (
                              <SelectItem key={item.id} value={item.id}>
                                {item.desc} (Advance: {inr(item.advance)})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 2. Items */}
              <div className="p-5 border rounded-lg bg-muted/10 space-y-4">
                <h3 className="font-semibold text-primary flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs">2</span>
                  Items
                </h3>
                <div className="flex flex-col sm:flex-row gap-3 w-full items-stretch sm:items-center">
                  {/* Live Search Input with Dropdown Popover */}
                  <div className="relative flex-1 min-w-[240px]">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                    <Input
                      placeholder="Search name, barcode or HUID (Press Enter)..."
                      value={searchProd}
                      onChange={(e) => {
                        setSearchProd(e.target.value);
                        setShowProdDropdown(true);
                        setProdHighlightIndex(-1);
                      }}
                      onFocus={() => setShowProdDropdown(true)}
                      onKeyDown={(e) => {
                        const query = searchProd.toLowerCase().trim();
                        const matches = products.filter(
                          (p) =>
                            (p.name || "").toLowerCase().includes(query) ||
                            (p.barcode || "").toLowerCase().includes(query) ||
                            (p.huid || "").toLowerCase().includes(query)
                        );

                        if (e.key === "ArrowDown") {
                          e.preventDefault();
                          if (!showProdDropdown) setShowProdDropdown(true);
                          if (matches.length > 0) {
                            setProdHighlightIndex((prev) => (prev < matches.length - 1 ? prev + 1 : 0));
                          }
                        } else if (e.key === "ArrowUp") {
                          e.preventDefault();
                          if (!showProdDropdown) setShowProdDropdown(true);
                          if (matches.length > 0) {
                            setProdHighlightIndex((prev) => (prev > 0 ? prev - 1 : matches.length - 1));
                          }
                        } else if (e.key === "Enter") {
                          e.preventDefault();
                          if (showProdDropdown && prodHighlightIndex >= 0 && prodHighlightIndex < matches.length) {
                            const sel = matches[prodHighlightIndex];
                            if (sel.stock > 0) {
                              addProduct(sel._id || sel.id);
                              setSearchProd("");
                              setShowProdDropdown(false);
                              setProdHighlightIndex(-1);
                            } else {
                              toast.error("Item is out of stock.");
                            }
                          } else if (searchProd.trim() !== "") {
                            if (matches.length > 0) {
                              const exact = matches.find(
                                (p) =>
                                  (p.name || "").toLowerCase() === query ||
                                  (p.barcode || "").toLowerCase() === query ||
                                  (p.huid || "").toLowerCase() === query
                              );
                              const target = exact || matches[0];
                              if (target.stock > 0) {
                                addProduct(target._id || target.id);
                                setSearchProd("");
                                setShowProdDropdown(false);
                                setProdHighlightIndex(-1);
                              } else {
                                toast.error("Item is out of stock.");
                              }
                            } else {
                              toast.error("No product found matching this name or barcode.");
                            }
                          }
                        } else if (e.key === "Escape") {
                          setShowProdDropdown(false);
                          setProdHighlightIndex(-1);
                        }
                      }}
                      className="pl-9 pr-8 bg-background shadow-sm h-10 focus-visible:ring-primary"
                    />
                    {searchProd && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchProd("");
                          setShowProdDropdown(false);
                          setProdHighlightIndex(-1);
                        }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {/* Live Search Suggestions Menu */}
                    {showProdDropdown && searchProd.trim() !== "" && (
                      <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-popover border border-border rounded-lg shadow-xl overflow-hidden max-h-60 overflow-y-auto">
                        {(() => {
                          const query = searchProd.toLowerCase().trim();
                          const matches = products.filter(
                            (p) =>
                              (p.name || "").toLowerCase().includes(query) ||
                              (p.barcode || "").toLowerCase().includes(query) ||
                              (p.huid || "").toLowerCase().includes(query)
                          );
                          if (matches.length === 0) {
                            return (
                              <div className="p-3 text-xs text-muted-foreground text-center">
                                No matching products found
                              </div>
                            );
                          }
                          return matches.map((p, idx) => {
                            const isHighlighted = idx === prodHighlightIndex;
                            return (
                              <button
                                key={p._id || p.id}
                                type="button"
                                disabled={p.stock <= 0}
                                onClick={() => {
                                  addProduct(p._id || p.id);
                                  setSearchProd("");
                                  setShowProdDropdown(false);
                                  setProdHighlightIndex(-1);
                                }}
                                className={`w-full text-left px-3.5 py-2.5 text-xs flex items-center justify-between transition-colors disabled:opacity-50 border-b last:border-b-0 ${
                                  isHighlighted ? "bg-primary/15 text-primary font-bold border-l-4 border-primary" : "hover:bg-accent text-foreground"
                                }`}
                              >
                                <div className="truncate">
                                  <span className="font-medium text-foreground">{p.name}</span>
                                  <span className="text-muted-foreground ml-2">
                                    ({p.barcode || p.huid || p.purity})
                                  </span>
                                </div>
                                <span className="text-[11px] font-semibold ml-2 shrink-0 px-2 py-0.5 rounded bg-muted">
                                  {p.stock > 0 ? `${p.stock} in stock` : "Out of stock"}
                                </span>
                              </button>
                            );
                          });
                        })()}
                      </div>
                    )}
                  </div>

                  <div className="w-full sm:w-60">
                    <Select
                      value=""
                      onValueChange={(val) => {
                        addProduct(val);
                        setSearchProd("");
                        setShowProdDropdown(false);
                      }}
                    >
                      <SelectTrigger className="bg-background shadow-sm h-10">
                        <div className="flex items-center gap-2 truncate">
                          <Package className="w-4 h-4 text-muted-foreground shrink-0" />
                          <SelectValue
                            placeholder={
                              products.length ? "Browse inventory..." : "No products"
                            }
                          />
                        </div>
                      </SelectTrigger>
                      <SelectContent>
                        {products
                          .filter(
                            (p) =>
                              (p.name || "").toLowerCase().includes(debouncedSearchProd.toLowerCase()) ||
                              (p.barcode || "")
                                .toLowerCase()
                                .includes(debouncedSearchProd.toLowerCase()) ||
                              (p.huid || "")
                                .toLowerCase()
                                .includes(debouncedSearchProd.toLowerCase())
                          )
                          .sort((a, b) => (a.name || "").localeCompare(b.name || ""))
                          .map((p) => (
                            <SelectItem key={p._id || p.id} value={p._id || p.id} disabled={p.stock <= 0}>
                              {p.name} · {p.barcode || p.huid || p.purity} · {p.stock > 0 ? `${p.stock} in stock` : "Out of stock"}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <Button type="button" variant="outline" onClick={addCustomItem} className="h-10 shrink-0 border-dashed border-primary/40 text-primary hover:bg-primary/5 shadow-sm">
                    <Plus className="w-4 h-4 mr-1.5" /> Add Custom Item
                  </Button>
                    
                    {/* Custom Item Dialog */}
                    <Dialog open={openCustomItemDialog} onOpenChange={setOpenCustomItemDialog}>
                      <DialogContent className="max-w-md print:hidden">
                        <DialogHeader>
                          <DialogTitle>Add Custom Item</DialogTitle>
                        </DialogHeader>
                        <div className="space-y-4">
                          <div>
                            <Label className="text-sm font-medium mb-2 block">Search Inventory</Label>
                            <Input
                              placeholder="Type product name, barcode, or HUID..."
                              value={customItemSearch}
                              onChange={(e) => setCustomItemSearch(e.target.value)}
                              className="bg-background"
                              autoFocus
                            />
                          </div>

                          {debouncedCustomItemSearch.trim() !== "" && (
                            <div className="max-h-48 overflow-y-auto border rounded-md">
                              {products
                                .filter(
                                  (p) =>
                                    (p.name || "").toLowerCase().includes(debouncedCustomItemSearch.toLowerCase()) ||
                                    (p.barcode || "").toLowerCase().includes(debouncedCustomItemSearch.toLowerCase()) ||
                                    (p.huid || "").toLowerCase().includes(debouncedCustomItemSearch.toLowerCase())
                                )
                                .sort((a, b) => (a.name || "").localeCompare(b.name || ""))
                                .map((p) => (
                                  <div
                                    key={p._id || p.id}
                                    onClick={() => addCustomItemFromDialog(p)}
                                    className="p-3 border-b hover:bg-muted cursor-pointer transition-colors last:border-0"
                                  >
                                    <div className="font-medium text-sm">{p.name}</div>
                                    <div className="text-xs text-muted-foreground flex gap-2">
                                      {p.barcode && <span>BC: {p.barcode}</span>}
                                      {p.huid && <span>HUID: {p.huid}</span>}
                                      <span>{p.purity}</span>
                                      <span className={p.stock > 0 ? "text-green-600" : "text-red-600"}>
                                        {p.stock > 0 ? `${p.stock} in stock` : "Out of stock"}
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              {products.filter(
                                (p) =>
                                  (p.name || "").toLowerCase().includes(debouncedCustomItemSearch.toLowerCase()) ||
                                  (p.barcode || "").toLowerCase().includes(debouncedCustomItemSearch.toLowerCase()) ||
                                  (p.huid || "").toLowerCase().includes(debouncedCustomItemSearch.toLowerCase())
                              ).length === 0 && (
                                <div className="p-3 text-sm text-muted-foreground text-center">
                                  No products found
                                </div>
                              )}
                            </div>
                          )}

                          <div className="flex gap-2 pt-4">
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => addCustomItemFromDialog()}
                              className="w-full"
                            >
                              Add Blank Custom Item
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              onClick={() => setOpenCustomItemDialog(false)}
                              className="w-full"
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      </DialogContent>
                    </Dialog>
                </div>
                  {items.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-12 text-center">
                      Add products from the dropdown to start billing.
                    </p>
                  ) : (//
                    <div className="overflow-x-auto w-full border border-border rounded-md">
                      <table className="w-full text-sm">
                      <thead className="text-left text-muted-foreground border-b bg-muted/30">
                        <tr>
                          {isGst && <th className="p-2 font-medium w-44">HSN Code</th>}
                          <th className="p-2 font-medium min-w-28">Product</th>
                          <th className="py-2 font-medium w-16">Pcs</th>
                          <th className="py-3 font-medium w-20">Gross Wt</th>
                          <th className="py-3 font-medium w-20">less Wt</th>
                          <th className="py-3 font-medium w-20">Net Wt</th>
                          <th className="py-3 font-medium w-24">Rate(₹/g)</th>
                          <th className="py-3 font-medium w-24">Amount</th>
                          <th className="py-3 font-medium w-20">Making (%)</th>
                          <th className="py-3 font-medium text-right pr-3 w-28">Total (₹)</th>
                          <th className="w-12" />
                        </tr>
                      </thead>
                      <tbody>
                        {items.map((it, i) => {
                          const c = calcItem(it, isGst);
                          const amount = it.netWeight * it.ratePerGram;
                          return (
                            <tr key={i} className="border-b last:border-0 hover:bg-muted/10 transition-colors">
                              {isGst && (
                                <td className="p-2 space-y-1.5 align-top w-44">
                                  <Input value={it.hsnCode || ""} onChange={(e) => updateItem(i, { hsnCode: e.target.value })} className="h-8 text-sm font-medium" placeholder="HSN Code" />
                                  <Select onValueChange={(v) => updateItem(i, { hsnCode: v })}>
                                    <SelectTrigger className="h-8 text-xs bg-background">
                                      <SelectValue placeholder="Quick Select HSN..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="71131910">Jewellery (71131910)</SelectItem>
                                      <SelectItem value="71081310">Gold Bullion (71081310)</SelectItem>
                                      <SelectItem value="71131110">Silver Ornament (71131110)</SelectItem>
                                      <SelectItem value="71069100">Silver Bullion (71069100)</SelectItem>
                                    </SelectContent>
                                  </Select>
                                </td>
                              )}
                              <td className="p-2 min-w-36 space-y-1.5"> 
                                <Input value={it.name} onChange={(e) => updateItem(i, { name: e.target.value })} className="h-8 text-sm font-medium" placeholder="Item Name" />
                                <Input value={it.purity} onChange={(e) => updateItem(i, { purity: e.target.value })} className="h-7 text-xs" placeholder="Purity (e.g. 22K)" />
                              </td>
                              <td className="py-2">
                                <NumI v={it.qty} on={(v) => updateItem(i, { qty: v })} className="w-16 h-8 bg-background" />
                              </td>
                              <td className="py-2">
                                <NumI
                                  v={(it as any).grossWeight !== undefined ? (it as any).grossWeight : it.netWeight}
                                  on={(v) => {
                                    const stWt = (it as any).stoneWeight || 0;
                                    const net = Math.max(0, v - stWt);
                                    const patch: any = { grossWeight: v, netWeight: net };
                                    if (it.makingChargePct) patch.makingCharge = (net * it.ratePerGram * it.makingChargePct) / 100;
                                    updateItem(i, patch);
                                  }}
                                  className="w-16 h-8 bg-background"
                                />
                              </td>
                              <td className="py-2">
                                <NumI
                                  v={(it as any).stoneWeight || 0}
                                  on={(v) => {
                                    const grWt = (it as any).grossWeight !== undefined ? (it as any).grossWeight : it.netWeight;
                                    const net = Math.max(0, grWt - v);
                                    const patch: any = { stoneWeight: v, netWeight: net };
                                    if (it.makingChargePct) patch.makingCharge = (net * it.ratePerGram * it.makingChargePct) / 100;
                                    updateItem(i, patch);
                                  }}
                                  className="w-16 h-8 bg-background"
                                />
                              </td>
                              <td className="py-2">
                                <NumI
                                  v={it.netWeight}
                                  on={(v) => {
                                    const patch: any = { netWeight: v, grossWeight: v + ((it as any).stoneWeight || 0) };
                                    if (it.makingChargePct) patch.makingCharge = (v * it.ratePerGram * it.makingChargePct) / 100;
                                    updateItem(i, patch);
                                  }}
                                  className="w-16 h-8 bg-background"
                                />
                              </td>
                              <td className="py-2">
                                <NumI
                                  v={it.ratePerGram}
                                  on={(v) => {
                                    const patch: any = { ratePerGram: v };
                                    if (it.makingChargePct) patch.makingCharge = (it.netWeight * v * it.makingChargePct) / 100;
                                    updateItem(i, patch);
                                  }}
                                  className="w-20 h-8 bg-background"
                                />
                              </td>
                              <td className="py-2 font-medium">{inr(amount)}</td>
                              <td className="py-2">
                                <NumI
                                  v={it.makingChargePct || (it.makingCharge > 0 && it.netWeight > 0 && it.ratePerGram > 0 ? Number(((it.makingCharge / (it.netWeight * it.ratePerGram)) * 100).toFixed(2)) : 0)}
                                  on={(v) => {
                                    const amt = it.netWeight * it.ratePerGram;
                                    updateItem(i, { makingChargePct: v, makingCharge: (amt * v) / 100 });
                                  }}
                                  className="w-16 h-8 bg-background"
                                />
                              </td>
                              <td className="py-2 text-right pr-3 font-medium">{inr(c.line)}</td>
                              <td className="py-2 text-right">
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  onClick={() => removeItem(i)}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    </div>
                  )}
              </div>

              {/* 3. Payment Summary */}
              <div className="p-5 border rounded-lg bg-muted/10 space-y-4">
                <h3 className="font-semibold text-primary flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs">3</span>
                  Payment Summary
                </h3>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  <div className="text-sm text-muted-foreground bg-background p-4 rounded-lg border border-border">
                    <p className="font-medium text-foreground mb-2">Billing Instructions:</p>
                    <ul className="list-disc pl-4 space-y-1">
                      <li>Verify the customer and item details before generating.</li>
                      <li>Any discount or old gold amount entered will be deducted from the subtotal.</li>
                      <li>GST is calculated automatically if 'GST Invoice' is selected.</li>
                    </ul>
                  </div>
                  <div className="space-y-4 text-sm bg-background p-5 rounded-lg border border-border shadow-sm">
                    <Row label="Subtotal" v={inr(totals.subtotal)} />
                    
                    <div className="flex items-center justify-between gap-4">
                      <Label className="text-muted-foreground font-normal">Discount (₹)</Label>
                      <Input type="number" className="w-32 h-8 text-right bg-background" value={discount} onChange={(e) => setDiscount(e.target.value === "" ? "" : Number(e.target.value))} placeholder="0" />
                    </div>
                    
                    <div className="flex items-center justify-between gap-4">
                      <Label className="text-muted-foreground font-normal">Old Gold / Silver (₹)</Label>
                      <Input type="number" className="w-32 h-8 text-right bg-background" value={oldGoldAmount} onChange={(e) => setOldGoldAmount(e.target.value === "" ? "" : Number(e.target.value))} placeholder="0" />
                    </div>

                    {isGst && (
                      <>
                        <Row label="CGST @ 1.5%" v={inr(totals.cgst)} />
                        <Row label="SGST @ 1.5%" v={inr(totals.sgst)} />
                      </>
                    )}
                    
                    {totals.roundOff !== 0 && <Row label="Round Off" v={inr(totals.roundOff)} />}

                    <div className="border-t pt-4 mt-2 flex justify-between items-center font-display text-xl text-primary">
                      <span>Grand Total</span>
                      <span>{inr(totals.gTotal)}</span>
                    </div>

                    <div className="bg-muted/40 p-4 rounded-lg border border-border space-y-4 mt-4">
                      {(linkedOrderId && (() => {
                        const linkedOrder = orders.find(o => (o._id || o.id) === linkedOrderId || `order_${o._id || o.id}` === linkedOrderId);
                        const linkedRepair = repairs.find(r => `repair_${r._id || r.id}` === linkedOrderId);
                        return (linkedOrder && (linkedOrder.advancePaid || 0) > 0) || (linkedRepair && (linkedRepair.advance || 0) > 0);
                      })()) && (
                        <Row 
                          label={
                            (() => {
                              const linkedOrder = orders.find(o => (o._id || o.id) === linkedOrderId || `order_${o._id || o.id}` === linkedOrderId);
                              if (linkedOrder) return `Order Advance (${linkedOrder.orderNo})`;
                              const linkedRepair = repairs.find(r => `repair_${r._id || r.id}` === linkedOrderId);
                              if (linkedRepair) return `Repair Advance (${linkedRepair.ticketNo})`;
                              return "Advance";
                            })()
                          }
                          v={`- ${inr(
                            (() => {
                              const linkedOrder = orders.find(o => (o._id || o.id) === linkedOrderId || `order_${o._id || o.id}` === linkedOrderId);
                              if (linkedOrder) return linkedOrder.advancePaid || 0;
                              const linkedRepair = repairs.find(r => `repair_${r._id || r.id}` === linkedOrderId);
                              if (linkedRepair) return linkedRepair.advance || 0;
                              return 0;
                            })()
                          )}`} 
                          valueClassName="text-green-600" 
                        />
                      )}
                      <div className="flex items-center justify-between gap-4">
                        <Label className="text-muted-foreground font-normal">Cash Amount</Label>
                        <Input type="number" className="w-32 h-8 text-right bg-background" value={cashAmount} onChange={(e) => setCashAmount(e.target.value === "" ? "" : parseFloat(e.target.value) || 0)} placeholder="0" />
                      </div>
                      
                      {!isMultiMode ? (
                        <>
                          <div className="flex items-center justify-between gap-4">
                            <div className="flex items-center gap-2">
                              <Label className="text-muted-foreground font-normal">Online Amount</Label>
                              <Select value={onlineMode} onValueChange={(v) => setOnlineMode(v as "UPI" | "Card" | "Bank" | "EMI")}>
                                <SelectTrigger className="w-24 h-8 bg-background text-xs">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {(["UPI", "Card", "Bank", "EMI"] as const).map((m) => (
                                    <SelectItem key={m} value={m}>{m}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            <Input type="number" className="w-32 h-8 text-right bg-background" value={onlineAmount} onChange={(e) => setOnlineAmount(e.target.value === "" ? "" : parseFloat(e.target.value) || 0)} placeholder="0" />
                          </div>
                          <div className="flex justify-end pt-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                setIsMultiMode(true);
                                if (onlineAmount) {
                                  setMultiPayments({
                                    UPI: onlineMode === "UPI" ? onlineAmount : "",
                                    Card: onlineMode === "Card" ? onlineAmount : "",
                                    Bank: onlineMode === "Bank" ? onlineAmount : "",
                                    EMI: onlineMode === "EMI" ? onlineAmount : "",
                                  });
                                }
                              }}
                              className="text-[11px] text-amber-800 hover:text-amber-950 hover:underline flex items-center gap-1 font-medium cursor-pointer"
                            >
                              + Split Multiple Modes (UPI + Card + Bank + EMI)
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="space-y-2 p-3 bg-background/80 rounded-lg border border-amber-300/80 shadow-xs">
                          <div className="flex items-center justify-between border-b pb-1.5">
                            <span className="text-xs font-semibold text-amber-900">Multi-Mode Split Breakdown</span>
                            <button
                              type="button"
                              onClick={() => {
                                setIsMultiMode(false);
                                const totalMulti = (Number(multiPayments.UPI) || 0) + (Number(multiPayments.Card) || 0) + (Number(multiPayments.Bank) || 0) + (Number(multiPayments.EMI) || 0);
                                if (totalMulti > 0) setOnlineAmount(totalMulti);
                              }}
                              className="text-[10px] text-muted-foreground hover:text-foreground underline cursor-pointer"
                            >
                              Single Mode
                            </button>
                          </div>
                          {(["UPI", "Card", "Bank", "EMI"] as const).map((m) => (
                            <div key={m} className="flex items-center justify-between gap-4">
                              <Label className="text-xs text-muted-foreground font-medium">{m} Amount</Label>
                              <Input
                                type="number"
                                className="w-32 h-7 text-right bg-background text-xs font-medium"
                                value={multiPayments[m]}
                                onChange={(e) =>
                                  setMultiPayments({
                                    ...multiPayments,
                                    [m]: e.target.value === "" ? "" : parseFloat(e.target.value) || 0,
                                  })
                                }
                                placeholder="0"
                              />
                            </div>
                          ))}
                        </div>
                      )}

                      {(() => {
                        let currentPaid = 0;
                        const linkedOrder = orders.find(o => (o._id || o.id) === linkedOrderId || `order_${o._id || o.id}` === linkedOrderId);
                        const linkedRepair = repairs.find(r => `repair_${r._id || r.id}` === linkedOrderId);
                        const orderAdv = linkedOrder ? (linkedOrder.advancePaid || 0) : linkedRepair ? (linkedRepair.advance || 0) : 0;
                        const onlineTotal = isMultiMode
                          ? (Number(multiPayments.UPI) || 0) + (Number(multiPayments.Card) || 0) + (Number(multiPayments.Bank) || 0) + (Number(multiPayments.EMI) || 0)
                          : (Number(onlineAmount) || 0);
                        currentPaid = (Number(cashAmount) || 0) + onlineTotal + orderAdv;
                        const currentDue = Math.max(0, totals.gTotal - currentPaid);
                        return (
                          <Row 
                            label="Balance Due" 
                            v={inr(currentDue)} 
                            valueClassName={currentDue > 0 ? "text-rose-600" : "text-green-600"}
                          />
                        );
                      })()}
                    </div>
                    
                    <div className="bg-muted/40 p-4 rounded-lg border border-border mt-4">
                      <Label className="text-muted-foreground font-normal block mb-3">Signatures (Optional)</Label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <Label className="text-xs">Customer Signature</Label>
                          <Input type="file" accept="image/*" className="bg-background mt-1" onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              const reader = new FileReader();
                              reader.onload = () => setCustomerSignature(reader.result as string);
                              reader.readAsDataURL(file);
                            }
                          }} />
                          {customerSignature && <img src={customerSignature} alt="Customer Signature" className="mt-2 h-16 object-contain" />}
                        </div>
                        <div>
                          <Label className="text-xs">Authorized Signatory</Label>
                          <Input type="file" accept="image/*" className="bg-background mt-1" onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              const reader = new FileReader();
                              reader.onload = () => setAuthorizedSignatory(reader.result as string);
                              reader.readAsDataURL(file);
                            }
                          }} />
                          {authorizedSignatory && <img src={authorizedSignatory} alt="Authorized Signatory" className="mt-2 h-16 object-contain" />}
                        </div>
                      </div>
                    </div>

                    <Button type="submit" className="w-full mt-2" size="lg" disabled={items.length === 0 || !customerId}>
                      <Plus className="w-4 h-4 mr-2" /> {editingId ? "Save Changes" : "Generate Invoice"}
                    </Button>
              </div>
            </div>
              </div>
            </form>
          </DialogContent>
        </Dialog>
        </div>
        {/* Keyboard Shortcuts Reference Bar Under Button */}
        <div className="flex flex-wrap items-center justify-start sm:justify-end gap-1.5 py-1.5 px-3 rounded-lg bg-primary/5 border border-primary/20 text-xs font-medium text-foreground w-full sm:w-auto shadow-2xs">
          <span className="text-primary font-bold mr-1 flex items-center gap-1">⚡ Keyboard Shortcuts:</span>
          <span className="px-2 py-0.5 rounded bg-background border border-border font-mono text-[11px] shadow-2xs"><kbd className="font-semibold text-primary">F2</kbd> / <kbd className="font-semibold text-primary">Alt+N</kbd> New Invoice</span>
          <span className="px-2 py-0.5 rounded bg-background border border-border font-mono text-[11px] shadow-2xs"><kbd className="font-semibold text-primary">↑ ↓ ← →</kbd> Arrow Navigate</span>
          <span className="px-2 py-0.5 rounded bg-background border border-border font-mono text-[11px] shadow-2xs"><kbd className="font-semibold text-primary">Enter</kbd> Select Item</span>
          <span className="px-2 py-0.5 rounded bg-background border border-border font-mono text-[11px] shadow-2xs"><kbd className="font-semibold text-primary">F8</kbd> / <kbd className="font-semibold text-primary">Ctrl+S</kbd> Save Invoice</span>
          <span className="px-2 py-0.5 rounded bg-background border border-border font-mono text-[11px] shadow-2xs"><kbd className="font-semibold text-primary">Esc</kbd> Close</span>
        </div>
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6 print:hidden">
        <KPI label="Total Invoices" value={roleInvoices.length} />
        <KPI label="Today's Invoices" value={todayInvoices.length} />
        <KPI label="Today's Revenue" value={inr(todayRevenue)} />
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-4 w-full print:hidden">
        <div className="relative w-full sm:max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9 w-full bg-background border-border shadow-sm" placeholder="Search invoice, name, mobile, or address..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
        </div>
        <div className="flex items-end gap-4 w-full sm:w-auto">
          <div>
            {(() => {
              let displayValue = startDate;
              if (!startDateFocused && startDate) {
                const parts = startDate.split('-');
                if (parts.length === 3) displayValue = `${parts[2]}/${parts[1]}/${parts[0]}`;
              }
              return (
                <Input type={startDateFocused ? "date" : "text"} placeholder="Start Date" value={displayValue} onChange={(e) => setStartDate(e.target.value)} onFocus={() => setStartDateFocused(true)} onBlur={() => setStartDateFocused(false)} className="w-full sm:w-40 bg-background border-border shadow-sm" />
              );
            })()}
          </div>
          <div>
            {(() => {
              let displayValue = endDate;
              if (!endDateFocused && endDate) {
                const parts = endDate.split('-');
                if (parts.length === 3) displayValue = `${parts[2]}/${parts[1]}/${parts[0]}`;
              }
              return (
                <Input type={endDateFocused ? "date" : "text"} placeholder="End Date" value={displayValue} onChange={(e) => setEndDate(e.target.value)} onFocus={() => setEndDateFocused(true)} onBlur={() => setEndDateFocused(false)} className="w-full sm:w-40 bg-background border-border shadow-sm" />
              );
            })()}
          </div>

          {(startDate || endDate) && (
            <Button variant="ghost" onClick={() => { setStartDate(""); setEndDate(""); }} className="shrink-0 self-end">
              Clear
            </Button>
          )}
        </div>
      </div>

      {(isOperator ? [{ title: "GST Invoice History", data: gstInvoices }] : [
        { title: "NON-GST Invoice History", data: nonGstInvoices }
      ]).map(({ title, data }, index) => {
        let tableData = data;
        const totalPages = Math.ceil(tableData.length / 25) || 1;
        const currentPage = Math.min(pages[index] || 1, totalPages);
        const paginated = tableData.slice((currentPage - 1) * 25, currentPage * 25);
        
        return (
        <Card key={title} className={`${index === 0 ? "mb-6" : ""} print:hidden`}>
          <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <CardTitle className="font-display flex items-center gap-2">
                <Receipt className="w-5 h-5" /> {title}
              </CardTitle>
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.print()}
                className="gap-1.5 text-xs h-8 border-border shadow-2xs"
                title="Print this invoice history report"
              >
                <Printer className="w-3.5 h-3.5 text-muted-foreground" />
                Print
              </Button>
            </div>
            {title === "NON-GST Invoice History" && (
              <div className="flex bg-muted/50 p-1 rounded-lg border border-border">
                <button className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${nonGstFilter === "All" ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`} onClick={() => setNonGstFilter("All")}>All</button>
                <button className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${nonGstFilter === "INV" ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`} onClick={() => setNonGstFilter("INV")}>Invoices</button>
                <button className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${nonGstFilter === "MAN" ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`} onClick={() => setNonGstFilter("MAN")}>Manual Dues</button>
              </div>
            )}
          </CardHeader>
          <CardContent className="p-0">
            {tableData.length === 0 ? (
              <p className="text-sm text-muted-foreground py-12 text-center">No invoices found.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground border-b bg-muted/20">
                    <tr>
                      <th className="p-3 font-medium">Invoice</th>
                      <th className="font-medium">Date</th>
                      <th className="font-medium">Customer</th>
                      {title === "NON-GST Invoice History" && <th className="font-medium">Type</th>}
                      <th className="font-medium">Items</th>
                      <th className="font-medium">Mode</th>
                      <th className="text-right font-medium">Total</th>
                      <th className="text-right font-medium">Due</th>
                      <th className="text-center font-medium">Status</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginated.map((i) => (
                      <tr key={i._id || i.id} className="border-b last:border-0 hover:bg-muted/40">
                        <td className="p-3 font-medium">{i.number}</td>
                        <td>{formatDate(i.createdAt)}</td>
                        <td>{i.customerName}</td>
                        {title === "NON-GST Invoice History" && (
                          <td>
                            {i.number?.startsWith("MAN-") 
                              ? <span className="text-amber-600 font-medium">Manual Due</span>
                              : <span className="text-blue-600 font-medium">Invoice</span>
                            }
                          </td>
                        )}
                        <td>
                          <div className="text-xs text-muted-foreground truncate max-w-40" title={i.items?.map((it: any) => it.name).join(", ")}>
                            {i.items?.map((it: any) => it.name).join(", ") || "—"}
                          </div>
                        </td>
                        <td>{i.paymentMode}</td>
                        <td className="text-right font-medium text-green-600">{inr(i.total)}</td>
                        <td className="text-right font-medium text-rose-600">{inr(i.balanceDue || 0)}</td>
                        <td className="text-center">
                          {(i.balanceDue || 0) <= 0 ? (
                            <span className="bg-green-100 text-green-700 px-2 py-0.5 rounded text-[10px] font-semibold uppercase">Paid</span>
                          ) : (
                            <span className="bg-rose-100 text-rose-700 px-2 py-0.5 rounded text-[10px] font-semibold uppercase">Due</span>
                          )}
                        </td>
                        <td>
                          <div className="flex justify-end gap-2 pr-3">
                            <Button size="sm" variant="outline" onClick={() => setViewing(i)}>View</Button>
                            <Button size="icon" variant="ghost" onClick={() => editInvoice(i)}>
                              <Pencil className="w-4 h-4 text-muted-foreground hover:text-primary" />
                            </Button>

                            <Button size="icon" variant="ghost" onClick={() => openDateEditor(i)} title="Edit Invoice Date">
                              <Calendar className="w-4 h-4 text-muted-foreground hover:text-primary" />
                            </Button>

                            <Button size="icon" variant="ghost" onClick={() => removeInvoice(i)}>
                              <Trash2 className="w-4 h-4 text-red-500" />
                            </Button>

                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {totalPages > 1 && (
                  <div className="flex items-center justify-between px-4 py-3 border-t border-border">
                    <div className="text-xs text-muted-foreground">Showing {(currentPage - 1) * 25 + 1} to {Math.min(currentPage * 25, tableData.length)} of {tableData.length} entries</div>
                    <div className="flex gap-1">
                      <Button size="sm" variant="outline" onClick={() => setPages(p => ({ ...p, [index]: Math.max(1, currentPage - 1) }))} disabled={currentPage === 1}>Prev</Button>
                      <Button size="sm" variant="outline" onClick={() => setPages(p => ({ ...p, [index]: Math.min(totalPages, currentPage + 1) }))} disabled={currentPage === totalPages}>Next</Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )})}

      {/* Dedicated Print Report Layout (Visible strictly when printing and not viewing an individual invoice modal) */}
      {!viewing && (
        <BillingReportPrintLayout
          invoices={isOperator ? gstInvoices : nonGstInvoices}
          title={
            isOperator
              ? "GST Invoice History"
              : nonGstFilter === "All"
              ? "Billing / Invoice History"
              : nonGstFilter === "INV"
              ? "Sales Invoices History"
              : "Manual Due Invoices"
          }
          startDate={startDate}
          endDate={endDate}
          searchQuery={debouncedSearchQuery}
          filterMode={isOperator ? "GST" : nonGstFilter}
        />
      )}

      {viewing && <InvoiceModal inv={viewing} onClose={() => setViewing(null)} />}

      <Dialog open={dateEditOpen} onOpenChange={(v) => {
        setDateEditOpen(v);
        if (!v) setDateEditingId(null);
      }}>
        <DialogContent className="max-w-md print:hidden">
          <DialogHeader>
            <DialogTitle>Edit Invoice Date</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs">Invoice Date</Label>
              <Input
                type="date"
                value={dateEditingValue}
                onChange={(e) => setDateEditingValue(e.target.value || new Date().toISOString().slice(0, 10))}
                className="bg-background"
              />
            </div>

            <div className="flex gap-2 justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setDateEditOpen(false);
                  setDateEditingId(null);
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={saveInvoiceDate}
                disabled={!dateEditingId}
              >
                Save
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

    </Layout>
  );
}


function Row({ label, v, className, valueClassName }: { label: string; v: string; className?: string; valueClassName?: string }) {
  return (
    <div className={`flex justify-between items-center ${className || ""}`}>
      <span className="text-muted-foreground">{label}</span>
      <span className={`font-medium ${valueClassName || ""}`}>{v}</span>
    </div>
  );
}

function NumI({ v, on, className = "w-24 h-8" }: { v: number; on: (n: number) => void; className?: string }) { 
  const safeV = v ?? 0;
  const [val, setVal] = useState(safeV === 0 ? "" : safeV.toString());

  useEffect(() => {
    setVal((prev) => {
      const parsedPrev = parseFloat(prev);
      if (parsedPrev === safeV || (prev === "" && safeV === 0)) {
        return prev;
      }
      return safeV === 0 ? "" : safeV.toString();
    });
  }, [safeV]);

  return (
    <Input
      type="number"
      inputMode="decimal"
      step="0.001"
      className={className}
      value={val}
      onBlur={() => {
        if (val === "" || isNaN(parseFloat(val))) {
          setVal("");
          on(0);
        }
      }}
      onChange={(e) => {
        setVal(e.target.value);
        const parsed = parseFloat(e.target.value);
        if (!isNaN(parsed)) {
          on(parsed);
        } else if (e.target.value === "") {
          on(0);
        }
      }}
    />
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
                    <td className="py-0.5 font-semibold text-slate-900 text-right whitespace-nowrap">{formatDate(inv.createdAt)}</td>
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
                        // Aggregate payments by exact mode (Cash, UPI, Card, Bank, EMI, etc.)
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
                          // Fallback for legacy invoices without payments array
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

                        // Order payment modes: Cash, UPI, Card, Bank, EMI, Others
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