export interface PaymentVoucherData {
  id: number;
  createdAt: string | Date;
  amount: number | string;
  paymentMethod: string;
  paymentType?: 'ABONO' | 'PAGO_TOTAL' | string | null;
  balanceBefore?: number | string | null;
  balanceAfter?: number | string | null;
  reference?: string | null;
  notes?: string | null;
  customer?: { id?: number; name?: string } | null;
  user?: { id?: number; fullName?: string } | null;
  creditSale?: {
    id?: number;
    saleId?: number | null;
    originalAmount?: number | string | null;
    remainingAmount?: number | string | null;
    paidAmount?: number | string | null;
    status?: string | null;
    sale?: {
      id?: number;
      createdAt?: string | Date;
      totalAmount?: number | string;
      dteResponse?: {
        numeroControl?: string | null;
        codigoGeneracion?: string | null;
      } | null;
    } | null;
  } | null;
}

export function isCreditTotalPayment(payment: {
  paymentType?: string | null;
  balanceAfter?: number | string | null;
  creditSale?: { remainingAmount?: number | string | null } | null;
}): boolean {
  if (payment.paymentType === 'PAGO_TOTAL') return true;
  if (payment.paymentType === 'ABONO') return false;
  if (payment.balanceAfter !== null && payment.balanceAfter !== undefined) {
    return Number(payment.balanceAfter) <= 0.009;
  }
  if (payment.creditSale?.remainingAmount !== null && payment.creditSale?.remainingAmount !== undefined) {
    return Number(payment.creditSale.remainingAmount) <= 0.009;
  }
  return false;
}

export function printPaymentVoucher(payment: PaymentVoucherData) {
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    alert('Por favor permita las ventanas emergentes para imprimir el comprobante.');
    return;
  }

  const isTotal = isCreditTotalPayment(payment);
  const receiptTitle = isTotal ? 'PAGO TOTAL DE FACTURA' : 'ABONO A FACTURA';

  const invoiceNumber = payment.creditSale?.sale?.dteResponse?.numeroControl
    || (payment.creditSale?.saleId ? `Venta #${payment.creditSale.saleId}` : (payment.creditSale?.id ? `Crédito #${payment.creditSale.id}` : 'Cuenta corriente'));

  const invoiceDate = payment.creditSale?.sale?.createdAt
    ? new Date(payment.creditSale.sale.createdAt).toLocaleDateString('es-SV')
    : null;

  const originalAmount = payment.creditSale?.originalAmount != null
    ? Number(payment.creditSale.originalAmount).toFixed(2)
    : null;

  const balanceBefore = payment.balanceBefore != null
    ? Number(payment.balanceBefore).toFixed(2)
    : null;

  const balanceAfter = payment.balanceAfter != null
    ? Number(payment.balanceAfter).toFixed(2)
    : (payment.creditSale?.remainingAmount != null ? Number(payment.creditSale.remainingAmount).toFixed(2) : null);

  const html = `
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="utf-8">
      <title>${isTotal ? 'Pago Total de Factura' : 'Abono a Factura'} #${payment.id}</title>
      <style>
        @page { margin: 0; }
        body {
          font-family: 'Courier New', Courier, monospace;
          margin: 0;
          padding: 10px;
          width: 80mm;
          color: #000;
          font-size: 13px;
          font-weight: bold;
        }
        .center { text-align: center; }
        .bold { font-weight: bold; }
        .divider { border-bottom: 1px dashed #000; margin: 8px 0; }
        .row { display: flex; justify-content: space-between; margin-bottom: 4px; }
        .stamp { border: 1.5px solid #000; padding: 4px; margin: 6px 0; font-size: 11px; text-align: center; }
        h2 { margin: 0 0 4px 0; font-size: 15px; }
        p { margin: 0 0 3px 0; }
      </style>
    </head>
    <body>
      <div class="center">
        <h2>AGROFERR D'CAMPO</h2>
        <p>San Lorenzo, Ahuachapán,<br>El Salvador</p>
        <p>Tel: 7216 6748</p>
        <div class="divider"></div>
        <p class="bold" style="font-size: 14px;">${receiptTitle}</p>
        ${isTotal ? '<div class="stamp">FACTURA PAGADA EN SU TOTALIDAD</div>' : ''}
        <p style="font-size: 11px;">(COMPROBANTE OFICIAL)</p>
      </div>
      <div class="divider"></div>

      <div class="row">
        <span>N° Recibo:</span>
        <span>#${payment.id.toString().padStart(6, '0')}</span>
      </div>
      <div class="row">
        <span>Tipo Movimiento:</span>
        <span>${isTotal ? 'PAGO TOTAL' : 'ABONO PARCIAL'}</span>
      </div>
      <div class="row">
        <span>Fecha y Hora:</span>
        <span>${new Date(payment.createdAt).toLocaleString('es-SV')}</span>
      </div>
      <div class="row">
        <span>Cajero / Resp.:</span>
        <span>${payment.user?.fullName || 'Sistema'}</span>
      </div>
      <div class="row">
        <span>Cliente:</span>
        <span>${payment.customer?.name || 'Cliente'}</span>
      </div>

      <div class="divider"></div>

      <div class="row bold">
        <span>DETALLE DEL PAGO</span>
      </div>
      <div class="row">
        <span>Método de Pago:</span>
        <span>${payment.paymentMethod}</span>
      </div>
      ${payment.reference ? `<div class="row"><span>Referencia:</span><span>${payment.reference}</span></div>` : ''}

      <div class="divider"></div>

      <div class="row bold">
        <span>DOCUMENTO APLICADO</span>
      </div>
      <div class="row">
        <span>Factura / Doc:</span>
        <span>${invoiceNumber}</span>
      </div>
      ${invoiceDate ? `<div class="row"><span>Fecha Factura:</span><span>${invoiceDate}</span></div>` : ''}
      ${originalAmount ? `<div class="row"><span>Monto Original:</span><span>$${originalAmount}</span></div>` : ''}
      ${balanceBefore ? `<div class="row"><span>Saldo Anterior:</span><span>$${balanceBefore}</span></div>` : ''}
      <div class="row bold" style="font-size: 14px; margin-top: 6px;">
        <span>${isTotal ? 'TOTAL PAGADO:' : 'MONTO ABONADO:'}</span>
        <span>$${Number(payment.amount).toFixed(2)}</span>
      </div>
      ${balanceAfter != null ? `<div class="row"><span>Saldo Pendiente:</span><span>$${isTotal ? '0.00' : balanceAfter}</span></div>` : ''}

      <div class="divider"></div>
      <div class="center" style="margin-top: 15px;">
        <p style="font-size: 10px; margin-bottom: 6px;">
          ${isTotal
            ? '* Comprobante de pago total — factura cancelada en su totalidad. No constituye un documento fiscal electrónico. *'
            : '* Este documento es un comprobante de abono parcial a factura y no constituye un documento fiscal electrónico. *'}
        </p>
        <p class="bold">¡Gracias por su pago!</p>
        <p>*** COPIA DE AUDITORÍA Y CLIENTE ***</p>
      </div>
      <script>
        window.onload = () => {
          window.print();
          setTimeout(() => window.close(), 600);
        };
      </script>
    </body>
    </html>
  `;

  printWindow.document.write(html);
  printWindow.document.close();
}
