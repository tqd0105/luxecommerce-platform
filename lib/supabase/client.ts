import { createClient } from "@supabase/supabase-js";

// Fallback placeholder chỉ để Next.js build (page-data collection) không crash
// khi env chưa được truyền vào Docker build. Deploy thật phải build kèm env thật.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co";
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "placeholder-publishable-key";

export const supabase = createClient(supabaseUrl, supabaseKey);

// Helper to check if the current Supabase session is still valid (not expired)
export const isSessionValid = async (): Promise<boolean> => {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session) return false;
    // Supabase session contains expires_at as a Unix timestamp (seconds)
    const expiresAt = data.session.expires_at;
    if (!expiresAt) return true; // If no expiry info, assume valid
    const now = Math.floor(Date.now() / 1000);
    return now < expiresAt; 
    // boolean
};

// Simple event emitter for auth related custom events (e.g., sessionExpired)
export const authEventTarget = new EventTarget();
export const emitSessionExpired = () => {
    authEventTarget.dispatchEvent(new Event('sessionExpired'));
};
