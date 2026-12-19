import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, X } from 'lucide-react';

export default function BarcodeScannerModal({ open, onScan, onClose }) {
  const scannerRef = useRef(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    let active = true;
    const elementId = 'smf-barcode-reader';

    const startScanner = async () => {
      try {
        setError('');
        const html5Qr = new Html5Qrcode(elementId);
        scannerRef.current = html5Qr;
        await html5Qr.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 250, height: 140 } },
          (decodedText) => {
            if (!active) return;
            active = false;
            html5Qr.stop().catch(() => {}).finally(() => {
              onScan(decodedText);
              onClose();
            });
          },
          () => {}
        );
      } catch (err) {
        console.error('Camera start failed:', err);
        setError('ကင်မရာ ဖွင့်မရပါ။ ဖုန်း/Browser Camera ခွင့်ပြုချက် ပေးထားကြောင်း စစ်ဆေးပါ။');
      }
    };

    const timer = setTimeout(startScanner, 150);

    return () => {
      active = false;
      clearTimeout(timer);
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
        scannerRef.current = null;
      }
    };
  }, [open, onScan, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-4 py-3 bg-navy-900 text-white">
          <div className="flex items-center gap-2 font-semibold">
            <Camera className="w-5 h-5 text-sand-300" />
            <span>Barcode / QR Scan ဖတ်ပါ</span>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-white/10 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4">
          <div id="smf-barcode-reader" className="w-full rounded-xl overflow-hidden bg-slate-900 min-h-[240px]" />
          {error && <p className="mt-3 text-sm text-red-600 text-center">{error}</p>}
          <p className="mt-3 text-xs text-slate-500 text-center">
            အဝတ်အထည် Tag ပေါ်ရှိ Barcode သို့မဟုတ် QR Code ကို ကင်မရာရှေ့ တည့်တည့်ချိန်ပါ။
          </p>
        </div>
      </div>
    </div>
  );
}
