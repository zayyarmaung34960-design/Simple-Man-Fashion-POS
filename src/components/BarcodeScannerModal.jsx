import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, Flashlight, X } from 'lucide-react';
import { playScanBeep } from '../utils/notifications.js';

export default function BarcodeScannerModal({ open, onScan, onClose }) {
  const scannerRef = useRef(null);
  const [error, setError] = useState('');
  const [torchOn, setTorchOn] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const elementId = 'smf-barcode-reader';

    const startScanner = async () => {
      try {
        setError('');
        setTorchOn(false);
        const html5Qr = new Html5Qrcode(elementId);
        scannerRef.current = html5Qr;
        await html5Qr.start(
          { facingMode: 'environment' },
          {
            fps: 12,
            qrbox: { width: 260, height: 140 },
            aspectRatio: 1.5,
          },
          (decodedText) => {
            if (!active) return;
            active = false;
            playScanBeep();
            html5Qr.stop().catch(() => {}).finally(() => {
              onScan(decodedText);
              onClose();
            });
          },
          () => {}
        );
      } catch (err) {
        console.error('Camera start failed:', err);
        setError('ကင်မရာ ဖွင့်မရပါ။ ဖုန်း Settings ထဲတွင် Camera ခွင့်ပြုချက် ဖွင့်ပေးပါ။');
      }
    };

    const timer = setTimeout(startScanner, 160);

    return () => {
      active = false;
      clearTimeout(timer);
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
        scannerRef.current = null;
      }
    };
  }, [open, onScan, onClose]);

  const toggleTorch = async () => {
    try {
      const next = !torchOn;
      await scannerRef.current?.applyVideoConstraints({
        advanced: [{ torch: next }],
      });
      setTorchOn(next);
    } catch {
      // Torch not supported on this device
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-4 py-3 bg-navy-900 text-white">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Camera className="w-5 h-5 text-sand-300" />
            <span>Phone Camera Barcode / QR Scan</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleTorch}
              className={`p-1.5 rounded-lg ${torchOn ? 'bg-amber-400 text-navy-950' : 'hover:bg-white/10 text-white'}`}
              title="မီးဖွင့်/ပိတ် (Flash)"
            >
              <Flashlight className="w-4 h-4" />
            </button>
            <button onClick={onClose} className="p-1.5 hover:bg-white/10 rounded-lg">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-4">
          <div id="smf-barcode-reader" className="w-full rounded-xl overflow-hidden bg-slate-900 min-h-[250px]" />
          {error && <p className="mt-3 text-xs text-red-600 text-center font-medium">{error}</p>}
          <p className="mt-3 text-xs text-slate-500 text-center leading-relaxed">
            အဝတ်အထည် Tag ပေါ်ရှိ 1D/2D Barcode ကို လေးထောင့်ကွက်ထဲ ချိန်ပါ။<br />
            (အပြင် USB/Bluetooth Scanner ချိတ်ထားပါက ကင်မရာဖွင့်စရာမလိုဘဲ တိုက်ရိုက်ပစ်ဖတ်နိုင်ပါသည်။)
          </p>
        </div>
      </div>
    </div>
  );
}
