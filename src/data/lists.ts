// Личные списки продуктов — метки (FR-10..13). На рекомендации не влияют (FR-12).
import { supabase } from './supabase'
import type { UserList } from '../domain/types'

interface ItemRow { id: string; term: string }
export interface ListWithItems extends UserList { items: ItemRow[] }

export async function loadLists(): Promise<ListWithItems[]> {
  const { data, error } = await supabase!
    .from('user_lists')
    .select('id, name, user_list_items(id, term)')
    .order('name')
  if (error) throw error
  return (data ?? []).map((l) => {
    const items = (l.user_list_items ?? []) as ItemRow[]
    return { id: l.id, name: l.name, items, terms: items.map((i) => i.term) }
  })
}

export async function createList(name: string): Promise<string> {
  const { data, error } = await supabase!.from('user_lists').insert({ name: name.trim() }).select('id').single()
  if (error) throw error
  return data.id
}

export async function renameList(id: string, name: string) {
  const { error } = await supabase!.from('user_lists').update({ name: name.trim() }).eq('id', id)
  if (error) throw error
}

export async function deleteList(id: string) {
  const { error } = await supabase!.from('user_lists').delete().eq('id', id)
  if (error) throw error
}

/** Добавить продукты: «молоко, шоколад» → два элемента (FR-11). */
export async function addTerms(listId: string, text: string) {
  const terms = text.split(/[,;\n]|\s+и\s+/).map((t) => t.trim().toLowerCase()).filter(Boolean)
  if (!terms.length) return
  const { error } = await supabase!.from('user_list_items').insert(terms.map((term) => ({ list_id: listId, term })))
  if (error) throw error
}

export async function removeTerm(itemId: string) {
  const { error } = await supabase!.from('user_list_items').delete().eq('id', itemId)
  if (error) throw error
}
