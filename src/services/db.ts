import { supabase } from '../supabaseClient'
import type { Customer, Product, Transaction } from '../types'

// --- কাস্টমার সার্ভিস ---
export async function getCustomers(businessId: string): Promise<Customer[]> {
  const { data, error } = await supabase
    .from('customers')
    .select('*')
    .eq('business_id', businessId)
  
  if (error) {
    console.error('Error fetching customers:', error.message)
    return []
  }
  return data || []
}

export async function addCustomer(customer: Omit<Customer, 'id' | 'created_at'>) {
  const { data, error } = await supabase
    .from('customers')
    .insert([customer])
    .select()
  
  if (error) throw error
  return data?.[0]
}

// --- প্রোডাক্ট/ইনভেন্টরি সার্ভিস ---
export async function getProducts(businessId: string): Promise<Product[]> {
  const { data, error } = await supabase
    .from('products')
    .select('*')
    .eq('business_id', businessId)
  
  if (error) {
    console.error('Error fetching products:', error.message)
    return []
  }
  return data || []
}

export async function addProduct(product: Omit<Product, 'id'>) {
  const { data, error } = await supabase
    .from('products')
    .insert([product])
    .select()
  
  if (error) throw error
  return data?.[0]
}

// --- ট্রানজ্যাকশন/লেনদেন সার্ভিস ---
export async function getTransactions(businessId: string): Promise<Transaction[]> {
  const { data, error } = await supabase
    .from('transactions')
    .select('*')
    .eq('business_id', businessId)
    .order('created_at', { ascending: false })
  
  if (error) {
    console.error('Error fetching transactions:', error.message)
    return []
  }
  return data || []
}

export async function addTransaction(transaction: Omit<Transaction, 'id' | 'created_at'>) {
  const { data, error } = await supabase
    .from('transactions')
    .insert([transaction])
    .select()
  
  if (error) throw error
  return data?.[0]
}// --- কাস্টমার আপডেট বা ডিলিট ---
export async function updateCustomerBalance(customerId: string, newBalance: number) {
  const { data, error } = await supabase
    .from('customers')
    .update({ balance: newBalance })
    .eq('id', customerId)
    .select()

  if (error) throw error
  return data?.[0]
}

// --- প্রোডাক্ট স্টক আপডেট ---
export async function updateProductStock(productId: string, newStock: number) {
  const { data, error } = await supabase
    .from('products')
    .update({ stock: newStock })
    .eq('id', productId)
    .select()

  if (error) throw error
  return data?.[0]
}