// Member 1 - Module 3: Online Payment (Stripe test mode) - patient pages, receipt and owner list
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { fullDateTime, taka } from '../../lib/format';
import OwnerGate from '../../components/OwnerGate';
import { Badge, Button, Card, EmptyState, ErrorBox, InfoRows, LinkButton, Loading, Modal, Notice, PageHeader, Table } from '../../components/ui';

const PAY_TONE = { Unpaid: 'gray', PayAtPharmacy: 'amber', AdvancePaid: 'blue', Paid: 'green', Refunded: 'blue' };
const PAY_LABEL = { Unpaid: 'Unpaid', PayAtPharmacy: 'Pay at pharmacy', AdvancePaid: 'Advance paid', Paid: 'Paid', Refunded: 'Refunded' };
const TX_TONE = { Pending: 'gray', Success: 'green', Failed: 'red', Cancelled: 'amber', Refunded: 'blue' };

const payLabel = (status, amountPaid) => (status === 'PayAtPharmacy' && amountPaid > 0 ? 'Advance paid, rest at pharmacy' : PAY_LABEL[status] || status);
export const PayBadge = ({ status, amountPaid }) => <Badge tone={PAY_TONE[status]}>{payLabel(status, amountPaid)}</Badge>;
const TxBadge = ({ status }) => <Badge tone={TX_TONE[status]}>{status}</Badge>;

/** Payment status on the patient's and the owner's reservation page. `reservation` comes from GET /reservations/:id. */
export function PaymentCard({ reservation: r, owner }) {
  const p = r.payment;
  const open = ['Pending', 'Confirmed', 'ReadyForPickup'].includes(r.status);
  return (
    <Card title="Payment" action={<PayBadge status={p.status} amountPaid={p.amountPaid} />}>
      <InfoRows rows={[
        ['Total', taka(r.totalPrice)],
        ['Paid online', taka(p.amountPaid)],
        p.dueAtPharmacy > 0 ? ['To pay at pharmacy', taka(p.dueAtPharmacy)] : open && p.remaining > 0 && ['Remaining', taka(p.remaining)],
      ]} />
      {p.canPay && <LinkButton to={`/reservations/${r.id}/pay`} className="mt-3">Pay</LinkButton>}
      {!owner && r.status === 'Pending' && <p className="mt-2 text-sm text-slate-500">You can pay once the pharmacy confirms your reservation.</p>}
      {owner && p.amountPaid > 0 && <LinkButton to="/owner/payments" size="sm" variant="secondary" className="mt-3">View or refund in Payments</LinkButton>}
    </Card>
  );
}

/** Patient: reservations that can be paid (/payments) */
export function MyPayments() {
  const { data, error, loading, reload } = useApi('/payments/my-reservations');
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (loading || !data) return <Loading />;
  return (
    <>
      <PageHeader title="My payments" subtitle="Pay an advance or the full amount for confirmed reservations, or choose to pay at the pharmacy." />
      {data.length === 0 ? (
        <EmptyState icon="💳" title="Nothing to pay yet">Once a pharmacy confirms your reservation, you can pay for it here.</EmptyState>
      ) : (
        <Table head={['Reservation', 'Medicine', 'Pharmacy', 'Total', 'Paid', 'Payment', '']}>
          {data.map((r) => (
            <tr key={r.id}>
              <td className="px-5 py-3 font-semibold">{r.code}<p className="text-xs font-normal text-slate-500">{r.status}</p></td>
              <td className="px-5 py-3">{r.medicine?.brandName} x{r.quantity}</td>
              <td className="px-5 py-3">{r.pharmacy?.name}</td>
              <td className="px-5 py-3">{taka(r.totalPrice)}</td>
              <td className="px-5 py-3">{taka(r.amountPaid)}</td>
              <td className="px-5 py-3"><PayBadge status={r.paymentStatus} amountPaid={r.amountPaid} /></td>
              <td className="px-5 py-3"><LinkButton size="sm" variant={r.options.canPayOnline ? 'primary' : 'secondary'} to={`/reservations/${r.id}/pay`}>{r.options.canPayOnline ? 'Pay' : 'View'}</LinkButton></td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}

function PaymentsTable({ payments }) {
  if (!payments.length) return null;
  return (
    <Card title="Payment attempts">
      <Table head={['Date', 'Type', 'Amount', 'Status', '']}>
        {payments.map((p) => (
          <tr key={p._id}>
            <td className="px-5 py-3">{fullDateTime(p.createdAt)}</td>
            <td className="px-5 py-3 capitalize">{p.type}</td>
            <td className="px-5 py-3">{taka(p.amount)}</td>
            <td className="px-5 py-3"><TxBadge status={p.status} /></td>
            <td className="px-5 py-3"><Link className="text-brand-700 underline" to={`/payments/${p._id}`}>Receipt</Link></td>
          </tr>
        ))}
      </Table>
    </Card>
  );
}

/** Patient: choose advance / full / pay at pharmacy (/reservations/:id/pay) */
export function PayReservation() {
  const { id } = useParams();
  const { data, error, loading, reload } = useApi(`/reservations/${id}/payment`);
  const [busy, setBusy] = useState(null);
  const [actionError, setActionError] = useState(null);

  async function pay(type) {
    setBusy(type);
    setActionError(null);
    try {
      const res = await api(`/reservations/${id}/payment`, { method: 'POST', body: { type } });
      window.location.href = res.gatewayUrl; // leave our site for the Stripe payment page
    } catch (err) {
      setActionError(err);
      setBusy(null);
    }
  }

  async function payLater() {
    setBusy('pharmacy');
    setActionError(null);
    try {
      await api(`/reservations/${id}/pay-at-pharmacy`, { method: 'POST' });
      reload();
    } catch (err) {
      setActionError(err);
    } finally {
      setBusy(null);
    }
  }

  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (loading || !data) return <Loading />;
  const { reservation: r, options: o } = data;

  return (
    <>
      <PageHeader crumbs={[{ label: 'My payments', to: '/payments' }, { label: r.code }]} title={`Pay for reservation ${r.code}`} badge={<PayBadge status={r.paymentStatus} amountPaid={r.amountPaid} />} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Reservation">
          <InfoRows rows={[
            ['Medicine', `${r.medicine?.brandName} ${r.medicine?.strength || ''}`],
            ['Pharmacy', r.pharmacy?.name],
            ['Quantity', `${r.quantity} x ${taka(r.unitPrice)}`],
            ['Pickup', fullDateTime(r.pickupAt)],
            ['Reservation status', r.status],
            ['Total', taka(o.total)],
            ['Already paid', taka(o.paid)],
            ['Remaining', taka(o.remaining)],
            r.dueAtPharmacy > 0 && ['To pay at pharmacy', taka(r.dueAtPharmacy)],
          ]} />
        </Card>
        <Card title="Choose how to pay">
          <div className="space-y-3">
            {o.advance && (
              <Button className="w-full" variant="secondary" loading={busy === 'advance'} disabled={Boolean(busy)} onClick={() => pay('advance')}>
                Pay advance - {taka(o.advance)}
              </Button>
            )}
            {o.full && (
              <Button className="w-full" loading={busy === 'full'} disabled={Boolean(busy)} onClick={() => pay('full')}>
                Pay {o.paid > 0 ? 'remaining' : 'full amount'} - {taka(o.full)}
              </Button>
            )}
            {o.canPayAtPharmacy && (
              <Button className="w-full" variant="ghost" loading={busy === 'pharmacy'} disabled={Boolean(busy)} onClick={payLater}>{o.paid > 0 ? `Pay the remaining ${taka(o.remaining)} at the pharmacy` : 'Pay at pharmacy instead'}</Button>
            )}
            {!o.full && !o.advance && r.paymentStatus !== 'PayAtPharmacy' && (
              <Notice tone={r.paymentStatus === 'Paid' ? 'green' : 'amber'}>
                {r.paymentStatus === 'Paid' ? 'This reservation is fully paid.'
                  : o.remaining > 0 && o.remaining < o.minOnline ? `Online payment needs at least ${taka(o.minOnline, 0)}. Please pay ${o.paid > 0 ? 'the rest ' : ''}at the pharmacy.`
                    : 'Online payment opens once the pharmacy confirms your reservation.'}
              </Notice>
            )}
            {r.paymentStatus === 'PayAtPharmacy' && (
              <Notice tone="amber">You chose to pay {o.paid > 0 ? 'the remaining ' : ''}{taka(r.dueAtPharmacy)} at the pharmacy.{o.canPayOnline && ' You can still pay online above.'}</Notice>
            )}
            <ErrorBox error={actionError} />
            <p className="text-xs text-slate-500">Payments run on Stripe in <b>test mode</b>: no real money is charged.</p>
          </div>
        </Card>
      </div>
      <div className="mt-6"><PaymentsTable payments={data.payments} /></div>
    </>
  );
}

/** Result page the gateway returns to, doubles as the printable receipt (/payments/:id) */
export function PaymentReceipt() {
  const { id } = useParams();
  const { data, error, loading, reload } = useApi(`/payments/${id}`);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (loading || !data) return <Loading />;
  const { payment: p, reservation: r } = data;
  const banner = {
    Success: ['green', 'Payment successful', 'Your payment was received and your reservation is marked as paid.'],
    Failed: ['red', 'Payment failed', p.failReason || 'The payment did not go through. You can try again.'],
    Cancelled: ['amber', 'Payment cancelled', 'You cancelled the payment. Nothing was charged.'],
    Refunded: ['blue', 'Payment refunded', p.refundReason ? `${p.refundReason}, so this payment was refunded automatically.` : 'The pharmacy refunded this payment.'],
    Pending: ['amber', 'Payment pending', 'We are waiting for the payment gateway.'],
  }[p.status];
  const refundDue = p.status === 'Success' && p.refundReason;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      {refundDue ? (
        <Notice tone="amber" title="Refund in progress" className="print:hidden">{p.refundReason}, so this payment is being refunded. Open this page again later to check.</Notice>
      ) : (
        <Notice tone={banner[0]} title={banner[1]} className="print:hidden">{banner[2]}</Notice>
      )}
      <Card title="Payment receipt" action={<TxBadge status={p.status} />}>
        <InfoRows rows={[
          ['Transaction ID', <span key="t" className="font-mono">{p.tranId}</span>],
          ['Gateway transaction', p.paymentIntentId || '-'],
          ['Amount', taka(p.amount)],
          ['Type', p.type === 'advance' ? 'Advance' : 'Full / remaining amount'],
          ['Method', p.cardType || '-'],
          ['Status', p.status],
          ['Date', fullDateTime(p.paidAt || p.createdAt)],
          ...(p.refundReason ? [['Refund reason', p.refundReason]] : []),
          ...(p.refundedAt ? [['Refunded', fullDateTime(p.refundedAt)]] : []),
          ['Reservation', r.code],
          ['Medicine', `${r.medicine?.brandName} x${r.quantity}`],
          ['Pharmacy', r.pharmacy?.name],
          ['Reservation total', taka(r.totalPrice)],
          ['Total paid so far', taka(r.amountPaid)],
          r.dueAtPharmacy > 0 && ['To pay at pharmacy', taka(r.dueAtPharmacy)],
          ['Payment status', payLabel(r.paymentStatus, r.amountPaid)],
        ]} />
      </Card>
      <div className="flex flex-wrap gap-3 print:hidden">
        <Button variant="secondary" onClick={() => window.print()}>Print receipt</Button>
        <LinkButton to={`/reservations/${r.id}/pay`}>{p.status === 'Success' || p.refundReason ? 'Back to reservation' : 'Try again'}</LinkButton>
      </div>
    </div>
  );
}

/** Owner: payments received, with refund (/owner/payments) */
export function OwnerPayments() {
  const { data, error, loading, reload } = useApi('/owner/payments');
  const [refunding, setRefunding] = useState(null);
  const [busy, setBusy] = useState(false);
  const [refundError, setRefundError] = useState(null);

  async function confirmRefund() {
    setBusy(true);
    setRefundError(null);
    try {
      await api(`/owner/payments/${refunding.id}/refund`, { method: 'POST' });
      setRefunding(null);
      reload();
    } catch (err) {
      setRefundError(err);
    } finally {
      setBusy(false);
    }
  }

  if (error) return <OwnerGate error={error} onRetry={reload} />;
  if (loading || !data) return <Loading />;
  return (
    <>
      <PageHeader title="Payments" subtitle="Online payments for your reservations (Stripe test mode)." />
      {data.length === 0 ? <EmptyState icon="💳" title="No payments yet" /> : (
        <Table head={['Date', 'Reservation', 'Patient', 'Type', 'Amount', 'Method', 'Status', '']}>
          {data.map((p) => (
            <tr key={p.id}>
              <td className="px-5 py-3">{fullDateTime(p.paidAt || p.createdAt)}<p className="font-mono text-xs text-slate-500">{p.tranId}</p></td>
              <td className="px-5 py-3">{p.reservation?.code}<p className="text-xs text-slate-500">{p.reservation?.medicine}</p></td>
              <td className="px-5 py-3">{p.patient}</td>
              <td className="px-5 py-3 capitalize">{p.type}</td>
              <td className="px-5 py-3 font-medium">{taka(p.amount)}</td>
              <td className="px-5 py-3">{p.cardType || '-'}</td>
              <td className="px-5 py-3"><TxBadge status={p.status} /></td>
              <td className="px-5 py-3">
                {p.status === 'Success' && <Button size="sm" variant="danger" onClick={() => { setRefundError(null); setRefunding(p); }}>Refund</Button>}
              </td>
            </tr>
          ))}
        </Table>
      )}
      <Modal
        open={Boolean(refunding)}
        title="Refund this payment?"
        onClose={() => setRefunding(null)}
        footer={<>
          <Button variant="secondary" onClick={() => setRefunding(null)}>Cancel</Button>
          <Button variant="dangerSolid" loading={busy} onClick={confirmRefund}>Refund {refunding && taka(refunding.amount)}</Button>
        </>}
      >
        {refunding && <p className="text-sm text-slate-600">{taka(refunding.amount)} for reservation {refunding.reservation?.code} goes back to {refunding.patient} through Stripe (test mode).</p>}
        <ErrorBox error={refundError} className="mt-4" />
      </Modal>
    </>
  );
}
