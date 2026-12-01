import { Bell, Banknote, ShieldAlert } from "lucide-react";
import { useEffect, useState, useRef } from "react";
import notificationSoundUrl from "../../../assets/notification.mp3";
import { cashShiftsService } from "../../services/cash-shifts.service";
import { deliveryNotesService, ReportedDeliveryPayment } from "../../services/delivery-notes.service";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { useNavigate } from "react-router";
import { useAuth } from "../../context/AuthContext";

export function NotificationsBell() {
  const [pendingRequests, setPendingRequests] = useState<any[]>([]);
  const [pendingReportedPayments, setPendingReportedPayments] = useState<ReportedDeliveryPayment[]>([]);
  const [dismissedReqs, setDismissedReqs] = useState<number[]>(() => {
    const saved = localStorage.getItem('dismissedShiftReqs');
    return saved ? JSON.parse(saved) : [];
  });
  const navigate = useNavigate();
  const { user } = useAuth();

  const prevReqsRef = useRef<number[]>([]);
  const prevPaymentsRef = useRef<number[]>([]);
  const initializedRef = useRef(false);

  const canReviewNotifications = !!user && (
    (user.roleId !== undefined && user.roleId <= 3) ||
    ['PROPIETARIO', 'ADMINISTRADOR', 'SUPERVISOR'].includes(user.role?.toUpperCase() || '')
  );

  const fetchNotifications = async () => {
    try {
      const [shiftsData, reportedData] = await Promise.all([
        cashShiftsService.getPendingCloseRequests().catch(() => []),
        deliveryNotesService.getPendingReportedPayments().catch(() => [] as ReportedDeliveryPayment[]),
      ]);

      const shiftList = Array.isArray(shiftsData) ? shiftsData : [];
      const paymentList = Array.isArray(reportedData) ? reportedData : [];

      setPendingRequests(shiftList);
      setPendingReportedPayments(paymentList);

      const newShiftIds = shiftList.map((d: any) => d.id);
      const newPaymentIds = paymentList.map((p) => p.id);

      const hasNewShift = newShiftIds.some((id: number) => !prevReqsRef.current.includes(id));
      const hasNewPayment = newPaymentIds.some((id: number) => !prevPaymentsRef.current.includes(id));

      if (initializedRef.current && (hasNewShift || hasNewPayment)) {
        const audio = new Audio(notificationSoundUrl);
        audio.play().catch((e) => console.log("Audio no pudo reproducirse por políticas del navegador:", e));
      }

      prevReqsRef.current = newShiftIds;
      prevPaymentsRef.current = newPaymentIds;
      initializedRef.current = true;
    } catch (error) {
      console.error("Failed to fetch notifications", error);
    }
  };

  useEffect(() => {
    if (!canReviewNotifications) return;

    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, canReviewNotifications]);

  if (!canReviewNotifications) return null;

  const handleDismissShift = (id: number) => {
    const newDismissed = [...dismissedReqs, id];
    setDismissedReqs(newDismissed);
    localStorage.setItem('dismissedShiftReqs', JSON.stringify(newDismissed));
  };

  const visibleRequests = pendingRequests.filter((req) => !dismissedReqs.includes(req.id));
  const totalCount = visibleRequests.length + pendingReportedPayments.length;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className="relative text-[var(--text-main)] bg-[var(--bg)] border border-[var(--border)] hover:bg-[var(--accent)] hover:text-[var(--primary)] transition-all shadow-sm"
        >
          <Bell size={20} className={totalCount > 0 ? "text-rose-500" : ""} />
          {totalCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-rose-500 text-white text-[10px] font-black rounded-full flex items-center justify-center border-2 border-[var(--bg)]">
              {totalCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-96 p-0 mr-4 mt-2 bg-[var(--card)] border border-[var(--border)] shadow-xl" align="end">
        <div className="flex justify-between items-center p-3 border-b border-[var(--border)]">
          <h3 className="font-bold text-[var(--text-main)] text-sm">Notificaciones</h3>
          {totalCount > 0 && (
            <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
              {totalCount} pendientes
            </Badge>
          )}
        </div>
        <div className="max-h-96 overflow-y-auto">
          {totalCount === 0 ? (
            <div className="p-8 text-center text-[var(--text-sec)] text-sm">
              <Bell size={32} className="mx-auto mb-2 opacity-20" />
              <p>No tienes notificaciones nuevas</p>
            </div>
          ) : (
            <div className="flex flex-col">
              {/* Pagos reportados en campo pendientes de validación */}
              {pendingReportedPayments.map((rp) => (
                <div
                  key={`rp-${rp.id}`}
                  className="p-3.5 border-b border-[var(--border)] hover:bg-[var(--bg)] cursor-pointer transition-colors"
                  onClick={() => navigate('/delivery-notes?reviewPayments=1')}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <p className="text-xs font-black text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                      <Banknote size={14} /> Pago Reportado en Campo
                    </p>
                    <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">
                      ${Number(rp.amount).toFixed(2)}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-sec)]">
                    <span className="font-bold text-[var(--text-main)]">
                      {rp.reportedBy?.fullName || 'Empleado'}
                    </span>{' '}
                    reportó pago ({rp.paymentMethod}) del albarán{' '}
                    <span className="font-bold text-[var(--primary)]">
                      {rp.deliveryNote?.number || `#${rp.deliveryNoteId}`}
                    </span>
                    {rp.customer?.name ? ` — ${rp.customer.name}` : ''}.
                  </p>
                  <p className="text-[10px] text-[var(--text-sec)] mt-1.5 opacity-75">
                    {new Date(rp.reportedAt).toLocaleString('es-SV')} • Pendiente de validación
                  </p>
                </div>
              ))}

              {/* Solicitudes de cierre de caja */}
              {visibleRequests.map((req) => (
                <div
                  key={`shift-${req.id}`}
                  className="p-3.5 border-b border-[var(--border)] hover:bg-[var(--bg)] cursor-pointer transition-colors"
                  onClick={() => {
                    handleDismissShift(req.id);
                    navigate('/finance?tab=shifts');
                  }}
                >
                  <p className="text-xs font-black text-[var(--text-main)] mb-1 flex items-center gap-1.5">
                    <ShieldAlert size={14} className="text-amber-500" />
                    Solicitud de Cierre de Caja
                  </p>
                  <p className="text-xs text-[var(--text-sec)]">
                    El cajero <span className="font-bold text-[var(--primary)]">{req.user?.fullName}</span> ha solicitado cerrar su turno.
                  </p>
                  <p className="text-[10px] text-[var(--text-sec)] mt-1.5 opacity-70">
                    {new Date(req.closeRequestedAt).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
