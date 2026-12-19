import { formatDateTime, formatMMK, toInt } from './formatters.js';
import { drawBarcodeOnCanvas } from './barcodeUtils.js';

/**
 * Renders a premium, crisp Myanmar Unicode Voucher/Receipt onto an HTML5 Canvas.
 * Works identically on:
 *  - Myanmar market printers (Xprinter, Sunmi, Gprinter, Hoin, Rongta, BTP, etc.)
 *  - International printers (Epson TM, Star Micronics, Bixolon, Citizen, Zebra)
 *  - 58mm & 80mm Thermal Roll Paper + A4/AirPrint + Viber/Messenger Digital Slip
 */
export function renderReceiptCanvas({ shop, sale, paperWidth = 58 }) {
  const widthPx = Number(paperWidth) === 80 ? 576 : 384;
  const pad = 16;
  const lineH = 26;
  const items = sale?.items || [];
  const payments = sale?.payments || [];

  const estimatedHeight = 420 + items.length * 52 + payments.length * 26 + 130;
  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = estimatedHeight;
  const ctx = canvas.getContext('2d');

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

  const drawSolidLine = (y) => {
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pad, y);
    ctx.lineTo(widthPx - pad, y);
    ctx.stroke();
  };

  const drawDashedLine = (y) => {
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(pad, y);
    ctx.lineTo(widthPx - pad, y);
    ctx.stroke();
    ctx.setLineDash([]);
  };

  let y = 34;
  drawCenter(shop?.shopName || 'Simple Man Fashion', y, 'bold 24px "Noto Sans Myanmar", sans-serif');
  y += 26;
  drawCenter("MEN'S FASHION & APPAREL", y, 'bold 12px Inter, sans-serif');
  y += 20;
  if (shop?.phone) {
    drawCenter(`Tel: ${shop.phone}`, y, '14px "Noto Sans Myanmar", sans-serif');
    y += 20;
  }
  if (shop?.address) {
    drawCenter(shop.address, y, '13px "Noto Sans Myanmar", sans-serif');
    y += 22;
  }

  drawSolidLine(y);
  y += 22;
  drawLeftRight(`Invoice: ${sale?.invoiceNo || '-'}`, `Staff: ${sale?.cashierName || ''}`, y, '13px "Noto Sans Myanmar", sans-serif');
  y += 20;
  drawLeftRight('Date:', formatDateTime(sale?.createdAt || new Date()), y, '13px "Noto Sans Myanmar", sans-serif');
  y += 20;
  if (sale?.customerName || sale?.customerPhone) {
    drawLeftRight('Customer:', `${sale?.customerName || ''} ${sale?.customerPhone || ''}`.trim(), y, '13px "Noto Sans Myanmar", sans-serif');
    y += 20;
  }

  drawDashedLine(y);
  y += 22;
  drawLeftRight('ITEM / SIZE / COLOR', 'AMOUNT', y, 'bold 13px Inter, sans-serif');
  y += 10;
  drawDashedLine(y);
  y += 22;

  for (const item of items) {
    const title = `${item.name} (${item.size}/${item.color})`;
    ctx.font = 'bold 14px "Noto Sans Myanmar", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(title, pad, y, widthPx - pad * 2);
    y += 20;
    const tierTag = item.priceTier === 'wholesale' ? ' [WS]' : '';
    const discTag = toInt(item.itemDiscount) > 0 ? ` (-${formatMMK(item.itemDiscount)})` : '';
    const qtyDetail = `${item.qty} x ${formatMMK(item.unitPrice)}${tierTag}${discTag}`;
    drawLeftRight(qtyDetail, formatMMK(item.lineTotal), y, '14px "Noto Sans Myanmar", sans-serif');
    y += 24;
  }

  drawDashedLine(y);
  y += 24;

  drawLeftRight('Subtotal', formatMMK(sale?.subtotal || 0), y);
  y += lineH;

  if (toInt(sale?.itemDiscountTotal) > 0) {
    drawLeftRight('Item Discount', `-${formatMMK(sale.itemDiscountTotal)}`, y);
    y += lineH;
  }
  if (toInt(sale?.bundleDiscount) > 0) {
    drawLeftRight('Outfit / Bundle Discount', `-${formatMMK(sale.bundleDiscount)}`, y);
    y += lineH;
  }

  drawSolidLine(y - 8);
  y += 14;
  drawLeftRight('TOTAL (ကျသင့်ငွေ)', formatMMK(sale?.grandTotal || 0), y, 'bold 19px "Noto Sans Myanmar", sans-serif');
  y += lineH + 4;
  drawSolidLine(y - 8);
  y += 14;

  let totalPaid = 0;
  for (const p of payments) {
    totalPaid += toInt(p.amount);
    drawLeftRight(`Paid (${String(p.method || '').toUpperCase()})`, formatMMK(p.amount), y, '14px "Noto Sans Myanmar", sans-serif');
    y += 22;
  }
  const changeAmt = Math.max(0, totalPaid - toInt(sale?.grandTotal));
  if (changeAmt > 0) {
    drawLeftRight('Change (ပြန်အမ်းငွေ)', formatMMK(changeAmt), y, 'bold 14px "Noto Sans Myanmar", sans-serif');
    y += 22;
  }

  // Invoice Barcode for instant Size Exchange scanning
  if (sale?.invoiceNo) {
    y += 8;
    drawBarcodeOnCanvas(ctx, sale.invoiceNo, pad, y, widthPx - pad * 2, 52);
    y += 68;
    drawCenter(sale.invoiceNo, y, '12px monospace');
    y += 20;
  }

  drawDashedLine(y);
  y += 22;
  drawCenter(shop?.receiptFooter || 'ဝယ်ယူအားပေးမှုအတွက် ကျေးဇူးတင်ပါသည်', y, 'bold 14px "Noto Sans Myanmar", sans-serif');
  y += 22;
  drawCenter('Size လဲလှယ်ရန် ဤဘောင်ချာ ယူဆောင်လာပါ', y, '12px "Noto Sans Myanmar", sans-serif');

  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = widthPx;
  finalCanvas.height = y + 28;
  finalCanvas.getContext('2d').drawImage(canvas, 0, 0);
  return finalCanvas;
}

/**
 * Downloads or Shares Digital Slip PNG (Viber / Messenger / Gallery).
 */
export async function shareOrDownloadDigitalSlip({ shop, sale }) {
  const canvas = renderReceiptCanvas({ shop, sale, paperWidth: 80 });
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  const fileName = `Voucher_${sale?.invoiceNo || Date.now()}.png`;

  if (navigator.share && navigator.canShare) {
    const file = new File([blob], fileName, { type: 'image/png' });
    if (navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: `${shop?.shopName || 'Voucher'} - ${sale?.invoiceNo}`,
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
 * Converts Canvas into Universal ESC/POS GS v 0 monochrome raster bytes
 * (Compatible with Epson, Star, Xprinter, Sunmi, Gprinter, Hoin, Rongta, Bixolon).
 */
export function canvasToEscPosBytes(canvas) {
  const width = canvas.width;
  const height = canvas.height;
  const widthBytes = Math.ceil(width / 8);
  const ctx = canvas.getContext('2d');
  const imgData = ctx.getImageData(0, 0, width, height).data;

  const header = [
    0x1b, 0x40, // ESC @ init
    0x1b, 0x61, 0x01, // Center align
    0x1d, 0x76, 0x30, 0x00, // GS v 0 raster bit image
    widthBytes & 0xff, (widthBytes >> 8) & 0xff,
    height & 0xff, (height >> 8) & 0xff,
  ];
  const raster = new Uint8Array(widthBytes * height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const lum = imgData[idx] * 0.299 + imgData[idx + 1] * 0.587 + imgData[idx + 2] * 0.114;
      if (lum < 165) {
        raster[y * widthBytes + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }
  }

  // Feed 4 lines + Partial paper cut (GS V 66 0 — safely ignored by printers without auto-cutter)
  const footer = [0x1b, 0x64, 0x04, 0x1d, 0x56, 0x42, 0x00];
  const output = new Uint8Array(header.length + raster.length + footer.length);
  output.set(header, 0);
  output.set(raster, header.length);
  output.set(footer, header.length + raster.length);
  return output;
}

/**
 * Universal Printer Dispatcher:
 * - 'rawbt': Android Classic Bluetooth (SPP), USB OTG, Wi-Fi/LAN via RawBT (Best for Myanmar market Xprinter/Sunmi/Rongta)
 * - 'bluetooth': Direct BLE Thermal Printer (No extra app required)
 * - 'browser': Wi-Fi / LAN / AirPrint / USB System Print (Windows/Mac/iPhone/Android Print Service)
 */
export async function printThermalReceipt({ shop, sale, paperWidth = 58, mode = 'rawbt' }) {
  const canvas = renderReceiptCanvas({ shop, sale, paperWidth });

  if (mode === 'rawbt') {
    const base64 = canvas.toDataURL('image/png').split(',')[1];
    window.location.href = `rawbt:data:image/png;base64,${base64}`;
    return 'rawbt';
  }

  if (mode === 'bluetooth') {
    if (!navigator.bluetooth) {
      throw new Error('ဤစက်တွင် Direct BLE မရပါ။ Android တွင် 58mm/80mm (RawBT) ခလုတ်ကို သုံးပါ။');
    }
    const device = await navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: [
        '000018f0-0000-1000-8000-00805f9b34fb',
        'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
        '49535343-fe7d-4ae5-8fa9-9fafd205e455',
      ],
    });
    const server = await device.gatt.connect();
    const services = await server.getPrimaryServices();
    let writeChar = null;
    for (const s of services) {
      const chars = await s.getCharacteristics();
      writeChar = chars.find((c) => c.properties.write || c.properties.writeWithoutResponse);
      if (writeChar) break;
    }
    if (!writeChar) {
      throw new Error('Bluetooth Printer Write Service မတွေ့ပါ။ RawBT ခလုတ်ဖြင့် ထုတ်ပါ။');
    }

    const bytes = canvasToEscPosBytes(canvas);
    const chunkSize = 180;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const slice = bytes.slice(i, i + chunkSize);
      if (writeChar.properties.writeWithoutResponse) {
        await writeChar.writeValueWithoutResponse(slice);
      } else {
        await writeChar.writeValue(slice);
      }
      await new Promise((r) => setTimeout(r, 15));
    }
    return 'bluetooth';
  }

  const dataUrl = canvas.toDataURL('image/png');
  const win = window.open('', '_blank', 'width=440,height=720');
  if (!win) {
    await shareOrDownloadDigitalSlip({ shop, sale });
    return 'downloaded';
  }
  win.document.write(`
    <html>
      <head><title>Voucher ${sale?.invoiceNo || ''}</title></head>
      <body style="margin:0;display:flex;justify-content:center;background:#fff;">
        <img src="${dataUrl}" style="width:${paperWidth}mm;max-width:100%;" onload="window.print();setTimeout(()=>window.close(),700);" />
      </body>
    </html>
  `);
  win.document.close();
  return 'browser';
}
