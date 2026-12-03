// বিক্রয়, ক্রয়, স্টক ও বাকির হিসাবের ডেটা লজিক।
// আগের লেনদেন (আয়/ব্যয়) ডেটার সঙ্গে সংঘর্ষ এড়াতে আলাদা Local Storage কী ব্যবহার করা হয়েছে।

export type DocKind =
  | 'sale'
  | 'saleReturn'
  | 'purchase'
  | 'purchaseReturn'
  | 'collection'
  | 'payment'

export interface Party {
  id: string
  name: string
  phone: string
}

export interface Product {
  id: string
  name: string
  sku: string
  unit: string
  buyPrice: number
  sellPrice: number
  openingStock: number
  minStock: number
}

export interface DocLine {
  productId: string
  name: string
  qty: number
  price: number
}

export interface LedgerDoc {
  id: string
  kind: DocKind
  no: string
  date: string
  partyId: string
  partyName: string
  lines: DocLine[]
  discount: number
  total: number
  paid: number
  note: string
}

export interface LedgerData {
  products: Product[]
  docs: LedgerDoc[]
}

export const LEDGER_KEY = 'hisab-khata-ledger-v1'

export const kindLabel: Record<DocKind, string> = {
  sale: 'বিক্রয়',
  saleReturn: 'বিক্রয় রিটার্ন',
  purchase: 'ক্রয়',
  purchaseReturn: 'ক্রয় রিটার্ন',
  collection: 'বাকি আদায়',
  payment: 'বাকি পরিশোধ',
}

const prefix: Record<DocKind, string> = {
  sale: 'INV',
  saleReturn: 'SR',
  purchase: 'PUR',
  purchaseReturn: 'PR',
  collection: 'COL',
  payment: 'PAY',
}

export function readLedger(): LedgerData {
  try {
    const saved = localStorage.getItem(LEDGER_KEY)
    if (!saved) return { products: [], docs: [] }
    const parsed = JSON.parse(saved)
    return {
      products: Array.isArray(parsed.products) ? (parsed.products as Product[]) : [],
      docs: Array.isArray(parsed.docs) ? (parsed.docs as LedgerDoc[]) : [],
    }
  } catch {
    return { products: [], docs: [] }
  }
}

export function saveLedger(data: LedgerData) {
  try {
    localStorage.setItem(LEDGER_KEY, JSON.stringify(data))
  } catch (error) {
    console.error('ডেটা সংরক্ষণ করা যায়নি:', error)
  }
}

export function today() {
  const d = new Date()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

export function fmtMoney(amount: number) {
  return (
    new Intl.NumberFormat('bn-BD', { maximumFractionDigits: 2 }).format(amount) +
    ' ৳'
  )
}

export function fmtNum(value: number) {
  return new Intl.NumberFormat('bn-BD', { maximumFractionDigits: 3 }).format(value)
}

export function fmtDate(value: string) {
  if (!value) return '—'
  return new Date(`${value}T00:00:00`).toLocaleDateString('bn-BD')
}

export function nextNo(kind: DocKind, docs: LedgerDoc[]) {
  const count = docs.filter(d => d.kind === kind).length + 1
  return `${prefix[kind]}-${String(count).padStart(4, '0')}`
}

// বর্তমান স্টক = প্রারম্ভিক স্টক + ক্রয় + বিক্রয় রিটার্ন - বিক্রয় - ক্রয় রিটার্ন
export function stockOf(product: Product, docs: LedgerDoc[]) {
  let stock = product.openingStock
  for (const doc of docs) {
    for (const line of doc.lines) {
      if (line.productId !== product.id) continue
      if (doc.kind === 'purchase' || doc.kind === 'saleReturn') stock += line.qty
      if (doc.kind === 'sale' || doc.kind === 'purchaseReturn') stock -= line.qty
    }
  }
  return stock
}

// কাস্টমারের কাছে পাওনা (customer) বা সাপ্লায়ারকে দেনা (supplier)
export function partyDue(
  partyId: string,
  docs: LedgerDoc[],
  side: 'customer' | 'supplier',
) {
  let due = 0
  for (const doc of docs) {
    if (doc.partyId !== partyId) continue
    const open = doc.total - doc.paid
    if (side === 'customer') {
      if (doc.kind === 'sale') due += open
      if (doc.kind === 'saleReturn') due -= open
      if (doc.kind === 'collection') due -= doc.total
    } else {
      if (doc.kind === 'purchase') due += open
      if (doc.kind === 'purchaseReturn') due -= open
      if (doc.kind === 'payment') due -= doc.total
    }
  }
  return due
}

// প্রতিটি এন্ট্রির সঙ্গে যে নগদ আয়/ব্যয় যুক্ত হবে
export function cashEffect(doc: LedgerDoc): { type: 'income' | 'expense'; amount: number } | null {
  if (doc.paid <= 0) return null
  switch (doc.kind) {
    case 'sale':
    case 'purchaseReturn':
    case 'collection':
      return { type: 'income', amount: doc.paid }
    default:
      return { type: 'expense', amount: doc.paid }
  }
}