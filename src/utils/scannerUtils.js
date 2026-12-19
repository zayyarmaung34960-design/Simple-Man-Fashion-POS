import { useEffect, useRef } from 'react';
import { playScanBeep } from './notifications.js';

/**
 * Universal External Hardware Barcode Scanner listener (USB OTG, Bluetooth HID, Wireless 2.4G).
 * Works with Honeywell, Zebra, Symbol, Datalogic, Netum, Syble, Sunlux, and all Myanmar market scanners.
 * Automatically distinguishes fast hardware barcode scans (< 65ms per character ending with Enter/Tab)
 * from normal human typing — even when no search box is focused!
 */
export function useHardwareBarcodeScanner({ enabled = true, onScan }) {
  const bufferRef = useRef('');
  const lastTimeRef = useRef(0);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e) => {
      // Ignore modifier shortcuts
      if (e.ctrlKey || e.altKey || e.metaKey) return;

      const now = Date.now();
      const delta = now - lastTimeRef.current;
      const activeTag = document.activeElement?.tagName;
      const isTypingInInput = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';

      if (e.key === 'Enter' || e.key === 'Tab') {
        const code = bufferRef.current.trim();
        bufferRef.current = '';
        // Valid hardware scan: >= 4 chars entered rapidly
        if (code.length >= 4 && delta < 120) {
          if (!isTypingInInput || document.activeElement?.dataset?.barcodeInput === 'true') {
            e.preventDefault();
            playScanBeep();
            onScanRef.current?.(code);
          }
        }
        return;
      }

      if (e.key.length === 1) {
        // Reset buffer if gap is too slow (human typing)
        if (delta > 85) {
          bufferRef.current = '';
        }
        bufferRef.current += e.key;
        lastTimeRef.current = now;
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [enabled]);
}
