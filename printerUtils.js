import { formatDateTime, formatMMK } from './formatters.js';

/**
 * Renders a crisp Myanmar Unicode receipt onto an HTML5 Canvas.
 * Used for:
 *  1) Viber / Messenger Digital Slip (PNG image download or Web Share)
 *  2) 58mm / 80mm Thermal Printer ESC/POS monochrome bitmap printing
 */
export function renderReceiptCanvas({ shop, sale, paperWidth = 58 }) {
  const widthPx = paperWidth === 80 ? 576 : 384;
  const pad = 16;
  const lineH = 26;
  const items = sale?.items || [];
  const payments = sale?.payments || [];

  const estimatedHeight = 310 + items.length * 48 + payments.length * 26 + 90;
  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = estimatedHeight;
  const ctx = canvas.getContext('2d');

  // White background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, widthPx, estimatedHeight);
  ctx.fillStyle = '#000000';

  const drawCenter = (text, y, font = 'bold 20px "Noto Sans Myanmar", sans-serif') => {
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.fillText(String(text || ''), widthPx / 2, y, widthPx - pad * 2);
  };

  const drawLeftRight = (left, right, y, font = '15px "Noto Sans Myanmar", sans-serif') => {
    ctx.font = font;
    ctx.textAlign = 'left';
    ctx.fillText(String(left || ''), pad, y, widthPx * 0.62);
    ctx.textAlign = 'right';
    ctx.fillText(String(right || ''), widthPx - pad, y, widthPx * 0.38);
  };

  const drawDivider = (y) => {
    ctx.strokeStyle = '#000000';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(pad, y);
    ctx.lineTo(widthPx - pad, y);
    ctx.stroke();
    ctx.setLineDash([]);
  };

  let y = 34;
  drawCenter(shop?.shopName || 'Simple Man Fashion', y, 'bold 22px "Noto Sans Myanmar", sans-serif');
  y += 26;
  if (shop?.phone) {
    drawCenter(`Tel: ${shop.phone}`, y, '14px "Noto Sans Myanmar", sans-serif');
    y += 20;
  }
  if (shop?.address) {
    drawCenter(shop.address, y, '13px "Noto Sans Myanmar", sans-serif');
    y += 22;
  }

  drawDivider(y);
  y += 22;
  drawLeftRight(`No: ${sale?.invoiceNo || '-'}`, sale?.cashierName || '', y, '14px "Noto Sans Myanmar", sans-serif');
  y += 22;
  drawLeftRight('Date:', formatDateTime(sale?.createdAt || new Date()), y, '13px "Noto Sans Myanmar", sans-serif');
  y += 20;
  if (sale?.customerPhone) {
    drawLeftRight('Customer:', sale.customerPhone, y, '13px "Noto Sans Myanmar", sans-serif');
    y += 20;
  }

  drawDivider(y);
  y += 24;

  // Line items
  for (const item of items) {
    const title = `${item.name} (${item.size}/${item.color})`;
    ctx.font = 'bold 14px "Noto Sans Myanmar", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(title, pad, y, widthPx - pad * 2);
    y += 20;
    const qtyDetail = `${item.qty} x ${formatMMK(item.unitPrice)}${item.itemDiscount ? ` (-${formatMMK(item.itemDiscount)})` : ''}`;
    drawLeftRight(qtyDetail, formatMMK(item.lineTotal), y, '14px "Noto Sans Myanmar", sans-serif');
    y += 24;
  }

  drawDivider(y);
  y += 24;

  drawLeftRight('Subtotal', formatMMK(sale?.subtotal || 0), y);
  y += lineH;

  if (sale?.itemDiscountTotal > 0) {
    drawLeftRight('Item Discount', `-${formatMMK(sale.itemDiscountTotal)}`, y);
    y += lineH;
  }
  if (sale?.bundleDiscount > 0) {
    drawLeftRight('Outfit / Bundle Discount', `-${formatMMK(sale.bundleDiscount)}`, y);
    y += lineH;
  }

  drawLeftRight('TOTAL (ကျသင့်ငွေ)', formatMMK(sale?.grandTotal || 0), y + 4, 'bold 18px "Noto Sans Myanmar", sans-serif');
  y += lineH + 8;

  drawDivider(y);
  y += 22;

  for (const p of payments) {
    drawLeftRight(`Paid (${String(p.method || '').toUpperCase()})`, formatMMK(p.amount), y, '14px "Noto Sans Myanmar", sans-serif');
    y += 22;
  }

  y += 12;
  drawCenter(shop?.receiptFooter || 'ဝယ်ယူအားပေးမှုအတွက် ကျေးဇူးတင်ပါသည်', y, '14px "Noto Sans Myanmar", sans-serif');
  y += 24;
  drawCenter('Size လဲလှယ်ရန် ဘောင်ချာယူဆောင်လာပါ', y, '12px "Noto Sans Myanmar", sans-serif');

  // Trim exact canvas height
  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = widthPx;
  finalCanvas.height = y + 28;
  finalCanvas.getContext('2d').drawImage(canvas, 0, 0);
  return finalCanvas;
}

/**
 * Downloads or Shares Digital Slip PNG (for Viber / Messenger).
 */
export async function shareOrDownloadDigitalSlip({ shop, sale }) {
  const canvas = renderReceiptCanvas({ shop, sale, paperWidth: 80 });
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  const fileName = `Slip_${sale?.invoiceNo || Date.now()}.png`;

  if (navigator.share && navigator.canShare) {
    const file = new File([blob], fileName, { type: 'image/png' });
    if (navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: `${shop?.shopName || 'Receipt'} - ${sale?.invoiceNo}`,
        files: [file],
      });
      return 'shared';
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return 'downloaded';
}

/**
 * Converts a Canvas into ESC/POS GS v 0 monochrome raster bytes for 58mm/80mm Bluetooth/Wi-Fi printers.
 */
export function canvasToEscPosBytes(canvas) {
  const width = canvas.width;
  const height = canvas.height;
  const widthBytes = Math.ceil(width / 8);
  const ctx = canvas.getContext('2d');
  const imgData = ctx.getImageData(0, 0, width, height).data;

  const header = [
    0x1b, 0x40, // ESC @ init
    0x1d, 0x76, 0x30, 0x00, // GS v 0
    widthBytes & 0xff, (widthBytes >> 8) & 0xff,
    height & 0xff, (height >> 8) & 0xff,
  ];
  const raster = new Uint8Array(widthBytes * height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const lum = imgData[idx] * 0.299 + imgData[idx + 1] * 0.587 + imgData[idx + 2] * 0.114;
      if (lum < 160) {
        raster[y * widthBytes + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }
  }

  const footer = [0x1b, 0x64, 0x04]; // Feed 4 lines
  const output = new Uint8Array(header.length + raster.length + footer.length);
  output.set(header, 0);
  output.set(raster, header.length);
  output.set(footer, header.length + raster.length);
  return output;
}

/**
 * Prints receipt via Web Bluetooth (BLE Thermal Printer), RawBT Android Intent, or Browser Print fallback.
 */
export async function printThermalReceipt({ shop, sale, paperWidth = 58, mode = 'auto' }) {
  const canvas = renderReceiptCanvas({ shop, sale, paperWidth });

  // Option 1: RawBT Android Thermal Printer App (works seamlessly with classic Bluetooth & Wi-Fi printers on Android)
  if (mode === 'rawbt') {
    const base64 = canvas.toDataURL('image/png').split(',')[1];
    window.location.href = `rawbt:data:image/png;base64,${base64}`;
    return 'rawbt';
  }

  // Option 2: Direct Web Bluetooth BLE Printer
  if (mode === 'bluetooth' && navigator.bluetooth) {
    const device = await navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: ['000018f0-0000-1000-8000-00805f9b34fb', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2'],
    });
    const server = await device.gatt.connect();
    const services = await server.getPrimaryServices();
    let writeChar = null;
    for (const s of services) {
      const chars = await s.getCharacteristics();
      writeChar = chars.find((c) => c.properties.write || c.properties.writeWithoutResponse);
      if (writeChar) break;
    }
    if (!writeChar) throw new Error('Bluetooth Printer Write Characteristic မတွေ့ပါ။ RawBT နည်းဖြင့် စမ်းပါ။');

    const bytes = canvasToEscPosBytes(canvas);
    const chunkSize = 180;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const slice = bytes.slice(i, i + chunkSize);
      if (writeChar.properties.writeWithoutResponse) {
        await writeChar.writeValueWithoutResponse(slice);
      } else {
        await writeChar.writeValue(slice);
      }
    }
    return 'bluetooth';
  }

  // Option 3: Standard Wi-Fi / AirPrint / System Print Window
  const dataUrl = canvas.toDataURL('image/png');
  const win = window.open('', '_blank', 'width=420,height=700');
  if (!win) {
    await shareOrDownloadDigitalSlip({ shop, sale });
    return 'downloaded';
  }
  win.document.write(`
    <html>
      <head><title>Receipt ${sale?.invoiceNo || ''}</title></head>
      <body style="margin:0;display:flex;justify-content:center;background:#fff;">
        <img src="${dataUrl}" style="width:${paperWidth}mm;max-width:100%;" onload="window.print();setTimeout(()=>window.close(),600);" />
      </body>
    </html>
  `);
  win.document.close();
  return 'browser';
}
