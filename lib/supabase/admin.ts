import { createClient } from '@supabase/supabase-js'

// Fallback placeholder chỉ để Next.js build (page-data collection) không crash
// khi env chưa được truyền vào Docker build. Runtime thiếu env sẽ lỗi ở Supabase call.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co'
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'placeholder-service-role-key'

export const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey)
