import { api, useApi } from '@/api';
import { Badge } from '@/components/ui/misc';

/** Ticket 17: shows when a bill is on payment hold (pending) or its difference was rejected. */
export function PaymentHoldBadge({ billId }: { billId: string }) {
  const { data } = useApi(() => api.procurement.paymentHold(billId), [billId]);
  if (!data?.onHold) return null;
  return <Badge tone={data.status === 'REJECTED' ? 'bad' : 'warn'}>{data.status === 'REJECTED' ? 'Payment refused: difference rejected' : 'On payment hold'}</Badge>;
}
