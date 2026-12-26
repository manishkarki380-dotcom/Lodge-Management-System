import { npr, fmtFull, itemsTotal, roomLines, billOf } from '../lib.js'
// Read-only bill to show the customer. No edit controls, no internal actions.
export default function FinalBill({ b, close }) {
  const done = b.status === 'checked_out'
  const items = [...(b.booking_items || [])].sort((x, y) => new Date(x.added_at) - new Date(y.added_at))
  const lines = roomLines(b, b.checked_out_at || b.expected_checkout)
  const roomSum = lines.reduce((a, r) => a + r.total, 0), grand = billOf(b)
  const adjust = (done ? grand - itemsTotal(items) : Number(b.estimated_bill)) - roomSum
  const paid = b.payments.reduce((a, p) => a + +p.amount, 0)
  return (<div className="fixed inset-0 z-[60] bg-paper overflow-auto p-3">
    <div className="receipt max-w-md mx-auto bg-white rounded-3xl shadow-xl overflow-hidden" style={{ display: 'block', position: 'relative' }}>
      <div className="bg-gradient-to-br from-pine to-pine-dark text-white p-6 text-center">
        <p className="text-[11px] tracking-widest uppercase text-gold font-bold">{done ? 'Final bill' : 'Bill so far'}</p>
        <h2 className="!text-white text-2xl mt-1">Himalayan Hotel & Lodge</h2>
        <p className="text-white/70 text-sm">Basantapur, Terhathum, Nepal</p>
      </div>
      <div className="p-5 text-sm">
        <div className="grid grid-cols-2 gap-y-3 gap-x-4">
          <div><div className="text-xs text-slate2">Bill no.</div><b>{b.reg_no}</b></div>
          <div><div className="text-xs text-slate2">Guest / group</div><b>{b.guests?.full_name}</b></div>
          <div><div className="text-xs text-slate2">Rooms</div><b>{lines.map(l => l.room).join(', ')}</b></div>
          <div><div className="text-xs text-slate2">Guests</div><b>{b.adults + b.children}</b>{b.children > 0 && <span className="text-slate2"> ({b.adults} adults, {b.children} children)</span>}</div>
          <div><div className="text-xs text-slate2">Check-in</div><b>{fmtFull(b.check_in_at)}</b></div>
          <div><div className="text-xs text-slate2">{done ? 'Check-out' : 'Expected check-out'}</div><b>{fmtFull(b.checked_out_at || b.expected_checkout)}</b></div>
        </div>

        <h3 className="mt-6 mb-1">Room charges</h3>
        {lines.map(l => <div key={l.room} className="flex justify-between py-2 border-t border-line">
          <span>Room {l.room}<span className="text-slate2"> · {npr(l.rate)} × {l.nights} night{l.nights > 1 ? 's' : ''}</span></span><b>{npr(l.total)}</b></div>)}
        {Math.abs(adjust) > 0.5 && <div className="flex justify-between py-2 border-t border-line"><span className="text-slate2">Adjustment</span><b>{npr(adjust)}</b></div>}

        {items.length > 0 && <>
          <h3 className="mt-6 mb-1">Items</h3>
          {items.map(i => <div key={i.id} className="flex justify-between gap-3 py-2 border-t border-line">
            <div><div>{i.item_name}{i.guest_label && <span className="text-slate2"> · {i.guest_label}</span>}</div>
              <div className="text-xs text-slate2">{i.quantity} × {npr(i.unit_price)}</div></div>
            <b className="shrink-0">{npr(i.unit_price * i.quantity)}</b></div>)}
        </>}

        <div className="mt-5 pt-4 border-t-2 border-pine/25 flex justify-between items-center">
          <span className="font-bold text-pine-dark text-base">Grand total</span><b className="font-display text-3xl text-pine-dark">{npr(grand)}</b></div>
        <div className="flex justify-between mt-3"><span className="text-slate2">Received</span><b>{npr(paid)}</b></div>
        <div className="flex justify-between mt-1"><span className="text-slate2">Balance due</span><b className={grand - paid > 0 ? 'text-rhodo' : 'text-ok'}>{npr(grand - paid)}</b></div>
        {!done && <p className="mt-4 text-xs text-slate2 text-center">Stay still in progress. Charges may change before check-out.</p>}
        <p className="mt-5 text-center text-slate2">Thank you for staying with us.</p>
      </div>
    </div>
    <div className="no-print max-w-md mx-auto flex gap-3 mt-4 pb-6">
      <button className="btn flex-1" onClick={() => window.print()}>Print or save as PDF</button>
      <button className="btn btn-ghost" onClick={close}>Back</button>
    </div>
  </div>)
}
