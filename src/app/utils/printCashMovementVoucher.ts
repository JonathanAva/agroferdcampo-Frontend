export interface CashMovementVoucherData {
  id: number;
  type: 'INGRESO' | 'EGRESO';
  category?: string;
  amount: number | string;
  description: string;
  date?: string | Date;
  createdAt?: string | Date;
  cashRegisterName?: string;
  userName?: string;
  relatedPerson?: string | null;
  paymentMethod?: string;
  documentRef?: string | null;
  previousBalance?: number | string | null;
  newBalance?: number | string | null;
}

export function printCashMovementVoucher(movement: CashMovementVoucherData) {
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    alert('Por favor permita las ventanas emergentes para imprimir el comprobante.');
    return;
  }

  const dateStr = movement.date || movement.createdAt
    ? new Date(movement.date || movement.createdAt!).toLocaleString('es-SV')
    : new Date().toLocaleString('es-SV');

  const isIngreso = movement.type === 'INGRESO';
  const categoryLabel = movement.category
    ? movement.category.replace(/_/g, ' ')
    : (isIngreso ? 'INGRESO DE CAJA' : 'EGRESO / SALIDA DE CAJA');

  const html = `
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="utf-8">
      <title>Comprobante de Movimiento #${movement.id}</title>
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
        <p class="bold" style="font-size: 14px;">COMPROBANTE DE MOVIMIENTO</p>
        <p style="font-size: 11px;">CONTROL FINANCIERO Y DE CAJA</p>
      </div>
      <div class="divider"></div>

      <div class="row">
        <span>Código Movimiento:</span>
        <span>#MOV-${movement.id.toString().padStart(6, '0')}</span>
      </div>
      <div class="row">
        <span>Fecha y Hora:</span>
        <span>${dateStr}</span>
      </div>
      <div class="row">
        <span>Caja / Origen:</span>
        <span>${movement.cashRegisterName || 'Caja General'}</span>
      </div>
      <div class="row">
        <span>Responsable:</span>
        <span>${movement.userName || 'Sistema'}</span>
      </div>

      <div class="divider"></div>

      <div class="row bold">
        <span>TIPO DE OPERACIÓN:</span>
        <span>${categoryLabel}</span>
      </div>
      <div class="row">
        <span>Naturaleza:</span>
        <span>${movement.type}</span>
      </div>
      <div class="row">
        <span>Método:</span>
        <span>${movement.paymentMethod || 'EFECTIVO'}</span>
      </div>

      ${movement.relatedPerson ? `
      <div class="row">
        <span>Persona / Tercero:</span>
        <span>${movement.relatedPerson}</span>
      </div>` : ''}

      ${movement.documentRef ? `
      <div class="row">
        <span>Doc. Relacionado:</span>
        <span>${movement.documentRef}</span>
      </div>` : ''}

      <div class="divider"></div>

      <div class="row bold">
        <span>MOTIVO / DESCRIPCIÓN:</span>
      </div>
      <p style="font-size: 12px; margin: 4px 0; word-break: break-word;">
        ${movement.description || 'Movimiento registrado en caja'}
      </p>

      <div class="divider"></div>

      <div class="row bold" style="font-size: 15px; margin: 8px 0;">
        <span>MONTO ${movement.type}:</span>
        <span>${isIngreso ? '+' : '-'}$${Number(movement.amount).toFixed(2)}</span>
      </div>

      ${movement.previousBalance != null && movement.newBalance != null ? `
      <div class="row" style="font-size: 11px; opacity: 0.85;">
        <span>Saldo Anterior:</span>
        <span>$${Number(movement.previousBalance).toFixed(2)}</span>
      </div>
      <div class="row bold" style="font-size: 11px;">
        <span>Saldo Resultante:</span>
        <span>$${Number(movement.newBalance).toFixed(2)}</span>
      </div>
      ` : ''}

      <div class="divider"></div>
      <div class="center" style="margin-top: 25px;">
        <p>___________________________</p>
        <p style="font-size: 11px;">Firma Responsable de Caja</p>
      </div>

      <div class="center" style="margin-top: 25px;">
        <p>___________________________</p>
        <p style="font-size: 11px;">Firma Autorizada / Supervisor</p>
      </div>

      <div class="center" style="margin-top: 15px;">
        <p style="font-size: 10px;">
          * Comprobante interno de caja. No constituye documento fiscal oficial. *
        </p>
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
