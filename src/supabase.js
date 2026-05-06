import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Missing Supabase environment variables. Check your .env.local file or Vercel settings.')
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// ============== CATCHES API ==============

export async function fetchCatches() {
  const { data, error } = await supabase
    .from('catches')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(500)
  if (error) {
    console.error('Error fetching catches:', error)
    return []
  }
  return data.map(c => ({
    id: c.id,
    angler: c.angler,
    species: c.species,
    length: c.length,
    location: c.location,
    lure: c.lure,
    notes: c.notes,
    photo: c.photo_url,
    timestamp: c.created_at,
  }))
}

export async function addCatchToDB(catchEntry) {
  // If photo is a base64 data URL, upload it to storage first
  let photoUrl = null
  if (catchEntry.photo && catchEntry.photo.startsWith('data:')) {
    photoUrl = await uploadPhoto(catchEntry.photo, catchEntry.angler)
  }

  const { data, error } = await supabase
    .from('catches')
    .insert([{
      angler: catchEntry.angler,
      species: catchEntry.species,
      length: catchEntry.length ? parseFloat(catchEntry.length) : null,
      location: catchEntry.location,
      lure: catchEntry.lure,
      notes: catchEntry.notes,
      photo_url: photoUrl,
    }])
    .select()
    .single()

  if (error) {
    console.error('Error adding catch:', error)
    throw error
  }
  return data
}

async function uploadPhoto(dataUrl, angler) {
  try {
    // Convert data URL to blob
    const response = await fetch(dataUrl)
    const blob = await response.blob()

    const filename = `${Date.now()}-${(angler || 'anon').replace(/[^a-z0-9]/gi, '_').toLowerCase()}.jpg`
    const { data, error } = await supabase.storage
      .from('catch-photos')
      .upload(filename, blob, {
        contentType: 'image/jpeg',
        cacheControl: '3600',
      })

    if (error) {
      console.error('Photo upload failed:', error)
      return null
    }

    const { data: urlData } = supabase.storage
      .from('catch-photos')
      .getPublicUrl(filename)

    return urlData.publicUrl
  } catch (err) {
    console.error('Photo processing failed:', err)
    return null
  }
}

// ============== REAL-TIME SUBSCRIPTION ==============

export function subscribeToCatches(callback) {
  const channel = supabase
    .channel('catches-changes')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'catches' },
      () => {
        // Re-fetch on any change for simplicity
        fetchCatches().then(callback)
      }
    )
    .subscribe()

  return () => {
    supabase.removeChannel(channel)
  }
}
