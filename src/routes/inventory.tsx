import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useState, useRef, useMemo } from "react";
import { Textarea } from "@/components/ui/textarea";
import { Plus, Trash2, Pencil, Search, Image as ImageIcon, Upload, Filter } from "lucide-react";
import { useLocalState, uid, type Product } from "@/lib/storage";
import { useDebounce } from "@/lib/utils";
import { useApi, useApiMutation } from "@/hooks/useApi";
import { inventoryAPI } from "@/lib/api";
import { toast } from "sonner";

const empty: Product = {
  id: "",
  name: "",
  category: "Gold",
  subcategory: "",
  note: "",
  huid: "",
  hsnCode: "", // Default to empty for new products
  purity: "",
  grossWeight: 0,
  netWeight: 0,
  stoneWeight: 0,
  makingCharge: 500,
  makingChargePct: 0,
  gstPct: 3,
  ratePerGram: 7200,
  stock: 1,
  barcode: "",
  imageUrl: "",
  type: "NON-GST",
  imageUrls: [],
} as any;

export default function InventoryPage() {
  const { data: allItems = [], isLoading } = useApi<Product[]>(["inventory"], () => inventoryAPI.getAll());
  const createMutation = useApiMutation((data: Product) => inventoryAPI.create(data), ["inventory"]);
  const updateMutation = useApiMutation((data: { id: string; body: Product }) => inventoryAPI.update(data.id, data.body), ["inventory"]);
  const bulkCreateMutation = useApiMutation(async (data: Product[]) => {
    for (const p of data) {
      await inventoryAPI.create(p);
    }
  }, ["inventory"]);
  const deleteMutation = useApiMutation((id: string) => inventoryAPI.delete(id), ["inventory"]);

  const [authUser] = useLocalState<any>("ajms.auth", null);
  const isOperator = authUser?.role === 'operator';
  const [categories, setCategories] = useLocalState<string[]>("ajms.categories", ["Gold", "Silver", "Diamond", "Platinum", "Coin"]);
  const [subcategories, setSubcategories] = useLocalState<Record<string, string[]>>("ajms.subcategories", {});
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Product>(empty);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [addCatOpen, setAddCatOpen] = useState(false);
  const [addSubOpen, setAddSubOpen] = useState(false);
  const [newCat, setNewCat] = useState("");
  const [newSub, setNewSub] = useState("");
  const [q, setQ] = useState("");
  const debouncedQ = useDebounce(q, 300);
  const [catFilter, setCatFilter] = useState("All");
  const [page, setPage] = useState(1);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [importOpen, setImportOpen] = useState(false);
  const [parsedProducts, setParsedProducts] = useState<Product[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const products = useMemo(() => {
    if (!Array.isArray(allItems)) return [];
    // For GST view, be strict: only show items that are clearly products.
    const gstProductFilter = allItems.filter((p: any) =>
      (p.barcode || p.huid) && !p.loanNo && !p.ticketNo && !p.orderNo
    );
    // For non-GST view, be more lenient. Show anything that doesn't look like a loan, repair, or order.
    const nonProductFilter = allItems.filter((p: any) => !p.loanNo && !p.ticketNo && !p.orderNo);

    if (isOperator) {
      return gstProductFilter.filter(p => p.type === "GST");
    } else {
      return nonProductFilter.filter(p => p.type !== "GST");
    }
  }, [allItems, isOperator]);

  const filtered = useMemo(() => {
    return products
      .filter(
        (p) =>
          (catFilter === "All" || p.category === catFilter) &&
          ((p.name || "").toLowerCase().includes(debouncedQ.toLowerCase()) ||
            (p.barcode || "").toLowerCase().includes(debouncedQ.toLowerCase()) ||
            (p.huid || "").toLowerCase().includes(debouncedQ.toLowerCase()))
      )
      .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  }, [products, catFilter, debouncedQ]);

  const categoryWeights = useMemo(() => {
    const weights: Record<string, number> = {};
    filtered.forEach((p: Product) => {
      const cat = p.category || "Other";
      weights[cat] = (weights[cat] || 0) + (p.netWeight || 0);
    });
    return Object.entries(weights).sort((a, b) => b[1] - a[1]);
  }, [filtered]);

  const totalPages = Math.ceil(filtered.length / 15) || 1;
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice((currentPage - 1) * 15, currentPage * 15);

  const startNew = () => {
    setEditingId(null);
    const newType = isOperator ? "GST" : "NON-GST";
    setDraft({ 
      ...empty, 
      id: uid(), 
      barcode: "AJ-" + uid().toUpperCase(), 
      type: newType, gstPct: newType === "GST" ? 3 : 0 });
    setImagePreviews([]);
    setOpen(true);
  };
  const startEdit = (p: Product) => {
    setEditingId((p as any)._id || p.id);
    setDraft(p);
    const urls = p.imageUrls?.length ? p.imageUrls : (p.imageUrl ? [p.imageUrl] : []);
    setImagePreviews(urls);
    setOpen(true);
  };
  const save = async () => {
    if (!draft.name) { toast.error("Product Name is required."); return; }
    if (draft.netWeight <= 0) { toast.error("Net Weight must be greater than 0."); return; }

    try {
      const payload = { 
        ...draft, 
        hsnCode: draft.type === "GST" ? (draft.hsnCode || "71131910") : "", // Only set HSN for GST products
        imageUrl: imagePreviews[0] || "", 
        imageUrls: imagePreviews 
      };
      if (editingId) {
        await updateMutation.mutateAsync({ id: editingId, body: payload });
        toast.success("Product updated successfully");
      } else {
        await createMutation.mutateAsync(payload);
        toast.success("Product created successfully");
      }
      setOpen(false);
    } catch (error: any) {
      console.error("[Inventory] Error saving to DB:", error);
      toast.error(error?.message || "Failed to save product");
    }
  };
  const remove = async (id: string) => {
    await deleteMutation.mutateAsync(id);
  };

  const set = <K extends keyof Product>(key: K, value: Product[K]) => {
    setDraft((prev) => {
      const newDraft = { ...prev, [key]: value };

      // Auto-set HSN code based on category/subcategory
      if (key === 'category' || key === 'subcategory') {
        const cat = String(newDraft.category || "").toLowerCase();
        const subcat = String(newDraft.subcategory || "").toLowerCase();

        if (cat.includes("gold")) {
          newDraft.hsnCode = subcat.includes("bullion") ? "71081310" : "71131910";
        } else if (cat.includes("silver")) {
          newDraft.hsnCode = subcat.includes("bullion") ? "71069100" : "71131110";
        }
      }
      return newDraft;
    });
  };

  const handleImageChange = (files?: FileList | null) => {
    if (!files || files.length === 0) return;
    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new window.Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          const MAX_SIZE = 400; // Drastically reduce size for much shorter Base64 strings
          let { width, height } = img;
          
          if (width > height && width > MAX_SIZE) {
            height *= MAX_SIZE / width;
            width = MAX_SIZE;
          } else if (height > MAX_SIZE) {
            width *= MAX_SIZE / height;
            height = MAX_SIZE;
          }
          
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx?.drawImage(img, 0, 0, width, height);
          const compressedBase64 = canvas.toDataURL("image/webp", 0.5); // Use WebP for massive size reduction
          setImagePreviews((prev) => [...prev, compressedBase64]);
        };
        img.src = e.target?.result as string;
      };
      reader.readAsDataURL(file);
    });
  };

  const handleFileImport = (file: File) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const XLSX = await import('xlsx');
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const json: any[] = XLSX.utils.sheet_to_json(worksheet);

        if (!json || json.length === 0) {
          toast.error("Excel file is empty or formatted incorrectly.");
          return;
        }

        // Flexible getter for various column name formats (case-insensitive)
        const getVal = (row: any, ...keys: string[]) => {
          const rowKeys = Object.keys(row);
          for (const k of keys) {
            const match = rowKeys.find(rk => rk.toLowerCase().trim() === k.toLowerCase().trim());
            if (match && row[match] !== undefined && row[match] !== null) return row[match];
          }
          return undefined;
        };

        const newProducts = json.map((row): Product | null => {
          const name = String(getVal(row, 'name', 'product name', 'item', 'product') || '').trim();
          if (!name || name === 'undefined') return null;
          const type = isOperator ? "GST" : "NON-GST";

          return {
            id: uid(),
            barcode: "AJ-" + uid().toUpperCase(),
            name: name,
            type: type,
            category: String(getVal(row, 'category', 'type', 'group') || 'Gold'),
            subcategory: String(getVal(row, 'subcategory', 'subcat') || ''),
            purity: String(getVal(row, 'purity', 'karat', 'quality') || '22K'),
            netWeight: parseFloat(getVal(row, 'net weight', 'net wt', 'weight')) || 0,
            makingCharge: parseFloat(getVal(row, 'making charge', 'making', 'making (₹)')) || 0,
            makingChargePct: parseFloat(getVal(row, 'making charge %', 'making %', 'making (%)')) || 0,
            gstPct: parseFloat(getVal(row, 'gst %', 'gst', 'tax')) || 3,
            ratePerGram: parseFloat(getVal(row, 'rate/gram', 'rate', 'price', 'rate per gram')) || 0,
            stock: parseInt(String(getVal(row, 'stock', 'qty', 'quantity', 'count'))) || 1,
            huid: String(getVal(row, 'huid', 'hallmark', 'serial') || ''),
            hsnCode: type === "GST" ? String(getVal(row, 'hsn', 'hsn code') || '71131910') : "",
            grossWeight: parseFloat(getVal(row, 'gross weight', 'gross wt')) || 0,
            stoneWeight: parseFloat(getVal(row, 'stone weight', 'less Wt')) || 0,
            note: String(getVal(row, 'note', 'remarks', 'description') || ''),
            imageUrl: "",
          } as Product;
        }).filter(Boolean) as Product[];

        setParsedProducts(newProducts);
        if (newProducts.length === 0) {
          toast.warning("Could not find any products. Ensure your Excel file has a 'Name' column.");
        } else {
          setImportOpen(true);
        }
      } catch (error) {
        console.error("Error parsing Excel file:", error);
        toast.error("Failed to parse Excel file. Make sure it's a valid .xlsx or .xls file.");
      }
    };
    reader.onerror = () => {
      toast.error("Failed to read the file.");
    };
    reader.readAsArrayBuffer(file);
  };

  const addCategory = () => {
    const c = newCat.trim();
    if (!c) return;
    if (!categories.includes(c)) setCategories((p) => [...p, c]);
    setDraft((d) => ({ ...d, category: c }));
    setNewCat("");
    setAddCatOpen(false);
  };

  const addSubcategory = () => {
    const s = newSub.trim();
    if (!s || !draft.category) return;
    setSubcategories((prev) => {
      const map = { ...(prev || {}) } as Record<string, string[]>;
      map[draft.category] = Array.from(new Set([...(map[draft.category] || []), s]));
      return map;
    });
    setDraft((d) => ({ ...d, subcategory: s }));
    setNewSub("");
    setAddSubOpen(false);
  };

  const saveImport = async () => {
    if (parsedProducts.length === 0) {
      toast.warning("No products to import.");
      return;
    }
    try {
      await bulkCreateMutation.mutateAsync(parsedProducts);
      toast.success(`${parsedProducts.length} products imported successfully.`);
      setImportOpen(false);
      setParsedProducts([]);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (error) {
      toast.error("Failed to import products.");
    }
  };

  return (
    <Layout>
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-3xl font-extrabold font-display tracking-tight text-foreground">
              Inventory & Stock Management
            </h1>
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20 shadow-xs">
              {filtered.length} {filtered.length === 1 ? "Product" : "Products"}
            </span>
          </div>
          <p className="text-muted-foreground text-xs mt-1">
            Track live jewellery stock, gross/net weights, HUID hallmarks, and category stock balances.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx, .xls"
            style={{ display: "none" }}
            onChange={(e) => {
              if (e.target.files?.[0]) {
                handleFileImport(e.target.files[0]);
              }
              e.target.value = "";
            }}
          />
          <Button
            variant="outline"
            className="h-10 px-3.5 gap-2 border-border shadow-xs text-xs font-semibold"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="w-4 h-4 text-primary" /> Import Excel
          </Button>

          <Dialog open={importOpen} onOpenChange={(val) => { setImportOpen(val); if (!val) setParsedProducts([]); }}>
            <DialogContent className="max-w-4xl max-h-[80vh] flex flex-col" onInteractOutside={(e) => e.preventDefault()}>
              <DialogHeader>
                <DialogTitle className="font-display">Confirm Product Import</DialogTitle>
                <DialogDescription>
                  Review the {parsedProducts.length} products found in the file before importing to inventory.
                  <a href="/product-template.xlsx" download className="text-primary underline ml-2 font-medium">Download Excel Template</a>
                </DialogDescription>
              </DialogHeader>
              {parsedProducts.length > 0 && (
                <div className="flex-1 overflow-y-auto border rounded-lg">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-muted/60 font-semibold border-b">
                      <tr>
                        <th className="p-2.5 text-left">Name</th>
                        <th className="p-2.5 text-left">Category</th>
                        <th className="p-2.5 text-right">Net Wt</th>
                        <th className="p-2.5 text-right">Stock</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {parsedProducts.map((p, i) => (
                        <tr key={i} className="hover:bg-muted/30">
                          <td className="p-2.5 font-semibold text-foreground">{p.name}</td>
                          <td className="p-2.5 text-muted-foreground">{p.category}</td>
                          <td className="p-2.5 text-right font-medium">{p.netWeight}g</td>
                          <td className="p-2.5 text-right font-bold">{p.stock}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={() => setImportOpen(false)}>Cancel</Button>
                <Button onClick={saveImport} disabled={parsedProducts.length === 0 || bulkCreateMutation.isPending}>
                  {bulkCreateMutation.isPending ? "Importing..." : `Import ${parsedProducts.length} Products`}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button onClick={startNew} className="h-10 px-4 gap-2 shadow-sm font-semibold text-xs bg-primary text-primary-foreground">
                <Plus className="w-4 h-4" /> Add New Product
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto" onInteractOutside={(e) => e.preventDefault()}>
              <DialogHeader>
                <DialogTitle className="font-display text-2xl">
                  {editingId ? "Edit Product" : "New Jewellery Item"}
                </DialogTitle>
                <DialogDescription>
                  Enter item description, metal purity, weights, hallmark HUID, and pricing details.
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-2">
                <div className="md:col-span-2">
                  <Field label="Product Name / Description">
                    <Input value={draft.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. 22K Gold Antique Necklace" />
                  </Field>
                </div>

                <Field label="Category">
                  <div className="flex gap-2 items-center">
                    <Select value={draft.category} onValueChange={(v) => set("category", v as Product["category"])}>
                      <SelectTrigger className="flex-1"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {categories.map((c) => (
                          <SelectItem key={c} value={c}>{c}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Dialog open={addCatOpen} onOpenChange={setAddCatOpen}>
                      <DialogTrigger asChild>
                        <Button size="icon" variant="outline" className="shrink-0" title="Add Category">
                          <Plus className="w-4 h-4" />
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="max-h-[60vh] overflow-y-auto" onInteractOutside={(e) => e.preventDefault()}>
                        <DialogHeader>
                          <DialogTitle>Add New Category</DialogTitle>
                          <DialogDescription>Add a new metal category for stock organization.</DialogDescription>
                        </DialogHeader>
                        <div className="py-4">
                          <Input value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="Category name (e.g. Rose Gold)" autoFocus />
                        </div>
                        <DialogFooter>
                          <Button variant="outline" onClick={() => setAddCatOpen(false)}>Cancel</Button>
                          <Button onClick={addCategory}>Add</Button>
                        </DialogFooter>
                      </DialogContent>
                    </Dialog>
                  </div>
                </Field>

                <Field label="Subcategory">
                  <div className="flex gap-2 items-center">
                    <Select value={draft.subcategory || ""} onValueChange={(v) => set("subcategory", v)}>
                      <SelectTrigger className="flex-1"><SelectValue placeholder="Select subcategory" /></SelectTrigger>
                      <SelectContent>
                        {(subcategories[draft.category || ""] || []).map((s) => (
                          <SelectItem key={s} value={s}>{s}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Dialog open={addSubOpen} onOpenChange={setAddSubOpen}>
                      <DialogTrigger asChild>
                        <Button size="icon" variant="outline" className="shrink-0" disabled={!draft.category} title="Add Subcategory">
                          <Plus className="w-4 h-4" />
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="max-h-[60vh] overflow-y-auto" onInteractOutside={(e) => e.preventDefault()}>
                        <DialogHeader>
                          <DialogTitle>Add Subcategory</DialogTitle>
                          <DialogDescription>
                            Add subcategory under <strong>{draft.category}</strong>.
                          </DialogDescription>
                        </DialogHeader>
                        <div className="py-4">
                          <Input value={newSub} onChange={(e) => setNewSub(e.target.value)} placeholder="Subcategory name" autoFocus />
                        </div>
                        <DialogFooter>
                          <Button variant="outline" onClick={() => setAddSubOpen(false)}>Cancel</Button>
                          <Button onClick={addSubcategory}>Add</Button>
                        </DialogFooter>
                      </DialogContent>
                    </Dialog>
                  </div>
                </Field>

                <Field label="HUID Hallmark"><Input value={draft.huid} onChange={(e) => set("huid", e.target.value)} placeholder="6-digit HUID code" /></Field>
                {isOperator && <Field label="HSN Code"><Input value={draft.hsnCode || ""} onChange={(e) => set("hsnCode", e.target.value)} placeholder="71131910" /></Field>}
                <Field label="Purity"><Input value={draft.purity} onChange={(e) => set("purity", e.target.value)} placeholder="e.g. 22K (916) or 925" /></Field>
                <Field label="Stock (Pcs)"><NumIn v={draft.stock} on={(v) => set("stock", v)} /></Field>

                {/* Weight Calculator Card */}
                <div className="md:col-span-2 grid grid-cols-3 gap-3 bg-muted/40 p-3.5 rounded-xl border border-border">
                  <Field label="Gross Wt (g)">
                    <NumIn v={draft.grossWeight} on={(v) => setDraft(d => ({ ...d, grossWeight: v, netWeight: Math.max(0, Number((v - d.stoneWeight).toFixed(3))) }))} />
                  </Field>
                  <Field label="Less Wt (Stone g)">
                    <NumIn v={draft.stoneWeight} on={(v) => setDraft(d => ({ ...d, stoneWeight: v, netWeight: Math.max(0, Number((d.grossWeight - v).toFixed(3))) }))} />
                  </Field>
                  <Field label="Net Wt (g)">
                    <NumIn v={draft.netWeight} on={(v) => setDraft(d => ({ ...d, netWeight: v, grossWeight: Number((v + d.stoneWeight).toFixed(3)) }))} />
                  </Field>
                </div>

                <div className="md:col-span-2">
                  <Field label="Product Note / Tag Remarks">
                    <Textarea value={draft.note || ""} onChange={(e) => set("note", e.target.value)} placeholder="Optional item notes, location, or tag details..." className="h-16" />
                  </Field>
                </div>

                {/* Image Upload Area */}
                <div className="md:col-span-2">
                  <Label className="text-xs mb-1.5 block font-semibold">Product Photographs</Label>
                  <div className="flex flex-col gap-3">
                    <div className="relative border-2 border-dashed border-border rounded-xl p-4 hover:bg-muted/40 transition-colors text-center cursor-pointer">
                      <Input
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={(e) => handleImageChange(e.target.files)}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                      <ImageIcon className="w-6 h-6 mx-auto text-muted-foreground mb-1" />
                      <p className="text-xs font-semibold text-muted-foreground">Click or drop photos to upload item images</p>
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      {imagePreviews.map((img, idx) => (
                        <div key={idx} className="w-20 h-20 shrink-0 rounded-lg border border-border overflow-hidden relative group shadow-xs">
                          <img src={img} alt="Preview" className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => setImagePreviews(p => p.filter((_, i) => i !== idx))}
                            className="absolute inset-0 bg-black/60 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity"
                            title="Remove Image"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
              <DialogFooter className="mt-4">
                <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                <Button onClick={save} className="px-6">Save Product</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <Card className="border-border shadow-xs mb-6 bg-card">
        <CardContent className="p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="relative flex-1 w-full sm:max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9 bg-background border-border shadow-xs h-9 text-xs w-full"
              placeholder="Search by product name, HUID, or barcode..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
            <div className="w-48">
              <Select value={catFilter} onValueChange={setCatFilter}>
                <SelectTrigger className="bg-background h-9 text-xs">
                  <div className="flex items-center gap-2">
                    <Filter className="w-3.5 h-3.5 text-muted-foreground" />
                    <SelectValue placeholder="Category" />
                  </div>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All Categories</SelectItem>
                  <SelectItem value="Gold">Gold</SelectItem>
                  <SelectItem value="Silver">Silver</SelectItem>
                  {categories
                    .filter((c) => c !== "Gold" && c !== "Silver")
                    .map((c) => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            {q && (
              <Button variant="ghost" size="sm" onClick={() => setQ("")} className="h-9 px-2.5 text-xs">
                Clear
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Category Live Stock Weights Cards */}
      {categoryWeights.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
          {categoryWeights.map(([cat, weight]) => (
            <Card key={cat} className="border-border shadow-xs bg-card">
              <CardContent className="p-3.5">
                <div className="text-[11px] text-muted-foreground font-semibold uppercase tracking-wider">{cat} Weight</div>
                <div className="text-lg font-extrabold font-display text-primary mt-1">{weight.toFixed(3)} g</div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Products Table Card */}
      <Card className="border-border shadow-xs">
        <CardContent className="p-0">
          {isLoading ? (
            <p className="text-xs text-muted-foreground py-12 text-center">Loading inventory products...</p>
          ) : filtered.length === 0 ? (
            <p className="text-xs text-muted-foreground py-12 text-center">
              No products found in inventory. Click "Add New Product" to get started.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/40 text-muted-foreground uppercase font-semibold border-b">
                  <tr>
                    <th className="py-3 px-4">Item Details</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Purity</th>
                    {isOperator && <th className="py-3 px-4">HSN</th>}
                    <th className="py-3 px-4 text-right">Gross Wt</th>
                    <th className="py-3 px-4 text-right">Less Wt</th>
                    <th className="py-3 px-4 text-right">Net Wt</th>
                    <th className="py-3 px-4 text-center">Stock</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {paginated.map((p) => (
                    <tr key={(p as any)._id || p.id} className="hover:bg-muted/30 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          {p.imageUrls?.[0] || p.imageUrl ? (
                            <img
                              src={p.imageUrls?.[0] || p.imageUrl}
                              alt={p.name}
                              className="w-10 h-10 rounded-lg object-cover border border-border shrink-0 shadow-xs"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-muted/60 flex items-center justify-center border border-border shrink-0 text-[10px] text-muted-foreground">
                              No photo
                            </div>
                          )}
                          <div>
                            <div className="font-bold text-foreground leading-snug">{p.name}</div>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="font-mono text-[11px] text-muted-foreground">{p.barcode}</span>
                              {p.huid && (
                                <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-amber-500/10 text-amber-600 border border-amber-500/20">
                                  HUID: {p.huid}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant="secondary" className="font-semibold text-[11px]">
                          {p.category} {p.subcategory ? `· ${p.subcategory}` : ""}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 font-semibold text-foreground">{p.purity || "—"}</td>
                      {isOperator && <td className="py-3 px-4 font-mono text-muted-foreground">{p.hsnCode || "—"}</td>}
                      <td className="py-3 px-4 text-right text-muted-foreground">{p.grossWeight || 0} g</td>
                      <td className="py-3 px-4 text-right text-muted-foreground">{p.stoneWeight || 0} g</td>
                      <td className="py-3 px-4 text-right font-extrabold text-foreground font-display text-sm">{p.netWeight} g</td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            p.stock > 0
                              ? "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20"
                              : "bg-rose-500/10 text-rose-600 border border-rose-500/20"
                          }`}
                        >
                          {p.stock} Pcs
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex gap-1 justify-end">
                          <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => startEdit(p)}>
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                          <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-rose-600 hover:text-rose-700" onClick={() => remove((p as any)._id || p.id)}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {totalPages > 1 && (
                <div className="flex items-center justify-between px-4 py-3 border-t bg-muted/20">
                  <div className="text-xs text-muted-foreground">
                    Showing {(currentPage - 1) * 15 + 1} to {Math.min(currentPage * 15, filtered.length)} of {filtered.length} entries
                  </div>
                  <div className="flex gap-1">
                    <Button size="sm" variant="outline" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={currentPage === 1}>
                      Prev
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}>
                      Next
                    </Button>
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

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs font-semibold text-foreground">{label}</Label>
      {children}
    </div>
  );
}
function NumIn({ v, on }: { v: number; on: (n: number) => void }) {
  return (
    <Input type="number" step="any" value={v} onChange={(e) => on(parseFloat(e.target.value) || 0)} className="h-9 text-xs" />
  );
}
