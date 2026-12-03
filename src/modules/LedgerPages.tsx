import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Plus, Trash2, X, Package, Pencil } from 'lucide-react'
import './modules.css'
type LineKind = 'sale' | 'saleReturn' | 'purchase' | 'purchaseReturn'
type DocumentKind = LineKind | 'collection' | 'payment'

interface LedgerLine {
  productId: string
  name: string
  qty: number
  price: number
}

interface LedgerDoc {
  id: string
  kind: DocumentKind
  no: string
  date: string
  partyId: string
  partyName: string
  lines: LedgerLine[]
  discount: number
  total: number
  paid: number
  note: string
}

interface Party {
  id: string
  name: string
  phone: string
}

interface Product {
  id: string
  name: string
  sku: string
  unit: string
  buyPrice: number
  sellPrice: number
  openingStock: number
  minStock: number
}

const kindLabel: Record<DocumentKind, string> = {
  sale: 'বিক্রয়',
  saleReturn: 'বিক্রয় ফেরত',
  purchase: 'ক্রয়',
  purchaseReturn: 'ক্রয় ফেরত',
  collection: 'বাকি আদায়',
  payment: 'বাকি পরিশোধ',
}

const fmtNum = (value: number) =>
  new Intl.NumberFormat('bn-BD', { maximumFractionDigits: 2 }).format(value)
const fmtMoney = (value: number) => `৳${fmtNum(value)}`
const fmtDate = (value: string) =>
  new Intl.DateTimeFormat('bn-BD').format(new Date(`${value}T00:00:00`))
const today = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function nextNo(kind: DocumentKind, docs: LedgerDoc[]) {
  const prefix: Record<DocumentKind, string> = {
    sale: 'SAL',
    saleReturn: 'SR',
    purchase: 'PUR',
    purchaseReturn: 'PR',
    collection: 'COL',
    payment: 'PAY',
  }
  const count = docs.filter(doc => doc.kind === kind).length + 1
  return `${prefix[kind]}-${String(count).padStart(4, '0')}`
}

function stockOf(product: Product, docs: LedgerDoc[]) {
  return docs.reduce((stock, doc) => {
    const quantity = doc.lines
      .filter(line => line.productId === product.id)
      .reduce((sum, line) => sum + line.qty, 0)
    if (doc.kind === 'purchase' || doc.kind === 'saleReturn') return stock + quantity
    if (doc.kind === 'sale' || doc.kind === 'purchaseReturn') return stock - quantity
    return stock
  }, product.openingStock)
}

function partyDue(partyId: string, docs: LedgerDoc[], side: 'customer' | 'supplier') {
  return docs.reduce((due, doc) => {
    if (doc.partyId !== partyId) return due
    if (side === 'customer') {
      if (doc.kind === 'sale') return due + doc.total - doc.paid
      if (doc.kind === 'saleReturn' || doc.kind === 'collection') return due - doc.total
    } else {
      if (doc.kind === 'purchase') return due + doc.total - doc.paid
      if (doc.kind === 'purchaseReturn' || doc.kind === 'payment') return due - doc.total
    }
    return due
  }, 0)
}

/* ---------------------------------------------------------------
   বিক্রয় / ক্রয় / রিটার্ন পেজ
---------------------------------------------------------------- */

const META: Record<
  LineKind,
  { sub: string; party: string; walkIn: string; paid: string; isSale: boolean }
> = {
  sale: {
    sub: 'পণ্য বিক্রির ইনভয়েস তৈরি করুন',
    party: 'কাস্টমার',
    walkIn: 'নগদ কাস্টমার',
    paid: 'এখন পাওয়া টাকা',
    isSale: true,
  },
  saleReturn: {
    sub: 'কাস্টমারের ফেরত দেওয়া পণ্য',
    party: 'কাস্টমার',
    walkIn: 'নগদ কাস্টমার',
    paid: 'নগদ ফেরত দেওয়া হয়েছে',
    isSale: true,
  },
  purchase: {
    sub: 'সাপ্লায়ারের কাছ থেকে পণ্য কেনা',
    party: 'সাপ্লায়ার',
    walkIn: 'নগদ সাপ্লায়ার',
    paid: 'এখন দেওয়া টাকা',
    isSale: false,
  },
  purchaseReturn: {
    sub: 'সাপ্লায়ারকে ফেরত দেওয়া পণ্য',
    party: 'সাপ্লায়ার',
    walkIn: 'নগদ সাপ্লায়ার',
    paid: 'নগদ ফেরত পাওয়া গেছে',
    isSale: false,
  },
}

interface FormLine {
  key: string
  productId: string
  qty: string
  price: string
}

function newLine(): FormLine {
  return { key: crypto.randomUUID(), productId: '', qty: '1', price: '' }
}

interface DocumentPageProps {
  kind: LineKind
  docs: LedgerDoc[]
  products: Product[]
  parties: Party[]
  startOpen: boolean
  onSave: (doc: LedgerDoc) => void
  onDelete: (id: string) => void
  onGoStock: () => void
}

export function DocumentPage({
  kind,
  docs,
  products,
  parties,
  startOpen,
  onSave,
  onDelete,
  onGoStock,
}: DocumentPageProps) {
  const meta = META[kind]
  const [open, setOpen] = useState(startOpen)
  const [partyId, setPartyId] = useState('')
  const [date, setDate] = useState(today())
  const [lines, setLines] = useState<FormLine[]>([newLine()])
  const [discount, setDiscount] = useState('')
  const [paid, setPaid] = useState('')
  const [paidTouched, setPaidTouched] = useState(false)
  const [note, setNote] = useState('')

  const stockMap = useMemo(() => {
    const map = new Map<string, number>()
    products.forEach(p => map.set(p.id, stockOf(p, docs)))
    return map
  }, [products, docs])

  const kindDocs = useMemo(() => docs.filter(d => d.kind === kind), [docs, kind])

  const subtotal = lines.reduce(
    (sum, l) => sum + (Number(l.qty) || 0) * (Number(l.price) || 0),
    0,
  )
  const discountNum = Number(discount) || 0
  const total = Math.max(0, subtotal - discountNum)
  const paidNum = paidTouched ? Number(paid) || 0 : total
  const due = total - paidNum

  function updateLine(key: string, patch: Partial<FormLine>) {
    setLines(prev => prev.map(l => (l.key === key ? { ...l, ...patch } : l)))
  }

  function chooseProduct(key: string, productId: string) {
    const product = products.find(p => p.id === productId)
    updateLine(key, {
      productId,
      price: product ? String(meta.isSale ? product.sellPrice : product.buyPrice) : '',
    })
  }

  function resetForm() {
    setPartyId('')
    setDate(today())
    setLines([newLine()])
    setDiscount('')
    setPaid('')
    setPaidTouched(false)
    setNote('')
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const chosen = lines.filter(l => l.productId)
    if (chosen.length === 0) {
      alert('অন্তত একটি পণ্য নির্বাচন করুন।')
      return
    }
    for (const l of chosen) {
      if (!(Number(l.qty) > 0)) {
        alert('প্রতিটি পণ্যের পরিমাণ ০ এর বেশি হতে হবে।')
        return
      }
      if (Number(l.price) < 0 || l.price === '') {
        alert('প্রতিটি পণ্যের দাম লিখুন।')
        return
      }
    }
    if (discountNum < 0 || discountNum > subtotal) {
      alert('ডিসকাউন্ট সঠিক নয়।')
      return
    }
    if (total <= 0) {
      alert('মোট টাকা ০ এর বেশি হতে হবে।')
      return
    }
    if (paidNum < 0 || paidNum > total) {
      alert('পরিশোধিত টাকা মোট টাকার বেশি বা ঋণাত্মক হতে পারবে না।')
      return
    }
    if (due > 0 && !partyId) {
      alert(`বাকি রাখতে হলে ${meta.party} নির্বাচন করুন।`)
      return
    }

    if (kind === 'sale' || kind === 'purchaseReturn') {
      const need = new Map<string, number>()
      chosen.forEach(l => need.set(l.productId, (need.get(l.productId) ?? 0) + Number(l.qty)))
      for (const [id, qty] of need) {
        const available = stockMap.get(id) ?? 0
        if (qty > available) {
          const name = products.find(p => p.id === id)?.name ?? ''
          if (!confirm(`"${name}" এর স্টক ${fmtNum(available)}, কিন্তু ${fmtNum(qty)} দেওয়া হয়েছে। তবুও সংরক্ষণ করবেন?`)) {
            return
          }
        }
      }
    }

    const party = parties.find(p => p.id === partyId)
    const doc: LedgerDoc = {
      id: crypto.randomUUID(),
      kind,
      no: nextNo(kind, docs),
      date,
      partyId,
      partyName: party?.name ?? meta.walkIn,
      lines: chosen.map(l => ({
        productId: l.productId,
        name: products.find(p => p.id === l.productId)?.name ?? '',
        qty: Number(l.qty),
        price: Number(l.price),
      })),
      discount: discountNum,
      total,
      paid: paidNum,
      note: note.trim(),
    }

    onSave(doc)
    resetForm()
    setOpen(false)
  }

  const listTotal = kindDocs.reduce((s, d) => s + d.total, 0)
  const listDue = kindDocs.reduce((s, d) => s + (d.total - d.paid), 0)

  return (
    <section className="panel mx-panel">
      <div className="panel-header">
        <div>
          <h3>{kindLabel[kind]}</h3>
          <p>{meta.sub}</p>
        </div>
        <button
          type="button"
          className="primary-action"
          onClick={() => setOpen(value => !value)}
        >
          {open ? <X size={16} /> : <Plus size={16} />}
          {open ? 'বন্ধ করুন' : `নতুন ${kindLabel[kind]}`}
        </button>
      </div>

      {open && (
        <form className="mx-form" onSubmit={handleSubmit}>
          {products.length === 0 ? (
            <div className="mx-notice">
              <Package size={20} />
              <div>
                <strong>আগে পণ্য যোগ করুন</strong>
                <p>বিক্রয় বা ক্রয়ের জন্য "পণ্য ও স্টক" পেজে অন্তত একটি পণ্য যোগ করতে হবে।</p>
                <button type="button" className="secondary-action" onClick={onGoStock}>
                  পণ্য যোগ করতে যান
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="mx-row">
                <label className="form-label">
                  {meta.party}
                  <select
                    className="form-input"
                    value={partyId}
                    onChange={e => setPartyId(e.target.value)}
                  >
                    <option value="">{meta.walkIn}</option>
                    {parties.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                        {p.phone ? ` (${p.phone})` : ''}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="form-label">
                  তারিখ
                  <input
                    className="form-input"
                    type="date"
                    value={date}
                    onChange={e => setDate(e.target.value)}
                    required
                  />
                </label>
              </div>

              <div className="mx-lines">
                <div className="mx-line mx-line-head">
                  <span>পণ্য</span>
                  <span>পরিমাণ</span>
                  <span>দাম</span>
                  <span>মোট</span>
                  <span />
                </div>
                {lines.map(l => {
                  const product = products.find(p => p.id === l.productId)
                  return (
                    <div className="mx-line" key={l.key}>
                      <div>
                        <select
                          className="form-input"
                          value={l.productId}
                          onChange={e => chooseProduct(l.key, e.target.value)}
                        >
                          <option value="">পণ্য নির্বাচন করুন</option>
                          {products.map(p => (
                            <option key={p.id} value={p.id}>
                              {p.name} (স্টক: {fmtNum(stockMap.get(p.id) ?? 0)})
                            </option>
                          ))}
                        </select>
                      </div>
                      <input
                        className="form-input"
                        type="number"
                        min="0"
                        step="any"
                        value={l.qty}
                        onChange={e => updateLine(l.key, { qty: e.target.value })}
                        aria-label="পরিমাণ"
                      />
                      <input
                        className="form-input"
                        type="number"
                        min="0"
                        step="any"
                        value={l.price}
                        onChange={e => updateLine(l.key, { price: e.target.value })}
                        aria-label="দাম"
                      />
                      <strong className="mx-line-total">
                        {fmtMoney((Number(l.qty) || 0) * (Number(l.price) || 0))}
                        {product ? <small>{product.unit}</small> : null}
                      </strong>
                      <button
                        type="button"
                        className="delete-button"
                        onClick={() =>
                          setLines(prev => (prev.length > 1 ? prev.filter(x => x.key !== l.key) : prev))
                        }
                        aria-label="লাইন মুছুন"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  )
                })}
                <button
                  type="button"
                  className="secondary-action mx-add-line"
                  onClick={() => setLines(prev => [...prev, newLine()])}
                >
                  <Plus size={16} /> আরেকটি পণ্য
                </button>
              </div>

              <div className="mx-row">
                <label className="form-label">
                  ডিসকাউন্ট (৳)
                  <input
                    className="form-input"
                    type="number"
                    min="0"
                    step="any"
                    value={discount}
                    onChange={e => setDiscount(e.target.value)}
                    placeholder="০"
                  />
                </label>
                <label className="form-label">
                  {meta.paid} (৳)
                  <input
                    className="form-input"
                    type="number"
                    min="0"
                    step="any"
                    value={paidTouched ? paid : String(total)}
                    onChange={e => {
                      setPaidTouched(true)
                      setPaid(e.target.value)
                    }}
                  />
                </label>
              </div>

              <label className="form-label">
                নোট
                <input
                  className="form-input"
                  value={note}
                  onChange={e => setNote(e.target.value)}
                  placeholder="ঐচ্ছিক"
                />
              </label>

              <div className="mx-summary">
                <div><span>সাবটোটাল</span><strong>{fmtMoney(subtotal)}</strong></div>
                <div><span>ডিসকাউন্ট</span><strong>{fmtMoney(discountNum)}</strong></div>
                <div><span>মোট</span><strong>{fmtMoney(total)}</strong></div>
                <div className={due > 0 ? 'mx-due' : ''}>
                  <span>বাকি</span><strong>{fmtMoney(Math.max(0, due))}</strong>
                </div>
              </div>

              <button type="submit" className="primary-action mx-submit">
                সংরক্ষণ করুন
              </button>
            </>
          )}
        </form>
      )}

      <div className="mx-stats">
        <div><span>মোট এন্ট্রি</span><strong>{fmtNum(kindDocs.length)} টি</strong></div>
        <div><span>মোট টাকা</span><strong>{fmtMoney(listTotal)}</strong></div>
        <div><span>মোট বাকি</span><strong>{fmtMoney(listDue)}</strong></div>
      </div>

      {kindDocs.length === 0 ? (
        <div className="empty-module">
          <div className="empty-icon"><Package size={28} /></div>
          <h3>এখনো কোনো {kindLabel[kind]} নেই</h3>
          <p>উপরের বাটনে চাপ দিয়ে নতুন এন্ট্রি যোগ করুন।</p>
        </div>
      ) : (
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>নম্বর ও তারিখ</th>
                <th>{meta.party}</th>
                <th>পণ্য</th>
                <th>মোট</th>
                <th>পরিশোধ</th>
                <th>বাকি</th>
                <th>অ্যাকশন</th>
              </tr>
            </thead>
            <tbody>
              {kindDocs.map(d => (
                <tr key={d.id}>
                  <td>
                    <strong>{d.no}</strong>
                    <br />
                    <span className="mx-muted">{fmtDate(d.date)}</span>
                  </td>
                  <td>{d.partyName}</td>
                  <td className="mx-items">
                    {d.lines.map(l => `${l.name} × ${fmtNum(l.qty)}`).join(', ')}
                  </td>
                  <td>{fmtMoney(d.total)}</td>
                  <td>{fmtMoney(d.paid)}</td>
                  <td className={d.total - d.paid > 0 ? 'expense-text' : ''}>
                    {fmtMoney(d.total - d.paid)}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="delete-button"
                      onClick={() => onDelete(d.id)}
                      title="মুছে ফেলুন"
                      aria-label="মুছে ফেলুন"
                    >
                      <Trash2 size={17} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

/* ---------------------------------------------------------------
   বাকি আদায় (কাস্টমার) / বাকি পরিশোধ (সাপ্লায়ার)
---------------------------------------------------------------- */

interface CollectionPageProps {
  kind: 'collection' | 'payment'
  docs: LedgerDoc[]
  parties: Party[]
  onSave: (doc: LedgerDoc) => void
  onDelete: (id: string) => void
}

export function CollectionPage({ kind, docs, parties, onSave, onDelete }: CollectionPageProps) {
  const side = kind === 'collection' ? 'customer' : 'supplier'
  const partyWord = side === 'customer' ? 'কাস্টমার' : 'সাপ্লায়ার'

  const [partyId, setPartyId] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today())
  const [note, setNote] = useState('')

  const rows = useMemo(
    () =>
      parties
        .map(p => ({ party: p, due: partyDue(p.id, docs, side) }))
        .filter(r => Math.abs(r.due) > 0.0001)
        .sort((a, b) => b.due - a.due),
    [parties, docs, side],
  )
  const totalDue = rows.reduce((s, r) => s + r.due, 0)
  const kindDocs = docs.filter(d => d.kind === kind)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = Number(amount)
    const party = parties.find(p => p.id === partyId)

    if (!party) {
      alert(`${partyWord} নির্বাচন করুন।`)
      return
    }
    if (!(value > 0)) {
      alert('সঠিক টাকার পরিমাণ লিখুন।')
      return
    }
    const due = partyDue(party.id, docs, side)
    if (value > due && !confirm(`বাকি আছে ${fmtMoney(due)}, কিন্তু আপনি ${fmtMoney(value)} লিখেছেন। তবুও সংরক্ষণ করবেন?`)) {
      return
    }

    onSave({
      id: crypto.randomUUID(),
      kind,
      no: nextNo(kind, docs),
      date,
      partyId: party.id,
      partyName: party.name,
      lines: [],
      discount: 0,
      total: value,
      paid: value,
      note: note.trim(),
    })
    setAmount('')
    setNote('')
    setPartyId('')
  }

  return (
    <section className="panel mx-panel">
      <div className="panel-header">
        <div>
          <h3>{kindLabel[kind]}</h3>
          <p>
            {side === 'customer'
              ? 'কাস্টমারের কাছ থেকে বাকি টাকা আদায় করুন'
              : 'সাপ্লায়ারের বাকি টাকা পরিশোধ করুন'}
          </p>
        </div>
      </div>

      <div className="mx-stats">
        <div><span>{side === 'customer' ? 'মোট পাওনা' : 'মোট দেনা'}</span><strong>{fmtMoney(totalDue)}</strong></div>
        <div><span>বাকি আছে এমন {partyWord}</span><strong>{fmtNum(rows.filter(r => r.due > 0).length)} জন</strong></div>
      </div>

      <form className="mx-form" onSubmit={handleSubmit}>
        <div className="mx-row">
          <label className="form-label">
            {partyWord}
            <select className="form-input" value={partyId} onChange={e => setPartyId(e.target.value)}>
              <option value="">{partyWord} নির্বাচন করুন</option>
              {parties.map(p => (
                <option key={p.id} value={p.id}>
                  {p.name} — বাকি {fmtMoney(partyDue(p.id, docs, side))}
                </option>
              ))}
            </select>
          </label>
          <label className="form-label">
            টাকার পরিমাণ (৳)
            <input className="form-input" type="number" min="0" step="any" value={amount} onChange={e => setAmount(e.target.value)} />
          </label>
        </div>
        <div className="mx-row">
          <label className="form-label">
            তারিখ
            <input className="form-input" type="date" value={date} onChange={e => setDate(e.target.value)} required />
          </label>
          <label className="form-label">
            নোট
            <input className="form-input" value={note} onChange={e => setNote(e.target.value)} placeholder="ঐচ্ছিক" />
          </label>
        </div>
        {parties.length === 0 && (
          <p className="mx-muted">আগে "{partyWord}" পেজ থেকে {partyWord} যোগ করুন।</p>
        )}
        <button type="submit" className="primary-action mx-submit">
          {kind === 'collection' ? 'আদায় সংরক্ষণ করুন' : 'পরিশোধ সংরক্ষণ করুন'}
        </button>
      </form>

      {rows.length > 0 && (
        <div className="table-wrapper mx-block">
          <table>
            <thead>
              <tr><th>{partyWord}</th><th>ফোন</th><th>বাকি</th></tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.party.id}>
                  <td><strong>{r.party.name}</strong></td>
                  <td>{r.party.phone || '—'}</td>
                  <td className={r.due > 0 ? 'expense-text' : 'income-text'}>{fmtMoney(r.due)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h4 className="mx-subtitle">সাম্প্রতিক {kindLabel[kind]}</h4>
      {kindDocs.length === 0 ? (
        <p className="mx-muted">এখনো কোনো এন্ট্রি নেই।</p>
      ) : (
        <div className="table-wrapper">
          <table>
            <thead>
              <tr><th>নম্বর ও তারিখ</th><th>{partyWord}</th><th>টাকা</th><th>নোট</th><th>অ্যাকশন</th></tr>
            </thead>
            <tbody>
              {kindDocs.map(d => (
                <tr key={d.id}>
                  <td><strong>{d.no}</strong><br /><span className="mx-muted">{fmtDate(d.date)}</span></td>
                  <td>{d.partyName}</td>
                  <td>{fmtMoney(d.total)}</td>
                  <td>{d.note || '—'}</td>
                  <td>
                    <button type="button" className="delete-button" onClick={() => onDelete(d.id)} aria-label="মুছে ফেলুন">
                      <Trash2 size={17} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

/* ---------------------------------------------------------------
   পণ্য ও স্টক
---------------------------------------------------------------- */

interface StockPageProps {
  products: Product[]
  docs: LedgerDoc[]
  onSave: (product: Product) => void
  onDelete: (id: string) => void
}

const emptyForm = {
  name: '',
  sku: '',
  unit: 'পিস',
  buyPrice: '',
  sellPrice: '',
  openingStock: '',
  minStock: '',
}

export function StockPage({ products, docs, onSave, onDelete }: StockPageProps) {
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  const rows = useMemo(
    () =>
      products.map(p => ({ product: p, stock: stockOf(p, docs) })),
    [products, docs],
  )

  const visible = rows.filter(r =>
    `${r.product.name} ${r.product.sku}`.toLowerCase().includes(query.trim().toLowerCase()),
  )
  const stockValue = rows.reduce((s, r) => s + r.stock * r.product.buyPrice, 0)
  const lowCount = rows.filter(r => r.stock <= r.product.minStock).length

  function set(field: keyof typeof emptyForm, value: string) {
    setForm(prev => ({ ...prev, [field]: value }))
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = form.name.trim()
    if (!name) {
      alert('পণ্যের নাম লিখুন।')
      return
    }
    const nums = [form.buyPrice, form.sellPrice, form.openingStock, form.minStock].map(v => Number(v || 0))
    if (nums.some(n => !Number.isFinite(n) || n < 0)) {
      alert('দাম ও স্টকের সংখ্যা সঠিক নয়।')
      return
    }
    onSave({
      id: editingId ?? crypto.randomUUID(),
      name,
      sku: form.sku.trim(),
      unit: form.unit.trim() || 'পিস',
      buyPrice: nums[0],
      sellPrice: nums[1],
      openingStock: nums[2],
      minStock: nums[3],
    })
    setForm(emptyForm)
    setEditingId(null)
  }

  function startEdit(p: Product) {
    setEditingId(p.id)
    setForm({
      name: p.name,
      sku: p.sku,
      unit: p.unit,
      buyPrice: String(p.buyPrice),
      sellPrice: String(p.sellPrice),
      openingStock: String(p.openingStock),
      minStock: String(p.minStock),
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function handleDelete(p: Product) {
    const used = docs.some(d => d.lines.some(l => l.productId === p.id))
    if (used) {
      alert('এই পণ্যের বিক্রয় বা ক্রয়ের হিসাব আছে, তাই মোছা যাবে না।')
      return
    }
    if (confirm(`"${p.name}" মুছে ফেলতে চান?`)) onDelete(p.id)
  }

  return (
    <section className="panel mx-panel">
      <div className="panel-header">
        <div>
          <h3>পণ্য ও স্টক</h3>
          <p>পণ্যের তালিকা, দাম ও বর্তমান মজুত</p>
        </div>
      </div>

      <div className="mx-stats">
        <div><span>মোট পণ্য</span><strong>{fmtNum(products.length)} টি</strong></div>
        <div><span>স্টকের মূল্য (কেনা দামে)</span><strong>{fmtMoney(stockValue)}</strong></div>
        <div><span>কম বা শেষ স্টক</span><strong>{fmtNum(lowCount)} টি</strong></div>
      </div>

      <form className="mx-form" onSubmit={handleSubmit}>
        <h4 className="mx-subtitle">{editingId ? 'পণ্য সম্পাদনা' : 'নতুন পণ্য যোগ করুন'}</h4>
        <div className="mx-row">
          <label className="form-label">
            পণ্যের নাম *
            <input className="form-input" value={form.name} onChange={e => set('name', e.target.value)} placeholder="যেমন: চিনি" />
          </label>
          <label className="form-label">
            কোড / SKU
            <input className="form-input" value={form.sku} onChange={e => set('sku', e.target.value)} placeholder="ঐচ্ছিক" />
          </label>
          <label className="form-label">
            একক
            <input className="form-input" value={form.unit} onChange={e => set('unit', e.target.value)} placeholder="পিস / কেজি" />
          </label>
        </div>
        <div className="mx-row">
          <label className="form-label">
            কেনা দাম (৳)
            <input className="form-input" type="number" min="0" step="any" value={form.buyPrice} onChange={e => set('buyPrice', e.target.value)} />
          </label>
          <label className="form-label">
            বিক্রয় মূল্য (৳)
            <input className="form-input" type="number" min="0" step="any" value={form.sellPrice} onChange={e => set('sellPrice', e.target.value)} />
          </label>
          <label className="form-label">
            প্রারম্ভিক স্টক
            <input className="form-input" type="number" min="0" step="any" value={form.openingStock} onChange={e => set('openingStock', e.target.value)} />
          </label>
          <label className="form-label">
            সতর্কতা সীমা
            <input className="form-input" type="number" min="0" step="any" value={form.minStock} onChange={e => set('minStock', e.target.value)} placeholder="এর নিচে নামলে সতর্কতা" />
          </label>
        </div>
        <div className="mx-actions">
          <button type="submit" className="primary-action">
            {editingId ? 'আপডেট করুন' : 'পণ্য সংরক্ষণ করুন'}
          </button>
          {editingId && (
            <button
              type="button"
              className="secondary-action"
              onClick={() => {
                setEditingId(null)
                setForm(emptyForm)
              }}
            >
              বাতিল
            </button>
          )}
        </div>
      </form>

      <div className="page-toolbar">
        <input
          className="form-input"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="পণ্যের নাম বা কোড দিয়ে খুঁজুন..."
        />
      </div>

      {visible.length === 0 ? (
        <div className="empty-module">
          <div className="empty-icon"><Package size={28} /></div>
          <h3>কোনো পণ্য পাওয়া যায়নি</h3>
          <p>উপরের ফর্ম থেকে পণ্য যোগ করুন।</p>
        </div>
      ) : (
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>পণ্য</th>
                <th>কেনা দাম</th>
                <th>বিক্রয় মূল্য</th>
                <th>বর্তমান স্টক</th>
                <th>অবস্থা</th>
                <th>অ্যাকশন</th>
              </tr>
            </thead>
            <tbody>
              {visible.map(({ product: p, stock }) => (
                <tr key={p.id}>
                  <td>
                    <strong>{p.name}</strong>
                    <br />
                    <span className="mx-muted">{p.sku || '—'}</span>
                  </td>
                  <td>{fmtMoney(p.buyPrice)}</td>
                  <td>{fmtMoney(p.sellPrice)}</td>
                  <td><strong>{fmtNum(stock)}</strong> <span className="mx-muted">{p.unit}</span></td>
                  <td>
                    {stock <= 0 ? (
                      <span className="mx-badge mx-badge-red">স্টক শেষ</span>
                    ) : stock <= p.minStock ? (
                      <span className="mx-badge mx-badge-orange">কম আছে</span>
                    ) : (
                      <span className="mx-badge mx-badge-green">ঠিক আছে</span>
                    )}
                  </td>
                  <td>
                    <div className="mx-actions">
                      <button type="button" className="delete-button" onClick={() => startEdit(p)} aria-label="সম্পাদনা">
                        <Pencil size={16} />
                      </button>
                      <button type="button" className="delete-button" onClick={() => handleDelete(p)} aria-label="মুছে ফেলুন">
                        <Trash2 size={17} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}