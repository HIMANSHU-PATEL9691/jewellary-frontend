import type { ReactNode } from "react";

export const SHOP_DETAILS = {
  name: "Arihant Jewellers",
  address: "224, Maheshwar Road, Barwaha (Dist. Khargone) M.P.",
  phones: ["9826049083", "9926702700"],
  gstNumber: "23AVHPB4250H1Z2",
};

const TERMS = [
  "भूल-चूक लेनी-देनी",
  "70% एडवांस पेमेंट पर ही भाव फिक्स किया जाएगा।",
  "न्याय क्षेत्र बड़वाह रहेगा।",
  "मैंने उल्लिखित उत्पाद की डिलीवरी प्राप्त करने से पहले सभी आभूषणों की सावधानीपूर्वक जांच कर ली है और उन्हें अच्छी स्थिति में पाया है। मैंने इस चालान (इनवॉइस) के पीछे उल्लिखित सभी नियमों एवं शर्तों को पढ़ लिया है तथा उन्हें स्वीकार करता/करती हूँ।"
];

export function ShopHeader({ documentLabel, compact = false, rightElement }: { documentLabel?: string; compact?: boolean; rightElement?: ReactNode }) {
  const isTax = documentLabel ? documentLabel.toLowerCase().includes("tax") || documentLabel.toLowerCase().includes("gst") : false;

  return (
    <div className={`border-b-2 border-slate-300 flex flex-col sm:flex-row justify-between items-start gap-4 ${compact ? "pb-2.5 print:pb-2 mb-3.5 print:mb-2.5" : "pb-4 print:pb-3 mb-5 print:mb-3"} pt-0 print:pt-0`}>
      <div className={rightElement ? "text-left flex-1" : "text-center w-full"}>
        <div className={`flex ${rightElement ? "justify-start" : "justify-center"} mb-2 print:mb-1.5`}>
          <img src="/logo.png" alt="Shop Logo" className={`object-contain ${compact ? "h-14 print:h-12" : "h-16 print:h-14"}`} />
        </div>
        <h2 className={`${compact ? "text-2xl print:text-xl" : "text-3xl print:text-2xl"} font-display font-bold uppercase tracking-widest text-slate-900 leading-tight`}>
          {SHOP_DETAILS.name}
        </h2>
        <p className="mt-1 print:mt-0.5 text-xs font-medium text-slate-700 leading-snug">{SHOP_DETAILS.address}</p>
        <p className="text-xs font-semibold text-slate-800 leading-snug">Mobile: {SHOP_DETAILS.phones.join(" / ")}</p>
        {isTax && (
          <p className="text-xs font-semibold text-slate-800 leading-snug">GSTIN: {SHOP_DETAILS.gstNumber}</p>
        )}
        {documentLabel && (
          <p className="mt-1.5 print:mt-1 text-[11px] font-bold uppercase tracking-[0.25em] text-slate-600">{documentLabel}</p>
        )}
      </div>
      {rightElement && (
        <div className="shrink-0 w-full sm:w-120 print:w-auto">
          {rightElement}
        </div>
      )}
    </div>
  );
}

export function InvoiceTerms({}: { compact?: boolean }) {
  return (
    <p className="text-center leading-tight">
      <span className="font-bold">नियम व शर्तें:</span> {TERMS.join(" | ")}
    </p>
  );
}
